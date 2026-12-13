// Dependency-free reader for the JPEG metadata the template preview carries:
// EXIF (XPKeywords, XPSubject, XPComment, ImageDescription, UserComment), XMP (dc:subject, dc:description),
// IPTC (2:25 keywords, 2:120 caption) and the JPEG COM segment.

export type JpegMeta = { keywords: string[]; comment: string; title: string };

const utf8 = new TextDecoder("utf-8");
const utf16 = new TextDecoder("utf-16le");
const latin1 = new TextDecoder("latin1");

function str(bytes: Uint8Array) { return utf8.decode(bytes).replace(/\u0000+$/g, ""); }

function decodeEntities(s: string) {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
}

function readExif(seg: Uint8Array, out: Record<string, string>) {
  // seg starts after "Exif\0\0"
  const dv = new DataView(seg.buffer, seg.byteOffset, seg.byteLength);
  if (seg.length < 8) return;
  const le = seg[0] === 0x49 && seg[1] === 0x49;
  if (!le && !(seg[0] === 0x4d && seg[1] === 0x4d)) return;
  const u16 = (o: number) => dv.getUint16(o, le);
  const u32 = (o: number) => dv.getUint32(o, le);
  const SIZES: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };

  const readIfd = (off: number, wanted: Record<number, string>, depth = 0) => {
    if (off + 2 > seg.length || depth > 2) return;
    const n = u16(off);
    for (let i = 0; i < n; i++) {
      const e = off + 2 + i * 12;
      if (e + 12 > seg.length) return;
      const tag = u16(e), type = u16(e + 2), count = u32(e + 4);
      const size = (SIZES[type] || 1) * count;
      const vo = size <= 4 ? e + 8 : u32(e + 8);
      if (vo + size > seg.length) continue;
      if (tag === 0x8769) { readIfd(u32(e + 8), { 0x9286: "UserComment" }, depth + 1); continue; }
      const name = wanted[tag];
      if (!name) continue;
      const bytes = seg.subarray(vo, vo + size);
      let v = "";
      if (name.startsWith("XP")) v = utf16.decode(bytes);
      else if (name === "UserComment") {
        const head = latin1.decode(bytes.subarray(0, 8));
        const body = bytes.subarray(8);
        v = head.startsWith("UNICODE") ? (le ? utf16 : new TextDecoder("utf-16be")).decode(body) : str(body);
      } else v = str(bytes);
      v = v.replace(/\u0000/g, "").trim();
      if (v && !out[name]) out[name] = v;
    }
  };
  readIfd(u32(4), { 0x9c9e: "XPKeywords", 0x9c9f: "XPSubject", 0x9c9c: "XPComment", 0x9c9b: "XPTitle", 0x010e: "ImageDescription" });
}

function readIptc(seg: Uint8Array, out: { keywords: string[]; caption: string }) {
  // seg starts after "Photoshop 3.0\0": 8BIM resources
  let i = 0;
  while (i + 12 <= seg.length) {
    if (latin1.decode(seg.subarray(i, i + 4)) !== "8BIM") return;
    const id = (seg[i + 4] << 8) | seg[i + 5];
    const nameLen = seg[i + 6];
    let p = i + 6 + 1 + nameLen;
    if (p % 2) p++;
    const size = (seg[p] << 24) | (seg[p + 1] << 16) | (seg[p + 2] << 8) | seg[p + 3];
    p += 4;
    if (id === 0x0404) {
      let j = p;
      while (j + 5 <= p + size && seg[j] === 0x1c) {
        const rec = seg[j + 1], ds = seg[j + 2], len = (seg[j + 3] << 8) | seg[j + 4];
        const val = str(seg.subarray(j + 5, j + 5 + len)).trim();
        if (rec === 2 && ds === 25 && val) out.keywords.push(val);
        if (rec === 2 && ds === 120 && val && !out.caption) out.caption = val;
        j += 5 + len;
      }
    }
    i = p + size + (size % 2);
  }
}

function xmpList(xml: string, tag: string): string[] {
  const m = xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`));
  if (!m) return [];
  return [...m[1].matchAll(/<rdf:li[^>]*>([\s\S]*?)<\/rdf:li>/g)].map((x) => decodeEntities(x[1]).trim()).filter(Boolean);
}

export function readJpegMeta(buf: Uint8Array): JpegMeta {
  const exif: Record<string, string> = {};
  const iptc = { keywords: [] as string[], caption: "" };
  let xml = "";
  let com = "";
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 4 <= buf.length) {
      if (buf[i] !== 0xff) break;
      const marker = buf[i + 1];
      if (marker === 0xff) { i++; continue; }
      if (marker === 0xda || marker === 0xd9) break;
      const len = (buf[i + 2] << 8) | buf[i + 3];
      const seg = buf.subarray(i + 4, i + 2 + len);
      if (marker === 0xe1) {
        const head = latin1.decode(seg.subarray(0, 29));
        if (head.startsWith("Exif\u0000")) readExif(seg.subarray(6), exif);
        else if (head.startsWith("http://ns.adobe.com/xap/1.0/")) xml += str(seg.subarray(29));
      } else if (marker === 0xed && latin1.decode(seg.subarray(0, 14)) === "Photoshop 3.0\u0000") {
        readIptc(seg.subarray(14), iptc);
      } else if (marker === 0xfe && !com) {
        com = str(seg).trim();
      }
      i += 2 + len;
    }
  }

  const keywords: string[] = [];
  if (exif.XPKeywords) keywords.push(...exif.XPKeywords.split(/[;,]/));
  if (exif.XPSubject) keywords.push(...exif.XPSubject.split(/[;,]/));
  keywords.push(...iptc.keywords);
  if (xml) keywords.push(...xmpList(xml, "dc:subject"));

  // bappi.online's metadata generator writes size/pages to XPComment and exif:UserComment, the title to
  // XPTitle, dc:title and ImageDescription. Older files may only have a caption or a JPEG comment.
  const looksLikeSize = (t: string) => /\d\s*x\s*\d|\b(a[3-5]|letter|legal)\b|\bpages?\b/i.test(t);
  const candidates = [
    exif.XPComment, exif.UserComment, xml ? xmpList(xml, "exif:UserComment")[0] : "",
    iptc.caption, xml ? xmpList(xml, "dc:description")[0] : "", com, exif.ImageDescription,
  ].map((c) => (c || "").trim()).filter(Boolean);
  const comment = candidates.find(looksLikeSize) || "";
  const title = (exif.XPTitle || (xml ? xmpList(xml, "dc:title")[0] : "") || "").trim();

  return { keywords: keywords.map((k) => k.trim()).filter(Boolean), comment, title };
}
