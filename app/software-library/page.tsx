import { permanentRedirect } from 'next/navigation'

// Scripts and Extensions have addresses of their own now (/scripts and /extensions). Old links keep working.
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { cat, ...rest } = await searchParams
  const q = new URLSearchParams(Object.entries(rest).filter((e): e is [string, string] => typeof e[1] === 'string'))
  permanentRedirect(`${cat === 'extensions' ? '/extensions' : '/scripts'}${q.size ? `?${q}` : ''}`)
}
