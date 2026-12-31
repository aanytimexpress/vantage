'use client'

import { useEffect, useState } from 'react'
import { Download } from '@/components/icons/Download'
import { Monitor } from '@/components/icons/Monitor'
import { Phone } from '@/components/icons/Phone'

// The two BAPPI apps, offered side by side (owner's ask, 28 Dec 2026): Desktop app (Windows installer) and
// Mobile app (Android APK, with a QR code a phone can scan to download it). Used in the header App menu and in
// the download section under the home page headline. The file names carry the version so no cache hands out an
// old one; the QR code points at /download/bappi.apk, which is always the newest APK (replace it with each release).
export const EXE = '/download/BAPPI-Setup-1.1.0.exe'
export const APK = '/download/bappi-v3.apk'
export const QR = '/download/android-qr.svg'

export function useDevice() {
  const [d, setD] = useState<'' | 'windows' | 'android' | 'ios' | 'other'>('')
  useEffect(() => {
    const ua = navigator.userAgent
    const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
    setD(ios ? 'ios' : /Android/i.test(ua) ? 'android' : /Windows/i.test(ua) ? 'windows' : 'other')
  }, [])
  return d
}

export default function AppDownloads({ compact = false, onPick }: { compact?: boolean; onPick?: () => void }) {
  const device = useDevice()
  const phone = device === 'android' || device === 'ios'
  const desktop = <div key="d" className={`appd-card${device === 'windows' ? ' on' : ''}`}>
    <span className="appd-ic" aria-hidden="true"><Monitor size={20} /></span>
    <div className="appd-txt"><b>Desktop app</b><span>Windows PC · nijer window, folder e Metadata save</span></div>
    <a className="appd-btn" href={EXE} download="BAPPI-Setup.exe" onClick={onPick}><Download size={15} aria-hidden="true" /> Download .exe</a>
  </div>
  const mobile = <div key="m" className={`appd-card${phone ? ' on' : ''}`}>
    <span className="appd-ic" aria-hidden="true"><Phone size={20} /></span>
    <div className="appd-txt"><b>Mobile app</b><span>Android · Chrome chara nijer app</span></div>
    <a className="appd-btn" href={APK} download="BAPPI.apk" onClick={onPick}><Download size={15} aria-hidden="true" /> Download APK</a>
    {!phone && <div className="appd-qr"><img src={QR} alt="QR code: phone diye scan korle Android app download hobe" width={compact ? 104 : 132} height={compact ? 104 : 132} /><span>Phone er camera diye scan korun, app download hobe</span></div>}
    {device === 'ios' && <ol className="appd-ios"><li>iPhone/iPad: Safari-তে <b>Share</b> বাটনে চাপুন</li><li><b>Add to Home Screen</b> বেছে নিন, তারপর <b>Add</b></li></ol>}
  </div>
  return <div className={`appd${compact ? ' compact' : ''}`}>{phone ? [mobile, desktop] : [desktop, mobile]}</div>
}
