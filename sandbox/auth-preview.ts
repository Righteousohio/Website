import { createRemoteJWKSet, jwtVerify } from 'jose';
import { handleAuth0Development, type Auth0Diagnostic, type Auth0Env } from './auth0';

type Env = Auth0Env & {
  ACCESS_TEAM_DOMAIN?: string;
  ACCESS_AUDIENCE?: string;
  AUTH0_DEV_DIAGNOSTICS?: string;
};

const previewOrigin = 'https://auth-dev.righteoussociety.org';
const allowedIssuer = 'https://dev-y4cj5yvoh7axtj2d.us.auth0.com/';
const accessKeys = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

function text(message: string, status: number) {
  return new Response(message, {
    status,
    headers: { 'Cache-Control': 'private, no-store', 'Content-Type': 'text/plain; charset=utf-8' },
  });
}

export async function verifyAccess(request: Request, env: Pick<Env, 'ACCESS_TEAM_DOMAIN' | 'ACCESS_AUDIENCE'>) {
  const assertion = request.headers.get('Cf-Access-Jwt-Assertion');
  const team = env.ACCESS_TEAM_DOMAIN;
  if (!assertion || !team || !env.ACCESS_AUDIENCE ||
      !/^[a-z0-9-]+\.cloudflareaccess\.com$/i.test(team)) return false;

  try {
    const issuer = 'https://' + team.toLowerCase();
    let keys = accessKeys.get(issuer);
    if (!keys) {
      keys = createRemoteJWKSet(new URL('/cdn-cgi/access/certs', issuer));
      accessKeys.set(issuer, keys);
    }
    const { payload } = await jwtVerify(assertion, keys, {
      issuer, audience: env.ACCESS_AUDIENCE, algorithms: ['RS256'], requiredClaims: ['exp', 'sub'],
    });
    return typeof payload.sub === 'string' && payload.sub ? payload.sub : false;
  } catch {
    return false;
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.origin !== previewOrigin) return text('Not found.', 404);
    if (!(await verifyAccess(request, env))) return text('Private development preview. Access sign-in is required.', 401);
    const shouldLog = env.AUTH0_DEV_DIAGNOSTICS !== 'false' && request.method === 'GET' && url.pathname === '/auth/callback';
    const attempt = shouldLog ? crypto.randomUUID() : undefined;
    const diagnostic: Auth0Diagnostic | undefined = attempt ? (stage, result, reason, status) => {
      console.info('AUTH0_DEV_DIAG', { attempt, stage, result, reason, status });
    } : undefined;
    if (env.APP_ORIGIN !== previewOrigin || env.AUTH0_ISSUER !== allowedIssuer ||
        !env.AUTH0_CLIENT_ID || !env.DB || env.AUTH0_DEV_ENABLED !== 'true') {
      diagnostic?.('environment', 'rejected', 'preview_runtime_configuration_incomplete');
      return text('Development authentication is disabled or incomplete.', 503);
    }
    if (request.method === 'GET' && ['/', '/members/'].includes(url.pathname)) {
      return new Response(
        '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Development sign-in</title><main><h1>Righteous Society development sign-in</h1><p>Use the assigned test account. This preview contains no member records.</p><a href="/auth/login">Sign in with Auth0</a></main></html>',
        { headers: {
          'Cache-Control': 'private, no-store',
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Security-Policy': "default-src 'none'; base-uri 'none'; frame-ancestors 'none'",
          'Referrer-Policy': 'no-referrer',
        } },
      );
    }
    if (!url.pathname.startsWith('/auth/')) return text('Not found.', 404);

    try {
      return await handleAuth0Development(request, env, diagnostic);
    } catch {
      return text('Development authentication is temporarily unavailable.', 503);
    }
  },
} satisfies ExportedHandler<Env>;
