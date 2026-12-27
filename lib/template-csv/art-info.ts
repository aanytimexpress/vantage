// Page size and page count straight from a template file. Same rules and output format as
// bappi.online's Adobe Stock Metadata Generator (lib/stock-files.ts), so the size/pages text matches
// what the generator writes into the preview's Comments: "4500 x 3000 px, 1 Page".

import { fromPoints, unitForPoints, sizeText } from "../print-size";
import { indesignPages, indesignPageSize, isIndesignFile } from "../indesign";

export type ArtInfo = { width: number; height: number; unit: string; pages: number };

const utf8 = new TextDecoder("utf-8");
const latin1 = new TextDecoder("latin1");

function xmpPackets(bytes: Uint8Array): string[] {
  const text = latin1.decode(bytes);
  const out: string[] = [];
  let i = text.indexOf('<?xpacket begin="');
  while (i !== -1) {
    const e = text.indexOf('<?xpacket end="', i);
    if (e === -1) break;
    const close = text.indexOf(">", e);
    if (close === -1) break;
    out.push(utf8.decode(bytes.subarray(i, close + 1)));
    i = text.indexOf('<?xpacket begin="', close);
  }
  return out;
}

function mainPacket(bytes: Uint8Array): string | null {
  const all = xmpPackets(bytes);
  return all.find((p) => /xmpTPg:NPages|illustrator/i.test(p)) ?? all.find((p) => /<x:xmpmeta/.test(p)) ?? null;
}

function readPsdHeader(b: Uint8Array): ArtInfo | null {
  if (b.length < 26 || b[0] !== 0x38 || b[1] !== 0x42 || b[2] !== 0x50 || b[3] !== 0x53) return null;
  const dv = new DataView(b.buffer, b.byteOffset, 26);
  const version = dv.getUint16(4);
  if (version !== 1 && version !== 2) return null;
  return { height: dv.getUint32(14), width: dv.getUint32(18), unit: "px", pages: 0 };
}

const UNITS: Record<string, string> = { pixels: "px", points: "px", picas: "px", millimeters: "mm", centimeters: "cm", inches: "in" };

export function readArtInfo(bytes: Uint8Array): ArtInfo | null {
  const psd = readPsdHeader(bytes);
  const p = mainPacket(bytes);
  if (psd) {
    const pages = Number(p?.match(/xmpTPg:NPages(?:>|=")\s*(\d+)/)?.[1] ?? 0);
    return { ...psd, pages: pages || 1 };
  }
  const indesign = isIndesignFile(bytes);
  if (p) {
    const pages = Number(p.match(/xmpTPg:NPages(?:>|=")\s*(\d+)/)?.[1] ?? 0);
    const box = p.match(/xmpTPg:MaxPageSize[\s\S]*?(?:<\/xmpTPg:MaxPageSize>|\/>)/)?.[0] ?? "";
    const pick = (k: string) => box.match(new RegExp(`stDim:${k}(?:>|=")\\s*([^<"]+)`))?.[1]?.trim();
    let w = Number(pick("w")), h = Number(pick("h"));
    const unitName = (pick("unit") ?? "Pixels").toLowerCase();
    if (unitName === "picas") { w *= 12; h *= 12; }
    if (pages && w && h && (unitName === "points" || unitName === "picas")) {
      // Sizes in points: an A4 print template must read "A4", not "595 x 842 px" (lib/print-size.ts).
      const unit = unitForPoints(w, h);
      return { width: fromPoints(w, unit), height: fromPoints(h, unit), unit, pages };
    }
    if (pages && w && h) return { width: w, height: h, unit: UNITS[unitName] ?? "px", pages };
  }
  // InDesign: no size in its XMP and no PDF part (PDF boxes in it belong to placed graphics), so the page size
  // and count come from the document's own pages. A count that isn't certain is left out (pages 0), so it is asked for.
  if (indesign) {
    const doc = indesignPages(bytes);
    const page = indesignPageSize(bytes);
    if (!page) return null;
    const unit = unitForPoints(page[0], page[1]);
    return { width: fromPoints(page[0], unit), height: fromPoints(page[1], unit), unit, pages: doc?.sure ? doc.count : 0 };
  }
  const text = latin1.decode(bytes);
  const pages = (text.match(/\/Type\s*\/Page(?![\s\w])/g) ?? []).length;
  const mb = text.match(/\/(?:ArtBox|TrimBox|MediaBox)\s*\[\s*([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s*\]/);
  if (!pages || !mb) return null;
  const wPt = Number(mb[3]) - Number(mb[1]), hPt = Number(mb[4]) - Number(mb[2]);
  const unit = unitForPoints(wPt, hPt);
  return { width: fromPoints(wPt, unit), height: fromPoints(hPt, unit), unit, pages };
}

export const describeArt = (a: ArtInfo) => {
  const size = sizeText(a.width, a.height, a.unit);
  return a.pages ? `${size}, ${a.pages} ${a.pages === 1 ? "Page" : "Pages"}` : size;
};

/** Reads only what is needed: the first 8 MB, and the whole file only if that was not enough (max 600 MB). */
export async function artInfoFromBlob(blob: Blob): Promise<string> {
  try {
    const head = new Uint8Array(await blob.slice(0, 8 * 1024 * 1024).arrayBuffer());
    // An InDesign file keeps its pages anywhere in the file, so it is always read whole.
    let info = isIndesignFile(head) && blob.size > head.length ? null : readArtInfo(head);
    if (!info && blob.size > head.length && blob.size <= 600 * 1024 * 1024) {
      info = readArtInfo(new Uint8Array(await blob.arrayBuffer()));
    }
    return info ? describeArt(info) : "";
  } catch {
    return "";
  }
}
