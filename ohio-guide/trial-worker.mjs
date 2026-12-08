import { createRemoteJWKSet, jwtVerify } from 'jose';
import { cases } from './evaluation.mjs';
import { fresh, sources } from './catalog.mjs';
import { openAITrialModel, openAITrialTransport } from './openai-trial.mjs';
import { monthlyMicros, runTrial, stopTrial, trialLifetimeMicros, trialUsage } from './trial.mjs';

const origin='https://guide-ai-trial.righteoussociety.org';
const keys=new Map();
const liveCases={
  parentalRights:{name:'Ohio statutory citation',source:'rights'},
  custodyInformation:{name:'Ohio child custody filing statute',source:'affidavitLaw'},
};
const headers={
  'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
  'Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  'X-Robots-Tag':'noindex, nofollow',
};
const json=(body,status=200)=>Response.json(body,{status,headers});
const redirect=()=>new Response(null,{status:303,headers:{...headers,Location:'/'}});
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

async function roleFor(request,env) {
  const token=request.headers.get('Cf-Access-Jwt-Assertion');
  if(!token||!env.TRIAL_ACCESS_AUDIENCE||!/^[a-z0-9-]+\.cloudflareaccess\.com$/.test(env.ACCESS_TEAM_DOMAIN??'')) return null;
  const issuer='https://'+env.ACCESS_TEAM_DOMAIN;
  try {
    if(!keys.has(issuer)) keys.set(issuer,createRemoteJWKSet(new URL('/cdn-cgi/access/certs',issuer)));
    const {payload}=await jwtVerify(token,keys.get(issuer),{
      issuer,audience:env.TRIAL_ACCESS_AUDIENCE,algorithms:['RS256'],requiredClaims:['sub','exp','auth_time'],
    });
    const now=Math.floor(Date.now()/1000);
    if(!Array.isArray(payload.amr)||!payload.amr.includes('mfa')||!Number.isInteger(payload.auth_time)||
       payload.auth_time>now||now-payload.auth_time>900) return null;
    return (await env.TRIAL_DB.prepare('SELECT role FROM guide_trial_staff WHERE subject=? AND active=1').bind(payload.sub).first())?.role;
  } catch { return null; }
}

function dashboard(control,usage,role) {
  const buttons=role==='operator'&&control.dispatchReady?Object.entries(liveCases).map(([id,item])=>
    `<form method="post" action="/run/${id}"><button>${escape(item.name)}</button></form>`).join(''):'';
  const rows=usage.map(row=>'<tr>'+[row.month,row.model,row.case_name,row.status,row.outcome,row.requests,
    row.input_tokens,row.output_tokens,row.mean_ms,(row.booked_micros/1e6).toFixed(6)]
    .map(value=>`<td>${escape(value)}</td>`).join('')+'</tr>').join('');
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
  <title>THE GUIDE · Private provider trial</title><main><h1>THE GUIDE provider trial</h1>
  <p>${control.dispatchReady?'Dispatch is enabled.':'Dispatch is disabled.'} $5 total trial cap · $20 monthly ceiling.</p>
  <p>Fictional benchmark questions and reviewed Ohio citations only. General educational information, not legal advice.</p>
  ${buttons}${role==='operator'?'<form method="post" action="/stop"><button>Emergency stop</button></form>':''}
  <table><caption>Recent usage by model and case</caption><thead><tr>${['UTC month','Model','Case','Billing status','Result','Requests',
    'Input tokens','Output tokens','Mean ms','Booked USD'].map(label=>`<th scope="col">${label}</th>`).join('')}</tr></thead>
  <tbody>${rows}</tbody></table></main></html>`,{headers:{...headers,'Content-Type':'text/html; charset=utf-8'}});
}

export default {
  async fetch(request,env) {
    const url=new URL(request.url);
    if(url.origin!==origin||!env.TRIAL_DB||url.search) return json({error:'Unavailable'},404);
    const role=await roleFor(request,env);
    if(!['reviewer','operator'].includes(role)) return json({error:'Access denied'},403);
    const db=env.TRIAL_DB;
    const state=await db.prepare('SELECT enabled,halted FROM guide_trial_control WHERE id=1').first();
    const dispatchReady=Boolean(state?.enabled===1&&!state.halted&&env.GUIDE_TRIAL_LIVE_ENABLED==='true'&&env.GUIDE_TRIAL_OPENAI_KEY);
    if(request.method==='GET'&&(url.pathname==='/'||url.pathname==='/usage')) {
      const control={dispatchReady,halted:state?.halted===1,lifetimeMicros:trialLifetimeMicros,monthlyMicros};
      const usage=await trialUsage(db);
      return url.pathname==='/'?dashboard(control,usage,role):json({control,usage});
    }
    if(request.method!=='POST'||(url.pathname!=='/stop'&&!url.pathname.startsWith('/run/'))) return json({error:'Unavailable'},404);
    if(role!=='operator'||request.headers.get('Origin')!==origin) return json({error:'Access denied'},403);
    if(url.pathname==='/stop') {
      await stopTrial(db);
      return redirect();
    }
    const id=url.pathname.slice(5);
    if(!Object.hasOwn(liveCases,id)) return json({error:'Unknown benchmark case'},404);
    if(!dispatchReady) return json({error:'Trial dispatch is disabled'},409);
    const entry=liveCases[id];
    const fixture=cases.find(item=>item.name===entry.name);
    const source=sources[entry.source];
    if(!fresh(entry.source,[entry.source],Date.now())||fixture.evidence.length!==1||
       fixture.evidence[0].url!==source.url||fixture.evidence[0].id!==fixture.required) {
      return json({error:'Approved source needs review'},409);
    }
    const result=await runTrial(db,{name:entry.name,model:openAITrialModel},openAITrialTransport(env.GUIDE_TRIAL_OPENAI_KEY));
    return json({...result,citations:result.status==='passed'?[source.url]:[],
      disclaimer:'General Ohio educational information only. This is not legal advice.'},result.status==='blocked'?429:200);
  },
};
