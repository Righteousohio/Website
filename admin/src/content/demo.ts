export const areas = [
  { slug: 'members', title: 'Members' },
  { slug: 'subscriptions', title: 'Subscriptions' },
  { slug: 'donors', title: 'Donations' },
  { slug: 'guide', title: 'THE GUIDE' },
  { slug: 'communications', title: 'Communications' },
  { slug: 'events', title: 'Events' },
  { slug: 'staff', title: 'Staff access' },
] as const;

export const members = [
  { id: 'RS-104', name: 'Jordan Reed', plan: 'Community', status: 'Active', joined: '2026-11-29', history: 'Joined with the free Community plan.' },
  { id: 'RS-103', name: 'Cameron Mills', plan: 'Premium', status: 'Active', joined: '2026-11-26', history: 'Premium at $7.75 per month. Next sample renewal is December 26.' },
  { id: 'RS-102', name: 'Casey Brooks', plan: 'Sponsored', status: 'Active', joined: '2026-11-21', history: 'Sponsored Guide access through December 31.' },
  { id: 'RS-101', name: 'Taylor Lane', plan: 'Premium', status: 'Canceled', joined: '2026-11-16', history: 'Sample cancellation at the end of the billing period.' },
  { id: 'RS-100', name: 'Riley Hayes', plan: 'Premium', status: 'Expired', joined: '2026-10-04', history: 'Sample subscription expired on November 4.' },
  { id: 'RS-099', name: 'Morgan Ellis', plan: 'Community', status: 'Suspended', joined: '2026-09-18', history: 'Sample suspension is awaiting staff review.' },
];

export const events = [
  { date: 'Dec 12', name: 'Fatherhood Roundtable', detail: 'Free · 18 registrations' },
  { date: 'Dec 19', name: 'Volunteer orientation', detail: 'Free · 6 volunteers' },
];

export const roles: Array<[string, string]> = [
  ['Super Administrator', 'Role assignment, security settings, audit review, and organization configuration.'],
  ['Administrator', 'Operational oversight and approved workflows without security policy or role assignment privileges.'],
  ['Membership Manager', 'Member profiles, membership status, sponsorship assignments, and privacy request intake.'],
  ['Financial Manager', 'Subscription, donation, receipt, and financial reporting workflows.'],
  ['Content Manager', 'Guide knowledge base, draft instructions, and educational resource content.'],
  ['Volunteer Coordinator', 'Event registration, attendance, and volunteer assignment details.'],
];
