export const EMPLOYEES = ['Fahim Khan','Hasibur Rahman','Noman','Partho Sarkar','Rj Raju Ahmed','SHAHADAT HOSSAIN BAPPI','Shakibul Islam','Sufiyan Rakib','Sumon Rahman','Aynal Talukder','Emam Mehedi','Nahid Hossain','Sakil Hossan','Tuhin Talukder']

// Monthly requirement: at least this many office hours. At or above is the green zone, below is the red zone.
export const MIN_MONTH_HOURS = 46
export const meetsTarget = (minutes: number) => minutes >= MIN_MONTH_HOURS * 60

// Job titles from designxpress.agency, shown under each name in Team hours. Leave a name out to show nothing.
export const TAGLINES: Record<string, string> = {
  'Fahim Khan': 'Senior Graphic Designer',
  'Hasibur Rahman': 'Coordinator & Senior Designer',
  'Nahid Hossain': 'Graphic Designer',
  'Noman': 'Graphic Designer',
  'Partho Sarkar': 'Senior Graphic Designer',
  'Rj Raju Ahmed': 'Graphic Designer',
  'SHAHADAT HOSSAIN BAPPI': 'Senior Graphic Designer',
  'Shakibul Islam': 'Graphic Designer',
  'Sufiyan Rakib': 'Senior Graphic Designer',
  'Sumon Rahman': 'Senior Graphic Designer',
  'Aynal Talukder': 'Accounts & Senior Graphic Designer',
  'Emam Mehedi': 'Senior Graphic Designer',
  'Sakil Hossan': 'Senior Graphic Designer',
  'Tuhin Talukder': 'Senior Graphic Designer',
}
export const taglineOf = (name: string) => TAGLINES[name] ?? TAGLINES[Object.keys(TAGLINES).find(k => k.toLowerCase() === name.toLowerCase()) ?? ''] ?? ''
