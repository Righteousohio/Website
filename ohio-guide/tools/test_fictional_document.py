import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from fictional_document import ROOT, detect_and_redact, process_file


class FictionalTests(unittest.TestCase):
    def test_pdf_and_ocr(self):
        for suffix, extractor in [('pdf', 'pdftotext'), ('png', 'tesseract')]:
            with self.subTest(suffix=suffix):
                result = process_file(ROOT / 'fixtures' / ('affidavit-3-fictional.' + suffix))
                self.assertEqual(result['extractor'], extractor)
                self.assertEqual(result['sample'], 'Affidavit 3')
                self.assertIn('Signature', result['possible_blanks'])
                self.assertFalse(result['version_verified_from_upload'])
                self.assertEqual(result['retained_files'], 0)

    def test_file_allowlist(self):
        with TemporaryDirectory() as directory:
            path = Path(directory) / 'malformed.pdf'
            path.write_bytes(b'%PDF-1.4 malicious fixture other than the bundled sample')
            with self.assertRaises(ValueError):
                process_file(path)
            path.write_bytes(b'0' * 16385)
            with self.assertRaises(ValueError):
                process_file(path)

    def test_redaction_does_not_echo(self):
        labels = ['Name: Fictional Test', 'Case number: FAKE-000001', 'Address: 123 Fictional Road',
                  'SSN: 000-00-0000', 'demo@example.test', '202-555-0100']
        text, categories = detect_and_redact('\n'.join(labels))
        self.assertEqual(set(categories), {'identifier', 'labeled_private_field', 'email', 'phone'})
        for label in labels:
            self.assertNotIn(label.split(':')[-1].strip(), text)


if __name__ == '__main__':
    unittest.main()
