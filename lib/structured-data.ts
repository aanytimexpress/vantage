import { GUIDE_AUTHOR, type Guide } from './guides'
import { TOOLS } from './tools'

// Facts about the pages in the form search engines read (schema.org). Only what is really on the page.
const SITE = 'https://bappi.online'
const org = { '@type': 'Organization', '@id': `${SITE}/#org`, name: 'BAPPI', url: `${SITE}/`, logo: `${SITE}/icon-512.png` }
const author = { '@type': 'Person', '@id': `${SITE}/about#author`, name: GUIDE_AUTHOR, url: `${SITE}/about-me`, jobTitle: 'Senior Graphic Designer', image: `${SITE}/developer.jpg`, sameAs: ['https://www.facebook.com/contact.shahadat', 'https://www.youtube.com/@justbappi'] }
const crumbs = (...list: [string, string][]) => ({ '@type': 'BreadcrumbList', itemListElement: list.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${SITE}${path}` })) })
const graph = (...items: object[]) => ({ '@context': 'https://schema.org', '@graph': items })

export const homeData = () => graph({ ...org, founder: { '@id': author['@id'] } }, author, { '@type': 'WebSite', '@id': `${SITE}/#site`, url: `${SITE}/`, name: 'BAPPI', inLanguage: 'en', publisher: { '@id': org['@id'] } })
export const aboutData = () => graph({ '@type': 'AboutPage', url: `${SITE}/about`, about: { '@id': org['@id'] } }, org, author)
export const profileData = () => graph({ '@type': 'ProfilePage', url: `${SITE}/about-me`, mainEntity: { '@id': author['@id'] } }, author, org)
export const guideData = (g: Guide, images: string[]) => graph({
  '@type': 'Article', headline: g.title, description: g.description, datePublished: g.date, dateModified: g.updated ?? g.date, inLanguage: 'en',
  mainEntityOfPage: `${SITE}/guides/${g.slug}`, author, publisher: org, image: images.length ? images.map(i => `${SITE}${i}`) : [`${SITE}/opengraph-image`],
}, crumbs(['Guides', '/guides'], [g.title, `/guides/${g.slug}`]))
export function toolData(id: string) {
  const t = TOOLS.find(x => x.id === id)
  return t ? graph({ '@type': 'WebApplication', name: t.name, url: `${SITE}${t.route}`, description: t.description, applicationCategory: 'DesignApplication', operatingSystem: 'Any', browserRequirements: 'A current web browser', isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }, publisher: org }, crumbs(['All tools', '/tools'], [t.name, t.route])) : null
}
export const softwareData = (i: { slug: string; name: string; shortDesc?: string; version?: string }, cat?: string) => graph({
  '@type': 'SoftwareApplication', name: i.name, url: `${SITE}/software-library/${i.slug}`, description: i.shortDesc, ...(i.version ? { softwareVersion: i.version } : {}),
  applicationCategory: cat === 'extensions' ? 'BrowserApplication' : 'DesignApplication', operatingSystem: cat === 'extensions' ? 'Chrome' : 'Windows',
}, crumbs([cat === 'extensions' ? 'Extensions' : 'Scripts', cat === 'extensions' ? '/extensions' : '/scripts'], [i.name, `/software-library/${i.slug}`]))
