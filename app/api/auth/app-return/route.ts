// The last page of a Google sign-in started from the BAPPI Android or Windows app, shown in the browser.
// It opens the app with the one-time code (only the BAPPI app can take it), and has a button in case the
// browser waits for a tap first.
export async function GET(request: Request) {
  const code = new URL(request.url).searchParams.get('code') ?? ''
  if (!/^[A-Za-z0-9_-]{43}$/.test(code)) return new Response('Bad link', { status: 400 })
  // Android: an intent link pinned to the BAPPI app. Windows (the BAPPI desktop app): the bappi:// link it registered.
  const android = /Android/i.test(request.headers.get('user-agent') ?? '')
  const intent = android ? `intent://auth?code=${code}#Intent;scheme=bappi;package=online.bappi.app;end` : `bappi://auth?code=${code}`
  const html = `<!doctype html><html lang="bn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>BAPPI</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#020330;color:#fff;font:16px system-ui,sans-serif;text-align:center}a{display:inline-block;margin-top:18px;padding:14px 26px;border-radius:14px;background:#6d5dfc;color:#fff;text-decoration:none;font-weight:600}p{opacity:.8}</style></head>
<body><main><h1>Sign-in hoyeche</h1><p>BAPPI app e fire jacche…</p><a id="go" href="${intent}">BAPPI app khulun</a></main>
<script>location.replace(document.getElementById('go').href)</script></body></html>`
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } })
}
export const dynamic = 'force-dynamic'
