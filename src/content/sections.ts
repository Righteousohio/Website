export const sections = [
  { slug: 'about', title: 'About Us', description: 'Meet Righteous Society and learn why we’re building a place for fathers to find support, education, and community.' },
  { slug: 'the-guide', title: 'THE GUIDE', description: 'Find a starting point for the questions fatherhood brings.' },
  { slug: 'fatherhood-files', title: 'Fatherhood Files', description: 'Explore educational resources on parenting, co-parenting, and building stronger relationships with your children.' },
  { slug: 'empty-chair', title: 'Empty Chair', description: 'Make room for honest stories and difficult conversations about fatherhood.' },
  { slug: 'playbook', title: 'Playbook', description: 'Find practical tools and templates for the everyday work of showing up as a father.' },
  { slug: 'built-different', title: 'Built Different', description: 'Explore habits, personal growth, and ways to work through challenges on and off the parenting clock.' },
  { slug: 'roundtable', title: 'Roundtable', description: 'A home for community conversations, interviews, and a future podcast about fatherhood.' },
  { slug: 'way-forward', title: 'Way Forward', description: 'Find a next step through resources, referrals, and community support.' },
  { slug: 'get-involved', title: 'Get Involved', description: 'Learn how volunteers, mentors, community partners, and sponsors can support fathers and families.' },
  { slug: 'support', title: 'Support Us', description: 'This section will share future ways to support the work of Righteous Society through donations and merchandise.' },
  { slug: 'contact', title: 'Contact Us', description: 'This section will share contact details for fathers, volunteers, community partners, and sponsors.' },
] as const;

export const hrefFor = (slug: string) => `/${slug}/`;
export const featured = sections.filter(({ slug }) =>
  ['fatherhood-files', 'empty-chair', 'playbook'].includes(slug),
);
