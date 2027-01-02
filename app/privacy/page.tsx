import type { Metadata } from 'next'
import { pageMeta } from '@/lib/seo'
import Link from 'next/link'
import '../legal.css'

export const metadata: Metadata = pageMeta('/privacy', 'What BAPPI keeps when you sign in, use a tool or write to us, how Google ads use cookies here, and how to have your data removed.')

export default function Page() {
  return <main className="home">
    <article className="legal">
      <h1>Privacy policy</h1>
      <p className="legal-date">Last updated: 31 December 2026</p>
      <p>This page explains what BAPPI collects when you use the site, and why.</p>
      <h2>Your account</h2>
      <p>When you sign in with Google or with email, we keep your name, email address, profile picture and the dates you signed in. We use them only to run your account.</p>
      <h2>Files you use in the tools</h2>
      <ul>
        <li>The image, design and file tools work inside your browser. Your files are not uploaded to our server.</li>
        <li>The Adobe Stock Metadata Generator sends a small preview of each design, with its size, page count and the names of its folder and file, to an AI provider (for example Google Gemini) so it can write keywords. We do not store the preview. The title, keywords and category it returns are saved in your history, which you can delete at any time.</li>
        <li>File Review checks your files in your browser. It sends small copies of the preview and pages to the same AI provider to look for logos. The list of problems and a tiny picture of the thumbnail are saved in your account, so the next check can show what you fixed. You can delete each saved check on the File Review page. The template files are not uploaded.</li>
      </ul>
      <h2>Team hours</h2>
      <p>For team members, daily work reports from our Discord channel are read to count monthly hours.</p>
      <h2>Messages and calls</h2>
      <p>Signed-in members can write to each other in ALPHA 12. Messages and files are encrypted on your device before they are sent, so we can’t read them. We can see who is in a chat, when a message was sent and how large a file is. The sound of a call goes directly between the two devices, which means the other person’s device can see your network address. If you turn on notifications, we keep the address your browser gives us for sending them. No ads or ad scripts run on the chat page.</p>
      <h2>Contact form</h2>
      <p>When you write to us, we keep your message and email address so we can answer.</p>
      <h2>Analytics</h2>
      <p>We use Vercel Analytics to count page visits. It gives us totals such as page views and does not show us who you are.</p>
      <h2>Advertising and cookies</h2>
      <ul>
        <li>This site uses, or may use, Google AdSense to show ads. Third-party vendors, including Google, use cookies to serve ads based on your earlier visits to this website and other websites.</li>
        <li>Google’s advertising cookies let Google and its partners show ads to you based on your visits to this site and other sites on the internet.</li>
        <li>You can turn off personalised advertising in Google’s <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer">Ads Settings</a>. You can also opt out of some other vendors’ cookies for personalised advertising at <a href="https://www.aboutads.info/choices/" target="_blank" rel="noopener noreferrer">aboutads.info</a>.</li>
        <li>To learn how Google uses information from sites that use its services, see <a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener noreferrer">How Google uses information from sites or apps that use our services</a>.</li>
        <li>Visitors in the European Economic Area, the United Kingdom and Switzerland are asked for consent before personalised ads are shown.</li>
      </ul>
      <h2>Saved in your browser</h2>
      <p>Some settings (theme, language, tool options and recent results) are saved in your own browser so they are there next time. Clearing your browser data removes them.</p>
      <h2>Your choices</h2>
      <p>You can delete your metadata history at any time in the tool. To have your account and its data removed, send us a message through the <Link href="/contact">contact page</Link>.</p>
      <h2>Changes to this policy</h2>
      <p>We may update this policy when the site changes. The date at the top shows the latest version.</p>
      <h2>Contact</h2>
      <p>Questions about privacy? Write to us through the <Link href="/contact">contact page</Link>.</p>
    </article>
  </main>
}
