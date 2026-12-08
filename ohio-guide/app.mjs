import { answer, counties, legalDisclaimer, sources, topics } from './catalog.mjs';
import { fixtures, fixtureFindings } from './fixtures.mjs';

const cloud = location.origin === 'https://guide-dev.righteoussociety.org';
const workspace = document.querySelector('#workspace');
const nav = document.querySelector('#nav');
const status = document.querySelector('#status');
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
const options = list => list.map(([key,label]) => `<option value="${escape(key)}">${escape(label)}</option>`).join('');
const checked = Object.keys(sources);
const rehearsal = { versions:[], publications:[], files:[] };
let active = 'guide', role = 'rehearsal';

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
    <form data-form="paperwork"><button>Open verified form walkthrough</button></form>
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
  const canDraft = role === 'editor' || role === 'rehearsal';
  const canPublish = role === 'reviewer' || role === 'rehearsal';
  const table = Object.entries(sources).map(([id,item]) => `<li><strong>${escape(item.title)}</strong><p>${data.enabled.includes(id) ? 'Available for retrieval' : 'Disabled'} · checked ${item.verified} · recheck by ${item.recheck}</p></li>`).join('');
  const versions = data.versions.map(version => `<li>Version ${version.id} · ${escape(sources[version.source_id]?.title)} · ${version.enabled ? 'Enable' : 'Disable'} ${canPublish ? `<button data-publish="${version.id}" type="button">Publish</button> <button class="secondary" data-rollback="${version.id}" type="button">Restore published version</button>` : ''}</li>`).join('');
  return '<div class="grid">' + panel('Source registry', `<ul>${table}</ul>`) +
    panel('Review and publish', `<p>${cloud ? 'Publishing requires a separate reviewer with verified MFA.' : 'Review mode simulates distinct editor and reviewer actions. Changes reset when this page reloads.'}</p>
    ${canDraft ? `<form data-form="draft"><label>Source<select name="source">${options(Object.entries(sources).map(([id,item])=>[id,item.title]))}</select></label><label>Draft change<select name="enabled"><option value="false">Disable source</option><option value="true">Enable source</option></select></label><button>Draft change</button></form>` : ''}
    <ul>${versions}</ul>`) + panel('Usage and coverage', `<p>88 Ohio counties are selectable. Franklin has a verified court link. County-specific procedures require review.</p>
    <p>Simulated spending ceiling: $25/month. Member allowance: 20 educational replies/month in the Worker.</p>
    <ul>${data.usage.map(row=>`<li>${escape(row.month)} · ${row.replies} replies · $${(row.reserved_micros/1e6).toFixed(2)} simulated</li>`).join('')}</ul>`) + '</div>';
}
async function render() {
  const entries = role === 'member' ? [['guide','Educational guidance'],['paperwork','Court paperwork']]
    : role === 'rehearsal' ? [['guide','Educational guidance'],['paperwork','Court paperwork'],['admin','Source management']] : [['admin','Source management']];
  if (!entries.some(([id])=>id===active)) active=entries[0][0];
  nav.innerHTML = entries.map(([id,label])=>`<button type="button" data-tab="${id}" ${id===active?'aria-current="page"':''}>${label}</button>`).join('');
  workspace.innerHTML = active === 'guide' ? guide() : active === 'paperwork' ? paperwork() : await admin();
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
workspace.addEventListener('submit', async event => {
  event.preventDefault();
  const form=event.target;
  const data=new FormData(form);
  const kind=form.dataset.form;
  status.textContent='';
  if (event.submitter) event.submitter.disabled=true;
  try {
    if (kind==='guide' || kind==='paperwork') {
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
        result={ ...fixtureFindings, review:answer({topic:'paperwork'},approvals()) };
      }
      renderResult({...result.review, lines:[result.form,...result.warnings,...result.review.lines]});
      await listFiles();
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
    if (id) {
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
