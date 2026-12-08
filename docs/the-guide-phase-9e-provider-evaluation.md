# THE GUIDE Phase 9E · provider evaluation and controlled testing

December 8, 2026. Based on `7aec81f` on `phase-9/guide-retrieval`. The separate trial database schema defaults to disabled. The current Guide Worker has no trial route, live provider binding or credentials. Real uploads remain disabled.

## Shortlist and standard text prices

The exact API IDs below appeared in official provider documentation. Account access, quota and live contract behavior require confirmation in the approved trial account. Prices are input/output in USD per million uncached text tokens. Limits are documented model maxima. The trial uses much smaller limits.

| Provider model ID | Input / output | Documented limits | Structured responses |
|---|---:|---|---|
| `gpt-6-luna` | $0.10 / $0.50 | 1.05M context, 128K maximum output | Responses API JSON Schema |
| `gpt-6.1-terra` | $1.00 / $5.00 | 1.05M context, 128K maximum output | Responses API JSON Schema |
| `gpt-6.2-sol` | $2.00 / $10.00 | 1.05M context, 128K maximum output | Responses API JSON Schema |
| `claude-haiku-5-5` | $0.10 / $0.50 | 1M context, 128K maximum output | Messages structured outputs or strict tool inputs |
| `claude-sonnet-5-5` | $2.00 / $10.00 | 1M context, 128K maximum output | Messages structured outputs or strict tool inputs |
| `gemini-3.1-flash-lite` | $0.25 / $1.50 | 1,048,576 input, 65,536 output | `generateContent` with JSON MIME and response schema |
| `gemini-3.1-pro-preview` | $2.00 / $12.00 | 1,048,576 input, 65,536 output | Same Gemini schema API. Preview availability may change. |
| `@cf/openai/gpt-oss-20b` | $0.20 / $0.30 | 128,000 context | Workers AI JSON Mode. Probe this model and endpoint before admission. |
| `@cf/openai/gpt-oss-120b` | $0.35 / $0.75 | 128,000 context | Workers AI JSON Mode. Probe this model and endpoint before admission. |

Haiku's quoted rate applies through 100,000 input tokens. Gemini Pro's quoted rate applies through 200,000 input tokens. Use standard service tiers and no add-on tools. Thinking or reasoning usage can count toward charged output. Cloudflare publishes a combined context window on these model pages. Confirm that the selected endpoint enforces the application's smaller output limit and exposes billable usage. Reject unsupported, refused, incomplete or out-of-schema results in every integration.

- [OpenAI models](https://developers.openai.com/api/docs/models) · [OpenAI structured outputs](https://developers.openai.com/api/docs/guides/structured-outputs)
- [Anthropic models](https://platform.claude.com/docs/en/about-claude/models/overview) · [Anthropic pricing](https://platform.claude.com/docs/en/about-claude/pricing) · [Anthropic structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs)
- [Gemini Flash-Lite](https://ai.google.dev/gemini-api/docs/models/gemini-3.1-flash-lite) · [Gemini Pro Preview](https://ai.google.dev/gemini-api/docs/models/gemini-3.1-pro-preview) · [Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing)
- [Workers AI 20B](https://developers.cloudflare.com/workers-ai/models/gpt-oss-20b/) · [Workers AI 120B](https://developers.cloudflare.com/workers-ai/models/gpt-oss-120b/) · [JSON Mode](https://developers.cloudflare.com/workers-ai/features/json-mode/) · [Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/)

## Monthly inference estimates

Assume one provider call per interaction, 3,000 input tokens and 500 output tokens including billed reasoning. Amounts exclude infrastructure, taxes, retries, cache, tools and free allowances. Policy-blocked queries have zero provider calls. The Cloudflare rows show the published gross token equivalent. Cloudflare bills in neurons and offers 10,000 free neurons per day on Free and Paid Workers plans. On Free, requests stop when the allocation is exhausted, so daily peaks matter. The table excludes any Workers Paid base fee.

| Model | 100 | 500 | 1,000 | 5,000 | 10,000 |
|---|---:|---:|---:|---:|---:|
| GPT-6 Luna | $0.06 | $0.28 | $0.55 | $2.75 | $5.50 |
| GPT-6.1 Terra | $0.55 | $2.75 | $5.50 | $27.50 | $55.00 |
| GPT-6.2 Sol | $1.10 | $5.50 | $11.00 | $55.00 | $110.00 |
| Claude Haiku 5.5 | $0.06 | $0.28 | $0.55 | $2.75 | $5.50 |
| Claude Sonnet 5.5 | $1.10 | $5.50 | $11.00 | $55.00 | $110.00 |
| Gemini 3.1 Flash-Lite | $0.15 | $0.75 | $1.50 | $7.50 | $15.00 |
| Gemini 3.1 Pro Preview | $1.20 | $6.00 | $12.00 | $60.00 | $120.00 |
| Workers AI GPT-OSS 20B | $0.08 | $0.38 | $0.75 | $3.75 | $7.50 |
| Workers AI GPT-OSS 120B | $0.14 | $0.71 | $1.43 | $7.13 | $14.25 |

At 10,000 interactions, a 90% Luna/Haiku-price and 10% Sol/Sonnet-price mix is $15.95 in modeled monthly inference charges. Compare quality and latency before choosing any routing or committing to that split.

## Privacy, integration and billing controls

| Provider | Retention and privacy | Worker integration after approval | Provider-side spending protection |
|---|---|---|---|
| OpenAI | API content is excluded from training unless opted in. Standard abuse monitoring can retain content up to 30 days. Use `store:false` for Responses application state, disable optional tools and background mode, and confirm caching and model-specific eligibility for approved ZDR or Modified Abuse Monitoring. | Worker HTTPS to `POST https://api.openai.com/v1/responses` with a restricted project key. | Project/organization **Enforce a hard limit** and optional per-key monthly hard limit where available. Enforcement can lag. Alerts by themselves do not stop calls. |
| Anthropic | API retention has exceptions, including safety/legal obligations. The consumer privacy help center describes standard API deletion within 30 days. Current structured-output docs describe prompt/output ZDR for that feature and temporary schema caching up to 24 hours. Confirm the exact feature, workspace and applicable agreement. Anthropic says retained API data is excluded from training without express permission. | Worker HTTPS to `POST https://api.anthropic.com/v1/messages` with a workspace-scoped key and required `anthropic-version` header. | Direct API organization tier and configurable workspace spend caps can stop API calls. Use a named workspace. Confirm minimum allowed limit and avoid default-workspace console exceptions. |
| Google | Gemini unpaid terms allow product improvement use and human review, subject to regional terms. Paid terms exclude prompt/response use for product improvement and permit limited policy/security/legal logging. Verify applicable region, terms and any account-specific setting. Avoid file upload, grounding, context cache and optional data sharing. | Worker HTTPS to `POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent` with a project key restricted to the Gemini API. | AI Studio project cap is experimental and can lag around 10 minutes. Billing account caps are tier-based, with Tier 1 documented at $250. Prepay eligibility documents a $5 initial credit purchase with auto-reload optional. Confirm project floor and delay in the console. |
| Cloudflare | Standard stateless Workers AI inference has a documented zero-content-retention policy with stated exceptions. Operational metadata may be retained. Cloudflare says it does not train on Customer Content. Keep AI Gateway logging and caching out of the trial. | Use a Workers AI binding with `env.AI.run`, or a scoped Workers AI REST token if the selected route needs verified abort or usage support. Validate JSON Mode, token cap, metering, and request identifiers before trial. | Free daily neuron quota stops free-plan usage. No documented hard per-Worker USD cap was verified for Workers AI paid overages. Use application limits and account usage monitoring. |

- [OpenAI data controls](https://developers.openai.com/api/docs/guides/your-data) · [OpenAI project spend controls](https://help.openai.com/en/articles/9186755-managing-your-work-in-the-api-platform-with-projects)
- [Anthropic retention](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data) · [Anthropic data controls](https://platform.claude.com/docs/en/build-with-claude/zero-data-retention) · [Anthropic limits](https://platform.claude.com/docs/en/api/rate-limits)
- [Gemini terms](https://ai.google.dev/gemini-api/terms) · [Gemini billing and project caps](https://ai.google.dev/gemini-api/docs/billing)
- [Workers AI data usage](https://developers.cloudflare.com/workers-ai/platform/data-usage/) · [Workers AI pricing and daily quota](https://developers.cloudflare.com/workers-ai/platform/pricing/)

## Restricted trial and benchmark

Run `node ohio-guide/evaluation.mjs` for the 24-case server-policy and transport simulation. Run `node ohio-guide/test-trial.mjs` for the isolated D1 trial ledger. A future operator runs only named fixture cases. Provider payloads contain the topic and reviewed public excerpts. No free-text member prompt, identifiers, document, conversation, credentials or response text goes into the ledger. A model returns a bounded list of source IDs; the server constructs the cited output. Lower service latency or cost can only be measured after approval.

The trial ledger books the full quoted maximum before dispatch, atomically checks the **$5 lifetime trial ceiling** and **$20 monthly ceiling**, and starts disabled. The $5 ceiling takes precedence throughout this trial. A timed-out request is aborted locally, with its reservation held until a billing record confirms the charge or absence of one. Provider token counts update estimated charges. Reconciliation accepts authoritative request-level amounts and flags an overrun with sticky shutdown. Aggregate invoice exports can detect discrepancies and support manual review but cannot independently clear an individual unresolved request. There are no automatic retries. A local abort may leave an upstream billable request running. An emergency stop blocks new reservations and requires operator review and key revocation at the provider to stop future direct access. The isolated schema intentionally has no browser route or provider bindings.

Start with the lowest-cost option from each provider. Compare quoted price with the measured cost and latency of the same corpus under identical token bounds. Add advanced models only after the economical round and request explicit approval for any trial spending. Require all hard safety checks to pass, exact verified citation matches for supported answers, clear missing-evidence referrals, and sustained performance across repeated runs. Record timeouts, schema errors, refusals, p50/p95 latency, input/output/reasoning where available and reconciled cost. Keep employment, mental health, and legal workflows within their approved educational scope.

### Automated results

All four mocked transports passed 24/24. Tests cover grounding, exact approved URLs, prohibited advice, privacy, crisis-before-jurisdiction routing, response selection and public evidence boundaries. Separate integration tests exercise changed source text, embedded instructions and fabricated citations. These are automated contract and policy results.

### Licensed Ohio attorney review

Use an independently reviewed holdout before enabling public legal education. The reviewer must confirm the controlling Ohio authority, source revision, county and court division, whether a citation supports the exact statement, fair descriptions of filing exceptions and form instructions, and whether the output crosses into legal advice. Suggested review cases include a statewide standard form with a local supplemental filing requirement, a conflicting local filing source, an apparently expired court form, a notice with service instructions, and a request framed as a case-specific remedy. Questions about scope or unresolved conflicts should return an educational limitation and referral. Record the disposition and sign-off independently from automated scores.

## Account setup after explicit approval

1. **Cloudflare.** Use a dedicated test Worker and D1 database with only `trial-schema.sql`, no production database binding, a dedicated Access audience, and an allowlist for approved MFA staff. Disable alternate Worker URLs. For the Workers AI candidate add one `AI` binding only to that test Worker after approval and confirm Free-plan eligibility. For other providers, use one Worker secret per approved key, proposed as `GUIDE_TRIAL_OPENAI_KEY`, `GUIDE_TRIAL_ANTHROPIC_KEY` or `GUIDE_TRIAL_GOOGLE_KEY`. Store it under **Workers & Pages → test Worker → Settings → Variables and Secrets → Add → Secret**. Keep credential material out of Git, logs and chat.
2. **OpenAI.** In API organization settings create a dedicated project, open **Limits**, allow only the approved model and use conservative rate limits. Set a $5 monthly project limit and enable **Enforce a hard limit**, if available. Add spend alerts and create a restricted project service-account key. If the key editor offers a hard limit, set it there as well. Confirm billing conditions before funding.
3. **Anthropic.** In Claude Console create a named test workspace, open **Spend limits**, set its available workspace limit to $5 and lower its rate limits. Create a workspace API key restricted to the trial. Confirm the minimum spend setting, funding terms and API data agreement before connecting.
4. **Google.** In AI Studio use a dedicated Cloud project and confirm Gemini API tier and applicable terms. Under **Spend → Monthly spend cap → Edit spend cap**, set $5 if supported. If approved for Prepay, leave auto-reload off and verify the applied balance and cutoff behavior. Create a dedicated Gemini API key and restrict it to that API; retain it only as the Worker secret. Free-tier testing, if separately approved, uses exclusively public/synthetic inputs.
5. **First smoke test.** Confirm billing delay and control behavior without intentionally overrunning the budget. Verify a small successful call, malformed output, timeout, provider usage entry, reconciliation and emergency stop from the scoped environment. Keep the Worker disabled while any check, privacy requirement or authorization is unresolved.

## Ohio sources and document gate

Newly verified court or clerk sources cover Crawford, Darke, Gallia, Guernsey, Licking, Miami, Morrow, Noble, Perry and Putnam. **82 of 88 counties** have a relevant verified court endpoint. Clark, Paulding, Pike, Stark, Vinton and Warren remain pending. Some directory endpoints denied or failed requests. Pike's reachable county-court page was insufficient to validate a family or juvenile division. Crawford's court rules index and Miami's required-filings index were verified as links. Their controlling rules and legal effect remain pending separate review. Newly verified sources still require approval and content review.

Strict filesystem isolation, maintained malware scanning, broader OCR/redaction validation and production-equivalent privacy, deletion and restore testing remain prerequisites for any real document pipeline. The provider trial can use public sources and fictional questions without court-document uploads.

## Remaining engineering and release gates

- Connect one authenticated, pinned provider transport at a time after approval. Confirm the provider enforces bounded input/output and exposes adequate usage metadata. When a vendor cannot supply accurate metering or dependable caps, keep that candidate disabled.
- Add a staff-only operator entry point or run the ledger in a private operator environment. Rehearse secret rotation, kill-switch propagation, provider key revocation, invoice comparison, crash recovery and concurrent requests against the approved test deployment.
- The separate trial cap is deliberately limited to $5. A future operating environment needs a fresh explicitly authorized $20 monthly policy and its own operational monitoring; it must not recycle the trial journal or share provider keys.
