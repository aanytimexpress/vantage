// Tell the installed ReelFly extension to check its Premium status now (Chrome only; needs externally_connectable).
const STORE_ID = 'gnhkfpcohmpjbldhkopnnmlnnjcafknj'
type ChromeLike = { runtime?: { sendMessage?: (id: string, msg: unknown, cb: (r: { premium?: boolean } | undefined) => void) => void; lastError?: unknown } }

export function rememberExtension(id: string | null) {
  if (id && /^[a-p]{32}$/.test(id)) try { localStorage.setItem('reelfly-ext', id) } catch {}
}

export function pingExtension(): Promise<boolean> {
  let id = STORE_ID
  try { id = localStorage.getItem('reelfly-ext') || STORE_ID } catch {}
  return new Promise((resolve) => {
    try {
      const c = (window as unknown as { chrome?: ChromeLike }).chrome
      if (!c?.runtime?.sendMessage) return resolve(false)
      const t = setTimeout(() => resolve(false), 4000)
      c.runtime.sendMessage(id, { type: 'reelfly-premium-refresh' }, (r) => { void c.runtime?.lastError; clearTimeout(t); resolve(!!r?.premium) })
    } catch { resolve(false) }
  })
}
