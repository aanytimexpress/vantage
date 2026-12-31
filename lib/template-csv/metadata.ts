import { isA4 } from "../print-size";
import { findBrand } from "../adobe-metadata";
// Shared rules for Adobe Stock Templates metadata (columns A-H).

export const CATEGORIES: { code: string; name: string }[] = [
  { code: "11", name: "Infographics" },
  { code: "12", name: "Social Media" },
  { code: "13", name: "Brochures and Catalogs" },
  { code: "14", name: "Business Cards" },
  { code: "15", name: "Calendars and Planners" },
  { code: "16", name: "Collages and Moodboards" },
  { code: "17", name: "Digital Magazines" },
  { code: "18", name: "Digital Presentations and Proposals" },
  { code: "19", name: "Flyers and Posters" },
  { code: "20", name: "Stationery" },
  { code: "21", name: "Frame Mockups" },
  { code: "22", name: "Image Effects" },
  { code: "23", name: "Invitations and Cards" },
  { code: "24", name: "Label and Sticker Sets" },
  { code: "25", name: "Logo and Icon Sets" },
  { code: "27", name: "Menus" },
  { code: "28", name: "Mobile Mockups" },
  { code: "29", name: "Mobile UI/UX" },
  { code: "32", name: "Pattern and Texture Sets" },
  { code: "33", name: "Print Design Mockups" },
  { code: "34", name: "Print Magazines" },
  { code: "35", name: "Print Presentations and Proposals" },
  { code: "36", name: "Resumes" },
  { code: "37", name: "Screen Mockups" },
  { code: "39", name: "Text Effects" },
  { code: "41", name: "Web Banners" },
  { code: "42", name: "Web UI/UX" },
];

export const DISCLAIMERS = [
  "Photos or design elements included",
  "Photos or design elements shown in the preview are for display only and are not included in the downloaded file",
];

export const TEMPLATE_EXTS = [".ait", ".indt", ".psdt"];
export const KEYWORD_MAX = 49;
export const KEYWORD_MIN = 5;

/**
 * More than 49 keywords: the extra ones are taken out of the middle, so the first ones (the most
 * important) and the last ones stay. Keeps 45: the first 40 and the last 5.
 */
export function fitKeywords(list: string[]): string[] {
  if (list.length <= KEYWORD_MAX) return list;
  return [...list.slice(0, 40), ...list.slice(-5)];
}

// Most specific phrases first (same order as the original tool; collage/moodboard fixed to 16).
const CATEGORY_RULES: [string, string[]][] = [
  // mockups first, following the batches already submitted: phone and computer-device mockups have
  // their own categories, every other mockup (frames, displays, signs, packaging...) is 33
  ["28", ["mobile mockup", "phone mockup", "iphone mockup", "smartphone mockup", "app mockup", "ui mockup"]],
  ["37", ["laptop mockup", "desktop mockup", "tablet mockup", "ipad mockup", "macbook mockup", "imac mockup", "monitor mockup", "website mockup", "web mockup"]],
  ["33", ["mockup", "mock up", "mock-up"]],
  ["22", ["image effect", "photo effect"]],
  ["39", ["text effect", "font effect"]],
  ["16", ["photo collage", "moodboard", "mood board", "collage"]],
  ["17", ["digital magazine", "ebook", "e book"]],
  ["12", ["social media post", "social media story", "social story", "social media", "instagram post", "instagram story"]],
  ["14", ["business card", "visiting card"]],
  ["27", ["food menu", "restaurant menu", "menu"]],
  ["25", ["logo set", "icon set", "logo", "icons", "icon"]],
  ["24", ["sticker set", "sticker", "label"]],
  ["23", ["invitation card", "gift card", "birthday card", "wedding invitation", "invitation", "greeting card"]],
  ["35", ["business proposal", "company proposal", "project proposal", "proposal"]],
  // T-shirt designs go under 25 and checklists with the planners, as in the team's batches (Batch482, Dec 2026).
  ["25", ["t-shirt", "t shirt", "tshirt", "tee shirt", "apparel design", "shirt design"]],
  ["42", ["email newsletter", "email template"]],
  ["15", ["checklist", "to do list", "to-do list", "habit tracker", "tracker"]],
  ["36", ["resume with cover letter", "resume", "cv"]],
  ["34", ["photobook", "photo book", "cook book", "cookbook", "magazine", "portfolio", "newspaper", "newsletter", "annual report"]],
  ["32", ["pattern set", "patterns", "pattern", "texture set", "texture", "backgrounds", "background"]],
  ["18", ["proposal presentation", "presentation", "pitch deck"]],
  ["19", ["flyer", "poster"]],
  ["11", ["infographics", "infographic"]],
  ["20", ["invoice", "letterhead", "stationery", "rollup", "id card", "envelope"]],
  ["41", ["web banner", "web ad", "ad banner", "display ad"]],
  ["42", ["landing page wireframe", "dashboard wireframe", "pricing table", "pricing plan", "email newsletter", "email signature", "error page", "landing page", "web ui", "website", "dashboard"]],
  ["29", ["mobile ui ux", "app wireframe", "app ui", "mobile ui"]],
  ["42", ["wireframe"]],
  ["15", ["calendar", "planner"]],
  ["13", ["catalog brochure", "brochure", "catalog", "catalogue"]],
];

// What the mockup shows decides 28 / 37 / 33 (as in the approved batches): the words before "mockup".
// Signs and billboards stay 33 even when they are screens; phones 28; screens and computers 37.
function mockupCategory(n: string): string {
  const i = n.search(/mock[\s-]?up/);
  if (i < 0) return "";
  const subject = n.slice(0, i);
  if (/\b(billboard|sign|signs|signage|signboard|poster|banner|lightbox|light box|hoarding)\b/.test(subject)) return "33";
  if (/\b(smartphone|phone|iphone|mobile)\b/.test(subject)) return "28";
  if (/\b(screen|monitor|laptop|tablet|ipad|macbook|imac|desktop|computer|smartwatch|tv)\b/.test(subject)) return "37";
  return "";
}

export function detectCategory(name: string): string {
  const n = name.toLowerCase();
  const mc = mockupCategory(n);
  if (mc) return mc;
  for (const [code, words] of CATEGORY_RULES) {
    for (const w of words) {
      // "cv" etc. must match as a whole word, longer phrases as substrings
      if (w.length <= 3) {
        if (new RegExp(`\\b${w}\\b`).test(n)) return code;
      } else if (n.includes(w)) return code;
    }
  }
  // anything else called an effect or a photo (also misspelt, e.g. "Vinatge Effect") is an image effect
  if (/\beffects?\b|\bphoto\b/.test(n)) return "22";
  return "";
}

export function detectColorspace(size: string): "RGB" | "CMYK" {
  const s = ` ${(size || "").toLowerCase().replace(/\s+/g, " ").trim()} `;
  if (/\b(a3|a4|a5)\b/.test(s)) return "CMYK";
  if (/\d\s*(in|inch|inches|")\b/.test(s) || s.includes(" in ") || s.includes("inch")) return "CMYK";
  // Print templates measured in millimetres or centimetres (e.g. "210 x 297 mm" for A4).
  if (/\d\s*(mm|cm)\b/.test(s)) return "CMYK";
  return "RGB";
}

/**
 * Pages in the approved Adobe CSV format: two digits, "01 Page", "06 Pages", "18 Pages".
 * Text without a number (rare) is kept as it is.
 */
export function formatPages(p: string): string {
  const t = (p || "").trim();
  const m = t.match(/^(\d+)\s*(pages?|options?)?$/i) || t.match(/^(\d+)\s*(pages?|options?)\b/i);
  if (!m) return t;
  const n = parseInt(m[1], 10);
  if (!n) return t;
  const word = /^option/i.test(m[2] || "") ? (n === 1 ? "Option" : "Options") : n === 1 ? "Page" : "Pages";
  return `${String(n).padStart(2, "0")} ${word}`;
}

// "4500x3000 px", "2048 x1424 px", "4500 x 3000 px 01 page" -> "4500 x 3000 px" (the approved format).
const SIZE_RE = new RegExp("(\\d+(?:\\.\\d+)?)\\s*[xX*" + String.fromCharCode(0xd7) + "]\\s*(\\d+(?:\\.\\d+)?)\\s*(px|pixels?|in|inch|inches|mm|cm)?\\b", "i");
export function formatSize(s: string): string {
  const t = (s || "").trim();
  const m = t.match(SIZE_RE);
  if (!m) return t;
  let u = (m[3] || "px").toLowerCase();
  if (u.startsWith("pix")) u = "px";
  if (u.startsWith("inch")) u = "in";
  return isA4(Number(m[1]), Number(m[2]), u) ? "A4" : `${m[1]} x ${m[2]} ${u}`;
}

/** Split "1920 x 1080 px, 18 Pages" (comma or not) into [size, pages], both in the approved format. */
export function splitComment(comment: string): [string, string] {
  const c = (comment || "").replace(/\u0000/g, "").trim();
  if (!c) return ["", ""];
  const sm = /^a4\b/i.test(c) ? null : c.match(SIZE_RE);
  if (sm) {
    const pm = c.slice((sm.index || 0) + sm[0].length).match(/(\d+)\s*(pages?|options?)\b/i);
    return [formatSize(sm[0]), pm ? formatPages(pm[0]) : ""];
  }
  const i = c.indexOf(",");
  if (i === -1) return [c, ""];
  return [c.slice(0, i).trim(), formatPages(c.slice(i + 1).trim())];
}

export function cleanKeywords(list: string[], remove: string[] = []): string[] {
  const drop = new Set(remove.map((r) => r.trim().toLowerCase()).filter(Boolean));
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of list) {
    for (const part of String(raw).split(/[;,]/)) {
      const k = part.replace(/\u0000/g, "").trim();
      const low = k.toLowerCase();
      if (!k || seen.has(low) || drop.has(low) || findBrand(k)) continue; // no software or brand names
      seen.add(low);
      out.push(k);
    }
  }
  return out;
}

// Mockups ship with the photos/design elements shown; every other template shows them for display only.
const MOCKUP_CATEGORIES = new Set(["21", "28", "33", "37"]);
export function autoDisclaimer(category: string, name = ""): string {
  return MOCKUP_CATEGORIES.has(category) || /mock[\s-]?up/i.test(name) ? DISCLAIMERS[0] : DISCLAIMERS[1];
}

/** "05_Railway Station Billboard Mockup" -> "Railway Station Billboard Mockup" */
export function stripLeadingNumber(name: string): string {
  const out = name.replace(/^\s*\d+\s*[_\-.)]+\s*/, "");
  return out.trim() ? out : name;
}

export function hasPrefix(name: string, prefix: string) {
  return !!prefix && name.toLowerCase().startsWith(prefix.toLowerCase());
}

export function stripPrefix(name: string, prefix: string) {
  return hasPrefix(name, prefix) ? name.slice(prefix.length) : name;
}

export type Row = {
  id: string;
  folder: string; // original subfolder name
  newFolder: string; // folder name after rename
  templates: { path: string; oldName: string; newName: string }[];
  preview?: string; // object URL for thumbnail (not saved)
  previewName?: string;
  filename: string; // A
  title: string; // B
  category: string; // C
  keywords: string[]; // D
  size: string; // E
  colorspace: "RGB" | "CMYK" | ""; // F
  pages: string; // G
  disclaimer: string; // H
};

export const COLS = ["A", "B", "C", "D", "E", "F", "G", "H"] as const;

// Row 1 and row 2 exactly as in the official "Portal_MetadataForm" tab (row 2 contains U+2060).
export const HEADER = ["Filename", "Title", "Template Category", "Keywords", "Template Size", "Colorspace", "Number of Pages or Options", "Disclaimers"];
export const HINTS = ["", "", "Refer to Instructions for the correct number to use for each category", " (5-49 maximum)", "", "(USE DROPDOWN)", "", "(USE DROPDOWN" + String.fromCharCode(0x2060, 0x2014) + "If no photos used, leave blank)"];

// Control, zero-width and line/paragraph-separator characters, built from char codes.
const INVISIBLE = new RegExp(
  "[" + [[0x00, 0x1f], [0x7f, 0x7f], [0x200b, 0x200f], [0x2028, 0x202f], [0x2060, 0x2060], [0xfeff, 0xfeff]]
    .map(([a, b]) => String.fromCharCode(a) + "-" + String.fromCharCode(b)).join("") + "]",
  "g",
);

/** Remove characters that break CSV parsing or Adobe's importer (line breaks, tabs, zero-width, control chars). */
export function clean(v: string): string {
  return String(v ?? "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(INVISIBLE, "")
    .trim();
}

export function rowToValues(r: Row): string[] {
  return [r.filename, r.title, r.category, r.keywords.join(", "), formatSize(clean(r.size)), r.colorspace, formatPages(clean(r.pages)), r.disclaimer].map(clean);
}

export type Issue = { col: (typeof COLS)[number]; level: "error" | "warn"; msg: string };
const CAT_CODES = new Set(CATEGORIES.map((c) => c.code));

export function rowIssues(r: Row, allFilenames?: Map<string, number>): Issue[] {
  const out: Issue[] = [];
  const fn = clean(r.filename);
  if (!fn) out.push({ col: "A", level: "error", msg: "Filename empty" });
  else if (!/\.zip$/i.test(fn)) out.push({ col: "A", level: "error", msg: "Filename must end with .zip" });
  else if (/[\\/:*?"<>|]/.test(fn)) out.push({ col: "A", level: "error", msg: "Filename has a character not allowed in file names" });
  if (fn && allFilenames && (allFilenames.get(fn.toLowerCase()) || 0) > 1) out.push({ col: "A", level: "error", msg: "Same filename used twice" });
  if (!r.templates.length && r.folder) out.push({ col: "A", level: "warn", msg: "No .ait/.indt/.psdt file in this folder" });

  const t = clean(r.title);
  if (!t) out.push({ col: "B", level: "error", msg: "Title empty" });
  else if (t.length > 200) out.push({ col: "B", level: "error", msg: "Title is too long" });
  else if (t.includes(",")) out.push({ col: "B", level: "warn", msg: "Adobe asks for titles without commas" });

  if (!CAT_CODES.has(clean(r.category))) out.push({ col: "C", level: "error", msg: "Pick a category from the list" });

  const n = r.keywords.map(clean).filter(Boolean).length;
  if (n < KEYWORD_MIN) out.push({ col: "D", level: "error", msg: `At least ${KEYWORD_MIN} keywords (now ${n})` });
  if (n > KEYWORD_MAX) out.push({ col: "D", level: "error", msg: `At most ${KEYWORD_MAX} keywords (now ${n})` });

  if (!clean(r.size)) out.push({ col: "E", level: "error", msg: "Template size empty" });
  if (r.colorspace !== "RGB" && r.colorspace !== "CMYK") out.push({ col: "F", level: "error", msg: "Pick RGB or CMYK" });
  if (!clean(r.pages)) out.push({ col: "G", level: "error", msg: "Number of pages or options empty" });
  if (r.disclaimer && !DISCLAIMERS.includes(r.disclaimer)) out.push({ col: "H", level: "error", msg: "Use a disclaimer from the list" });
  return out;
}

export function filenameCounts(rows: Row[]) {
  const m = new Map<string, number>();
  for (const r of rows) { const k = clean(r.filename).toLowerCase(); if (k) m.set(k, (m.get(k) || 0) + 1); }
  return m;
}

/** Same output as Google Sheets "Download > CSV" of the Portal_MetadataForm tab: UTF-8, no BOM, CRLF, rows 1-2 kept. */
export function toCSV(rows: Row[]): string {
  const esc = (v: string) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return [HEADER, HINTS, ...rows.map(rowToValues)].map((r) => r.map(esc).join(",")).join("\r\n");
}

/** Windows .bat that performs the same renames the desktop tool did. Run from inside the root folder. */
export function toRenameBat(rows: Row[]): string {
  const q = (s: string) => s.replace(/%/g, "%%");
  const lines = ["@echo off", "chcp 65001 >nul", "cd /d \"%~dp0\"", "echo Metadata Automator - renaming files..."];
  for (const r of rows) {
    for (const t of r.templates) {
      if (t.oldName === t.newName) continue;
      lines.push(`if exist "${q(t.path)}" ren "${q(t.path)}" "${q(t.newName)}"`);
    }
    if (r.folder && r.newFolder !== r.folder) {
      lines.push(`if exist "${q(r.folder)}\\" if not exist "${q(r.newFolder)}\\" ren "${q(r.folder)}" "${q(r.newFolder)}"`);
    }
  }
  lines.push("echo Done.", "pause");
  return lines.join("\r\n") + "\r\n";
}
