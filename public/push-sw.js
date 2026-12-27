// Shows bappi.online notifications on the PC (Web Push), also when the site is closed. Clicking opens the page.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()))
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
