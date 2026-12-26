import { optOut } from '@/lib/messages/announce'

// One-click opt-out from site news emails (the link in every announcement email). Open without signing in.
const page = (ok: boolean) => new Response(`<!doctype html><html lang="bn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>BAPPI</title></head><body style="font-family:system-ui,sans-serif;background:#eef0f7;display:grid;place-items:center;min-height:100vh;margin:0"><div style="background:#fff;padding:32px;border-radius:18px;max-width:420px;text-align:center"><h1 style="font-size:20px">${ok ? 'আর ইমেইল পাঠানো হবে না' : 'লিংকটা ঠিক নেই'}</h1><p style="color:#555">${ok ? 'সাইটের খবরের ইমেইল আপনাকে আর পাঠানো হবে না। অ্যাকাউন্টের জরুরি ইমেইল (যেমন পাসওয়ার্ড রিসেট) আগের মতোই আসবে।' : 'ইমেইলের লিংকটা আবার খুলে দেখুন।'}</p><a href="https://bappi.online" style="color:#5b4cf0">bappi.online</a></div></body></html>`, { status: ok ? 200 : 400, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } })

async function handle(request: Request) {
  const url = new URL(request.url)
  return page(await optOut(Number(url.searchParams.get('u')), url.searchParams.get('t') ?? '').catch(() => false))
}
export const GET = handle
export const POST = handle // mail apps' one-click unsubscribe
export const dynamic = 'force-dynamic'
