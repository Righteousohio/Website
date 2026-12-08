# Phase 9 Ohio coverage and paperwork checkpoint

All work is isolated to the Ohio GUIDE development source. No existing website, CRM, authentication or preview deployment was changed. No AI provider, real upload route, public signup or paid service was enabled.

## Resource audit

The intake started with the prior 162 official-directory candidates. The discovery tool revisited all 17 counties absent from the HTTPS index, using exact HTTPS probes for links in the Supreme Court of Ohio directory. It found 53 candidates there and evaluated 18 additional statewide or program leads across fatherhood, legal aid, child support, mental health, employment, housing and family assistance. It used bounded GET requests and rejected redirects. The artifact records the source label, county, category, title when available, HTTP result, review state, reason and check date.

| Intake | Candidates | Verified link matches | Discovered | Rejected | Outdated or redirected |
| --- | ---: | ---: | ---: | ---: | ---: |
| Existing directory set | 162 | 78 | 50 | 19 | 15 |
| Remaining 17 counties | 53 | 18 | 9 | 8 | 18 |
| Additional categories | 18 | 6 | 3 | 0 | 9 |
| Total | 233 | 102 | 62 | 27 | 42 |

A verified link match combines directory provenance, endpoint reachability and expected court/county identity or a known publisher and topic title. This is a first-pass authority, relevance and freshness screen. It does not verify all advice, procedures, services or eligibility on those sites. Verified court matches span 57 counties, including 10 of the 17 newly investigated counties. All 88 have candidates. Redirects, blocked endpoints and failed links remain outside verified coverage. No new candidate was approved for the live service.

Reviewer-only batch actions approve up to 25 eligible verified entries or reject selected candidates atomically, record the decision and make approved targets eligible for controlled checking. Source approval does not approve excerpts, legal claims or form instructions. The queue preserves discovery, verification, approval, rejection and outdated states. Rerun the local discovery script for a new audit before importing refreshed candidates. The deployed retrieval checker continues to track stale and failed active sources independently. The compiled audit is a dated baseline, not an auto-published refresh.

The verified statewide/program leads include the Ohio child-support statute chapter, Ohio Legal Help food assistance, unemployment and eviction material, the Ohio Housing Finance Agency, and the 988 national crisis resource. Fatherhood program endpoints remain in review after redirects or failed reachability. Statewide referral coverage is separate from county availability. [Ohio trial court directory](https://www.supremecourt.ohio.gov/courts/judicial-system/ohio-trial-courts/)

## Paperwork

Nine priority Ohio PDFs were extracted with Poppler and rechecked against SHA-256 fingerprints from the official repository. They cover Affidavits 1–3 and Forms 20, 21, 26, 27, 28 and 31. The catalog stores reviewed revision, statewide scope, official links and section notes. Automated checks compare bytes and withhold changed or stale walkthroughs. Franklin has separately labeled links to the court's local forms, rules and e-filing information. Other local forms and filing steps still require court-by-court review. [Supreme Court standardized forms](https://www.supremecourt.ohio.gov/courts/services-to-courts/children-families/dom-rel-juvenile-forms)

The local fictional processor runs Poppler PDF text extraction or Tesseract OCR with a bounded input, timeout, process resource limits, a temporary working directory and exact bundled-fixture hashes. It reports potential sample blanks and categories of sensitive data, never returns raw extracted text, and deletes temporary files. Detector tests cover fictional identifiers, email, phone and labeled personal fields. It is a rehearsal for trusted fixtures. These patterns do not reliably detect all personal information or validate arbitrary uploads.

The Worker retains its allowlisted fictional-only upload, application encryption, owner checks, list/delete and expiry. It displays the offline reports from those exact samples. Local OCR is not executed in the online Worker. Uploaded revision identity, arbitrary-document classification, generalized field detection, isolated malware scanning, safe conversion of hostile files, redaction confidence and production deletion recovery all need further implementation or review before opening intake.

## Operations and impact

Staff operations shows resource/county counts, the batch queue, failed and stale retrievals, fictional storage counts, offline safety test results and simulated costs. Impact counts include educational responses, user-selected counties and topics, and displayed referral links. They are not unique member counts, referral clicks, completed referrals, or measures of outcomes. The report releases only completed months and cells contributed to by at least ten distinct people. The optional separate `GUIDE_IMPACT_KEY_HEX` development secret generates domain-separated per-month/per-cell HMAC tokens. No actor identity, prompt, document, transcript, or raw token is exposed in the report. Without that key, cells remain suppressed. Keep that key stable within a month and rotate only on a planned month boundary. Cron removes old counts and tokens after the 13-month window.

## Reproduction and costs

- Run `python -B ohio-guide/tools/discover.py --out /tmp/ohio-audit.json` for a fresh link audit. Review evidence and differences before updating the baseline.
- Run `NODE_USE_ENV_PROXY=1 node ohio-guide/check-forms.mjs` where an outbound proxy is required. Run `python -B ohio-guide/tools/test_fictional_document.py`, `node ohio-guide/test.mjs`, `node ohio-guide/test-retrieval.mjs`, and `node ohio-guide/build.mjs`.
- Apply `operations-schema.sql` after the base and retrieval schema to the isolated GUIDE database before a future protected deployment. Review restart, deletion/recovery and report suppression with fictional identities.
- Local Poppler and Tesseract add no usage fees. The current GUIDE has $0 provider charges and a $20 simulated AI ceiling. Review Cloudflare free-tier CPU/storage usage for monitored sources. Production document isolation, scanning, redaction and OCR infrastructure requires a separate design, capacity check and approval before use.
