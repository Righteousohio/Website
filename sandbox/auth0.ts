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

export type Auth0Stage = 'environment' | 'callback_state' | 'd1_transaction' | 'code_exchange'
  | 'token_response' | 'jwt_verification' | 'authorized_identity' | 'session_creation';
export type Auth0Diagnostic = (stage: Auth0Stage, result: 'start' | 'ok' | 'rejected' | 'error',
  reason?: string, status?: number) => void;

function safeFailure(stage: Auth0Stage, error: unknown) {
  if (stage === 'code_exchange' && error instanceof DOMException &&
      (error.name === 'TimeoutError' || error.name === 'AbortError')) return 'request_timed_out_or_aborted';
  if (stage !== 'jwt_verification' || typeof error !== 'object' || !error || !('code' in error)) {
    return 'exception';
  }
  switch (error.code) {
    case 'ERR_JWT_EXPIRED': return 'expired_token';
    case 'ERR_JWT_CLAIM_VALIDATION_FAILED': {
      if (!('claim' in error)) return 'invalid_claim';
      switch (error.claim) {
        case 'iss': return 'issuer_claim_invalid';
        case 'aud': return 'audience_claim_invalid';
        case 'sub': return 'subject_claim_invalid';
        case 'iat': return 'issued_at_claim_invalid';
        case 'exp': return 'expiration_claim_invalid';
        case 'nonce': return 'nonce_claim_missing_or_invalid';
        default: return 'invalid_claim';
      }
    }
    case 'ERR_JWKS_TIMEOUT': return 'signing_keys_timeout';
    case 'ERR_JWKS_NO_MATCHING_KEY': return 'signing_key_not_found';
    case 'ERR_JWKS_MULTIPLE_MATCHING_KEYS': return 'multiple_signing_keys';
    case 'ERR_JWKS_INVALID': return 'invalid_signing_keys';
    case 'ERR_JWS_SIGNATURE_VERIFICATION_FAILED': return 'invalid_signature';
    case 'ERR_JOSE_ALG_NOT_ALLOWED': return 'algorithm_not_allowed';
    case 'ERR_JWT_INVALID':
    case 'ERR_JWS_INVALID': return 'malformed_token';
    default: return 'jwt_verification_exception';
  }
}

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

export async function digest(value: string) {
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

export async function readSessionDigest(request: Request) {
  const token = readCookie(request, sessionCookie);
  return token ? digest(token) : undefined;
}

type MemberLogin = {
  resolveIdentity: (issuer: string, subject: string) => Promise<string | null>;
};

export async function handleAuth0Development(
  request: Request, env: Auth0Env, diagnostic?: Auth0Diagnostic, memberLogin?: MemberLogin,
) {
  const url = new URL(request.url);
  const origin = env.APP_ORIGIN ?? localOrigin;
  const issuer = env.AUTH0_ISSUER ?? localIssuer;
  const clientId = env.AUTH0_CLIENT_ID ?? localClientId;
  const callback = origin + '/auth/callback';
  const signedOut = origin + '/members/';
  if (env.AUTH0_DEV_ENABLED !== 'true' || url.origin !== origin) return response('Not found.', 404);
  if (!env.AUTH0_CLIENT_SECRET || (!memberLogin && !env.AUTH0_TEST_SUBJECT)) {
    diagnostic?.('environment', 'rejected', !env.AUTH0_CLIENT_SECRET ? 'client_secret_missing' : 'test_subject_missing');
    return response('Configure the development secret and fictional test user first.', 503);
  }
  diagnostic?.('environment', 'ok');
  const now = Math.floor(Date.now() / 1000);
  const session = await readSessionDigest(request);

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
      diagnostic?.('callback_state', 'rejected', 'state_code_or_provider_error');
      return response('Sign-in could not be completed. Start again at /auth/login.', 400, [clearState]);
    }
    diagnostic?.('callback_state', 'ok');
    diagnostic?.('d1_transaction', 'start');
    let transaction;
    try {
      transaction = await env.DB.prepare(`
        DELETE FROM auth0_dev_transactions WHERE state_digest = ? AND expires_at > ?
        RETURNING verifier, nonce
      `).bind(await digest(state), now).first<{ verifier: string; nonce: string }>();
    } catch (error) {
      diagnostic?.('d1_transaction', 'error', 'transaction_read_or_consume_failed');
      throw error;
    }
    if (!transaction) {
      diagnostic?.('d1_transaction', 'rejected', 'transaction_missing_expired_or_used');
      return response('This sign-in link expired or was already used.', 400, [clearState]);
    }
    diagnostic?.('d1_transaction', 'ok');

    let stage: Auth0Stage = 'code_exchange';
    try {
      diagnostic?.(stage, 'start');
      const exchange = await fetch(new URL('oauth/token', issuer), {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'authorization_code', code, redirect_uri: callback,
          client_id: clientId, client_secret: env.AUTH0_CLIENT_SECRET, code_verifier: transaction.verifier,
        }),
        // Workers requires manual mode to prevent forwarding credentials on redirects.
        redirect: 'manual',
        signal: AbortSignal.timeout(8000),
      });
      if (!exchange.ok) {
        const reason = exchange.status >= 300 && exchange.status < 400
          ? 'token_endpoint_redirect' : 'token_endpoint_http_error';
        diagnostic?.(stage, 'rejected', reason, exchange.status);
        return response('Development token exchange failed. Check the Auth0 application settings.', 502, [clearState]);
      }
      diagnostic?.(stage, 'ok', undefined, exchange.status);
      stage = 'token_response';
      const result = await exchange.json<{ id_token?: unknown }>();
      if (typeof result.id_token !== 'string') {
        diagnostic?.(stage, 'rejected', 'id_token_missing_or_invalid_type');
        return response('The identity response was incomplete.', 502, [clearState]);
      }
      diagnostic?.(stage, 'ok');
      stage = 'jwt_verification';
      diagnostic?.(stage, 'start');
      const { payload } = await jwtVerify(result.id_token, signingKeys(issuer), {
        issuer, audience: clientId, algorithms: ['RS256'], requiredClaims: ['sub', 'exp', 'iat', 'nonce'],
      });
      diagnostic?.(stage, 'ok');
      stage = 'authorized_identity';
      const identityFailure = [
        [payload.nonce !== transaction.nonce, 'nonce_mismatch'],
        [payload.email_verified !== true, 'email_not_verified'],
        [!memberLogin && payload.sub !== env.AUTH0_TEST_SUBJECT, 'test_subject_mismatch'],
        [Array.isArray(payload.aud), 'multiple_audiences'],
        [payload.azp !== undefined && payload.azp !== clientId, 'authorized_party_mismatch'],
      ].find(([failed]) => failed);
      if (identityFailure) {
        diagnostic?.(stage, 'rejected', String(identityFailure[1]));
        return response('Only the configured, email-verified test account can sign in.', 403, [clearState]);
      }
      const identity = memberLogin
        ? await memberLogin.resolveIdentity(issuer, payload.sub!)
        : await digest(issuer + payload.sub);
      if (!identity) {
        diagnostic?.(stage, 'rejected', 'member_invitation_missing');
        return response('This identity has no active invitation.', 403, [clearState]);
      }
      diagnostic?.(stage, 'ok');
      stage = 'session_creation';
      diagnostic?.(stage, 'start');
      const next = randomValue();
      const expires = Math.min(now + 3600, payload.exp!);
      await env.DB.batch([
        env.DB.prepare('DELETE FROM auth0_dev_sessions WHERE token_digest = ?').bind(session || null),
        env.DB.prepare('INSERT INTO auth0_dev_sessions VALUES (?, ?, ?)')
          .bind(await digest(next), identity, expires),
      ]);
      diagnostic?.(stage, 'ok');
      return response(null, 302, [clearState, cookie(sessionCookie, next, expires - now)], origin + (memberLogin ? '/auth/member/' : '/auth/session'));
    } catch (error) {
      diagnostic?.(stage, 'error', safeFailure(stage, error));
      return response('The development identity could not be verified.', 403, [clearState]);
    }
  }

  if (!memberLogin && url.pathname === '/auth/session' && request.method === 'GET') {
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
        // Preserve the Origin on the same-origin logout form POST.
        'Referrer-Policy': 'same-origin',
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
