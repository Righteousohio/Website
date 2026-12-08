# Righteous Society launch checklist by service

All live integrations, public registration, payment processing, and paid plans are off. First complete the mandatory protected acceptance items. Each live-channel requirement applies only if that channel is approved for launch.

## Cloudflare and GitHub

**Mandatory**

- Review and push the isolated development branch. Configure a dedicated staff Worker, dedicated CRM D1 binding and branch guard. Keep public, member and staff deployments separate. Apply CRM migrations 0001 through 0003 in order. Confirm no alternate URL exposes the Worker or assets.
- Add Access to the exact staff host covering all paths. Restrict reviewers. Bind the member Worker to the admin Worker’s named `MemberCrm` entrypoint in development. Use sample contacts and approved reviewers only. Verify unauthorized requests, asset access, cross-member checks, CSRF, and staff revocation.
- Set `SMS_MONTHLY_LIMIT_MICROS` and `SMS_ESTIMATED_SEGMENT_MICROS` using approved USD micros only for the simulator during rehearsal. Defaults are $10 per UTC month and $0.015 estimated per outbound segment. In production, settle on a spend policy that includes applicable provider fees, and reconcile actual provider invoices separately.
- Confirm backup retention for the selected plan, run a fresh isolated D1 restore test, and approve retention and recovery steps. Validate the chosen dataset size against paginated reads and the Worker/D1 write-path limits. Add indexed per-recipient claiming and reconciliation before connecting a provider. [Retention and recovery procedure](crm-recovery.md)
- If signing SMS fixtures in an isolated test, use a random secret of at least 32 bytes as `SMS_FIXTURE_HMAC` in the admin Worker and the fixture sender only. The named `SmsFixtureIngress` service is for test events.

**Optional upgrades:** Start with eligible Workers, D1 and Access Free usage. Consider Workers Paid (from $5/month), Queues for higher dispatch volume, and independent restricted object storage only after validating capacity and retention needs. [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) · [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/)

## Auth0 and staff identity

**Mandatory**

- Preserve the current member Auth0 application, secrets, domains and sessions. Keep public signup closed. Verify the dedicated staff identity path supplies signed MFA evidence accepted by the Worker. If Access does not supply a recent signed `amr` and `auth_time`, implement and test a verified staff OIDC assurance flow before staff activation.
- Seed server-owned staff roles and rehearse removal, expiry, audience mismatch and privilege boundaries. Use separate credentials and certificate rotation procedures for staff identity. Never send secrets through chat or commit them.

**Optional upgrades:** Check the existing eligible Free tier for member usage. Confirm MFA and assurance features before choosing a staff plan. Consider phishing-resistant authenticators and centralized lifecycle provisioning as staff needs grow. [Auth0 pricing](https://auth0.com/pricing)

## Twilio SMS

**Mandatory for live SMS**

- Obtain approval for spend, consent wording, sender and intended geography. Verify sender registration and fees, including U.S. A2P 10DLC or toll-free verification as applicable. Configure a two-way number, Advanced Opt-Out, delivery callbacks and approved recipients.
- Implement a dedicated provider endpoint with Twilio's native signature checks over the exact request URL and required data. Map the verified sender and recipient to the intended tenant and contact. Deduplicate by provider IDs, persist STOP before acknowledging it, and recheck suppression before dispatch.
- Confirm how the chosen API resolves uncertain send acceptance. Reconcile unknown outcomes before any retry. Test carrier failure, segment costs, sender and carrier fees, spending controls, and inbound receipt replay. Store API and webhook secrets in Cloudflare only.

**Optional upgrades:** Keep simulated SMS at $0. Twilio trials are suitable only for eligible test scenarios with provider limits. Begin any approved live pilot with low-volume usage-based SMS. At $0.0083 per segment, 600 single segments are about $4.98 before sender rental, carrier surcharges, fees and taxes. [Twilio pricing](https://www.twilio.com/en-us/sms/pricing/us)

## Resend email

**Mandatory for live email**

- Verify the sending domain and DNS authentication. Create a scoped sending key, approved sender, and signed webhook endpoint. Separate marketing consent from operational notices. Support unsubscribe and suppress complaints and hard bounces before retry.
- Test delivery, event replay and authentication with approved recipients. Confirm provider and D1 eligibility, outbound idempotency, acceptable daily volume, and recipient privacy. Confirm costs and approvals before upgrading.

**Optional upgrades:** Evaluate the eligible Free plan first (published limit of 3,000/month and 100/day at review). Pro starts at $20/month for 50,000 emails. Evaluate Broadcasts and its contact pricing only if newsletter operations justify it. [Resend pricing](https://resend.com/pricing)

## THE GUIDE

**Mandatory for live AI**

- Keep the scripted GUIDE preview as the launch-safe default. Approve the model provider, knowledge sources, educational boundaries, privacy policy, limits and crisis guidance before enabling provider calls.
- Store any provider key in a separate server-side Worker secret. Enforce verified member entitlement, usage reservations, global cost limits, private conversation ownership, and consent for any additional data sharing. Test refusal and escalation boundaries, leakage prevention, timeout and spend enforcement.

**Optional upgrades:** After separate approval, pilot a lower-cost model with tightly capped token and request budgets before considering premium models, retrieval services, or paid observability. No live AI provider or billing account is needed for the scripted preview.
