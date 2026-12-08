import brandColors from '../src/styles/brand-colors.css';
import lockup from '../public/brand/rs-horizontal-dark.svg';
import monogram from '../public/brand/rs-monogram-gold.svg';
import compass from '../public/brand/rs-compass-gold.svg';
import guideIcon from '../public/brand/the-guide-icon.svg';
import favicon from '../public/brand/rs-favicon.svg';
import road from '../public/images/fatherhood-road.webp';
import montserrat from '@fontsource-variable/montserrat/files/montserrat-latin-wght-normal.woff2';
import { digest, handleAuth0Development, readSessionDigest, type Auth0Env } from './auth0';
import { verifyAccess } from './auth-preview';
import { memberCommunications, preferencePage } from './member-communications';
import { dashboard, guide, page, profile, programs, signIn, styles } from './member-ui';

type Env = Auth0Env & { ACCESS_TEAM_DOMAIN?: string; ACCESS_AUDIENCE?: string; MEMBER_CRM?: Fetcher };
type Member = { id: string; display_name: string; show_guide: number };
const origin = 'https://members-dev.righteoussociety.org';
const issuer = 'https://dev-y4cj5yvoh7axtj2d.us.auth0.com/';
const artwork = new Map([
  ['lockup.svg', lockup], ['monogram.svg', monogram], ['compass.svg', compass],
  ['guide.svg', guideIcon], ['favicon.svg', favicon],
]);
const memberRoot = '/auth/member/';
const activeSession = `
  SELECT m.id FROM portal_members m
  JOIN auth0_dev_sessions s ON s.subject_digest = m.identity_digest
  WHERE s.token_digest = ? AND m.access_subject_digest = ? AND s.expires_at > ? AND m.active = 1
`;

function reply(body: BodyInit | null, status: number, type = 'text/plain; charset=utf-8', location?: string) {
  const headers = new Headers({
    'Content-Type': type, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
  });
  if (location) headers.set('Location', location);
  return new Response(body, { status, headers });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.origin !== origin) return reply('Not found.', 404);
    const principal = await verifyAccess(request, env);
    if (!principal) return reply('Private preview. Cloudflare Access sign-in is required.', 401);
    if (env.APP_ORIGIN !== origin || env.AUTH0_ISSUER !== issuer || !env.AUTH0_CLIENT_ID ||
        !env.AUTH0_CLIENT_SECRET || !env.DB || env.AUTH0_DEV_ENABLED !== 'true') {
      return reply('Member preview unavailable.', 503);
    }

    const path = url.pathname;
    const isGet = request.method === 'GET';
    if (isGet) {
      const mark = artwork.get(path.slice('/member-assets/'.length));
      if (path.startsWith('/member-assets/') && mark) return reply(mark, 200, 'image/svg+xml');
      if (path === '/member-assets/portal.css') return reply(brandColors + styles, 200, 'text/css; charset=utf-8');
      if (path === '/member-assets/montserrat.woff2') return reply(montserrat, 200, 'font/woff2');
      if (path === '/member-assets/road.webp') return reply(road, 200, 'image/webp');
    }

    try {
      const accessDigest = await digest(JSON.stringify([env.ACCESS_TEAM_DOMAIN!.toLowerCase(), principal]));
      const memberLogin = {
        async resolveIdentity(verifiedIssuer: string, subject: string) {
          const identity = await digest(JSON.stringify([verifiedIssuer, subject]));
          return await env.DB.prepare(`
            SELECT 1 FROM portal_members WHERE identity_digest = ? AND access_subject_digest = ? AND active = 1
          `).bind(identity, accessDigest).first() ? identity : null;
        },
      };
      if (isGet && (path === '/auth/login' || path === '/auth/callback')) {
        return await handleAuth0Development(request, env, undefined, memberLogin);
      }
      if (!(path === '/' || path === '/members/' || path === '/auth/logout' || path === '/auth/session' ||
            path.startsWith(memberRoot))) return reply('Not found.', 404);

      const session = await readSessionDigest(request);
      const member = session ? await env.DB.prepare(`
        SELECT id, display_name, show_guide FROM portal_members WHERE id IN (${activeSession})
      `).bind(session, accessDigest, Math.floor(Date.now() / 1000)).first<Member>() : null;
      if (isGet && (path === '/' || path === '/members/')) {
        return member ? reply(null, 302, undefined, memberRoot) : signIn(issuer);
      }
      if (!member) {
        return page('Sign in required', '<section class="content"><h1>Sign in required</h1><a class="button" href="/members/">Member sign-in</a></section>', issuer, undefined, 401);
      }
      if (path === '/auth/logout' && request.method === 'POST') {
        return await handleAuth0Development(request, env, undefined, memberLogin);
      }
      if (path === '/auth/session' && isGet) return reply(null, 302, undefined, memberRoot);

      const slug = path.slice(memberRoot.length);
      if (env.MEMBER_CRM && isGet && path === memberRoot) {
        // Reconcile first verified account entry. The Service Binding call is idempotent.
        const crm = env.MEMBER_CRM;
        ctx.waitUntil(memberCommunications(crm, member).catch(() => null));
      }
      if (path === memberRoot + 'communications' && env.MEMBER_CRM && request.method === 'POST') {
        if (request.headers.get('Origin') !== origin) return reply('Same-origin request required.', 403);
        if (url.search || request.headers.get('Content-Type')?.split(';')[0] !== 'application/x-www-form-urlencoded') return reply('Invalid preference request.', 400);
        const reader = request.body?.getReader();
        if (!reader) return reply('Invalid preference request.', 400);
        let raw = '', bytes = 0;
        const decoder = new TextDecoder();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          bytes += value.byteLength;
          if (bytes > 256) { await reader.cancel(); return reply('Preference request too large.', 413); }
          raw += decoder.decode(value, { stream: true });
        }
        const fields = new URLSearchParams(raw + decoder.decode());
        const channel = fields.get('channel');
        const allowed = fields.get('allowed');
        if (fields.size !== 2 || (channel !== 'sms' && channel !== 'email') || (allowed !== 'true' && allowed !== 'false')) {
          return reply('Invalid preference request.', 400);
        }
        if (!(await memberCommunications(env.MEMBER_CRM, member, { channel, allowed: allowed === 'true' }))) {
          return reply('Preference could not be saved. Confirm the fictional contact or retry.', 409);
        }
        return reply(null, 303, undefined, memberRoot + 'communications');
      }

      if (path === memberRoot + 'profile' && request.method === 'POST') {
        if (request.headers.get('Origin') !== origin) return reply('Same-origin request required.', 403);
        if (url.search || request.headers.get('Content-Type')?.split(';')[0] !== 'application/x-www-form-urlencoded') return reply('Invalid settings request.', 400);
        const reader = request.body?.getReader();
        if (!reader) return reply('Invalid settings request.', 400);
        const decoder = new TextDecoder();
        let body = '', bytes = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          bytes += value.byteLength;
          if (bytes > 1024) { await reader.cancel(); return reply('Settings request too large.', 413); }
          body += decoder.decode(value, { stream: true });
        }
        const fields = new URLSearchParams(body + decoder.decode());
        if ([...fields.keys()].some(key => key !== 'name' && key !== 'guide') ||
            fields.getAll('name').length !== 1 || fields.getAll('guide').length > 1) {
          return reply('Invalid settings request.', 400);
        }
        const name = fields.get('name')?.trim() ?? '';
        if (!name || name.length > 48 || /[\p{Cc}\p{Cf}]/u.test(name)) return reply('Enter a display name of 1–48 characters.', 400);
        const update = await env.DB.prepare(`
          UPDATE portal_members SET display_name = ?, show_guide = ?
          WHERE id = ? AND id IN (${activeSession})
        `).bind(name, fields.get('guide') === '1' ? 1 : 0, member.id, session, accessDigest, Math.floor(Date.now() / 1000)).run();
        return update.meta.changes ? reply(null, 303, undefined, memberRoot + 'profile') : reply('Sign in required.', 401);
      }
      if (!isGet || !path.startsWith(memberRoot)) return reply('Not found.', 404);
      if (slug === '') return page('Dashboard', dashboard(member.display_name, member.show_guide === 1), issuer, slug);
      if (slug === 'profile') return page('Profile & settings', profile(member, Boolean(env.MEMBER_CRM)), issuer, slug);
      if (slug === 'communications' && env.MEMBER_CRM) {
        return page('Communication preferences', preferencePage(await memberCommunications(env.MEMBER_CRM, member)), issuer, 'profile');
      }
      if (slug === 'guide') return page('THE GUIDE', guide, issuer, slug);
      const program = programs.find(([id]) => id === slug);
      if (!program) return reply('Not found.', 404);
      const [, title, detail] = program;
      return page(title, `<section class="content"><h1>${title}</h1><p>${detail}</p>
        <a class="button" href="${memberRoot}">Back to dashboard</a></section>`, issuer, slug);
    } catch {
      return reply('Member preview temporarily unavailable.', 503);
    }
  },
} satisfies ExportedHandler<Env>;
