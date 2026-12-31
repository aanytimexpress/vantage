'use client'

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Archive } from '@/components/icons/Archive'
import { Bell } from '@/components/icons/Bell'
import { BellOff } from '@/components/icons/BellOff'
import { Ban } from '@/components/icons/Ban'
import { ChevronDown } from '@/components/icons/ChevronDown'
import { Palette } from '@/components/icons/Palette'
import { Phone } from '@/components/icons/Phone'
import { Pin } from '@/components/icons/Pin'
import { User } from '@/components/icons/User'
import { Volume2 } from '@/components/icons/Volume2'
import { Copy } from '@/components/icons/Copy'
import { Fingerprint } from '@/components/icons/Fingerprint'
import { KeyRound } from '@/components/icons/KeyRound'
import { UserCheck } from '@/components/icons/UserCheck'
import { UserX } from '@/components/icons/UserX'
import { Download } from '@/components/icons/Download'
import { FileText } from '@/components/icons/FileText'
import { Flag } from '@/components/icons/Flag'
import { Search, Info, Smile, Paperclip, MessageSquarePlus, Users, Settings2, Send, ArrowLeft, X, Check, CheckCheck, Reply, ThumbsUp, ClockIcon, CopyIcon, Forward, Images, MicFill, More, Pencil, PushPin, Trash } from '@/components/icons/chat'
import { Loader2 } from 'lucide-react'
import { Lock } from '@/components/icons/Lock'
import { LogOut } from '@/components/icons/LogOut'
import { File as FileIcon } from '@/components/icons/File'
import { UploadCloud } from '@/components/icons/UploadCloud'
import { Shield } from '@/components/icons/Shield'
import { ShieldAlert } from '@/components/icons/ShieldAlert'
import { UserMinus } from '@/components/icons/UserMinus'
import { UserPlus } from '@/components/icons/UserPlus'
import { Camera } from '@/components/icons/Camera'
import { turnOnPush } from '@/components/PushPrompt'
import { CHAT_ORIGIN, fromParent, MAIN_ORIGIN, parentOrigin } from '@/lib/chat-origin'
import { importIdentity, newIdentity, openBackupRaw, safetyCode, fingerprintOf, type Backup, type PublicKeys } from '@/lib/messages/crypto'
import { NoPrf, addPasskey, addRecovery, makePin4, newRecoveryKey, openPin4, openWithPasskey, openWithRecovery, passkeysPossible, pin4Auth, pin4Problem, type BackupV2, type Entry } from '@/lib/messages/unlock'
import { recall, remember } from '@/lib/messages/store'
import { Live } from '@/lib/messages/liveclient'
import type { Note } from '@/lib/messages/live'
import { ForwardDialog, MediaCenter, RichText, VoiceBubble, VoiceRecorder, fileUrl, isPicture, saveFile, shareFile } from './Parts'
import { forgetDeviceKeys, loadDeviceKeys, loadDevicePriv, saveDeviceKeys } from '@/lib/messages/keystore'
import { ApiError, Engine, api, type Conv, type FileInfo, type GroupMeta, type Member, type Payload, type Shown } from '@/lib/messages/client'
import { Avatar, Modal, dayTitle, full, seenText, short, size, sizeText, time, useNow } from './ui'
import type { GroupInfo, Incoming } from '@/lib/messages/call'
import { CallLayer, clock, useCalls } from './Call'
import './messages.css'

type Keys = { fp: string; backup: Backup | BackupV2; pub: PublicKeys; pin4?: { exists: boolean; salt?: string; triesLeft?: number } } | null
type Waiting = { name: string; count: number }[]
type Boot = { phase: 'loading' } | { phase: 'error'; message: string } | { phase: 'setup'; me: { id: number; name: string }; reset?: boolean; waiting?: Waiting } | { phase: 'unlock'; me: { id: number; name: string }; keys: NonNullable<Keys> } | { phase: 'ready'; engine: Engine; keys: NonNullable<Keys> }

const EMOJI = '😀 😃 😄 😁 😆 😅 😂 🤣 😊 😇 🙂 😉 😍 🥰 😘 😋 😛 😜 🤪 😎 🤩 🥳 😏 😒 😞 😔 😟 😕 🙁 😣 😖 😫 😩 🥺 😢 😭 😤 😠 😡 🤯 😳 🥵 🥶 😱 😨 😰 😥 🤗 🤔 🤭 🤫 😶 😐 😑 😬 🙄 😯 😮 😲 🥱 😴 🤤 😷 🤒 🤕 🤑 🤠 😈 👻 💀 🤖 💩 👍 👎 👌 ✌️ 🤞 🤟 🤘 👏 🙌 👐 🤝 🙏 💪 👋 ❤️ 🧡 💛 💚 💙 💜 🖤 🤍 💔 💯 ✨ 🔥 🎉 🎊 🎁 🎂 ⭐ 🌟 ☀️ 🌙 🌈 ☕ 🍕 🍔 🍟 🍰 🍫 ⚽ 🏏 🎨 🎵 📌 ✅ ❌ ⚠️ 💡 📎 📷 💻 📱'.split(' ')
const QUICK = ['👍', '❤️', '😂', '😮', '😢', '🙏']

// ---------- settings ----------
type Prefs = { status?: string; sound?: boolean; notify?: boolean; receipts?: boolean; typing?: boolean; online?: boolean; color?: string; font?: string; popup?: boolean; side?: string; enter?: boolean }
type ChatPrefs = { muted?: boolean; pinned?: boolean; archived?: boolean; nickname?: string; color?: string; emoji?: string }
type PrefsState = { prefs: Prefs; chats: Record<string, ChatPrefs>; storage: { files: number; bytes: number } }
const COLORS: Record<string, [string, string]> = {
  peach: ['#ffb36b', '#ff7a8a'], pink: ['#f9a8d4', '#ec4899'], purple: ['#c084fc', '#7c3aed'], blue: ['#7dd3fc', '#3b82f6'],
  teal: ['#5eead4', '#0d9488'], green: ['#86efac', '#16a34a'], orange: ['#fdba74', '#ea580c'], red: ['#fca5a5', '#dc2626'],
}
const QUICK_EMOJI = ['👍', '❤️', '😂', '🔥', '🥰', '🙏', '🎉', '😎']
const colorVars = (c?: string) => { const [a, b] = COLORS[c ?? ''] ?? COLORS.purple; return { '--mx-b1': a, '--mx-b2': b } as React.CSSProperties }
// a soft two-note chime for a new message, made in the browser (no sound file)
let audioCtx: AudioContext | null = null
function chime() {
  try {
    audioCtx ??= new AudioContext()
    const t = audioCtx.currentTime
    for (const [f, d] of [[880, 0], [1320, .09]] as const) {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain()
      o.type = 'sine'; o.frequency.value = f
      g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(.12, t + d + .02); g.gain.exponentialRampToValueAtTime(.0001, t + d + .35)
      o.connect(g).connect(audioCtx.destination); o.start(t + d); o.stop(t + d + .4)
    }
  } catch { /* no sound here */ }
}
function Toggle({ on, label, hint, onChange }: { on: boolean; label: string; hint?: string; onChange: (v: boolean) => void }) {
  return <label className="mx-toggle"><span><strong>{label}</strong>{hint && <em>{hint}</em>}</span><input type="checkbox" checked={on} onChange={e => onChange(e.target.checked)} /><i aria-hidden="true" /></label>
}
function Section({ icon, title, open, onToggle, children }: { icon: React.ReactNode; title: string; open: boolean; onToggle: () => void; children: React.ReactNode }) {
  return <section className={`mx-sec${open ? ' open' : ''}`}>
    <button className="mx-sec-head" onClick={onToggle}><span className="mx-sec-icon">{icon}</span><strong>{title}</strong><ChevronDown size={16} /></button>
    {open && <div className="mx-sec-body">{children}</div>}
  </section>
}

// ---------- key setup and unlock ----------
type Me = { id: number; name: string }
const errText = (e: unknown, fallback: string) => e instanceof Error && e.name !== 'NotAllowedError' && e.name !== 'AbortError' ? e.message : fallback

// Turning ALPHA 12 on: a passkey (fingerprint, face, Windows Hello) or a 4-digit key. Keys stay on this device after
// logging out or turning the PC off; the passkey or 4-digit key opens them on another device.
// The PIN / unlock card sits on top of a dimmed, blurred messenger, so it reads as a popup over ALPHA 12.
// The messenger behind is only a picture of the layout: no chats are read until the keys are open.
function LockLayer({ children }: { children: React.ReactNode }) {
  return <div className="mx-lockwrap">
    <div className="mx mx-ghost" aria-hidden="true">
      <aside className="mx-side">
        <div className="mx-side-top"><h1>ALPHA 12</h1><div className="mx-side-tools"><i /><i /></div></div>
        <div className="mx-ghost-search" />
        {[72, 58, 80, 46, 66, 54, 76].map((w, i) => <div key={i} className="mx-ghost-row"><span /><div><b style={{ width: `${w}%` }} /><em style={{ width: `${w - 18}%` }} /></div></div>)}
      </aside>
      <section className="mx-main mx-ghost-main">
        <div className="mx-ghost-bubble l" style={{ width: '46%' }} /><div className="mx-ghost-bubble r" style={{ width: '38%' }} />
        <div className="mx-ghost-bubble l" style={{ width: '30%' }} /><div className="mx-ghost-bubble r" style={{ width: '52%' }} />
        <div className="mx-ghost-input" />
      </section>
    </div>
    <div className="mx-lock-overlay">{children}</div>
  </div>
}

// Four boxes for a 4-digit PIN: one digit each, moves on by itself, takes a paste, shows dots.
function PinBoxes({ value, onChange, onDone, autoFocus = true, bad }: { value: string; onChange: (v: string) => void; onDone?: (v: string) => void; autoFocus?: boolean; bad?: boolean }) {
  const refs = useRef<(HTMLInputElement | null)[]>([])
  useEffect(() => { if (autoFocus) refs.current[Math.min(value.length, 3)]?.focus() }, [autoFocus, value.length])
  const set = (v: string) => { const d = v.replace(/\D/g, '').slice(0, 4); onChange(d); if (d.length === 4) onDone?.(d) }
  return <div className={`mx-boxes${bad ? ' bad' : ''}`} onPaste={e => { e.preventDefault(); set(e.clipboardData.getData('text')) }}>
    {[0, 1, 2, 3].map(i => <input key={i} ref={el => { refs.current[i] = el }} type="password" inputMode="numeric" autoComplete="one-time-code" maxLength={1} aria-label={`Digit ${i + 1}`}
      value={value[i] ?? ''} className={value[i] ? 'on' : ''}
      onFocus={() => { if (i > value.length) refs.current[value.length]?.focus() }}
      onChange={e => { const d = e.target.value.replace(/\D/g, '').slice(-1); if (d) set(value.slice(0, i) + d) }}
      onKeyDown={e => { if (e.key === 'Backspace') { e.preventDefault(); onChange(value.slice(0, Math.max(0, value.length - 1))) } }} />)}
  </div>
}

function KeySetup({ me, reset, waiting, onDone }: { me: Me; reset?: boolean; waiting?: Waiting; onDone: (keys: NonNullable<Keys>, engine: Engine) => void }) {
  const [step, setStep] = useState<'pin' | 'again'>('pin')
  const [pin, setPin] = useState(''), [again, setAgain] = useState('')
  const [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const finish = async (pub: PublicKeys, priv: { ecdh: JsonWebKey; ecdsa: JsonWebKey }, fp: string, entries: Entry[], pin4?: string) => {
    let res = await api<{ keys: NonNullable<Keys> }>('/api/messages/me', { method: 'POST', json: { pub, backup: { v: 2, entries }, fp, reset: !!reset } })
    if (pin4) {
      const p4 = await makePin4(priv, pin4)
      await api('/api/messages/pin4', { method: 'POST', json: { action: 'set', fp, ...p4 } })
      res = await api<{ keys: NonNullable<Keys> }>('/api/messages/me')
    }
    const identity = await importIdentity(priv)
    await saveDeviceKeys(me.id, fp, identity, priv)
    onDone(res.keys, new Engine(me, fp, identity, pub))
  }
  const withPasskey = async () => {
    setBusy(true); setErr('')
    try {
      const { pub, priv } = await newIdentity()
      const entry = await addPasskey(priv, me)
      await finish(pub, priv, await fingerprintOf(pub), [entry])
    } catch (e) {
      setErr(e instanceof NoPrf ? 'This device can’t do that. Use a PIN.' : errText(e, 'Cancelled. Try again or use a PIN.'))
      setBusy(false)
    }
  }
  const confirm = async (second: string) => {
    if (second !== pin) { setErr('The PINs didn’t match. Try again.'); setPin(''); setAgain(''); setStep('pin'); return }
    const p = pin4Problem(pin)
    if (p) { setErr(p); setPin(''); setAgain(''); setStep('pin'); return }
    setBusy(true); setErr('')
    try { const { pub, priv } = await newIdentity(); await finish(pub, priv, await fingerprintOf(pub), [], pin) }
    catch (e) { setErr(errText(e, 'Could not set up your PIN.')); setBusy(false); setPin(''); setAgain(''); setStep('pin') }
  }
  return <LockLayer>
    <div className="mx-gate-card mx-lock" role="dialog" aria-modal="true">
      <span className="mx-gate-icon"><Lock size={22} /></span>
      <h1>{busy ? 'Setting up…' : step === 'pin' ? (reset ? 'New PIN' : 'Set your PIN') : 'Once more'}</h1>
      {reset && step === 'pin' && <p className="mx-err">Messages from before can’t be opened after a fresh start.</p>}
      {!reset && step === 'pin' && !!waiting?.length && <p className="mx-waiting-line">💌 <strong>{waiting[0].name}</strong>{waiting.length > 1 ? ` and ${waiting.length - 1} more` : ''} sent you {waiting.reduce((n, w) => n + w.count, 0) === 1 ? 'a message' : `${waiting.reduce((n, w) => n + w.count, 0)} messages`}. Set your PIN to read {waiting.reduce((n, w) => n + w.count, 0) === 1 ? 'it' : 'them'}.</p>}
      {busy ? <Loader2 className="spin mx-lock-spin" size={28} />
        : step === 'pin'
          ? <PinBoxes key="pin" value={pin} onChange={v => { setPin(v); setErr('') }} onDone={() => setStep('again')} bad={!!err} />
          : <PinBoxes key="again" value={again} onChange={setAgain} onDone={v => void confirm(v)} />}
      {err && <p className="mx-err">{err}</p>}
      {passkeysPossible() && !busy && <button className="mx-link" onClick={withPasskey}><Fingerprint size={15} /> Use fingerprint</button>}
    </div>
  </LockLayer>
}

function KeyUnlock({ me, keys, onDone, onReset }: { me: Me; keys: NonNullable<Keys>; onDone: (engine: Engine) => void; onReset: () => void }) {
  const entries = keys.backup.v === 2 ? keys.backup.entries : []
  const hasPasskey = entries.some(e => e.kind === 'passkey'), hasRecovery = entries.some(e => e.kind === 'recovery')
  const hasPin4 = !!keys.pin4?.exists && (keys.pin4.triesLeft ?? 0) > 0, legacy = keys.backup.v === 1
  const [mode, setMode] = useState<'passkey' | 'pin4' | 'recovery' | 'legacy'>(hasPin4 ? 'pin4' : hasPasskey ? 'passkey' : legacy ? 'legacy' : 'recovery')
  const [value, setValue] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const open = async (getPriv: () => Promise<{ ecdh: JsonWebKey; ecdsa: JsonWebKey }>) => {
    setBusy(true); setErr('')
    try {
      const priv = await getPriv()
      const identity = await importIdentity(priv)
      await saveDeviceKeys(me.id, keys.fp, identity, priv)
      onDone(new Engine(me, keys.fp, identity, keys.pub))
    } catch (e) { setErr(errText(e, 'That didn’t work. Try again.')); setBusy(false); if (mode === 'pin4') setValue('') }
  }
  const go = (v = value) => {
    if (mode === 'passkey') return open(() => openWithPasskey(entries))
    if (mode === 'recovery') return open(() => openWithRecovery(entries, v))
    if (mode === 'legacy') return open(() => openBackupRaw(keys.backup as Backup, v).catch(() => { throw new Error('That Chat PIN is not right.') }))
    return open(async () => {
      const { auth, half } = await pin4Auth(v, keys.pin4!.salt!)
      const r = await api<{ share: string; blob: { iv: string; ct: string } }>('/api/messages/pin4', { method: 'POST', json: { action: 'open', auth } })
      return openPin4(half, r.share, r.blob)
    })
  }
  const others = ([hasPin4 && ['pin4', 'Use PIN'], hasPasskey && ['passkey', 'Use fingerprint'], hasRecovery && ['recovery', 'Use recovery key'], legacy && ['legacy', 'Use old Chat PIN']].filter(Boolean) as [typeof mode, string][]).filter(([m]) => m !== mode)
  return <LockLayer>
    <div className="mx-gate-card mx-lock" role="dialog" aria-modal="true">
      <span className="mx-gate-icon"><Lock size={22} /></span>
      <h1>{mode === 'pin4' ? 'Your PIN' : mode === 'passkey' ? 'Open your chats' : mode === 'recovery' ? 'Recovery key' : 'Old Chat PIN'}</h1>
      {mode === 'pin4' && (busy ? <Loader2 className="spin mx-lock-spin" size={28} /> : <PinBoxes value={value} onChange={v => { setValue(v); setErr('') }} onDone={v => void go(v)} bad={!!err} />)}
      {mode === 'pin4' && keys.pin4?.triesLeft != null && keys.pin4.triesLeft < 10 && <p className="mx-hint">{keys.pin4.triesLeft} tries left</p>}
      {mode === 'recovery' && <input className="mx-wide" type="text" autoComplete="off" spellCheck={false} placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX" value={value} onChange={e => setValue(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') void go() }} />}
      {mode === 'legacy' && <input className="mx-wide" type="password" autoComplete="current-password" value={value} onChange={e => setValue(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') void go() }} />}
      {mode !== 'pin4' && <button className="btn primary" disabled={busy || (mode !== 'passkey' && !value)} onClick={() => void go()}>{busy ? <><Loader2 className="spin" size={16} /> Opening…</> : mode === 'passkey' ? <><Fingerprint size={18} /> Open with fingerprint or face</> : 'Open my chats'}</button>}
      {err && <p className="mx-err">{err}</p>}
      {!hasPin4 && !hasPasskey && !hasRecovery && !legacy && <p className="mx-err">No way to open your chats is set up. You can start fresh.</p>}
      <div className="mx-lock-links">
        {others.map(([m, label]) => <button key={m} className="mx-link" onClick={() => { setMode(m); setValue(''); setErr('') }}>{label}</button>)}
        <button className="mx-link" onClick={onReset}>Forgot?</button>
      </div>
    </div>
  </LockLayer>
}

// ---------- the main page ----------
export default function MessagesClient({ embed = false, uid = 0 }: { embed?: boolean; uid?: number }) {
  const [boot, setBoot] = useState<Boot>({ phase: 'loading' })
  const start = useCallback(async () => {
    // this device knows me already: open at once, and check with the server at the same time
    let shown = ''
    const known = uid ? await recall<{ user: { id: number; name: string }; keys: NonNullable<Keys> }>(`${uid}:boot`) : undefined
    if (known && known.user.id === uid) {
      const local = await loadDeviceKeys(uid)
      if (local && local.fp === known.keys.fp) { shown = known.keys.fp; setBoot({ phase: 'ready', keys: known.keys, engine: new Engine(known.user, known.keys.fp, local.identity, known.keys.pub) }) }
    }
    try {
      const { user, keys, waiting } = await api<{ user: { id: number; name: string }; keys: Keys; waiting?: Waiting }>('/api/messages/me')
      if (!keys) return setBoot({ phase: 'setup', me: user, waiting })
      void remember(`${user.id}:boot`, { user, keys })
      if (shown && shown === keys.fp && user.id === uid) return
      const local = await loadDeviceKeys(user.id)
      if (local && local.fp === keys.fp) return setBoot({ phase: 'ready', keys, engine: new Engine(user, keys.fp, local.identity, keys.pub) })
      setBoot({ phase: 'unlock', me: user, keys })
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) { (embed ? window.top ?? window : window).location.href = `${CHAT_ORIGIN ? MAIN_ORIGIN : ''}/login?next=/messages`; return }
      if (shown) return // offline, or the server is slow: the remembered chats stay open
      setBoot({ phase: 'error', message: e instanceof Error ? e.message : 'Messages could not load.' })
    }
  }, [uid, embed])
  useEffect(() => { void start() }, [start])

  if (boot.phase === 'loading') return <div className="mx-gate"><Loader2 className="spin" size={28} /></div>
  if (boot.phase === 'error') return <div className="mx-gate"><div className="mx-gate-card"><h1>ALPHA 12</h1><p className="mx-err">{boot.message}</p></div></div>
  if (boot.phase === 'setup') return <KeySetup me={boot.me} reset={boot.reset} waiting={boot.waiting} onDone={(keys, engine) => setBoot({ phase: 'ready', keys, engine })} />
  if (boot.phase === 'unlock') return <KeyUnlock me={boot.me} keys={boot.keys} onDone={engine => setBoot({ phase: 'ready', keys: boot.keys, engine })} onReset={() => setBoot({ phase: 'setup', me: boot.me, reset: true })} />
  return <Chats embed={embed} engine={boot.engine} keys={boot.keys} onLock={async () => { await forgetDeviceKeys(boot.engine.me.id); window.location.reload() }} />
}

type State = { conversations: Conv[]; blocked: number[]; call?: Incoming | null; groups?: GroupInfo[]; live?: { url: string; topic: string } | null }
type Dialog = null | 'media' | 'new' | 'group' | 'info' | 'settings' | 'report'

function Chats({ engine, keys, onLock, embed = false }: { engine: Engine; keys: NonNullable<Keys>; onLock: () => void; embed?: boolean }) {
  const me = engine.me
  const [convs, setConvs] = useState<Conv[]>([])
  const [blocked, setBlocked] = useState<number[]>([])
  const [metas, setMetas] = useState<Record<string, GroupMeta | null>>({})
  const [previews, setPreviews] = useState<Record<string, string>>({})
  const [openId, setOpenId] = useState<string | null>(null)
  // a notification click opens /messages?c=<chat>
  useEffect(() => { const c = new URLSearchParams(location.search).get('c'); if (c) setOpenId(c) }, [])
  const [filter, setFilter] = useState('')
  const [dialog, setDialog] = useState<Dialog>(null)
  const [loaded, setLoaded] = useState(false)
  const [notice, setNotice] = useState('')
  const [showArchived, setShowArchived] = useState(false)
  const [people, setPeople] = useState<Friend[] | null>(null)
  const [showRemoved, setShowRemoved] = useState(false)
  const loadPeople = useCallback(() => api<{ friends: Friend[] }>('/api/messages/friends').then(r => { setPeople(r.friends); void remember(`${me.id}:people`, r.friends) }).catch(() => setPeople(p => p ?? [])), [me.id])
  useEffect(() => {
    void loadPeople()
    // who is online changes: look again every minute while the chat is on screen
    const t = setInterval(() => { if (!document.hidden) void loadPeople() }, 60_000)
    return () => clearInterval(t)
  }, [loadPeople])
  const [pf, setPf] = useState<PrefsState>({ prefs: {}, chats: {}, storage: { files: 0, bytes: 0 } })
  const pfRef = useRef(pf); pfRef.current = pf
  const loadPrefs = useCallback(() => api<PrefsState>('/api/messages/prefs').then(p => { setPf(p); void remember(`${me.id}:prefs`, p) }).catch(() => {}), [me.id])
  useEffect(() => { void loadPrefs() }, [loadPrefs])
  const savePref = useCallback((p: Prefs) => {
    setPf(x => ({ ...x, prefs: { ...x.prefs, ...p } }))
    return api('/api/messages/prefs', { method: 'POST', json: { prefs: p } })
  }, [])
  const saveChat = useCallback((convId: string, c: ChatPrefs) => {
    setPf(x => ({ ...x, chats: { ...x.chats, [convId]: { ...x.chats[convId], ...c } } }))
    return api('/api/messages/prefs', { method: 'POST', json: { convId, chat: c } })
  }, [])
  const rotating = useRef(new Set<string>())
  const filling = useRef(new Set<string>())
  const unreadRef = useRef(-1)

  const [incoming, setIncoming] = useState<Incoming | null>(null)
  const [groupCalls, setGroupCalls] = useState<GroupInfo[]>([])
  const [liveCfg, setLiveCfg] = useState<{ url: string; topic: string } | null>(null)
  const [liveUp, setLiveUp] = useState(false)
  const [typing, setTyping] = useState<Record<string, number>>({}) // `${chat}:${person}` > until when
  const [jump, setJump] = useState<{ conv: string; id: number } | null>(null)
  const showState = useCallback(async (st: State) => {
    for (const c of st.conversations) { await engine.learn(c.members); await engine.learnWraps(c.id, c.wraps) }
    setConvs(st.conversations); setBlocked(st.blocked); setLoaded(true)
    // group names and last-message previews, decrypted here
    const nextMeta: Record<string, GroupMeta | null> = {}, nextPrev: Record<string, string> = {}
    await Promise.all(st.conversations.map(async c => {
      if (c.type === 'group') nextMeta[c.id] = await engine.meta(c)
      if (c.last) {
        if (c.last.kind === 'system') nextPrev[c.id] = systemText(c.last.system, c.members, me.id)
        else { const d = await engine.decrypt(c.id, c.last); nextPrev[c.id] = d.system?.e === 'deleted' ? 'Message deleted' : d.payload ? `${c.last.sender === me.id ? 'You: ' : c.type === 'group' ? `${c.members.find(m => m.id === c.last!.sender)?.name.split(' ')[0] ?? ''}: ` : ''}${d.payload.t === 'text' && d.payload.m?.includes(me.id) && c.unread ? '@ mentioned you · ' : ''}${previewOf(d.payload)}` : '🔒 Encrypted message' }
      }
    }))
    setMetas(m => ({ ...m, ...nextMeta })); setPreviews(nextPrev)
    return nextMeta
  }, [engine, me.id])
  const refresh = useCallback(async () => {
    const st = await api<State>('/api/messages/state')
    setIncoming(st.call ?? null); setGroupCalls(st.groups ?? [])
    setLiveCfg(c => c && st.live && c.topic === st.live.topic && c.url === st.live.url ? c : st.live ?? null)
    const nextMeta = await showState(st)
    void remember(`${me.id}:state`, { conversations: st.conversations.map(c => ({ ...c, missingWraps: null })), blocked: st.blocked })
    // chats that are already open in memory and have something new
    for (const c of st.conversations) { const log = engine.log(c.id); if (log.ready && c.last && c.last.id > log.lastId) void log.sync() }
    // a friend turned ALPHA 12 on after I messaged them: share the key so my waiting messages open for them
    for (const c of st.conversations) {
      if (!c.missingWraps?.length || c.left || filling.current.has(c.id)) continue
      filling.current.add(c.id)
      engine.fillWraps(c).catch(() => {}).finally(() => { setTimeout(() => filling.current.delete(c.id), 15000) })
    }
    // someone joined, left or got new keys: whoever is here makes the new key (only one of us succeeds)
    for (const c of st.conversations) {
      if (!c.rotateNeeded || c.left || rotating.current.has(c.id)) continue
      if (c.type === 'group' && !nextMeta[c.id]) continue
      rotating.current.add(c.id)
      setTimeout(() => { engine.rotate(c.id, nextMeta[c.id] ?? undefined).catch(() => {}).finally(() => { rotating.current.delete(c.id) }) }, Math.random() * 1500)
    }
    // tab title and a browser notice (never with the text) when something new arrives in the background
    const p = pfRef.current
    const loud = st.conversations.filter(c => !p.chats[c.id]?.muted)
    const total = loud.reduce((n, c) => n + c.unread, 0)
    document.title = total ? `(${total}) ALPHA 12 | BAPPI` : 'ALPHA 12 | BAPPI'
    if (unreadRef.current >= 0 && total > unreadRef.current && p.prefs.sound !== false) chime()
    if (unreadRef.current >= 0 && total > unreadRef.current && p.prefs.notify !== false && document.hidden && 'Notification' in window && Notification.permission === 'granted') {
      const c = loud.find(x => x.unread > 0)
      const who = c ? (c.last ? c.members.find(m => m.id === c.last!.sender)?.name : null) ?? 'someone' : 'someone'
      try { new Notification('ALPHA 12', { body: `New message from ${who}`, icon: '/icon-192.png', tag: 'bappi-messages' }) } catch { /* not allowed here */ }
    }
    unreadRef.current = total
  }, [engine, me.id, showState])

  // Show what this device remembers at once, then bring it up to date.
  useEffect(() => {
    void (async () => {
      const [st, ppl, prefs] = await Promise.all([recall<State>(`${me.id}:state`), recall<Friend[]>(`${me.id}:people`), recall<PrefsState>(`${me.id}:prefs`)])
      if (prefs) setPf(p => p.prefs && Object.keys(p.prefs).length ? p : prefs)
      if (ppl) setPeople(p => p ?? ppl)
      if (st && unreadRef.current < 0) await showState(st)
    })()
  }, [me.id, showState])
  // One request at a time; asking again while one runs means one more after it.
  const asking = useRef<Promise<void> | null>(null), askAgain = useRef(false)
  const soon = useCallback(() => {
    if (asking.current) { askAgain.current = true; return asking.current }
    asking.current = (async () => {
      do { askAgain.current = false; try { await refresh(); setNotice('') } catch (e) { if (e instanceof ApiError && e.status === 403) setNotice(e.message) } } while (askAgain.current)
    })().finally(() => { asking.current = null })
    return asking.current
  }, [refresh])
  // With instant updates on, the regular check is only a safety net; without them it does the work.
  useEffect(() => {
    let stop = false, timer: ReturnType<typeof setTimeout>
    const wait = () => liveUp ? (document.hidden ? 60_000 : 20_000) : document.hidden ? 12_000 : 3000
    const loop = async () => { await soon(); if (!stop) timer = setTimeout(loop, wait()) }
    void loop()
    const wake = () => { if (!document.hidden) { clearTimeout(timer); void loop() } }
    document.addEventListener('visibilitychange', wake)
    // a call's push reached this browser (public/push-sw.js): look at once, also in a background tab
    const pushed = (e: MessageEvent) => { if ((e.data as { type?: string })?.type === 'alpha12:call') void soon() }
    navigator.serviceWorker?.addEventListener('message', pushed)
    return () => { stop = true; clearTimeout(timer); document.removeEventListener('visibilitychange', wake); navigator.serviceWorker?.removeEventListener('message', pushed) }
  }, [soon, liveUp])
  useEffect(() => {
    if (!liveCfg) return
    const onNote = (n: Note) => {
      if (n.k === 'msg') { const log = engine.log(n.c); if (log.ready) void log.sync(); if (n.u) setTyping(t => { const x = { ...t }; delete x[`${n.c}:${n.u}`]; return x }); void soon() }
      else if (n.k === 'call') { window.dispatchEvent(new Event('alpha12:callnote')); void soon() }
      else if (n.k === 'typing') setTyping(t => ({ ...t, [`${n.c}:${n.u}`]: Date.now() + 5500 }))
      else if (n.k === 'read') setConvs(l => l.map(c => c.id !== n.c ? c : { ...c, ...(n.u === me.id ? { lastReadId: Math.max(c.lastReadId, n.id), unread: c.last && n.id >= c.last.id ? 0 : c.unread } : {}), members: c.members.map(m => m.id === n.u ? { ...m, lastReadId: Math.max(m.lastReadId, n.id) } : m) }))
    }
    const live = new Live(liveCfg, onNote, setLiveUp)
    return () => live.stop()
  }, [liveCfg, engine, me.id, soon])
  useEffect(() => { if (!Object.keys(typing).length) return; const t = setTimeout(() => setTyping(x => Object.fromEntries(Object.entries(x).filter(([, until]) => until > Date.now()))), 1000); return () => clearTimeout(t) }, [typing])
  // The chats at the top of the list are made ready before anyone clicks them.
  const warmed = useRef(false)
  useEffect(() => {
    if (!loaded || warmed.current) return
    warmed.current = true
    void (async () => { for (const c of convs.slice(0, 12)) await engine.log(c.id).open().catch(() => {}) })()
  }, [loaded, convs, engine])
  const calls = useCalls({ engine, convs, incoming, groups: groupCalls, quiet: id => !!pfRef.current.chats[id]?.muted })
  const callConv = convs.find(c => c.id === (calls.ringing?.convId ?? calls.view?.convId))
  // the line about a finished call shows up right away
  useEffect(() => { if (calls.view?.phase === 'over') void refresh().catch(() => {}) }, [calls.view?.phase, refresh])

  const title = (c: Conv) => c.type === 'group' ? metas[c.id]?.name ?? 'Encrypted group' : pf.chats[c.id]?.nickname || (c.members.find(m => m.id !== me.id)?.name ?? 'Chat')
  const matching = convs.filter(c => !filter || title(c).toLowerCase().includes(filter.toLowerCase()))
  const archivedCount = matching.filter(c => pf.chats[c.id]?.archived).length
  const list = matching.filter(c => !!pf.chats[c.id]?.archived === showArchived).sort((a, b) => Number(!!pf.chats[b.id]?.pinned) - Number(!!pf.chats[a.id]?.pinned))
  // who is typing: from the instant notes, or from the regular check when those are off
  const withTyping = (c: Conv): Conv => liveUp ? { ...c, members: c.members.map(m => ({ ...m, typing: (typing[`${c.id}:${m.id}`] ?? 0) > Date.now() })) } : c
  const now = useNow()
  const found = convs.find(c => c.id === openId)
  const current = found ? withTyping(found) : null
  const chattedWith = new Set(convs.filter(c => c.type === 'direct').map(c => c.members.find(m => m.id !== me.id)?.id))
  const term = filter.trim().toLowerCase()
  const newPeople = (people ?? []).filter(f => !f.removed && !blocked.includes(f.id) && !chattedWith.has(f.id) && (!term || f.name.toLowerCase().includes(term)))
  const removedPeople = (people ?? []).filter(f => f.removed && (!term || f.name.toLowerCase().includes(term)))
  const activeNow = (people ?? []).filter(f => f.online && !f.removed && !blocked.includes(f.id)).slice(0, 24)
  const openOrStart = (f: Friend) => {
    const existing = convs.find(c => c.type === 'direct' && c.members.some(m => m.id === f.id))
    if (existing) setOpenId(existing.id); else void startWith(f)
  }
  const [starting, setStarting] = useState<number | null>(null)
  const startWith = async (f: Friend) => {
    setStarting(f.id); setNotice('')
    try { await startDirect({ ...f, role: 'member', active: true, lastReadId: 0, typing: false }) } catch (e) { setNotice(e instanceof Error ? e.message : 'Could not start the chat.') }
    setStarting(null)
  }

  // Esc in the popup's frame leaves full screen, unless it is closing a window inside the chat.
  useEffect(() => {
    if (!embed) return
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('.mx-modal, .mx-lock, .mx-menu, .mx-suggest, .mx-rec, .mx-replying')) window.parent.postMessage({ type: 'alpha12:back' }, parentOrigin()) }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [embed])
  // the gear in the chat popup's top bar (outside this frame) opens Settings here; only this site may ask
  useEffect(() => {
    const onMsg = (e: MessageEvent) => { if (fromParent(e.origin) && e.source === window.parent && (e.data as { type?: string })?.type === 'alpha12:settings') setDialog('settings') }
    window.addEventListener('message', onMsg)
    return () => window.removeEventListener('message', onMsg)
  }, [])
  const [mediaOf, setMediaOf] = useState<string | null>(null)
  const [fwd, setFwd] = useState<Payload | null>(null)
  const forward = useCallback((p: Payload) => setFwd(p), [])
  const sendForward = async (c: Conv) => {
    if (!fwd || (fwd.t !== 'text' && fwd.t !== 'file')) return
    if (fwd.t === 'file') await shareFile(fwd.file, c.id)
    await deliver(engine, c, metas[c.id] ?? undefined, fwd.t === 'text' ? { t: 'text', body: fwd.body, fwd: true, n: crypto.randomUUID() } : { t: 'file', file: fwd.file, body: fwd.body, fwd: true, n: crypto.randomUUID() })
    const log = engine.log(c.id); if (log.ready) void log.sync()
    void soon()
  }
  const startDirect = async (m: Member) => {
    const res = await engine.createDirect(m)
    await refresh(); setOpenId(res.id); setDialog(null)
  }
  const startGroup = async (name: string, photo: string | undefined, people: Member[]) => {
    const res = await engine.createGroup({ name, photo }, people)
    await refresh(); setOpenId(res.id); setDialog(null)
  }

  const callOther = callConv?.members.find(m => m.id !== me.id)
  const callName = callConv ? title(callConv) : calls.ringing?.name ?? ''
  return <div className={`mx${current ? ' has-open' : ''}${!calls.ringing && calls.view && calls.view.phase !== 'calling' ? ' in-call' : ''} mx-font-${pf.prefs.font ?? 'm'}`} style={colorVars(pf.prefs.color)}>
    <CallLayer calls={calls} name={callName} photo={<Avatar name={callName} url={callConv?.type === 'group' ? null : callOther?.avatarUrl ?? calls.ringing?.avatarUrl ?? null} photo={callConv ? metas[callConv.id]?.photo : undefined} group={callConv?.type === 'group'} />}
      nameOf={id => callConv?.members.find(m => m.id === id)?.name ?? 'Someone'} faceOf={id => { const m = callConv?.members.find(x => x.id === id); return <Avatar name={m?.name ?? '?'} url={m?.avatarUrl} small /> }} />
    <aside className="mx-side">
      {embed
        // in the popup the name and the gear are already in its top bar: one compact row with the tabs and two buttons
        ? <div className="mx-side-top mx-compact">
          <label className="mx-search"><Search size={15} /><input placeholder="Search people and chats" value={filter} onChange={e => setFilter(e.target.value)} /></label>
          <div className="mx-side-tools">
            <button className="mx-icon" title="Media center" onClick={() => { setMediaOf(null); setDialog('media') }}><Images size={18} /></button>
            <button className="mx-icon" title="New chat" onClick={() => setDialog('new')}><MessageSquarePlus size={18} /></button>
            <button className="mx-icon" title="New group" onClick={() => setDialog('group')}><Users size={18} /></button>
          </div>
        </div>
        : <><div className="mx-side-top">
        <h1>ALPHA 12</h1>
        <div className="mx-side-tools">
          <button className="mx-icon" title="Media center" onClick={() => { setMediaOf(null); setDialog('media') }}><Images size={18} /></button>
          <button className="mx-icon" title="New chat" onClick={() => setDialog('new')}><MessageSquarePlus size={18} /></button>
          <button className="mx-icon" title="New group" onClick={() => setDialog('group')}><Users size={18} /></button>
          <button className="mx-icon" title="Settings" onClick={() => setDialog('settings')}><Settings2 size={18} /></button>
        </div>
      </div>
      <label className="mx-search"><Search size={15} /><input placeholder="Search people and chats" value={filter} onChange={e => setFilter(e.target.value)} /></label>
        </>}
      {notice && <p className="mx-err">{notice}</p>}
      <div className="mx-list">
        {(!loaded || !people) && <div className="mx-empty"><Loader2 className="spin" size={20} /></div>}
        {/* Active now: friends on the site right now (only people who show their online status) */}
        {!showArchived && !term && activeNow.length > 0 && <>
          <p className="mx-label mx-pad">Active now</p>
          <div className="mx-active">{activeNow.map(f => <button key={f.id} className="mx-active-one" disabled={starting === f.id} onClick={() => openOrStart(f)} title={f.name}>
            <span className="mx-active-ring"><Avatar name={f.name} url={f.avatarUrl} online /></span>
            <em>{f.name.split(' ')[0]}</em>
          </button>)}</div>
        </>}
        {!showArchived && list.length > 0 && (activeNow.length > 0 || newPeople.length > 0) && !term && <p className="mx-label mx-pad">Chats</p>}
        {list.map(withTyping).map(c => {
          const other = c.members.find(m => m.id !== me.id)
          return <button key={c.id} className={`mx-row${c.id === openId ? ' on' : ''}${c.unread ? ' unread' : ''}`} onClick={() => setOpenId(c.id)}>
            <Avatar name={title(c)} url={c.type === 'direct' ? other?.avatarUrl : null} photo={metas[c.id]?.photo} group={c.type === 'group'} online={c.type === 'direct' && !!other?.online} />
            <span className="mx-row-main">
              <span className="mx-row-top"><strong>{title(c)}</strong>{pf.chats[c.id]?.pinned && <Pin size={12} className="mx-row-flag" />}{pf.chats[c.id]?.muted && <BellOff size={12} className="mx-row-flag" />}<em title={full(c.lastMessageAt)}>{short(c.lastMessageAt, now)}</em></span>
              <span className="mx-row-sub"><span>{c.members.some(m => m.typing && m.id !== me.id) ? <span className="mx-row-typing"><span className="mx-dots"><i /><i /><i /></span>{c.type === 'group' ? `${c.members.find(m => m.typing && m.id !== me.id)!.name.split(' ')[0]} is typing` : 'typing'}</span> : c.left ? 'You left this group' : groupCalls.some(g => g.convId === c.id) ? '📞 Call running now' : previews[c.id] ?? ''}</span>{c.unread > 0 && <b>{c.unread > 99 ? '99+' : c.unread}</b>}</span>
            </span>
          </button>
        })}
        {/* everyone else on the site, straight under the chats: tap a name to start */}
        {!showArchived && loaded && people && newPeople.length > 0 && <>
          {list.length > 0 && <p className="mx-label mx-pad">Friends</p>}
          {newPeople.map(f => <button key={f.id} className="mx-row mx-row-friend" disabled={starting === f.id} onClick={() => void startWith(f)}>
            <Avatar name={f.name} url={f.avatarUrl} online={!!f.online} />
            <span className="mx-row-main">
              <span className="mx-row-top"><strong>{f.name}</strong>{starting === f.id && <Loader2 className="spin" size={13} />}</span>
              <span className="mx-row-sub"><span title={f.lastSeen ? full(f.lastSeen) : undefined}>{f.online ? 'Active now' : f.lastSeen ? seenText(f.lastSeen, now) : f.status || (f.pub ? 'Tap to say hi' : 'Not on ALPHA 12 yet, you can still write')}</span></span>
            </span>
            <span className="mx-chat-pill">Chat</span>
          </button>)}
        </>}
        {loaded && people && !list.length && !newPeople.length && <div className="mx-empty"><p>Nobody found.</p></div>}
        {(archivedCount > 0 || showArchived) && <button className="mx-archived-toggle" onClick={() => setShowArchived(v => !v)}><Archive size={14} /> {showArchived ? 'Back to chats' : `Archived chats (${archivedCount})`}</button>}
        {!showArchived && removedPeople.length > 0 && <>
          <button className="mx-archived-toggle" onClick={() => setShowRemoved(v => !v)}><UserX size={14} /> {showRemoved ? 'Hide unfriended' : `Unfriended (${removedPeople.length})`}</button>
          {showRemoved && removedPeople.map(f => <div key={f.id} className="mx-friend">
            <Avatar name={f.name} url={f.avatarUrl} /><span className="mx-friend-name"><strong>{f.name}</strong></span>
            <button className="btn ghost sm" onClick={async () => { await api('/api/messages/friends', { method: 'POST', json: { userId: f.id, friend: true } }); await loadPeople() }}>Add back</button>
          </div>)}
        </>}
      </div>
      <p className="mx-foot"><Lock size={12} /> End-to-end encrypted</p>
    </aside>
    <main className="mx-main">
      {current
        ? <ChatView key={current.id} engine={engine} conv={current} title={title(current)} meta={metas[current.id] ?? null} blocked={blocked} refresh={refresh} onBack={() => setOpenId(null)} openInfo={() => setDialog('info')} onCall={() => calls.start(current)} inCall={calls.busy} running={groupCalls.find(g => g.convId === current.id && !(calls.busy && calls.view?.convId === g.convId)) ?? null} openMedia={() => { setMediaOf(current.id); setDialog('media') }} jump={jump?.conv === current.id ? jump.id : null} jumped={() => setJump(null)} forward={forward} live={liveUp} now={now} prefs={pf.prefs} chat={pf.chats[current.id] ?? {}} />
        : <div className="mx-blank"><Lock size={34} /><h2>Your messages are private</h2><p>Only the people in a chat can read it. The server sees who talks to whom and when, but never what you write or send.</p></div>}
    </main>
    {dialog === 'media' && <MediaCenter engine={engine} convs={convs} titleOf={title} start={mediaOf} onClose={() => setDialog(null)} onShow={(c, id) => { setDialog(null); setOpenId(c); setJump({ conv: c, id }) }} />}
    {fwd && <ForwardDialog convs={convs} titleOf={title} metas={metas} me={me.id} onClose={() => setFwd(null)} onSend={sendForward} />}
    {dialog === 'new' && <PeoplePicker engine={engine} title="New chat" onClose={() => setDialog(null)} onPick={async p => { await startDirect(p[0]) }} />}
    {dialog === 'group' && <PeoplePicker engine={engine} title="New group" group onClose={() => setDialog(null)} onPick={async (p, name, photo) => { await startGroup(name ?? '', photo, p) }} />}
    {dialog === 'info' && current && <InfoPanel engine={engine} conv={current} meta={metas[current.id] ?? null} blocked={blocked} keys={keys} refresh={refresh} onClose={() => setDialog(null)} onReport={() => setDialog('report')} onLeft={() => { setDialog(null); setOpenId(null) }} chat={pf.chats[current.id] ?? {}} saveChat={c => saveChat(current.id, c)} onPeople={loadPeople} onMedia={() => { setMediaOf(current.id); setDialog('media') }} />}
    {dialog === 'report' && current && <ReportDialog engine={engine} conv={current} onClose={() => setDialog(null)} />}
    {dialog === 'settings' && <Settings engine={engine} keys={keys} onClose={() => setDialog(null)} onLock={onLock} pf={pf} savePref={savePref} blocked={blocked} refresh={refresh} />}
  </div>
}

// Everyone on the site is a friend by default. Unfriend takes someone off your list (add them back any time);
// Block stops direct messages both ways.
type Friend = { id: number; name: string; avatarUrl: string | null; removed: boolean; fp: string | null; pub: PublicKeys | null; status?: string; online?: boolean; lastSeen?: string | null }
function Friends({ engine, filter, blocked, refresh, onMessage }: { engine: Engine; filter: string; blocked: number[]; refresh: () => Promise<void>; onMessage: (m: Member) => Promise<void> }) {
  const [list, setList] = useState<Friend[] | null>(null)
  const [busy, setBusy] = useState<number | null>(null), [err, setErr] = useState('')
  const load = useCallback(() => api<{ friends: Friend[] }>('/api/messages/friends').then(r => setList(r.friends)).catch(e => setErr(e.message)), [])
  useEffect(() => { void load() }, [load])
  const act = async (id: number, fn: () => Promise<unknown>) => { setBusy(id); setErr(''); try { await fn(); await Promise.all([load(), refresh()]) } catch (e) { setErr(e instanceof Error ? e.message : 'That did not work.') } setBusy(null) }
  if (!list) return <div className="mx-list"><div className="mx-empty">{err ? <p className="mx-err">{err}</p> : <Loader2 className="spin" size={20} />}</div></div>
  const match = (f: Friend) => !filter || f.name.toLowerCase().includes(filter.toLowerCase())
  const friends = list.filter(f => !f.removed && match(f)), removed = list.filter(f => f.removed && match(f))
  const row = (f: Friend) => {
    const isBlocked = blocked.includes(f.id)
    const message = () => act(f.id, () => onMessage({ ...f, role: 'member', active: true, lastReadId: 0, typing: false }))
    return <div key={f.id} className="mx-friend">
      <button className="mx-friend-open" disabled={isBlocked || busy === f.id} title={isBlocked ? 'Unblock to message' : `Message ${f.name}`} onClick={message}>
        <Avatar name={f.name} url={f.avatarUrl} />
        <span className="mx-friend-name"><strong>{f.name}</strong><em>{isBlocked ? 'Blocked' : f.status ? f.status : f.pub ? 'On ALPHA 12' : 'Not on ALPHA 12 yet, you can still message'}</em></span>
        {busy === f.id && <Loader2 className="spin" size={15} />}
      </button>
      {f.removed
        ? <button className="mx-icon" title="Add back to friends" disabled={busy === f.id} onClick={() => act(f.id, () => api('/api/messages/friends', { method: 'POST', json: { userId: f.id, friend: true } }))}><UserCheck size={16} /></button>
        : <button className="mx-icon" title="Unfriend" disabled={busy === f.id} onClick={() => { if (confirm(`Unfriend ${f.name}? You can add them back any time.`)) void act(f.id, () => api('/api/messages/friends', { method: 'POST', json: { userId: f.id, friend: false } })) }}><UserX size={16} /></button>}
      <button className={`mx-icon${isBlocked ? ' mx-danger' : ''}`} title={isBlocked ? 'Unblock' : 'Block'} disabled={busy === f.id} onClick={() => { if (isBlocked || confirm(`Block ${f.name}? Neither of you can send direct messages until you unblock.`)) void act(f.id, () => api('/api/messages/blocks', { method: 'POST', json: { userId: f.id, block: !isBlocked } })) }}><Ban size={16} /></button>
    </div>
  }
  void engine
  return <div className="mx-list">
    {err && <p className="mx-err">{err}</p>}
    <p className="mx-hint mx-pad">{friends.length} friends. Everyone on BAPPI is your friend by default in ALPHA 12.</p>
    {friends.map(row)}
    {removed.length > 0 && <><p className="mx-hint mx-pad">Unfriended</p>{removed.map(row)}</>}
  </div>
}

const previewOf = (p: Payload) => p.t === 'text' ? p.body.slice(0, 80) : p.t === 'file' ? p.file.voice ? `🎤 Voice message, ${clock(p.file.voice.secs)}` : `📎 ${p.file.name}` : ''
function systemText(s: Record<string, unknown> | null, members: Member[], meId: number) {
  const name = (id: unknown) => Number(id) === meId ? 'you' : members.find(m => m.id === Number(id))?.name ?? 'someone'
  const users = (Array.isArray(s?.users) ? s!.users : []).map(name).join(', ')
  switch (s?.e) {
    case 'created': return 'Chat started. Messages are end-to-end encrypted.'
    case 'added': return `Added ${users}`
    case 'removed': return `Removed ${users}`
    case 'left': return 'Left the group'
    case 'call': if (s.group) return s.result === 'missed' ? '📞 Group call, nobody joined' : `📞 Group call, ${clock(Number(s.secs) || 0)}`; return s.result === 'missed' ? '📞 Missed audio call' : s.result === 'declined' ? '📞 Audio call declined' : s.result === 'failed' ? '📞 Audio call could not connect' : `📞 Audio call, ${clock(Number(s.secs) || 0)}`
    case 'pin': return s.on ? 'Pinned a message' : 'Unpinned a message'
    case 'deleted': return 'Message deleted'
    case 'meta': return 'Changed the group name or photo'
    default: return ''
  }
}

// ---------- one chat ----------
// A file waiting above the message box. Nothing leaves the computer until Send is pressed: ready > queued > sending.
type Attached = { id: string; file: File; voice?: { secs: number; wave: number[] }; pic: string | null; state: 'ready' | 'queued' | 'sending'; pct: number; err?: string }
// Sends with the newest key. If the key just changed (someone joined or left), get the new one and try once more.
async function deliver(engine: Engine, conv: Conv, meta: GroupMeta | undefined, payload: Payload, kind: 'msg' | 'meta' = 'msg') {
  try { return await engine.send(conv, payload, kind) } catch (e) {
    if (!(e instanceof ApiError) || e.status !== 409) throw e
    if (e.message === 'rotate' || e.message === 'no-key') await engine.rotate(conv.id, meta).catch(() => {})
    const fresh = (await api<{ conversations: Conv[] }>('/api/messages/state')).conversations.find(c => c.id === conv.id)
    if (!fresh) throw e
    await engine.learn(fresh.members); await engine.learnWraps(fresh.id, fresh.wraps)
    try { return await engine.send(fresh, payload, kind) } catch (e2) {
      if (e2 instanceof ApiError && e2.message === 'no-key') throw new Error('Waiting for someone in this chat to share the new key with this device. Try again when they open the chat.')
      throw e2
    }
  }
}
// A text on its way: it shows in the chat right away and is sent in the background, in order.
type Leaving = { n: string; payload: Payload & { t: 'text' }; at: string; err?: string }

function ChatView({ engine, conv, title, meta, blocked, refresh, onBack, openInfo, onCall, inCall, running, openMedia, jump, jumped, forward, live, now, prefs, chat }: { engine: Engine; conv: Conv; title: string; meta: GroupMeta | null; blocked: number[]; refresh: () => Promise<void>; onBack: () => void; openInfo: () => void; onCall: () => void; inCall: boolean; running: GroupInfo | null; openMedia: () => void; jump: number | null; jumped: () => void; forward: (p: Payload) => void; live: boolean; now: number; prefs: Prefs; chat: ChatPrefs }) {
  const me = engine.me
  const [searching, setSearching] = useState(false), [q, setQ] = useState('')
  const log = engine.log(conv.id)
  useSyncExternalStore(log.subscribe, () => log.version, () => 0)
  const msgs = log.msgs, more = log.more
  const [leaving, setLeaving] = useState<Leaving[]>([])
  const leavingRef = useRef<Leaving[]>([]), sending = useRef(false)
  const [menu, setMenu] = useState<number | null>(null), [editing, setEditing] = useState<Shown | null>(null), [removing, setRemoving] = useState<Shown | null>(null)
  const [recording, setRecording] = useState(false), [flash, setFlash] = useState<number | null>(null), [pinsOpen, setPinsOpen] = useState(false)
  const [at, setAt] = useState<{ from: number; q: string } | null>(null) // typing @name in a group
  const mentioned = useRef(new Map<string, number>())
  const [text, setText] = useState('')
  const [reply, setReply] = useState<Shown | null>(null)
  const [emoji, setEmoji] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [files, setFiles] = useState<Attached[]>([])
  const filesRef = useRef<Attached[]>([])
  const pumping = useRef(false)
  const [dragging, setDragging] = useState(false)
  const [maxFile, setMaxFile] = useState(0)
  useEffect(() => { let on = true; void engine.limits().then(l => { if (on) setMaxFile(l.maxFile) }); return () => { on = false } }, [engine])
  const maxText = maxFile >= 1073741824 ? `${Math.round(maxFile / 1073741824)} GB` : `${Math.round(maxFile / 1048576)} MB`
  const box = useRef<HTMLTextAreaElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const typingSent = useRef(0)
  const stick = useRef(true)

  // Opening shows what is remembered at once; the notes (or this check, when they are off) keep it up to date.
  useEffect(() => {
    let stop = false, timer: ReturnType<typeof setTimeout>
    const loop = async () => { await log.open(); if (stop) return; timer = setTimeout(async () => { await log.sync(); if (!stop) void loop() }, live ? 25_000 : document.hidden ? 12_000 : 2500) }
    if (log.ready) void log.sync()
    void loop()
    return () => { stop = true; clearTimeout(timer) }
  }, [log, live])

  // keep to the bottom unless you scrolled up; mark as read while the chat is open and visible
  useLayoutEffect(() => { const el = scroller.current; if (el && stick.current) el.scrollTop = el.scrollHeight }, [msgs, leaving.length])
  useEffect(() => {
    const last = msgs.filter(m => m.kind === 'msg').at(-1)
    if (last && !document.hidden && !conv.left && last.id > conv.lastReadId) void api(`/api/messages/conversations/${conv.id}/read`, { method: 'POST', json: { lastId: last.id } }).catch(() => {})
  }, [msgs, conv.id, conv.lastReadId, conv.left])

  const loadOlder = async () => {
    const el = scroller.current, h = el?.scrollHeight ?? 0
    stick.current = false
    await log.older()
    requestAnimationFrame(() => { if (el) el.scrollTop = el.scrollHeight - h })
  }
  // Go to one message, loading back to it when it is older.
  const goTo = useCallback(async (id: number) => {
    stick.current = false
    await log.open()
    if (!(await log.reach(id))) { setErr('That message is no longer there.'); return }
    requestAnimationFrame(() => { scroller.current?.querySelector(`[data-id="${id}"]`)?.scrollIntoView({ block: 'center' }); setFlash(id); setTimeout(() => setFlash(null), 2200) })
  }, [log])
  useEffect(() => { if (jump) { void goTo(jump); jumped() } }, [jump, goTo, jumped])

  const sendPayload = async (payload: Payload, kind: 'msg' | 'meta' = 'msg') => {
    await deliver(engine, conv, meta ?? undefined, payload, kind)
    if (kind === 'msg') stick.current = true
    await log.sync()
    void refresh().catch(() => {})
  }
  const patchLeaving = (fn: (l: Leaving[]) => Leaving[]) => { leavingRef.current = fn(leavingRef.current); setLeaving(leavingRef.current) }
  const flush = async () => {
    if (sending.current) return
    sending.current = true
    for (let l = leavingRef.current.find(x => !x.err); l; l = leavingRef.current.find(x => !x.err)) {
      const n = l.n
      try { await sendPayload(l.payload); patchLeaving(x => x.filter(y => y.n !== n)) }
      catch (e) { const err = e instanceof TypeError ? 'Not sent: no connection.' : e instanceof Error ? e.message : 'Not sent.'; patchLeaving(x => x.map(y => y.err ? y : { ...y, err })) }
    }
    sending.current = false
  }
  const say = (body: string) => {
    const m = [...mentioned.current].filter(([name]) => body.includes(`@${name}`)).map(([, id]) => id)
    stick.current = true
    const n = crypto.randomUUID()
    patchLeaving(l => [...l, { n, at: new Date().toISOString(), payload: { t: 'text', body, reply: reply?.id, n, ...(m.length ? { m } : {}) } }])
    mentioned.current.clear()
    void flush()
  }

  const patchFiles = (fn: (l: Attached[]) => Attached[]) => { filesRef.current = fn(filesRef.current); setFiles(filesRef.current) }
  const patchFile = (id: string, change: Partial<Attached>) => patchFiles(l => l.map(f => f.id === id ? { ...f, ...change } : f))
  // Chosen, dropped or pasted files wait above the message box until Send.
  const attach = (list: File[]) => {
    if (!list.length) return
    setErr('')
    const big = maxFile ? list.filter(f => f.size > maxFile) : []
    if (big.length) { setErr(`${big.map(f => `${f.name} (${sizeText(f.size)})`).join(', ')}: too big. Files can be up to ${maxText}.`); list = list.filter(f => !big.includes(f)) }
    const room = 20 - filesRef.current.length
    if (list.length > room) setErr('Up to 20 files at a time.')
    patchFiles(l => [...l, ...list.slice(0, Math.max(0, room)).map(file => ({ id: crypto.randomUUID(), file, pic: /^image\/(jpeg|png|webp|gif|avif)$/.test(file.type) ? URL.createObjectURL(file) : null, state: 'ready' as const, pct: 0 }))])
    box.current?.focus()
  }
  const detach = (id: string) => { const f = filesRef.current.find(x => x.id === id); if (f?.pic) URL.revokeObjectURL(f.pic); patchFiles(l => l.filter(x => x.id !== id)) }
  // One file after the other. A file that fails stays above the box with the reason, ready to be sent again.
  const pump = async (replyTo?: number) => {
    if (pumping.current) return
    pumping.current = true
    for (let f = filesRef.current.find(x => x.state === 'queued'); f; f = filesRef.current.find(x => x.state === 'queued')) {
      const id = f.id
      patchFile(id, { state: 'sending', pct: 0, err: undefined })
      try {
        const info = await engine.uploadFile(conv.id, f.file, pct => patchFile(id, { pct }))
        await sendPayload({ t: 'file', file: f.voice ? { ...info, voice: f.voice } : info, reply: replyTo, n: crypto.randomUUID() })
        replyTo = undefined
        detach(id)
      } catch (e) { patchFile(id, { state: 'ready', err: e instanceof Error ? e.message : 'Not sent. Try again.' }) }
    }
    pumping.current = false
  }
  const submit = () => {
    const body = text.trim(), waiting = filesRef.current.some(f => f.state === 'ready')
    if (editing) { void saveEdit(body); return }
    if (!body && !waiting) return
    setErr('')
    if (body) { say(body.slice(0, 20000)); setText(''); setEmoji(false); setAt(null) }
    const replyTo = body ? undefined : reply?.id
    setReply(null)
    if (!waiting) return
    patchFiles(l => l.map(f => f.state === 'ready' ? { ...f, state: 'queued', err: undefined } : f))
    void pump(replyTo)
  }
  const sendVoice = (file: File, secs: number, wave: number[]) => {
    setRecording(false); setErr('')
    patchFiles(l => [...l, { id: crypto.randomUUID(), file, voice: { secs, wave }, pic: null, state: 'queued', pct: 0 }])
    void pump(reply?.id); setReply(null)
  }
  // ---- edit, delete, pin, forward
  const startEdit = (m: Shown) => { if (m.payload?.t !== 'text') return; setMenu(null); setReply(null); setEditing(m); setText(textOf(m)); box.current?.focus() }
  const stopEdit = () => { setEditing(null); setText('') }
  const saveEdit = async (body: string) => {
    const m = editing
    if (!m || !body) return
    if (body === textOf(m)) { stopEdit(); return }
    setBusy(true); setErr('')
    try { await sendPayload({ t: 'edit', target: m.id, body: body.slice(0, 20000), ...(m.payload?.t === 'text' && m.payload.m ? { m: m.payload.m } : {}) }, 'meta'); stopEdit() } catch (e) { setErr(e instanceof Error ? e.message : 'The change was not saved. Try again.') }
    setBusy(false)
  }
  const remove = async (m: Shown) => {
    setBusy(true); setErr('')
    try {
      const mine = msgs.filter(x => x.sender === me.id && x.payload?.t === 'edit' && x.payload.target === m.id).map(x => x.id)
      await api(`/api/messages/conversations/${conv.id}/messages`, { method: 'POST', json: { do: 'delete', messageId: m.id, edits: mine, ...(m.payload?.t === 'file' ? { fileId: m.payload.file.id } : {}) } })
      setRemoving(null); await log.sync(); void refresh().catch(() => {})
    } catch (e) { setRemoving(null); setErr(e instanceof Error ? e.message : 'It was not deleted. Try again.') }
    setBusy(false)
  }
  const pin = async (m: Shown, on: boolean) => { setMenu(null); setErr(''); try { await api(`/api/messages/conversations/${conv.id}/messages`, { method: 'POST', json: { do: 'pin', messageId: m.id, on } }); await log.sync() } catch (e) { setErr(e instanceof Error ? e.message : 'That did not work. Try again.') } }
  useEffect(() => {
    if (menu == null) return
    const close = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !(e.target as Element).closest?.('.mx-menu, .mx-more')) { if (e instanceof KeyboardEvent) e.stopImmediatePropagation(); setMenu(null) } }
    window.addEventListener('pointerdown', close); window.addEventListener('keydown', close, true)
    return () => { window.removeEventListener('pointerdown', close); window.removeEventListener('keydown', close, true) }
  }, [menu])
  // Drag and drop anywhere on the chat. A folder can't be sent as it is.
  const canAttach = !conv.left && !(conv.type === 'direct' && blocked.includes(conv.members.find(m => m.id !== me.id)?.id ?? -1))
  const hasFiles = (e: React.DragEvent) => Array.from(e.dataTransfer.types).includes('Files')
  const onDrop = (e: React.DragEvent) => {
    if (!hasFiles(e)) return
    e.preventDefault(); setDragging(false)
    if (!canAttach) return
    const items = Array.from(e.dataTransfer.items).filter(i => i.kind === 'file')
    const folder = items.some(i => i.webkitGetAsEntry?.()?.isDirectory)
    attach(items.filter(i => !i.webkitGetAsEntry?.()?.isDirectory).map(i => i.getAsFile()).filter((f): f is File => !!f))
    if (folder) setErr('A folder can’t be sent. Make a ZIP of it and drop the ZIP.')
  }
  // A file dropped beside the chat would make the browser open it and leave the page.
  useEffect(() => {
    const stop = (e: DragEvent) => { if (e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')) e.preventDefault() }
    window.addEventListener('dragover', stop); window.addEventListener('drop', stop)
    return () => { window.removeEventListener('dragover', stop); window.removeEventListener('drop', stop); filesRef.current.forEach(f => { if (f.pic) URL.revokeObjectURL(f.pic) }) }
  }, [])
  const react = async (target: Shown, e: string) => {
    const mine = reactionsFor(target.id).find(r => r.e === e)?.mine ?? false
    try { await sendPayload({ t: 'react', target: target.id, e, on: !mine }, 'meta') } catch (er) { setErr(er instanceof Error ? er.message : 'Could not react.') }
  }
  const typing = () => {
    if (prefs.typing === false || Date.now() - typingSent.current < 3000 || conv.left) return
    typingSent.current = Date.now()
    void api(`/api/messages/conversations/${conv.id}/read`, { method: 'POST', json: { typing: true } }).catch(() => {})
  }

  // reactions: the latest on/off per person and emoji wins
  const reactions = useMemo(() => {
    const map = new Map<number, Map<string, Set<number>>>()
    for (const m of msgs) {
      if (m.kind !== 'meta' || m.payload?.t !== 'react') continue
      const p = m.payload
      const byE = map.get(p.target) ?? new Map<string, Set<number>>()
      const who = byE.get(p.e) ?? new Set<number>()
      if (p.on) who.add(m.sender); else who.delete(m.sender)
      byE.set(p.e, who); map.set(p.target, byE)
    }
    return map
  }, [msgs])
  // edits: the newest one by the person who wrote the message
  const edits = useMemo(() => {
    const by = new Map(msgs.map(m => [m.id, m])), out = new Map<number, string>()
    for (const m of msgs) if (m.payload?.t === 'edit' && by.get(m.payload.target)?.sender === m.sender && m.verified !== false) out.set(m.payload.target, m.payload.body)
    return out
  }, [msgs])
  const textOf = (m: Shown) => edits.get(m.id) ?? (m.payload?.t === 'text' ? m.payload.body : '')
  const reactionsFor = (id: number) => Array.from(reactions.get(id) ?? []).filter(([, who]) => who.size).map(([e, who]) => ({ e, n: who.size, mine: who.has(me.id) }))

  const term = q.trim().toLowerCase()
  const visible = msgs.filter(m => m.kind !== 'meta' && (!searching || !term || (m.payload?.t === 'text' && textOf(m).toLowerCase().includes(term)) || (m.payload?.t === 'file' && m.payload.file.name.toLowerCase().includes(term))))
  const quick = chat.emoji || '👍'
  const sendQuick = () => { say(quick); setReply(null) }
  const byId = new Map(msgs.map(m => [m.id, m]))
  const others = conv.members.filter(m => m.id !== me.id && m.active)
  const typers = others.filter(m => m.typing)
  const onlineNow = others.filter(m => m.online).length
  const suggest = at && conv.type === 'group' ? others.filter(m => m.name.toLowerCase().includes(at.q.toLowerCase())).slice(0, 6) : []
  const mention = (m: Member) => { if (!at) return; mentioned.current.set(m.name, m.id); const end = at.from + at.q.length + 1; setText(t => `${t.slice(0, at.from)}@${m.name} ${t.slice(end)}`); setAt(null); box.current?.focus() }
  const typed = (el: HTMLTextAreaElement) => { setText(el.value); typing(); if (conv.type !== 'group') return; const m = /(^|\s)@([^\s@]{0,20})$/.exec(el.value.slice(0, el.selectionStart)); setAt(m ? { from: el.selectionStart - m[2].length - 1, q: m[2] } : null) }
  const pinned = log.pins
  const arrived = new Set(leaving.length ? msgs.slice(-60).map(m => m.payload?.t === 'text' ? m.payload.n : undefined) : [])
  const typingNow = typers.length > 0
  useEffect(() => { const el = scroller.current; if (typingNow && el && stick.current) el.scrollTop = el.scrollHeight }, [typingNow])
  const myLast = [...visible].reverse().find(m => m.sender === me.id && m.kind === 'msg')
  const seenBy = myLast ? others.filter(o => o.lastReadId >= myLast.id) : []
  // Messenger-style seen heads: each person's photo sits under the newest message they have read (not under their
  // own message). People who turned seen ticks off send no read mark, so they never show here.
  const msgOnly = msgs.filter(m => m.kind === 'msg')
  const headsAt = new Map<number, Member[]>()
  for (const o of others) {
    if (!o.lastReadId) continue
    let at: Shown | undefined
    for (let i = msgOnly.length - 1; i >= 0; i--) if (msgOnly[i].id <= o.lastReadId) { at = msgOnly[i]; break }
    if (!at || at.sender === o.id) continue
    headsAt.set(at.id, [...(headsAt.get(at.id) ?? []), o])
  }
  const [seenOpen, setSeenOpen] = useState<number | null>(null)
  const otherId = conv.type === 'direct' ? conv.members.find(m => m.id !== me.id)?.id : undefined
  const isBlocked = otherId != null && blocked.includes(otherId)
  const nameOf = (id: number) => id === me.id ? 'You' : conv.members.find(m => m.id === id)?.name ?? 'Someone'
  const other = conv.members.find(m => m.id !== me.id)

  return <section className="mx-chat" style={chat.color ? colorVars(chat.color) : undefined}
    onDragEnter={e => { if (hasFiles(e) && canAttach) { e.preventDefault(); setDragging(true) } }} onDragOver={e => { if (hasFiles(e)) { e.preventDefault(); e.dataTransfer.dropEffect = canAttach ? 'copy' : 'none' } }}
    onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false) }} onDrop={onDrop}>
    {dragging && <div className="mx-drop"><span><UploadCloud size={34} /><strong>Drop to add</strong>{maxFile > 0 && <em>Up to {maxText} per file</em>}</span></div>}
    <header className="mx-chat-top">
      <button className="mx-icon mx-back" onClick={onBack} aria-label="Back"><ArrowLeft size={18} /></button>
      <Avatar name={title} url={conv.type === 'direct' ? other?.avatarUrl : null} photo={meta?.photo} group={conv.type === 'group'} />
      <div className="mx-chat-name">
        <strong>{title}</strong>
        <em>{typers.length ? `${typers.map(t => t.name).join(', ')} typing…`
          : conv.type === 'group' ? <>{conv.members.filter(m => m.active).length} people{onlineNow > 0 && <> · <i className="mx-dot" /> {onlineNow} online</>}</>
            : other?.online ? <><i className="mx-dot" /> Active now{other.status ? ` · ${other.status}` : ''}</>
              : other?.lastSeen ? <span title={full(other.lastSeen)}>{seenText(other.lastSeen, now)}{other.status ? ` · ${other.status}` : ''}</span> : other?.status ? other.status : <><Lock size={11} /> End-to-end encrypted</>}</em>
      </div>
      {!conv.left && (conv.type === 'group' ? others.length > 0 : !isBlocked && other?.fp) && <button className="mx-icon mx-call" disabled={inCall} onClick={onCall} title={inCall ? 'You are in a call' : conv.type === 'group' ? running ? 'Join the call' : 'Start a group call' : `Call ${other?.name}`} aria-label={conv.type === 'group' ? 'Group call' : `Call ${other?.name}`}><Phone size={18} /></button>}
      <button className={`mx-icon${searching ? ' on' : ''}`} onClick={() => { setSearching(v => !v); setQ('') }} title="Search in this chat"><Search size={18} /></button>
      <button className="mx-icon" onClick={openMedia} title="Photos, files and links of this chat" aria-label="Media center"><Images size={18} /></button>
      <button className="mx-icon" onClick={openInfo} title="Chat info"><Info size={18} /></button>
    </header>
    {running && <div className="mx-running"><Phone size={16} /><span><strong>Group call</strong> {running.people.length} {running.people.length === 1 ? 'person' : 'people'} in it: {running.people.slice(0, 3).map(id => nameOf(id).split(' ')[0]).join(', ')}</span><button className="btn primary sm" disabled={inCall} onClick={onCall}>Join</button></div>}
    {pinned.length > 0 && <div className="mx-pins"><PushPin size={15} />
      {pinsOpen ? <ul>{pinned.map(m => <li key={m.id}><button onClick={() => { setPinsOpen(false); void goTo(m.id) }}><strong>{nameOf(m.sender)}</strong> {m.payload ? edits.get(m.id) ?? previewOf(m.payload) : '🔒'}</button><button className="mx-icon" title="Unpin" aria-label="Unpin" onClick={() => void pin(m, false)}><X size={14} /></button></li>)}</ul>
        : <button className="mx-pin-one" onClick={() => pinned.length > 1 ? setPinsOpen(true) : void goTo(pinned[0].id)}><strong>{pinned.length > 1 ? `${pinned.length} pinned` : 'Pinned'}</strong> {pinned[0].payload ? edits.get(pinned[0].id) ?? previewOf(pinned[0].payload) : '🔒'}</button>}
      {pinsOpen && <button className="mx-icon" onClick={() => setPinsOpen(false)} title="Close"><X size={15} /></button>}
    </div>}
    {searching && <label className="mx-search mx-chat-search"><Search size={15} /><input autoFocus placeholder="Search in this chat" value={q} onChange={e => setQ(e.target.value)} />{term && <em>{visible.filter(m => m.kind === 'msg').length} found</em>}</label>}
    {conv.type === 'direct' && other && !other.fp && !conv.left && <div className="mx-waiting"><Lock size={14} /><span><strong>{other.name}</strong> hasn’t turned on ALPHA 12 yet. Your messages wait safely and open for them once they do.</span></div>}
    <div className="mx-scroll" ref={scroller} onScroll={e => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80 }}>
      {!log.ready && <div className="mx-empty"><Loader2 className="spin" size={20} /></div>}
      {log.error && !msgs.length && <p className="mx-err">{log.error}</p>}
      {more && <button className="mx-older" onClick={loadOlder}>Load older messages</button>}
      {visible.map((m, i) => {
        const prev = visible[i - 1]
        const newDay = !prev || new Date(prev.at).toDateString() !== new Date(m.at).toDateString()
        const dayLine = newDay ? <div className="mx-day"><span title={full(m.at)}>{dayTitle(m.at, now)}</span></div> : null
        if (m.kind === 'system') return <div key={m.id}>{dayLine}<div className="mx-sys" title={full(m.at)}>{nameOf(m.sender)} · {systemText(m.system, conv.members, me.id)}</div></div>
        const mine = m.sender === me.id
        const grouped = prev && prev.sender === m.sender && prev.kind === 'msg' && !newDay && new Date(m.at).getTime() - new Date(prev.at).getTime() < 5 * 60_000
        const p = m.payload
        const replied = p && (p.t === 'text' || p.t === 'file') && p.reply ? byId.get(p.reply) : undefined
        const deleted = m.system?.e === 'deleted', edited = edits.has(m.id), isPinned = pinned.some(x => x.id === m.id)
        const rx = reactionsFor(m.id)
        return <div key={m.id} data-id={m.id} className={flash === m.id ? 'mx-flash' : undefined}>
          {dayLine}
          <div className={`mx-msg${mine ? ' mine' : ''}${grouped ? ' grouped' : ''}`}>
            {!mine && conv.type === 'group' && !grouped && <span className="mx-who">{nameOf(m.sender)}</span>}
            <div className="mx-bubble-wrap">
              <div className="mx-bubble">
                {p && (p.t === 'text' || p.t === 'file') && p.fwd && <span className="mx-fwd-tag"><Forward size={12} /> Forwarded</span>}
                {replied && <div className="mx-quote" role="button" tabIndex={0} onClick={() => void goTo(replied.id)}><strong>{nameOf(replied.sender)}</strong><span>{replied.system?.e === 'deleted' ? 'Message deleted' : replied.payload ? edits.get(replied.id) ?? previewOf(replied.payload) : '🔒'}</span></div>}
                {deleted ? <span className="mx-gone">{mine ? 'You deleted this message' : 'This message was deleted'}</span> : m.error ? <span className="mx-locked"><Lock size={13} /> {mine ? 'This message can’t be opened on this device.' : `Waiting for the key from ${nameOf(m.sender)}. It arrives when they are online.`}</span>
                  : p?.t === 'text' ? <RichText body={textOf(m)} mentions={p.m} members={conv.members} />
                    : p?.t === 'file' ? p.file.voice ? <VoiceBubble engine={engine} file={p.file} /> : <FileBubble engine={engine} file={p.file} /> : null}
                <span className="mx-meta" title={full(m.at)}>{isPinned && <PushPin size={10} />}{edited && !deleted && <i>edited</i>}{m.verified === false && !m.error && <span title="The sender’s signature could not be checked"><ShieldAlert size={11} /></span>}{time(m.at)}{mine && m.id === myLast?.id && (seenBy.length ? <CheckCheck size={13} className="seen" /> : <Check size={13} />)}</span>
              </div>
              {!conv.left && !m.error && !deleted && <div className={`mx-hover${menu === m.id ? ' open' : ''}`}>
                {QUICK.map(e => <button key={e} onClick={() => react(m, e)}>{e}</button>)}
                <button title="Reply" onClick={() => { setEditing(null); setReply(m); box.current?.focus() }}><Reply size={14} /></button>
                <button className="mx-more" title="More" aria-label="More" aria-expanded={menu === m.id} onClick={() => setMenu(menu === m.id ? null : m.id)}><More size={16} /></button>
                {menu === m.id && <div className="mx-menu" role="menu">
                  {p?.t === 'text' && <button role="menuitem" onClick={() => { setMenu(null); void navigator.clipboard.writeText(textOf(m)).catch(() => setErr('Could not copy.')) }}><CopyIcon size={15} /> Copy</button>}
                  {mine && p?.t === 'text' && <button role="menuitem" onClick={() => startEdit(m)}><Pencil size={15} /> Edit</button>}
                  {p && (p.t === 'text' || p.t === 'file') && <button role="menuitem" onClick={() => { setMenu(null); forward(p.t === 'text' ? { ...p, body: textOf(m) } : p) }}><Forward size={15} /> Forward</button>}
                  <button role="menuitem" onClick={() => void pin(m, !isPinned)}><PushPin size={15} /> {isPinned ? 'Unpin' : 'Pin'}</button>
                  {mine && <button role="menuitem" className="mx-danger" onClick={() => { setMenu(null); setRemoving(m) }}><Trash size={15} /> Delete for everyone</button>}
                </div>}
              </div>}
            </div>
            {rx.length > 0 && <div className="mx-rx">{rx.map(r => <button key={r.e} className={r.mine ? 'mine' : ''} onClick={() => react(m, r.e)}>{r.e}{r.n > 1 ? ` ${r.n}` : ''}</button>)}</div>}
            {headsAt.has(m.id) ? <button className="mx-heads" onClick={() => setSeenOpen(seenOpen === m.id ? null : m.id)} title={`Seen by ${headsAt.get(m.id)!.map(h => h.name).join(', ')}`}>
              {headsAt.get(m.id)!.slice(0, 6).map(h => <Avatar key={h.id} name={h.name} url={h.avatarUrl} small />)}
              {headsAt.get(m.id)!.length > 6 && <em>+{headsAt.get(m.id)!.length - 6}</em>}
            </button> : mine && m.id === myLast?.id && !seenBy.length && <span className="mx-seen">Sent</span>}
            {seenOpen === m.id && headsAt.has(m.id) && <div className="mx-seen-list"><strong>Seen by {headsAt.get(m.id)!.length}</strong>{headsAt.get(m.id)!.map(h => <span key={h.id}><Avatar name={h.name} url={h.avatarUrl} small />{h.name}</span>)}</div>}
          </div>
        </div>
      })}
      {!searching && leaving.filter(l => !arrived.has(l.n)).map(l => <div key={l.n} className="mx-msg mine"><div className="mx-bubble-wrap"><div className={`mx-bubble mx-leaving${l.err ? ' bad' : ''}`}><RichText body={l.payload.body} mentions={l.payload.m} members={conv.members} /><span className="mx-meta">{time(l.at)}<ClockIcon size={11} /></span></div></div>
        {l.err && <span className="mx-unsent">{l.err} <button className="mx-link" onClick={() => { patchLeaving(x => x.map(y => ({ ...y, err: undefined }))); void flush() }}>Try again</button> <button className="mx-link" onClick={() => patchLeaving(x => x.filter(y => y.n !== l.n))}>Remove</button></span>}</div>)}
      {typers.length > 0 && !searching && <div className="mx-typing-row" aria-live="polite">
        <span className="mx-typing-avs">{typers.slice(0, 3).map(t => <Avatar key={t.id} name={t.name} url={t.avatarUrl} small />)}</span>
        <span className="mx-typing-bubble" title={`${typers.map(t => t.name).join(', ')} typing`}><i /><i /><i /></span>
        {conv.type === 'group' && <em>{typers.length === 1 ? `${typers[0].name} is typing…` : `${typers.length} people are typing…`}</em>}
      </div>}
    </div>
    {conv.left ? <div className="mx-closed">You’re no longer in this group. You can still read the messages from before.</div>
      : isBlocked ? <div className="mx-closed">You blocked this person. Unblock them in chat info to send messages.</div>
        : <footer className="mx-compose">
          {err && <p className="mx-err">{err} <button className="mx-link" onClick={() => setErr('')}>Hide</button></p>}
          {editing && <div className="mx-replying"><Pencil size={14} /><span>Editing your message</span><button className="mx-icon" onClick={stopEdit} aria-label="Stop editing"><X size={14} /></button></div>}
          {suggest.length > 0 && <div className="mx-suggest">{suggest.map((m, i) => <button key={m.id} className={i === 0 ? 'on' : ''} onClick={() => mention(m)}><Avatar name={m.name} url={m.avatarUrl} small /> {m.name}</button>)}</div>}
          {reply && <div className="mx-replying"><Reply size={14} /><span>Replying to <strong>{nameOf(reply.sender)}</strong>: {reply.payload ? previewOf(reply.payload as Payload) : ''}</span><button className="mx-icon" onClick={() => setReply(null)}><X size={14} /></button></div>}
          {files.length > 0 && <ul className="mx-files">{files.map(f => <li key={f.id} className={f.err ? 'bad' : ''}>
            {f.pic ? <img src={f.pic} alt="" /> : <span className="mx-file-ic"><FileIcon size={20} /></span>}
            <span className="mx-file-tx"><strong title={f.file.name}>{f.file.name}</strong><em>{f.err ?? (f.state === 'sending' ? `Sending… ${Math.round(f.pct)}%` : f.state === 'queued' ? 'Waiting…' : sizeText(f.file.size))}</em>{f.state === 'sending' && <i style={{ width: `${f.pct}%` }} />}</span>
            {f.state !== 'sending' && <button className="mx-icon" onClick={() => detach(f.id)} aria-label={`Remove ${f.file.name}`}><X size={15} /></button>}
          </li>)}</ul>}
          {emoji && <div className="mx-emoji">{EMOJI.map(e => <button key={e} onClick={() => setText(t => t + e)}>{e}</button>)}</div>}
          {recording ? <VoiceRecorder onDone={sendVoice} onCancel={() => setRecording(false)} onError={t => { setRecording(false); setErr(t) }} /> : <div className="mx-compose-row">
            <button className="mx-icon" title="Emoji" onClick={() => setEmoji(v => !v)}><Smile size={20} /></button>
            <button className="mx-icon" title={maxFile ? `Add files (up to ${maxText} each)` : 'Add files'} onClick={() => fileInput.current?.click()}><Paperclip size={20} /></button>
            <input ref={fileInput} type="file" multiple hidden onChange={e => { const l = Array.from(e.target.files ?? []); e.target.value = ''; attach(l) }} />
            <textarea ref={box} rows={1} placeholder="Write a message" value={text} maxLength={20000} onChange={e => typed(e.target)} onKeyDown={e => { if (suggest.length && (e.key === 'Enter' || e.key === 'Tab')) { e.preventDefault(); mention(suggest[0]) } else if (e.key === 'Escape' && (at || editing)) { e.stopPropagation(); if (at) setAt(null); else stopEdit() } else if (e.key === 'Enter' && !e.shiftKey && prefs.enter !== false) { e.preventDefault(); void submit() } }} onPaste={e => { const l = Array.from(e.clipboardData.files ?? []); if (l.length) { e.preventDefault(); attach(l) } }} />
            {!text.trim() && !editing && !files.some(f => f.state === 'ready') && typeof MediaRecorder !== 'undefined' && <button className="mx-icon" title="Record a voice message" aria-label="Record a voice message" onClick={() => setRecording(true)}><MicFill size={20} /></button>}
            {text.trim() || busy || editing || files.some(f => f.state === 'ready')
              ? <button className="mx-send" disabled={busy} onClick={submit} aria-label="Send">{busy ? <Loader2 className="spin" size={18} /> : <Send size={18} />}</button>
              : <button className="mx-quick" onClick={sendQuick} title={`Send ${quick}`} aria-label={`Send ${quick}`}>{quick === '👍' ? <ThumbsUp size={26} /> : quick}</button>}
          </div>}
          {maxFile > 0 && <p className="mx-max">Files up to {maxText}. Drop them here or press the clip.</p>}
        </footer>}
    {removing && <Modal title="Delete for everyone?" onClose={() => setRemoving(null)}>
      <p>It disappears from everyone’s chat and can’t be brought back.{removing.payload?.t === 'file' ? ' The file is deleted too, unless it was forwarded to another chat.' : ''}</p>
      <div className="mx-two"><button className="btn ghost" onClick={() => setRemoving(null)}>Keep it</button><button className="btn mx-del" disabled={busy} onClick={() => void remove(removing)}>{busy ? <Loader2 className="spin" size={15} /> : <Trash size={15} />} Delete</button></div>
    </Modal>}
  </section>
}

function FileBubble({ engine, file }: { engine: Engine; file: FileInfo }) {
  const [url, setUrl] = useState<string | null>(null)
  const [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const image = isPicture(file)
  const [pct, setPct] = useState<number | null>(null)
  useEffect(() => {
    if (!image) return
    let stop = false
    fileUrl(engine, file).then(u => { if (!stop) setUrl(u) }).catch(() => { if (!stop) setErr('This picture can’t be opened. It may have been deleted.') })
    return () => { stop = true }
  }, [engine, file, image])
  const save = async () => {
    setBusy(true); setErr('')
    try { await saveFile(engine, file, setPct) } catch (e) { setErr(e instanceof Error ? e.message : 'Could not download the file.') }
    setPct(null)
    setBusy(false)
  }
  return <div className="mx-file">
    {image && (url ? <img src={url} alt={file.name} onClick={save} /> : !err && <div className="mx-img-wait"><Loader2 className="spin" size={18} /></div>)}
    <div className="mx-file-row">
      <FileText size={18} />
      <span><strong>{file.name}</strong><em>{size(file.size)}</em></span>
      <button className="mx-icon" onClick={save} disabled={busy} title="Download">{busy ? <Loader2 className="spin" size={16} /> : <Download size={16} />}</button>
    </div>
    {pct != null && busy && <em className="mx-hint">Downloading and decrypting… {Math.round(pct)}%</em>}
    {err && <em className="mx-err">{err}</em>}
  </div>
}

// ---------- dialogs ----------
// Group photos: cropped to a centred square (shown as a circle), 320px, WebP so a logo keeps its transparent parts.
async function resizePhoto(file: File): Promise<string> {
  const img = await createImageBitmap(file)
  const side = Math.min(img.width, img.height), out = Math.min(320, side)
  const c = document.createElement('canvas'); c.width = out; c.height = out
  c.getContext('2d')!.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, out, out)
  const webp = c.toDataURL('image/webp', 0.88)
  return webp.startsWith('data:image/webp') ? webp : c.toDataURL('image/png')
}

function PeoplePicker({ engine, title, group, exclude = [], onClose, onPick }: { engine: Engine; title: string; group?: boolean; exclude?: number[]; onClose: () => void; onPick: (people: Member[], name?: string, photo?: string) => Promise<void> }) {
  const [q, setQ] = useState(''), [found, setFound] = useState<Member[]>([]), [picked, setPicked] = useState<Member[]>([])
  const [all, setAll] = useState<Member[] | null>(null)
  const excludeKey = exclude.join(',')
  const [name, setName] = useState(''), [photo, setPhoto] = useState<string | undefined>()
  const [busy, setBusy] = useState(false), [err, setErr] = useState('')
  // everyone on the site is a friend: show them straight away; a group needs people who have turned ALPHA 12 on
  useEffect(() => {
    // once per dialog: `exclude` is a new array on every render, so it must not be a dependency (that looped)
    const skip = new Set(excludeKey ? excludeKey.split(',').map(Number) : [])
    api<{ friends: Friend[] }>('/api/messages/friends').then(r => setAll(r.friends.filter(f => !skip.has(f.id) && !f.removed).map(f => ({ ...f, role: 'member', active: true, lastReadId: 0, typing: false })))).catch(e => setErr(e instanceof Error ? e.message : 'Could not load your friends.'))
  }, [excludeKey, group])
  useEffect(() => {
    if (!q.includes('@') || q.trim().length < 5) { setFound([]); return }
    const t = setTimeout(async () => {
      try {
        const r = await api<{ users: { id: number; name: string; avatarUrl: string | null; fp: string; pub: PublicKeys }[] }>(`/api/messages/users?q=${encodeURIComponent(q)}`)
        const skip = new Set(excludeKey ? excludeKey.split(',').map(Number) : [])
        setFound(r.users.filter(u => !skip.has(u.id)).map(u => ({ ...u, role: 'member', active: true, lastReadId: 0, typing: false })))
      } catch (e) { setErr(e instanceof Error ? e.message : 'Search failed.') }
    }, 250)
    return () => clearTimeout(t)
  }, [q, excludeKey])
  const term = q.trim().toLowerCase()
  const shown = q.includes('@') ? found : (all ?? []).filter(m => !term || m.name.toLowerCase().includes(term))
  const go = async (people: Member[]) => {
    setBusy(true); setErr('')
    try { await onPick(people, name.trim(), photo) } catch (e) { setErr(e instanceof Error ? e.message : 'That did not work.'); setBusy(false) }
  }
  const showName = group && !exclude.length
  return <Modal title={title} onClose={onClose}>
    {showName && <div className="mx-group-head">
      <label className="mx-photo">{photo ? <img src={photo} alt="" /> : <Users size={20} />}<input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={async e => { const f = e.target.files?.[0]; if (f) setPhoto(await resizePhoto(f)) }} /></label>
      <input placeholder="Group name" maxLength={80} value={name} onChange={e => setName(e.target.value)} />
    </div>}
    <label className="mx-search"><Search size={15} /><input autoFocus placeholder="Search by name, or type a full email" value={q} onChange={e => setQ(e.target.value)} /></label>
    {group && <p className="mx-hint">Pick as many as you like. People who haven't turned on ALPHA 12 yet read the group once they set their PIN.</p>}
    {group && picked.length > 0 && <div className="mx-chips">{picked.map(p => <button key={p.id} onClick={() => setPicked(x => x.filter(y => y.id !== p.id))}>{p.name} <X size={12} /></button>)}</div>}
    {group && !q.includes('@') && shown.length > 1 && <button className="mx-select-all" onClick={() => setPicked(x => shown.every(u => x.some(y => y.id === u.id)) ? x.filter(y => !shown.some(u => u.id === y.id)) : [...x, ...shown.filter(u => !x.some(y => y.id === u.id))])}>{shown.every(u => picked.some(y => y.id === u.id)) ? 'Clear all' : `Select all (${shown.length})`}</button>}
    <div className="mx-people">
      {!all && !q.includes('@') && <div className="mx-empty"><Loader2 className="spin" size={18} /></div>}
      {shown.map(u => <button key={u.id} className="mx-person" disabled={busy} onClick={() => group ? setPicked(x => x.some(y => y.id === u.id) ? x.filter(y => y.id !== u.id) : [...x, u]) : void go([u])}>
        <Avatar name={u.name} url={u.avatarUrl} /><span>{u.name}{!u.fp && <em className="mx-person-note">not on ALPHA 12 yet</em>}</span>{group && picked.some(p => p.id === u.id) && <Check size={16} />}
      </button>)}
      {(all || q.includes('@')) && term.length >= 2 && !shown.length && <p className="mx-hint">Nobody found.</p>}
    </div>
    {err && <p className="mx-err">{err}</p>}
    {group && <button className="btn primary" disabled={busy || !picked.length || (showName && !name.trim())} onClick={() => go(picked)}>{busy ? <Loader2 className="spin" size={16} /> : exclude.length ? 'Add to group' : 'Create group'}</button>}
  </Modal>
}

function InfoPanel({ engine, conv, meta, blocked, keys, refresh, onClose, onReport, onLeft, chat, saveChat, onPeople, onMedia }: { engine: Engine; conv: Conv; meta: GroupMeta | null; blocked: number[]; keys: NonNullable<Keys>; refresh: () => Promise<void>; onClose: () => void; onReport: () => void; onLeft: () => void; chat: ChatPrefs; saveChat: (c: ChatPrefs) => Promise<unknown>; onPeople: () => Promise<void>; onMedia: () => void }) {
  const me = engine.me
  const [nick, setNick] = useState(chat.nickname ?? '')
  const [open, setOpen] = useState<string | null>('chat')
  const [codes, setCodes] = useState<Record<number, string>>({})
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState(meta?.name ?? '')
  const [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const admin = conv.type === 'group' && conv.myRole === 'admin' && !conv.left
  const other = conv.type === 'direct' ? conv.members.find(m => m.id !== me.id) : undefined
  const isBlocked = other ? blocked.includes(other.id) : false
  useEffect(() => {
    void (async () => {
      const out: Record<number, string> = {}
      for (const m of conv.members) if (m.id !== me.id && m.pub) out[m.id] = await safetyCode({ id: me.id, pub: keys.pub }, { id: m.id, pub: m.pub })
      setCodes(out)
    })()
  }, [conv.members, me.id, keys.pub])
  const act = async (fn: () => Promise<unknown>) => { setBusy(true); setErr(''); try { await fn(); await refresh() } catch (e) { setErr(e instanceof Error ? e.message : 'That did not work.') } setBusy(false) }
  const remove = (id: number) => act(async () => { await api(`/api/messages/conversations/${conv.id}/members?user=${id}`, { method: 'DELETE' }); if (id !== me.id) await engine.rotate(conv.id, meta ?? undefined).catch(() => {}) })
  const [showCode, setShowCode] = useState<number | null>(null)
  if (adding) return <PeoplePicker engine={engine} title="Add people" group exclude={conv.members.filter(m => m.active).map(m => m.id)} onClose={() => setAdding(false)} onPick={async people => {
    await api(`/api/messages/conversations/${conv.id}/members`, { method: 'POST', json: { userIds: people.map(p => p.id) } })
    await engine.rotate(conv.id, meta ?? undefined).catch(() => {})
    await refresh(); setAdding(false)
  }} />
  return <Modal title={conv.type === 'group' ? 'Group info' : 'Chat info'} onClose={onClose}>
    <div className="mx-info-head">
      <Avatar name={conv.type === 'group' ? meta?.name ?? 'Group' : other?.name ?? ''} url={other?.avatarUrl} photo={meta?.photo} group={conv.type === 'group'} />
      <strong>{conv.type === 'group' ? meta?.name ?? 'Encrypted group' : other?.name}</strong>
      <em><Lock size={12} /> End-to-end encrypted</em>
      {other?.status && <span className="mx-info-status">{other.status}</span>}
    </div>
    <Section icon={<Palette size={16} />} title="Customise chat" open={open === 'chat'} onToggle={() => setOpen(open === 'chat' ? null : 'chat')}>
      {other && <div className="mx-inline">
        <input placeholder={`Nickname for ${other.name}`} maxLength={40} value={nick} onChange={e => setNick(e.target.value)} />
        <button className="btn ghost sm" disabled={nick === (chat.nickname ?? '')} onClick={() => void saveChat({ nickname: nick })}>Save</button>
      </div>}
      {other && <p className="mx-hint">Only you see this nickname.</p>}
      <p className="mx-label">Chat colour</p>
      <div className="mx-swatches">
        <button className={`mx-swatch none${!chat.color ? ' on' : ''}`} title="Same as my theme" onClick={() => void saveChat({ color: '' })}>Aa</button>
        {Object.entries(COLORS).map(([k, [a, b]]) => <button key={k} className={`mx-swatch${chat.color === k ? ' on' : ''}`} title={k} style={{ background: `linear-gradient(135deg, ${a}, ${b})` }} onClick={() => void saveChat({ color: k })} />)}
      </div>
      <p className="mx-label">Quick reaction</p>
      <div className="mx-emoji-pick">{QUICK_EMOJI.map(e => <button key={e} className={(chat.emoji || '👍') === e ? 'on' : ''} onClick={() => void saveChat({ emoji: e })}>{e}</button>)}</div>
    </Section>
    <Section icon={<Bell size={16} />} title="Chat options" open={open === 'opts'} onToggle={() => setOpen(open === 'opts' ? null : 'opts')}>
      <Toggle on={!!chat.muted} label="Mute this chat" hint="No sound or notification for it" onChange={v => void saveChat({ muted: v })} />
      <Toggle on={!!chat.pinned} label="Pin to the top" onChange={v => void saveChat({ pinned: v })} />
      <Toggle on={!!chat.archived} label="Archive" hint="Moves it to Archived chats. Nothing is deleted." onChange={v => void saveChat({ archived: v })} />
    </Section>
    <button className="mx-media-link" onClick={onMedia}><Images size={17} /><strong>Photos, files and links</strong><ChevronDown size={16} /></button>
    {admin && <div className="mx-group-head">
      <label className="mx-photo" title="Change group photo">{meta?.photo ? <img src={meta.photo} alt="" /> : <Users size={20} />}<input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) { const photo = await resizePhoto(f); await act(() => engine.setMeta(conv, { name: meta?.name ?? name, photo })) } }} /></label>
      <input value={name} maxLength={80} onChange={e => setName(e.target.value)} />
      <button className="btn ghost" disabled={busy || !name.trim() || name === meta?.name} onClick={() => act(() => engine.setMeta(conv, { name: name.trim(), photo: meta?.photo }))}>Save</button>
    </div>}
    {admin && <label className="btn ghost mx-photo-btn"><Camera size={16} /> {meta?.photo ? 'Change group photo' : 'Add group photo'}<input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) { const photo = await resizePhoto(f); await act(() => engine.setMeta(conv, { name: meta?.name ?? name, photo })) } }} /></label>}
    {conv.type === 'group' && <>
      <h3 className="mx-h3">People</h3>
      <div className="mx-people">
        {conv.members.filter(m => m.active).map(m => <div key={m.id} className="mx-person">
          <Avatar name={m.name} url={m.avatarUrl} /><span>{m.id === me.id ? 'You' : m.name}{m.role === 'admin' && <i> admin</i>}</span>
          {m.id !== me.id && <button className="mx-icon" title="Safety code" onClick={() => setShowCode(showCode === m.id ? null : m.id)}><Shield size={15} /></button>}
          {admin && m.id !== me.id && <button className="mx-icon" title="Remove" disabled={busy} onClick={() => remove(m.id)}><UserMinus size={15} /></button>}
        </div>)}
      </div>
      {showCode != null && codes[showCode] && <div className="mx-code"><p>Safety code with {conv.members.find(m => m.id === showCode)?.name}</p><code>{codes[showCode]}</code><p className="mx-hint">If it shows the same digits on their phone, nobody swapped your keys.</p></div>}
      {admin && <button className="btn ghost" onClick={() => setAdding(true)}><UserPlus size={16} /> Add people</button>}
      {!conv.left && <button className="btn ghost mx-danger" disabled={busy} onClick={() => { if (confirm('Leave this group? You keep the messages from before.')) void remove(me.id).then(onLeft) }}><LogOut size={16} /> Leave group</button>}
      <p className="mx-hint">New people read messages from when they join. When someone leaves or is removed, the chat gets a new key, so they can’t read anything new.</p>
    </>}
    {other && <>
      {codes[other.id] && <div className="mx-code"><p>Safety code</p><code>{codes[other.id]}</code><p className="mx-hint">Compare it with {other.name} in person or on a call. The same digits mean nobody swapped your keys. It changes if one of you starts fresh with a new Chat PIN.</p></div>}
      <button className="btn ghost" disabled={busy} onClick={() => act(async () => { await api('/api/messages/blocks', { method: 'POST', json: { userId: other.id, block: !isBlocked } }); await onPeople() })}>{isBlocked ? 'Unblock' : 'Block'} {other.name}</button>
      <button className="btn ghost" disabled={busy} onClick={() => { if (confirm(`Unfriend ${other.name}? You can add them back any time from the bottom of your list.`)) void act(async () => { await api('/api/messages/friends', { method: 'POST', json: { userId: other.id, friend: false } }); await onPeople() }) }}><UserX size={16} /> Unfriend</button>
    </>}
    <button className="btn ghost mx-danger" onClick={onReport}><Flag size={16} /> Report</button>
    {err && <p className="mx-err">{err}</p>}
  </Modal>
}

function ReportDialog({ engine, conv, onClose }: { engine: Engine; conv: Conv; onClose: () => void }) {
  const me = engine.me
  const [msgs, setMsgs] = useState<Shown[]>([])
  const [pick, setPick] = useState<Set<number>>(new Set())
  const [reason, setReason] = useState(''), [user, setUser] = useState<number | null>(conv.type === 'direct' ? conv.members.find(m => m.id !== me.id)?.id ?? null : null)
  const [done, setDone] = useState(false), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => {
    void (async () => {
      const r = await api<{ messages: Shown[]; wraps: Record<string, never> }>(`/api/messages/conversations/${conv.id}/messages`)
      await engine.learnWraps(conv.id, r.wraps)
      const all = await Promise.all(r.messages.filter(m => m.kind === 'msg' && m.sender !== me.id).map(m => engine.decrypt(conv.id, m)))
      setMsgs(all.filter(m => m.payload).slice(-25))
    })().catch(() => {})
  }, [engine, conv.id, me.id])
  const name = (id: number) => conv.members.find(m => m.id === id)?.name ?? 'Someone'
  const send = async () => {
    setBusy(true); setErr('')
    try {
      const shared = msgs.filter(m => pick.has(m.id)).map(m => ({ id: m.id, sender: name(m.sender), at: m.at, text: m.payload ? previewOf(m.payload as Payload) : '' }))
      await api('/api/messages/reports', { method: 'POST', json: { reason, userId: user, convId: conv.id, shared } })
      setDone(true)
    } catch (e) { setErr(e instanceof Error ? e.message : 'Not sent.') }
    setBusy(false)
  }
  if (done) return <Modal title="Report sent" onClose={onClose}><p>Thanks. The admin will look at it. You can also block this person in chat info.</p></Modal>
  return <Modal title="Report" onClose={onClose}>
    <p className="mx-hint">The admin can’t read your chats. Only the messages you tick below are sent with the report, as plain text.</p>
    {conv.type === 'group' && <label className="mx-field">Who are you reporting?<select value={user ?? ''} onChange={e => setUser(e.target.value ? Number(e.target.value) : null)}><option value="">The whole group</option>{conv.members.filter(m => m.id !== me.id).map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>}
    <label className="mx-field">What happened?<textarea rows={3} maxLength={1000} value={reason} onChange={e => setReason(e.target.value)} /></label>
    <div className="mx-report-list">
      {msgs.map(m => <label key={m.id} className="mx-check"><input type="checkbox" checked={pick.has(m.id)} onChange={e => setPick(s => { const n = new Set(s); if (e.target.checked) n.add(m.id); else n.delete(m.id); return n })} /><span><strong>{name(m.sender)}:</strong> {previewOf(m.payload as Payload)}</span></label>)}
      {!msgs.length && <p className="mx-hint">No messages from others to attach.</p>}
    </div>
    {err && <p className="mx-err">{err}</p>}
    <button className="btn primary" disabled={busy || !reason.trim()} onClick={send}>Send report{pick.size ? ` with ${pick.size} message${pick.size > 1 ? 's' : ''}` : ''}</button>
  </Modal>
}

function Settings({ engine, keys, onClose, onLock, pf, savePref, blocked, refresh }: { engine: Engine; keys: NonNullable<Keys>; onClose: () => void; onLock: () => void; pf: PrefsState; savePref: (p: Prefs) => Promise<unknown>; blocked: number[]; refresh: () => Promise<void> }) {
  const me = engine.me
  const p = pf.prefs
  const [open, setOpen] = useState<string | null>('profile')
  const [status, setStatus] = useState(p.status ?? '')
  const [people, setPeople] = useState<Friend[]>([])
  const [theme, setTheme] = useState(() => typeof document !== 'undefined' && document.documentElement.dataset.theme === 'light' ? 'light' : 'dark')
  useEffect(() => { if (open === 'blocked' || open === 'profile') void api<{ friends: Friend[] }>('/api/messages/friends').then(r => setPeople(r.friends)).catch(() => {}) }, [open])
  const sec = (id: string) => ({ open: open === id, onToggle: () => setOpen(open === id ? null : id) })
  const setThemeEverywhere = (t: 'light' | 'dark') => {
    setTheme(t)
    for (const w of [window, window.parent]) {
      try { w.localStorage.setItem('jb-theme', t); if (t === 'light') w.document.documentElement.dataset.theme = 'light'; else delete w.document.documentElement.dataset.theme } catch { /* another page */ }
    }
  }

  const [k, setK] = useState(keys)
  const [msg, setMsg] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  const [pin, setPin] = useState(''), [code, setCode] = useState('')
  const [perm, setPerm] = useState(typeof Notification !== 'undefined' ? Notification.permission : 'denied')
  const entries = k.backup.v === 2 ? k.backup.entries : []
  const passkeys = entries.filter(e => e.kind === 'passkey').length, hasRecovery = entries.some(e => e.kind === 'recovery')
  // Changing unlock methods needs this device's copy of the keys (kept sealed with a key of this device).
  const withPriv = async (fn: (priv: { ecdh: JsonWebKey; ecdsa: JsonWebKey }) => Promise<void>, done: string) => {
    setBusy(true); setErr(''); setMsg('')
    try {
      const priv = await loadDevicePriv(me.id)
      if (!priv) throw new Error('Lock ALPHA 12 on this device and open it again, then you can change how it opens.')
      await fn(priv)
      const r = await api<{ keys: NonNullable<Keys> }>('/api/messages/me')
      setK(r.keys); Object.assign(keys, r.keys); setMsg(done)
    } catch (e) { setErr(errText(e, 'That was cancelled.')) }
    setBusy(false)
  }
  const saveEntries = (next: Entry[]) => api('/api/messages/me', { method: 'POST', json: { pub: k.pub, fp: k.fp, backup: { v: 2, entries: next }, changePin: true } })
  const addPk = () => withPriv(async priv => { const e = await addPasskey(priv, me); await saveEntries([...entries, e]) }, 'Fingerprint or face is set up for this device.')
  const setPin4 = () => withPriv(async priv => {
    const p = pin4Problem(pin); if (p) throw new Error(p)
    await api('/api/messages/pin4', { method: 'POST', json: { action: 'set', fp: k.fp, ...(await makePin4(priv, pin)) } }); setPin('')
  }, 'Your PIN is set.')
  const makeRecovery = () => withPriv(async priv => {
    const c = newRecoveryKey(); const e = await addRecovery(priv, c)
    await saveEntries([...entries.filter(x => x.kind !== 'recovery'), e]); setCode(c)
  }, 'Save this recovery key somewhere safe. It is shown only now.')
  return <Modal title="Settings" onClose={onClose}>
    <Section icon={<User size={16} />} title="Profile" {...sec('profile')}>
      <div className="mx-profile">
        <Avatar name={me.name} />
        <div><strong>{me.name}</strong><em>Your name and photo come from your BAPPI account.</em></div>
      </div>
      <a className="btn ghost sm" href="/profile" target="_top">Change name or photo</a>
      <p className="mx-label">Status</p>
      <div className="mx-inline">
        <input placeholder="Say something about you, like “At work 🧑‍💻”" maxLength={80} value={status} onChange={e => setStatus(e.target.value)} />
        <button className="btn ghost sm" disabled={status === (p.status ?? '')} onClick={() => void savePref({ status })}>Save</button>
      </div>
      <p className="mx-hint">Friends see it under your name.</p>
    </Section>
    <Section icon={<Volume2 size={16} />} title="Notifications and sounds" {...sec('notify')}>
      <Toggle on={p.sound !== false} label="Message sound" hint="A soft chime when a message comes in" onChange={v => { void savePref({ sound: v }); if (v) chime() }} />
      <Toggle on={p.notify !== false} label="Browser notifications" hint="Shows who wrote, never the message" onChange={v => void savePref({ notify: v })} />
      {p.notify !== false && <button className="btn ghost sm" disabled={perm !== 'default'} onClick={async () => { if (CHAT_ORIGIN && window.parent !== window) { window.parent.postMessage({ type: 'alpha12:push' }, parentOrigin()); return } await turnOnPush(); setPerm(Notification.permission) }}><Bell size={14} /> {perm === 'granted' ? 'On for this PC, also when the site is closed' : perm === 'denied' ? 'Blocked in this browser’s settings' : 'Turn on for this PC'}</button>}
      <p className="mx-hint">To mute one chat, open it and tap the info button.</p>
    </Section>
    <Section icon={<Shield size={16} />} title="Privacy" {...sec('privacy')}>
      <Toggle on={p.receipts !== false} label="Seen ticks" hint="When off, others don’t see when you read" onChange={v => void savePref({ receipts: v })} />
      <Toggle on={p.online !== false} label="Show when I’m online" hint="When off, nobody sees you as online" onChange={v => void savePref({ online: v })} />
      <Toggle on={p.typing !== false} label="Typing indicator" hint="When off, others don’t see “typing…”" onChange={v => void savePref({ typing: v })} />
      <Toggle on={p.enter !== false} label="Enter sends the message" hint="Off: Enter makes a new line" onChange={v => void savePref({ enter: v })} />
    </Section>
    <Section icon={<Palette size={16} />} title="Look" {...sec('look')}>
      <p className="mx-label">Theme</p>
      <div className="mx-seg"><button className={theme === 'dark' ? 'on' : ''} onClick={() => setThemeEverywhere('dark')}>Dark</button><button className={theme === 'light' ? 'on' : ''} onClick={() => setThemeEverywhere('light')}>Light</button></div>
      <p className="mx-label">Bubble colour</p>
      <div className="mx-swatches">{Object.entries(COLORS).map(([k, [a, b]]) => <button key={k} className={`mx-swatch${(p.color ?? 'purple') === k ? ' on' : ''}`} title={k} style={{ background: `linear-gradient(135deg, ${a}, ${b})` }} onClick={() => void savePref({ color: k })} />)}</div>
      <p className="mx-label">Text size</p>
      <div className="mx-seg">{(['s', 'm', 'l'] as const).map(f => <button key={f} className={(p.font ?? 'm') === f ? 'on' : ''} onClick={() => void savePref({ font: f })}>{f === 's' ? 'Small' : f === 'm' ? 'Normal' : 'Large'}</button>)}</div>
    </Section>
    <Section icon={<MessageSquarePlus size={16} />} title="Chat popup" {...sec('popup')}>
      <Toggle on={p.popup !== false} label="Open when I come to the site" hint="Off: it waits as a round button" onChange={v => void savePref({ popup: v })} />
      <p className="mx-label">Corner</p>
      <div className="mx-seg"><button className={p.side === 'left' ? 'on' : ''} onClick={() => void savePref({ side: 'left' })}>Bottom left</button><button className={p.side !== 'left' ? 'on' : ''} onClick={() => void savePref({ side: 'right' })}>Bottom right</button></div>
      <p className="mx-hint">Takes effect on the next page you open.</p>
    </Section>
    <Section icon={<Ban size={16} />} title={`Blocked people${blocked.length ? ` (${blocked.length})` : ''}`} {...sec('blocked')}>
      {!blocked.length ? <p className="mx-hint">You haven’t blocked anyone.</p>
        : blocked.map(id => { const f = people.find(x => x.id === id); return <div key={id} className="mx-person">
          <Avatar name={f?.name ?? '?'} url={f?.avatarUrl} /><span>{f?.name ?? 'Someone'}</span>
          <button className="btn ghost sm" onClick={async () => { await api('/api/messages/blocks', { method: 'POST', json: { userId: id, block: false } }); await refresh() }}>Unblock</button>
        </div> })}
    </Section>
    <Section icon={<Archive size={16} />} title="Storage" {...sec('storage')}>
      <div className="mx-stats"><div><b>{pf.storage.files}</b><em>files sent</em></div><div><b>{size(pf.storage.bytes)}</b><em>in total</em></div></div>
      <p className="mx-hint">Files are stored encrypted. To see the files in a chat, open it and tap the info button, then Shared files.</p>
    </Section>
    <Section icon={<Lock size={16} />} title="Security" {...sec('security')}>
    <div className="mx-code"><p>Your key fingerprint</p><code>{engine.fp.match(/.{1,4}/g)?.join(' ')}</code></div>
    <ul className="mx-facts">
      <li>Messages, files, emoji, reactions, group names and photos are encrypted in your browser before they are sent.</li>
      <li>The admin can’t read your chats. If someone bothers you, use Report and choose what to share.</li>
      <li>The server can see who talks to whom and when, but never what.</li>
      <li>Your keys stay on this device after you log out or turn the PC off. You can delete your own messages for everyone.</li>
    </ul>
    <h3 className="mx-h3">How your chats open on another device</h3>
    {passkeysPossible() && <button className="btn ghost" disabled={busy} onClick={addPk}><Fingerprint size={16} /> {passkeys ? 'Add fingerprint or face on this device too' : 'Use fingerprint, face or Windows Hello'}</button>}
    {passkeys > 0 && <p className="mx-hint">{passkeys} passkey{passkeys > 1 ? 's' : ''} set up.</p>}
    <label className="mx-field">{k.pin4?.exists ? 'New PIN' : '4-digit PIN'}<input className="mx-pin" type="password" inputMode="numeric" maxLength={4} value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, ''))} /></label>
    <button className="btn ghost" disabled={busy || pin.length !== 4} onClick={setPin4}><KeyRound size={16} /> {k.pin4?.exists ? 'Change PIN' : 'Set a 4-digit PIN'}</button>
    {k.pin4?.exists && <button className="mx-link" disabled={busy} onClick={() => withPriv(async () => { await api('/api/messages/pin4', { method: 'POST', json: { action: 'remove' } }) }, 'Your PIN is removed.')}>Remove the 4-digit key</button>}
    <p className="mx-hint">A PIN is easy, but weaker than a fingerprint or face: someone with full access to the server could try all 10,000 numbers.</p>
    <button className="btn ghost" disabled={busy} onClick={makeRecovery}><KeyRound size={16} /> {hasRecovery ? 'Make a new recovery key' : 'Make a recovery key'}</button>
    {code && <div className="mx-code"><p>Recovery key (shown only now)</p><code>{code}</code><button className="btn ghost sm" onClick={() => void navigator.clipboard?.writeText(code)}><Copy size={14} /> Copy</button></div>}
    {err && <p className="mx-err">{err}</p>}{msg && <p className="mx-ok">{msg}</p>}
    <h3 className="mx-h3">This device</h3>
    <button className="btn ghost mx-danger" onClick={() => { if (confirm('Lock ALPHA 12 on this device? You will need your fingerprint, face, 4-digit key or recovery key to open your chats here again.')) onLock() }}><Lock size={16} /> Lock on this device</button>
    <p className="mx-hint">Use this on a shared computer. Your chat keys are removed from this browser.</p>
    </Section>
  </Modal>
}
