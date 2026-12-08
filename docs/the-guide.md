# THE GUIDE

Phase 1 uses six prewritten examples and native HTML disclosure controls. It does not accept personal information, send requests, or store a transcript.

## Proposed production request flow

1. The browser sends a bounded request to a same-origin endpoint such as `POST /api/guide`.
2. A Cloudflare Pages Function or Worker checks origin and request size, validates input, applies abuse controls and usage limits, and selects reviewed educational resources.
3. If a provider is approved, the Worker calls it with a runtime secret and a time and token budget. The Worker returns an educational response and vetted resource links. Provider failures should return a helpful fallback with static resources.
4. The browser renders plain text and validated links. It avoids inserting raw model HTML or storing transcripts in browser storage.

Prefer curated materials and link to official local resources for custody and family court questions. Set boundaries for legal and medical advice, and provide reviewed escalation content for urgent safety situations. Test for fabricated referrals, geographic errors, unsafe advice, and inappropriate collection of personal details before enabling open questions.

Keep provider credentials in Cloudflare runtime secrets, separate for preview and production. Never embed them in the bundle or commit them. Avoid logging prompts, transcripts, credentials, or sensitive family information by default. Confirm privacy notice, retention rules, provider terms, and spend controls before enabling the service.

## Ohio specialization

The [Ohio implementation roadmap](the-guide-ohio-roadmap.md) records the current audit and planned Ohio source retrieval, server-side safety, Court Paperwork Assistant, privacy, spending, and acceptance requirements.
