# CRM production setup checklist

For the approval sequence by service, use the [launch checklist](crm-launch-checklist.md).

The Phase 8 implementation is a fictional-data build. It does not open signup, send messages, process payments, or provision accounts. The owner-only browser rehearsal is a separate build. This revision is tested locally and is not deployed.

## Accounts, credentials, and manual setup

| Account | Configuration | Runtime values and secrets |
| --- | --- | --- |
| GitHub | Review and push the development branch. Restrict who can deploy. Use distinct CI targets for the staff Worker and member Worker. Pin or verify the approved branch and commit in CI. | Workers Builds GitHub connection or narrowly scoped deployment credential stored in CI. |
| Cloudflare | Create an Access application for the dedicated staff hostname, cover every route, restrict it to approved staff, and enforce MFA. Keep alternate Worker URLs disabled. Create a separate CRM D1 database, apply `admin-crm/0001_crm.sql` and `0002_records.sql` and `0003_hardening.sql`, and configure the `CRM_DB` binding. Preserve the existing member D1. | `ACCESS_TEAM_DOMAIN`, `ACCESS_AUDIENCE`, `CRM_DB`, and `SIMULATED_CRM_ENABLED=true` for the protected rehearsal only. Replace the all-zero database UUID in an isolated deployment config. |
| Auth0 staff identity | Verify the Cloudflare and identity-provider configuration emits signed, current MFA evidence for the staff app. The Worker checks the Access signature, issuer, audience, expiry, signed `amr` containing `mfa`, and signed `auth_time` within 15 minutes. If the live token lacks this evidence, use a separate staff OIDC MFA flow with independently verified, signed assurance before enabling access. Seed active server-side staff roles by verified staff subject and test revocation. Preserve the member Auth0 application. | Access audience plus team domain. Any separate staff OIDC application would require its own issuer, client ID, and Cloudflare runtime client secret and callback configuration. Never reuse the existing member secret. |
| Member Worker | Add a Cloudflare Service Binding named `MEMBER_CRM` targeting the admin Worker’s named `MemberCrm` entrypoint. Use the private binding in the dedicated development deployment only. Test two invited accounts and confirm the public Worker URLs and hostname are inaccessible. Add the same idempotent upsert to the trusted account activation flow if registration is approved later. | No shared secret for the Service Binding. Existing Auth0 and D1 credentials stay in their current Worker. |
| Twilio, only after approval | Select a two-way sender, verify country-specific rules, register U.S. A2P 10DLC or verify toll-free where applicable, enable Advanced Opt-Out, and configure separate signed inbound and status webhooks. Test with approved recipients. | Account SID, scoped API key SID and secret, Messaging Service SID, and webhook verification credential. Store secrets in the dispatch and callback Workers. |
| Resend, only after approval | Verify a sending domain and DNS records, establish sender and unsubscribe policies, and configure signed delivery, bounce and complaint webhooks. Decide whether newsletters use Broadcasts or the same internal campaign outbox. | Scoped sending API key, verified From address, webhook signing secret. Store secrets in the appropriate Workers. |
| Payments | No billing account or credentials are required for this CRM scope. Add paid plans and Stripe only under separate approval. | None for the current build. |

Use fictional contact details through the Cloudflare rehearsal. Test no access for missing or stale MFA, unauthorized roles, wrong hostname, revoked staff, cross-member preferences, and replay. Test suppression between scheduling and dispatch and test concurrent changes. Verify DNS, sender approval, monitoring, recovery, and retention before onboarding real members.

## Cost estimates, USD per month

| Item | Planning estimate |
| --- | --- |
| Current local and simulated build | $0 in new messaging provider charges. |
| Cloudflare Workers, D1, Access | $0 within account limits for a small pilot if available. Workers Paid starts at $5 per account per month if needed. Check Access seat limits, D1 usage and Cron CPU limits against real workload. |
| Auth0 | Potentially $0 on eligible Free usage. Confirm staff MFA, member count, and any required paid-plan features with the tenant before budgeting. |
| Twilio SMS | At an illustrative $0.0083 per segment, 500 outbound plus 100 inbound single segments cost about $4.98 in message charges. Add sender rental, carrier surcharges, campaign fees, registration fees and taxes. Confirm the exact rate for the selected sender type and country. |
| Resend email | Free plan currently lists 3,000 emails/month and 100/day. The published Pro email plan starts at $20/month for 50,000 emails. Check Broadcasts/contact pricing separately. |

Under those SMS assumptions, the usage baseline is approximately $5/month before sender and carrier fees, paid identity features, or higher plans. Adding Workers Paid and Resend Pro would bring that baseline to approximately $30/month before those other charges. No paid services have been activated. [Twilio US SMS pricing](https://www.twilio.com/en-us/sms/pricing/us) · [Resend pricing](https://resend.com/pricing) · [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) · [Cloudflare Access pricing](https://www.cloudflare.com/plans/zero-trust-services/) · [Auth0 pricing](https://auth0.com/pricing)

## Remaining launch gates

- Confirm the signed MFA claims in the real staff identity path and run a staff/auditor acceptance test. The code fails closed if staff identity or required assurance is unavailable.
- Review the scope of contact and message access, audit retention, consent wording, deletion/export workflows, backups and restore, encryption requirements, and service limits. D1 reads for the dashboard are paginated and staff-scoped. The simulator persists independent per-recipient retry and delivery state, but mutation processing still loads a bounded fictional working set. Before live delivery, add provider reconciliation and durable claim leases for external calls, plus direct bounded SQL access on the write path.
- The registration-to-CRM contract is exercised through first entry after verified invite-only activation. Public registration stays closed. Connect any future registration or migration handler only after approval, and reconcile failed enrollment calls before opening signup.
- The inbox groups simulated SMS replies by member. Live inbound replies require signed provider ingress and duplicate-event handling. Add signed status callbacks, provider-backed delivery idempotency or reconciliation, limits, monitoring, and staff approval for bulk sends before enabling providers.
