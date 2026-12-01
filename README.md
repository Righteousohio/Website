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
- `src/styles/site.css` defines the temporary palette, typography, spacing, and shared patterns. The header and footer use the organization name as plain text until the official logo is supplied.
- `public/` holds the editorial illustration and Cloudflare response headers. The homepage photograph is an AI-generated illustration.
- [THE GUIDE architecture](docs/the-guide.md) describes the proposed backend and safeguards.

## Future Cloudflare Pages deployment

After publication is approved, create a Cloudflare Pages project using Git integration and select `Righteousohio/Website`. Set the production branch to the approved branch, the root to the repository root, the Node version to `24`, the build command to `npm run build`, and the output directory to `dist`. The site is a static build and needs no environment secrets. Review the Pages preview and access settings before enabling branch deployments. Attach `righteoussociety.org` in the Pages project's **Custom domains** settings when ready, then verify DNS and HTTPS. The `_headers` file ships with the build.

Phase 1 has no contact submission, donations, merchandise checkout, or AI service. When official content is available, update each section and verify contact information before publication.
