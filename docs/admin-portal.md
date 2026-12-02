# Righteous Society administration portal

## Review the prototype

Use Node.js 24. From the repository root, run `npm ci` and `npm run admin:dev`. Open the local URL Astro prints. Run `npm run admin:check` and `npm run admin:build` to check and build the portal, or `npm run admin:preview` to serve its production build locally. The admin build is in `admin/dist/`. The public site's regular build still uses `dist/` and contains none of the admin routes or assets.

The overview and module pages use fictional data. Navigation, responsive layouts, member search, combined plan and status filters, profile disclosures, and CSV downloads of the filtered demo records are functional. All counts and reports, admin actions, billing, donation receipts, Guide settings, email, event workflows, roles, and audit activity are demonstrations. There is no sign-in, authorization API, remote database, or integration connected to this prototype. The `noindex` and cache headers are supplemental and provide no access control.

## Recommended production architecture

- Host a separate Astro admin application and same-origin API on a dedicated Cloudflare Worker. Protect both the app and API with Cloudflare Access before routing traffic. Disable alternate public Worker URLs or apply the same protection to each. Use separate deployment targets, environment secrets, and D1 bindings for production and preview. Public and member sites never receive operations database credentials.
- Authenticate staff through an MFA-capable identity provider. The Worker validates the Access assertion's signature, issuer, audience, and expiry, and maps the issuer and subject to an active staff record. Resolve server-owned permissions on every request, deny by default, constrain both row and field access, and require recent MFA for sensitive actions. A policy timeout, expired or disabled account, or missing role cannot grant access.
- Start with Cloudflare D1 for staff accounts and permissions, member support summaries, sponsorships, separate subscription and contribution ledgers, events, consent and suppression records, Guide usage summaries, and audit metadata. Apply migrations before release, use bound SQL, index filters and foreign keys, paginate reporting, and test restore procedures. Keep private Guide conversations in a separate member-side store with no admin Worker binding. Use de-identified ID and token totals for Guide costs. Consider managed PostgreSQL when measured write concurrency, relational analytics, backup requirements, or accounting integrations justify it. Keep SQL adapters and stable IDs to ease a migration.
- Treat subscriptions and charitable gifts as separate financial records. Compute MRR from normalized active paid subscriptions and annualized run rate as 12 times MRR. Exclude donations and sponsored placements that have no paid subscription. Gift records carry campaign designation, recurring status, receipt and refund references. Keep a separate link from sponsorship funding to the membership entitlement it supports. Reconcile deposits, reversals, and payments against source events. Financial staff review acknowledgment and receipt policies before issuing documents.
- Integrate Stripe through hosted payment workflows only after approval. Verify webhook signatures over the raw body, deduplicate and reconcile events, and keep provider IDs unique. Keep payment card details at the processor. Use provider-neutral records and an outbox for retries and future CRM/accounting sync. Scope external exports to fields needed and audit each transfer.
- Keep eventual AI provider calls on a server-side adapter. Track reply and token units and estimated costs by opaque member ID. Keep the approved starting limits of 20 replies per premium member and a $25 platform cap. Free trials default to zero. Treat higher budgets and allowances as separately approved policy changes. Reserve budget before provider calls, reconcile usage, and notify at thresholds. Version knowledge base entries, instructions, and safety policy drafts, require review before publishing, and support rollback.
- Future email integration keeps consent history, suppression, and notification categories in D1. Check opt-in and unsubscribes immediately before sending marketing mail. Verify provider callbacks and deduplicate sends. Keep event registration and check-in separate from marketing consent. Use minimal attendee and volunteer details, and keep payment for future paid events in its own reporting category.

## Permission model

Grant read and write scopes separately. Show role-specific aggregates and pages only after server authorization.

| Role | Proposed scopes |
| --- | --- |
| Super Administrator | Staff assignments and revocation, security configuration and audit review. Operational data requires its corresponding permissions. |
| Administrator | Operational overview, cross-team task coordination and approved operational workflows. |
| Membership Manager | Basic member records, status, sponsorship assignment and privacy-request intake. |
| Financial Manager | Subscription and donation ledgers, reconciliation, acknowledgment and receipts. |
| Content Manager | Educational and knowledge base content, and draft AI instructions and safety policy. |
| Volunteer Coordinator | Events, attendance and volunteer assignments with limited participant details. |

All roles are excluded from private member conversations by default. Treat bulk export, suspension, deletion, budget changes, and sensitive policy publication as separate grants. Require recent MFA, a recorded reason, and appropriate approval for destructive or high-impact actions.

## Security and privacy before live data

- Enforce HTTPS, secure scoped sessions, CSRF protection, request validation, rate limits, and private caching directives. Store credentials in Cloudflare secrets. Verify platform encryption at rest and use application-layer encryption for narrowly scoped fields that warrant it, with keys managed separately from the data.
- Minimize contact data and exclude child, court, health, and family details from staff records unless an approved workflow genuinely requires them. Assign explicit retention windows and accountable owners. Preserve required financial records while honoring deletion of unrelated member PII and restricting backup access and retention.
- Record actor ID, capability, target, timestamp, outcome, and a safe change summary in a restricted append-only audit trail. Keep secrets and personal content out of logs. Perform authorization tests for other-role access, cross-account access, exports, disabled staff, and bypass paths before activating staff accounts.
- Generate future authorized CSV exports on the server with field allowlists, rate and size limits, spreadsheet-formula protection, and audit records. Avoid long-lived download links. Rehearse backup restoration and incident response before using real data.

## Estimated operating costs

The local prototype has no incremental service cost. A small staff pilot could fit in Cloudflare Workers, D1, and Access free tiers, subject to staff count, identity-provider requirements, and usage limits. D1's Free tier currently includes 5 million rows read and 100,000 rows written per day. Workers Paid starts at $5/month if approved later. Monitor read and write counts and consider identity and transactional email quotas before onboarding. Processor fees and model usage remain separate, and no new subscriptions are needed for this prototype. The previously approved $25 Guide budget is a future ceiling, with no API charges in this review.

[Cloudflare Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) · [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) · [Cloudflare Zero Trust plans](https://www.cloudflare.com/plans/zero-trust-services/) · [Stripe pricing](https://stripe.com/pricing)

## Next milestone

Review the screens and least-privilege role matrix. Then build an authenticated staff preview with fictional data, isolated D1 migrations, audit recording, and server-side permission tests. Add membership support first, then billing and donations in test mode, followed by Guide management, consent-aware communications, and events. Activate each integration only after approval and verification. Keep the official domain unpublished during review.
