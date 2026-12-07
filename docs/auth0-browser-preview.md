# Protected Auth0 browser test

This dedicated Worker exercises Universal Login with one approved, email-verified test account. It serves only test sign-in and status pages. It has no public website assets, production routes, billing or member data. The existing Sites previews are independent.

The test URL is `https://auth-dev.righteoussociety.org`. The apex domain and `www` stay out of this setup. The Worker fails closed on other hostnames and verifies Cloudflare Access authentication before serving a page or accepting an Auth0 redirect.

## 1. Protect the test hostname

In the Cloudflare dashboard, open **Zero Trust → Access controls → Applications → Add an application → Self-hosted and private** (the label may appear as **Self-hosted**). Add the public hostname `auth-dev.righteoussociety.org` without a path so every route is protected. Use the Free plan if prompted, and create an **Allow** policy for only your reviewer email, with no bypass rules. Copy the application's **Audience (AUD) Tag** and the team domain, such as `your-team.cloudflareaccess.com`. The Access identity is separate from the fictional Auth0 test identity.

## 2. Set up an isolated Worker and database

In **Workers & Pages**, create a **Worker** called `righteous-society-auth-dev` using the GitHub repository `Righteousohio/Website`. Use branch `phase-6/protected-auth0-preview` as the build branch of this separate Worker. Keep the root at the repository root and disable branch preview builds. The build command checks that Cloudflare's Git event came from the protected development branch and that the checked-out commit matches the event. Then it runs the sandbox type check.

```sh
test "${WORKERS_CI_BRANCH:-}" = "phase-6/protected-auth0-preview" && test -n "${WORKERS_CI_COMMIT_SHA:-}" && test "$(git rev-parse --verify HEAD)" = "$WORKERS_CI_COMMIT_SHA" && npm run sandbox:check
```

Use the following deploy command. The config ships without an attached domain or automatic public worker URL.

```sh
npm run sandbox:auth-preview:deploy
```

Under **Storage & databases → D1**, create an empty development database such as `righteous-society-auth-dev`. In the database's **Console**, run the SQL from [the authentication migration](../sandbox/migrations/0002_auth0_dev.sql) once. Use the existing development database if it has already been created and migrated. On its D1 **Overview** page, copy the **Database ID**. In **Workers & Pages → righteous-society-auth-dev → Settings → Builds → Build variables and secrets**, add the Text build variable `AUTH_PREVIEW_D1_DATABASE_ID` with that ID. This is a build variable, separate from the Worker runtime variables below.

The deploy script requires this UUID before it invokes Wrangler and explicitly includes D1 binding `DB` in the upload. The checked-in config uses an all-zero placeholder so a raw Wrangler deploy cannot bind a real database using that file alone. Keep the deploy command above and keep `keep_vars: true` to retain dashboard-managed runtime text values. Keep the Auth0 client secret in the development Worker's runtime secrets. After a deploy, confirm the active version lists `DB` pointing to the existing development database.

## 3. Enter the runtime configuration

On this Worker, open **Settings → Variables and Secrets → Add**. Enter the following development values. Use the **Secret** type for the Client Secret and paste the value directly from Auth0 **Applications → Applications → Righteous Society Member Portal - Development → Settings → Basic Information**. Never put it in chat, GitHub, build variables, or code.

| Name | Type | Value |
| --- | --- | --- |
| `APP_ORIGIN` | Text | `https://auth-dev.righteoussociety.org` |
| `AUTH0_ISSUER` | Text | `https://dev-y4cj5yvoh7axtj2d.us.auth0.com/` |
| `AUTH0_CLIENT_ID` | Text | `rD4CmCsaBdKJP9tz70SRa1twYXNB0Zjs` |
| `AUTH0_CLIENT_SECRET` | Secret | The development application's Client Secret |
| `AUTH0_TEST_SUBJECT` | Text | The email-verified fictional test user's exact **User ID** from Auth0 User Management |
| `ACCESS_TEAM_DOMAIN` | Text | Cloudflare Access team domain without `https://` |
| `ACCESS_AUDIENCE` | Text | The specific Access application's AUD tag |
| `AUTH0_DEV_ENABLED` | Text | Leave unset until the protection check, then set to `true` |

There is no `SESSION_SECRET` to enter. The Worker uses random opaque session tokens with hashed token lookups in D1 and Secure, HttpOnly cookies. Auth0 access and ID tokens are discarded after verification.

## 4. Register redirects and verify access

1. In Auth0, add `https://auth-dev.righteoussociety.org/auth/callback` to **Allowed Callback URLs** and `https://auth-dev.righteoussociety.org/members/` to **Allowed Logout URLs**. Keep the localhost values if you still want local testing. Keep **Allowed Web Origins** and CORS blank. Keep Client Secret (Post) and RS256.
2. In Cloudflare, after the Access application is configured, open the development Worker's **Settings → Domains & Routes → Add → Custom Domain** and attach `auth-dev.righteoussociety.org`. Keep `workers.dev` and preview URLs disabled.
3. Open the test hostname in an incognito window. Verify Cloudflare Access asks for sign-in and verify an unlisted account is denied. With your authorized Access account, the Worker should show that Auth0 is disabled until the flag is set. If the expected protection is missing, leave the flag unset and fix the Access application.
4. Set `AUTH0_DEV_ENABLED=true`. Open `https://auth-dev.righteoussociety.org/members/`, sign in through Access, and select **Sign in with Auth0**. Use only the verified test user. Confirm the success screen, then **Sign out**. The Auth0 test session should end while your separate Access session continues.

Do not use this Worker for staff, billing, parenting records, or live member data. The remaining product integration is to connect verified identities to member IDs and require server-side entitlement and ownership checks on all data routes.

## Temporary callback diagnostics

The diagnostic revision writes `AUTH0_DEV_DIAG` console messages for Access-approved callback requests on the development hostname. The fields are a random per-request attempt ID, stage, outcome, a fixed reason label and, for Auth0's token endpoint, optionally its numeric status. The browser response and authorization checks are unchanged. The messages contain no request data, provider response bodies, raw exceptions, credentials, or identity values.

In **Workers & Pages → righteous-society-auth-dev → Observability → Logs**, open **Live logs** or **Real-time logs**. Start the stream before opening a fresh `/auth/login` in a private browser window. Complete Access and Auth0 sign-in once. Filter for `AUTH0_DEV_DIAG` if the interface supports it, or inspect only console messages carrying that marker. Do not export or share raw invocation/request events, URLs, or headers because platform-generated metadata may contain the callback query. Copy only the diagnostic message's stage, result, reason, and numeric status. The new attempt does not reuse the callback URL.

The stages are environment, callback state, D1 transaction, code exchange, token response parsing, JWT verification, authorized identity and session creation. The final error or rejected checkpoint identifies the stage to investigate. An unfinished start can also identify where the invocation stopped. Set runtime Text `AUTH0_DEV_DIAGNOSTICS=false` after collecting the needed result to turn the custom messages off.

Retry the desired build on the protected development branch or trigger a fresh build. Confirm the commit in Workers Builds before reviewing the deployment. Keep preview URLs and `workers.dev` disabled, retain the exact custom hostname and Access application, and verify the active D1 and runtime bindings after the build. Do not enable invocation logging to collect these diagnostic messages.


## Phase 6 completion review

On December 7, 2026, the owner reported successful Universal Login, verified identity, a working session, sign-out back to `/members/`, and denial of direct `/auth/session` access after logout on Worker version `b09ed954`. Local regression checks used source revision `292b09601391c29fcff0b22bd4d42dcf5bc646f4` with fictional Access and Auth0 credentials and an isolated D1 database. These checks did not inspect the live account or database.

- The Worker rejects another hostname, missing Access assertions, and assertions for a different audience. Auth0 login requires a one-time D1 transaction, state cookie, PKCE S256 verifier, matching nonce, RS256 token, configured audience, exact test subject and verified email. The token request rejects redirects.
- An active session requires a D1 row matching the cookie digest, configured subject and expiry. The browser cookie is scoped to `/auth/` with Secure, HttpOnly and SameSite=Lax. Logout requires a POST with the exact origin. Tests rejected missing, null and foreign origins and GET, confirmed the D1 row was deleted by a valid POST, and replayed the old cookie to confirm a 401 even with a valid Access assertion. The session response uses `private, no-store`.
- The sandbox type check, site type check, static site build and Wrangler dry run passed. The dry run included `DB`. Cloudflare runtime variables, secrets, and the currently deployed Worker were untouched by this review.
- The full npm audit reports three high entries from one development dependency chain: Wrangler 4.170.0 → Miniflare → ws 8.21.0. The [ws advisory](https://github.com/advisories/GHSA-37g9-w4hg-h9qr) concerns denial of service. The production-only audit reported zero findings. A separate lockfile trial with Wrangler 4.171.1 resolved ws 8.23.1 and reported zero findings. Test that candidate through the auth regression and deploy dry run before adopting it.

The next phase is a protected, invite-only branded member portal slice. Map the verified Auth0 issuer and subject to an internal member ID, define the relationship between Access and member identity, and enforce the member session and record ownership on the server. Test anonymous access and attempts by one fictional member to reach another member's resources. Keep signup closed and use fictional data until that review is complete.
