// Runs in the browser. Takes a picked folder or the ZIP that bappi.online's Adobe Stock Metadata
// Generator produces, finds every template folder in it, and fills one row per template from what the
// generator wrote into the preview JPG (title, keywords, size and pages), falling back to the template
// file itself for the size and page count.
import { artInfoFromBlob } from "./art-info";
import { readJpegMeta } from "./jpeg-meta";
import {
  Row, TEMPLATE_EXTS, cleanKeywords, detectCategory, detectColorspace, fitKeywords,
  autoDisclaimer, hasPrefix, splitComment, stripLeadingNumber, stripPrefix,
} from "./metadata";

/** A file from the picked folder or from inside a ZIP. path is relative to the picked root, "/"-separated. */
export type SourceFile = { path: string; size: number; blob: () => Promise<Blob> };
/** Everything that belongs to one template folder, kept so its upload ZIP can be built later. */
export type TemplateSource = { dir: string; files: SourceFile[] };

const IMG = /\.(jpe?g|png|webp)$/i;
const ext = (n: string) => (n.lastIndexOf(".") > -1 ? n.slice(n.lastIndexOf(".")).toLowerCase() : "");
const base = (n: string) => (n.lastIndexOf(".") > -1 ? n.slice(0, n.lastIndexOf(".")) : n);
const fileName = (p: string) => p.slice(p.lastIndexOf("/") + 1);
const dirName = (p: string) => (p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "");
const SKIP = /(^|\/)(__MACOSX|\.DS_Store|Thumbs\.db|ehthumbs\.db|desktop\.ini)(\/|$)|(^|\/)\._/i;
const isTemplate = (p: string) => TEMPLATE_EXTS.includes(ext(p));

export type ScanOptions = { prefix: string; defaultPages: string };

/** A batch name already at the start, any date / batch: "20261207_Batch199_". */
export const BATCH_PREFIX = /^\d{8}_Batch[^_\s]+_/i;
export const batchPrefixOf = (name: string) => name.match(BATCH_PREFIX)?.[0] || "";
/** Name without any batch prefix: "20261207_Batch199_Poster Mockup" -> "Poster Mockup". */
export const withoutBatchPrefix = (name: string, prefix = "") => stripPrefix(name, prefix).replace(BATCH_PREFIX, "");

/**
 * New name for a template file: prefix + file name without its leading number.
 * A name that already starts with a batch prefix (any date or batch no.) is kept as it is: never prefixed twice.
 */
export function renameFile(name: string, prefix: string): string {
  if (BATCH_PREFIX.test(name) || (prefix && hasPrefix(name, prefix))) return name;
  return prefix + stripLeadingNumber(name);
}

/** Prefix for one template folder: the batch prefix it already has, else the current one. */
export const folderPrefix = (folder: string, prefix: string) => batchPrefixOf(folder) || prefix;

let seq = 0;
export const newId = () => `r${Date.now().toString(36)}${(seq++).toString(36)}`;

export function emptyRow(opts: ScanOptions): Row {
  return {
    id: newId(), folder: "", newFolder: "", templates: [], filename: "", title: "", category: "",
    keywords: [], size: "", colorspace: "RGB", pages: opts.defaultPages, disclaimer: autoDisclaimer(""),
  };
}

// Same preview choice as the generator: a file named "preview", else one that is not a thumbnail.
function pickPreview(files: SourceFile[]): SourceFile | undefined {
  const pics = files.filter((f) => /\.jpe?g$/i.test(f.path)).sort((a, b) => a.path.localeCompare(b.path));
  return pics.find((p) => /preview/i.test(fileName(p.path))) ?? pics.find((p) => !/thumb/i.test(fileName(p.path))) ?? pics[0];
}

/** Groups files into template folders. A folder with a template file owns everything below it (Links, Fonts...). */
export function groupTemplates(files: SourceFile[], rootName: string): TemplateSource[] {
  const clean = files.filter((f) => !SKIP.test(f.path));
  const templateDirs = [...new Set(clean.filter((f) => isTemplate(f.path)).map((f) => dirName(f.path)))]
    .sort((a, b) => b.length - a.length); // deepest first
  const owner = (p: string) => templateDirs.find((d) => d === "" || p === d || p.startsWith(d + "/"));
  const groups = new Map<string, SourceFile[]>();
  for (const f of clean) {
    const d = owner(dirName(f.path)) ?? dirName(f.path);
    if (!groups.has(d)) groups.set(d, []);
    groups.get(d)!.push(f);
  }
  return [...groups.entries()]
    .filter(([d, fs]) => templateDirs.includes(d) || (d !== "" && fs.some((f) => IMG.test(f.path))))
    .map(([dir, fs]) => ({ dir: dir || rootName, files: fs }))
    .sort((a, b) => a.dir.localeCompare(b.dir, undefined, { numeric: true }));
}

export async function scanSources(
  groups: TemplateSource[], opts: ScanOptions, onProgress?: (done: number, total: number) => void,
): Promise<{ rows: Row[]; sources: Map<string, TemplateSource> }> {
  const rows: Row[] = [];
  const sources = new Map<string, TemplateSource>();
  let done = 0;
  for (const g of groups) {
    const folder = fileName(g.dir);
    const templates = g.files
      .filter((f) => isTemplate(f.path))
      .sort((a, b) => a.path.localeCompare(b.path))
      .map((f) => {
        const name = fileName(f.path);
        return { path: f.path.replace(/\//g, "\\"), oldName: name, newName: renameFile(name, folderPrefix(folder, opts.prefix)) };
      });
    const anchor = templates[0];
    const newFolder = anchor ? base(anchor.newName) : batchPrefixOf(folder) ? folder : opts.prefix + stripLeadingNumber(stripPrefix(folder, opts.prefix));

    const preview = pickPreview(g.files);
    let keywords: string[] = [];
    let size = "";
    let pages = "";
    let pagesUnknown = false;
    let metaTitle = "";
    if (preview) {
      try {
        const meta = readJpegMeta(new Uint8Array(await (await preview.blob()).arrayBuffer()));
        [size, pages] = splitComment(meta.comment);
        keywords = fitKeywords(cleanKeywords(meta.keywords, [size, pages]));
        metaTitle = meta.title;
      } catch { /* unreadable JPG: the checker will flag the empty cells */ }
    }
    // No size in the preview: read it from the template file, the way the generator does.
    // An InDesign file is always read: its own page count is right, a count typed in the preview may not be.
    const indesign = !!anchor && /\.(indt|indd)$/i.test(anchor.path);
    if ((!size || indesign) && anchor) {
      const tf = g.files.find((f) => f.path.replace(/\//g, "\\") === anchor.path);
      const [fileSize, filePages] = tf ? splitComment(await artInfoFromBlob(await tf.blob())) : ["", ""];
      if (!size) [size, pages] = [fileSize, filePages];
      else if (filePages) pages = filePages;
      // Size found but no page count (it could not be counted for certain): leave Pages empty so the sheet asks
      // for it, instead of quietly filling in the default "01 Page".
      if (size && !pages) pagesUnknown = true;
    }

    const nameTitle = withoutBatchPrefix(newFolder, opts.prefix).trim() || newFolder;
    const title = metaTitle || nameTitle;
    const category = detectCategory(title) || detectCategory(nameTitle);
    const id = newId();
    sources.set(id, g);
    rows.push({
      id,
      folder,
      newFolder,
      templates,
      preview: preview ? URL.createObjectURL(await preview.blob()) : undefined,
      previewName: preview ? fileName(preview.path) : undefined,
      filename: `${newFolder}.zip`,
      title,
      category,
      keywords,
      size,
      colorspace: size ? detectColorspace(size) : "RGB",
      pages: pages || (pagesUnknown ? "" : opts.defaultPages),
      disclaimer: autoDisclaimer(category, title),
    });
    onProgress?.(++done, groups.length);
  }
  return { rows, sources };
}

/** Recalculate names after the prefix changes, keeping the user's own edits to the title. */
export function applyPrefix(rows: Row[], oldPrefix: string, prefix: string): Row[] {
  return rows.map((r) => {
    if (!r.folder) return r; // hand-typed rows
    // oldName is always the name on disk, so the new name is rebuilt from it.
    const templates = r.templates.map((t) => ({ ...t, newName: renameFile(t.oldName, folderPrefix(r.folder, prefix)) }));
    const newFolder = templates[0] ? base(templates[0].newName) : batchPrefixOf(r.folder) ? r.folder : prefix + stripLeadingNumber(stripPrefix(r.folder, oldPrefix));
    const autoFile = `${r.newFolder}.zip`;
    const filename = r.filename === autoFile ? `${newFolder}.zip` : r.filename;
    return { ...r, templates, newFolder, filename };
  });
}

/**
 * The files of one Adobe Stock upload ZIP: the template folder renamed to the ZIP name, the template
 * file renamed to match, every other file (previews, links, fonts) kept as it is.
 */
export function uploadEntries(row: Row, src: TemplateSource) {
  const zipBase = row.filename.replace(/\.zip$/i, "");
  const tpl = new Map(row.templates.map((t) => [t.path, t.newName]));
  return src.files.map((f) => {
    const rel = src.dir && f.path.startsWith(src.dir + "/") ? f.path.slice(src.dir.length + 1) : fileName(f.path);
    const renamed = tpl.get(f.path.replace(/\//g, "\\"));
    const relOut = renamed ? (rel.includes("/") ? rel.slice(0, rel.lastIndexOf("/") + 1) : "") + renamed : rel;
    return { name: `${zipBase}/${relOut}`, file: f };
  });
}
