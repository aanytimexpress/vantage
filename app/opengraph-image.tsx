import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ImageResponse } from 'next/og'

export const alt = 'BAPPI: free Adobe Stock and design tools'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

// The picture shown when a bappi.online link is shared on Facebook, WhatsApp, X and so on.
export default async function OpenGraphImage() {
  const logo = `data:image/png;base64,${(await readFile(join(process.cwd(), 'public/logo.png'))).toString('base64')}`
  return new ImageResponse(
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '80px', background: '#0b0b10', color: '#fff', fontFamily: 'sans-serif' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
        <img src={logo} width={96} height={96} alt="" style={{ borderRadius: 24 }} />
        <div style={{ fontSize: 56, fontWeight: 800, letterSpacing: -1 }}>BAPPI</div>
      </div>
      <div style={{ marginTop: 48, fontSize: 64, fontWeight: 800, lineHeight: 1.1, letterSpacing: -2 }}>Free Adobe Stock and design tools</div>
      <div style={{ marginTop: 24, fontSize: 30, color: '#a1a1aa' }}>Image tools · Adobe Stock metadata · Illustrator scripts · In your browser</div>
    </div>,
    size,
  )
}
