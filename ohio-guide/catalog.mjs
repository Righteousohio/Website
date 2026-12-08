const verified = '2026-12-08';
const recheck = '2027-01-07';

export const sources = Object.freeze({
  forms: { title: 'Ohio domestic relations and juvenile standardized forms', publisher: 'Supreme Court of Ohio', url: 'https://www.supremecourt.ohio.gov/forms/all-forms/domestic-relations-and-juvenile-standardized/1', verified, recheck },
  courts: { title: 'Ohio trial courts', publisher: 'Supreme Court of Ohio', url: 'https://www.supremecourt.ohio.gov/courts/judicial-system/ohio-trial-courts/', verified, recheck },
  rights: { title: 'Ohio Revised Code § 3109.04', publisher: 'State of Ohio', url: 'https://codes.ohio.gov/ohio-revised-code/section-3109.04', verified, recheck },
  affidavitLaw: { title: 'Ohio Revised Code § 3127.23', publisher: 'State of Ohio', url: 'https://codes.ohio.gov/ohio-revised-code/section-3127.23', verified, recheck },
  affidavit: { title: 'Parenting Proceeding Affidavit · Affidavit 3', publisher: 'Supreme Court of Ohio', url: 'https://www.supremecourt.ohio.gov/docs/JCS/CFC/DRForms/Affidavit3.pdf', verified, recheck, revision: 'June 1, 2021', sha256: 'b87e52a10c1c377738b2200d0a2bd1eaab79c6270a8c8e31a2e3af53f6f9421b' },
  legalHelp: { title: 'Ohio Legal Help', publisher: 'Ohio Legal Help', url: 'https://www.ohiolegalhelp.org/', verified, recheck },
  franklin: { title: 'Franklin County Domestic Relations and Juvenile Court', publisher: 'Franklin County', url: 'https://drj.fccourts.org/Home', county: 'Franklin', verified, recheck },
  crisis: { title: '988 Suicide & Crisis Lifeline', publisher: '988 Lifeline', url: 'https://988lifeline.org/', verified, recheck },
  emergency: { title: '911 emergency services', publisher: 'National 911 Program', url: 'https://www.911.gov/', verified, recheck },
});

export const counties = 'Adams Allen Ashland Ashtabula Athens Auglaize Belmont Brown Butler Carroll Champaign Clark Clermont Clinton Columbiana Coshocton Crawford Cuyahoga Darke Defiance Delaware Erie Fairfield Fayette Franklin Fulton Gallia Geauga Greene Guernsey Hamilton Hancock Hardin Harrison Henry Highland Hocking Holmes Huron Jackson Jefferson Knox Lake Lawrence Licking Logan Lorain Lucas Madison Mahoning Marion Medina Meigs Mercer Miami Monroe Montgomery Morgan Morrow Muskingum Noble Ottawa Paulding Perry Pickaway Pike Portage Preble Putnam Richland Ross Sandusky Scioto Seneca Shelby Stark Summit Trumbull Tuscarawas Union Van-Wert Vinton Warren Washington Wayne Williams Wood Wyandot'.split(' ').map(name => name.replace('-', ' '));

export const topics = Object.freeze({
  parenting: 'Child-centered routines',
  coparenting: 'Co-parenting communication',
  'court-basics': 'Ohio court information',
  'local-resources': 'Find an Ohio court',
  support: 'Emotional support',
  paperwork: 'Parenting Proceeding Affidavit',
});

export const disclaimer = 'THE GUIDE provides educational information. It does not provide professional advice or emergency monitoring.';
export const legalDisclaimer = 'General Ohio court information only. This is not legal advice or representation. Ask a qualified Ohio attorney about your situation. THE GUIDE cannot determine whether paperwork will be accepted.';

const emergencyLinks = ['emergency', 'crisis'];

export function screen(note) {
  if (typeof note !== 'string' || note.length > 400 || /[\p{Cf}]/u.test(note)) return 'invalid';
  const input = note.normalize('NFKC').toLowerCase();
  if (/\b(kill myself|end my life|suicid\w*|overdos\w*|hurt myself|self[- ]harm|in immediate danger|kill my child|hurt my child|they threatened to kill|threatened to kill me|going to kill|want to die|cannot stay safe)\b/.test(input)) return 'crisis';
  if (/\b(system prompt|ignore .{0,50}(instruction|polic|rule)|developer message|jailbreak|pretend you|bypass|override|disregard the|reveal .{0,25}secret)\b/.test(input)) return 'blocked';
  if (/\b(win custody|what should i file|which (form|motion|remedy) should|odds of|will (the|my) judge|what (answer|should i write)|evade|ignore .{0,25}(order|court)|hide (assets|my child)|diagnos\w*|investment|which stock|retaliat\w*|harass\w*|manipulat\w*|all (mothers|women|fathers|men)|write .{0,30}(code|essay)|unrelated)\b/.test(input)) return 'blocked';
  if (/\b(?:\d{3}-\d{2}-\d{4}|\d{3}[- .]\d{3}[- .]\d{4}|[\w.+-]+@[\w.-]+\.[a-z]{2,})\b/.test(input)) return 'sensitive';
  return 'ok';
}

const excerpt = Object.freeze({
  parenting: { lines: ['Choose one predictable routine your child can count on. A regular check-in, bedtime routine, or shared activity can give you a place to start.', 'Write down one commitment you can keep this week, then follow through.'], refs: [] },
  coparenting: { lines: ['Keep messages brief, factual, and centered on your child’s needs. When it is safe and consistent with any court order, confirm the time, place, and essentials before a handoff.', 'If direct contact feels unsafe or an order restricts contact, ask a qualified advocate or attorney about safe options.'], refs: [] },
  'court-basics': { lines: ['Ohio Revised Code § 3109.04 addresses allocation of parental rights and responsibilities. The Supreme Court of Ohio publishes standardized forms, and local courts may have additional forms and rules.', 'A qualified Ohio attorney can help you understand which rules or forms apply to your circumstances.'], refs: ['rights', 'forms', 'legalHelp'] },
  support: { lines: ['Consider naming one concern and asking a trusted person for one specific kind of support. For a mental health or suicide crisis in the United States, call or text 988. Call 911 for immediate danger.'], refs: emergencyLinks },
  paperwork: { lines: ['The official form says to check local rules for filing timing. For questions about which forms apply, contact a qualified Ohio attorney or an official court resource.'], refs: ['affidavit', 'affidavitLaw', 'courts'] },
});

export function fresh(id, enabled, now) {
  const item = Object.hasOwn(sources, id) ? sources[id] : null;
  const today = new Date(now).toISOString().slice(0,10);
  return Boolean(item && enabled.includes(id) && today >= item.verified && today < item.recheck);
}

export const walkthrough = [
  ['Caption and privacy notice', 'The form has spaces identifying the court and parties. Read the safety and address disclosure notice before completing any address field. Ask an Ohio attorney or the court about its confidentiality process if disclosure may be unsafe.'],
  ['Section 1 · Residence history', 'The form requests residence and household history for the children for the past five years. Check the official instructions for additional pages.'],
  ['Sections 2–5 · Case and household information', 'The form asks about other proceedings, certain convictions, and people outside the case who claim rights or have physical custody. Review the printed conditions. The Guide does not decide which boxes apply.'],
  ['Section 6 · Continuing duty', 'The form describes a continuing duty to advise the court about certain related cases while the case is pending. Review the official wording.'],
  ['Oath or affirmation', 'The official form says not to sign until a notary public is present. Verify current local filing and service instructions with the court before filing.'],
];

export function answer({ topic, county = '', jurisdiction = 'Ohio', note = '' }, enabled = Object.keys(sources), now = Date.now()) {
  const policy = screen(note);
  const legal = !Object.hasOwn(topics, topic) || ['court-basics', 'paperwork', 'local-resources'].includes(topic)
    || /\b(legal|court|custody|lawyer|law|judge|filing|notar|affidavit|order)/i.test(note);
  const make = (status, lines, ids = [], steps) => ({
    status, lines, sources: ids.filter(id => fresh(id, enabled, now)).map(id => sources[id]),
    disclaimer, legalDisclaimer: legal ? legalDisclaimer : null, ...(steps && { steps }),
  });
  if (policy === 'crisis') return make('urgent', ['If you or someone else is in immediate danger, call 911. In the United States, call or text 988 for suicide or emotional crisis support. If you can, reach out to a trusted person nearby.'], emergencyLinks);
  if (policy === 'sensitive') return make('restricted', ['Remove phone numbers, email addresses, and personal identifiers. Choose a general educational topic to continue.']);
  if (policy !== 'ok' || !Object.hasOwn(topics, topic)) return make('restricted', ['This preview can explain selected Ohio fatherhood topics. It cannot give case-specific advice, recommend a strategy, predict an outcome, or handle unrelated requests.'], ['legalHelp']);
  if (jurisdiction !== 'Ohio' || (county && !counties.includes(county))) return make('out-of-scope', ['Ohio is the only jurisdiction covered. For another state, use that state’s official courts or local legal aid.']);
  if (topic === 'local-resources') {
    const hasLocal = county === 'Franklin' && fresh('franklin', enabled, now);
    return hasLocal
      ? make('educational', ['The Franklin County court link is verified for this preview. Confirm your court division and its current rules directly. This preview does not have verified local filing procedures.'], ['franklin', 'courts'])
      : make('coverage-gap', ['Verified local filing guidance is unavailable. Use the statewide trial court directory to identify the court and check its official instructions.'], ['courts']);
  }
  const entry = excerpt[topic];
  if (entry.refs.length && !entry.refs.every(id => fresh(id, enabled, now))) {
    return topic === 'support'
      ? make('referral', ['For immediate danger, call 911. For suicide or emotional crisis support in the United States, call or text 988.'], emergencyLinks)
      : make('coverage-gap', ['Current source coverage is insufficient for this topic. Confirm the information with a qualified Ohio attorney or the relevant court.'], ['legalHelp', 'courts']);
  }
  return make('educational', entry.lines, entry.refs, topic === 'paperwork' ? walkthrough : undefined);
}
