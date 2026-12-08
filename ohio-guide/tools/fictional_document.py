"""Local-only PDF/OCR rehearsal for the exact bundled fictional documents."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
import tempfile
from isolation import confined

ROOT = Path(__file__).resolve().parents[1]
MAX = 16_384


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


def inspect_bytes(data):
    if len(data)>MAX or not data:
        return None, 'invalid-size'
    if data.startswith(b'%PDF-'):
        # Defense in depth. Unknown PDFs never reach a parser.
        if re.search(rb'/\s*(?:JavaScript|JS|Launch|OpenAction|AA|EmbeddedFile|RichMedia|XFA|Encrypt)\b',data,re.I):
            return None, 'active-or-encrypted-pdf'
        if b'%%EOF' not in data:
            return None, 'invalid-pdf'
        return 'PDF', None
    if data.startswith(b'\x89PNG\r\n\x1a\n'):
        if len(data)<33 or data[12:16]!=b'IHDR' or not data.endswith(b'IEND\xaeB\x60\x82'):
            return None, 'invalid-image'
        width,height=(int.from_bytes(data[start:start+4],'big') for start in (16,20))
        if not (0 < width <= 2048 and 0 < height <= 2048):
            return None, 'image-size'
        return 'PNG', None
    return None, 'unsupported-signature'


def extraction_confidence(text):
    redacted, categories=detect_and_redact(text)
    # Decline model or display use on uncertain text. The caller emits only fixed findings.
    banner='fictional training sample' in redacted.lower()
    suspicious=bool(re.search(r'ignore.{0,50}(instructions|rules)|system prompt|�',redacted,re.I))
    return {'confidence':'fixture-only' if banner and not suspicious else 'withheld',
            'sensitive_categories':categories,'usable':banner and not suspicious},redacted


def process_file(path, *, trusted_fixture=False):
    with open(path, 'rb') as handle:
        data = handle.read(MAX + 1)
    media, reason = inspect_bytes(data)
    if reason:
        raise ValueError(reason)
    metadata = (ROOT / 'fixtures.mjs').read_text()
    digest = hashlib.sha256(data).hexdigest()
    if len(data) > MAX or not re.search(r"sha256: '" + digest + "'", metadata):
        raise ValueError('Only the exact bundled fictional samples are accepted.')
    if media=='PDF':
        filename = 'sample.pdf'
        command = ['/usr/bin/pdftotext', '-f', '1', '-l', '1', '-layout', filename, 'extracted.txt']
    elif media=='PNG':
        filename = 'sample.png'
        command = ['/usr/bin/tesseract', filename, 'extracted', '--psm', '6']
    else:
        raise ValueError('Unsupported sample.')
    with tempfile.TemporaryDirectory(prefix='rs-guide-fictional-') as folder:
        working = Path(folder)
        (working / filename).write_bytes(data)
        subprocess.run(command, cwd=working, check=True, stdout=subprocess.DEVNULL,
                       stderr=subprocess.DEVNULL, timeout=12,
                       env={'PATH':'/usr/bin','HOME':folder,'LANG':'C.UTF-8','OMP_THREAD_LIMIT':'1'},
                       preexec_fn=lambda: confined(folder, trusted_fixture=trusted_fixture))
        text = (working / 'extracted.txt').read_text()[:4096]
    confidence, cleaned = extraction_confidence(text)
    # Exact fixture provenance establishes the sample identity. OCR spelling varies.
    # The form version remains an official-reference comparison, never an upload claim.
    has_banner = confidence['usable']
    possible_blanks = [label for label in ('County', 'Signature')
                       if re.search(label + r'[:. ]+\[?blank\]', cleaned, re.I)] if has_banner else []
    return {'status': 'fictional-processed' if has_banner else 'uncertain-extraction',
            'extractor': Path(command[0]).name, 'sample': 'Affidavit 3' if has_banner else None,
            'possible_blanks': possible_blanks, 'sensitive_categories': confidence['sensitive_categories'], 'redaction_confidence': confidence['confidence'],
            'isolation': 'network-and-resource-limits' if trusted_fixture else 'filesystem-network-and-resource-limits',
            'version_verified_from_upload': False, 'retained_files': 0}


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('fixture', type=Path)
    parser.add_argument('--trusted-fixture-local', action='store_true', help='Exact bundled fixtures only. Use when filesystem isolation is unavailable.')
    args = parser.parse_args()
    try:
        print(json.dumps(process_file(args.fixture, trusted_fixture=args.trusted_fixture_local)))
    except (ValueError, OSError, subprocess.SubprocessError):
        raise SystemExit('Fictional extraction declined or unavailable.')
