const root = '/auth/member/';
export const programs = [
  ['fatherhood-files', 'Fatherhood Files', 'A reading room for the questions fatherhood brings.'],
  ['empty-chair', 'Empty Chair', 'Honest stories about presence, absence, and showing up again.'],
  ['playbook', 'Playbook', 'Practical tools to help you plan and follow through.'],
  ['built-different', 'Built Different', 'Build habits that help you show up with intention.'],
  ['roundtable', 'Roundtable', 'Conversations about the work of being a father.'],
  ['way-forward', 'Way Forward', 'Find a practical next step and know where to look for support.'],
] as const;

export function escapeHtml(value: string) {
  const entities: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return value.replace(/[&<>"']/g, char => entities[char]);
}

export function page(title: string, markup: string, issuer: string, active?: string, status = 200) {
  const links = [['', 'Overview'], ...programs, ['guide', 'THE GUIDE'], ['profile', 'Profile & settings']];
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} | Righteous Society</title><link rel="stylesheet" href="/member-assets/portal.css">
<a class="skip" href="#content">Skip to content</a>
<header class="mast"><a class="brand" href="/members/">RIGHTEOUS <span>SOCIETY</span></a><span class="context">Private member preview</span>${active !== undefined ? '<form method="post" action="/auth/logout"><button class="quiet">Sign out</button></form>' : ''}</header>
${active !== undefined ? `<div class="shell"><nav aria-label="Member portal">${links.map(([slug, label]) => `<a href="${root}${slug}"${active === slug ? ' aria-current="page"' : ''}>${label}</a>`).join('')}</nav><main id="content" tabindex="-1">${markup}</main></div>` : `<main id="content" tabindex="-1">${markup}</main>`}</html>`, {
    status, headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'private, no-store',
      'Referrer-Policy': 'same-origin',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex, nofollow',
      'Content-Security-Policy': `default-src 'none'; style-src 'self'; font-src 'self'; img-src 'self'; form-action 'self' ${issuer}; base-uri 'none'; frame-ancestors 'none'`,
    },
  });
}

export function signIn(issuer: string) {
  return page('Member sign-in', `<section class="cover signin"><div class="cover-copy">
<p class="tag">By invitation</p><h1>Where fathers<br>find their way.</h1>
<p>Your private space for practical resources, reflection, and the work of showing up.</p>
<a class="button" href="/auth/login">Sign in with Auth0 <span class="arrow" aria-hidden="true"></span></a>
</div></section>`, issuer);
}

export function dashboard(name: string, showGuide: boolean) {
  return `<header class="cover"><div class="cover-copy"><p class="tag">Member dashboard</p>
<h1>Welcome, ${escapeHtml(name)}.</h1><p>Make time for what matters. Pick a place to begin.</p></div></header>
${showGuide ? `<section class="feature"><div><p class="tag">Guidance</p><h2>THE GUIDE</h2><p>Explore a sample conversation about everyday fatherhood.</p></div><a class="button" href="${root}guide">Open preview <span class="arrow" aria-hidden="true"></span></a></section>` : ''}
<section aria-labelledby="programs-title"><h2 id="programs-title">Explore the programs</h2><div class="grid">${programs.map(([slug, title, detail]) => `<a class="tile" href="${root}${slug}"><h3>${title}</h3><p>${detail}</p><span class="arrow" aria-hidden="true"></span></a>`).join('')}</div></section>`;
}

export function profile(member: { display_name: string; show_guide: number }) {
  return `<section class="content"><h1>Profile &amp; settings</h1><p>Use your assigned fictional profile in this preview.</p>
<form class="settings" method="post" action="${root}profile">
<label for="name">Display name</label><input id="name" name="name" required maxlength="48" value="${escapeHtml(member.display_name)}" autocomplete="off">
<label class="check"><input type="checkbox" name="guide" value="1" ${member.show_guide ? 'checked' : ''}> Show THE GUIDE on my dashboard</label>
<button class="button">Save settings</button></form></section>`;
}

export const guide = `<section class="content"><p class="tag">Fictional demonstration</p><h1>THE GUIDE</h1>
<p>Explore a sample response. The preview uses written examples and sends no messages.</p>
<details><summary>How can I reconnect after missing time together?</summary><p>Start with a small, dependable commitment. Ask your child what they would enjoy doing together, agree to a time you can keep, and follow through.</p></details>
<details><summary>How can I make pickups less stressful?</summary><p>Agree on a clear time and place in advance. Keep messages brief and factual. Give your child time to settle in before talking through the day.</p></details></section>`;

export const styles = `
@font-face{font-family:Montserrat;src:url('/member-assets/montserrat.woff2') format('woff2');font-weight:100 900;font-display:swap}
:root{color-scheme:dark;--black:#0b0b0b;--gold:#c6922a;--ivory:#f5f1e6;--charcoal:#2a2a2a;--muted:#c7beb0;--line:#494234;--panel:#151410;--font:Montserrat,system-ui,sans-serif}
*,*::before,*::after{box-sizing:border-box}body{margin:0;background:var(--black);color:var(--ivory);font:500 1rem/1.65 var(--font)}
a{color:inherit}a:focus-visible,button:focus-visible,input:focus-visible,summary:focus-visible{outline:2px solid var(--gold);outline-offset:4px}
.skip{position:absolute;top:-10rem;left:1rem;background:var(--ivory);color:var(--black);padding:.55rem;z-index:2}.skip:focus{top:1rem}
.mast{display:flex;gap:1rem;flex-wrap:wrap;align-items:center;padding:.9rem clamp(1rem,4vw,4rem);border-bottom:1px solid var(--line);min-height:4.5rem}
.brand{font-size:.84rem;font-weight:800;letter-spacing:.13em;text-decoration:none}.brand span,.tag,.tile span{color:var(--gold)}.context{color:var(--muted);font-size:.74rem;margin-inline-start:auto}
.mast form{margin:0}.quiet{font:inherit;font-size:.8rem;color:var(--ivory);background:transparent;border:1px solid var(--line);padding:.35rem .65rem;min-height:44px;cursor:pointer}
.shell{max-width:96rem;margin:auto;display:grid;grid-template-columns:minmax(12.5rem,17rem) minmax(0,1fr);gap:clamp(1rem,3vw,3rem);padding:clamp(1rem,3vw,3rem)}
nav{display:grid;align-content:start;gap:.15rem}nav a{min-height:44px;padding:.55rem .7rem;border-inline-start:2px solid transparent;text-decoration:none;font-size:.86rem}
nav a:hover,nav a[aria-current]{border-color:var(--gold);background:#211b10;color:var(--ivory)}
.cover{display:grid;align-items:end;min-height:19rem;padding:clamp(1.2rem,5vw,4.5rem);background:linear-gradient(90deg,#0b0b0bf5 10%,#0b0b0bb3 65%,#0b0b0b70),url('/member-assets/road.webp') center 46%/cover;border-bottom:2px solid var(--gold)}
.signin{min-height:calc(100svh - 4.5rem);padding:clamp(1.4rem,8vw,8rem);align-items:center}
.cover-copy{max-width:44rem}.tag{font-size:.74rem;font-weight:800;letter-spacing:.16em;text-transform:uppercase}
h1,h2,h3,p{margin:0 0 .65em}h1{font-weight:800;font-size:clamp(2.25rem,6vw,5rem);line-height:1.04;letter-spacing:-.06em;overflow-wrap:anywhere}h2{font-size:clamp(1.25rem,2.6vw,2rem);line-height:1.2}h3{font-size:1.05rem}
p{max-width:55ch}.cover p:not(.tag){font-weight:300}.button{display:inline-flex;gap:.6rem;align-items:center;min-height:44px;padding:.64rem 1rem;background:var(--gold);color:var(--black);border:0;font:700 .86rem/1.4 var(--font);text-decoration:none;cursor:pointer}.button:hover{background:var(--ivory)}
.feature{margin:1.5rem 0;display:flex;gap:1rem;align-items:center;justify-content:space-between;padding:1.4rem;background:var(--panel);border:1px solid var(--line);border-block-start:2px solid var(--gold)}.cover+section:not(.feature){margin-top:1.5rem}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,15rem),1fr));gap:.7rem}.tile{background:var(--panel);border:1px solid var(--line);padding:1.1rem;text-decoration:none}.tile p{font-size:.86rem;color:var(--muted)}.tile:hover{border-color:var(--gold);background:var(--charcoal)}
.arrow{display:inline-block;width:.65rem;height:.65rem;border-top:2px solid currentColor;border-right:2px solid currentColor;margin-inline:.18rem}.tile .arrow{margin-top:.35rem}
.content{background:var(--panel);border-top:2px solid var(--gold);padding:clamp(1rem,4vw,3rem)}.content h1{font-size:clamp(2rem,5vw,3.8rem)}details,.settings{max-width:44rem;border-top:1px solid var(--line);padding-top:1rem;margin-top:1rem}summary{cursor:pointer;padding:.35rem 0}
.settings{display:grid;gap:.8rem;justify-items:start}.settings input:not([type=checkbox]){width:min(100%,28rem);padding:.7rem;background:var(--black);border:1px solid var(--line);color:var(--ivory);font:inherit}.check{display:flex;gap:.55rem;align-items:center}
@media(max-width:48rem){.shell{display:block}nav{display:flex;overflow-x:auto;margin-bottom:1rem;gap:.4rem}nav a{white-space:nowrap;border-inline-start:0;border-bottom:2px solid transparent}.feature{align-items:flex-start;flex-direction:column}.context{order:3;width:100%;margin:0}.mast form{margin-inline-start:auto}}
`;
