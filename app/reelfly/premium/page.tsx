'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import ReelFlyLogo from '../Logo'
import { pingExtension, rememberExtension } from '../ext'
import '../reelfly.css'

type Config = { price: number; currency: string; features: string[]; ready: boolean; mfs?: boolean; number?: string }
type Method = 'mfs' | 'qr'

export default function PremiumPage() {
  const [iid, setIid] = useState('')
  const [cfg, setCfg] = useState<Config | null>(null)
  const [email, setEmail] = useState('')
  const [agree, setAgree] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [restoreMode, setRestoreMode] = useState(false)
  const [codeSent, setCodeSent] = useState(false)
  const [code, setCode] = useState('')
  const [method, setMethod] = useState<Method>('qr')
  const [trx, setTrx] = useState('')
  const [payer, setPayer] = useState('')
  const [name, setName] = useState('')

  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    setIid(q.get('iid') || '')
    rememberExtension(q.get('ext'))
    if (q.get('failed')) setMsg('The payment was not completed. You can try again.')
    fetch('/api/reelfly/config').then((r) => r.json()).then(setCfg).catch(() => {})
  }, [])

  async function post(url: string, body: unknown) {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(d.error || 'Something went wrong. Please try again.')
    return d
  }

  async function payMfs() {
    setBusy(true); setMsg('')
    try {
      const d = await post('/api/reelfly/checkout', { iid, email, agree })
      if (!d.payment_url) throw new Error('Could not open the payment page.')
      window.location.href = d.payment_url
    } catch (e) { setMsg((e as Error).message); setBusy(false) }
  }

  async function submitQr() {
    setBusy(true); setMsg('')
    try {
      const d = await post('/api/reelfly/qr-order', { iid, email, agree, trx, payer, name })
      if (d.paid) pingExtension()
      window.location.href = `/reelfly/premium/done?order=${encodeURIComponent(d.order)}`
    } catch (e) { setMsg((e as Error).message); setBusy(false) }
  }

  async function restore() {
    setBusy(true); setMsg('')
    try {
      const d = await post('/api/reelfly/restore', codeSent ? { iid, email, code } : { iid, trx: email })
      if (d.codeSent) { setCodeSent(true); setMsg(`ok:${d.message}`); setBusy(false); return }
      const live = await pingExtension()
      setMsg(live ? 'ok:Premium restored! ReelFly is unlocked — you can close this tab.' : 'ok:Premium restored! Go back to ReelFly — it unlocks within a few seconds.')
    } catch (e) { setMsg((e as Error).message) }
    setBusy(false)
  }

  const price = cfg?.price
  const ok = msg.startsWith('ok:')
  const agreeBox = <label className="rf-agree"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} /><span>I agree that my {method === 'qr' ? 'name, phone, email, Transaction ID and ReelFly install ID' : `ReelFly install ID${email ? ' and email' : ''}`} are stored to activate Premium, as described in the <Link href="/reelfly/privacy" target="_blank">privacy policy</Link>. Digital product — no refunds after activation.</span></label>

  return <main className="home">
    <div className="rf">
      <h1>ReelFly Premium</h1>
      <p className="rf-sub">Your 15 free minutes are a taste — unlock ReelFly for life with one small payment by <b>Bangla QR</b>.</p>

      <div className="rf-hero">
        <div className="rf-hero-price"><span className="rf-ribbon">LIFETIME</span><b>৳{price ?? '…'}</b></div>
        <div className="rf-hero-text"><strong>One-time payment · yours forever</strong><span>No subscription, no renewals. Every future Premium feature included. Works on up to 3 computers.</span></div>
      </div>

      <div className="rf-card">
        <div className="rf-head">
          <ReelFlyLogo />
          <div><b style={{ color: 'var(--head)', fontSize: 18 }}>ReelFly</b><div className="rf-small">Floating Video Player</div></div>
          <div className="rf-price"><span className="rf-pill">⭐ PREMIUM</span></div>
        </div>
        <ul className="rf-list">{(cfg?.features ?? []).map((f) => <li key={f}>{f}</li>)}</ul>

        {!iid ? <p className="rf-msg">Open this page from the extension: click the ReelFly icon, then <b>⭐ Go Premium</b>. That is how we know which ReelFly to unlock.</p>
        : restoreMode ? <>
          <label htmlFor="rf-email">Transaction ID (or email)</label>
          <input id="rf-email" type="text" className="rf-text" placeholder="e.g. 9KJ3HF72LD" value={email} onChange={(e) => { setEmail(e.target.value); setCodeSent(false); setCode('') }} autoComplete="off" />
          <p className="rf-hint">The Transaction ID of your payment — or the email, if you gave one. Works on up to 3 computers.</p>
          {codeSent && <><label htmlFor="rf-code">6-digit code from the email</label>
          <input id="rf-code" type="text" inputMode="numeric" className="rf-text" placeholder="123456" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} autoComplete="one-time-code" /></>}
          <button className="rf-btn" disabled={busy || !email || (codeSent && code.length !== 6)} onClick={restore}>{busy ? 'Checking…' : 'Restore my Premium'}</button>
          <p className="rf-small rf-center" style={{ marginTop: 12 }}><a href="#" onClick={(e) => { e.preventDefault(); setRestoreMode(false); setMsg('') }}>← Back to buying</a></p>
        </> : <>
          {cfg?.mfs && <div className="rf-tabs" role="tablist">
            <button role="tab" aria-selected={method === 'mfs'} className={method === 'mfs' ? 'on' : ''} onClick={() => { setMethod('mfs'); setMsg('') }}>
              <b>bKash · Nagad · Rocket</b><span>Unlocks instantly</span>
            </button>
            <button role="tab" aria-selected={method === 'qr'} className={method === 'qr' ? 'on' : ''} onClick={() => { setMethod('qr'); setMsg('') }}>
              <b>Bangla QR</b><span>Any bank or MFS app</span>
            </button>
          </div>}

          {method === 'mfs' && cfg?.mfs ? <>
            <label htmlFor="rf-email">Email (optional)</label>
            <input id="rf-email" type="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            <p className="rf-hint">Add it so you can unlock Premium again on another computer or after reinstalling.</p>
            {agreeBox}
            <button className="rf-btn" disabled={busy || !agree || cfg?.ready === false} onClick={payMfs}>{busy ? 'Opening payment…' : `Pay ৳${price ?? ''} and unlock`}</button>
            <div className="rf-pay">Secure payment by BDGate <span>bKash</span><span>Nagad</span><span>Rocket</span></div>
            <p className="rf-small" style={{ marginTop: 10 }}>On the next page use <b>Send Money</b> (not Payment) and send the exact amount shown.</p>
          </> : <>
            <div className="rf-qr-banner">
              <span className="rf-qr-badge"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3" /></svg>Bangla QR</span>
              <span>Pay with <b>bKash</b> or <b>any bank / MFS app</b> — scan the QR and Send Money <b>৳{price ?? '…'}</b></span>
            </div>
            <div className="rf-qr">
              <div className="rf-qr-img"><img src="/reelfly/bkash-qr.png" alt="bKash Bangla QR — 01601688855" width={240} /><b>bKash {cfg?.number ?? '01601688855'}</b><span>MD SHAHADAT HOSSAIN</span></div>
              <ol>
                <li><b>bKash app:</b> Send Money to <b>{cfg?.number ?? '01601688855'}</b> (or scan this QR).<br /><span className="rf-small">বিকাশ অ্যাপ: সেন্ড মানি করুন</span></li>
                <li><b>Any bank or other MFS app:</b> Scan QR → choose <b>Send Money / Fund Transfer</b> (not Payment).</li>
                <li>Amount: <b>৳{price ?? '…'}</b></li>
                <li>Copy the <b>Transaction ID (TrxID)</b> from the message and paste it below.</li>
              </ol>
            </div>
            <div className="rf-grid">
              <div><label htmlFor="rf-name">Your name</label>
                <input id="rf-name" type="text" className="rf-text" placeholder="Full name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></div>
              <div><label htmlFor="rf-payer">Phone number</label>
                <input id="rf-payer" type="tel" className="rf-text" placeholder="017XXXXXXXX" value={payer} onChange={(e) => setPayer(e.target.value)} autoComplete="tel" /></div>
              <div><label htmlFor="rf-email">Email</label>
                <input id="rf-email" type="email" className="rf-text" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></div>
              <div><label htmlFor="rf-trx">Transaction ID (TrxID)</label>
                <input id="rf-trx" type="text" className="rf-text" placeholder="e.g. 9KJ3HF72LD" value={trx} onChange={(e) => setTrx(e.target.value)} autoComplete="off" /></div>
            </div>
            <p className="rf-hint">We check every payment and approve it, usually within a few hours. ReelFly unlocks by itself once approved — no key to type.</p>
            {agreeBox}
            <button className="rf-btn" disabled={busy || !agree || trx.trim().length < 6 || name.trim().length < 2 || payer.replace(/[^0-9]/g, '').length < 10 || !/^\S+@\S+\.\S+$/.test(email)} onClick={submitQr}>{busy ? 'Sending…' : 'I have paid — unlock ReelFly'}</button>
          </>}
          <p className="rf-small rf-center" style={{ marginTop: 14 }}>Already bought? <a href="#" onClick={(e) => { e.preventDefault(); setRestoreMode(true); setMsg('') }}>Restore Premium</a></p>

        </>}
        {msg && <p className={`rf-msg${ok ? ' ok' : ''}`}>{ok ? msg.slice(3) : msg}</p>}
      </div>

      <div className="rf-card rf-small">
        <b style={{ color: 'var(--head)' }}>How it works</b>
        <ol style={{ margin: '8px 0 0', paddingLeft: 18, lineHeight: 1.7 }}>
          <li>Send ৳{price ?? '…'} to bKash {cfg?.number ?? '01601688855'} (Send Money, or scan the QR from any bank / MFS app).</li>
          <li>Fill in your name, phone, email and the Transaction ID. We approve it, usually within a few hours, and ReelFly switches to Premium by itself — no key to type.</li>
          <li><b>Another computer?</b> Sign in to Chrome with the same Google account and Premium follows you. Or press “Restore Premium” there and enter the same Transaction ID (up to 3 computers).</li>
        </ol>
        <p style={{ margin: '10px 0 0' }}>Problems? Email <a href="mailto:aanytime.xpress@gmail.com">aanytime.xpress@gmail.com</a> with your Transaction ID.</p>
      </div>
    </div>
  </main>
}
