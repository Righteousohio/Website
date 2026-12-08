import { counties, screen, sources } from './catalog.mjs';

import { formCards } from './form-catalog.mjs';
import { resourceAudit } from './resource-audit.mjs';
import { countyCandidates } from './county-candidates.mjs';

const day = 86400;
const maxBytes = 1_000_000;
const maxText = 80_000;
const builtins = [
  ...Object.entries(sources).filter(([id]) => !['crisis','emergency','affidavit'].includes(id)),
  ...formCards.map(item=>[item.code==='Affidavit3'?'affidavit':'official-'+item.code,item]),
];
const auditUrls = new Map(resourceAudit.filter(row=>row.state==='verified').map(row=>[row.county+'|'+row.url,row]));
const hosts = new Set([
  'codes.ohio.gov', 'www.supremecourt.ohio.gov', 'www.ohiolegalhelp.org', 'jfs.ohio.gov',
  'childrenandyouth.ohio.gov', 'www.ohiobar.org', 'fatherhood.ohio.gov', 'drj.fccourts.org',
]);

export function validTarget(raw, county) {
  if (typeof raw !== 'string' || raw.length > 300 || typeof county !== 'string' ||
      (county && !counties.includes(county))) return null;
  try {
    const url = new URL(raw);
    const exactAudit=auditUrls.has(county+'|'+raw);
    const exactCounty=Boolean(county&&exactAudit)||countyCandidates.some(candidate=>candidate.county===county&&candidate.url===raw);
    if (url.protocol !== 'https:' || (!hosts.has(url.hostname)&&!exactCounty&&!exactAudit) || url.username || url.password ||
        url.port || url.search || url.hash || url.href !== raw || /%/.test(url.pathname)) return null;
    if ((url.hostname === 'drj.fccourts.org' && county !== 'Franklin') ||
        (county && !exactCounty && url.hostname !== 'drj.fccourts.org' && url.hostname !== 'www.supremecourt.ohio.gov')) return null;
    return url;
  } catch { return null; }
}

export const clean = text => text.replace(/\s+/gu,' ').trim();
const digest = async bytes => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
const publicHeaders = { Accept:'text/html, application/pdf' };

export async function seedTargets(db) {
  await db.batch(builtins.map(([id,item]) => db.prepare(`
    INSERT OR IGNORE INTO guide_crawl_targets(id,url,county,kind,state,proposer,reviewer)
    VALUES (?,?,?,?,'active','registry','reviewed-bootstrap')
  `).bind(id,item.url,item.county??'',item.sha256?'pdf':'html')));
}

async function collect(response,limit) {
  if (!response.body) throw new Error('empty');
  const reader = response.body.getReader();
  const bytes = new Uint8Array(limit);
  let size = 0;
  for (;;) {
    const {done,value}=await reader.read();
    if (done) return bytes.subarray(0,size);
    if (size+value.length>limit) { await reader.cancel(); throw new Error('oversize'); }
    bytes.set(value,size);
    size+=value.length;
  }
}

async function htmlText(bytes) {
  let value = '';
  const transformed = new HTMLRewriter().on('script,style,template,iframe,svg,noscript,[hidden],head,nav,footer', {
    element(item) { item.remove(); },
  }).transform(new Response(bytes,{headers:{'Content-Type':'text/html; charset=utf-8'}}));
  const sanitized = new HTMLRewriter().on('body', {
    text(chunk) { if(value.length<maxText) value+=chunk.text.slice(0,maxText-value.length); },
  }).transform(transformed);
  await sanitized.arrayBuffer();
  return clean(value);
}

export async function inspectTarget(target, previous, now, fetcher = fetch) {
  if (!validTarget(target.url,target.county)) return { status:'blocked' };
  const headers = { ...publicHeaders };
  if (previous?.sha && previous.etag) headers['If-None-Match'] = previous.etag;
  if (previous?.sha && previous.modified) headers['If-Modified-Since'] = previous.modified;
  try {
    const response = await fetcher(target.url,{headers,redirect:'manual',signal:AbortSignal.timeout(5000)});
    if (response.status === 304 && previous?.sha) return { ...previous, checked:now, status:'ok' };
    if (!response.ok) {
      await response.body?.cancel();
      return {status:'http-'+response.status};
    }
    const media = response.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase();
    if (media !== (target.kind==='pdf'?'application/pdf':'text/html')) {
      await response.body?.cancel();
      return {status:'type-mismatch'};
    }
    const bytes = await collect(response,target.kind==='pdf'?2*maxBytes:maxBytes);
    if (!bytes.length) return {status:'empty'};
    if (target.kind==='pdf' && new TextDecoder().decode(bytes.subarray(0,5))!=='%PDF-') return {status:'type-mismatch'};
    const text = target.kind==='html'?await htmlText(bytes):'';
    if (!text && target.kind==='html') return {status:'empty'};
    return {status:'ok',sha:await digest(target.kind==='html'?new TextEncoder().encode(text):bytes),text,retrieved:now,
      etag:response.headers.get('ETag')?.slice(0,250)??'',modified:response.headers.get('Last-Modified')?.slice(0,120)??''};
  } catch { return {status:'unavailable'}; }
}

export async function refresh(db, target, now, fetcher) {
  const existing=await db.prepare('SELECT * FROM guide_fetch_state WHERE source_id=?').bind(target.id).first();
  if (existing?.checked>=now-300) return;
  // Claim the check before network I/O. A failed or unfinished check withholds that source.
  const claim=await db.prepare(`
    INSERT INTO guide_fetch_state(source_id,status,checked) VALUES (?,'checking',?)
    ON CONFLICT(source_id) DO UPDATE SET status='checking',checked=excluded.checked WHERE guide_fetch_state.checked<?
  `).bind(target.id,now,now-300).run();
  if(!claim.meta.changes) return;
  const result=await inspectTarget(target,existing,now,fetcher);
  await db.prepare(`UPDATE guide_fetch_state SET status=?,sha=?,retrieved=?,text=?,etag=?,modified=?
    WHERE source_id=? AND checked=?`).bind(result.status,result.sha??existing?.sha??null,result.retrieved??existing?.retrieved??null,
      result.text??existing?.text??'',result.etag??existing?.etag??'',result.modified??existing?.modified??'',target.id,now).run();
}

export async function refreshDue(db,now,fetcher,topic,county) {
  const selected = topic === 'paperwork' ? ['affidavit','affidavitLaw']
    : topic === 'court-basics' ? ['rights','forms']
    : topic === 'local-resources' ? [county==='Franklin'?'franklin':'courts','courts'] : [];
  const {results}=await db.prepare(`
    SELECT t.* FROM guide_crawl_targets t LEFT JOIN guide_fetch_state f ON f.source_id=t.id
    WHERE t.state='active' AND coalesce(f.checked,0)<?
      AND (?=0 OR t.id IN (SELECT value FROM json_each(?)) OR (t.county<>'' AND t.county=?))
    ORDER BY coalesce(f.checked,0),t.id LIMIT ?
  `).bind(now-day,Number(Boolean(topic)),JSON.stringify(selected),county??'',topic?2:6).all();
  await Promise.all(results.map(target=>refresh(db,target,now,fetcher)));
}

export async function blockedSources(db,now) {
  const {results}=await db.prepare(`
    SELECT t.id,t.kind,t.state,f.sha,f.status,f.checked,
       EXISTS(SELECT 1 FROM guide_passages p WHERE p.source_id=t.id AND p.sha=f.sha AND p.reviewer IS NOT NULL) AS reverified
    FROM guide_crawl_targets t LEFT JOIN guide_fetch_state f ON f.source_id=t.id
  `).all();
  return new Set(results.filter(row=>{
    const known=sources[row.id];
    if(!known) return true;
    if(row.state!=='active') return true;
    if(!row.checked) return false; // The bootstrap catalog has its own fixed expiration.
    if(row.status!=='ok'||row.checked<now-2*day) return true;
    // The form walkthrough is tied to reviewed bytes. HTML links use approved excerpts after a refresh.
    return row.kind==='pdf' ? row.sha!==known.sha256 : true;
  }).map(row=>row.id));
}

export async function retrieve(db,{topic,county,query},now) {
  const terms=typeof query==='string'?(query.toLowerCase().match(/[a-z0-9]{2,}/g)??[]).slice(0,8):[];
  const match=terms.length ? terms.map(term=>'"'+term+'"').join(' OR ') : '';
  const {results}=await db.prepare(`
    SELECT p.rowid AS id,p.text,t.url,t.county,t.id AS source_id,f.retrieved,f.checked,p.verified_at
    FROM guide_passages p JOIN guide_crawl_targets t ON t.id=p.source_id
    JOIN guide_fetch_state f ON f.source_id=t.id AND f.sha=p.sha
    WHERE t.state='active' AND f.status='ok' AND f.checked>=? AND p.verified_at>=?
      AND p.topic=? AND (t.county='' OR t.county=?)
      AND (?='' OR p.rowid IN (SELECT rowid FROM guide_search WHERE guide_search MATCH ?))
    ORDER BY (t.county<>'') DESC,p.rowid DESC LIMIT 5
  `).bind(now-2*day,now-30*day,topic,county,match,match||'__guide_no_search__').all();
  return results.filter(row=>validTarget(row.url,row.county)&&screen(row.text)==='ok');
}

export function suggestedExcerpts(text) {
  // Candidate passages never enter the answer index without an independent reviewer.
  return text.slice(0,16000).split(/(?<=[.!?])\s+/u)
    .map(clean).filter(value=>value.length>=55 && value.length<=650 && screen(value)==='ok').slice(0,12);
}
