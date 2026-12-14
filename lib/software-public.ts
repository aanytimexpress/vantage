import { GET as listSoftware } from '@/app/api/software/route'

// The Software Library's first page, read on the server the same way the browser reads /api/software.
export async function softwareFirstPage(query = 'sort=updated') {
  try {
    const res = await listSoftware(new Request(`https://bappi.online/api/software?${query}`))
    return res.ok ? await res.json() : null
  } catch { return null }
}
