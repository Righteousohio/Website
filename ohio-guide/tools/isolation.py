"""Linux filesystem and network confinement for the local fictional extractor."""
import ctypes
import errno
import os
from pathlib import Path
import platform
import resource

LIBC = ctypes.CDLL('libc.so.6', use_errno=True)
SECCOMP = ctypes.CDLL('libseccomp.so.2', use_errno=True)
SECCOMP.seccomp_init.argtypes = [ctypes.c_uint32]
SECCOMP.seccomp_init.restype = ctypes.c_void_p
SECCOMP.seccomp_syscall_resolve_name.argtypes = [ctypes.c_char_p]
SECCOMP.seccomp_rule_add.argtypes = [ctypes.c_void_p, ctypes.c_uint32, ctypes.c_int, ctypes.c_uint]
SECCOMP.seccomp_load.argtypes = [ctypes.c_void_p]
SECCOMP.seccomp_release.argtypes = [ctypes.c_void_p]
READ_EXEC = (1 << 0) | (1 << 2) | (1 << 3)


class Rules(ctypes.Structure):
    _fields_ = [('handled_access_fs', ctypes.c_uint64)]


class PathRule(ctypes.Structure):
    _pack_ = 1
    _fields_ = [('allowed_access', ctypes.c_uint64), ('fd', ctypes.c_int32)]


def checked(result):
    if result < 0:
        raise OSError(ctypes.get_errno(), 'Document isolation unavailable')
    return result


def confined(working, *, trusted_fixture=False):
    if platform.system() != 'Linux' or platform.machine() not in {'x86_64', 'aarch64'}:
        raise OSError('Unsupported document isolation platform')
    resource.setrlimit(resource.RLIMIT_CPU, (8, 8))
    resource.setrlimit(resource.RLIMIT_FSIZE, (256_000, 256_000))
    resource.setrlimit(resource.RLIMIT_AS, (768 * 1024 * 1024, 768 * 1024 * 1024))
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    resource.setrlimit(resource.RLIMIT_NOFILE, (32, 32))

    checked(LIBC.prctl(38, 1, 0, 0, 0))  # PR_SET_NO_NEW_PRIVS
    if not trusted_fixture:
        restrict_filesystem(working)
    restrict_network()


def restrict_filesystem(working):
    abi = checked(LIBC.syscall(444, None, 0, 1))  # LANDLOCK_CREATE_RULESET_VERSION
    if abi < 3:
        raise OSError('Landlock ABI 3 or newer required')
    handled = (1 << 15) - 1  # Includes truncate and cross-directory refer
    rule_set = Rules(handled)
    descriptor = checked(LIBC.syscall(444, ctypes.byref(rule_set), ctypes.sizeof(rule_set), 0))
    try:
        for path in ['/usr', '/lib', '/lib64', '/etc/fonts', '/etc/ld.so.cache', working]:
            if not Path(path).exists():
                continue
            fd = os.open(path, os.O_PATH | os.O_CLOEXEC)
            try:
                access = handled & ~1 if path == working else READ_EXEC if Path(path).is_dir() else 1 << 2
                rule = PathRule(access, fd)
                checked(LIBC.syscall(445, descriptor, 1, ctypes.byref(rule), 0))
            finally:
                os.close(fd)
        checked(LIBC.syscall(446, descriptor, 0))
    finally:
        os.close(descriptor)


def restrict_network():
    context = SECCOMP.seccomp_init(0x7fff0000)
    if not context:
        raise OSError('Network filter unavailable')
    try:
        for name in (b'socket', b'socketpair', b'ptrace', b'io_uring_setup', b'bpf', b'pidfd_getfd'):
            rule = SECCOMP.seccomp_syscall_resolve_name(name)
            if rule >= 0 and SECCOMP.seccomp_rule_add(context, 0x00050000 | errno.EPERM, rule, 0):
                raise OSError('Network filter rule rejected')
        if SECCOMP.seccomp_load(context):
            raise OSError('Network filter unavailable')
    finally:
        SECCOMP.seccomp_release(context)
