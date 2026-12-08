export const channels = ['sms', 'email'];
const fail = message => { throw new Error(message); };
const text = (value, max) => typeof value === 'string' && value.trim().length > 0 && value.trim().length <= max
  ? value.trim() : fail('Enter a value between 1 and ' + max + ' characters.');
const channel = value => channels.includes(value) ? value : fail('Choose a channel.');
const key = () => crypto.randomUUID();
const find = (items, id) => items.find(item => item.id === id) ?? fail('Record unavailable.');
const time = value => Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : fail('Enter a valid date.');

export const grants = {
  Administrator: ['directory', 'messages', 'settings', 'audit', 'contact', 'consent', 'dispatch', 'configure'],
  'Membership Manager': ['directory', 'contact', 'consent'],
  'Communications Manager': ['directory', 'messages', 'settings', 'dispatch', 'configure'],
  Auditor: ['audit'],
};

const actions = {
  plan: 'configure', contact: 'contact', consent: 'consent', inbound: 'dispatch', send: 'dispatch', cancel: 'dispatch',
  run: 'dispatch', group: 'configure', template: 'configure', welcome: 'configure', reminder: 'dispatch',
};

export function initialState() {
  return {
    plans: [{ id: "Community", label: "Community" }, { id: "Premium", label: "Premium" }],
    members: [
      { id: 'rs-101', name: 'Jordan Reed', email: 'jordan@example.test', sms: '+12025550101', plan: 'Community' },
      { id: 'rs-102', name: 'Marcus Cole', email: 'marcus@example.test', sms: '+12025550102', plan: 'Premium' },
      { id: 'rs-103', name: 'Andre Hayes', email: 'andre@example.test', sms: '+12025550103', plan: 'Community' },
    ],
    consent: [
      { member: 'rs-101', channel: 'sms', allowed: true },
      { member: 'rs-101', channel: 'email', allowed: true },
      { member: 'rs-102', channel: 'sms', allowed: true },
      { member: 'rs-102', channel: 'email', allowed: true },
      { member: 'rs-103', channel: 'email', allowed: true },
    ].map(row => ({ ...row, at: '2026-11-01T12:00:00Z', source: 'Fictional enrollment', version: 'demo-v1' })),
    groups: [{ id: 'group-roundtable', name: 'Roundtable attendees', members: ['rs-101', 'rs-103'] }],
    templates: [{ id: 'template-welcome', name: 'Welcome', channel: 'email', subject: 'Welcome to Righteous Society', body: 'We’re glad you’re here. Start with the Playbook and find one practical step for this week.' }],
    events: [{ id: 'event-roundtable', name: 'Fatherhood Roundtable', group: 'group-roundtable' }],
    welcome: null, messages: [], audit: [],
  };
}

export function eligible(state, member, medium) {
  return Boolean(member[medium] && state.consent.findLast(row => row.member === member.id && row.channel === medium)?.allowed);
}

function enqueue(state, { medium, subject, body, ids, due, label }, actor) {
  if (!ids.length) fail('Choose at least one recipient.');
  const campaign = key();
  const recipientIds = [...new Set(ids)];
  for (const member of recipientIds) {
    find(state.members, member);
    state.messages.push({ id: key(), campaign, actor, member, medium, subject, body, due, label, status: 'scheduled' });
  }
  return campaign;
}

export function queueWelcome(state, member, medium, now, actor) {
  const welcome = state.templates.find(template => template.id === member.welcomePending && template.channel === medium);
  if (!welcome || state.welcome !== member.welcomePending || !eligible(state, member, medium)) return;
  enqueue(state, { medium, subject: welcome.subject, body: welcome.body, ids: [member.id], due: now, label: 'Welcome' }, actor);
  member.welcomePending = null;
}

export function processDue(state, now) {
  let count = 0;
  for (const job of state.messages) {
    if (job.status !== 'scheduled' || job.due > now) continue;
    const recipient = find(state.members, job.member);
    job.status = eligible(state, recipient, job.medium) ? 'simulated delivery' : 'suppressed';
    job.processedAt = now;
    count++;
  }
  return count;
}

export function canApply(actor, kind) {
  return Object.hasOwn(actions, kind) && Object.hasOwn(grants, actor.role) && grants[actor.role].includes(actions[kind]);
}

export function apply(state, actor, kind, input, now = new Date().toISOString()) {
  if (!canApply(actor, kind)) fail('Permission denied.');
  let target;
  switch (kind) {
    case 'plan': {
      const id = text(input.id, 40);
      if (!/^[a-zA-Z0-9-]+$/.test(id) || state.plans.some(plan => plan.id === id)) fail('Use a unique plan ID with letters, numbers, or hyphens.');
      state.plans.push({ id, label: text(input.label, 60) });
      target = id;
      break;
    }
    case 'contact': {
      const member = input.id ? find(state.members, input.id) : { id: key() };
      const email = text(input.email, 128).toLowerCase();
      const sms = text(input.sms, 16);
      if (!/^[a-z0-9._%+-]+@example\.test$/.test(email) || !/^\+120255501\d{2}$/.test(sms)) fail('Use only example.test email and +1 202-555-0100–0199 demo numbers.');
      if (state.members.some(other => other.id !== member.id && (other.email === email || other.sms === sms))) fail('That fictional contact is already assigned.');
      const name = text(input.name, 60);
      find(state.plans, input.plan);
      for (const c of channels) {
        if (member[c] && member[c] !== (c === 'sms' ? sms : email)) {
          state.consent.push({ member: member.id, channel: c, allowed: false, at: now, source: 'Contact changed', version: 'demo-v1' });
        }
      }
      Object.assign(member, { name, email, sms, plan: input.plan });
      if (!input.id) {
        state.members.push(member);
        member.welcomePending = state.welcome;
      }
      target = member.id;
      break;
    }
    case 'consent': {
      target = find(state.members, input.member).id;
      const medium = channel(input.channel);
      if (typeof input.allowed !== 'boolean') fail('Choose a consent state.');
      state.consent.push({ member: target, channel: medium, allowed: input.allowed, at: now, source: 'Staff demo update', version: 'demo-v1' });
      const member = find(state.members, target);
      if (input.allowed) queueWelcome(state, member, medium, now, actor.id);
      break;
    }
    case 'inbound': {
      target = find(state.members, input.member).id;
      const body = text(input.body, 500);
      const keyword = body.toUpperCase();
      if (['STOP', 'STOPALL', 'UNSUBSCRIBE', 'CANCEL', 'END', 'QUIT', 'REVOKE', 'OPTOUT'].includes(keyword)) {
        state.consent.push({ member: target, channel: 'sms', allowed: false, at: now, source: 'Simulated SMS opt-out', version: 'demo-v1' });
      }
      state.messages.push({ id: key(), member: target, medium: 'sms', body, due: now, status: 'simulated inbound', label: 'SMS reply' });
      break;
    }
    case 'group': {
      if (!Array.isArray(input.members) || input.members.length === 0) fail('Select group members.');
      const group = { id: key(), name: text(input.name, 60), members: [...new Set(input.members.map(id => find(state.members, id).id))] };
      state.groups.push(group);
      target = group.id;
      break;
    }
    case 'template': {
      const medium = channel(input.channel);
      const template = { id: key(), name: text(input.name, 60), channel: medium, subject: medium === 'email' ? text(input.subject, 120) : '', body: text(input.body, 1200) };
      state.templates.push(template);
      target = template.id;
      break;
    }
    case 'welcome':
      state.welcome = input.template ? find(state.templates, input.template).id : null;
      target = state.welcome;
      break;
    case 'send':
    case 'reminder': {
      const medium = channel(input.channel);
      const event = kind === 'reminder' ? find(state.events, input.event) : null;
      let ids;
      if (event) ids = find(state.groups, event.group).members;
      else if (input.audience === 'all') ids = state.members.map(m => m.id);
      else if (typeof input.audience === 'string' && input.audience.startsWith('plan:')) ids = state.members.filter(m => m.plan === input.audience.slice(5)).map(m => m.id);
      else if (typeof input.audience === 'string' && input.audience.startsWith('group:')) ids = find(state.groups, input.audience.slice(6)).members;
      else ids = [find(state.members, input.audience).id];
      target = enqueue(state, { medium, subject: medium === 'email' ? text(input.subject, 120) : '', body: text(input.body, 1200), ids, due: input.due ? time(input.due) : now, label: event ? event.name : 'Announcement' }, actor.id);
      processDue(state, now);
      break;
    }
    case 'cancel':
      target = input.campaign;
      if (!state.messages.some(m => m.campaign === target && m.status === 'scheduled')) fail('No scheduled deliveries remain.');
      for (const job of state.messages) if (job.campaign === target && job.status === 'scheduled') job.status = 'canceled';
      break;
    case 'run':
      target = processDue(state, now);
      break;
  }
  state.audit.push({ actor: actor.id, kind, target, at: now });
  return state;
}

export function view(state, actor) {
  const allowed = grants[actor.role] ?? [];
  return {
    actor, allowed,
    members: allowed.includes('directory') ? state.members : [],
    consent: allowed.includes('directory') ? state.consent : [],
    messages: allowed.includes('messages') ? state.messages : [],
    groups: allowed.includes('settings') || allowed.includes('messages') ? state.groups : [],
    templates: allowed.includes('settings') || allowed.includes('messages') ? state.templates : [],
    events: allowed.includes('messages') ? state.events : [],
    welcome: allowed.includes('settings') ? state.welcome : null,
    plans: allowed.includes('directory') || allowed.includes('settings') ? state.plans : [],
    audit: allowed.includes('audit') ? state.audit.slice().reverse() : [],
  };
}
