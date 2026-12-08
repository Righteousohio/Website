# Membership foundation proposal

The static review routes are `/members/` and `/members/staff-preview/`. Native disclosure controls show sample content and account, subscription, and privacy workflows. Both routes are review artifacts containing fictional records. They have no forms, storage, or external service connections.

## Proposed architecture

- **Website and API.** Keep the Astro public site and use same-origin Cloudflare Pages Functions for member routes and API requests. Render personalized views through authenticated handlers. Keep member and staff responses private and send `Cache-Control: no-store`. Use isolated preview and production bindings and credentials.
- **Accounts.** Use a managed OIDC provider for registration, verified email, recovery, and optional member passkeys or MFA. Require MFA for administrators. Use Authorization Code with PKCE, strict redirect URIs, issuer and audience validation, state and nonce. Map the verified provider issuer and subject to an internal random member ID. Issue an opaque, short-lived session cookie with `Secure`, `HttpOnly`, `SameSite=Lax`, path `/`, and no Domain attribute. Store only a digest of the session token, rotate on login and privilege changes, revoke on logout or deletion, and verify request origin plus CSRF protections for writes.
- **Storage.** Put private profiles, resource bookmarks, conversations and messages, subscription projections, entitlements, session records, deletion requests, and audit records in D1. Use migrations, indexed foreign keys and ownership predicates, and bound SQL parameters. Keep planner entries and personal development goals in future member-owned tables. Collect only essential account fields. Keep provider IDs and billing status in D1 while Stripe holds payment information.
- **Payments.** Use Stripe-hosted Checkout and Customer Portal. Create both sessions on the server for the signed-in member, using the configured USD monthly price ID for **$7.75** and the member's stored Stripe customer ID. Use a raw-body signature check and timestamp tolerance for webhooks. Deduplicate events and atomically update the entitlement projection with the processed-event record. Read the current Stripe subscription when processing out-of-order events, and reconcile missed events. A checkout return shows pending until the server verifies entitlement.
- **AI.** Route Guide requests to a server-side provider adapter, with Anthropic as an option. Keep the key in a Cloudflare runtime secret. Require eligibility before calling the provider, enforce per-member rate and token limits and global spend controls, minimize personal data sent to the provider, and allow members to opt in to saving a conversation. Use reviewed resources and clear educational boundaries for sensitive legal, health, and safety questions.

## Server access rules

| Operation | Required server checks |
| --- | --- |
| Read or update profile, dashboard, bookmarks | Verify a live session and scope each query to the current member. |
| Create or continue a Guide conversation | Verify session, current premium entitlement, usage limits, and ownership for any existing conversation before issuing a provider request. |
| Read or save premium conversation history | Verify session, current entitlement, and conversation ownership. |
| Export or delete account data | Verify ownership and recent reauthentication. Members who downgrade can still request an export or deletion. |
| Admin membership actions | Verify staff role and MFA separately from subscription status, restrict actions by permission, and log who did what. Exclude private transcripts from staff membership views. |

Treat free membership as the server default. Grant premium after verified payment for the configured plan, through the paid-through date. A cancellation scheduled for period end retains access through that date. Expired, unpaid, revoked, or unverified access fails closed. Plan labels and claims from the browser are display information. Return `401` when there is no session and `403` when a signed-in member lacks the required entitlement. For inaccessible member-owned objects, return `404` to avoid exposing their existence.

Before live use, verify cross-account isolation, revoked sessions, out-of-order and duplicate webhook delivery, and that a free or expired account cannot trigger provider calls even with direct API requests. Separate staff support and privileged administrative actions. Decide retention limits and export format, and implement an idempotent deletion workflow that revokes sessions, handles subscriptions, removes or anonymizes member data, and documents limited retention for backups and legally required records. Keep secrets and private transcripts out of logs, analytics, and public caches.

## Illustrative monthly costs (USD)

| Item | Estimate and assumptions |
| --- | --- |
| Prototype | No incremental service costs. |
| Cloudflare Pages, Functions, and D1 | Potentially $0 during a small pilot within Free plan limits. Paid Workers starts at $5/month if approved later. |
| Managed identity and email | Budget $0 for a small pilot only if the selected provider's free plan covers active users and verification email. Confirm the provider, quotas, and upgrade price before committing. |
| Stripe | About $0.58 per successful $7.75 subscription renewal at standard U.S. domestic online card and pay-as-you-go Billing rates (2.9% + $0.30 plus 0.7%). About $58 for 100 renewals. |
| Anthropic example | Haiku 4.5 at $1 per million input tokens and $5 per million output tokens. About $0.004 for a reply using 2,000 input and 400 output tokens, or $8 for 2,000 replies. Count prior messages and system instructions in the input budget. |

At 100 paid members with one renewal each and 20 example replies per member, estimated variable cost is about **$66/month** before taxes, refunds, international card fees, email or identity overages, and any fixed infrastructure costs. Usage is illustrative and should be capped before a pilot.

[Cloudflare Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) · [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) · [Stripe Billing pricing](https://stripe.com/billing/pricing) · [Claude API pricing](https://platform.claude.com/docs/en/about-claude/pricing)

## Decisions for approval

Approve the prototype and the proposed free and premium scope, choose the identity provider and retention policy, and set the pilot usage budget. Then build member auth and data isolation with synthetic fixtures. Use only sandbox billing and a simulated AI adapter until the integrations are separately approved.

## Approved settings and local milestone

Auth0 Free is the selected candidate for live identity, subject to confirming verified-email delivery and staff MFA before real registration. The local milestone uses fictional account selection and server-issued sessions to exercise the access rules before configuring Auth0. The frontend accepts only predefined topic choices. A fictional paid-through date stands in for verified subscription state, and the Guide returns a prewritten result.

Use the same-origin Cloudflare Worker in `sandbox/` with an isolated local D1 database to test access enforcement and hourly expiration cleanup. The public Astro site and its existing Pages setup remain independent of this sandbox. The sandbox API requires the explicit sandbox flag and a loopback hostname. Use only the local Wrangler commands.

Guide history is retained for 90 days from the time a member chooses to save a reply. Expired records are omitted immediately and purged on authorized history or export requests and by the hourly cleanup handler. The sandbox supports viewing and deleting saved records and exporting them from their owning account. Production export, deletion, backup handling, and recent identity confirmation remain to be implemented.

The pilot limits are 20 replies per premium member and a $25 platform budget per UTC calendar month. The sandbox atomically reserves a simulated $0.01 per allowed reply against both limits, independent of whether the reply is saved. Before enabling a provider, replace this simulated amount with a conservative per-request cost bound based on the selected model and token limits, preserve the atomic reservation, and reconcile actual usage without allowing concurrent requests to exceed the cap.

## Staff CRM and communications

The [member CRM and communications roadmap](member-crm-roadmap.md) records the current admin prototype, the protected staff prerequisites, and the simulated messaging milestones for review before implementation.
