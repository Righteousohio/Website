# Auth0 development sign-in

This test flow runs only on `http://127.0.0.1:8787` with explicit opt-in. It has a separate session from the fictional membership sandbox. A successful sign-in confirms a verified test identity and never grants a membership, staff role, or access to real member data.

## Auth0 dashboard setup

Open the existing development **Regular Web Application** and verify the following.

| Setting | Value |
| --- | --- |
| Domain | `dev-y4cj5yvoh7axtj2d.us.auth0.com` |
| Client ID | `rD4CmCsaBdKJP9tz70SRa1twYXNB0Zjs` |
| Allowed Callback URLs | `http://127.0.0.1:8787/auth/callback` |
| Allowed Logout URLs | `http://127.0.0.1:8787/members/` |
| Allowed Web Origins and Allowed Origins (CORS) | Blank |
| Token endpoint authentication | POST method (`client_secret_post`) |
| ID token signing algorithm | RS256 |
| Grant type | Authorization Code |

Under **User Management → Users**, create or select a single fictional test user in the development tenant using an inbox you control. Verify its email address through the development flow and copy the user's **User ID**, such as `auth0|...`. Set up verification email delivery separately if the development tenant is missing an email connection. Use the development application only and restrict any self-registration before a hosted pilot.

## Run locally

Create `sandbox/.dev.vars` from the following template. The file is ignored by Git. Copy the application secret directly from Auth0 into that file on the machine performing the test. Keep it out of chat, command arguments, logs, and version control.

```dotenv
AUTH0_DEV_ENABLED=true
AUTH0_CLIENT_SECRET=<development application secret>
AUTH0_TEST_SUBJECT=<fictional test user's Auth0 User ID>
```

```sh
npm ci
npm run sandbox:db
npm run build
npm run sandbox:dev -- --port 8787
```

Open `http://127.0.0.1:8787/auth/login` in the browser on the same computer as the Worker. The callback redirects to `/auth/session` on success. Use **Sign out** on that page to revoke the local session and return through Auth0 to `/members/`. Do not substitute `localhost` for the IP. The owner-only Sites previews and the official domain remain outside this configuration.

## What the test validates

The Worker generates a random state, nonce, and PKCE verifier, consumes callback attempts only once, and verifies the ID token with Auth0's signing keys. It requires the configured fictional user and a verified email. D1 retains only hashed session tokens and a hashed subject identifier, with expiry and revocation. The Worker does not retain Auth0 access or ID tokens, email addresses, or passwords. Production role mapping, staff MFA, premium entitlement integration, and a hosted development callback are separate work.
