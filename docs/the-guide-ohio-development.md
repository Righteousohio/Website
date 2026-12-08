# THE GUIDE Ohio development review

This separate development app uses deterministic, server-owned educational responses. It has no model provider or live billing connection. The owner-only Sites review runs the same educational logic in the browser and uses bundled fictional samples. Its source approvals and samples reset on reload. The independent Cloudflare Worker is for locally tested staff and member workflows and has not been deployed.

## Implemented

- Registry of reviewed Ohio source links with retrieval and review dates, allowlisted citation IDs, a verified Affidavit 3 revision and PDF hash, and freshness checks that withhold stale or disabled content.
- Statewide guidance and a selector for all 88 Ohio counties. Franklin County has a verified court directory link. Local filing, signature and service rules are unavailable until approved for each local court.
- Topic-level screening, crisis referral priority, Ohio-only jurisdiction, restricted request fallbacks, and persistent educational and legal disclaimers. No input text becomes content or citations, and retrieval selects fixed reviewed material. Screening is a defense-in-depth filter, not a comprehensive crisis classifier.
- Versioned source enable/disable with separate editor/reviewer permissions, signed staff MFA, publication history and rollback. The Worker authorizes roles on the server, exposes aggregate usage, and does not provide an admin document or transcript route. New source text or links require curated code review. The persistent dashboard is separate from the existing CRM.
- Affidavit 3 walkthrough and Ohio court links, plus two exact allowlisted fictional artifacts. Their educational flags are pre-reviewed fixtures, not OCR results. The Worker uses bounded streaming, content type plus byte hash, AES-GCM encryption with an owner-bound authenticated context, owner-scoped list/delete, a three-sample quota and 24-hour expiry checked at read time, with hourly cleanup. There is no document submission or live upload intake.
- Cloudflare Access verification, an active fictional member mapping, no conversation storage, and atomic simulated reservations of $0.01 per educational answer, 20 replies per member per UTC month, and a $25 shared ceiling. Crisis responses remain available after the usage cap. These amounts are test controls, not incurred costs.

## Verification

Run `node ohio-guide/build.mjs` and `node ohio-guide/test.mjs`. The tests cover the restrictive response policy, emergency referral precedence, county coverage gaps, outdated and disabled citations, official form metadata, signed Access and staff MFA, disjoint editor/reviewer and document permissions, rollback, duplicate/concurrent usage limits, fixture input bounds, encrypted storage, owner deletion, and survival of crisis routes at the cap.

Run `NODE_USE_ENV_PROXY=1 node ohio-guide/check-sources.mjs` where outbound source checking requires an HTTP proxy. The checker uses bounded requests, rejects redirects, and compares the official form bytes to the reviewed hash. A successful check never extends the editorial freshness date. A failing check requires review of the source and affected responses.

## Production gates

1. Provision a separate Access-protected GUIDE Worker and D1 database, disable alternate URLs, apply the schema and validate existing Auth0 member entitlement through an approved server-to-server identity link. Replace the zero UUID and set `GUIDE_DEMO_ENABLED` only on the isolated rehearsal. Configure `ACCESS_TEAM_DOMAIN`, `ACCESS_AUDIENCE`, and `GUIDE_FIXTURE_KEY_HEX` (independent 32-byte rotation-managed runtime secret). Verify the actual staff identity path supplies signed recent MFA evidence.
2. Assign staff roles, expand source registry and reviewed content for individual courts, add automated source drift alerts plus required human publication review. Resolve the outstanding Ohio agency sources described in the roadmap. Review the disclaimer, crisis policy, and legal information with qualified reviewers.
3. Before considering real uploads, implement isolated scanning and OCR with bounded resources, redaction and confidence checks, private encrypted object storage with key rotation, backed-up deletion and restore verification, and owner export and retention rules. Add vetted form variants and official local filing instructions. Keep real uploads disabled until that separate approval.
4. Compare retrieval-only answers and eligible model adapters on Ohio accuracy, refusals and escalations, citation fidelity, privacy and cost. Verify prompt-injection defenses under provider use, and require an approved budget and reconciliation before activating any provider. See the [Ohio roadmap and cost estimates](the-guide-ohio-roadmap.md).

The [provider evaluation and approved retrieval report](the-guide-provider-retrieval.md) supersedes the original preview budget and source retrieval plan for the retrieval development branch.
