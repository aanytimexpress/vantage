import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ImageResponse } from 'next/og'
import { cardText } from '@/lib/seo'

// The picture shown when a page is shared on Facebook, WhatsApp, LinkedIn or X. Only pages of this site have one.
export async function GET(_: Request, { params }: { params: Promise<{ card: string }> }) {
  const text = cardText((await params).card)
  if (!text) return new Response('Not found', { status: 404 })
  const logo = `data:image/png;base64,${(await readFile(join(process.cwd(), 'public/logo.png'))).toString('base64')}`
  return new ImageResponse(
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '72px 80px', background: 'linear-gradient(135deg, #0a0c1c 0%, #17123a 60%, #3b1450 100%)', color: '#fff', fontFamily: 'sans-serif' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 22 }}>
        <img src={logo} width={76} height={76} alt="" style={{ borderRadius: 20 }} />
        <div style={{ fontSize: 40, fontWeight: 800 }}>BAPPI</div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', fontSize: 30, color: '#c4b5fd', fontWeight: 700 }}>{text.kicker}</div>
        <div style={{ display: 'flex', marginTop: 16, fontSize: text.title.length > 44 ? 64 : 76, fontWeight: 800, lineHeight: 1.12, letterSpacing: -2 }}>{text.title}</div>
      </div>
      <div style={{ display: 'flex', fontSize: 28, color: '#b4b4c8' }}>bappi.online</div>
    </div>,
    { width: 1200, height: 630, headers: { 'Cache-Control': 'public, max-age=86400, s-maxage=604800' } },
  )
}
