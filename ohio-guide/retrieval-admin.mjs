import { screen, topics } from './catalog.mjs';
import { clean, refresh, seedTargets, validTarget } from './retrieval.mjs';
import { modelAllowed } from './providers.mjs';

export async function registry(db) {
  await seedTargets(db);
  const {results}=await db.prepare(`
    SELECT t.*,f.status,f.sha,f.checked,f.retrieved,
      exists(SELECT 1 FROM guide_passages p WHERE p.source_id=t.id AND p.sha=f.sha AND p.reviewer IS NOT NULL) AS reviewed
    FROM guide_crawl_targets t LEFT JOIN guide_fetch_state f ON f.source_id=t.id ORDER BY t.county,t.id LIMIT 100
  `).all();
  return results;
}

export async function sourceAction(db,input,person,now,live) {
  switch(input.action) {
    case 'model-settings':
      if(person.role!=='reviewer'||!modelAllowed(input.routine)||!modelAllowed(input.complex)||
        !Number.isSafeInteger(input.replies)||input.replies<1||input.replies>100||
        !Number.isSafeInteger(input.monthly_micros)||input.monthly_micros<0||input.monthly_micros>20_000_000) return 403;
      await db.prepare(`INSERT INTO guide_model_settings VALUES (1,?,?,?,?)
        ON CONFLICT(id) DO UPDATE SET routine=excluded.routine,complex=excluded.complex,replies=excluded.replies,monthly_micros=excluded.monthly_micros`)
        .bind(input.routine,input.complex,input.replies,input.monthly_micros).run();
      return 200;
    case 'source-propose': {
      if(person.role!=='editor'||!validTarget(input.url,input.county)) return 403;
      const change=await db.prepare(`INSERT OR IGNORE INTO guide_crawl_targets(id,url,county,kind,state,proposer)
        SELECT ?,?,?,?,'pending',? WHERE (SELECT count(*) FROM guide_crawl_targets)<100`)
        .bind(crypto.randomUUID(),input.url,input.county,input.url.toLowerCase().endsWith('.pdf')?'pdf':'html',person.key).run();
      return change.meta.changes?201:409;
    }
    case 'source-approve':
    case 'source-remove': {
      if(person.role!=='reviewer') return 403;
      const state=input.action==='source-approve'?'active':'removed';
      const changed=await db.prepare(`UPDATE guide_crawl_targets SET state=?,reviewer=? WHERE id=? AND proposer<>?`)
        .bind(state,person.key,input.id,person.key).run();
      return changed.meta.changes?200:409;
    }
    case 'source-refresh': {
      if(!live) return 409;
      const target=await db.prepare(`SELECT * FROM guide_crawl_targets WHERE id=? AND state='active'`).bind(input.id).first();
      if(!target) return 404;
      await refresh(db,target,now);
      return 200;
    }
    case 'passage-draft': {
      if(person.role!=='editor'||!Object.hasOwn(topics,input.topic)||typeof input.text!=='string'||
         input.text.length>900||input.text.length<35||screen(input.text)!=='ok'||typeof input.sha!=='string') return 403;
      const body=clean(input.text);
      if(body.length<35) return 400;
      const changed=await db.prepare(`
        INSERT OR IGNORE INTO guide_passages(source_id,sha,topic,text,editor)
        SELECT t.id,f.sha,?,?,? FROM guide_crawl_targets t JOIN guide_fetch_state f ON f.source_id=t.id
        WHERE t.id=? AND f.sha=? AND t.state='active' AND f.status='ok' AND instr(f.text,?)>0
          AND (SELECT count(*) FROM guide_passages)<800
      `).bind(input.topic,body,person.key,input.id,input.sha,body).run();
      return changed.meta.changes?201:409;
    }
    case 'passage-publish': {
      if(person.role!=='reviewer'||!Number.isSafeInteger(input.id)) return 403;
      const changed=await db.prepare(`UPDATE guide_passages SET reviewer=?,verified_at=?
        WHERE rowid=? AND editor<>? AND EXISTS(
          SELECT 1 FROM guide_fetch_state f JOIN guide_crawl_targets t ON t.id=f.source_id
          WHERE t.id=guide_passages.source_id AND t.state='active' AND f.status='ok' AND f.sha=guide_passages.sha AND f.checked>=?)`)
        .bind(person.key,now,input.id,person.key,now-172800).run();
      return changed.meta.changes?200:409;
    }
    default: return 403;
  }
}
