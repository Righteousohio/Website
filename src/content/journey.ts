export const programs = {
  'fatherhood-files': { label: 'Read and learn', heading: 'Make room for better questions.', tone: 'editorial' },
  'empty-chair': { label: 'Listen and reflect', heading: 'Make space for the stories we carry.', tone: 'documentary' },
  'playbook': { label: 'Put it into practice', heading: 'Tools for showing up.', tone: 'practice' },
  'built-different': { label: 'Build a new habit', heading: 'Make the next choice count.', tone: 'momentum' },
  'roundtable': { label: 'Find community', heading: 'There’s room at the table.', tone: 'community' },
  'way-forward': { label: 'Find a next step', heading: 'Start where you are.', tone: 'horizon' },
} as const;

export function journeyProgram(slug: string) {
  return Object.hasOwn(programs, slug) ? programs[slug as keyof typeof programs] : undefined;
}
