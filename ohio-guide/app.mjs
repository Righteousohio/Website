import { answer, counties, legalDisclaimer, sources, topics } from './catalog.mjs';
import { resourceAudit } from './resource-audit.mjs';
import { countySupplements, formCards, formRepository, formsChecked, formsRecheck } from './form-catalog.mjs';
import { countyCandidates } from './county-candidates.mjs';
import { candidates, defaults } from './providers.mjs';
import { fixtureReports } from './fixture-reports.mjs';
import { fixtures, fixtureFindings } from './fixtures.mjs';

const cloud = location.origin === 'https://guide-dev.righteoussociety.org';
const workspace = document.querySelector('#workspace');
const nav = document.querySelector('#nav');
const status = document.querySelector('#status');
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
const options = list => list.map(([key,label]) => `<option value="${escape(key)}">${escape(label)}</option>`).join('');
const checked = Object.keys(sources);
const rehearsal = { versions:[], publications:[], files:[], settings:{...defaults} };
let active = 'guide', role = 'rehearsal';
let reviewFilter={status:'verified',county:'',after:''};

async function call(path, options = {}) {
  const response = await fetch(path,{cache:'no-store',...options});
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error ?? 'Request failed.');
  return payload;
}
const post = (path, data) => call(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
const panel = (title, html) => `<section class="panel"><h2>${title}</h2>${html}</section>`;
const approvals = () => checked.filter(id => rehearsal.publications.findLast(publication => publication.source === id)?.enabled !== false);
const sourceList = result => result.sources.length ? `<h3>Sources</h3><ul>${result.sources.map(source =>
  `<li><a rel="noreferrer" href="${escape(source.url)}">${escape(source.title)}</a> · checked ${escape(source.verified)}</li>`).join('')}</ul>` : '';
function renderResult(result) {
  document.querySelector('#answer').innerHTML = `${result.lines.map(line => `<p>${escape(line)}</p>`).join('')}
  ${result.steps?.map(([name,text]) => `<h3>${escape(name)}</h3><p>${escape(text)}</p>`).join('') ?? ''}
  ${result.legalDisclaimer ? `<p class="notice">${escape(result.legalDisclaimer)}</p>` : ''}${sourceList(result)}`;
  document.querySelector('#answer').focus();
}

function guide() {
  return '<div class="grid">' + panel('Choose a topic', `<form data-form="guide">
  <label>Educational topic<select name="topic">${options(Object.entries(topics))}</select></label>
  <label>Ohio county (optional)<select name="county">${options([['','Statewide'],...counties.map(name=>[name,name])])}</select></label>
  <label>Optional fictional question for safety testing<textarea name="note" maxlength="400"></textarea></label>
  <p>Answers follow the selected topic. Use no names, case numbers, or private information.</p>
  <button>Show guidance</button></form>`) + panel('Educational response', '<div id="answer" tabindex="-1" aria-live="polite"><p>Select a topic to begin.</p></div>') + '</div>';
}
function paperwork() {
  const files = Object.keys(fixtures);
  return `<p class="notice">${escape(legalDisclaimer)}</p><div class="grid">` +
    panel('Ohio paperwork walkthrough', `<p>Review the current official Parenting Proceeding Affidavit instructions, then try a fictional sample.</p>
    <form data-form="paperwork"><label>Statewide form<select name="code">${options([['Affidavit3','Parenting Proceeding Affidavit'],...formCards.filter(row=>row.code!=='Affidavit3').map(row=>[row.code,row.title])])}</select></label><button>Open verified form walkthrough</button></form>
    <p>Statewide forms may have local supplements. Verify filing requirements with the court.</p>
    <details><summary>Verified local filing resources</summary>${new Date().toISOString().slice(0,10)<formsRecheck
      ? countySupplements.map(entry=>`<p>${escape(entry.county)} · ${escape(entry.division)}</p><ul>${entry.resources.map(item=>`<li><a href="${escape(item.url)}">${escape(item.title)}</a></li>`).join('')}</ul>`).join('')
      : '<p>Local resource review expired. Open the official court directory for current links.</p>'}
    <p>Local supplements for other counties are awaiting review.</p></details>
    <ul>${files.map(file => `<li><a href="./fixtures/${file}" download>${escape(file)}</a></li>`).join('')}</ul>
    <form data-form="fixture">${cloud ? '<label>Bundled fictional PDF or PNG<input type="file" name="file" accept="application/pdf,image/png" required></label>' : `<label>Fictional sample<select name="fixture">${options(files.map(file => [file,file]))}</select></label><p>This browser review uses the bundled sample. It cannot accept uploads.</p>`}
    <button>Review fictional sample</button></form>
    <ul id="files"></ul>`) +
    panel('Form notes', '<div id="answer" tabindex="-1" aria-live="polite"><p>Choose the walkthrough or a fictional sample.</p></div>') + '</div>';
}
async function listFiles() {
  const list = document.querySelector('#files');
  if (!list) return;
  const rows = cloud ? (await call('/api/fixture')).fixtures : rehearsal.files;
  list.innerHTML = rows.map(item => `<li>${escape(item.kind)} <button class="secondary" type="button" data-delete="${escape(item.id)}">Delete sample</button></li>`).join('');
}
async function admin() {
  const data = cloud ? await call('/api/admin') : { ...rehearsal, enabled:approvals(), usage:[] };
  const settings=data.settings??defaults;
  const modelOptions=selected=>[['mock',{label:'Offline simulator'}],...Object.entries(candidates)].map(([id,item])=>
    `<option value="${escape(id)}" ${id===selected?'selected':''}>${escape(item.label)}</option>`).join('');
  const models=`<p>Candidate routing is recorded for evaluation. This build only executes the offline adapter.</p>
   <form data-form="model-settings"><label>Routine model<select name="routine">${modelOptions(settings.routine)}</select></label>
   <label>Document model<select name="complex">${modelOptions(settings.complex)}</select></label>
   <label>Replies per member / month<input name="replies" type="number" min="1" max="100" value="${settings.replies}" required></label>
   <label>Monthly ceiling in USD<input name="monthly" type="number" min="0" max="20" step=".01" value="${settings.monthly_micros/1e6}" required></label>
   <button>Save evaluation policy</button></form>`;
  const canDraft = role === 'editor' || role === 'rehearsal';
  const canPublish = role === 'reviewer' || role === 'rehearsal';
  const table = Object.entries(sources).map(([id,item]) => `<li><strong>${escape(item.title)}</strong><p>${data.enabled.includes(id) ? 'Available for retrieval' : 'Disabled'} · checked ${item.verified} · recheck by ${item.recheck}</p></li>`).join('');
  const versions = data.versions.map(version => `<li>Version ${version.id} · ${escape(sources[version.source_id]?.title)} · ${version.enabled ? 'Enable' : 'Disable'} ${canPublish ? `<button data-publish="${version.id}" type="button">Publish</button> <button class="secondary" data-rollback="${version.id}" type="button">Restore published version</button>` : ''}</li>`).join('');
  const targets=(data.targets??[]).map(item=>`<li><p>${escape(item.url)} · ${escape(item.county||'Statewide')} · ${escape(item.state)} · ${escape(item.status||'Unchecked')}${item.sha&&!item.reviewed?' · Review needed':''}</p>
    ${item.sha?`<button type="button" class="secondary" data-source-action="snapshot" data-source-id="${escape(item.id)}">Inspect snapshot</button>`:''}
    ${item.state==='active'?`<button type="button" class="secondary" data-source-action="source-refresh" data-source-id="${escape(item.id)}">Check source</button>`:''}
    ${canPublish?`<button type="button" data-source-action="${item.state==='active'?'source-remove':'source-approve'}" data-source-id="${escape(item.id)}">${item.state==='active'?'Remove':'Approve'}</button>`:''}</li>`).join('');
  const propose=`<form data-form="source-propose"><label>Allowlisted source URL<input name="url" type="url" list="court-candidates" required></label><datalist id="court-candidates">${options(countyCandidates.map(item=>[item.url,item.label]))}</datalist>
    <label>County<select name="county">${options([['','Statewide'],...counties.map(x=>[x,x])])}</select></label><button>Propose source</button></form>`;
  const passages=(data.passages??[]).map(row=>`<li><p>${escape(row.text)}</p><p>${row.reviewer?'Published':'Awaiting review'}</p>
    ${canPublish&&!row.reviewer?`<button type="button" data-source-action="passage-publish" data-source-id="${row.id}">Publish excerpt</button>`:''}</li>`).join('');
  return '<div class="grid">' + panel('Source registry', `<ul>${table}</ul>`) +
    panel('Review and publish', `<p>${cloud ? 'Publishing requires a separate reviewer with verified MFA.' : 'Review mode simulates distinct editor and reviewer actions. Changes reset when this page reloads.'}</p>
    ${canDraft ? `<form data-form="draft"><label>Source<select name="source">${options(Object.entries(sources).map(([id,item])=>[id,item.title]))}</select></label><label>Draft change<select name="enabled"><option value="false">Disable source</option><option value="true">Enable source</option></select></label><button>Draft change</button></form>` : ''}
    <ul>${versions}</ul>`) + panel('Usage and coverage', `<p>88 Ohio counties are selectable. Court links and county filing instructions have separate review requirements.</p>
    <p>Simulated ceiling: $${(settings.monthly_micros/1e6).toFixed(2)}/month. Member allowance: ${settings.replies} replies/month.</p>
    <ul>${(data.modelEvents??[]).map(row=>`<li>${escape(row.requested_model)} · ${escape(row.adapter)} · ${escape(row.outcome)} · ${row.count} calls · ${row.mean_ms} ms mean</li>`).join('')}</ul>
    <ul>${data.usage.map(row=>`<li>${escape(row.month)} · ${row.replies} replies · $${(row.reserved_micros/1e6).toFixed(2)} simulated</li>`).join('')}</ul>`)
    + (canPublish?panel('Model evaluation and limits',models):'')
    + (cloud?panel('Approved web retrieval',`${canDraft?propose:''}<ul>${targets}</ul><div id="source-snapshot"></div>`)
      + panel('Indexed excerpts',`<ul>${passages}</ul>`):'')
    + '</div>';
}
async function operations() {
  const parameters=new URLSearchParams(reviewFilter);
  const data=cloud?await call('/api/admin/operations'):null;
  const queue=cloud?await call('/api/admin/resources?'+parameters):{
    rows:resourceAudit.filter(row=>(!reviewFilter.status||row.state===reviewFilter.status)&&(!reviewFilter.county||row.county===reviewFilter.county)).slice(0,25)
      .map(row=>({...row,status:row.state})),next:null,
  };
  const dashboard=cloud?data.states.map(row=>`<li>${escape(row.status)} · ${row.total}</li>`).join('')
    : ['discovered','verified','rejected','outdated'].map(state=>`<li>${state} · ${resourceAudit.filter(row=>row.state===state).length}</li>`).join('');
  const targetOptions=[['','All statuses'],...['discovered','verified','approved','rejected','outdated'].map(v=>[v,v])];
  const select=(values,selected)=>values.map(([id,label])=>`<option value="${escape(id)}" ${id===selected?'selected':''}>${escape(label)}</option>`).join('');
  return '<div class="grid">'+panel('Ohio coverage',`<ul>${dashboard}</ul><p>All 88 counties are represented in the intake review. Approval of a source does not approve its filing instructions.</p>
    <details><summary>County filing evidence for staff review</summary><ul>${(data?.filingEvidence??[]).map(item=>
      `<li><a href="${escape(item.url)}">${escape(item.county)}</a> · ${escape(item.status)} · ${escape(item.note)}</li>`).join('')}</ul></details>
    <details><summary>See county coverage</summary><ul>${counties.map(county=>{
      const matching=data?.coverage.find(row=>row.county===county);
      return `<li>${escape(county)} · ${matching?.total??resourceAudit.filter(row=>row.county===county).length} candidates${matching?` · ${matching.verified} verified · ${matching.approved} approved`:''}</li>`;
    }).join('')}</ul></details>`)+panel('Resource review queue',`<form data-form="resource-filter"><label>Status<select name="status">${select(targetOptions,reviewFilter.status)}</select></label>
    <label>County<select name="county">${select([['','All counties'],...counties.map(v=>[v,v])],reviewFilter.county)}</select></label><button>Filter queue</button></form>
    <form data-form="resource-review"><ul>${queue.rows.map(row=>`<li><p>${cloud&&role==='reviewer'&&['verified','discovered'].includes(row.status)?`<label><input name="ids" type="checkbox" value="${escape(row.id)}"> Select ${escape(row.label)}</label>`:escape(row.label)}
      </p><p>${escape(row.county||'Statewide')} · ${escape(row.category)} · ${escape(row.status)} · ${escape(row.reason)}</p><p><a href="${escape(row.url)}" rel="noreferrer">Open source for review</a> · checked ${escape(row.checked??'in the intake audit')}</p></li>`).join('')}</ul>
    ${cloud&&role==='reviewer'?'<label>Decision<select name="decision"><option value="approved">Approve verified resources</option><option value="rejected">Reject selected resources</option></select></label><button>Review selected batch</button>':''}</form>
    ${queue.next?`<button type="button" data-resource-next="${escape(queue.next)}">More results</button>`:''}`)+
    panel('Retrieval and document status',`<p>Failed or stale checks: ${data?.retrievalAttention.length??'available in Worker'}.</p>
    <ul>${(data?.retrievalAttention??[]).map(row=>`<li>${escape(row.url)} · ${escape(row.status)}</li>`).join('')}</ul>
    <p>Active fictional samples: ${data?.documents.active_fictional??rehearsal.files.length}. Live uploads, OCR jobs and provider costs are disabled.</p>`)+
    panel('Safety and impact',`<p>${data?data.safety.filter(row=>row.passed).length+'/'+data.safety.length+' offline safety evaluation cases passed':'Safety evaluation results available in Worker.'}</p>
    <p>Model and OCR provider charges: $0. Simulated model ceiling: $20/month.</p>
    <p>${escape(data?.reportRule??'Impact reporting uses coarse counts and suppresses small cells.')}</p>
    <ul>${(data?.impact??[]).map(row=>`<li>${escape(row.month)} · ${escape(row.metric)} · ${escape(row.bucket)} · ${row.total}</li>`).join('')}</ul>`)+
    '</div>';
}
async function render() {
  const entries = role === 'member' ? [['guide','Educational guidance'],['paperwork','Court paperwork']]
    : role === 'rehearsal' ? [['guide','Educational guidance'],['paperwork','Court paperwork'],['admin','Source management'],['operations','Operations & impact']] : [['admin','Source management'],['operations','Operations & impact']];
  if (!entries.some(([id])=>id===active)) active=entries[0][0];
  nav.innerHTML = entries.map(([id,label])=>`<button type="button" data-tab="${id}" ${id===active?'aria-current="page"':''}>${label}</button>`).join('');
  workspace.innerHTML = active === 'guide' ? guide() : active === 'paperwork' ? paperwork() : active==='operations'?await operations():await admin();
  workspace.removeAttribute('aria-busy');
  if (active === 'paperwork') await listFiles();
}
nav.addEventListener('click', async event => {
  if (!event.target.dataset.tab) return;
  active = event.target.dataset.tab;
  status.textContent='';
  try { await render(); document.querySelector('#main').focus(); }
  catch (error) { status.textContent=error.message; }
});
workspace.addEventListener('change', event=>{
  if(event.target.name==='suggestion'&&event.target.value)event.target.form.elements.text.value=event.target.value;
});
workspace.addEventListener('submit', async event => {
  event.preventDefault();
  const form=event.target;
  const data=new FormData(form);
  const kind=form.dataset.form;
  status.textContent='';
  if (event.submitter) event.submitter.disabled=true;
  try {
    if(kind==='resource-filter') {
      reviewFilter={status:data.get('status'),county:data.get('county'),after:''};
      await render();
    } else if(kind==='resource-review') {
      await post('/api/admin/resources',{ids:data.getAll('ids'),decision:data.get('decision')});
      await render();status.textContent='Batch decision recorded.';
    } else if(kind==='paperwork'&&data.get('code')!=='Affidavit3') {
      const today=new Date().toISOString().slice(0,10);
      const list=cloud?(await call('/api/forms')).forms:formCards.map(form=>({...form,current:today>=formsChecked&&today<formsRecheck}));
      const form=list.find(item=>item.code===data.get('code'));
      if(!form) throw new Error('Form unavailable.');
      renderResult({lines:[form.title,'Statewide form · amended '+form.amended,form.current?'Confirm any local requirements with the court.':'The reviewed version needs verification before these notes can be shown.'],
        steps:form.current?form.sections:[],legalDisclaimer,
        sources:[...(form.current?[{title:form.title,url:form.url,verified:formsChecked}]:[]),{title:'Official Ohio forms repository',url:formRepository,verified:formsChecked}]});
    } else if (kind==='guide' || kind==='paperwork') {
      const input={topic:kind==='paperwork'?'paperwork':data.get('topic'),county:data.get('county')??'',note:data.get('note')??'',jurisdiction:'Ohio'};
      renderResult(cloud?await post('/api/answer',input):answer(input,approvals()));
    } else if (kind==='fixture') {
      let result;
      if (cloud) {
        const file=data.get('file');
        result=await call('/api/fixture',{method:'POST',headers:{'Content-Type':file.type},body:file});
      } else {
        const kind=String(data.get('fixture'));
        if (!Object.hasOwn(fixtures,kind) || rehearsal.files.length>=3) throw new Error('Choose a bundled sample or delete a sample first.');
        rehearsal.files.push({id:crypto.randomUUID(),kind});
        result={ ...fixtureFindings, processing:fixtureReports[kind], review:answer({topic:'paperwork'},approvals()) };
      }
      const processing=result.processing;
      const extraction=processing?`Fictional extraction report: ${processing.extractor}. Possible blanks: ${processing.possible_blanks.join(', ')||'none detected'}. The upload version was not verified.`:'';
      renderResult({...result.review, lines:[result.form,...(extraction?[extraction]:[]),...result.warnings,...result.review.lines]});
      await listFiles();
    } else if (kind==='model-settings') {
      const policy={routine:data.get('routine'),complex:data.get('complex'),replies:Number(data.get('replies')),
        monthly_micros:Math.round(Number(data.get('monthly'))*1e6)};
      if (cloud) await post('/api/admin',{action:kind,...policy});
      else rehearsal.settings=policy;
      await render();status.textContent='Evaluation settings saved. Provider calls remain disabled.';
    } else if (kind==='source-propose' || kind==='passage-draft') {
      await post('/api/admin',{action:kind,...Object.fromEntries(data)});
      await render();status.textContent='Awaiting independent review.';
    } else if (kind==='draft') {
      const source=String(data.get('source')),enabled=data.get('enabled')==='true';
      if (cloud) await post('/api/admin',{action:'draft',source,enabled});
      else rehearsal.versions.unshift({id:rehearsal.versions.length+1,source_id:source,enabled});
      await render(); status.textContent='Draft recorded.';
    }
  } catch(error) { status.textContent=error.message; }
  finally { if(event.submitter) event.submitter.disabled=false; }
});
workspace.addEventListener('click',async event=>{
  const { publish, rollback, delete:id }=event.target.dataset;
  try {
    const action=event.target.dataset.sourceAction;
    if(event.target.dataset.resourceNext) {
      reviewFilter.after=event.target.dataset.resourceNext;await render();
    } else if(action==='snapshot') {
      const key=event.target.dataset.sourceId;
      const record=await call('/api/admin/source?id='+encodeURIComponent(key));
      document.querySelector('#source-snapshot').innerHTML=`<h3>Fetched public text</h3><p>${escape(record.text||'This source has metadata only.')}</p>
       ${role==='editor'&&record.text?`<form data-form="passage-draft"><input type="hidden" name="id" value="${escape(key)}"><input type="hidden" name="sha" value="${escape(record.sha)}">
       <label>Topic<select name="topic">${options(Object.entries(topics))}</select></label>
       <label>Suggested passage<select name="suggestion"><option value="">Write or paste a passage</option>${options(record.suggestions.map(line=>[line,line]))}</select></label>
       <label>Exact excerpt<textarea name="text" maxlength="900" required></textarea></label><button>Draft excerpt</button></form>`:''}`;
    } else if (action) {
      await post('/api/admin',{action,id:action==='passage-publish'?Number(event.target.dataset.sourceId):event.target.dataset.sourceId});
      await render();status.textContent='Source action recorded.';
    } else if (id) {
      if (cloud) await call('/api/fixture/'+encodeURIComponent(id),{method:'DELETE'});
      else rehearsal.files=rehearsal.files.filter(item=>item.id!==id);
      await listFiles();status.textContent='Sample deleted.';
    } else if (publish || rollback) {
      const version=Number(publish ?? rollback);
      if (cloud) await post('/api/admin',{action:publish?'publish':'rollback',version});
      else {
        const entry=rehearsal.versions.find(candidate=>candidate.id===version);
        if (!entry || (rollback&&!rehearsal.publications.some(item=>item.id===version))) throw new Error('Select a previously published version.');
        rehearsal.publications.push({id:version,source:entry.source_id,enabled:entry.enabled});
      }
      await render();status.textContent='Publication recorded.';
    }
  } catch(error){status.textContent=error.message;}
});

try {
  if (cloud) role=(await call('/api/role')).role;
  await render();
} catch(error){workspace.removeAttribute('aria-busy');status.textContent=error.message;}
