'use client'
// Before ALPHA 12 moved to its own address, its keys and its message copies were kept in this site's browser storage.
// Once the chat runs from chat.bappi.online, those old copies are removed from bappi.online (once per browser).
export function forgetOldChatKeys() {
  try {
    if (localStorage.getItem('alpha12-moved') === '1') return
    for (const name of ['bappi-messages', 'bappi-messages-cache']) indexedDB.deleteDatabase(name)
    localStorage.setItem('alpha12-moved', '1')
  } catch { /* private mode or no storage: nothing was kept either */ }
}
