import { createRemoteJWKSet, jwtVerify } from 'jose';

export type Auth0Env = {
  DB: D1Database;
  AUTH0_DEV_ENABLED?: string;
  AUTH0_CLIENT_SECRET?: string;
  AUTH0_TEST_SUBJECT?: string;
  AUTH0_ISSUER?: string;
  AUTH0_CLIENT_ID?: string;
  APP_ORIGIN?: string;
};

const localOrigin = 'http://127.0.0.1:8787';
const localIssuer = 'https://dev-y4cj5yvoh7axtj2d.us.auth0.com/';
const localClientId = 'rD4CmCsaBdKJP9tz70SRa1twYXNB0Zjs';
const stateCookie = 'rs_auth0_state';
const sessionCookie = 'rs_auth0_dev';
const providerKeys = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

function signingKeys(issuer: string) {
  let keys = providerKeys.get(issuer);
  if (!keys) {
    keys = createRemoteJWKSet(new URL('.well-known/jwks.json', issuer));
    providerKeys.set(issuer, keys);
  }
  return keys;
}

function randomValue() {
  return base64url(crypto.getRandomValues(new Uint8Array(32)));
}

function base64url(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

async function digest(value: string) {
  return base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))));
}

function readCookie(request: Request, name: string) {
  return request.headers.get('Cookie')?.split(';').map((part) => part.trim())
    .find((part) => part.startsWith(name + '='))?.slice(name.length + 1);
}

function cookie(name: string, value: string, age: number, path = '/auth/') {
  return `${name}=${value}; Path=${path}; Max-Age=${age}; Secure; HttpOnly; SameSite=Lax`;
}

function response(body: string | null, status: number, cookies: string[] = [], location?: string) {
  const headers = new Headers({
    'Cache-Control': 'no-store',
    'Content-Type': 'text/plain; charset=utf-8',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
  });
  if (location) headers.set('Location', location);
  for (const value of cookies) headers.append('Set-Cookie', value);
  return new Response(body, { status, headers });
}

export async function purgeAuth0Development(db: D1Database, now: number) {
  await db.batch([
    db.prepare('DELETE FROM auth0_dev_transactions WHERE expires_at <= ?').bind(now),
    db.prepare('DELETE FROM auth0_dev_sessions WHERE expires_at <= ?').bind(now),
  ]);
}

export async function handleAuth0Development(request: Request, env: Auth0Env) {
  const url = new URL(request.url);
  const origin = env.APP_ORIGIN ?? localOrigin;
  const issuer = env.AUTH0_ISSUER ?? localIssuer;
  const clientId = env.AUTH0_CLIENT_ID ?? localClientId;
  const callback = origin + '/auth/callback';
  const signedOut = origin + '/members/';
  if (env.AUTH0_DEV_ENABLED !== 'true' || url.origin !== origin) return response('Not found.', 404);
  if (!env.AUTH0_CLIENT_SECRET || !env.AUTH0_TEST_SUBJECT) {
    return response('Configure the development secret and fictional test user first.', 503);
  }
  const now = Math.floor(Date.now() / 1000);
  const token = readCookie(request, sessionCookie);
  const session = token && await digest(token);

  if (url.pathname === '/auth/login' && request.method === 'GET') {
    await purgeAuth0Development(env.DB, now);
    const state = randomValue();
    const nonce = randomValue();
    const verifier = randomValue();
    await env.DB.prepare('INSERT INTO auth0_dev_transactions VALUES (?, ?, ?, ?)')
      .bind(await digest(state), verifier, nonce, now + 600).run();
    const target = new URL('authorize', issuer);
    target.search = new URLSearchParams({
      client_id: clientId, redirect_uri: callback, response_type: 'code', scope: 'openid email',
      state, nonce, code_challenge: await digest(verifier), code_challenge_method: 'S256',
    }).toString();
    return response(null, 302, [cookie(stateCookie, state, 600)], target.href);
  }

  if (url.pathname === '/auth/callback' && request.method === 'GET') {
    const state = url.searchParams.get('state');
    const code = url.searchParams.get('code');
    const clearState = cookie(stateCookie, '', 0);
    if (!state || state !== readCookie(request, stateCookie) || !code || url.searchParams.has('error')) {
      return response('Sign-in could not be completed. Start again at /auth/login.', 400, [clearState]);
    }
    const transaction = await env.DB.prepare(`
      DELETE FROM auth0_dev_transactions WHERE state_digest = ? AND expires_at > ?
      RETURNING verifier, nonce
    `).bind(await digest(state), now).first<{ verifier: string; nonce: string }>();
    if (!transaction) return response('This sign-in link expired or was already used.', 400, [clearState]);

    try {
      const exchange = await fetch(new URL('oauth/token', issuer), {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'authorization_code', code, redirect_uri: callback,
          client_id: clientId, client_secret: env.AUTH0_CLIENT_SECRET, code_verifier: transaction.verifier,
        }),
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
      });
      if (!exchange.ok) return response('Development token exchange failed. Check the Auth0 application settings.', 502, [clearState]);
      const result = await exchange.json<{ id_token?: unknown }>();
      if (typeof result.id_token !== 'string') return response('The identity response was incomplete.', 502, [clearState]);
      const { payload } = await jwtVerify(result.id_token, signingKeys(issuer), {
        issuer, audience: clientId, algorithms: ['RS256'], requiredClaims: ['sub', 'exp', 'iat', 'nonce'],
      });
      if (payload.nonce !== transaction.nonce || payload.email_verified !== true ||
          payload.sub !== env.AUTH0_TEST_SUBJECT || Array.isArray(payload.aud) ||
          (payload.azp !== undefined && payload.azp !== clientId)) {
        return response('Only the configured, email-verified test account can sign in.', 403, [clearState]);
      }
      const next = randomValue();
      const expires = Math.min(now + 3600, payload.exp!);
      await env.DB.batch([
        env.DB.prepare('DELETE FROM auth0_dev_sessions WHERE token_digest = ?').bind(session || null),
        env.DB.prepare('INSERT INTO auth0_dev_sessions VALUES (?, ?, ?)')
          .bind(await digest(next), await digest(issuer + payload.sub), expires),
      ]);
      return response(null, 302, [clearState, cookie(sessionCookie, next, expires - now)], origin + '/auth/session');
    } catch {
      return response('The development identity could not be verified.', 403, [clearState]);
    }
  }

  if (url.pathname === '/auth/session' && request.method === 'GET') {
    const match = session && await env.DB.prepare(`
      SELECT 1 FROM auth0_dev_sessions
      WHERE token_digest = ? AND subject_digest = ? AND expires_at > ?
    `).bind(session, await digest(issuer + env.AUTH0_TEST_SUBJECT), now).first();
    if (!match) return response('No active development sign-in. Start at /auth/login.', 401);
    return new Response(
      '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Development sign-in</title><main><h1>Development sign-in verified</h1><p>The fictional Auth0 account has an active development session.</p><form method="post" action="/auth/logout"><button>Sign out</button></form></main></html>',
      { headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'private, no-store',
        'Referrer-Policy': 'no-referrer',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; form-action 'self' " + issuer + "; base-uri 'none'; frame-ancestors 'none'",
      } },
    );
  }

  if (url.pathname === '/auth/logout' && request.method === 'POST') {
    if (request.headers.get('Origin') !== origin) return response('Same-origin request required.', 403);
    if (session) await env.DB.prepare('DELETE FROM auth0_dev_sessions WHERE token_digest = ?').bind(session).run();
    const target = new URL('v2/logout', issuer);
    target.search = new URLSearchParams({ client_id: clientId, returnTo: signedOut }).toString();
    return response(null, 303, [cookie(sessionCookie, '', 0), cookie(stateCookie, '', 0)], target.href);
  }

  return response('Not found.', 404);
}
