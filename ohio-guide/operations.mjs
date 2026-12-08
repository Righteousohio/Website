import { evaluateAdapter } from './evaluation.mjs';
import { mockAdapter } from './providers.mjs';
import { auditDate, resourceAudit } from './resource-audit.mjs';
import { counties, topics } from './catalog.mjs';
import { countySupplements, formCards, formsChecked, formsRecheck, formRepository } from './form-catalog.mjs';

// Filing evidence stays in the staff API until separately reviewed for publication.
const filingEvidence = [
  {county:'Franklin',status:'evidence-reviewed',checked:'2026-12-08',url:'https://drj.fccourts.org/Court-Services/E-Filing',
    note:'The court describes electronic filing for most filings and a paper option for self-represented filers. Review the division-specific administrative orders before publication.'},
  {county:'Hamilton',status:'instructions-located',checked:'2026-12-08',url:'https://www.courtclerk.org/forms-filings/e-filing/',
    note:'The clerk links a Domestic Relations e-filing guide. Check the guide and separate governing rules for scope and exceptions.'},
  {county:'Fairfield',status:'instructions-located',checked:'2026-12-08',url:'https://www.fairfieldcountyohio.gov/dr/FC-Local-Rules-of-Court-DR.html',
    note:'The court publishes a local rules index. Check the controlling rule text and revision before recording any requirement.'},
];

const boundRows = 40;
const count = 10;
const monthOf = now => new Date(now*1000).toISOString().slice(0,7);

export async function seedResourceQueue(db) {
  const snapshot=resourceAudit;
  if (await db.prepare('SELECT id FROM guide_resource_queue WHERE id=?').bind(snapshot.at(-1).id).first()) return;
  await db.batch(Array.from({length:Math.ceil(snapshot.length/boundRows)},(_,index)=>{
    const rows=snapshot.slice(index*boundRows,(index+1)*boundRows);
    return db.prepare(`INSERT INTO guide_resource_queue(id,url,county,category,label,status,reason,http,checked)
      SELECT json_extract(value,'$.id'),json_extract(value,'$.url'),json_extract(value,'$.county'),json_extract(value,'$.category'),
        json_extract(value,'$.label'),json_extract(value,'$.state'),json_extract(value,'$.reason'),json_extract(value,'$.http'),coalesce(json_extract(value,'$.checked'),?)
      FROM json_each(?) WHERE 1
      ON CONFLICT(url,county) DO UPDATE SET label=excluded.label,status=excluded.status,reason=excluded.reason,
        http=excluded.http,checked=excluded.checked
      WHERE guide_resource_queue.reviewer IS NULL AND excluded.status='verified'
        AND (excluded.checked>guide_resource_queue.checked OR
          (excluded.checked=guide_resource_queue.checked AND guide_resource_queue.status IN ('outdated','discovered')))`).bind(auditDate,JSON.stringify(rows));
  }));
}

export async function resourcePage(db,url) {
  await seedResourceQueue(db);
  const status=url.searchParams.get('status')??'';
  const county=url.searchParams.get('county')??'';
  const after=url.searchParams.get('after')??'';
  if ((status&&!['discovered','verified','approved','rejected','outdated'].includes(status))||
      (county&&!counties.includes(county))||(after&&!/^audit-[a-f0-9]{16}$/.test(after))) return null;
  const {results}=await db.prepare(`SELECT id,url,county,category,label,status,reason,http,checked
    FROM guide_resource_queue WHERE (?='' OR status=?) AND (?='' OR county=?) AND id>?
    ORDER BY id LIMIT 26`).bind(status,status,county,county,after).all();
  return {rows:results.slice(0,25),next:results.length>25?results[24].id:null};
}

export async function reviewBatch(db,actor,input,now) {
  if(actor.role!=='reviewer'||!Array.isArray(input.ids)||!['approved','rejected'].includes(input.decision)
    ||input.ids.length<1||input.ids.length>25||new Set(input.ids).size!==input.ids.length
    ||!input.ids.every(id=>typeof id==='string'&&/^audit-[a-f0-9]{16}$/.test(id))) return false;
  const ids=JSON.stringify(input.ids);
  // All selected items must still qualify, otherwise the full batch is rejected.
  const [log, updated]=await db.batch([
    db.prepare(`INSERT INTO guide_resource_decisions(reviewer,decision,targets,created)
      SELECT ?,?,?,? WHERE (SELECT count(*) FROM guide_resource_queue
        WHERE id IN (SELECT value FROM json_each(?)) AND status IN ('discovered','verified')
        AND (?='rejected' OR (status='verified' AND checked>=date(?,'unixepoch','-30 days'))))=?`)
      .bind(actor.key,input.decision,ids,now,ids,input.decision,now,input.ids.length),
    db.prepare(`UPDATE guide_resource_queue SET status=?,reviewer=?,updated=?
      WHERE id IN (SELECT value FROM json_each(?)) AND changes()=1`).bind(input.decision,actor.key,now,ids),
    db.prepare(`INSERT OR IGNORE INTO guide_crawl_targets(id,url,county,kind,state,proposer,reviewer)
      SELECT id,url,county,'html','active','directory-audit',reviewer FROM guide_resource_queue
      WHERE ?='approved' AND changes()=? AND id IN (SELECT value FROM json_each(?)) AND status='approved'`)
      .bind(input.decision,input.ids.length,ids),
  ]);
  return log.meta.changes===1&&updated.meta.changes===input.ids.length;
}

export async function formList(db,now) {
  const today=new Date(now*1000).toISOString().slice(0,10);
  const {results}=await db.prepare(`SELECT f.source_id,f.status,f.checked,f.sha FROM guide_fetch_state f
    WHERE f.source_id LIKE 'official-%' OR f.source_id='affidavit'`).all();
  return {repository:formRepository,supplements:today>=formsChecked&&today<formsRecheck?countySupplements:[],forms:formCards.map(form=>{
    const fetched=results.find(row=>row.source_id===(form.code==='Affidavit3'?'affidavit':'official-'+form.code));
    const current=today>=formsChecked&&today<formsRecheck&&(!fetched||
      (fetched.status==='ok'&&fetched.sha===form.sha256&&fetched.checked>=now-172800));
    return {...form,sections:current?form.sections:[],current,reviewed:formsChecked,recheck:formsRecheck};
  })};
}

export async function impactStatements(db, event, request, result, now, owner, secret) {
  const dimensions=[['engagement','guide-answers',1]];
  if(counties.includes(request.county)) dimensions.push(['county',request.county,1]);
  if(Object.hasOwn(topics,request.topic)) dimensions.push(['topic',request.topic,1]);
  if(result.sources.length) dimensions.push(['referral-links','displayed',result.sources.length]);
  const month=monthOf(now);
  const statements=dimensions.map(([metric,bucket,total])=>db.prepare(`
    INSERT INTO guide_impact(month,metric,bucket,total)
    SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM guide_usage WHERE id=?)
    ON CONFLICT(month,metric,bucket) DO UPDATE SET total=guide_impact.total+excluded.total
  `).bind(month,metric,bucket,total,event));
  if(typeof secret==='string'&&/^[a-f0-9]{64}$/i.test(secret)) {
    const key=await crypto.subtle.importKey('raw',Uint8Array.from(secret.match(/../g),byte=>parseInt(byte,16)),
      {name:'HMAC',hash:'SHA-256'},false,['sign']);
    for(const [metric,bucket] of dimensions) {
      // Domain separation prevents linking the same contributor across cells or months.
      const signature=await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(JSON.stringify([month,metric,bucket,owner])));
      const token=Array.from(new Uint8Array(signature),byte=>byte.toString(16).padStart(2,'0')).join('');
      statements.push(db.prepare(`INSERT OR IGNORE INTO guide_impact_contributors(month,metric,bucket,token)
        SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM guide_usage WHERE id=?)`).bind(month,metric,bucket,token,event));
    }
  }
  return statements;
}

export async function operationsSummary(db,now) {
  await seedResourceQueue(db);
  const [coverage,states,failures,docs,impact]=await db.batch([
    db.prepare(`SELECT county, count(*) AS total, sum(status='verified') AS verified,sum(status='approved') AS approved
      FROM guide_resource_queue WHERE county<>'' GROUP BY county`),
    db.prepare('SELECT status,count(*) AS total FROM guide_resource_queue GROUP BY status'),
    db.prepare(`SELECT t.url,f.status,f.checked FROM guide_fetch_state f JOIN guide_crawl_targets t ON t.id=f.source_id
      WHERE f.status<>'ok' OR f.checked<? ORDER BY f.checked DESC LIMIT 25`).bind(now-172800),
    db.prepare(`SELECT count(*) FILTER(WHERE expires>?) AS active_fictional,
      count(*) FILTER(WHERE expires<=?) AS awaiting_expiry_cleanup FROM guide_fixtures`).bind(now,now),
    db.prepare(`SELECT month,metric,bucket,total FROM guide_impact
      WHERE month<? AND (
        SELECT count(*) FROM guide_impact_contributors c
        WHERE c.month=guide_impact.month AND c.metric=guide_impact.metric AND c.bucket=guide_impact.bucket
      )>=? ORDER BY month DESC,metric,bucket LIMIT 300`).bind(monthOf(now),count),
  ]);
  return {
    filingEvidence,
    coverage:counties.map(county=>coverage.results.find(row=>row.county===county)??{county,total:0,verified:0,approved:0}),
    states:states.results, retrievalAttention:failures.results, documents:docs.results[0], impact:impact.results,
    reportRule:'Completed months only; cells with fewer than 10 distinct contributors suppressed. Counts are interactions and links displayed, not confirmed referrals.',
    safety:await evaluateAdapter(mockAdapter),
    cost:{documentFees:0, modelFees:0, simulatedCeiling:20},
  };
}
