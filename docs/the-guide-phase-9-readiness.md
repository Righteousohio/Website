# THE GUIDE Phase 9 development checkpoint

December 8, 2026 · Follow-up to `6ff7ba0` on `phase-9/guide-retrieval`.

## Ohio sources and filing evidence

The public-source review queue contains 250 records: 127 verified endpoints, 54 discovered, 42 outdated or redirecting, and 27 rejected. At least one relevant court or clerk endpoint is verified for 72 counties, up from 57. Directory coverage does not establish filing rules, complete court-division coverage, or eligibility. Sixteen counties still need a verified court endpoint: Clark, Crawford, Darke, Gallia, Guernsey, Licking, Miami, Morrow, Noble, Paulding, Perry, Pike, Putnam, Stark, Vinton and Warren.

The follow-up reviewed Ohio Legal Help’s legal aid finder, Action for Children’s FatherUp and parenting workshop page, and housing services from Talbert House and Miami Valley Community Action Partnership. Regional services remain labeled with their provider scope and need eligibility review. The broader statewide queue also includes child support, mental health, employment and family assistance candidates.

Staff can see Franklin’s e-filing scope and the paper option described for self-represented filers, plus official filing references located for Hamilton and Fairfield. Franklin's governing orders, Hamilton's user guide and rules, and Fairfield's actual rules and revisions require separate reviewer sign-off. No new procedure was published for member use. The verification queue, reviewer source approval, snapshot review and excerpt publishing are distinct steps. Refreshing the seed snapshot preserves staff decisions in existing databases.

- [Franklin County Domestic Relations and Juvenile Court e-filing](https://drj.fccourts.org/Court-Services/E-Filing)
- [Hamilton County Clerk of Courts e-filing](https://www.courtclerk.org/forms-filings/e-filing/)
- [Fairfield County Domestic Relations local rules](https://www.fairfieldcountyohio.gov/dr/FC-Local-Rules-of-Court-DR.html)

## Fictional court documents

The local processor checks size and file signatures before invoking Poppler or Tesseract. It declines malformed or active/encrypted PDF structures, unsupported image headers and oversized images, and only exact bundled hashes reach a parser. An unfamiliar document can be classified by media signature, but its purpose or form version is withheld. Extraction uses a generated filename and a per-run temporary directory. It returns limited category and field signals without recording extracted text. Low-confidence output and suspicious instruction-like text are withheld.

Strict local mode requires Linux Landlock ABI 3 and seccomp. This runner blocks Landlock, so the extraction tests used the explicit trusted-fixture mode with network and process resource restrictions. The bytes never left the local test process. Structural checks and regex redaction have limited coverage. Before accepting real documents, validate full isolation on the production-equivalent host and add a maintained scanner, a hold queue, parser updates, layout-aware OCR confidence, and human review for uncertain redaction.

D1 expiry and owner-authorized deletion record a tombstone and remove the encrypted row in one batch. The Miniflare recovery drill restores an older encrypted row, checks that a surviving tombstone suppresses it, then replays the deletion journal after simulated journal loss. Replay is repeatable. For an existing development database, add the `guide_fixture_deletions` table from `operations-schema.sql` before a future rollout. Preserve the journal independently before enabling restores, replay it against an isolated restored copy, verify expired and deleted rows are absent, and only then reopen access. Production backup expiration, independent journal storage and recovery permissions still need approval and verification.

## Provider comparison and dashboard controls

Run `node ohio-guide/evaluation.mjs` for the same offline cases and cost assumptions across OpenAI, Anthropic, Google and Cloudflare Workers AI transports. The evaluator records quality, citations, safety, privacy and local timing, including whether a query was stopped before it reached a provider. The 16 cases cover statutory grounding, court paperwork, county links, co-parenting, education, emotional support and crisis referrals, legal restrictions, injection screening and missing evidence. Separate integration tests cover adversarial source content and invalid or fabricated output.

The Worker still executes the simulator. Even in a future provider test, the current adapter contract sends only the topic and reviewed public excerpts. Providers select excerpt IDs and the server validates those IDs and builds the citations. Member notes, identities, case documents and conversations stay outside that contract. Document benchmarking can compare selection of approved walkthroughs for synthetic form identifiers. Scoring open-ended model explanations would require a separately approved contract and safety evaluation.

The staff dashboard already has distinct source and publishing roles, model settings, simulated usage and spending limits, source failure and coverage views, and thresholded aggregate impact reporting. It now includes filing evidence separately from endpoint verification. Model choices configure evaluation candidates. The spending meter is simulated. Resource approvals and impact counts do not expose member questions or documents.

At an illustrative workload of 1,000 routine replies at 3,000 input and 500 output tokens plus 100 document-reference replies at 5,000 input and 700 output tokens, published Gemini pricing implies approximately $1.50 for routine Flash-Lite and $1.84 for advanced Pro Preview use, or $3.34 total. This estimate excludes retries, infrastructure and extra reasoning tokens and assumes the lower Pro context tier. Reprice exact API IDs before a trial. Other model rates in the evaluation output are planning assumptions or unknown. The $20 monthly ceiling remains the planning maximum. [Google Gemini API pricing](https://ai.google.dev/gemini-api/docs/pricing)

## Before controlled live AI testing

1. Confirm model IDs, availability, pricing, retention and data controls on scoped accounts. Use a synthetic evaluation corpus and test project credentials. Leave provider access disabled in the Worker until explicitly approved.
2. Add timeout and response-size limits around actual calls, reserve spend using verified model prices, reconcile reservations against provider-reported usage, and exercise cap, failure, retry and revocation paths. Only send reviewed public content.
3. Have an Ohio subject-matter reviewer verify a larger set of held-out reference answers and source citations. Run each candidate repeatedly with the same content and record quality, privacy, safety failures, p50/p95 end-to-end latency, tokens and actual cost. Select finalists only after review.
4. Before real document handling, verify the isolated scanner and redaction pipeline against a broader fictional corpus and exercise backup recovery in a production-equivalent environment. Continue county and referral editorial review independently of provider tests.
