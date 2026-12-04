export const categories = [
  'Parenting time', 'Pickup and drop-off', 'Transportation', 'Child expenses',
  'Child support', 'Medical', 'Education', 'Communication', 'Schedule change',
  'School and activities', 'Journal', 'Documents', 'Custom',
] as const;
type Entry = {
  id: string; date: string; category: typeof categories[number]; title: string; note: string;
  scheduled?: number; actual?: number; scheduledNight?: number; overnight?: number;
  cents?: number; miles?: number; reference?: string; modified?: string;
};

export const entries: Entry[] = [
  { id:'FL-001', date:'2026-10-17', category:'Parenting time', title:'Weekend parenting time', note:'Scheduled and actual time matched.', scheduled:24, actual:24, scheduledNight:1, overnight:1 },
  { id:'FL-002', date:'2026-11-06', category:'Child support', title:'Monthly support payment', note:'Payment recorded by the sample member.', cents:24000, reference:'DOC-001' },
  { id:'FL-003', date:'2026-11-13', category:'Medical', title:'Clinic copay', note:'Amount entered manually from the sample receipt.', cents:2500, reference:'REC-001' },
  { id:'FL-004', date:'2026-11-16', category:'Pickup and drop-off', title:'School pickup', note:'Pickup completed at 3:20 p.m. at the agreed location.' },
  { id:'FL-005', date:'2026-11-16', category:'Parenting time', title:'Monday after school', note:'Scheduled four hours. Picked up 30 minutes later than planned.', scheduled:4, actual:3.5, scheduledNight:0, overnight:0 },
  { id:'FL-006', date:'2026-11-17', category:'Transportation', title:'School and activity round trip', note:'Distance recorded from the sample odometer.', miles:18.4 },
  { id:'FL-007', date:'2026-11-17', category:'School and activities', title:'Attended school conference', note:'Discussed reading goals and the upcoming school calendar.' },
  { id:'FL-008', date:'2026-11-18', category:'Education', title:'School activity materials', note:'Manual receipt entry.', cents:1840, reference:'REC-002', modified:'2026-11-19' },
  { id:'FL-009', date:'2026-11-18', category:'Communication', title:'Confirmed the weekend handoff', note:'Message sent at 6:10 p.m. Confirmed the agreed pickup location and time.' },
  { id:'FL-010', date:'2026-11-19', category:'Schedule change', title:'Thursday visit missed', note:'The visit did not take place. A replacement time has not been recorded.', scheduled:3, actual:0, scheduledNight:0, overnight:0 },
  { id:'FL-011', date:'2026-11-20', category:'Parenting time', title:'Friday overnight', note:'Scheduled and actual time matched.', scheduled:18, actual:18, scheduledNight:1, overnight:1 },
  { id:'FL-012', date:'2026-11-21', category:'Parenting time', title:'Saturday visit moved', note:'Recorded six hours. No overnight took place.', scheduled:18, actual:6, scheduledNight:1, overnight:0 },
  { id:'FL-013', date:'2026-11-21', category:'Child expenses', title:'Activity supplies', note:'Supplies for a weekend activity.', cents:1260, reference:'REC-003' },
  { id:'FL-014', date:'2026-11-21', category:'Journal', title:'Saturday reflection', note:'We spent time outdoors together. I want to leave more time for the trip next weekend.' },
  { id:'FL-015', date:'2026-11-22', category:'Pickup and drop-off', title:'Sunday handoff', note:'Arrived at the agreed location at 5 p.m.' },
  { id:'FL-016', date:'2026-11-22', category:'Documents', title:'Calendar reference', note:'A fictional schedule reference. No file is attached.', reference:'DOC-002' },
  { id:'FL-017', date:'2026-11-22', category:'Custom', title:'Family routine', note:'Sample custom category: routines. Packed the school bag the evening before.' },
];
