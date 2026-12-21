export const EMPLOYEES = ['Fahim Khan','Hasibur Rahman','Noman','Partho Sarkar','Rj Raju Ahmed','SHAHADAT HOSSAIN BAPPI','Shakibul Islam','Sufiyan Rakib','Sumon Rahman','Aynal Talukder','Emam Mehedi','Nahid Hossain','Sakil Hossan','Tuhin Talukder']

// Monthly requirement: at least this many office hours. At or above is the green zone, below is the red zone.
export const MIN_MONTH_HOURS = 46
export const meetsTarget = (minutes: number) => minutes >= MIN_MONTH_HOURS * 60
