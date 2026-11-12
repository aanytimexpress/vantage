"use client";

import { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Download,
  Loader2,
  RotateCcw,
  Trash2,
  UploadCloud,
  X,
  XCircle,
} from "lucide-react";
import ToolIcon from "./ToolIcon";
import { track } from "@/lib/track";

// Shared engine for batch image tools (resize, compress, convert). Runs in Web Workers, nothing is uploaded.
export type Job = {
  type: string;
  quality: number;
  maxWidth?: number;
  maxHeight?: number;
  scale?: number;
  exact?: boolean;
};
type Status = "pending" | "processing" | "done" | "failed";
type Item = {
  id: string;
  file: File;
  thumb: string;
  status: Status;
  out?: Blob;
  outUrl?: string;
  error?: string;
  w?: number;
  h?: number;
};
type Phase = "pick" | "processing" | "zipping" | "done";

const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
const MAX_FILES = 300;
const MAX_BYTES = 40 * 1024 * 1024;
export const size = (bytes: number) =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

const WORKER = `
self.onmessage = async (e) => {
  const { id, file, job } = e.data
  try {
    const bitmap = await createImageBitmap(file)
    let w = bitmap.width, h = bitmap.height
    if (job.scale) { w = Math.round(w * job.scale); h = Math.round(h * job.scale) }
    if (job.exact && job.maxWidth && job.maxHeight) { w = job.maxWidth; h = job.maxHeight }
    else if (job.maxWidth || job.maxHeight) {
      const r = Math.min(job.maxWidth ? job.maxWidth / w : Infinity, job.maxHeight ? job.maxHeight / h : Infinity, 1)
      w = Math.round(w * r); h = Math.round(h * r)
    }
    w = Math.max(1, w); h = Math.max(1, h)
    const canvas = new OffscreenCanvas(w, h)
    const ctx = canvas.getContext('2d')
    if (job.type === 'image/jpeg') { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h) }
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(bitmap, 0, 0, w, h)
    bitmap.close()
    const blob = await canvas.convertToBlob({ type: job.type, quality: job.quality })
    self.postMessage({ id, blob, w, h })
  } catch (err) { self.postMessage({ id, error: (err && err.message) || 'This image could not be read.' }) }
}`;

function outName(file: File, type: string, suffix: string, taken: Set<string>) {
  const base = file.name.replace(/\.[^.]+$/, "") || "image";
  const ext = EXT[type] ?? "png";
  let name = `${base}${suffix}.${ext}`,
    n = 2;
  while (taken.has(name.toLowerCase())) name = `${base}${suffix}-${n++}.${ext}`;
  taken.add(name.toLowerCase());
  return name;
}

export default function BatchImageTool({
  tool,
  icon,
  title,
  intro,
  controls,
  job,
  suffix,
  zipLabel,
  ready = true,
}: {
  tool: string;
  icon: string;
  title: string;
  intro: string;
  controls: React.ReactNode;
  job: (file: File) => Job;
  suffix: string;
  zipLabel: string;
  ready?: boolean;
}) {
  const [items, setItems] = useState<Item[]>([]);
  const [phase, setPhase] = useState<Phase>("pick");
  const [notice, setNotice] = useState("");
  const [dragging, setDragging] = useState(false);
  const [zipPct, setZipPct] = useState(0);
  const [zip, setZip] = useState<{
    url: string;
    name: string;
    bytes: number;
  } | null>(null);
  const cancelled = useRef(false);
  const workers = useRef<Worker[]>([]);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    track(tool, "open");
  }, [tool]);

  const add = (files: FileList | File[]) => {
    const skipped: string[] = [];
    setItems((current) => {
      const accepted: Item[] = [];
      for (const file of [...files]) {
        if (!EXT[file.type]) {
          skipped.push(`${file.name} (not JPG, PNG or WebP)`);
          continue;
        }
        if (file.size > MAX_BYTES) {
          skipped.push(`${file.name} (over 40 MB)`);
          continue;
        }
        if (current.length + accepted.length >= MAX_FILES) {
          skipped.push(`${file.name} (limit is ${MAX_FILES})`);
          continue;
        }
        accepted.push({
          id: crypto.randomUUID(),
          file,
          thumb: URL.createObjectURL(file),
          status: "pending",
        });
      }
      return [...current, ...accepted];
    });
    setNotice(
      skipped.length
        ? `Skipped ${skipped.length}: ${skipped.slice(0, 3).join(", ")}${skipped.length > 3 ? "…" : ""}`
        : "",
    );
  };
  const update = (id: string, changes: Partial<Item>) =>
    setItems((c) => c.map((i) => (i.id === id ? { ...i, ...changes } : i)));
  const clear = () => {
    items.forEach((i) => {
      URL.revokeObjectURL(i.thumb);
      if (i.outUrl) URL.revokeObjectURL(i.outUrl);
    });
    setItems([]);
    setNotice("");
    if (zip) URL.revokeObjectURL(zip.url);
    setZip(null);
    setPhase("pick");
  };
  const remove = (id: string) =>
    setItems((c) => {
      const gone = c.find((i) => i.id === id);
      if (gone) URL.revokeObjectURL(gone.thumb);
      return c.filter((i) => i.id !== id);
    });

  const run = async (only?: Set<string>) => {
    const queue = items.filter((i) => (only ? only.has(i.id) : true));
    if (!queue.length) return;
    cancelled.current = false;
    setPhase("processing");
    setNotice("");
    setZip(null);
    queue.forEach((i) => update(i.id, { status: "pending", error: undefined }));
    const url = URL.createObjectURL(
      new Blob([WORKER], { type: "text/javascript" }),
    );
    let next = 0,
      ok = 0,
      bad = 0;
    const results = new Map<string, Blob>();
    const lane = async () => {
      const worker = new Worker(url);
      workers.current.push(worker);
      while (!cancelled.current && next < queue.length) {
        const item = queue[next++];
        update(item.id, { status: "processing" });
        const r: { blob?: Blob; error?: string; w?: number; h?: number } =
          await new Promise((resolve) => {
            worker.onmessage = (e) => resolve(e.data);
            worker.onerror = () =>
              resolve({ error: "The converter stopped unexpectedly." });
            worker.postMessage({
              id: item.id,
              file: item.file,
              job: job(item.file),
            });
          });
        if (cancelled.current) break;
        if (r.blob) {
          ok++;
          results.set(item.id, r.blob);
          update(item.id, {
            status: "done",
            out: r.blob,
            outUrl: URL.createObjectURL(r.blob),
            w: r.w,
            h: r.h,
          });
        } else {
          bad++;
          update(item.id, { status: "failed", error: r.error });
        }
      }
      worker.terminate();
    };
    await Promise.all(Array.from({ length: Math.min(3, queue.length) }, lane));
    workers.current = [];
    URL.revokeObjectURL(url);
    if (cancelled.current) {
      setPhase("pick");
      setNotice("Stopped. Finished images are kept.");
      return;
    }
    if (ok) track(tool, "complete", ok);
    if (bad) track(tool, "fail", bad);
    setPhase("zipping");
    setZipPct(0);
    const done = await new Promise<Item[]>((resolve) =>
      setItems((c) => {
        resolve(
          c.filter((i) => i.status === "done" && (results.get(i.id) || i.out)),
        );
        return c;
      }),
    );
    if (!done.length) {
      setPhase("done");
      return;
    }
    const { default: JSZip } = await import("jszip");
    const archive = new JSZip();
    const taken = new Set<string>();
    for (const item of done) {
      const blob = results.get(item.id) ?? item.out!;
      archive.file(outName(item.file, blob.type, suffix, taken), blob);
    }
    const blob = await archive.generateAsync(
      { type: "blob", compression: "STORE", streamFiles: true },
      (m) => setZipPct(Math.round(m.percent)),
    );
    const name = `BAPPI-${zipLabel}-${new Date().toISOString().slice(0, 10)}.zip`;
    const zurl = URL.createObjectURL(blob);
    try {
      const a = document.createElement("a");
      a.href = zurl;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch {}
    setZip({ url: zurl, name, bytes: blob.size });
    setPhase("done");
  };
  const cancel = () => {
    cancelled.current = true;
    workers.current.forEach((w) => w.terminate());
    workers.current = [];
  };

  const c = {
    total: items.length,
    done: items.filter((i) => i.status === "done").length,
    working: items.filter((i) => i.status === "processing").length,
    waiting: items.filter((i) => i.status === "pending").length,
    failed: items.filter((i) => i.status === "failed").length,
  };
  const pct = c.total ? Math.round(((c.done + c.failed) / c.total) * 100) : 0;
  const before = items
    .filter((i) => i.out)
    .reduce((s, i) => s + i.file.size, 0);
  const after = items.reduce((s, i) => s + (i.out?.size ?? 0), 0);
  const busy = phase === "processing" || phase === "zipping";

  return (
    <main className="home">
      <div className="home-wrap tool-page">
        <section className="head">
          <div>
            <p className="crumb">Image Tools</p>
            <h1>
              <ToolIcon name={icon} size={26} /> {title}
            </h1>
            <p>
              {intro} Everything happens in your browser, so your images are
              never uploaded.
            </p>
          </div>
        </section>

        <div className="tl-layout">
          <aside className="adm-box tl-controls" aria-label="Settings">
            <h2>Settings</h2>
            {controls}
          </aside>
          <div className="tl-main">
            {phase === "pick" && (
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
                <UploadCloud size={34} aria-hidden="true" />
                <strong>Drop images here, or click to choose</strong>
                <span>
                  JPG, PNG or WebP · up to {MAX_FILES} images · 40 MB each
                </span>
                <input
                  ref={input}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  hidden
                  onChange={(e) => {
                    if (e.target.files) add(e.target.files);
                    e.target.value = "";
                  }}
                />
              </div>
            )}
            {notice && (
              <div className="note" role="status">
                {notice}
              </div>
            )}

            {items.length > 0 && (
              <>
                <section className="bw-bar">
                  {phase === "pick" && (
                    <>
                      <span className="adm-count">
                        {c.total} {c.total === 1 ? "image" : "images"} ·{" "}
                        {size(items.reduce((s, i) => s + i.file.size, 0))}
                      </span>
                      <div className="adm-actions">
                        <button className="btn ghost" onClick={clear}>
                          <Trash2 size={15} aria-hidden="true" /> Clear all
                        </button>
                        <button
                          className="btn primary"
                          disabled={!ready}
                          onClick={() => run()}
                        >
                          <ToolIcon name={icon} size={16} /> Process{" "}
                          {c.total === 1 ? "image" : `all ${c.total}`}
                        </button>
                      </div>
                    </>
                  )}
                  {busy && (
                    <div className="bw-progress">
                      <div className="bw-progress-top">
                        <strong>
                          {phase === "zipping"
                            ? `Building ZIP ${zipPct}%`
                            : `Working ${pct}%`}
                        </strong>
                        {phase === "processing" && (
                          <button className="btn ghost sm" onClick={cancel}>
                            <X size={14} aria-hidden="true" /> Cancel
                          </button>
                        )}
                      </div>
                      <div className="bw-track">
                        <span
                          style={{
                            width: `${phase === "zipping" ? zipPct : pct}%`,
                          }}
                        />
                      </div>
                      <p className="bw-counts">
                        <span>{c.total} total</span>
                        <span className="ok">{c.done} done</span>
                        <span>{c.working} working</span>
                        <span>{c.waiting} waiting</span>
                        {c.failed > 0 && (
                          <span className="bad">{c.failed} failed</span>
                        )}
                      </p>
                    </div>
                  )}
                </section>

                {phase === "done" && (
                  <section className="adm-box bw-done">
                    {zip ? (
                      <>
                        <h2>
                          <CheckCircle2 size={20} aria-hidden="true" /> Your ZIP
                          is downloading
                        </h2>
                        <div className="adm-cards">
                          <div className="stat">
                            <span>Processed</span>
                            <strong>{c.done}</strong>
                          </div>
                          <div className={`stat${c.failed ? " warn" : ""}`}>
                            <span>Failed</span>
                            <strong>{c.failed}</strong>
                          </div>
                          <div className="stat">
                            <span>Before</span>
                            <strong>{size(before)}</strong>
                          </div>
                          <div className="stat">
                            <span>After</span>
                            <strong>
                              {size(after)}
                              {before > 0 && (
                                <small
                                  className={
                                    after <= before ? "tl-good" : "tl-bad"
                                  }
                                >
                                  {" "}
                                  {after <= before ? "−" : "+"}
                                  {Math.abs(
                                    Math.round((1 - after / before) * 100),
                                  )}
                                  %
                                </small>
                              )}
                            </strong>
                          </div>
                        </div>
                        <p className="adm-hint">
                          {zip.name} · {size(zip.bytes)}. If the download didn’t
                          start, use the button below.
                        </p>
                      </>
                    ) : (
                      <h2>
                        <XCircle size={20} aria-hidden="true" /> No images could
                        be processed
                      </h2>
                    )}
                    <div className="adm-actions">
                      {zip && (
                        <a
                          className="btn primary"
                          href={zip.url}
                          download={zip.name}
                        >
                          <Download size={16} aria-hidden="true" /> Download ZIP
                        </a>
                      )}
                      {c.failed > 0 && (
                        <button
                          className="btn ghost"
                          onClick={() =>
                            run(
                              new Set(
                                items
                                  .filter((i) => i.status === "failed")
                                  .map((i) => i.id),
                              ),
                            )
                          }
                        >
                          <RotateCcw size={15} aria-hidden="true" /> Retry{" "}
                          {c.failed} failed
                        </button>
                      )}
                      <button
                        className="btn ghost"
                        onClick={() => {
                          setPhase("pick");
                          setZip(null);
                        }}
                      >
                        Change settings
                      </button>
                      <button className="btn ghost" onClick={clear}>
                        Start again
                      </button>
                    </div>
                  </section>
                )}

                <ul className="bw-list">
                  {items.map((item, n) => (
                    <li key={item.id} className={item.status}>
                      <img
                        src={item.outUrl ?? item.thumb}
                        alt=""
                        onError={(e) => {
                          (e.target as HTMLImageElement).style.visibility =
                            "hidden";
                        }}
                      />
                      <div className="bw-meta">
                        <strong title={item.file.name}>{item.file.name}</strong>
                        <span>
                          {size(item.file.size)}
                          {item.out ? ` → ${size(item.out.size)}` : ""}
                          {item.w ? ` · ${item.w}×${item.h}` : ""}
                          {item.status === "failed" && item.error
                            ? ` · ${item.error}`
                            : ""}
                        </span>
                      </div>
                      <span className={`bw-state ${item.status}`}>
                        {item.status === "processing" ? (
                          <>
                            <Loader2
                              className="spin"
                              size={14}
                              aria-hidden="true"
                            />{" "}
                            Working
                          </>
                        ) : item.status === "done" ? (
                          <>
                            <CheckCircle2 size={14} aria-hidden="true" /> Done
                          </>
                        ) : item.status === "failed" ? (
                          <>
                            <XCircle size={14} aria-hidden="true" /> Failed
                          </>
                        ) : (
                          `#${n + 1}`
                        )}
                      </span>
                      {phase === "pick" && (
                        <button
                          className="adm-icon"
                          onClick={() => remove(item.id)}
                          aria-label={`Remove ${item.file.name}`}
                        >
                          <X size={15} />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
