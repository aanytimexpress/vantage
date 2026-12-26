import Link from 'next/link'
import { ArrowLeft } from '@/components/icons/ArrowLeft'
import { Clock3 } from '@/components/icons/Clock3'
import { ImageIcon } from '@/components/icons/ImageIcon'
import { Lock } from '@/components/icons/Lock'
import { MailCheck } from '@/components/icons/MailCheck'
import { ShieldCheck } from '@/components/icons/ShieldCheck'
import { Tags } from '@/components/icons/Tags'
import '@/app/login/auth.css'

// The frame around every account page (sign in, create account, email links): a brand panel that says what
// BAPPI is and why it is safe, next to the form. On phones the brand panel shrinks to a header.
export default function AuthShell({ children }: { children: React.ReactNode }) {
  return <main className="a2">
    <aside className="a2-brand">
      <div className="a2-brand-in">
        <Link href="/" className="a2-logo"><img src="/logo-112.webp" alt="" width={34} height={34} /><span>BAPPI</span></Link>
        <div className="a2-pitch">
          <h2>Design tools that just work, in one place.</h2>
          <p>Free tools for designers and stock contributors, plus a simple way for our team to track work.</p>
          <ul className="a2-feats">
            <li><span><Tags size={16} /></span><div><b>Adobe Stock metadata</b>Titles, keywords and Adobe checks, written into your files</div></li>
            <li><span><ImageIcon size={16} /></span><div><b>Image tools</b>Resize, convert and compress right in your browser</div></li>
            <li><span><Clock3 size={16} /></span><div><b>Your dashboard</b>Your tools, history and progress in one place</div></li>
          </ul>
        </div>
        <ul className="a2-trust">
          <li><Lock size={14} /> Encrypted (HTTPS)</li>
          <li><MailCheck size={14} /> Email-verified accounts</li>
          <li><ShieldCheck size={14} /> Passwords handled by Google Firebase</li>
        </ul>
      </div>
    </aside>
    <section className="a2-main">
      <Link href="/" className="a2-back"><ArrowLeft size={15} /> Back to home</Link>
      <div className="a2-card">{children}</div>
      <p className="a2-legal"><Link href="/privacy">Privacy</Link><span aria-hidden="true">·</span><Link href="/terms">Terms</Link><span aria-hidden="true">·</span><Link href="/about">About</Link><span aria-hidden="true">·</span>© {new Date().getFullYear()} BAPPI</p>
    </section>
  </main>
}
