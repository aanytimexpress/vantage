// Chrome / Edge: the user picks the batch folder once (with permission to edit). The folder is read, the
// template folders and files are renamed, hidden system files are removed, and only then is the sheet filled.
import { Row, TEMPLATE_EXTS, stripLeadingNumber, stripPrefix } from "./metadata";
import { SourceFile, TemplateSource, batchPrefixOf, folderPrefix, newId, renameFile } from "./scan";

type Dir = any; // FileSystemDirectoryHandle

const ext = (n: string) => (n.lastIndexOf(".") > -1 ? n.slice(n.lastIndexOf(".")).toLowerCase() : "");
const base = (n: string) => (n.lastIndexOf(".") > -1 ? n.slice(0, n.lastIndexOf(".")) : n);
const fileName = (p: string) => p.slice(p.lastIndexOf("/") + 1);

/** Every file under the picked folder, paths relative to it. Each file is read only when it is needed. */
export async function readFolder(root: Dir, onCount?: (n: number) => void): Promise<SourceFile[]> {
  const out: SourceFile[] = [];
  const walk = async (dir: Dir, prefix: string) => {
    for await (const [name, h] of dir.entries()) {
      if (h.kind === "directory") { await walk(h, `${prefix}${name}/`); continue; }
      const file: File = await h.getFile();
      out.push({ path: prefix + name, size: file.size, blob: async () => h.getFile() });
      if (out.length % 25 === 0) onCount?.(out.length);
    }
  };
  await walk(root, "");
  onCount?.(out.length);
  return out;
}

/** Just enough of a row to rename on disk: old and new folder and template names. */
export function planRows(groups: TemplateSource[], prefix: string): { rows: Row[]; sources: Map<string, TemplateSource> } {
  const rows: Row[] = [];
  const sources = new Map<string, TemplateSource>();
  for (const g of groups) {
    const folder = fileName(g.dir);
    const templates = g.files
      .filter((f) => TEMPLATE_EXTS.includes(ext(f.path)))
      .sort((a, b) => a.path.localeCompare(b.path))
      .map((f) => ({ path: f.path.replace(/\//g, "\\"), oldName: fileName(f.path), newName: renameFile(fileName(f.path), folderPrefix(folder, prefix)) }));
    const newFolder = templates[0] ? base(templates[0].newName) : batchPrefixOf(folder) ? folder : prefix + stripLeadingNumber(stripPrefix(folder, prefix));
    const id = newId();
    sources.set(id, g);
    rows.push({
      id, folder, newFolder, templates, filename: `${newFolder}.zip`, title: "", category: "",
      keywords: [], size: "", colorspace: "RGB", pages: "", disclaimer: "",
    });
  }
  return { rows, sources };
}

/** Write permission for a folder picked earlier; asks the user only when Chrome needs it again. */
export async function canWrite(h: Dir): Promise<boolean> {
  const o = { mode: "readwrite" };
  if (typeof h.queryPermission !== "function") return true; // no permission model (private storage)
  try {
    if ((await h.queryPermission(o)) === "granted") return true;
    return (await h.requestPermission?.(o)) === "granted";
  } catch { return false; }
}

// The last folder is kept in this browser (IndexedDB), so the folder dialog opens right there next time.
const DB = "tcsv-handles";
function idb(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore("h");
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
export async function saveFolder(h: Dir) {
  try {
    const db = await idb();
    await new Promise((res, rej) => { const t = db.transaction("h", "readwrite"); t.objectStore("h").put(h, "root"); t.oncomplete = () => res(null); t.onerror = () => rej(t.error); });
  } catch { /* private mode: the dialog just opens in its default place */ }
}
export async function loadFolder(): Promise<Dir | null> {
  try {
    const db = await idb();
    return await new Promise((res) => { const g = db.transaction("h").objectStore("h").get("root"); g.onsuccess = () => res(g.result || null); g.onerror = () => res(null); });
  } catch { return null; }
}
