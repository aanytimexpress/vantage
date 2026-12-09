import type { Metadata } from 'next'
import '../../legal.css'

export const metadata: Metadata = { title: 'ReelFly – Privacy policy', description: 'What the ReelFly Chrome extension stores and why.' }

export default function Page() {
  return <main className="home">
    <article className="legal">
      <h1>ReelFly – Privacy policy</h1>
      <p className="legal-date">Last updated: 1 December 2026</p>
      <p>ReelFly (“the extension”) is a Chrome extension that shows the video you are watching on YouTube, Facebook or TikTok in a floating player. This policy explains what it handles.</p>
      <h2>What stays on your computer</h2>
      <p>Your settings (player size, speed, Auto Next and similar) are saved with Chrome’s own storage. If Chrome Sync is on, Chrome may sync them between your browsers. ReelFly does not read your messages, posts, account details or browsing history, and it does not download videos.</p>
      <h2>Install ID</h2>
      <p>When ReelFly is installed it creates a random install ID. It contains nothing about you. ReelFly sends this ID, its version number and the time its 15-minute free trial started to bappi.online, to run the free trial and to check whether this copy has Premium.</p>
      <h2>Premium purchases</h2>
      <ul>
        <li>When you buy Premium, we store your install ID, the order number, the amount, the time, and the name, phone number and email address you enter. We use them only to unlock Premium and to restore it on another computer.</li>
        <li>You pay by sending money to our bKash account (01601688855) from bKash or any bank / MFS app. We never see your PIN, card or account details.</li>
        <li>We store the Transaction ID you enter and check it by hand against our bKash statement before approving.</li>
        <li>We don’t sell or share this data, and don’t use it for advertising.</li>
      </ul>
      <h2>Permissions</h2>
      <ul>
        <li><b>storage</b> – save your settings and Premium status.</li>
        <li><b>scripting</b> – turn ReelFly on in already-open video tabs after installing or updating.</li>
        <li><b>activeTab</b> – let the popup see which site the current tab is on.</li>
        <li><b>youtube.com, facebook.com</b> and, only if you allow it, <b>tiktok.com</b> – find the video and show the floating player.</li>
      </ul>
      <h2>Deleting your data</h2>
      <p>Uninstalling ReelFly removes everything stored on your computer. To delete your Premium record, email us with your order number.</p>
      <h2>Contact</h2>
      <p>Questions? Email <a href="mailto:aanytime.xpress@gmail.com">aanytime.xpress@gmail.com</a>.</p>
    </article>
  </main>
}
