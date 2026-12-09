import type { Metadata } from 'next'
import Link from 'next/link'
import '../legal.css'

export const metadata: Metadata = { title: 'Privacy policy', description: 'What BAPPI collects and how it is used.' }

export default function Page() {
  return <main className="home">
    <article className="legal">
      <h1>Privacy policy</h1>
      <p className="legal-date">Last updated: 15 November 2026</p>
      <p>This page explains what BAPPI collects when you use the site, and why.</p>
      <h2>Your account</h2>
      <p>When you sign in with Google or with email, we keep your name, email address, profile picture and the dates you signed in. We use them only to run your account.</p>
      <h2>Files you use in the tools</h2>
      <ul>
        <li>The image, design and file tools work inside your browser. Your files are not uploaded to our server.</li>
        <li>The Adobe Stock Metadata Generator sends a small preview of each design to an AI provider (for example Google Gemini) so it can write keywords. We do not store the preview. The title, keywords and category it returns are saved in your history, which you can delete at any time.</li>
      </ul>
      <h2>Team hours</h2>
      <p>For team members, daily work reports from our Discord channel are read to count monthly hours.</p>
      <h2>Analytics, ads and cookies</h2>
      <p>We use Vercel Analytics to count page visits. The site shows Google AdSense ads, and Google may use cookies to show and measure them. You can manage Google ad settings at <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer">adssettings.google.com</a>.</p>
      <h2>Saved in your browser</h2>
      <p>Some settings (theme, language, tool options and recent results) are saved in your own browser so they are there next time. Clearing your browser data removes them.</p>
      <h2>Questions</h2>
      <p>See the <Link href="/about">About</Link> page for how to reach us.</p>
    </article>
  </main>
}
