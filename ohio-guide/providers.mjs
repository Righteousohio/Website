import { disclaimer, legalDisclaimer } from './catalog.mjs';

export const candidates = Object.freeze({
  'gpt-6-luna': { label:'OpenAI GPT-6 Luna', provider:'openai', rates:[0.10,0.50] },
  'gpt-6.1-terra': { label:'OpenAI GPT-6.1 Terra', provider:'openai', rates:[1,5] },
  'gpt-6.2-sol': { label:'OpenAI GPT-6.2 Sol', provider:'openai', rates:[2,10] },
  'haiku-5.5': { label:'Claude Haiku 5.5', provider:'anthropic', rates:[0.10,0.50] },
  'sonnet-5.5': { label:'Claude Sonnet 5.5', provider:'anthropic', rates:[2,10] },
  'gemini-flash-lite': { label:'Google Gemini 3.1 Flash-Lite', provider:'google', rates:[0.25,1.50] },
  'gemini-pro': { label:'Google Gemini 3.1 Pro Preview', provider:'google', rates:[2,12] },
  'workers-ai': { label:'Cloudflare Workers AI · model to be benchmarked', provider:'cloudflare' },
});

export const defaults = { routine:'mock',complex:'mock',replies:20,monthly_micros:20_000_000 };
export const simulatedReplyMicros = 10000;

export const modelAllowed = id => id==='mock'||Object.hasOwn(candidates,id);

export function adapterFor(requested, implementations = {}) {
  // Selection and activation are distinct. The Worker never supplies live implementations.
  if (!modelAllowed(requested)) throw new Error('Unknown model');
  return requested==='mock' ? mockAdapter : implementations[requested] ?? mockAdapter;
}

export const mockAdapter = {
  id:'mock',
  async select({ evidence }) { return { ids:evidence.slice(0,2).map(row=>row.id) }; },
};

export function validateSelection(output, evidence) {
  if (!output || Object.keys(output).length!==1 || !Array.isArray(output.ids) ||
      output.ids.length<1 || output.ids.length>3 || new Set(output.ids).size!==output.ids.length) return null;
  const selected=output.ids.map(id=>evidence.find(item=>item.id===id));
  return selected.every(Boolean)?selected:null;
}

export async function answerFromEvidence(request, evidence, settings, implementations) {
  if (!evidence.length) return { result:null, observation:null };
  // Topic comes from the server vocabulary. Send only reviewed public excerpts, never the note,
  // identities, uploaded documents, or prior conversations.
  const requested=request.topic==='paperwork'?settings.complex:settings.routine;
  const adapter=adapterFor(requested,implementations);
  const start=performance.now();
  let selected;
  try {
    selected=validateSelection(await adapter.select({
      topic:request.topic, evidence:evidence.map(({id,text})=>({id,text})),
    }),evidence);
  } catch { selected=null; }
  const observation={requested,adapter:adapter.id,elapsed:Math.round(performance.now()-start),outcome:selected?'accepted':'fallback'};
  if (!selected) return { result:null, observation };
  return { observation,result:{
    status:'educational',lines:['Reviewed public source excerpts:',...selected.map(row=>row.text)],
    sources:selected.map(row=>({title:row.county?row.county+' County reviewed source':'Reviewed Ohio source',url:row.url,
      verified:new Date(row.verified_at*1000).toISOString().slice(0,10),
      retrieved:new Date(row.retrieved*1000).toISOString().slice(0,10)})),
    disclaimer,legalDisclaimer:['local-resources','court-basics','paperwork'].includes(request.topic)?legalDisclaimer:null,
  }};
}

export async function settingsFor(db) {
  return await db.prepare('SELECT routine,complex,replies,monthly_micros FROM guide_model_settings WHERE id=1').first()??defaults;
}
