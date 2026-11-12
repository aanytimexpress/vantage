"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FolderArchive,
  GripVertical,
  History,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings2,
  Sparkles,
  Tags,
  Trash2,
  UploadCloud,
  X,
  XCircle,
} from "lucide-react";
import { track } from "@/lib/track";
import { cleanKeywords, findBrand } from "@/lib/adobe-metadata";
import {
  describeArt,
  readArtInfo,
  TEMPLATE_EXT,
  writeJpegMeta,
  writeTemplateMeta,
} from "@/lib/stock-files";
import type JSZip from "jszip";
import "../tools.css";
import "./metadata.css";

const TOOL = "adobe-stock-metadata-generator";
const MAX_KW = 49;
const TYPES = ["image/jpeg", "image/png", "image/webp"];
type Status = "pending" | "processing" | "done" | "failed";
// A template folder from a ZIP: the template file, its JPG previews, and the size/pages line for Comments.
type Bundle = {
  zipId: string;
  folder: string;
  ait: string | null;
  images: string[];
  comment: string;
  written?: string;
};
type Item = {
  id: string;
  file: File;
  thumb: string;
  image?: string;
  status: Status;
  title: string;
  keywords: string[];
  templateType: string;
  error?: string;
  busy?: "" | "all" | "title" | "keywords";
  selected: boolean;
  bundle?: Bundle;
};
const baseName = (path: string) => path.slice(path.lastIndexOf("/") + 1);
// A file name Windows and Adobe Stock both accept: no \ / : * ? " < > | and no dot or space at the end.
const safeName = (s: string) =>
  s
    .replace(/[\\/:*?"<>|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[. ]+$/, "")
    .slice(0, 120);
// The template file is renamed to the title (the extension is kept); until there is a title it keeps its own name.
const aitName = (i: Item) => {
  const file = baseName(i.bundle!.ait!);
  const dot = file.lastIndexOf(".");
  const ext = dot > 0 ? file.slice(dot) : "";
  const name = safeName(i.title);
  return (name || (dot > 0 ? file.slice(0, dot) : file)) + ext;
};
// The name Adobe Stock sees: the template file for a folder, otherwise the image itself.
const nameOf = (i: Item) => (i.bundle?.ait ? aitName(i) : i.file.name);
const isZip = (f: File) => /\.zip$/i.test(f.name) || /zip/.test(f.type);
const downloadBlob = (name: string, blob: Blob) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
};
type Config = {
  configured: boolean;
  maxUploadMb: number;
  maxBatch: number;
  concurrency: number;
  isAdmin: boolean;
};
type Saved = {
  id: number;
  filename: string;
  title: string;
  keywords: string[];
  templateType: string;
  createdAt: string;
};

// Shrinks the preview before sending: the AI only needs ~1600px to read a design, and it keeps requests small.
async function prepare(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1568 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.9).split(",")[1];
}
const csvCell = (v: string) => `"${v.replaceAll('"', '""')}"`;
const download = (name: string, text: string, type: string) => {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
};

function KeywordEditor({
  keywords,
  onChange,
}: {
  keywords: string[];
  onChange: (k: string[]) => void;
}) {
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<number | null>(null);
  const [editText, setEditText] = useState("");
  const drag = useRef<number | null>(null);
  const add = (text: string) => {
    // Adobe Stock keywords are single words: anything typed or pasted is split into words.
    onChange(
      cleanKeywords([...keywords, ...text.split(/[,\n;]+/)], true, MAX_KW),
    );
    setDraft("");
  };
  const move = (from: number, to: number) => {
    if (from === to) return;
    const next = [...keywords];
    const [k] = next.splice(from, 1);
    next.splice(to, 0, k);
    onChange(next);
  };
  const saveEdit = () => {
    if (editing === null) return;
    // An edited keyword that turns into several words replaces the old one with each word, in place.
    const words = cleanKeywords([editText], true);
    const next = [
      ...keywords.slice(0, editing),
      ...words,
      ...keywords.slice(editing + 1),
    ];
    onChange(cleanKeywords(next, true, MAX_KW));
    setEditing(null);
  };
  return (
    <div className="md-kw">
      <div className="md-chips">
        {keywords.map((k, i) => (
          <span
            key={`${k}-${i}`}
            className={`md-chip${i < 10 ? " pri" : ""}`}
            draggable={editing !== i}
            onDragStart={() => {
              drag.current = i;
            }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => {
              if (drag.current !== null) move(drag.current, i);
              drag.current = null;
            }}
          >
            <GripVertical size={12} aria-hidden="true" className="md-grip" />
            <em>{i + 1}</em>
            {editing === i ? (
              <input
                autoFocus
                value={editText}
                onChange={(e) => setEditText(e.target.value)}
                onBlur={saveEdit}
                onKeyDown={(e) => {
                  if (e.key === "Enter") saveEdit();
                  if (e.key === "Escape") setEditing(null);
                }}
                aria-label={`Edit keyword ${i + 1}`}
              />
            ) : (
              <button
                className="md-chip-text"
                onDoubleClick={() => {
                  setEditing(i);
                  setEditText(k);
                }}
                title="Double-click to edit, drag to reorder"
              >
                {k}
              </button>
            )}
            <button
              className="md-chip-x"
              onClick={() => onChange(keywords.filter((_, j) => j !== i))}
              aria-label={`Remove ${k}`}
            >
              ×<X size={12} />
            </button>
          </span>
        ))}
      </div>
      <div className="md-add">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              add(draft);
            }
          }}
          onPaste={(e) => {
            const t = e.clipboardData.getData("text");
            if (/[,\n;]/.test(t)) {
              e.preventDefault();
              add(t);
            }
          }}
          placeholder={
            keywords.length >= MAX_KW
              ? "Keyword limit reached"
              : "Add keywords (Enter or comma)"
          }
          disabled={keywords.length >= MAX_KW}
          aria-label="Add keyword"
        />
        <button
          className="tl-copy"
          onClick={() => add(draft)}
          disabled={!draft.trim() || keywords.length >= MAX_KW}
        >
          <Plus size={13} /> Add
        </button>
      </div>
    </div>
  );
}

export default function AdobeMetadataGenerator() {
  const [config, setConfig] = useState<Config | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [hint, setHint] = useState("");
  const [aiMade, setAiMade] = useState(false);
  const [running, setRunning] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [tab, setTab] = useState<"work" | "history">("work");
  const [history, setHistory] = useState<Saved[] | null>(null);
  const [toast, setToast] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const itemsRef = useRef<Item[]>([]);
  const stop = useRef(false);
  itemsRef.current = items;

  useEffect(() => {
    track(TOOL, "open");
    fetch("/api/tools/adobe-metadata")
      .then((r) => r.json())
      .then(setConfig)
      .catch(() =>
        setConfig({
          configured: false,
          maxUploadMb: 20,
          maxBatch: 200,
          concurrency: 3,
          isAdmin: false,
        }),
      );
  }, []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 2200);
    return () => clearTimeout(t);
  }, [toast]);
  const say = (text: string) => setToast(text);
  const copy = (text: string, what: string) => {
    navigator.clipboard?.writeText(text).then(
      () => say(`${what} copied`),
      () => say("Copy failed"),
    );
  };
  const update = (id: string, changes: Partial<Item>) =>
    setItems((c) => c.map((i) => (i.id === id ? { ...i, ...changes } : i)));

  // Opens a ZIP of template folders. Each folder becomes one item: its preview is analysed by the AI, its
  // template file gives the page size and page count for Comments, and everything is written back on export.
  const zips = useRef(new Map<string, { zip: JSZip; name: string }>());
  const [zipBusy, setZipBusy] = useState("");
  const addZip = async (file: File) => {
    setZipBusy(`Opening ${file.name}…`);
    try {
      const { default: JSZipLib } = await import("jszip");
      const zip = await JSZipLib.loadAsync(file);
      const zipId = crypto.randomUUID();
      zips.current.set(zipId, { zip, name: file.name });
      const groups = new Map<string, string[]>();
      zip.forEach((path, entry) => {
        if (entry.dir || /(^|\/)(__MACOSX|\.)/.test(path)) return;
        const dir = path.includes("/")
          ? path.slice(0, path.lastIndexOf("/"))
          : "";
        groups.set(dir, [...(groups.get(dir) ?? []), path]);
      });
      const accepted: Item[] = [];
      const skipped: string[] = [];
      for (const [dir, paths] of [...groups.entries()].sort((a, b) =>
        a[0].localeCompare(b[0], undefined, { numeric: true }),
      )) {
        const folder = dir || file.name.replace(/\.zip$/i, "");
        const pics = paths.filter((p) => /\.(jpe?g|png|webp)$/i.test(p));
        const preview =
          pics.find((p) => /preview/i.test(baseName(p))) ??
          pics.find((p) => !/thumb/i.test(baseName(p))) ??
          pics[0];
        if (!preview) {
          skipped.push(`${folder}: no preview image`);
          continue;
        }
        if (
          itemsRef.current.length + accepted.length >=
          (config?.maxBatch ?? 200)
        ) {
          skipped.push(`${folder}: batch limit is ${config?.maxBatch ?? 200}`);
          continue;
        }
        const ait = paths.find((p) => TEMPLATE_EXT.test(p)) ?? null;
        setZipBusy(`Reading ${folder}…`);
        let comment = "";
        if (ait) {
          const info = readArtInfo(await zip.file(ait)!.async("uint8array"));
          comment = info ? describeArt(info) : "";
        }
        const ext = preview.split(".").pop()!.toLowerCase();
        const blob = await zip.file(preview)!.async("blob");
        const img = new File([blob], baseName(preview), {
          type:
            ext === "png"
              ? "image/png"
              : ext === "webp"
                ? "image/webp"
                : "image/jpeg",
        });
        accepted.push({
          id: crypto.randomUUID(),
          file: img,
          thumb: URL.createObjectURL(img),
          status: "pending",
          title: "",
          keywords: [],
          templateType: "",
          selected: true,
          bundle: {
            zipId,
            folder,
            ait,
            images: pics.filter((p) => /\.jpe?g$/i.test(p)),
            comment,
          },
        });
      }
      setItems((c) => [...c, ...accepted]);
      say(
        `${accepted.length} template folder${accepted.length === 1 ? "" : "s"} added${skipped.length ? `, ${skipped.length} skipped (${skipped[0]})` : ""}`,
      );
    } catch {
      say(`${file.name} could not be opened as a ZIP`);
    } finally {
      setZipBusy("");
    }
  };

  const add = (all: FileList | File[]) => {
    const files = [...all].filter((f) => !isZip(f));
    for (const z of [...all].filter(isZip)) void addZip(z);
    if (!files.length) return;
    const maxBytes = (config?.maxUploadMb ?? 20) * 1024 * 1024;
    const room = (config?.maxBatch ?? 200) - itemsRef.current.length;
    const skipped: string[] = [];
    const accepted: Item[] = [];
    for (const file of files) {
      if (!TYPES.includes(file.type)) {
        skipped.push(`${file.name}: not JPG, PNG or WebP`);
        continue;
      }
      if (file.size > maxBytes) {
        skipped.push(`${file.name}: over ${config?.maxUploadMb ?? 20} MB`);
        continue;
      }
      if (
        itemsRef.current.some(
          (i) => i.file.name === file.name && i.file.size === file.size,
        ) ||
        accepted.some(
          (i) => i.file.name === file.name && i.file.size === file.size,
        )
      ) {
        skipped.push(`${file.name}: already added`);
        continue;
      }
      if (accepted.length >= room) {
        skipped.push(`${file.name}: batch limit is ${config?.maxBatch ?? 200}`);
        continue;
      }
      accepted.push({
        id: crypto.randomUUID(),
        file,
        thumb: URL.createObjectURL(file),
        status: "pending",
        title: "",
        keywords: [],
        templateType: "",
        selected: true,
      });
    }
    setItems((c) => [...c, ...accepted]);
    if (skipped.length)
      say(
        `Skipped ${skipped.length}: ${skipped[0]}${skipped.length > 1 ? "…" : ""}`,
      );
  };

  const call = useCallback(
    async (item: Item, mode: "all" | "title" | "keywords") => {
      const image = item.image ?? (await prepare(item.file));
      if (!item.image) update(item.id, { image });
      for (let wait = 0; ; wait++) {
        const res = await fetch("/api/tools/adobe-metadata", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            filename: nameOf(item),
            image,
            mime: "image/jpeg",
            mode,
            hint,
            aiMade,
            currentTitle: item.title,
            currentKeywords: item.keywords,
          }),
        });
        const body = await res.json().catch(() => ({}));
        if (res.status === 429 && wait < 6) {
          await new Promise((r) => setTimeout(r, 10000));
          continue;
        }
        if (!res.ok) throw new Error(body.error ?? "The AI request failed.");
        return body as {
          title?: string;
          keywords?: string[];
          templateType?: string;
        };
      }
    },
    [hint, aiMade],
  );

  const run = async (ids?: string[]) => {
    if (running) return;
    const queue = itemsRef.current
      .filter((i) =>
        ids
          ? ids.includes(i.id)
          : i.status === "pending" || i.status === "failed",
      )
      .map((i) => i.id);
    if (!queue.length) return;
    stop.current = false;
    setRunning(true);
    queue.forEach((id) => update(id, { status: "pending", error: undefined }));
    let next = 0,
      ok = 0,
      bad = 0;
    const lane = async () => {
      while (!stop.current && next < queue.length) {
        const id = queue[next++];
        const item = itemsRef.current.find((i) => i.id === id);
        if (!item || item.status === "processing") continue;
        update(id, { status: "processing", busy: "all" });
        try {
          const r = await call(item, "all");
          ok++;
          update(id, {
            status: "done",
            busy: "",
            title: r.title ?? "",
            keywords: r.keywords ?? [],
            templateType: r.templateType ?? "",
          });
        } catch (e) {
          bad++;
          update(id, {
            status: "failed",
            busy: "",
            error: e instanceof Error ? e.message : "Failed",
          });
        }
      }
    };
    await Promise.all(
      Array.from(
        { length: Math.min(config?.concurrency ?? 3, queue.length) },
        lane,
      ),
    );
    setRunning(false);
    if (ok) track(TOOL, "complete", ok);
    if (bad) track(TOOL, "fail", bad);
    say(
      stop.current
        ? "Stopped. Finished images are kept."
        : `Done: ${ok} ready${bad ? `, ${bad} failed` : ""}`,
    );
    setHistory(null);
  };
  const regenerate = async (item: Item, mode: "all" | "title" | "keywords") => {
    update(item.id, { busy: mode, error: undefined });
    try {
      const r = await call(item, mode);
      update(item.id, {
        busy: "",
        status: "done",
        ...(mode !== "keywords" && r.title ? { title: r.title } : {}),
        ...(mode !== "title" && r.keywords ? { keywords: r.keywords } : {}),
        ...(r.templateType ? { templateType: r.templateType } : {}),
      });
      say(
        mode === "title"
          ? "New title ready"
          : mode === "keywords"
            ? "New keywords ready"
            : "New metadata ready",
      );
    } catch (e) {
      update(item.id, {
        busy: "",
        error: e instanceof Error ? e.message : "Failed",
      });
      say("That didn’t work");
    }
  };
  const remove = (id: string) =>
    setItems((c) => {
      const gone = c.find((i) => i.id === id);
      if (gone) URL.revokeObjectURL(gone.thumb);
      return c.filter((i) => i.id !== id);
    });
  const clear = () => {
    if (running) return;
    items.forEach((i) => URL.revokeObjectURL(i.thumb));
    setItems([]);
  };

  const ready = items.filter((i) => i.status === "done");
  const chosen = ready.filter((i) => i.selected);
  const exportRows = chosen.length ? chosen : ready;
  const stamp = new Date().toISOString().slice(0, 10);
  const exportCsv = () =>
    download(
      `BAPPI-AdobeStock-Metadata-${stamp}.csv`,
      "\uFEFF" +
        [
          "Filename,Title,Keywords",
          ...exportRows.map((i) =>
            [nameOf(i), i.title, i.keywords.join(" ")].map(csvCell).join(","),
          ),
        ].join("\r\n"),
      "text/csv;charset=utf-8",
    );
  const exportJson = () =>
    download(
      `BAPPI-AdobeStock-Metadata-${stamp}.json`,
      JSON.stringify(
        exportRows.map((i) => ({
          filename: nameOf(i),
          title: i.title,
          keywords: i.keywords,
          ...(i.bundle ? { comments: i.bundle.comment } : {}),
        })),
        null,
        2,
      ),
      "application/json",
    );
  const exportTxt = () =>
    download(
      `BAPPI-AdobeStock-Metadata-${stamp}.txt`,
      exportRows
        .map(
          (i) =>
            `${nameOf(i)}\nTitle: ${i.title}\nKeywords: ${i.keywords.join(", ")}${i.bundle?.comment ? "\nComments: ${i.bundle.comment}" : ""}`,
        )
        .join("\n\n"),
      "text/plain;charset=utf-8",
    );

  // Rebuilds each uploaded ZIP with the same folders and files. JPGs get Title, Tags and Comments (what
  // Windows shows in Properties > Details, plus XMP for Adobe), and the template file is renamed to its title.
  const bundles = exportRows.filter((i) => i.bundle);
  const exportZip = async () => {
    const byZip = new Map<string, Item[]>();
    for (const i of bundles)
      byZip.set(i.bundle!.zipId, [...(byZip.get(i.bundle!.zipId) ?? []), i]);
    let aitSkipped = 0,
      jpgFailed = 0;
    try {
      for (const [zipId, list] of byZip) {
        const src = zips.current.get(zipId);
        if (!src) continue;
        const { default: JSZipLib } = await import("jszip");
        const out = new JSZipLib();
        const byPath = new Map<string, Item>();
        for (const i of list) {
          i.bundle!.images.forEach((p) => byPath.set(p, i));
          if (i.bundle!.ait) byPath.set(i.bundle!.ait, i);
        }
        const entries = Object.values(src.zip.files).filter((e) => !e.dir);
        for (const [n, entry] of entries.entries()) {
          setZipBusy(`Writing ${src.name}: ${n + 1} of ${entries.length}`);
          const it = byPath.get(entry.name);
          let bytes = await entry.async("uint8array");
          let path = entry.name;
          if (it && /\.jpe?g$/i.test(entry.name)) {
            try {
              bytes = writeJpegMeta(
                bytes,
                it.title,
                it.keywords,
                it.bundle!.comment,
              ) as Uint8Array<ArrayBuffer>;
            } catch {
              jpgFailed++;
            }
          } else if (it && entry.name === it.bundle!.ait) {
            // The template file is renamed to the title; the metadata also goes inside it where there is room.
            const renamed = aitName(it);
            path =
              entry.name.slice(0, entry.name.lastIndexOf("/") + 1) + renamed;
            const next = writeTemplateMeta(bytes, it.title, it.keywords);
            if (next) bytes = next.bytes as Uint8Array<ArrayBuffer>;
            else aitSkipped++;
            update(it.id, {
              bundle: {
                ...it.bundle!,
                written: `Saved as ${renamed}${next ? `, with the title${next.keywords ? ` and ${next.keywords} keywords` : ""} inside` : ""}`,
              },
            });
          }
          out.file(path, bytes, { date: entry.date });
        }
        setZipBusy(`Packing ${src.name}…`);
        const blob = await out.generateAsync({
          type: "blob",
          compression: "STORE",
        });
        downloadBlob(src.name.replace(/\.zip$/i, "") + " - metadata.zip", blob);
      }
      track(TOOL, "complete", bundles.length);
      say(
        `ZIP ready: ${bundles.length} folder${bundles.length === 1 ? "" : "s"}, template files renamed to their title${aitSkipped ? ` · ${aitSkipped} template file had no room for metadata inside` : ""}${jpgFailed ? ` · ${jpgFailed} JPG could not be written` : ""}`,
      );
    } catch {
      say("The ZIP could not be built. Try fewer folders at a time.");
    } finally {
      setZipBusy("");
    }
  };

  const loadHistory = () => {
    setTab("history");
    if (!history)
      fetch("/api/tools/adobe-metadata/history")
        .then((r) => r.json())
        .then((d) => setHistory(d.items ?? []))
        .catch(() => setHistory([]));
  };
  const deleteSaved = async (id: number | "all") => {
    if (id === "all" && !window.confirm("Delete all of your saved metadata?"))
      return;
    await fetch(`/api/tools/adobe-metadata/history?id=${id}`, {
      method: "DELETE",
    });
    setHistory((h) =>
      id === "all" ? [] : (h ?? []).filter((x) => x.id !== id),
    );
    say("Deleted");
  };

  const c = {
    total: items.length,
    done: ready.length,
    working: items.filter((i) => i.status === "processing").length,
    waiting: items.filter((i) => i.status === "pending").length,
    failed: items.filter((i) => i.status === "failed").length,
  };
  const pct = c.total ? Math.round(((c.done + c.failed) / c.total) * 100) : 0;

  return (
    <main className="home">
      <div className="home-wrap tool-page md">
        <section className="head">
          <div>
            <p className="crumb">Stock Contributor Tools</p>
            <h1>
              <Tags size={26} aria-hidden="true" /> Adobe Stock Template
              Metadata Generator
            </h1>
            <p>
              Upload previews of your own design templates. AI looks at each
              design and writes an Adobe Stock title and up to 49 keywords, most
              important first.
            </p>
          </div>
          <div className="tl-seg md-tabs">
            <button
              className={tab === "work" ? "on" : ""}
              onClick={() => setTab("work")}
            >
              <Sparkles size={14} /> Workspace
            </button>
            <button
              className={tab === "history" ? "on" : ""}
              onClick={loadHistory}
            >
              <History size={14} /> My history
            </button>
          </div>
        </section>

        {config && !config.configured && (
          <div className="alert md-alert" role="alert">
            <AlertTriangle size={17} aria-hidden="true" />
            <div>
              <strong>AI isn't set up yet</strong>
              <p>
                {config.isAdmin
                  ? "Add an API key for Claude, OpenAI or Gemini to start generating."
                  : "Ask the admin to connect an AI provider. You can add images now."}
              </p>
            </div>
            {config.isAdmin && (
              <Link className="btn primary sm" href="/admin/ai">
                <Settings2 size={14} /> AI settings
              </Link>
            )}
          </div>
        )}

        {tab === "history" ? (
          <section className="team md-history">
            <div className="team-bar">
              <span className="adm-count">
                {history ? `${history.length} saved` : "Loading…"}
              </span>
              {!!history?.length && (
                <button
                  className="btn ghost sm danger"
                  onClick={() => deleteSaved("all")}
                >
                  <Trash2 size={14} /> Delete all
                </button>
              )}
            </div>
            {!history ? (
              <p className="none">
                <Loader2 className="spin" size={16} /> Loading…
              </p>
            ) : !history.length ? (
              <p className="none">
                Nothing saved yet. Generated metadata appears here.
              </p>
            ) : (
              <div className="md-hlist">
                {history.map((h) => (
                  <article key={h.id} className="md-hitem">
                    <div className="md-hmeta">
                      <strong title={h.filename}>{h.filename}</strong>
                      <span>
                        {new Date(h.createdAt).toLocaleString("en-GB", {
                          day: "numeric",
                          month: "short",
                          hour: "numeric",
                          minute: "2-digit",
                          hour12: true,
                        })}
                        {h.templateType ? ` · ${h.templateType}` : ""}
                      </span>
                    </div>
                    <p className="md-htitle">{h.title}</p>
                    <p className="md-hkw">{h.keywords.join(", ")}</p>
                    <div className="adm-actions">
                      <button
                        className="tl-copy"
                        onClick={() => copy(h.title, "Title")}
                      >
                        <Copy size={13} /> Title
                      </button>
                      <button
                        className="tl-copy"
                        onClick={() => copy(h.keywords.join(", "), "Keywords")}
                      >
                        <Copy size={13} /> Keywords
                      </button>
                      <button
                        className="tl-copy"
                        onClick={() => deleteSaved(h.id)}
                      >
                        <Trash2 size={13} /> Delete
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        ) : (
          <div className="tl-layout">
            <aside className="adm-box tl-controls">
              <h2>Settings</h2>
              <label className="tl-row">
                <span>Note for the AI (optional)</span>
                <input
                  type="text"
                  value={hint}
                  onChange={(e) => setHint(e.target.value)}
                  maxLength={300}
                  placeholder="e.g. real estate agency, editable PSD"
                />
                <em>Used only if it matches what's in the image.</em>
              </label>
              <label className="tl-check">
                <input
                  type="checkbox"
                  checked={aiMade}
                  onChange={(e) => setAiMade(e.target.checked)}
                />{" "}
                These designs were made with generative AI
              </label>
              <p className="adm-hint">
                When this is on, "ai" and "generative ai" are added as the first
                two tags. Off by default, so no AI keywords are added.
              </p>
              <div className="md-rules">
                <p>
                  <Check size={13} /> One title, ideally under 70 characters
                </p>
                <p>
                  <Check size={13} /> Up to 49 keywords
                </p>
                <p>
                  <Check size={13} /> First 10 are the most important
                </p>
                <p>
                  <Check size={13} /> Brand and company names are removed
                </p>
                {aiMade && (
                  <p>
                    <Check size={13} /> "ai" and "generative ai" added as the
                    first tags
                  </p>
                )}
              </div>
            </aside>

            <div className="tl-main">
              <div
                className={`drop${dragging ? " over" : ""}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  add(e.dataTransfer.files);
                }}
                onClick={() => input.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ")
                    input.current?.click();
                }}
              >
                <UploadCloud size={30} aria-hidden="true" />
                <strong>Drop your templates here, or click to choose</strong>
                <span>
                  <b>ZIP of template folders</b>
                  <b>.ait</b>
                  <b>.indt</b>
                  <b>.psdt</b>
                  <b>JPG</b>
                  <b>PNG</b>
                  <b>WebP</b>
                </span>
                <em>
                  One folder per template (template file + Preview1.jpg +
                  Thumbnail.jpg), or single preview images up to{" "}
                  {config?.maxUploadMb ?? 20} MB. Up to{" "}
                  {config?.maxBatch ?? 200} items.
                </em>
                <input
                  ref={input}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,.zip,application/zip"
                  multiple
                  hidden
                  onChange={(e) => {
                    if (e.target.files) add(e.target.files);
                    e.target.value = "";
                  }}
                />
              </div>

              {items.length > 0 && (
                <>
                  <section className="md-bar">
                    <div className="md-bar-left">
                      <label className="tl-check">
                        <input
                          type="checkbox"
                          checked={
                            ready.length > 0 && ready.every((i) => i.selected)
                          }
                          onChange={(e) =>
                            setItems((cur) =>
                              cur.map((i) =>
                                i.status === "done"
                                  ? { ...i, selected: e.target.checked }
                                  : i,
                              ),
                            )
                          }
                        />{" "}
                        Select all ready
                      </label>
                      <span className="adm-count">
                        {c.total} images · <b className="ok">{c.done} ready</b>
                        {c.working ? ` · ${c.working} working` : ""}
                        {c.waiting ? ` · ${c.waiting} waiting` : ""}
                        {c.failed ? (
                          <>
                            {" "}
                            · <b className="bad">{c.failed} failed</b>
                          </>
                        ) : (
                          ""
                        )}
                      </span>
                    </div>
                    <div className="adm-actions">
                      {running ? (
                        <button
                          className="btn ghost"
                          onClick={() => {
                            stop.current = true;
                          }}
                        >
                          <X size={15} /> Stop
                        </button>
                      ) : (
                        <button
                          className="btn primary"
                          disabled={
                            !config?.configured || !(c.waiting + c.failed)
                          }
                          onClick={() => run()}
                        >
                          <Sparkles size={15} /> Generate{" "}
                          {c.waiting + c.failed
                            ? ` ${c.waiting + c.failed}`
                            : ""}
                        </button>
                      )}
                      {c.failed > 0 && !running && (
                        <button
                          className="btn ghost"
                          onClick={() =>
                            run(
                              items
                                .filter((i) => i.status === "failed")
                                .map((i) => i.id),
                            )
                          }
                        >
                          <RotateCcw size={15} /> Retry failed
                        </button>
                      )}
                      {items.some((i) => i.bundle) && (
                        <button
                          className="btn primary"
                          disabled={!bundles.length || !!zipBusy || running}
                          onClick={exportZip}
                        >
                          {zipBusy && !running ? (
                            <Loader2 className="spin" size={15} />
                          ) : (
                            <FolderArchive size={15} />
                          )}{" "}
                          Download ZIP
                        </button>
                      )}
                      <button
                        className="btn ghost"
                        disabled={!ready.length}
                        onClick={exportCsv}
                      >
                        <Download size={15} /> CSV
                      </button>
                      <button
                        className="btn ghost"
                        disabled={!ready.length}
                        onClick={exportJson}
                      >
                        JSON
                      </button>
                      <button
                        className="btn ghost"
                        disabled={!ready.length}
                        onClick={exportTxt}
                      >
                        TXT
                      </button>
                      <button
                        className="btn ghost"
                        disabled={running}
                        onClick={clear}
                      >
                        <Trash2 size={15} /> Clear
                      </button>
                    </div>
                  </section>
                  {running && (
                    <div className="bw-track md-track">
                      <span style={{ width: `${pct}%` }} />
                    </div>
                  )}
                  {zipBusy && (
                    <p className="adm-hint md-exporthint">
                      <Loader2 className="spin" size={13} /> {zipBusy}
                    </p>
                  )}
                  {ready.length > 0 && (
                    <p className="adm-hint md-exporthint">
                      Exports{" "}
                      {chosen.length
                        ? `the ${chosen.length} selected`
                        : "all ${ready.length} ready"}{" "}
                      image${exportRows.length === 1 ? "" : "s"}. CSV columns:
                      Filename, Title, Keywords.
                    </p>
                  )}

                  <div className="md-list">
                    {items.map((item) => (
                      <article
                        key={item.id}
                        className={`md-item ${item.status}`}
                      >
                        <div className="md-left">
                          {item.status === "done" && (
                            <input
                              type="checkbox"
                              className="md-select"
                              checked={item.selected}
                              onChange={(e) =>
                                update(item.id, { selected: e.target.checked })
                              }
                              aria-label={`Select ${item.file.name} for export`}
                            />
                          )}
                          <img src={item.thumb} alt="" />
                          {item.bundle ? (
                            <>
                              <strong title={item.bundle.folder}>
                                <FolderArchive size={13} /> {item.bundle.folder}
                              </strong>
                              <span className="md-files">
                                {item.bundle.ait ? aitName(item) : null}
                                {item.bundle.images
                                  .map((p) => baseName(p))
                                  .filter(Boolean)
                                  .join(", ")}
                              </span>
                            </>
                          ) : (
                            <strong title={item.file.name}>
                              {item.file.name}
                            </strong>
                          )}
                          {item.templateType && (
                            <span className="lp-tag">{item.templateType}</span>
                          )}
                          <span className={`bw-state ${item.status}`}>
                            {item.status === "processing" ? (
                              <>
                                <Loader2 className="spin" size={14} /> Looking
                                at the design…
                              </>
                            ) : item.status === "done" ? (
                              <>
                                <CheckCircle2 size={14} /> Ready
                              </>
                            ) : item.status === "failed" ? (
                              <>
                                <XCircle size={14} /> Failed
                              </>
                            ) : (
                              "Waiting"
                            )}
                          </span>
                          {!running && item.status !== "processing" && (
                            <button
                              className="tl-copy"
                              onClick={() => remove(item.id)}
                            >
                              <X size={13} /> Remove
                            </button>
                          )}
                        </div>
                        <div className="md-right">
                          {item.error && (
                            <p className="md-error">{item.error}</p>
                          )}
                          {item.status === "pending" && !item.error && (
                            <p className="adm-hint">Waiting to be generated.</p>
                          )}
                          {item.status === "processing" && (
                            <div className="md-skel">
                              <span className="skel" />
                              <span className="skel" />
                              <span className="skel" />
                            </div>
                          )}
                          {(item.status === "done" ||
                            (item.status === "failed" && item.title)) && (
                            <>
                              <div className="md-field-head">
                                <span>Title</span>
                                <em
                                  className={
                                    item.title.length > 70 ||
                                    findBrand(item.title)
                                      ? "warn"
                                      : ""
                                  }
                                >
                                  {findBrand(item.title)
                                    ? `Remove "${findBrand(item.title)}": brand names are not allowed`
                                    : `${item.title.length} characters${item.title.length > 70 ? " · over 70" : ""}`}
                                </em>
                              </div>
                              <div className="md-title">
                                <input
                                  value={item.title}
                                  onChange={(e) =>
                                    update(item.id, {
                                      title: e.target.value.slice(0, 200),
                                    })
                                  }
                                  aria-label="Title"
                                />
                                <button
                                  className="tl-copy"
                                  onClick={() => copy(item.title, "Title")}
                                >
                                  <Copy size={13} /> Copy
                                </button>
                                <button
                                  className="tl-copy"
                                  disabled={!!item.busy || !config?.configured}
                                  onClick={() => regenerate(item, "title")}
                                >
                                  {item.busy === "title" ? (
                                    <Loader2 className="spin" size={13} />
                                  ) : (
                                    <RefreshCw size={13} />
                                  )}{" "}
                                  New title
                                </button>
                              </div>
                              <div className="md-field-head">
                                <span>Keywords</span>
                                <em
                                  className={
                                    item.keywords.length > MAX_KW ? "warn" : ""
                                  }
                                >
                                  {item.keywords.length} / {MAX_KW} · first 10
                                  are highlighted
                                </em>
                              </div>
                              <KeywordEditor
                                keywords={item.keywords}
                                onChange={(k) =>
                                  update(item.id, {
                                    keywords: k.slice(0, MAX_KW),
                                  })
                                }
                              />
                              {item.bundle?.written && (
                                <p className="md-written">
                                  <Check size={13} /> {item.bundle.written}
                                </p>
                              )}
                              {item.bundle?.ait && (
                                <p className="adm-hint">
                                  The template file will be saved as{" "}
                                  <b>{aitName(item)}</b>. Preview and thumbnail
                                  keep their names.
                                </p>
                              )}
                              {item.bundle && (
                                <>
                                  <div className="md-field-head">
                                    <span>Comments</span>
                                    <em>
                                      {item.bundle.ait
                                        ? "Size and pages read from the template file"
                                        : "No template file (.ait, .indt or .psdt) in this folder"}
                                    </em>
                                  </div>
                                  <div className="md-title">
                                    <input
                                      value={item.bundle.comment}
                                      onChange={(e) =>
                                        update(item.id, {
                                          bundle: {
                                            ...item.bundle!,
                                            comment: e.target.value.slice(
                                              0,
                                              200,
                                            ),
                                          },
                                        })
                                      }
                                      placeholder="e.g. 1080 x 1080 px, 12 Pages"
                                      aria-label="Comments"
                                    />
                                  </div>
                                </>
                              )}
                              <div className="adm-actions md-actions">
                                <button
                                  className="tl-copy"
                                  onClick={() =>
                                    copy(item.keywords.join(", "), "Keywords")
                                  }
                                >
                                  <Copy size={13} /> Copy keywords
                                </button>
                                <button
                                  className="tl-copy"
                                  onClick={() =>
                                    copy(
                                      `${item.title}\n${item.keywords.join(", ")}`,
                                      "Title and keywords",
                                    )
                                  }
                                >
                                  <Copy size={13} /> Copy both
                                </button>
                                <button
                                  className="tl-copy"
                                  disabled={!!item.busy || !config?.configured}
                                  onClick={() => regenerate(item, "keywords")}
                                >
                                  {item.busy === "keywords" ? (
                                    <Loader2 className="spin" size={13} />
                                  ) : (
                                    <RefreshCw size={13} />
                                  )}{" "}
                                  New keywords
                                </button>
                                <button
                                  className="tl-copy"
                                  disabled={!!item.busy || !config?.configured}
                                  onClick={() => regenerate(item, "all")}
                                >
                                  {item.busy === "all" ? (
                                    <Loader2 className="spin" size={13} />
                                  ) : (
                                    <Sparkles size={13} />
                                  )}{" "}
                                  Regenerate all
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      </article>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        )}
        {toast && (
          <div className="md-toast" role="status">
            <Check size={15} /> {toast}
          </div>
        )}
      </div>
    </main>
  );
}
