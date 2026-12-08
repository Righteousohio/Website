import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';

const origin='https://guide-ai-trial.righteoussociety.org';
const team='trial-fixture.cloudflareaccess.com';
const audience='isolated-trial';
const {publicKey,privateKey}=await generateKeyPair('RS256');
const jwk={...await exportJWK(publicKey),kid:'fixture',alg:'RS256'};
const sign=(sub,amr=['mfa'],aud=audience,age=0)=>new SignJWT({amr,auth_time:Math.floor(Date.now()/1000)-age})
  .setProtectedHeader({alg:'RS256',kid:'fixture'}).setIssuer('https://'+team)
  .setAudience(aud).setSubject(sub).setExpirationTime('5m').sign(privateKey);
const bundle=await build({entryPoints:['ohio-guide/trial-worker.mjs'],bundle:true,write:false,format:'esm'});
let calls=0;
const mf=new Miniflare(convertV4MiniflareOptions({
  modules:true,compatibilityDate:'2026-12-01',script:bundle.outputFiles[0].text,d1Databases:['TRIAL_DB'],
  bindings:{ACCESS_TEAM_DOMAIN:team,TRIAL_ACCESS_AUDIENCE:audience,GUIDE_TRIAL_LIVE_ENABLED:'true',GUIDE_TRIAL_OPENAI_KEY:'fictional-key'},
  async outboundService(request) {
    if(request.url==='https://'+team+'/cdn-cgi/access/certs') return Response.json({keys:[jwk]});
    assert.equal(request.url,'https://api.openai.com/v1/responses');
    assert.equal(request.headers.get('Authorization'),'Bearer fictional-key');
    assert.equal(request.headers.get('Cookie'),null);
    assert.equal(request.headers.get('Cf-Access-Jwt-Assertion'),null);
    assert.ok(request.headers.has('X-Client-Request-Id'));
    const body=await request.json();
    assert.equal(body.model,'gpt-6-luna');
    assert.equal(body.store,false);
    assert.equal(body.max_output_tokens,500);
    assert.deepEqual(JSON.parse(body.input),{topic:'court-basics',evidence:[{id:4,
      text:'Ohio Revised Code § 3109.04 addresses allocation of parental rights and responsibilities.'}]});
    calls++;
    return Response.json({status:'completed',usage:{input_tokens:123,output_tokens:5},output:[{
      type:'message',role:'assistant',content:[{type:'output_text',text:calls===1?'{"ids":[4]}':'{"ids":[999]}'}],
    }]},{headers:{'x-request-id':'fixture-'+calls}});
  },
}));
try {
  const db=await mf.getD1Database('TRIAL_DB');
  for(const sql of readFileSync(new URL('./trial-schema.sql',import.meta.url),'utf8').split(';').filter(x=>x.trim())) {
    await db.prepare(sql).run();
  }
  await db.prepare("INSERT INTO guide_trial_staff(subject,role) VALUES ('operator','operator'),('reviewer','reviewer')").run();
  const [operator,reviewer,unknown,noMfa,otherAud,stale]=await Promise.all([
    sign('operator'),sign('reviewer'),sign('unknown'),sign('operator',[]),sign('operator',['mfa'],'guide'),sign('operator',['mfa'],audience,901),
  ]);
  const req=(path,token,method='GET',from=origin,host=origin)=>mf.dispatchFetch(host+path,{
    method,redirect:'manual',headers:{...(token&&{'Cf-Access-Jwt-Assertion':token}),Origin:from},
  });
  for(const token of [undefined,unknown,noMfa,otherAud,stale]) assert.equal((await req('/usage',token)).status,403);
  assert.equal((await req('/usage',operator,'GET',origin,'https://trial.workers.dev')).status,404);
  assert.equal((await req('/api/fixture',operator,'POST')).status,404);
  assert.equal((await req('/usage?debug=1',operator)).status,404);
  assert.equal((await req('/run/parentalRights',operator,'POST')).status,409);
  await db.prepare('UPDATE guide_trial_control SET enabled=1').run();
  assert.equal((await req('/run/anything',operator,'POST')).status,404);
  assert.equal((await req('/run/parentalRights',reviewer,'POST')).status,403);
  assert.equal((await req('/run/parentalRights',operator,'POST','https://other.example')).status,403);
  assert.equal(calls,0);
  const result=await (await req('/run/parentalRights',operator,'POST')).json();
  assert.equal(result.status,'passed');
  assert.deepEqual(result.citations,['https://codes.ohio.gov/ohio-revised-code/section-3109.04']);
  const invalid=await (await req('/run/parentalRights',operator,'POST')).json();
  assert.equal(invalid.status,'failed');
  assert.deepEqual(invalid.citations,[]);
  const usage=await (await req('/usage',reviewer)).json();
  assert.equal(usage.usage.reduce((n,row)=>n+row.requests,0),2);
  assert.equal(usage.usage.reduce((n,row)=>n+row.booked_micros,0),30);
  assert.equal((await req('/',reviewer)).headers.get('Cache-Control'),'private, no-store');
  assert.equal((await req('/stop',reviewer,'POST')).status,403);
  assert.equal((await req('/stop',operator,'POST')).status,303);
  assert.equal((await req('/run/parentalRights',operator,'POST')).status,409);
  assert.equal(calls,2);
  console.log('PASS: signed Access audience, MFA and staff roles, alternate host/CSRF rejection, disabled gate, mocked request privacy, citations, usage and shutdown');
} finally {
  await mf.dispose();
}
