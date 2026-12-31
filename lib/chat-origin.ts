// ALPHA 12 can run on its own address (NEXT_PUBLIC_CHAT_ORIGIN, e.g. https://chat.bappi.online). The chat keys live in
// that address's browser storage, which no script on bappi.online itself (ads, the rest of the site) can reach. The
// site shows the chat in a frame from there. Without the setting, everything stays on bappi.online as before.
export const CHAT_ORIGIN = (process.env.NEXT_PUBLIC_CHAT_ORIGIN || '').replace(/\/+$/, '')
export const CHAT_HOST = CHAT_ORIGIN ? new URL(CHAT_ORIGIN).host : ''
export const MAIN_ORIGIN = 'https://bappi.online'
// Where the site frames the chat from, and which pages may frame it.
export const chatFrameUrl = (query = '') => `${CHAT_ORIGIN}/messages/embed${query}`
export const FRAMERS = ['https://bappi.online', 'https://www.bappi.online']
/** Who may talk to the chat frame / who the chat frame talks to. */
export const frameOrigin = () => CHAT_ORIGIN || (typeof window !== 'undefined' ? window.location.origin : MAIN_ORIGIN)
export const parentOrigin = () => {
  if (typeof window === 'undefined') return MAIN_ORIGIN
  if (CHAT_ORIGIN && window.location.origin === CHAT_ORIGIN) {
    try { const r = document.referrer && new URL(document.referrer).origin; if (r && FRAMERS.includes(r)) return r } catch { /* no referrer */ }
    return MAIN_ORIGIN
  }
  return window.location.origin
}
export const fromParent = (origin: string) => typeof window !== 'undefined' && (origin === window.location.origin || (!!CHAT_ORIGIN && FRAMERS.includes(origin)))
