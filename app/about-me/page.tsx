import type { Metadata } from 'next'
import { Noto_Sans_Bengali } from 'next/font/google'
import Link from 'next/link'
import { Briefcase } from '@/components/icons/Briefcase'
import { Contrast } from '@/components/icons/Contrast'
import { FileSearch } from '@/components/icons/FileSearch'
import { Flag } from '@/components/icons/Flag'
import { Image as Picture } from '@/components/icons/Image'
import { Layers } from '@/components/icons/Layers'
import { Mail } from '@/components/icons/Mail'
import { MessageCircle } from '@/components/icons/MessageCircle'
import { Monitor } from '@/components/icons/Monitor'
import { PenTool } from '@/components/icons/PenTool'
import { Printer } from '@/components/icons/Printer'
import { Tags } from '@/components/icons/Tags'
import { Wrench } from '@/components/icons/Wrench'
import StructuredData from '@/components/StructuredData'
import { getSite } from '@/lib/site'
import { profileData } from '@/lib/structured-data'
import './about-me.css'

// Shahadat Hossain Bappi's own page. The facts, photos and Bangla lines come from his Facebook profile and he
// checked them (28 Dec 2026). Always dark, in both themes (about-me.css sets the colours, the header's too).
const bangla = Noto_Sans_Bengali({ subsets: ['bengali'], weight: ['600'], display: 'swap', variable: '--font-bn' })

export const metadata: Metadata = {
  title: 'About me: Shahadat Hossain Bappi',
  description: 'Shahadat Hossain Bappi is a senior graphic designer at DesignXpress in Bogura, Bangladesh. His work since 2017, his education and the design tools he built on BAPPI.',
}

const JOBS = [
  { when: '2017', role: 'Started in graphic design', Icon: Flag, color: '#5b5ef0' },
  { when: 'Jan 2020 to now', role: 'Freelance designer', at: 'Fiverr', text: 'Design work for clients.', Icon: Briefcase, color: '#0f7a4a' },
  { when: 'Apr 2020 to now', role: 'Contributor', at: 'Freepik Company', text: 'Design resources for one of the large stock libraries.', Icon: Picture, color: '#2563a8' },
  { when: 'Jan 2022 to now', role: 'Senior Graphic Designer', at: 'DesignXpress', text: 'Joined on 22 January 2022 and was later promoted to senior designer. Works mainly on web-based templates.', Icon: PenTool, color: '#3f8a2b' },
]
const EDUCATION = [
  { what: 'University studies', where: 'Gabtali Govt. College, Bogura', when: 'Sep 2022' },
  { what: 'HSC', where: 'Gabtali Govt. College, Bogura', when: 'Class of 2019' },
  { what: 'High school', where: 'Nepaltali High School' },
]
const WORK = [
  { title: 'Web templates', text: 'Layouts for the screen. My first preference, and most of my work.', Icon: Monitor },
  { title: 'Print templates', text: 'Print-ready layouts with clean layers and swatches.', Icon: Printer },
  { title: 'Tools for designers', text: 'Web tools, scripts and extensions that remove repeated steps.', Icon: Wrench },
]
const BUILT = [
  { name: 'Metadata Generator', text: 'Titles and up to 40 keywords for Adobe Stock templates, written in batches.', href: '/metadata', Icon: Tags, color: '#6366f1' },
  { name: 'File Review', text: 'Checks a template ZIP before it goes to Adobe Stock.', href: '/file-review', Icon: FileSearch, color: '#0b84c4' },
  { name: 'Batch', text: 'Fills the Adobe Stock template form and gives back a CSV.', href: '/batch', Icon: Layers, color: '#c47a06' },
  { name: 'Black & White', text: 'Turns many images black and white in one go.', href: '/tools/black-and-white-converter', Icon: Contrast, color: '#64748b' },
  { name: 'ALPHA 12', text: 'An encrypted messenger for the team, with calls.', href: '/messages', Icon: MessageCircle, color: '#d93f8f' },
]
const ROAD = [
  { src: 'mountains', alt: 'Bappi in a green jacket on a field below cloudy mountains', text: 'শহর থেকে দূরে, মেঘের আরও কাছে।' },
  { src: 'waterfall', alt: 'Bappi from behind, looking at a waterfall', text: 'মাঝে মধ্যেই প্রকৃতির মায়ায় হারিয়ে যাওয়া প্রয়োজন।' },
  { src: 'darjeeling-house', alt: 'Bappi in front of a red and white house in Darjeeling', text: 'জীবনটা শুধু গন্তব্যের জন্য নয়, পথের গল্পগুলোর জন্যও।' },
]
const Facebook = () => <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11.5" fill="#fff" /><path fill="#1877f2" d="M24 12.07C24 5.4 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.79-4.69 4.53-4.69 1.31 0 2.69.24 2.69.24v2.97h-1.51c-1.49 0-1.96.93-1.96 1.89v2.26h3.33l-.53 3.49h-2.8V24C19.61 23.1 24 18.1 24 12.07z" /></svg>
const Youtube = () => <svg width="21" height="21" viewBox="0 0 24 24" aria-hidden="true"><path fill="#fff" d="M8 7h10v10H8z" /><path fill="#ff3131" d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31.3 31.3 0 0 0 0 12a31.3 31.3 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31.3 31.3 0 0 0 24 12a31.3 31.3 0 0 0-.5-5.8zM9.6 15.6V8.4l6.3 3.6-6.3 3.6z" /></svg>

export default async function Page() {
  const { developer } = await getSite()
  const facebook = developer.facebook || 'https://www.facebook.com/contact.shahadat'
  const youtube = developer.youtube || 'https://www.youtube.com/@justbappi'
  const fbLink = <a href={facebook} target="_blank" rel="noopener noreferrer"><Facebook /> Facebook</a>
  return <main className={`home me ${bangla.variable}`}>
    <section className="me-hero">
      <img src="/about-me/portrait.webp" alt="Portrait of Shahadat Hossain Bappi" width={1300} height={1004} fetchPriority="high" />
      <div className="me-in"><div>
        <h1>Shahadat Hossain <span>Bappi</span></h1>
        <p className="me-role">Senior Graphic Designer at DesignXpress</p>
        <p>I design web and print templates, and I build the tools that make the work faster.</p>
        <div className="me-links"><a href={youtube} target="_blank" rel="noopener noreferrer"><Youtube /> YouTube</a>{fbLink}</div>
      </div></div>
    </section>

    <dl className="me-in me-since">
      <div><dt>Designing since</dt><dd>2017</dd></div>
      <div><dt>With DesignXpress since</dt><dd>2022</dd></div>
    </dl>

    <section className="me-in me-story">
      <div>
        <h2>Designer first, tool maker second</h2>
        <p>I am Shahadat Hossain, a senior graphic designer from Bogura, Bangladesh. I have been working in this field since 2017. Web templates are what I love most, and I make print templates too.</p>
        <p>Preparing templates for stock sites means doing the same small jobs again and again: previews, keywords, file checks. BAPPI started as a set of helpers for that daily work. Now anyone can use them for free.</p>
        <dl className="me-facts">
          <div><dt>Lives in</dt><dd>Bogura, Bangladesh</dd></div>
          <div><dt>Languages</dt><dd>Bangla and English</dd></div>
          <div><dt>Loves</dt><dd>Travelling</dd></div>
        </dl>
      </div>
      <div className="me-pile">
        <img src="/about-me/darjeeling-sky.webp" alt="Bappi looking at the clouds in Darjeeling" width={760} height={1014} loading="lazy" />
        <img src="/about-me/boat.webp" alt="Bappi sitting in a colourful boat" width={760} height={1077} loading="lazy" />
        <img src="/about-me/darjeeling.webp" alt="Bappi reading his phone in Darjeeling" width={760} height={1014} loading="lazy" />
      </div>
    </section>

    <p className="me-quote" lang="bn">সময়ের চেয়ে জীবনের মূল্য বেশি।</p>

    <section className="me-in">
      <h2>Work experience</h2>
      <ol className="me-jobs">{JOBS.map(j => <li key={j.when}>
        <time>{j.when}</time><i style={{ background: j.color }} aria-hidden="true"><j.Icon size={24} /></i>
        <div><h3>{j.role}</h3>{j.at && <strong>{j.at}</strong>}{j.text && <p>{j.text}</p>}</div>
      </li>)}</ol>
    </section>

    <section className="me-in me-near">
      <h2>Education</h2>
      <div className="me-edu">{EDUCATION.map(e => <div key={e.what}><h3>{e.what}</h3><p>{e.where}</p>{e.when && <time>{e.when}</time>}</div>)}</div>
    </section>

    <section className="me-in">
      <h2>What I do</h2>
      <div className="me-do">{WORK.map(w => <div key={w.title}><w.Icon size={32} aria-hidden="true" /><h3>{w.title}</h3><p>{w.text}</p></div>)}</div>
    </section>

    <section className="me-in">
      <h2>Built by me on BAPPI</h2>
      {/* Plain links: ALPHA 12 needs a full page load (see components/AdSenseScript.tsx). */}
      <div className="me-built">{BUILT.map(b => <a key={b.name} href={b.href}><i style={{ background: b.color }} aria-hidden="true"><b.Icon size={28} /></i><h3>{b.name}</h3><p>{b.text}</p></a>)}</div>
    </section>

    <section className="me-in">
      <h2>On the road</h2>
      <div className="me-road">{ROAD.map(r => <figure key={r.src}><img src={`/about-me/${r.src}.webp`} alt={r.alt} width={800} height={1067} loading="lazy" /><figcaption lang="bn">{r.text}</figcaption></figure>)}</div>
    </section>

    <section className="me-in me-end">
      <h2>Need any help?</h2>
      <p>If you are stuck with a tool or a template, write to me from the contact page or send a message on Facebook.</p>
      <div className="me-links"><Link href="/contact"><Mail size={20} aria-hidden="true" /> Contact</Link>{fbLink}</div>
    </section>
    <StructuredData data={profileData()} />
  </main>
}
