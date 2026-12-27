import { describe, expect, it } from 'vitest'
import { aesKey, decryptPiece, encryptPiece, newFileKey, decryptFile, encryptFile, importIdentity, makeBackup, messageText, newConversationKey, newIdentity, open, openBackup, safetyCode, seal, sign, unwrap, verify, wrapFor } from '../lib/messages/crypto'

const person = async (id: number) => {
  const { pub, priv } = await newIdentity()
  return { id, pub, priv, me: await importIdentity(priv) }
}

describe('messages crypto', () => {
  it('only members can open a conversation key, and a swapped wrap is refused', async () => {
    const [a, b, outsider] = await Promise.all([person(1), person(2), person(3)])
    const raw = newConversationKey()
    const wrapB = await wrapFor(a.me, a.id, 'fp', 'c1', 1, raw, { id: b.id, ecdh: b.pub.ecdh })
    expect(Array.from(await unwrap(b.me, b.id, 'c1', 1, wrapB, a.pub.ecdsa))).toEqual(Array.from(raw))
    // the outsider (or an admin reading the database) can't open b's wrap
    await expect(unwrap(outsider.me, b.id, 'c1', 1, wrapB, a.pub.ecdsa)).rejects.toThrow()
    // a wrap moved to another chat or version, or signed by someone else, is refused
    await expect(unwrap(b.me, b.id, 'c2', 1, wrapB, a.pub.ecdsa)).rejects.toThrow()
    await expect(unwrap(b.me, b.id, 'c1', 2, wrapB, a.pub.ecdsa)).rejects.toThrow()
    await expect(unwrap(b.me, b.id, 'c1', 1, wrapB, outsider.pub.ecdsa)).rejects.toThrow()
  })

  it('messages open only with the right key and keep their signature', async () => {
    const a = await person(1)
    const key = await aesKey(newConversationKey())
    const other = await aesKey(newConversationKey())
    const aad = 'c1|1'
    const sealed = await seal(key, { t: 'text', body: 'হ্যালো 👋' }, aad)
    expect(await open(key, sealed, aad)).toEqual({ t: 'text', body: 'হ্যালো 👋' })
    await expect(open(other, sealed, aad)).rejects.toThrow()
    await expect(open(key, sealed, 'c2|1')).rejects.toThrow()
    const text = messageText('c1', 1, 1, 'fp', 'msg', sealed.iv, sealed.ct)
    const sig = await sign(a.me, text)
    expect(await verify(a.pub.ecdsa, text, sig)).toBe(true)
    expect(await verify(a.pub.ecdsa, text.replace('|1|1|fp|', '|1|2|fp|'), sig)).toBe(false)
  })

  it('a removed member cannot open the new key after rotation', async () => {
    const [admin, stay, gone] = await Promise.all([person(1), person(2), person(3)])
    const v1 = newConversationKey()
    const goneWrap1 = await wrapFor(admin.me, 1, 'fp', 'g', 1, v1, { id: 3, ecdh: gone.pub.ecdh })
    const v2 = newConversationKey()
    const stayWrap2 = await wrapFor(admin.me, 1, 'fp', 'g', 2, v2, { id: 2, ecdh: stay.pub.ecdh })
    // old messages stay readable for the removed member
    expect(Array.from(await unwrap(gone.me, 3, 'g', 1, goneWrap1, admin.pub.ecdsa))).toEqual(Array.from(v1))
    // they got no wrap for version 2, and can't open someone else's
    await expect(unwrap(gone.me, 3, 'g', 2, stayWrap2, admin.pub.ecdsa)).rejects.toThrow()
    await expect(unwrap(gone.me, 2, 'g', 2, stayWrap2, admin.pub.ecdsa)).rejects.toThrow()
    expect(Array.from(await unwrap(stay.me, 2, 'g', 2, stayWrap2, admin.pub.ecdsa))).toEqual(Array.from(v2))
  })

  it('a new device restores the keys with the Chat PIN, and a wrong PIN fails', async () => {
    const a = await person(1)
    const b = await person(2)
    const backup = await makeBackup(a.priv, 'secret123', 1000)
    expect(JSON.stringify(backup)).not.toContain(String(a.priv.ecdh.d))
    const raw = newConversationKey()
    const w = await wrapFor(b.me, 2, 'fp', 'c', 1, raw, { id: 1, ecdh: a.pub.ecdh })
    const restored = await openBackup(backup, 'secret123')
    expect(Array.from(await unwrap(restored, 1, 'c', 1, w, b.pub.ecdsa))).toEqual(Array.from(raw))
    await expect(openBackup(backup, 'secret124')).rejects.toThrow()
  })

  it('files round-trip and the safety code matches on both sides', async () => {
    const data = new TextEncoder().encode('file body').buffer as ArrayBuffer
    const f = await encryptFile(data)
    expect(new TextDecoder().decode(await decryptFile(f.blob.buffer as ArrayBuffer, f.key, f.iv))).toBe('file body')
    const [a, b] = await Promise.all([person(1), person(2)])
    const one = await safetyCode({ id: 1, pub: a.pub }, { id: 2, pub: b.pub })
    expect(one).toBe(await safetyCode({ id: 2, pub: b.pub }, { id: 1, pub: a.pub }))
    expect(one).toMatch(/^(\d{5} ){11}\d{5}$/)
  })

  it('big-file pieces open only in their place', async () => {
    const fk = newFileKey()
    const data = new TextEncoder().encode('piece data').buffer as ArrayBuffer
    const p0 = await encryptPiece(fk.key, fk.iv, 0, false, data)
    const p1 = await encryptPiece(fk.key, fk.iv, 1, true, data)
    expect(new TextDecoder().decode(await decryptPiece(fk.key, fk.iv, 0, false, p0))).toBe('piece data')
    expect(new TextDecoder().decode(await decryptPiece(fk.key, fk.iv, 1, true, p1))).toBe('piece data')
    await expect(decryptPiece(fk.key, fk.iv, 1, true, p0)).rejects.toThrow() // swapped
    await expect(decryptPiece(fk.key, fk.iv, 0, true, p0)).rejects.toThrow() // cut short (marked last)
  })
})
