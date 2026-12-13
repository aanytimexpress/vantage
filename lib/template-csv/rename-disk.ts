// Renames the template folders and template files on the user's own PC (Chrome / Edge only).
// A folder picked with <input webkitdirectory> is read-only, so the user picks the same folder once
// more through showDirectoryPicker and allows "edit". Nothing is ever deleted before its copy is complete.
import { Row } from "./metadata";
import { SourceFile, TemplateSource } from "./scan";

type Dir = any; // FileSystemDirectoryHandle
type FileH = any; // FileSystemFileHandle

export const canRenameOnDisk = () => typeof window !== "undefined" && typeof (window as any).showDirectoryPicker === "function";

async function exists(dir: Dir, name: string) {
  try { await dir.getFileHandle(name); return true; } catch { /* not a file */ }
  try { await dir.getDirectoryHandle(name); return true; } catch { /* not a folder */ }
  return false;
}

async function walkTo(root: Dir, parts: string[]): Promise<Dir> {
  let d = root;
  for (const p of parts) d = await d.getDirectoryHandle(p);
  return d;
}

async function renameFileIn(dir: Dir, from: string, to: string) {
  const fh: FileH = await dir.getFileHandle(from);
  if (typeof fh.move === "function") {
    try { await fh.move(to); return; } catch { /* older Chrome: copy below */ }
  }
  const nh: FileH = await dir.getFileHandle(to, { create: true });
  const w = await nh.createWritable();
  await (await fh.getFile()).stream().pipeTo(w);
  await dir.removeEntry(from);
}

// Windows / macOS system files: never copied (Chrome refuses to create some of them), deleted with the old folder.
const JUNK = /^(thumbs\.db|desktop\.ini|\.ds_store|ehthumbs\.db)$|^\._/i;
let junkLeftBehind = 0; // hidden files not copied into a renamed folder (removed with the old folder)

async function copyDir(src: Dir, dst: Dir) {
  for await (const [name, h] of src.entries()) {
    if (h.kind === "file") {
      if (JUNK.test(name)) { junkLeftBehind++; continue; }
      const file: File = await h.getFile();
      const nh = await dst.getFileHandle(name, { create: true });
      const w = await nh.createWritable();
      await file.stream().pipeTo(w);
      const copied: File = await nh.getFile();
      if (copied.size !== file.size) throw new Error(`${name} was not copied completely`);
    } else {
      await copyDir(h, await dst.getDirectoryHandle(name, { create: true }));
    }
  }
}

/** Deletes Windows / macOS hidden system files in the folder and every subfolder. Adobe Stock rejects folders that hold them. */
async function cleanJunk(dir: Dir, problems: string[], path = ""): Promise<number> {
  const entries: [string, any][] = [];
  for await (const e of dir.entries()) entries.push(e);
  let n = 0;
  for (const [name, h] of entries) {
    if (h.kind === "file") {
      if (!JUNK.test(name)) continue;
      try { await dir.removeEntry(name); n++; } catch (e) { problems.push(`${path}${name} could not be deleted because ${reason(e)}.`); }
    } else {
      n += await cleanJunk(h, problems, `${path}${name}/`);
    }
  }
  return n;
}

const reason = (e: any) => {
  const n = e?.name || "";
  if (n === "NoModificationAllowedError" || n === "InvalidModificationError") return "a file in it is open in another program (Photoshop, Illustrator, InDesign, Explorer preview)";
  if (n === "NotAllowedError" || n === "SecurityError") return "Chrome did not get permission to change it";
  if (n === "QuotaExceededError") return "the disk is full";
  return e?.message || n || "unknown error";
};

/**
 * Chrome cannot rename a folder directly, so the folder is copied to the new name and the old one is removed.
 * If the copy fails, the half-made copy is removed and the old folder stays untouched.
 * Returns a note when the new folder is complete but the old one could not be deleted.
 */
async function renameDirIn(parent: Dir, from: string, to: string): Promise<string | null> {
  const dh: Dir = await parent.getDirectoryHandle(from);
  if (await exists(parent, to)) throw new Error(`a folder named "${to}" already exists (two templates get the same name). Left as it is; rename one of them by hand`);
  if (typeof dh.move === "function") {
    try {
      await dh.move(to);
      if (!(await exists(parent, from)) && (await exists(parent, to))) return null;
    } catch { /* not supported for folders: copy below */ }
  }
  // Never copy into a folder that already exists: two templates with the same name would overwrite each other.
  if (await exists(parent, to)) throw new Error(`a folder named "${to}" already exists (two templates get the same name). Left as it is; rename one of them by hand`);
  try {
    await copyDir(dh, await parent.getDirectoryHandle(to, { create: true }));
  } catch (e) {
    try { await parent.removeEntry(to, { recursive: true }); } catch { /* ignore */ }
    throw new Error(`could not copy the folder: ${reason(e)}`);
  }
  try {
    await parent.removeEntry(from, { recursive: true });
  } catch (e) {
    return `New folder "${to}" is ready, but the old folder "${from}" could not be deleted because ${reason(e)}. Close it and delete the old folder by hand.`;
  }
  return null;
}

async function fileAt(root: Dir, path: string): Promise<File> {
  const parts = path.split("/");
  const dir = await walkTo(root, parts.slice(0, -1));
  return (await dir.getFileHandle(parts[parts.length - 1])).getFile();
}

export type RenameResult = { rows: Row[]; sources: Map<string, TemplateSource>; done: number; problems: string[]; total: number; cleaned: number };

/**
 * root: the folder the user picked again (the same one they added). rows/sources: current sheet.
 * Returns updated rows (folder and file names now match the disk) and sources that read the renamed files.
 */
export async function renameOnDisk(
  root: Dir, rows: Row[], sources: Map<string, TemplateSource>, onStep?: (n: number, total: number, what?: string) => void,
): Promise<RenameResult> {
  const problems: string[] = [];
  const outRows: Row[] = [];
  const outSources = new Map(sources);
  let done = 0;
  let total = 0;
  junkLeftBehind = 0;
  let step = 0;
  for (const r of rows) {
    onStep?.(++step, rows.length);
    const src = sources.get(r.id);
    if (!src || !r.templates.length) { outRows.push(r); continue; }
    const tplParts = r.templates[0].path.split("\\");
    const dirParts = tplParts.slice(0, -1); // template folder, relative to the picked root
    const renamedFiles = new Map<string, string>(); // old "/" path -> new file name
    try {
      for (const t of r.templates) {
        if (t.oldName === t.newName) continue;
        total++;
        const tDir = await walkTo(root, t.path.split("\\").slice(0, -1));
        if (await exists(tDir, t.newName)) { problems.push(`${t.newName} already exists, left as it is.`); continue; }
        try { await renameFileIn(tDir, t.oldName, t.newName); }
        catch (e) { problems.push(`${t.oldName}: ${reason(e)}`); continue; }
        renamedFiles.set(t.path.replace(/\\/g, "/"), t.newName);
        done++;
      }
    } catch (e: any) {
      problems.push(`${r.folder}: ${e?.message || "could not rename the template file"}`);
      outRows.push(r);
      continue;
    }

    // the folder itself (not when the templates sit directly in the picked folder)
    let newDirParts = dirParts;
    const oldFolder = dirParts[dirParts.length - 1];
    if (dirParts.length && r.newFolder && oldFolder !== r.newFolder) {
      total++;
      onStep?.(step, rows.length, `Renaming folder ${oldFolder}`);
      try {
        const parent = await walkTo(root, dirParts.slice(0, -1));
        const before = junkLeftBehind;
        const note = await renameDirIn(parent, oldFolder, r.newFolder);
        if (note) junkLeftBehind = before; // old folder still there: its hidden files are cleaned below
        newDirParts = [...dirParts.slice(0, -1), r.newFolder];
        done++;
        if (note) problems.push(note);
      } catch (e: any) {
        problems.push(`Folder "${oldFolder}": ${e?.message || reason(e)}`);
      }
    }

    // new paths for this row's files, so the upload ZIPs read the renamed files
    const oldDir = dirParts.join("/");
    const newDir = newDirParts.join("/");
    const moveDir = (p: string) => (oldDir && (p === oldDir || p.startsWith(oldDir + "/")) ? newDir + p.slice(oldDir.length) : p);
    const files: SourceFile[] = src.files.map((f) => {
      const nn = renamedFiles.get(f.path);
      const p1 = nn ? f.path.slice(0, f.path.lastIndexOf("/") + 1) + nn : f.path;
      const path = moveDir(p1);
      return { path, size: f.size, blob: () => fileAt(root, path) };
    });
    outSources.set(r.id, { dir: newDir || src.dir, files });
    const templates = r.templates.map((t) => {
      const fixed = renamedFiles.has(t.path.replace(/\\/g, "/")) ? t.newName : t.oldName;
      const p = moveDir(t.path.replace(/\\/g, "/").replace(/[^/]+$/, fixed));
      return { path: p.replace(/\//g, "\\"), oldName: fixed, newName: t.newName };
    });
    outRows.push({ ...r, templates, folder: newDirParts.length ? newDirParts[newDirParts.length - 1] : r.folder });
  }
  onStep?.(rows.length, rows.length, "Removing hidden Windows files");
  let cleaned = 0;
  try { cleaned = await cleanJunk(root, problems); } catch (e) { problems.push(`Hidden files: ${reason(e)}`); }
  return { rows: outRows, sources: outSources, done, problems, total, cleaned: cleaned + junkLeftBehind };
}
