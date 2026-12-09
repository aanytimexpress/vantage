import { ImageResponse } from 'next/og'

export const alt = 'BAPPI: free design tools and team hours'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

// The picture shown when a bappi.online link is shared on Facebook, WhatsApp, X and so on.
export default function OpenGraphImage() {
  return new ImageResponse(
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '80px', background: '#0b0b10', color: '#fff', fontFamily: 'sans-serif' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
        <div style={{ width: 96, height: 96, borderRadius: 24, background: '#6d78ff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 64, fontWeight: 800 }}>B</div>
        <div style={{ fontSize: 56, fontWeight: 800, letterSpacing: -1 }}>BAPPI</div>
      </div>
      <div style={{ marginTop: 48, fontSize: 64, fontWeight: 800, lineHeight: 1.1, letterSpacing: -2 }}>Free design tools and team hours</div>
      <div style={{ marginTop: 24, fontSize: 30, color: '#a1a1aa' }}>Image tools · Adobe Stock metadata · Color and type · In your browser</div>
    </div>,
    size,
  )
}
