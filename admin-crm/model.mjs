import { defaultBudget, estimate, usage } from './usage.mjs';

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

function enqueue(state, { medium, subject, body, ids, due, label, simulateFailures = 0 }, actor) {
  if (!ids.length) fail('Choose at least one recipient.');
  const campaign = key();
  const recipientIds = [...new Set(ids)];
  for (const member of recipientIds) {
    find(state.members, member);
    state.messages.push({ id: key(), campaign, actor, member, medium, subject, body, due, label, status: 'scheduled', attempts: 0, simulateFailures });
  }
  return campaign;
}

export function queueWelcome(state, member, medium, now, actor) {
  const welcome = state.templates.find(template => template.id === member.welcomePending && template.channel === medium);
  if (!welcome || state.welcome !== member.welcomePending || !eligible(state, member, medium)) return;
  enqueue(state, { medium, subject: welcome.subject, body: welcome.body, ids: [member.id], due: now, label: 'Welcome' }, actor);
  member.welcomePending = null;
}

const pending = job => job.status === 'scheduled' || job.status === 'retry';
export const isDue = (job, now) => pending(job) && job.due <= now;

export function processDue(state, now, budget = defaultBudget) {
  const stats = usage(state, now, budget);
  const due = state.messages.filter(job => isDue(job, now))
    .sort((first, second) => first.due.localeCompare(second.due)).slice(0, 25);
  for (const job of due) {
    const recipient = find(state.members, job.member);
    const cost = estimate(job.medium, job.body, 1, budget).total;
    if (!eligible(state, recipient, job.medium)) job.status = 'suppressed';
    else if (stats.spent + cost > budget.limit && cost > 0) job.status = 'budget blocked';
    else {
      job.attempts = (job.attempts ?? 0) + 1;
      if (job.attempts <= (job.simulateFailures ?? 0)) {
        if (job.attempts < 3) {
          job.status = 'retry';
          job.due = new Date(Date.parse(now) + [60000, 300000][job.attempts - 1]).toISOString();
        } else job.status = 'failed';
      } else {
        job.status = 'simulated delivery';
        job.cost = cost;
        stats.spent += cost;
      }
    }
    job.processedAt = now;
    (job.attemptHistory ??= []).push({ at: now, status: job.status });
  }
  return due.length;
}

export function campaignAudience(state, input, kind) {
  if (kind === 'reminder') return find(state.groups, find(state.events, input.event).group).members;
  if (input.audience === 'all') return state.members.map(member => member.id);
  if (typeof input.audience === 'string' && input.audience.startsWith('plan:')) {
    return state.members.filter(member => member.plan === input.audience.slice(5)).map(member => member.id);
  }
  if (typeof input.audience === 'string' && input.audience.startsWith('group:')) return find(state.groups, input.audience.slice(6)).members;
  return [find(state.members, input.audience).id];
}

export function quote(state, input, kind, budget) {
  const medium = channel(input.channel);
  const body = text(input.body, 1200);
  // Quote all selected recipients so later opt-ins cannot exceed the quoted cost.
  const ids = [...new Set(campaignAudience(state, input, kind))];
  const optedIn = ids.filter(id => eligible(state, find(state.members, id), medium)).length;
  return { ...estimate(medium, body, ids.length, budget), optedIn };
}

export function canApply(actor, kind) {
  return Object.hasOwn(actions, kind) && Object.hasOwn(grants, actor.role) && grants[actor.role].includes(actions[kind]);
}

export function apply(state, actor, kind, input, now = new Date().toISOString(), budget = defaultBudget) {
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
      const ids = campaignAudience(state, input, kind);
      const simulateFailures = input.simulateFailures ?? 0;
      if (!Number.isInteger(simulateFailures) || simulateFailures < 0 || simulateFailures > 3) fail('Invalid simulated retry count.');
      target = enqueue(state, { medium, subject: medium === 'email' ? text(input.subject, 120) : '', body: text(input.body, 1200), ids,
        due: input.due ? time(input.due) : now, label: event ? event.name : 'Announcement', simulateFailures }, actor.id);
      processDue(state, now, budget);
      break;
    }
    case 'cancel':
      target = input.campaign;
      if (!state.messages.some(m => m.campaign === target && pending(m))) fail('No scheduled deliveries remain.');
      for (const job of state.messages) if (job.campaign === target && pending(job)) job.status = 'canceled';
      break;
    case 'run':
      target = processDue(state, now, budget);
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
