# Righteous Society

Where fathers find their way. This is the Phase 1 website for the nonprofit Righteous Society.

## Local development

Use Node.js 24 LTS, as specified in `.node-version`.

```sh
npm ci
npm run dev
```

Open the local URL Astro prints. Run `npm run check` for Astro and TypeScript diagnostics, `npm run build` to generate `dist/`, and `npm run preview` to review the production build locally.

## Project structure

- `src/pages/` contains the homepage, THE GUIDE preview, one template for the remaining sections, and a 404 page.
- `src/content/sections.ts` holds section titles, descriptions, and routes.
- `src/layouts/` and `src/components/` share metadata, navigation, and the footer.
- `src/styles/site.css` defines the official Black-Gold palette, self-hosted Montserrat styles, spacing, and shared patterns.
- `public/` holds the editorial illustration and Cloudflare response headers. The homepage photograph is an AI-generated illustration.
- [THE GUIDE architecture](docs/the-guide.md) describes the proposed backend and safeguards.

## Brand assets

The header and footer display the organization name in plain text while the standalone primary RS lockup and secondary compass files are pending. Use the original lockup for the header and footer and the original compass for THE GUIDE and educational resources. Preserve the supplied artwork, proportions, colors, and clear space.

## Private review

To review a production build on your own computer, run `npm ci`, `npm run build`, and `npm run preview`. Open the local address Astro prints. The default preview listens on localhost.

For an owner-only preview in Codex Cloud, add HTTP preview port `3000` in the environment settings and apply it to this chat. Build the site, then run `npm run preview -- --host 0.0.0.0 --port 3000 --strictPort`. Use the authenticated URL shown for the environment's HTTP preview.

## Cloudflare Pages deployment

Follow the [protected preview runbook](docs/cloudflare-preview.md) to connect GitHub and test the site behind Cloudflare Access. The static build uses Node.js 24 and writes to `dist/`, including the Pages `_headers` file. The preview requires no application secrets. Domain activation requires separate approval.

Phase 1 has no contact submission, donations, merchandise checkout, or AI service. When official content is available, update each section and verify contact information before publication.

## Cinematic homepage review

This branch applies the cinematic design to the homepage only. Motion uses native CSS and IntersectionObserver, with a reduced-motion mode and a plain static fallback. The homepage Guide demo swaps between three prewritten examples in the browser. The sample price is informational. The homepage photographs are generated editorial illustrations. Use approved standalone logo and compass artwork when available.

### Original brand artwork

Add the unmodified original files to `public/brand/` using the filenames in [the artwork guide](docs/brand-artwork.md). The header and footer use the primary mark, and the homepage Guide section and THE GUIDE page use the compass. The reveal animates the compass wrapper only, and the artwork remains static with reduced motion enabled. The site displays the organization name as text until the primary file is available.

## Father’s Log prototype

Open `/members/fathers-log/` from the member dashboard to try fictional records, calendar, filtering, and report exports. See the [Father’s Log architecture and roadmap](docs/fathers-log.md) for the production proposal.
## Membership prototype

Open `/members/` for the sample member dashboard and `/members/staff-preview/` for the staff concept. See the [membership foundation proposal](docs/member-platform.md) for authentication, server-side entitlements, and cost estimates.

## Run the local membership sandbox

```sh
npm ci
npm run sandbox:db
npm run build
npm run sandbox:dev
```

Open `http://127.0.0.1:8787/members/sandbox/` (or use the port Wrangler prints). Select a fictional account, then try a Guide reply with Community, Premium, and Expired membership. Only Premium should receive a reply. Select the save checkbox to try saved history. Data stays in the local D1 state directory. `npm run sandbox:check` type-checks the Worker.

### Optional Auth0 development sign-in

See the [Auth0 development setup](docs/auth0-development.md) for local-only test sign-in, server-side secret setup, and the expected callback and logout URLs.
## Administration portal prototype

Run `npm run admin:dev` for the separate CRM prototype. See the [administration review and architecture](docs/admin-portal.md) for build commands, current functionality, security, integrations, and cost estimates.

## The Journey design system

Read the [design system](docs/design-system.md) and [development instructions](AGENTS.md) before visual changes. The design checkpoint is `checkpoint/the-journey-before-design`.
