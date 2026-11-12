// Browser-side helpers for Adobe Stock template folders: read a template's page size and page count,
// and write title / keywords / comments into the files without re-encoding them.
// Template files: Illustrator (.ait, .ai), InDesign (.indt, .indd) and Photoshop (.psdt, .psd).
// All three keep their metadata in an XMP packet, so one writer serves them all.
export const TEMPLATE_EXT = /\.(ait|ai|indt|indd|psdt|psd|psb)$/i;

const enc = new TextEncoder();
const utf8 = new TextDecoder("utf-8");
const esc = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

function indexOf(hay: Uint8Array, needle: Uint8Array, from = 0) {
  const first = needle[0],
    last = hay.length - needle.length;
  outer: for (
    let i = hay.indexOf(first, from);
    i !== -1 && i <= last;
    i = hay.indexOf(first, i + 1)
  ) {
    for (let j = 1; j < needle.length; j++)
      if (hay[i + j] !== needle[j]) continue outer;
    return i;
  }
  return -1;
}

// Every XMP packet in the file, with its byte range.
function packets(bytes: Uint8Array) {
  const begin = enc.encode('<?xpacket begin="'),
    endTag = enc.encode('<?xpacket end="');
  const out: { start: number; end: number; text: string }[] = [];
  for (
    let i = indexOf(bytes, begin);
    i !== -1;
    i = indexOf(bytes, begin, i + 1)
  ) {
    const e = indexOf(bytes, endTag, i);
    if (e === -1) break;
    const close = bytes.indexOf(0x3e, e); // the ">" of <?xpacket end="w"?>
    if (close === -1) break;
    out.push({
      start: i,
      end: close + 1,
      text: utf8.decode(bytes.subarray(i, close + 1)),
    });
    i = close;
  }
  return out;
}
const mainPacket = (bytes: Uint8Array) => {
  const all = packets(bytes);
  return (
    all.find((p) => /xmpTPg:NPages|illustrator/i.test(p.text)) ??
    all.find((p) => /<x:xmpmeta/.test(p.text)) ??
    null
  );
};

export type ArtInfo = {
  width: number;
  height: number;
  unit: string;
  pages: number;
};
// Photoshop files start with 8BPS and carry the canvas size in the header: height then width, big-endian.
function readPsdHeader(b: Uint8Array): ArtInfo | null {
  if (
    b.length < 26 ||
    b[0] !== 0x38 ||
    b[1] !== 0x42 ||
    b[2] !== 0x50 ||
    b[3] !== 0x53
  )
    return null;
  const dv = new DataView(b.buffer, b.byteOffset, 26);
  const version = dv.getUint16(4);
  if (version !== 1 && version !== 2) return null;
  return {
    height: dv.getUint32(14),
    width: dv.getUint32(18),
    unit: "px",
    pages: 0,
  };
}
const UNITS: Record<string, string> = {
  pixels: "px",
  points: "px",
  picas: "px",
  millimeters: "mm",
  centimeters: "cm",
  inches: "in",
};
const round = (n: number) => String(Math.round(n * 100) / 100);

// Page size and count. Illustrator and InDesign record both in the file's XMP (xmpTPg:MaxPageSize,
// xmpTPg:NPages); Photoshop keeps the canvas size in its own header; anything else falls back to the
// PDF part (page count and the first page box, in points = px).
export function readArtInfo(bytes: Uint8Array): ArtInfo | null {
  const psd = readPsdHeader(bytes);
  const p = mainPacket(bytes);
  if (psd) {
    // A Photoshop file's own header is the most reliable size; the page count comes from XMP when it is there.
    const pages = Number(
      p?.text.match(/xmpTPg:NPages(?:>|=")\s*(\d+)/)?.[1] ?? 0,
    );
    return { ...psd, pages: pages || 1 };
  }
  if (p) {
    const pages = Number(
      p.text.match(/xmpTPg:NPages(?:>|=")\s*(\d+)/)?.[1] ?? 0,
    );
    const box =
      p.text.match(
        /xmpTPg:MaxPageSize[\s\S]*?(?:<\/xmpTPg:MaxPageSize>|\/>)/,
      )?.[0] ?? "";
    const pick = (k: string) =>
      box.match(new RegExp(`stDim:${k}(?:>|=")\\s*([^<"]+)`))?.[1]?.trim();
    let w = Number(pick("w")),
      h = Number(pick("h"));
    const unitName = (pick("unit") ?? "Pixels").toLowerCase();
    if (unitName === "picas") {
      w *= 12;
      h *= 12;
    }
    if (pages && w && h)
      return { width: w, height: h, unit: UNITS[unitName] ?? "px", pages };
  }
  const text = new TextDecoder("latin1").decode(bytes);
  const pages = (text.match(/\/Type\s*\/Page(?![\s\w])/g) ?? []).length;
  const mb = text.match(
    /\/(?:ArtBox|TrimBox|MediaBox)\s*\[\s*([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s*\]/,
  );
  if (!pages || !mb) return null;
  return {
    width: Number(mb[3]) - Number(mb[1]),
    height: Number(mb[4]) - Number(mb[2]),
    unit: "px",
    pages,
  };
}
// Pixels are whole numbers; print units (mm, cm, in) keep two decimals.
export const describeArt = (a: ArtInfo) => {
  const n = (v: number) => (a.unit === "px" ? String(Math.round(v)) : round(v));
  return `${n(a.width)} x ${n(a.height)} ${a.unit}, ${a.pages} ${a.pages === 1 ? "Page" : "Pages"}`;
};

const dcBlock = (title: string, keywords: string[], comment?: string) =>
  `<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/"${comment ? ' xmlns:exif="http://ns.adobe.com/exif/1.0/"' : ""}>` +
  `<dc:title><rdf:Alt><rdf:li xml:lang="x-default">${esc(title)}</rdf:li></rdf:Alt></dc:title>` +
  `<dc:subject><rdf:Bag>${keywords.map((k) => `<rdf:li>${esc(k)}</rdf:li>`).join("")}</rdf:Bag></dc:subject>` +
  (comment
    ? `<exif:UserComment><rdf:Alt><rdf:li xml:lang="x-default">${esc(comment)}</rdf:li></rdf:Alt></exif:UserComment>`
    : "") +
  `</rdf:Description>`;

export type TemplateResult = { bytes: Uint8Array; keywords: number };
// Title and keywords into the template's own XMP, in place. The packet keeps its exact byte length
// (Adobe apps leave padding for this), so the rest of the file is untouched: every length and offset
// a PDF, InDesign or Photoshop file records about itself stays correct. If the padding is too small for
// every keyword, fewer keywords are written, but the title always goes in. Returns null only when the
// file has no XMP packet at all.
export function writeTemplateMeta(
  bytes: Uint8Array,
  title: string,
  keywords: string[],
): TemplateResult | null {
  const p = mainPacket(bytes);
  if (!p) return null;
  const closeMeta = p.text.lastIndexOf("</x:xmpmeta>");
  const endMarker = p.text.slice(p.text.lastIndexOf("<?xpacket end"));
  if (closeMeta === -1 || !p.text.includes("</rdf:RDF>")) return null;
  const space = p.end - p.start - enc.encode(endMarker).length;
  // The existing packet with any old title or keywords taken out, ready for the new block.
  const base = p.text
    .slice(0, closeMeta + "</x:xmpmeta>".length)
    .replace(/<dc:(title|subject)\b[^>]*\/>/g, "")
    .replace(/<dc:(title|subject)\b[\s\S]*?<\/dc:\1>/g, "")
    .replace(/\sdc:(title|subject)="[^"]*"/g, "");
  const at = base.lastIndexOf("</rdf:RDF>");
  const build = (tight: boolean, n: number) => {
    const head =
      base.slice(0, at) + dcBlock(title, keywords.slice(0, n)) + base.slice(at);
    return tight ? head.replace(/>\s+</g, "><") : head;
  };
  // Most room first: keep the file's own formatting if it fits, then compact it, then drop keywords.
  for (const tight of [false, true]) {
    for (const n of [keywords.length, 40, 30, 20, 10, 5, 0].filter(
      (v, i) => i === 0 || v < keywords.length,
    )) {
      const head = build(tight, n);
      const room = space - enc.encode(head).length;
      if (room < 0) continue;
      const pad = Array.from({ length: room }, (_, i) =>
        i % 100 === 99 ? "\n" : " ",
      ).join("");
      const packet = enc.encode(head + pad + endMarker);
      if (packet.length !== p.end - p.start) continue;
      const out = bytes.slice();
      out.set(packet, p.start);
      return { bytes: out, keywords: n };
    }
  }
  return null;
}

// ---- JPEG: EXIF (what Windows shows in Properties > Details) plus XMP (what Adobe Stock and others read).
const ucs2 = (s: string) => {
  const b = new Uint8Array(s.length * 2 + 2);
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    b[i * 2] = c & 255;
    b[i * 2 + 1] = c >> 8;
  }
  return b;
};

function exifSegment(title: string, keywords: string[], comment: string) {
  const ascii = enc.encode(title.replace(/[^\x20-\x7e]/g, "") + "\0");
  const entries: [number, number, Uint8Array][] = [
    // tag, type (1 = BYTE, 2 = ASCII), value
    [0x010e, 2, ascii], // ImageDescription
    [0x9c9b, 1, ucs2(title)], // XPTitle → Title
    [0x9c9c, 1, ucs2(comment)], // XPComment → Comments
    [0x9c9e, 1, ucs2(keywords.join("; "))], // XPKeywords → Tags
  ];
  const ifdSize = 2 + entries.length * 12 + 4;
  let dataLen = 0;
  for (const [, , v] of entries)
    if (v.length > 4) dataLen += v.length + (v.length & 1);
  const tiff = new Uint8Array(8 + ifdSize + dataLen);
  const dv = new DataView(tiff.buffer);
  tiff.set([0x49, 0x49, 0x2a, 0x00]);
  dv.setUint32(4, 8, true);
  dv.setUint16(8, entries.length, true);
  let data = 8 + ifdSize;
  entries.forEach(([tag, type, v], i) => {
    const at = 10 + i * 12;
    dv.setUint16(at, tag, true);
    dv.setUint16(at + 2, type, true);
    dv.setUint32(at + 4, v.length, true);
    if (v.length <= 4) tiff.set(v, at + 8);
    else {
      dv.setUint32(at + 8, data, true);
      tiff.set(v, data);
      data += v.length + (v.length & 1);
    }
  });
  dv.setUint32(10 + entries.length * 12, 0, true);
  return segment(0xe1, concat(enc.encode("Exif\0\0"), tiff));
}
function xmpSegment(title: string, keywords: string[], comment: string) {
  const xml = `<?xpacket begin="\ufeff" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">${dcBlock(title, keywords, comment)}</rdf:RDF></x:xmpmeta><?xpacket end="w"?>`;
  return segment(
    0xe1,
    concat(enc.encode("http://ns.adobe.com/xap/1.0/\0"), enc.encode(xml)),
  );
}
const concat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
};
function segment(marker: number, body: Uint8Array) {
  if (body.length + 2 > 65535)
    throw new Error("Metadata is too long for a JPEG header.");
  return concat(
    new Uint8Array([
      0xff,
      marker,
      (body.length + 2) >> 8,
      (body.length + 2) & 255,
    ]),
    body,
  );
}
const startsWith = (b: Uint8Array, s: string) => {
  const t = enc.encode(s);
  return b.length >= t.length && t.every((c, i) => b[i] === c);
};

// Replaces the JPEG's EXIF and XMP headers; the image data itself is copied byte for byte.
export function writeJpegMeta(
  src: Uint8Array,
  title: string,
  keywords: string[],
  comment: string,
): Uint8Array {
  if (src[0] !== 0xff || src[1] !== 0xd8) throw new Error("Not a JPEG file.");
  const keep: Uint8Array[] = [];
  let i = 2,
    jfif: Uint8Array | null = null;
  while (i < src.length) {
    if (src[i] !== 0xff) throw new Error("This JPEG could not be read.");
    const marker = src[i + 1];
    if (marker === 0xda || marker === 0xd9) break; // image data starts: copy the rest as is
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2;
      continue;
    }
    const len = (src[i + 2] << 8) | src[i + 3];
    const seg = src.subarray(i, i + 2 + len),
      body = seg.subarray(4);
    const drop =
      marker === 0xe1 &&
      (startsWith(body, "Exif\0") ||
        startsWith(body, "http://ns.adobe.com/xap/1.0/"));
    if (marker === 0xe0 && !jfif && startsWith(body, "JFIF\0")) jfif = seg;
    else if (!drop) keep.push(seg);
    i += 2 + len;
  }
  return concat(
    new Uint8Array([0xff, 0xd8]),
    ...(jfif ? [jfif] : []),
    exifSegment(title, keywords, comment),
    xmpSegment(title, keywords, comment),
    ...keep,
    src.subarray(i),
  );
}
