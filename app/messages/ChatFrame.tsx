'use client'

import { useEffect, useRef } from 'react'
import { turnOnPush } from '@/components/PushPrompt'
import { CHAT_ORIGIN, chatFrameUrl } from '@/lib/chat-origin'
import { forgetOldChatKeys } from '@/lib/chat-cleanup'

// /messages on bappi.online when ALPHA 12 runs on its own address: the chat fills the page in a frame from there, so
// the installed apps and every link keep working, while the chat keys stay where no script of this site can reach.
export default function ChatFrame({ conv }: { conv: string }) {
  const frame = useRef<HTMLIFrameElement>(null)
  useEffect(() => {
    forgetOldChatKeys()
    const on = (e: MessageEvent) => { if (e.origin === CHAT_ORIGIN && e.source === frame.current?.contentWindow && (e.data as { type?: string })?.type === 'alpha12:push') void turnOnPush() }
    window.addEventListener('message', on)
    return () => window.removeEventListener('message', on)
  }, [])
  const query = conv ? `?full=1&c=${encodeURIComponent(conv)}` : '?full=1'
  return <main className="mx-chatframe">
    <iframe ref={frame} src={chatFrameUrl(query)} title="ALPHA 12" allow="microphone; autoplay; display-capture; fullscreen; publickey-credentials-get; publickey-credentials-create; clipboard-write"
      className="mx-chatframe-in" />
  </main>
}
