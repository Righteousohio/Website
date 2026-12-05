# Protected Auth0 browser test

This dedicated Worker exercises Universal Login with one approved, email-verified test account. It serves only test sign-in and status pages. It has no public website assets, production routes, billing or member data. The existing Sites previews are independent.

The planned test URL is `https://auth-dev.righteoussociety.org`. The apex domain and `www` stay out of this setup. The Worker fails closed on other hostnames and verifies Cloudflare Access authentication before serving a page or accepting an Auth0 redirect.

## 1. Protect the test hostname

In the Cloudflare dashboard, open **Zero Trust → Access controls → Applications → Add an application → Self-hosted and private** (the label may appear as **Self-hosted**). Add the public hostname `auth-dev.righteoussociety.org` without a path so every route is protected. Use the Free plan if prompted, and create an **Allow** policy for only your reviewer email, with no bypass rules. Copy the application's **Audience (AUD) Tag** and the team domain, such as `your-team.cloudflareaccess.com`. The Access identity is separate from the fictional Auth0 test identity.

## 2. Set up an isolated Worker and database

In **Workers & Pages**, create a **Worker** called `righteous-society-auth-dev` using the GitHub repository `Righteousohio/Website`. Use branch `phase-6/protected-auth0-preview` as the build branch of this separate Worker. Keep the root at the repository root and use the deploy command below. Disable branch preview builds. The config ships without an attached domain or automatic public worker URL.

```sh
npx wrangler deploy --config sandbox/wrangler.auth-preview.jsonc
```

Under **Storage & databases → D1**, create an empty development database such as `righteous-society-auth-dev`. In the database's **Console**, run the SQL from [the authentication migration](../sandbox/migrations/0002_auth0_dev.sql) once. In the development Worker's **Bindings** tab, add that database as binding `DB`. Keep the database isolated from any future production one. Recheck the binding after Git deployments, or record the development D1 database ID in this Worker's Wrangler configuration before enabling automatic updates.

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
