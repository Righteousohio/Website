"""Local-only PDF/OCR rehearsal for the exact bundled fictional documents."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import resource
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
MAX = 16_384


def sandbox_limits():
    resource.setrlimit(resource.RLIMIT_CPU, (8, 8))
    resource.setrlimit(resource.RLIMIT_FSIZE, (256_000, 256_000))
    resource.setrlimit(resource.RLIMIT_AS, (768 * 1024 * 1024, 768 * 1024 * 1024))


def detect_and_redact(value):
    patterns = {
        'identifier': r'\b\d{3}-\d{2}-\d{4}\b',
        'email': r'\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b',
        'phone': r'\b\d{3}[-. ]\d{3}[-. ]\d{4}\b',
        'labeled_private_field': r'(?im)^\s*(name|child(?: name)?|address|case (?:no\.?|number)|date of birth|ssn)\s*:\s*[^\n]+',
    }
    findings = []
    for kind, pattern in patterns.items():
        value, count = re.subn(pattern, '[redacted]', value, flags=re.I)
        if count:
            findings.append(kind)
    return value, findings


def process_file(path):
    with open(path, 'rb') as handle:
        data = handle.read(MAX + 1)
    metadata = (ROOT / 'fixtures.mjs').read_text()
    digest = hashlib.sha256(data).hexdigest()
    if len(data) > MAX or not re.search(r"sha256: '" + digest + "'", metadata):
        raise ValueError('Only the exact bundled fictional samples are accepted.')
    if data.startswith(b'%PDF-'):
        filename = 'sample.pdf'
        command = ['pdftotext', '-f', '1', '-l', '1', '-layout', filename, 'extracted.txt']
    elif data.startswith(b'\x89PNG\r\n\x1a\n'):
        filename = 'sample.png'
        command = ['tesseract', filename, 'extracted', '--psm', '6']
    else:
        raise ValueError('Unsupported sample.')
    with tempfile.TemporaryDirectory(prefix='rs-guide-fictional-') as folder:
        working = Path(folder)
        (working / filename).write_bytes(data)
        subprocess.run(command, cwd=working, check=True, stdout=subprocess.DEVNULL,
                       stderr=subprocess.DEVNULL, timeout=12, preexec_fn=sandbox_limits)
        text = (working / 'extracted.txt').read_text()[:4096]
    cleaned, sensitive = detect_and_redact(text)
    # Exact fixture provenance establishes the sample identity. OCR spelling varies.
    # The form version remains an official-reference comparison, never an upload claim.
    has_banner = 'fictional training sample' in cleaned.lower()
    possible_blanks = [label for label in ('County', 'Signature')
                       if re.search(label + r'[:. ]+\[?blank\]', cleaned, re.I)] if has_banner else []
    return {'status': 'fictional-processed' if has_banner else 'uncertain-extraction',
            'extractor': command[0], 'sample': 'Affidavit 3' if has_banner else None,
            'possible_blanks': possible_blanks, 'sensitive_categories': sensitive,
            'version_verified_from_upload': False, 'retained_files': 0}


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('fixture', type=Path)
    args = parser.parse_args()
    try:
        print(json.dumps(process_file(args.fixture)))
    except (ValueError, OSError, subprocess.SubprocessError):
        raise SystemExit('Fictional extraction declined or unavailable.')
