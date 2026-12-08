type PageGuide = {
  label: string;
  heading: string;
  notes: string[];
  next: string;
  status?: string;
};

export const pageGuides: Record<string, PageGuide> = {
  about: { label: 'Our purpose', heading: 'Stronger relationships. Stronger families.', notes: ['Righteous Society helps fathers navigate fatherhood, strengthen relationships with their children, and work through personal challenges.', 'Our work centers on education, mentorship, practical resources, and community support.'], next: 'get-involved', status: 'Leadership information will be added after approval.' },
  'fatherhood-files': { label: 'Education', heading: 'Start with one question.', notes: ['Look for a topic that matches what is happening at home right now.', 'For co-parenting, start with one routine you and your child can count on.'], next: 'the-guide' },
  'empty-chair': { label: 'Stories and reflection', heading: 'Make room for the hard conversations.', notes: ['Reflect on a moment when someone showed up for you.', 'Consider one small commitment you can make to be more present.'], next: 'roundtable' },
  playbook: { label: 'Practical tools', heading: 'Make a plan you can follow.', notes: ['Write down the time, location, and essentials for the next handoff.', 'Choose one follow-up and put it on your calendar.'], next: 'fatherhood-files' },
  'built-different': { label: 'Personal growth', heading: 'Build a habit worth keeping.', notes: ['Pick one action small enough to repeat on a difficult day.', 'Pair it with something you already do, then check in with yourself at the end of the week.'], next: 'playbook' },
  roundtable: { label: 'Community', heading: 'Pull up a chair.', notes: ['Start with a question you would ask another father.', 'When someone shares an experience, listen for what helped them move forward.'], next: 'empty-chair' },
  'way-forward': { label: 'Support and referrals', heading: 'Find a next step you can take.', notes: ['Write down the kind of help you need and one question you want to ask.', 'A local library, community center, or family resource organization can help you find programs in your area.'], next: 'the-guide' },
  'get-involved': { label: 'Volunteer and partner', heading: 'Make it easier for fathers to find support.', notes: ['Consider the time or experience you could bring to mentoring, events, or practical education.', 'Community organizations can help connect fathers with resources already available locally.'], next: 'contact' },
  support: { label: 'Support the mission', heading: 'Help build a place for fathers.', notes: ['Volunteer, mentor, or explore a community partnership while giving options are being prepared.'], next: 'get-involved', status: 'Online giving and merchandise are planned. Payments are currently closed.' },
  contact: { label: 'Get in touch', heading: 'Find the right place to start.', notes: ['Fathers looking for resources can start with Way Forward. Volunteers and partners can explore Get Involved.'], next: 'way-forward', status: 'Public contact email coming soon.' },
};
