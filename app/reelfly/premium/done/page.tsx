'use client'
import { useEffect, useState } from 'react'
import ReelFlyLogo from '../../Logo'
import { pingExtension } from '../../ext'
import '../../reelfly.css'

export default function DonePage() {
  const [status, setStatus] = useState<'checking' | 'paid' | 'pending' | 'error'>('checking')
  const [order, setOrder] = useState('')
  const [live, setLive] = useState(false)
  const [qr, setQr] = useState(false)

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('order') || ''
    setOrder(id)
    if (!id) { setStatus('error'); return }
    let stop = false, tries = 0
    const tick = async () => {
      tries++
      try {
        const r = await fetch(`/api/reelfly/order?id=${encodeURIComponent(id)}`, { cache: 'no-store' })
        const d = await r.json()
        if (d.method === 'bangla_qr') setQr(true)
        if (d.status === 'paid') { setStatus('paid'); pingExtension().then(setLive); return }
        if (d.status === 'failed') { setStatus('error'); return }
        setStatus(tries > (d.method === 'bangla_qr' ? 12 : 24) ? 'pending' : 'checking')
      } catch { setStatus(tries > 24 ? 'pending' : 'checking') }
      if (!stop) setTimeout(tick, tries < 24 ? 5000 : 30000)
    }
    tick()
    return () => { stop = true }
  }, [])

  return <main className="home">
    <div className="rf rf-center">
      <div className="rf-card">
        <ReelFlyLogo className="rf-logo" />
        {status === 'paid' ? <>
          <div className="rf-big">🎉</div>
          <h1>Premium unlocked!</h1>
          <p className="rf-sub">{live ? 'Thank you! ReelFly is now Premium on this computer. You can close this tab.' : 'Thank you. Go back to ReelFly — it switches to Premium by itself within a few seconds. You can close this tab.'}</p>
        </> : status === 'error' ? <>
          <h1>We couldn&apos;t confirm this payment</h1>
          <p className="rf-sub">If you paid, email <a href="mailto:aanytime.xpress@gmail.com">aanytime.xpress@gmail.com</a> with your Transaction ID and we will sort it out.</p>
        </> : <>
          {qr ? <div className="rf-big">📨</div> : <div className="rf-spin" />}
          <h1>{qr ? 'Payment details received' : 'Confirming your payment…'}</h1>
          <p className="rf-sub">{qr
            ? 'Thank you! We have your details and will check the payment by hand, usually within a few hours. ReelFly unlocks by itself as soon as it is approved — you can close this tab.'
            : status === 'pending'
            ? 'This is taking longer than usual. Keep this page open, or come back later — Premium unlocks automatically once the payment is confirmed. If it doesn’t within an hour, email aanytime.xpress@gmail.com with your Transaction ID.'
            : 'Usually a few seconds. Please keep this page open.'}</p>
        </>}
        {order && <p className="rf-small">Order {order}</p>}
      </div>
    </div>
  </main>
}
