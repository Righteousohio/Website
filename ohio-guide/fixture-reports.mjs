export const fixtureReports = {
  "affidavit-3-fictional.pdf": {
    "status": "fictional-processed",
    "extractor": "pdftotext",
    "sample": "Affidavit 3",
    "possible_blanks": [
      "County",
      "Signature"
    ],
    "sensitive_categories": [],
    "redaction_confidence": "fixture-only",
    "isolation": "network-and-resource-limits",
    "version_verified_from_upload": false,
    "retained_files": 0
  },
  "affidavit-3-fictional.png": {
    "status": "fictional-processed",
    "extractor": "tesseract",
    "sample": "Affidavit 3",
    "possible_blanks": [
      "County",
      "Signature"
    ],
    "sensitive_categories": [],
    "redaction_confidence": "fixture-only",
    "isolation": "network-and-resource-limits",
    "version_verified_from_upload": false,
    "retained_files": 0
  }
};
