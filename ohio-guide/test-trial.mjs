import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { reconcileTrial, runTrial, stopTrial, trialUsage } from './trial.mjs';
import { monthlyEstimates, quote } from './trial-models.mjs';

const mf=new Miniflare(convertV4MiniflareOptions({
  modules:true,script:'export default { fetch() { return new Response(null) } }',d1Databases:['TRIAL_DB'],
}));
try {
  const db=await mf.getD1Database('TRIAL_DB');
  for(const sql of readFileSync(new URL('./trial-schema.sql',import.meta.url),'utf8').split(';').filter(x=>x.trim())) {
    await db.prepare(sql).run();
  }
  const config={name:'grounded fact and citations',model:'gpt-6-luna'};
  let dispatched=0;
  const mock=async (prompt,{signal,inputTokens,outputTokens})=>{
    assert.equal(signal.aborted,false);
    assert.deepEqual([inputTokens,outputTokens],[3000,500]);
    assert.deepEqual(Object.keys(prompt),['topic','evidence']);
    assert.ok(prompt.evidence.every(row=>Object.keys(row).join(',')==='id,text'));
    return {selection:{ids:[1]},inputTokens:2000,outputTokens:400,reference:'fixture-'+(++dispatched)};
  };
  assert.equal(quote(config.model),550);
  assert.equal(monthlyEstimates().find(row=>row.model===config.model)[10000],'5.50');
  assert.deepEqual(await runTrial(db,config,mock),{status:'blocked'});
  await db.prepare('UPDATE guide_trial_control SET enabled=1').run();
  await assert.rejects(runTrial(db,{...config,name:'arbitrary text'},mock),/Invalid trial/);
  await assert.rejects(runTrial(db,{...config,model:'unknown'},mock),/Invalid trial/);
  const first=await runTrial(db,config,mock);
  assert.equal(first.status,'passed');
  const timeout=await runTrial(db,{...config,timeoutMs:10},(_, {signal})=>new Promise(resolve=>{
    signal.addEventListener('abort',()=>resolve(null),{once:true});
  }));
  assert.equal(timeout.status,'timeout');
  assert.equal((await trialUsage(db)).find(row=>row.status==='unconfirmed').booked_micros,550);
  assert.equal(await reconcileTrial(db,{id:timeout.id,provider:'google',actualMicros:0,reference:'none'}),false);
  assert.equal(await reconcileTrial(db,{id:timeout.id,provider:'openai',actualMicros:0,reference:'confirmed-no-charge'}),true);
  assert.equal(await reconcileTrial(db,{id:timeout.id,provider:'openai',actualMicros:1,reference:'duplicate'}),false);

  // Leave headroom for one request and race eight independent dispatches.
  await db.prepare("INSERT INTO guide_trial_usage(id,provider,model,month,reserved_micros,status) VALUES ('seed','openai',?,? ,4999000,'pending')")
    .bind(config.model,new Date().toISOString().slice(0,7)).run();
  const race=await Promise.all(Array.from({length:8},()=>runTrial(db,config,mock)));
  assert.equal(race.filter(row=>row.status==='passed').length,1);
  assert.equal(race.filter(row=>row.status==='blocked').length,7);
  assert.equal(await reconcileTrial(db,{id:first.id,provider:'openai',actualMicros:1000,reference:'fixture-1'}),true);
  assert.equal((await db.prepare('SELECT halted FROM guide_trial_control').first()).halted,1);
  await stopTrial(db);
  assert.deepEqual(await runTrial(db,config,mock),{status:'blocked'});
  assert.equal(dispatched,2);
  console.log('PASS: trial disabled by default, bounded synthetic input, timeout reservation, no-charge reconciliation, atomic concurrent cap, and sticky shutdown on billed overrun');
} finally {
  await mf.dispose();
}
