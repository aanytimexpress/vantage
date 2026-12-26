import { AwsClient } from 'aws4fetch'

// Cloudflare R2 for Messages files (large files, free downloads). The browser encrypts each piece, then uploads it
// straight to R2 with a short-lived signed address, so files never pass through this site's server. Turned on by
// four Vercel environment variables; without them, files go to Vercel Blob (up to 25 MB) as before.
//   R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET
export const R2_MAX = 2 * 1024 * 1024 * 1024 // 2 GB: the browser holds the file while it decrypts it
export const CHUNK = 8 * 1024 * 1024 // plain bytes per encrypted piece (= one multipart part)

export const r2Ready = () => Boolean(process.env.R2_ACCOUNT_ID && process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY && process.env.R2_BUCKET)
const client = () => new AwsClient({ accessKeyId: process.env.R2_ACCESS_KEY_ID!, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!, service: 's3', region: 'auto' })
const base = () => `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${process.env.R2_BUCKET}`
const objectUrl = (key: string) => `${base()}/${key.split('/').map(encodeURIComponent).join('/')}`

async function presign(url: string, method: string, seconds: number) {
  const u = new URL(url)
  u.searchParams.set('X-Amz-Expires', String(seconds))
  const signed = await client().sign(new Request(u, { method }), { aws: { signQuery: true } })
  return signed.url
}

export async function startUpload(key: string, parts: number) {
  const res = await client().fetch(`${objectUrl(key)}?uploads`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' } })
  const xml = await res.text()
  const uploadId = xml.match(/<UploadId>([^<]+)<\/UploadId>/)?.[1]
  if (!res.ok || !uploadId) throw new Error(`R2 could not start the upload (${res.status}).`)
  const urls: string[] = []
  for (let n = 1; n <= parts; n++) urls.push(await presign(`${objectUrl(key)}?partNumber=${n}&uploadId=${encodeURIComponent(uploadId)}`, 'PUT', 3600))
  return { uploadId, urls }
}

export async function finishUpload(key: string, uploadId: string, parts: { n: number; etag: string }[]) {
  const body = `<CompleteMultipartUpload>${parts.map(p => `<Part><PartNumber>${p.n}</PartNumber><ETag>${p.etag.replace(/[<>&]/g, '')}</ETag></Part>`).join('')}</CompleteMultipartUpload>`
  const res = await client().fetch(`${objectUrl(key)}?uploadId=${encodeURIComponent(uploadId)}`, { method: 'POST', body, headers: { 'Content-Type': 'application/xml' } })
  const text = await res.text()
  if (!res.ok || text.includes('<Error>')) throw new Error(`R2 could not finish the upload (${res.status}).`)
  const head = await client().fetch(objectUrl(key), { method: 'HEAD' })
  return Number(head.headers.get('content-length') ?? 0)
}

export async function abortUpload(key: string, uploadId: string) {
  await client().fetch(`${objectUrl(key)}?uploadId=${encodeURIComponent(uploadId)}`, { method: 'DELETE' }).catch(() => null)
}

export const downloadUrl = (key: string) => presign(objectUrl(key), 'GET', 900)

// A quick check that the keys work and the bucket lets the site's pages upload (CORS). Says only ok or not.
type Check = { keys: boolean; cors: boolean; origin: string; keysProblem?: string; corsProblem?: string }
let checked: { at: number; result: Check } | null = null
export async function checkR2(origin: string) {
  if (checked && checked.result.origin === origin && Date.now() - checked.at < 10 * 60_000) return checked.result
  let keys = false, cors = false, keysProblem: string | undefined, corsProblem: string | undefined
  // Only R2's error code (like NoSuchBucket or SignatureDoesNotMatch) is passed on, never a key or a name.
  const codeOf = (xml: string) => xml.match(/<Code>([A-Za-z]{2,40})<\/Code>/)?.[1]
  try {
    const res = await client().fetch(`${base()}?list-type=2&max-keys=1`, { method: 'GET' })
    keys = res.ok
    if (!keys) keysProblem = `${res.status} ${codeOf(await res.text()) ?? ''}`.trim()
  } catch (e) { keysProblem = e instanceof Error ? e.name : 'error' }
  const idOk = /^[0-9a-f]{32}$/.test(process.env.R2_ACCOUNT_ID ?? '')
  if (!idOk) keysProblem = `${keysProblem ?? ''} account-id-format`.trim()
  try {
    const url = await presign(objectUrl('msg/check.bin'), 'PUT', 60)
    const res = await fetch(url, { method: 'OPTIONS', headers: { Origin: origin, 'Access-Control-Request-Method': 'PUT', 'Access-Control-Request-Headers': 'content-type' } })
    const allow = res.headers.get('access-control-allow-origin')
    cors = res.ok && (allow === origin || allow === '*')
    if (!cors) corsProblem = `${res.status} ${allow ? 'other-origin' : 'no-allow-origin'}`
  } catch (e) { corsProblem = e instanceof Error ? e.name : 'error' }
  const result: Check = { keys, cors, origin, keysProblem, corsProblem }
  checked = { at: Date.now(), result }
  return result
}
