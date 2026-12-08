import { apply, eligible, initialState, view } from './model.mjs';

const liveWorker = location.origin === 'https://admin-crm-dev.righteoussociety.org';
const fixtureActor = { id: 'fictional-admin', role: 'Administrator' };
const storageKey = 'rs-crm-fictional-v1';
const sections = [['directory', 'Members'], ['messages', 'Communications'], ['settings', 'Lists & templates'], ['audit', 'Audit log']];
const content = document.querySelector('#content');
const nav = document.querySelector('#navigation');
const status = document.querySelector('#status');
const mode = document.querySelector('#mode');
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const option = (value, label) => `<option value="${escape(value)}">${escape(label)}</option>`;
const field = (label, name, value = '', extra = '') => `<label>${label}<input name="${name}" value="${escape(value)}" ${extra}></label>`;
const select = (label, name, markup) => `<label>${label}<select name="${name}">${markup}</select></label>`;
const panel = (title, markup) => `<section class="panel"><h2>${title}</h2>${markup}</section>`;
const form = (kind, fields, label) => `<form data-action="${kind}">${fields}<button>${label}</button></form>`;
const hidden = (name, value) => `<input type="hidden" name="${name}" value="${escape(value)}">`;
const channelOptions = option('email', 'Email') + option('sms', 'SMS');
let data, active, fixtureState;

function contactFields(member = {}) {
  return hidden('id', member.id) + field('Display name', 'name', member.name, 'required maxlength="60"') +
    field('Fictional email', 'email', member.email, 'type="email" required') +
    field('Fictional SMS number', 'sms', member.sms, 'type="tel" required') +
    select('Plan', 'plan', data.plans.map(plan => `<option value="${escape(plan.id)}" ${member.plan === plan.id ? 'selected' : ''}>${escape(plan.label)}</option>`).join(''));
}
const contacts = () => data.members.map(m => option(m.id, m.name)).join('');
const consentStatus = (member, channel) => eligible(data, member, channel) ? 'Opted in' : 'Suppressed';
const membersById = id => data.members.find(member => member.id === id)?.name ?? id;

function directory() {
  const add = data.allowed.includes('contact') ? panel('Add a fictional member', '<p class="detail">Use @example.test and +1 202-555-0100 through 0199.</p>' + form('contact', contactFields(), 'Add member')) : '';
  const rows = data.members.map(member => `<li data-contact><details><summary>${escape(member.name)} · ${escape(member.plan)}</summary>
    <p>${escape(member.email)} · ${escape(member.sms)}</p><p>SMS: ${consentStatus(member, 'sms')} · Email: ${consentStatus(member, 'email')}</p>
    ${data.allowed.includes('contact') ? form('contact', contactFields(member), 'Save contact') : ''}
    ${data.allowed.includes('consent') ? form('consent', hidden('member', member.id) + select('Channel', 'channel', channelOptions) +
      select('Consent', 'allowed', option('false', 'Suppress') + option('true', 'Record fictional opt-in')), 'Record consent') : ''}
    <details><summary>Consent history</summary><ul class="rows">${data.consent.filter(row => row.member === member.id).slice().reverse().map(row => `<li>${escape(row.channel.toUpperCase())} · ${row.allowed ? 'Opted in' : 'Suppressed'} · ${escape(row.source)} · ${escape(row.at)}</li>`).join('') || '<li>No consent recorded.</li>'}</ul></details>
    </details></li>`).join('');
  return '<h1>Members</h1><div class="grid">' + panel('Member directory', '<label>Search members<input type="search" id="search"></label><ul class="rows" id="members">' + rows + '</ul><p id="empty" hidden>No members match.</p>') + add + '</div>';
}

function deliveryFields(recipients) {
  return select('Channel', 'channel', channelOptions) + recipients +
    select('Copy from template', 'template', option('', 'Write a message') + data.templates.map(t => option(t.id, t.name)).join('')) +
    field('Email subject', 'subject', '', 'maxlength="120"') +
    '<label>Message<textarea name="body" required maxlength="1200"></textarea></label>' +
    '<label>Schedule for (local time)<input name="due" type="datetime-local"></label>';
}

function messages() {
  const audience = option('', 'Choose recipients') + option('all', 'All members') + data.plans.map(plan => option('plan:' + plan.id, plan.label + ' plan')).join('') +
    data.groups.map(g => option('group:' + g.id, g.name)).join('') + contacts();
  const pending = [...new Map(data.messages.filter(m => m.status === 'scheduled').map(m => [m.campaign, m])).values()];
  const history = data.messages.slice().reverse().map(m => `<li><strong>${escape(membersById(m.member))} · ${escape(m.medium.toUpperCase())}</strong><p class="detail">${escape(m.status)} · ${escape(m.label)} · ${escape(m.due)}</p>${m.subject ? '<p>' + escape(m.subject) + '</p>' : ''}<p>${escape(m.body)}</p></li>`).join('');
  const smsRows = data.messages.filter(m => m.medium === 'sms').slice().reverse().map(m => `<li data-thread="${escape(m.member)}">${escape(membersById(m.member))} · ${escape(m.status)}<p>${escape(m.body)}</p></li>`).join('');
  return '<h1>Communications</h1><div class="grid">' +
    panel('Compose', '<p>Send to one member, a saved group, a plan segment, or everyone with consent.</p>' + form('send', deliveryFields(select('Recipients', 'audience', audience)), 'Queue simulated message')) +
    panel('Scheduled messages', '<p>Test scheduled delivery after it becomes due.</p>' + form('run', '', 'Process due messages') + pending.map(m => `<p>${escape(m.label)} · ${escape(m.due)}</p>` + form('cancel', hidden('campaign', m.campaign), 'Cancel scheduled delivery')).join('')) +
    panel('Event reminder', form('reminder', deliveryFields(select('Event', 'event', data.events.map(e => option(e.id, e.name)).join(''))), 'Queue simulated reminder')) +
    panel('SMS inbox', '<p>Log a fictional reply. Enter STOP to test opt-outs.</p>' +
      form('inbound', select('From member', 'member', contacts()) + field('Incoming SMS', 'body', '', 'required maxlength="500"'), 'Simulate inbound SMS') +
      `<label>Conversation<select id="thread-filter">${option('', 'All members')}${contacts()}</select></label>` +
      '<ul class="rows">' + (smsRows || '<li>No SMS activity yet.</li>') + '</ul>') +
    '</div>' + panel('Communication history', '<ul class="rows">' + (history || '<li>No messages yet.</li>') + '</ul>');
}

function settings() {
  return '<h1>Lists &amp; templates</h1><div class="grid">' +
    panel('Custom groups', '<ul class="rows">' + data.groups.map(g => `<li>${escape(g.name)} · ${g.members.length} members</li>`).join('') + '</ul>' +
      form('group', field('Group name', 'name', '', 'required maxlength="60"') + '<fieldset><legend>Members</legend>' +
      data.members.map(m => `<label><input type="checkbox" name="members" value="${escape(m.id)}">${escape(m.name)}</label>`).join('') + '</fieldset>', 'Create group')) +
    panel('Membership plans', form('plan', field('Plan ID', 'id', '', 'required maxlength="40"') + field('Plan name', 'label', '', 'required maxlength="60"'), 'Add plan')) +
    panel('Templates', '<ul class="rows">' + data.templates.map(t => `<li>${escape(t.name)} · ${escape(t.channel.toUpperCase())}</li>`).join('') + '</ul>' +
      form('template', field('Template name', 'name', '', 'required') + select('Channel', 'channel', channelOptions) + field('Email subject', 'subject') +
      '<label>Message<textarea name="body" required maxlength="1200"></textarea></label>', 'Save template')) +
    panel('Welcome automation', '<p>New fictional members receive a queued welcome once consent for that channel is recorded.</p>' +
      form('welcome', `<label>Welcome template<select name="template"><option value="">Off</option>${data.templates.map(t => `<option value="${escape(t.id)}" ${data.welcome === t.id ? 'selected' : ''}>${escape(t.name)}</option>`).join('')}</select></label>`, 'Save welcome setting')) + '</div>';
}

function audit() {
  return '<h1>Audit log</h1>' + panel('Administrative activity', '<ul class="rows">' +
    (data.audit.map(row => `<li><strong>${escape(row.kind)}</strong> · ${escape(row.actor)}<p class="detail">${escape(row.at)} · ${escape(row.target ?? '')}</p></li>`).join('') || '<li>No administrative activity yet.</li>') + '</ul>');
}

function render() {
  const entries = sections.filter(([id]) => data.allowed.includes(id));
  if (!entries.some(([id]) => id === active)) active = entries[0]?.[0];
  nav.innerHTML = entries.map(([id, label]) => `<button type="button" data-section="${id}" ${id === active ? 'aria-current="page"' : ''}>${label}</button>`).join('');
  content.innerHTML = ({ directory, messages, settings, audit }[active]?.() ?? '<h1>No assigned workspace</h1>');
  content.removeAttribute('aria-busy');
}

async function refresh() {
  if (liveWorker) {
    const response = await fetch('/api/state', { cache: 'no-store' });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    data = result;
  } else {
    fixtureState = JSON.parse(localStorage.getItem(storageKey) || 'null') ?? initialState();
    fixtureState.plans ??= initialState().plans;
    data = view(fixtureState, fixtureActor);
  }
}

nav.addEventListener('click', event => {
  const section = event.target.dataset.section;
  if (!section) return;
  active = section;
  status.textContent = '';
  render();
  document.querySelector('#workspace').focus();
});

content.addEventListener('input', event => {
  if (event.target.id !== 'search') return;
  const query = event.target.value.trim().toLowerCase();
  let matches = 0;
  document.querySelectorAll('[data-contact]').forEach(row => {
    row.hidden = !row.textContent.toLowerCase().includes(query);
    if (!row.hidden) matches++;
  });
  document.querySelector('#empty').hidden = matches > 0;
});

content.addEventListener('change', event => {
  if (event.target.id === 'thread-filter') {
    content.querySelectorAll('[data-thread]').forEach(row => {
      row.hidden = Boolean(event.target.value && row.dataset.thread !== event.target.value);
    });
    return;
  }
  if (event.target.name !== 'template') return;
  const currentForm = event.target.form;
  if (!currentForm.elements.body) return;
  const template = data.templates.find(row => row.id === event.target.value);
  if (!template) return;
  currentForm.elements.channel.value = template.channel;
  currentForm.elements.subject.value = template.subject;
  currentForm.elements.body.value = template.body;
});

content.addEventListener('submit', async event => {
  event.preventDefault();
  const currentForm = event.target;
  const kind = currentForm.dataset.action;
  const fields = new FormData(currentForm);
  const input = Object.fromEntries(fields);
  if (kind === 'group') input.members = fields.getAll('members');
  if (kind === 'consent') input.allowed = input.allowed === 'true';
  if (event.submitter) event.submitter.disabled = true;
  try {
    if (input.due) input.due = new Date(input.due).toISOString();
    if (liveWorker) {
      const response = await fetch('/api/state', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, input, revision: data.revision }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      data = result;
    } else {
      const next = structuredClone(fixtureState);
      apply(next, fixtureActor, kind, input);
      localStorage.setItem(storageKey, JSON.stringify(next));
      fixtureState = next;
      data = view(fixtureState, fixtureActor);
    }
    status.textContent = 'Simulated workflow updated.';
    render();
    status.tabIndex = -1;
    status.focus();
  } catch (error) {
    status.textContent = error.message;
    if (event.submitter) event.submitter.disabled = false;
  }
});

mode.textContent = liveWorker ? 'Fictional records · Simulated delivery' : 'Fictional records · Changes stay in this browser · Simulated delivery';
try {
  await refresh();
  render();
} catch (error) {
  content.removeAttribute('aria-busy');
  status.textContent = error.message;
}
