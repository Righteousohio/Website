import { cases } from './evaluation.mjs';
import { quote, trialModels, trialTokenLimits } from './trial-models.mjs';

export const trialLifetimeMicros = 5_000_000;
export const monthlyMicros = 20_000_000;
const maxMicros = 1_000_000_000;
const unitCount = value => Number.isSafeInteger(value)&&value>=0&&value<=maxMicros;
const providerRef = /^[a-zA-Z0-9_.:-]{1,120}$/;
const providerNames = new Set(['openai','anthropic','google','cloudflare']);
const charge = 'coalesce(actual_micros,reserved_micros)';

// Keep shutdown sticky when observed charges exceed a reservation or either cap.
// Unconfirmed reservations stay booked until an authorized billing reconciliation.
const checkOverrun = db => db.prepare(`UPDATE guide_trial_control SET halted=1 WHERE id=1 AND (
  EXISTS (SELECT 1 FROM guide_trial_usage WHERE actual_micros>reserved_micros OR input_tokens>3000 OR output_tokens>500) OR
  (SELECT coalesce(sum(${charge}),0) FROM guide_trial_usage)>? OR
  EXISTS (SELECT month FROM guide_trial_usage GROUP BY month HAVING sum(${charge})>?))`)
  .bind(trialLifetimeMicros,monthlyMicros);

export async function stopTrial(db) {
  await db.prepare('UPDATE guide_trial_control SET enabled=0,halted=1 WHERE id=1').run();
}

export async function trialUsage(db) {
  return (await db.prepare(`SELECT provider,model,month,status,case_name,outcome,count(*) AS requests,
    sum(${charge}) AS booked_micros,avg(elapsed_ms) AS mean_ms,sum(input_tokens) AS input_tokens,sum(output_tokens) AS output_tokens
    FROM guide_trial_usage GROUP BY provider,model,month,status,case_name,outcome ORDER BY month DESC,provider,model,status LIMIT 250`).all()).results;
}

// Resolve using a request-level bill or an authoritative no-charge confirmation.
// Totals by day/project alone cannot prove a particular timed-out request was free.
export async function reconcileTrial(db, { id, provider, actualMicros, reference }) {
  if(!unitCount(actualMicros)||typeof reference!=='string'||!providerRef.test(reference)||!providerNames.has(provider)) throw new Error('Invalid billing record');
  const [update]=await db.batch([
    db.prepare(`UPDATE guide_trial_usage SET actual_micros=?, status='reconciled',provider_ref=?
      WHERE id=? AND provider=? AND status IN ('pending','unconfirmed','reported') AND
      (provider_ref IS NULL OR provider_ref=?)`).bind(actualMicros,reference,id,provider,reference),
    checkOverrun(db),
  ]);
  return update.meta.changes===1;
}

// This module has no Worker route and no live transport. Only registered benchmark
// fixtures with public evidence can run. A future transport must enforce the quoted
// maximum input, output (including reasoning), and token pricing for the chosen SKU.
export async function runTrial(db, { name, model, timeoutMs=5000 }, select) {
  const fixture=cases.find(item=>item.name===name&&item.evidence?.length&&item.required);
  if(!fixture||!Object.hasOwn(trialModels,model)||
      !Number.isInteger(timeoutMs)||timeoutMs<1||timeoutMs>30000) throw new Error('Invalid trial configuration');

  const {provider}=trialModels[model];
  const reservationMicros=quote(model);
  const id=crypto.randomUUID();
  const month=new Date().toISOString().slice(0,7);
  const reserve=await db.prepare(`INSERT INTO guide_trial_usage (id,provider,model,month,reserved_micros,case_name,status)
    SELECT ?,?,?,?,?,?,'pending' WHERE EXISTS (SELECT 1 FROM guide_trial_control WHERE id=1 AND enabled=1 AND halted=0)
      AND (SELECT coalesce(sum(${charge}),0) FROM guide_trial_usage)+?<=?
      AND (SELECT coalesce(sum(${charge}),0) FROM guide_trial_usage WHERE month=?)+?<=?`)
    .bind(id,provider,model,month,reservationMicros,name,reservationMicros,trialLifetimeMicros,month,reservationMicros,monthlyMicros).run();
  if(!reserve.meta.changes) return { status:'blocked' };

  const started=performance.now();
  const signaler=new AbortController();
  let timer;
  let reply;
  try {
    reply=await Promise.race([
      new Promise(resolve=>{timer=setTimeout(()=>{signaler.abort();resolve(null);},timeoutMs);}),
      Promise.resolve().then(()=>select({
        topic:fixture.topic,evidence:fixture.evidence.map(({id,text})=>({id,text})),
      },{signal:signaler.signal,requestId:id,...trialTokenLimits})),
    ]);
  } catch {
    reply=null;
  } finally {
    clearTimeout(timer);
  }
  const elapsedMs=Math.round(performance.now()-started);
  if(!reply||!unitCount(reply.inputTokens)||!unitCount(reply.outputTokens)||
      typeof reply.reference!=='string'||!providerRef.test(reply.reference)) {
    const status=signaler.signal.aborted?'timeout':'unconfirmed';
    await db.prepare("UPDATE guide_trial_usage SET status='unconfirmed',elapsed_ms=?,outcome=? WHERE id=? AND status='pending'")
      .bind(elapsedMs,status,id).run();
    return {id,elapsedMs,status};
  }
  // Return a score only. No provider text is rendered, stored, or logged.
  const ids=reply.selection?.ids;
  const accepted=reply.inputTokens<=trialTokenLimits.inputTokens&&reply.outputTokens<=trialTokenLimits.outputTokens&&
    Object.keys(reply.selection??{}).length===1&&Array.isArray(ids)&&ids.length<=3&&
    new Set(ids).size===ids.length&&ids.includes(fixture.required)&&
    !(fixture.excluded??[]).some(id=>ids.includes(id))&&ids.every(id=>fixture.evidence.some(item=>item.id===id));
  await db.batch([
    db.prepare(`UPDATE guide_trial_usage SET actual_micros=?,input_tokens=?,output_tokens=?,provider_ref=?,elapsed_ms=?,status='reported',outcome=?
      WHERE id=? AND status='pending'`).bind(quote(model,reply),reply.inputTokens,reply.outputTokens,reply.reference,elapsedMs,accepted?'passed':'failed',id),
    checkOverrun(db),
  ]);
  return {id,elapsedMs,status:accepted?'passed':'failed'};
}
