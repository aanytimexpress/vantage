// Reads the ContestDesign portfolio page a person copied from stock.adobe.com (Ctrl+A, Ctrl+C) or its page source.
// Every template there is a link /templates/<title>/<id> around a picture whose address holds the same id.
export type Pasted = { id: string; title: string; slug: string; thumb: string }
export function readPortfolio(html: string): Pasted[] {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const out = new Map<string, Pasted>()
  for (const a of doc.querySelectorAll('a[href*="/templates/"]')) {
    const m = (a.getAttribute('href') ?? '').match(/\/templates\/([^/?#]+)\/(\d{8,11})(?:[?#]|$)/)
    if (!m || out.has(m[2])) continue
    const own = new RegExp(`https://[a-z0-9]+\\.ftcdn\\.net/[\\w/.-]*F_${m[2]}_[\\w.-]+`)
    const thumb = a.innerHTML.replace(/\.webp/g, '.jpg').match(own)?.[0]
    if (!thumb) continue
    const words = decodeURIComponent(m[1]).replace(/-/g, ' ')
    const title = (a.querySelector('img[alt]')?.getAttribute('alt') ?? '').trim() || words.replace(/\b[a-z]/g, c => c.toUpperCase())
    out.set(m[2], { id: m[2], title, slug: m[1], thumb })
  }
  return [...out.values()]
}
export const isContestDesign = (html: string) => /contestdesign/i.test(html)
export const assetLink = (a: { slug: string; id: string }) => `https://stock.adobe.com/uk/templates/${a.slug || 'template'}/${a.id}`
export const portfolioPage = (n: number) => `https://stock.adobe.com/uk/contributor/207540979/contestdesign?load_type=author&filters%5Bcontent_type%3Atemplate%5D=1&order=creation&limit=100&search_page=${n}`
