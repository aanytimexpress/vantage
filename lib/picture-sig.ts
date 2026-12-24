// A small fingerprint of a picture: 16 x 11 pixels in colour, as base64. Two sizes of the same picture differ by about 3
// (of 255) on average, different templates by about 20 and more (measured on 34 approved templates, Dec 2026).
// Runs in the browser.
const W = 16, H = 11, UP = 6
export async function pictureSig(source: Blob | ImageBitmap): Promise<string> {
  const bitmap = source instanceof Blob ? await createImageBitmap(source) : source
  const c = document.createElement('canvas'); c.width = W * UP; c.height = H * UP
  const x = c.getContext('2d', { willReadFrequently: true })!
  x.imageSmoothingQuality = 'high'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height)
  x.drawImage(bitmap, 0, 0, c.width, c.height)
  const d = x.getImageData(0, 0, c.width, c.height).data, sum = new Float64Array(W * H * 3)
  for (let py = 0; py < c.height; py++) for (let px = 0; px < c.width; px++) for (let k = 0; k < 3; k++) sum[(Math.floor(py / UP) * W + Math.floor(px / UP)) * 3 + k] += d[(py * c.width + px) * 4 + k]
  return btoa(String.fromCharCode(...sum.map(v => Math.round(v / (UP * UP)))))
}
export const decodeSig = (s: string) => Uint8Array.from(atob(s), ch => ch.charCodeAt(0))
export function sigDistance(a: Uint8Array, b: Uint8Array) {
  let s = 0
  for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i])
  return s / a.length
}
export const SAME = 8, MAYBE = 15
