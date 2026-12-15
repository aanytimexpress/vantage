"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Issue, KEYWORD_MAX, Row,
  autoDisclaimer, clean, cleanKeywords, filenameCounts, fitKeywords, rowIssues, toCSV, toRenameBat,
} from "@/lib/template-csv/metadata";
import { ScanOptions, SourceFile, TemplateSource, applyPrefix, emptyRow, groupTemplates, scanSources, uploadEntries } from "@/lib/template-csv/scan";
import { makeZip, readZip } from "@/lib/template-csv/zip";
import { canRenameOnDisk, renameOnDisk } from "@/lib/template-csv/rename-disk";
import { canWrite, loadFolder, planRows, readFolder, saveFolder } from "@/lib/template-csv/folder-flow";
import { Col, InstructionsTab, ListsTab, MetadataGrid, cellPatch, cellValue, focusCell as focusGridCell } from "./SheetViews";
import "./template-csv.css";
import "./template-csv-v2.css";

type View = "form" | "instructions" | "lists";
type Toast = { kind: "ok" | "err" | "info"; text: string } | null;

const LS = "adobe-template-csv:v1";
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
};
function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}

const fromFile = (file: File, path: string): SourceFile => ({ path, size: file.size, blob: async () => file });
const isZipFile = (f: File) => /\.zip$/i.test(f.name);

/** A dropped ZIP, one dropped folder (its contents), or several dropped folders. */
async function readDropped(items: DataTransferItemList): Promise<{ files: SourceFile[]; root: string; zip?: File }> {
  const out: SourceFile[] = [];
  const readAll = async (dir: any): Promise<any[]> => {
    const reader = dir.createReader(); const all: any[] = []; let batch: any[];
    do { batch = await new Promise((res, rej) => reader.readEntries(res, rej)); all.push(...batch); } while (batch.length);
    return all;
  };
  const walk = async (entry: any, prefix: string): Promise<void> => {
    if (entry.isFile) { const file: File = await new Promise((res, rej) => entry.file(res, rej)); out.push(fromFile(file, prefix + entry.name)); }
    else if (entry.isDirectory) for (const e of await readAll(entry)) await walk(e, prefix + entry.name + "/");
  };
  const roots = Array.from(items).map((i) => i.webkitGetAsEntry?.()).filter(Boolean) as any[];
  if (roots.length === 1 && roots[0].isFile && /\.zip$/i.test(roots[0].name)) {
    const zip: File = await new Promise((res, rej) => roots[0].file(res, rej));
    return { files: [], root: zip.name.replace(/\.zip$/i, ""), zip };
  }
  if (roots.length === 1 && roots[0].isDirectory) {
    for (const e of await readAll(roots[0])) await walk(e, "");
    return { files: out, root: roots[0].name };
  }
  for (const r of roots) await walk(r, "");
  return { files: out, root: "Dropped folders" };
}

export default function TemplateCsvTool() {
  const [rows, setRows] = useState<Row[]>([]);
  const [date, setDate] = useState(today());
  const [batch, setBatch] = useState("");
  const [prefix, setPrefix] = useState("");
  const [prefixEdited, setPrefixEdited] = useState(false);
  const defaultPages = "01 Page";
  const [rootName, setRootName] = useState("");
  const [view, setView] = useState<View>("form");
  const [sel, setSel] = useState<{ id: string; col: Col } | null>(null);
  const [scanning, setScanning] = useState<{ done: number; total: number } | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [toast, setToast] = useState<Toast>(null);
  const [loaded, setLoaded] = useState(false);
  const [fit, setFit] = useState(true);
  const fileInput = useRef<HTMLInputElement>(null);
  const zipInput = useRef<HTMLInputElement>(null);
  const sources = useRef(new Map<string, TemplateSource>());
  const zipIds = useRef(new Set<string>());
  const [diskOk, setDiskOk] = useState(false);
  useEffect(() => setDiskOk(canRenameOnDisk()), []);
  const [building, setBuilding] = useState("");
  const rootHandle = useRef<any>(null); // the batch folder picked once (Chrome / Edge), used for every later step
  const lastFolder = useRef<any>(null); // last batch folder from an earlier visit: the folder dialog opens there
  useEffect(() => { loadFolder().then((h) => { lastFolder.current = h; }); }, []);
  const [progress, setProgress] = useState<{ label: string; pct: number } | null>(null);
  const [renameNotes, setRenameNotes] = useState<{ ok: boolean; text: string; items: string[] } | null>(null);
  const prevPrefix = useRef("");
  const grid = useRef<HTMLDivElement>(null);

  // restore this browser's own work (each visitor has their own copy: nothing is shared between users)
  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(LS) || "{}");
      if (Array.isArray(s.rows)) setRows(s.rows.map((r: Row) => ({ ...r, preview: undefined, keywords: fitKeywords(r.keywords || []) })));
      if (s.batch) setBatch(s.batch);
      // A saved date only comes back while a sheet is still open; an empty sheet starts on today.
      if (s.date && Array.isArray(s.rows) && s.rows.length) setDate(s.date);
      if (s.rootName) setRootName(s.rootName);
      if (s.prefix !== undefined && s.prefixEdited) { setPrefix(s.prefix); setPrefixEdited(true); }
      prevPrefix.current = s.prefix || "";
    } catch { /* ignore */ }
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(LS, JSON.stringify({
        rows: rows.map(({ preview, ...r }) => r), batch, date, rootName, prefix, prefixEdited,
      }));
    } catch { /* storage full or blocked: work continues in memory */ }
  }, [rows, batch, date, rootName, prefix, prefixEdited, loaded]);

  useEffect(() => { if (!prefixEdited) setPrefix(batch ? `${date}_Batch${batch}_` : ""); }, [date, batch, prefixEdited]);
  useEffect(() => {
    if (!loaded) return;
    if (prevPrefix.current !== prefix) setRows((r) => applyPrefix(r, prevPrefix.current, prefix));
    prevPrefix.current = prefix;
  }, [prefix, loaded]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 4500); return () => clearTimeout(t); }, [toast]);

  const opts: ScanOptions = { prefix, defaultPages };
  // CSV file name, as in the approved batches: AdobeStockTemplates_MetadataForm_<year of the Date box>
  const csvBase = `AdobeStockTemplates_MetadataForm_${date.match(/^\d{4}/)?.[0] || new Date().getFullYear()}`;

  const counts = useMemo(() => filenameCounts(rows), [rows]);
  const issues = useMemo(() => {
    const m = new Map<string, Issue[]>();
    for (const r of rows) m.set(r.id, rowIssues(r, counts));
    return m;
  }, [rows, counts]);
  const errorList = useMemo(() => rows.flatMap((r, i) => (issues.get(r.id) || []).map((x) => ({ ...x, id: r.id, rowNo: i + 3 }))), [rows, issues]);
  const errors = errorList.filter((e) => e.level === "error");
  const warnings = errorList.filter((e) => e.level === "warn");

  const runScan = useCallback(async (input: { files: SourceFile[]; root: string; zip?: File }) => {
    setScanning({ done: 0, total: 0 });
    try {
      let files = input.files;
      if (input.zip) {
        const entries = await readZip(input.zip);
        files = entries.map((e) => ({ path: e.path, size: e.size, blob: e.blob }));
      }
      const groups = groupTemplates(files, input.root);
      const { rows: added, sources: found } = await scanSources(groups, opts, (done, total) => setScanning({ done, total }));
      if (!added.length) { setToast({ kind: "err", text: "No template folders found. Choose the folder (or the generator ZIP) that holds one subfolder per template." }); return; }
      setRootName(input.root);
      found.forEach((v, k) => { sources.current.set(k, v); if (input.zip) zipIds.current.add(k); else zipIds.current.delete(k); });
      setRows((cur) => {
        // same folder added again: replace those rows instead of duplicating them
        const names = new Set(added.map((a) => a.folder));
        return [...cur.filter((c) => !names.has(c.folder)), ...added];
      });
      setView("form");
      setToast({ kind: "ok", text: `${added.length} template${added.length > 1 ? "s" : ""} added from "${input.root}".` });
    } catch (e: any) {
      setToast({ kind: "err", text: e?.message || "Could not read that folder." });
    } finally { setScanning(null); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefix]);

  // Chrome / Edge: one pick does everything. 1) read the folder 2) rename folders + template files and
  // remove hidden system files 3) fill the sheet. A new pick replaces the sheet with that folder.
  const batchInput = useRef<HTMLInputElement>(null);
  const processFolder = async (root: any) => {
    // The name every folder gets. If the Prefix box was emptied by hand, the date + Batch no. are used.
    const usePrefix = clean(prefix) || (batch ? `${date}_Batch${batch}_` : "");
    if (!batch || !usePrefix) { setToast({ kind: "err", text: "Write the Batch no. first, so the folders get the right name." }); batchInput.current?.focus(); return; }
    if (usePrefix !== prefix) { setPrefixEdited(false); setPrefix(usePrefix); }
    if (!(await canWrite(root))) { setRenameNotes({ ok: false, text: "Chrome did not get permission to edit this folder, so nothing was changed. Add the folder again and choose \"Edit files\".", items: [] }); return; }
    setScanning({ done: 0, total: 0 });
    setRenameNotes(null);
    try {
      setProgress({ label: `Reading "${root.name}"`, pct: 1 });
      const files = await readFolder(root, (n) => setProgress({ label: `Reading "${root.name}": ${n} files`, pct: 3 }));
      const groups = groupTemplates(files, root.name);
      if (!groups.length) { setToast({ kind: "err", text: "No template folders found. Choose the batch folder that holds one subfolder per template." }); return; }
      const plan = planRows(groups, usePrefix);
      const already = plan.rows.filter((r) => r.folder === r.newFolder && r.templates.every((t) => t.oldName === t.newName)).length;
      const res = await renameOnDisk(root, plan.rows, plan.sources, (n, t, what) =>
        setProgress({ label: what ? `${what}` : `Renaming ${n} of ${t}`, pct: 5 + (40 * n) / Math.max(t, 1) }));
      const renamedGroups = plan.rows.map((r) => res.sources.get(r.id)!).filter(Boolean);
      const { rows: added, sources: found } = await scanSources(renamedGroups, { ...opts, prefix: usePrefix }, (done, total) => {
        setScanning({ done, total });
        setProgress({ label: `Reading metadata ${done} of ${total}`, pct: 45 + (55 * done) / Math.max(total, 1) });
      });
      rootHandle.current = root;
      lastFolder.current = root;
      saveFolder(root);
      sources.current.clear(); zipIds.current.clear();
      found.forEach((v, k) => sources.current.set(k, v));
      setRows(added);
      setRootName(root.name);
      setView("form");
      setProgress({ label: "Done", pct: 100 });
      const skipped = already ? ` ${already} already had a batch name and were skipped.` : "";
      setRenameNotes(res.problems.length
        ? { ok: false, text: `${added.length} templates in the sheet. Name used: ${usePrefix}. ${res.done} of ${res.total} names changed, ${res.cleaned} hidden Windows files removed.${skipped} These need a look:`, items: res.problems }
        : { ok: true, text: `${added.length} templates in the sheet. Name used: ${usePrefix}. ${res.done} folder and file names changed, ${res.cleaned} hidden Windows files removed in "${root.name}".${skipped} Preview images keep their names.`, items: [] });
    } catch (e: any) {
      setRenameNotes({ ok: false, text: e?.message || "Could not read that folder.", items: [] });
    } finally { setScanning(null); setTimeout(() => setProgress(null), 900); }
  };
  const addFolder = async () => {
    if (!diskOk) { fileInput.current?.click(); return; }
    if (!batch) { setToast({ kind: "err", text: "Write the Batch no. first, so the folders get the right name." }); batchInput.current?.focus(); return; }
    try {
      const last = rootHandle.current || lastFolder.current;
      const root = await (window as any).showDirectoryPicker({ id: "tcsv-src", mode: "readwrite", ...(last ? { startIn: last } : {}) });
      await processFolder(root);
    } catch (e: any) {
      if (e?.name !== "AbortError") setToast({ kind: "err", text: e?.message || "Could not open that folder." });
    }
  };

  const onPick = (list: FileList | null) => {
    if (!list?.length) return;
    const arr = Array.from(list);
    if (arr.length === 1 && isZipFile(arr[0])) { runScan({ files: [], root: arr[0].name.replace(/\.zip$/i, ""), zip: arr[0] }); return; }
    const all = arr.map((file) => {
      const parts = ((file as any).webkitRelativePath as string || file.name).split("/");
      return { sf: fromFile(file, parts.slice(1).join("/") || file.name), root: parts.length > 1 ? parts[0] : "Files" };
    });
    runScan({ files: all.map((a) => a.sf), root: all[0].root });
  };

  // Changing the category also switches the disclaimer (mockup vs other), unless it was set by hand.
  const update = (id: string, patch: Partial<Row>) => setRows((rs) => rs.map((r) => {
    if (r.id !== id) return r;
    const next = { ...r, ...patch };
    if (patch.category !== undefined && patch.disclaimer === undefined && r.disclaimer === autoDisclaimer(r.category, r.title)) {
      next.disclaimer = autoDisclaimer(next.category, next.title);
    }
    return next;
  }));
  const removeRow = (id: string) => { sources.current.delete(id); zipIds.current.delete(id); setRows((rs) => rs.filter((r) => r.id !== id)); };
  const addRow = () => { const r = emptyRow(opts); setRows((rs) => [...rs, r]); setView("form"); setTimeout(() => focusCell(r.id, "A"), 30); };
  const clearAll = () => { if (rows.length && confirm("Clear all rows from this sheet?")) { setRows([]); setRootName(""); setSel(null); setDate(today()); sources.current.clear(); } };

  const focusCell = (id: string, col: Col) => {
    setView("form");
    setSel({ id, col });
    focusGridCell(grid, id, col);
  };

  const tidyKeywords = (id: string) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, keywords: fitKeywords(cleanKeywords(r.keywords)) } : r)));

  const exportCsv = async () => {
    if (!rows.length) return;
    if (errors.length) { setToast({ kind: "err", text: `Fix ${errors.length} error${errors.length > 1 ? "s" : ""} first. Adobe Stock rejects the file otherwise.` }); focusCell(errors[0].id, errors[0].col); return; }
    // tidy every row exactly like the export so what is downloaded is what was checked
    const tidy = rows.map((r) => ({ ...r, keywords: cleanKeywords(r.keywords) }));
    const csv = toCSV(tidy);
    if (new Blob([csv]).size > 1_000_000) { setToast({ kind: "err", text: "CSV is over 1 MB. Split it into two batches." }); return; }
    const name = csvBase;
    // Saved straight into the batch folder that was picked (Chrome / Edge); otherwise a normal download.
    const root = rootHandle.current;
    if (root && (await canWrite(root))) {
      try {
        const fh = await root.getFileHandle(`${name}.csv`, { create: true });
        const w = await fh.createWritable(); await w.write(csv); await w.close();
        setRenameNotes({ ok: true, text: `CSV saved in your folder "${root.name}" as ${name}.csv (${rows.length} templates). Upload it in the Adobe Stock Contributor Portal.`, items: [] });
        return;
      } catch { /* folder gone or locked: fall back to a normal download */ }
    }
    download(`${name}.csv`, csv, "text/csv;charset=utf-8");
    setToast({ kind: "ok", text: `CSV downloaded: ${rows.length} templates. Upload it in the Adobe Stock Contributor Portal.` });
  };

  // Builds one Adobe Stock upload ZIP per template, named exactly like column A, plus the CSV.
  // Chrome/Edge: written straight into a folder the user picks. Other browsers: one ZIP that holds them all.
  const packable = rows.filter((r) => sources.current.has(r.id));
  const buildZips = async () => {
    if (!packable.length) { setToast({ kind: "err", text: "Add the folder or generator ZIP again to build the upload ZIPs (files are not kept after a page reload)." }); return; }
    if (errors.length) { setToast({ kind: "err", text: `Fix ${errors.length} error${errors.length > 1 ? "s" : ""} first, so every ZIP name matches the CSV.` }); focusCell(errors[0].id, errors[0].col); return; }
    const csv = toCSV(rows.map((r) => ({ ...r, keywords: cleanKeywords(r.keywords) })));
    const csvName = `${csvBase}.csv`;
    const total = packable.reduce((n, r) => n + sources.current.get(r.id)!.files.reduce((m, f) => m + f.size, 0), 0);
    let doneBytes = 0;
    const tick = (n: number) => {
      doneBytes += n;
      const pct = Math.min(99, (doneBytes / Math.max(total, 1)) * 100);
      setBuilding(`Building ZIPs ${Math.round(pct)}%`);
      setProgress({ label: "Building upload ZIPs", pct });
    };
    const zipFor = async (r: Row) => {
      const entries = uploadEntries(r, sources.current.get(r.id)!);
      const files = await Promise.all(entries.map(async (e) => ({ name: e.name, blob: await e.file.blob() })));
      return makeZip(files, tick);
    };
    const picker = (window as any).showDirectoryPicker;
    try {
      setBuilding("Building ZIPs 0%");
      if (picker) {
        const dir = await picker({ id: "tcsv-out", mode: "readwrite", ...(rootHandle.current ? { startIn: rootHandle.current } : {}) });
        for (const r of packable) {
          const blob = await zipFor(r);
          const fh = await dir.getFileHandle(r.filename, { create: true });
          const w = await fh.createWritable(); await w.write(blob); await w.close();
        }
        const ch = await dir.getFileHandle(csvName, { create: true });
        const cw = await ch.createWritable(); await cw.write(csv); await cw.close();
        setToast({ kind: "ok", text: `${packable.length} upload ZIPs and the CSV were saved to the folder you picked.` });
      } else {
        const inner: { name: string; blob: Blob }[] = [];
        for (const r of packable) inner.push({ name: r.filename, blob: await zipFor(r) });
        inner.push({ name: csvName, blob: new Blob([csv], { type: "text/csv" }) });
        const all = await makeZip(inner);
        const url = URL.createObjectURL(all);
        const a = Object.assign(document.createElement("a"), { href: url, download: `${csvName.replace(/\.csv$/, "")} - Adobe upload.zip` });
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
        setToast({ kind: "ok", text: `Downloaded ${packable.length} upload ZIPs and the CSV in one file. Unzip it once, then upload the ZIPs.` });
      }
    } catch (e: any) {
      if (e?.name !== "AbortError") setToast({ kind: "err", text: e?.message || "The ZIPs could not be built." });
    } finally { setBuilding(""); setProgress(null); }
  };

  // Rows whose folder or template file on the PC still has the old name.
  const needsRename = (r: Row) => r.templates.some((t) => t.oldName !== t.newName) || (!!r.folder && r.templates.length > 0 && r.newFolder !== r.folder);
  const folderRows = rows.filter((r) => sources.current.has(r.id) && !zipIds.current.has(r.id));
  const diskRows = folderRows.filter(needsRename);
  const renameDisk = async () => {
    if (!folderRows.length) return;
    if (diskRows.length && errors.length) { setToast({ kind: "err", text: `Fix ${errors.length} error${errors.length > 1 ? "s" : ""} first, so the new names are final.` }); focusCell(errors[0].id, errors[0].col); return; }
    try {
      const root = rootHandle.current && (await canWrite(rootHandle.current))
        ? rootHandle.current
        : await (window as any).showDirectoryPicker({ id: "tcsv-src", mode: "readwrite" });
      rootHandle.current = root;
      if (rootName && root.name !== rootName && !confirm(`You picked "${root.name}", but the sheet was filled from "${rootName}". Rename inside "${root.name}" anyway?`)) return;
      setBuilding("Renaming on your PC...");
      setRenameNotes(null);
      const res = await renameOnDisk(root, folderRows, sources.current, (n, t, what) => {
        setBuilding(`Renaming on your PC ${n}/${t}${what ? ` - ${what}` : ""}`);
        setProgress({ label: what || `Renaming ${n} of ${t}`, pct: (95 * n) / Math.max(t, 1) });
      });
      res.sources.forEach((v, k) => sources.current.set(k, v));
      const byId = new Map(res.rows.map((r) => [r.id, r]));
      setRows((cur) => cur.map((r) => byId.get(r.id) ?? r));
      setRootName(root.name);
      // kept on screen (not a toast) so nothing is missed
      setRenameNotes(res.problems.length
        ? { ok: false, text: `${res.done} of ${res.total} names changed, ${res.cleaned} hidden Windows files removed in "${root.name}". These need a look:`, items: res.problems }
        : { ok: true, text: `Done: ${res.done} folder and file names changed, ${res.cleaned} hidden Windows files (Thumbs.db, desktop.ini) removed in "${root.name}". Preview images keep their names.`, items: [] });
    } catch (e: any) {
      if (e?.name !== "AbortError") setRenameNotes({ ok: false, text: e?.name === "NotAllowedError" ? "Permission was not given, so nothing was renamed. Click the button again and choose \"Edit files\"." : e?.message || "Could not rename the files.", items: [] });
    } finally { setBuilding(""); setProgress(null); }
  };

  const renameCount = rows.reduce((n, r) => n + r.templates.filter((t) => t.oldName !== t.newName).length + (r.folder && r.newFolder !== r.folder ? 1 : 0), 0);
  const selRow = sel ? rows.find((r) => r.id === sel.id) : undefined;
  const selIssues = selRow ? (issues.get(selRow.id) || []).filter((i) => i.col === sel!.col) : [];
  const selRowNo = selRow ? rows.indexOf(selRow) + 3 : 0;

  return (
    <main
      className={`tcsv ${dragOver ? "is-drag" : ""}`}
      onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setDragOver(true); } }}
      onDragLeave={(e) => { if (e.currentTarget === e.target) setDragOver(false); }}
      onDrop={async (e) => {
        e.preventDefault(); setDragOver(false);
        const items = Array.from(e.dataTransfer.items);
        const handleP = items.length === 1 && (items[0] as any).getAsFileSystemHandle ? (items[0] as any).getAsFileSystemHandle() : null;
        const dropped = readDropped(e.dataTransfer.items);
        const h = handleP ? await handleP.catch(() => null) : null;
        if (h && h.kind === "directory") { await processFolder(h); return; }
        runScan(await dropped);
      }}
    >
      <input ref={fileInput} type="file" hidden multiple {...({ webkitdirectory: "", directory: "" } as any)} onChange={(e) => { onPick(e.target.files); e.target.value = ""; }} />
      <input ref={zipInput} type="file" hidden accept=".zip,application/zip" onChange={(e) => { onPick(e.target.files); e.target.value = ""; }} />

      <header className="tcsv-hero">
        <div>
          <span className="tcsv-eyebrow">Stock Contributor Tools</span>
          <h1>Adobe Stock Template CSV</h1>
          <p>Drop your templates folder. The metadata form fills itself from your preview images, checks every cell against Adobe Stock&apos;s rules, and gives you a CSV that uploads first time.</p>
        </div>
        <ol className="tcsv-steps">
          <li className={rows.length ? "done" : "now"}><b>1</b>Add folder</li>
          <li className={rows.length && !errors.length ? "done" : rows.length ? "now" : ""}><b>2</b>Check the sheet</li>
          <li className={rows.length && !errors.length ? "now" : ""}><b>3</b>Download ZIPs + CSV</li>
        </ol>
      </header>

      <section className={`tcsv-controls ${batch ? "" : "needs-batch"}`}>
        <div className="tcsv-once"><b>Batch setup</b><span>Write it once. It is added to every template name.</span></div>
        <label><span>Date {date !== today() && <button className="tcsv-link" onClick={() => setDate(today())}>today</button>}</span><input value={date} inputMode="numeric" maxLength={8} onChange={(e) => setDate(e.target.value.replace(/\D/g, "").slice(0, 8))} /></label>
        <label><span>Batch no.</span><input ref={batchInput} value={batch} placeholder="196" autoFocus onChange={(e) => setBatch(e.target.value.replace(/[^\w-]/g, ""))} /></label>
        <label className="grow">
          <span>Prefix {prefixEdited && <button className="tcsv-link" onClick={() => setPrefixEdited(false)}>auto</button>}</span>
          <input value={prefix} placeholder="20261003_Batch196_" onChange={(e) => { setPrefixEdited(true); setPrefix(e.target.value.replace(/[\\/:*?"<>|]/g, "")); }} />
        </label>
        <div className="tcsv-controls-btns">
          <button className="tcsv-btn primary" onClick={addFolder} disabled={!!scanning}>
            <svg viewBox="0 0 24 24" aria-hidden><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><path d="M12 10v6M9 13h6" /></svg>
            {scanning ? `Reading ${scanning.total ? `${scanning.done}/${scanning.total}` : "..."}` : "Add folder"}
          </button>
          <button className="tcsv-btn" onClick={() => zipInput.current?.click()} disabled={!!scanning}>Add generator ZIP</button>
          <button className="tcsv-btn" onClick={addRow}>+ Row</button>
        </div>
      </section>

      {progress && (
        <div className="tcsv-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress.pct)}>
          <div className="tcsv-progress-top"><b>{progress.label}</b><span>{Math.round(progress.pct)}%</span></div>
          <div className="tcsv-progress-bar"><i style={{ width: `${Math.max(2, progress.pct)}%` }} /></div>
        </div>
      )}

      <section className="tcsv-sheet" aria-label="Metadata form">
        <div className="tcsv-titlebar">
          <div className="tcsv-doc">
            <span className="tcsv-sheeticon" aria-hidden />
            <div>
              <b>AdobeStockTemplates_MetadataForm_Portal</b>
              <small>{rootName ? `${rootName} - ` : ""}{rows.length} template{rows.length === 1 ? "" : "s"}</small>
            </div>
          </div>
          <div className="tcsv-health">
            <div className="tcsv-zoom" role="group" aria-label="Sheet size">
              <button className={fit ? "on" : ""} onClick={() => setFit(true)}>Fit to screen</button>
              <button className={!fit ? "on" : ""} onClick={() => setFit(false)}>100%</button>
            </div>
            {!rows.length ? <span className="chip">Empty</span>
              : errors.length ? <button className="chip bad" onClick={() => focusCell(errors[0].id, errors[0].col)}>{errors.length} error{errors.length > 1 ? "s" : ""} - go to first</button>
              : <span className="chip good">All cells valid</span>}
            {warnings.length > 0 && <span className="chip warn" title={warnings.map((w) => `${w.col}${w.rowNo}: ${w.msg}`).join("\n")}>{warnings.length} note{warnings.length > 1 ? "s" : ""}</span>}
            {rows.length > 0 && <button className="tcsv-link" onClick={clearAll}>Clear</button>}
          </div>
        </div>

        {/* formula bar: full value of the selected cell, handy for long keyword lists */}
        <div className="tcsv-fx">
          <span className="ref">{sel && selRow ? `${sel.col}${selRowNo}` : ""}</span>
          <span className="fx">fx</span>
          {sel && selRow && view === "form" ? (
            <input
              value={cellValue(selRow, sel.col)}
              onChange={(e) => update(selRow.id, cellPatch(sel.col, e.target.value))}
              onBlur={() => sel.col === "D" && tidyKeywords(selRow.id)}
              readOnly={sel.col === "C" || sel.col === "F" || sel.col === "H"}
            />
          ) : <input disabled value="" />}
          {selIssues.length > 0 && <span className={`fx-msg ${selIssues[0].level}`}>{selIssues[0].msg}</span>}
          {sel?.col === "D" && selRow && <span className="fx-count">{selRow.keywords.filter(Boolean).length}/{KEYWORD_MAX}</span>}
        </div>

        {view === "form" && (
          <MetadataGrid
            rows={rows}
            issues={issues}
            sel={sel}
            setSel={setSel}
            update={update}
            removeRow={removeRow}
            onBlurKeywords={tidyKeywords}
            gridRef={grid}
            fit={fit}
            empty={
              <button className="tcsv-drop" onClick={addFolder}>
                <span className="ico" aria-hidden><svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><path d="M12 10v6M9 13l3-3 3 3" /></svg></span>
                <b>Select your templates folder, or the ZIP from the Metadata generator</b>
                <span>Click here or drop it anywhere on this page. Title, keywords, size and pages come from the generator. Every cell stays editable.</span>
              </button>
            }
          />
        )}
        {view === "instructions" && <InstructionsTab />}
        {view === "lists" && <ListsTab />}

        <nav className="tcsv-tabs" aria-label="Sheets">
          <span className="tab-ico" aria-hidden>+</span><span className="tab-ico" aria-hidden>{String.fromCharCode(0x2261)}</span>
          <button className={view === "form" ? "on" : ""} onClick={() => setView("form")}>Portal_MetadataForm</button>
          <button className={`${view === "instructions" ? "on" : ""} tab-gold`} onClick={() => setView("instructions")}>Instructions</button>
          <button className={view === "lists" ? "on" : ""} onClick={() => setView("lists")}>Lists</button>
        </nav>
      </section>

      {errors.length > 0 && (
        <section className="tcsv-issues">
          <h2>Fix before download <span>{errors.length}</span></h2>
          <ul>
            {errors.slice(0, 40).map((e, i) => (
              <li key={i}><button onClick={() => focusCell(e.id, e.col)}><code>{e.col}{e.rowNo}</code>{e.msg}</button></li>
            ))}
            {errors.length > 40 && <li className="more">+{errors.length - 40} more</li>}
          </ul>
        </section>
      )}

      {renameNotes && (
        <section className={`tcsv-issues ${renameNotes.ok ? "tcsv-ok" : ""}`} role="status">
          <h2>{renameNotes.text} <button className="tcsv-link" onClick={() => setRenameNotes(null)}>Close</button></h2>
          {renameNotes.items.length > 0 && <ul>{renameNotes.items.map((t, i) => <li key={i}><span>{t}</span></li>)}</ul>}
        </section>
      )}

      <footer className="tcsv-actions">
        <p>
          {building ? <b>{building}</b>
            : packable.length
              ? <>Next: <b>Upload ZIPs</b> builds one ZIP per template, named exactly like column A, with the renamed template file inside. Upload those and the CSV to Adobe Stock.</>
              : rows.length
                ? <>Add the folder or generator ZIP again to build the upload ZIPs. The CSV works as it is.</>
                : <>Your files never leave your computer. Each visitor works on their own copy of this sheet.</>}
        </p>
        <div>
          {diskOk && folderRows.length > 0 && <button className="tcsv-btn" disabled={!!building} onClick={renameDisk} title="Renames the template folders and files, and deletes Thumbs.db / desktop.ini">{diskRows.length ? `Rename files on PC (${diskRows.length})` : "Clean hidden files on PC"}</button>}
          {renameCount > 0 && (!diskOk || !packable.length) && <button className="tcsv-btn ghost" onClick={() => download(`rename_${(rootName || "batch").replace(/[^\w-]/g, "_")}.bat`, toRenameBat(rows), "application/octet-stream")}>Rename script</button>}
          <button className="tcsv-btn ghost" disabled={!rows.length} onClick={exportCsv}>Download CSV</button>
          <button className={`tcsv-btn primary ${errors.length ? "blocked" : ""}`} disabled={!packable.length || !!building} onClick={buildZips}>
            {errors.length ? `Fix ${errors.length} to continue` : building ? "Working..." : `Upload ZIPs + CSV (${packable.length})`}
          </button>
        </div>
      </footer>

      {dragOver && <div className="tcsv-dropover"><div>Drop to fill the sheet</div></div>}
      {toast && <div className={`tcsv-toast ${toast.kind}`} role="status">{toast.text}</div>}
    </main>
  );
}
