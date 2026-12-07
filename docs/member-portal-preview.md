# Phase 7 private member portal

The Phase 7 Worker is isolated from the Phase 6 sign-in preview. It serves an invitation-only sign-in, dashboard, program navigation, profile and account settings, and written examples for THE GUIDE. The Phase 6 routes and public Astro pages keep their existing behavior.

## Review locally

Use Node 22.12 or later. Run `npm ci`, `npm run sandbox:check`, and `npm run sandbox:test`. The tests run the real Worker entry points in Miniflare with isolated D1 databases and signed fictional Access and Auth0 assertions. They exercise Jordan and Marcus as distinct members. No live identity provider is contacted. Set `MEMBER_SCREENSHOTS` to a writable directory when running the member test to capture the desktop and mobile layouts with Chromium.

The portal uses the existing fatherhood road photograph, Montserrat and the approved black, gold, ivory, and charcoal palette. The repository has no standalone official RS or compass files. The sign-in and dashboard use the organization name in Montserrat pending the original artwork.

## Identity, sessions, and account settings

Each pre-provisioned row in `portal_members` has a stable, opaque internal member ID, an Auth0 identity digest, a Cloudflare Access principal digest, and an active flag. Generate the identity digest as base64url SHA-256 of the UTF-8 JSON array `[issuer, subject]`, using the configured issuer including its trailing slash. Generate the Access digest the same way from `[lowercase team domain, Access JWT sub]`. Use a random UUID for the internal ID. Treat both digests and the corresponding source identifiers as private. Provision them out of band and never accept them from a profile form.

Successful Auth0 verification issues an opaque session only when the verified identity and current Access principal match the same active invitation. Every protected request joins the unexpired D1 session to that invitation. Profile writes repeat this authorization in the update itself and accept only the fictional display name and the dashboard GUIDE preference. Changing the active flag to zero blocks existing sessions immediately. Delete that identity's session rows when revoking an invitation before considering any later reactivation. The app does not expose a member listing, arbitrary member-ID lookup, registration, external AI, or payment routes.

The cookie stays scoped to `/auth/`. Logout requires a same-origin POST, revokes the D1 session, clears the browser cookie, and redirects through Auth0 back to the sign-in page. Cloudflare Access retains its separate session.

## Deployment plan for approval

1. Keep the Phase 6 Worker and its D1 database in place. Prepare a separate `righteous-society-member-dev` Worker and D1 database. Apply `sandbox/migrations/0002_auth0_dev.sql` and `sandbox/member-migrations/0003_members.sql` in order to the new database. Provision only fictional invitations.
2. Configure a Cloudflare Access self-hosted application protecting every path at `members-dev.righteoussociety.org`. Restrict the allow policy to authorized reviewers. Use that application's audience and keep Workers.dev and preview URLs disabled.
3. Prepare a Regular Web Application with an Auth0 connection that disallows public signup. Use RS256 and Client Secret (Post). Allow `https://members-dev.righteoussociety.org/auth/callback` as the callback and `https://members-dev.righteoussociety.org/members/` as the logout URL. Keep the apps and allowlists used by Phase 6 in place.
4. Configure `APP_ORIGIN=https://members-dev.righteoussociety.org`, the existing development tenant as `AUTH0_ISSUER` with trailing slash, the Phase 7 `AUTH0_CLIENT_ID`, `AUTH0_CLIENT_SECRET` as a Worker runtime Secret, `ACCESS_TEAM_DOMAIN` and `ACCESS_AUDIENCE`. Set `AUTH0_DEV_ENABLED=true` only after confirming Access protection. The invitation table replaces the Phase 6 single-subject variable.
5. Set the build variable `MEMBER_PREVIEW_D1_DATABASE_ID` to the new database's UUID. The deploy command is `npm run sandbox:member-preview:deploy`. Keep `keep_vars` enabled and use the repository root. Target only `phase-7/branded-member-portal`, with the build guard below.

```sh
test "${WORKERS_CI_BRANCH:-}" = "phase-7/branded-member-portal" && test -n "${WORKERS_CI_COMMIT_SHA:-}" && test "$(git rev-parse --verify HEAD)" = "$WORKERS_CI_COMMIT_SHA" && npm run sandbox:check && npm run sandbox:test
```

The designated deployment can be rehearsed with a dry run and a fictional nonzero database UUID. After approval and deployment, verify cloud-side login for both testers, member separation, direct-route denial after logout, and rejection of uninvited accounts. Keep the public domain out of the deployment.
