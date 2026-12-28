// Shows bappi.online notifications on the PC (Web Push), also when the site is closed. Clicking opens the page.
// Also the installed app's worker (components/InstallApp.tsx registers it for everyone): when there is no internet,
// a page you open shows a small "offline" screen instead of the browser's error page. Nothing else is cached or
// changed: every request still goes to the network as before; only page loads that fail get the offline screen.
const OFFLINE = 'bappi-offline-v1'
self.addEventListener('install', e => {
  self.skipWaiting()
  e.waitUntil(caches.open(OFFLINE).then(c => c.add('/offline.html')).catch(() => {}))
})
self.addEventListener('activate', e => e.waitUntil((async () => {
  await self.clients.claim()
  // page loads start at once, in parallel with the worker waking up (no extra wait)
  if (self.registration.navigationPreload) await self.registration.navigationPreload.enable().catch(() => {})
  for (const k of await caches.keys()) if (k.startsWith('bappi-offline-') && k !== OFFLINE) await caches.delete(k)
})()))
self.addEventListener('fetch', e => {
  const req = e.request
  if (req.mode !== 'navigate' || req.method !== 'GET') return
  e.respondWith((async () => {
    try {
      const pre = await e.preloadResponse
      if (pre) return pre
      return await fetch(req)
    } catch {
      return (await caches.match('/offline.html', { cacheName: OFFLINE })) || Response.error()
    }
  })())
})
const pages = async () => (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter(w => new URL(w.url).origin === self.location.origin)
self.addEventListener('push', e => {
  let d = {}
  try { d = e.data ? e.data.json() : {} } catch { d = { title: 'BAPPI', body: e.data ? e.data.text() : '' } }
  const url = typeof d.url === 'string' && d.url.startsWith('/') ? d.url : '/'
  const show = () => self.registration.showNotification(d.title || 'BAPPI', { body: d.body || '', icon: '/icon-192.png', badge: '/favicon-48.png', tag: d.tag || undefined, renotify: !!d.tag, requireInteraction: d.call === 'ringing', data: { url, call: d.call } })
  e.waitUntil((async () => {
    if (!d.call) return show()
    // a call: open pages ring by themselves, right away; the notification is for when none of them is in view
    const open = await pages()
    for (const w of open) w.postMessage({ type: 'alpha12:call' })
    if (d.call === 'ringing' && open.some(w => w.focused)) return
    return show()
  })())
})
self.addEventListener('notificationclick', e => {
  e.notification.close()
  const data = e.notification.data || {}
  const url = new URL(data.url || '/', self.location.origin).href
  e.waitUntil((async () => {
    // the page itself, not the chat's frame inside it
    const wins = (await pages()).filter(w => w.frameType !== 'nested')
    // a ringing call: go to a page that can already show it, without loading it again
    const ready = data.call === 'ringing' && wins.find(w => !/^\/(admin|login|register)(\/|$)/.test(new URL(w.url).pathname))
    if (ready) { await ready.focus(); return ready.postMessage({ type: 'alpha12:call', open: true }) }
    for (const w of wins) { await w.focus(); return w.navigate(url) }
    return self.clients.openWindow(url)
  })())
})
