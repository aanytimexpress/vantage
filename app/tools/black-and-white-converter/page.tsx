"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Contrast,
  Download,
  Loader2,
  RotateCcw,
  Trash2,
  UploadCloud,
  X,
  XCircle,
} from "lucide-react";
import { track } from "@/lib/track";

const TOOL = "black-and-white-converter";
const TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
const MAX_FILES = 300;
const MAX_BYTES = 30 * 1024 * 1024;
const WORKERS = 3;

type Status = "pending" | "processing" | "done" | "failed";
type Item = {
  id: string;
  file: File;
  thumb: string;
  status: Status;
  out?: Blob;
  outUrl?: string;
  error?: string;
  changedType?: boolean;
};
type Phase = "pick" | "processing" | "zipping" | "done";

const size = (bytes: number) =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

// Runs in a Web Worker so the page stays responsive. Gray = 0.299R + 0.587G + 0.114B, alpha kept.
const WORKER_CODE = `
self.onmessage = async (e) => {
const { id, file, type } = e.data
try {
const bitmap = await createImageBitmap(file)
const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
const ctx = canvas.getContext('2d', { willReadFrequently: true })
ctx.drawImage(bitmap, 0, 0)
bitmap.close()
const img = ctx.getImageData(0, 0, canvas.width, canvas.height)
const d = img.data
for (let i = 0; i < d.length; i += 4) {
const g = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2])
d[i] = d[i + 1] = d[i + 2] = g
}
ctx.putImageData(img, 0, 0)
const blob = await canvas.convertToBlob({ type, quality: 0.92 })
self.postMessage({ id, blob })
} catch (err) {
self.postMessage({ id, error: (err && err.message) || 'This image could not be read.' })
}
}`;

// Same work on the main thread, for browsers without OffscreenCanvas.
async function convertOnPage(file: File, type: string): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("This image could not be read."));
      i.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = data.data;
    for (let i = 0; i < d.length; i += 4) {
      const g = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
      d[i] = d[i + 1] = d[i + 2] = g;
    }
    ctx.putImageData(data, 0, 0);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Saving the image failed."))),
        type,
        0.92,
      ),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

function outputName(file: File, blobType: string, taken: Set<string>) {
  const base = file.name.replace(/\.[^.]+$/, "") || "image";
  const ext = TYPES[blobType] ?? "png";
  let name = `${base}-bw.${ext}`,
    n = 2;
  while (taken.has(name.toLowerCase())) name = `${base}-bw-${n++}.${ext}`;
  taken.add(name.toLowerCase());
  return name;
}

export default function BlackAndWhitePage() {
  const [items, setItems] = useState<Item[]>([]);
  const [phase, setPhase] = useState<Phase>("pick");
  const [notice, setNotice] = useState("");
  const [dragging, setDragging] = useState(false);
  const [zipProgress, setZipProgress] = useState(0);
  const [zip, setZip] = useState<{
    url: string;
    name: string;
    bytes: number;
    started: boolean;
  } | null>(null);
  const cancelled = useRef(false);
  const workers = useRef<Worker[]>([]);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    track(TOOL, "open");
  }, []);
  useEffect(
    () => () => {
      workers.current.forEach((w) => w.terminate());
      items.forEach((i) => URL.revokeObjectURL(i.thumb));
    },
    [],
  ); // eslint-disable-line react-hooks/exhaustive-deps

  const add = useCallback((files: FileList | File[]) => {
    const list = [...files];
    const skipped: string[] = [];
    setItems((current) => {
      const room = MAX_FILES - current.length;
      const accepted: Item[] = [];
      for (const file of list) {
        if (!TYPES[file.type]) {
          skipped.push(`${file.name} (not JPG, PNG or WebP)`);
          continue;
        }
        if (file.size > MAX_BYTES) {
          skipped.push(`${file.name} (over 30 MB)`);
          continue;
        }
        if (accepted.length >= room) {
          skipped.push(`${file.name} (limit is ${MAX_FILES} images)`);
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
        ? `Skipped ${skipped.length}: ${skipped.slice(0, 3).join(", ")}${skipped.length > 3 ? "..." : ""}`
        : "",
    );
  }, []);

  const remove = (id: string) =>
    setItems((current) => {
      const gone = current.find((i) => i.id === id);
      if (gone) {
        URL.revokeObjectURL(gone.thumb);
        if (gone.outUrl) URL.revokeObjectURL(gone.outUrl);
      }
      return current.filter((i) => i.id !== id);
    });
  const clear = () => {
    items.forEach((i) => {
      URL.revokeObjectURL(i.thumb);
      if (i.outUrl) URL.revokeObjectURL(i.outUrl);
    });
    setItems([]);
    setNotice("");
  };

  const update = (id: string, changes: Partial<Item>) =>
    setItems((current) =>
      current.map((i) => (i.id === id ? { ...i, ...changes } : i)),
    );

  const run = async (only?: Set<string>) => {
    const queue = items.filter((i) =>
      only ? only.has(i.id) : i.status !== "done",
    );
    if (!queue.length) return;
    cancelled.current = false;
    setPhase("processing");
    setNotice("");
    queue.forEach((i) => update(i.id, { status: "pending", error: undefined }));
    const useWorker =
      typeof OffscreenCanvas !== "undefined" && typeof Worker !== "undefined";
    const workerUrl = useWorker
      ? URL.createObjectURL(
          new Blob([WORKER_CODE], { type: "text/javascript" }),
        )
      : "";
    const results = new Map<string, { blob?: Blob; error?: string }>();
    let next = 0;
    const lane = async () => {
      const worker = useWorker ? new Worker(workerUrl) : null;
      if (worker) workers.current.push(worker);
      while (!cancelled.current && next < queue.length) {
        const item = queue[next++];
        update(item.id, { status: "processing" });
        const type = item.file.type;
        const result: { blob?: Blob; error?: string } = await (worker
          ? new Promise<{ blob?: Blob; error?: string }>((resolve) => {
              worker.onmessage = (e) => resolve(e.data);
              worker.onerror = () =>
                resolve({ error: "The converter stopped unexpectedly." });
              worker.postMessage({ id: item.id, file: item.file, type });
            })
          : convertOnPage(item.file, type).then(
              (blob) => ({ blob }),
              (err: Error) => ({ error: err.message }),
            ));
        if (cancelled.current) break;
        results.set(item.id, result);
        update(
          item.id,
          result.blob
            ? {
                status: "done",
                out: result.blob,
                outUrl: URL.createObjectURL(result.blob),
                changedType: result.blob.type !== type,
              }
            : { status: "failed", error: result.error },
        );
      }
      worker?.terminate();
    };
    await Promise.all(
      Array.from({ length: Math.min(WORKERS, queue.length) }, lane),
    );
    workers.current = [];
    if (workerUrl) URL.revokeObjectURL(workerUrl);
    if (cancelled.current) {
      setItems((current) =>
        current.map((i) =>
          i.status === "processing" ||
          (i.status === "pending" && queue.some((q) => q.id === i.id))
            ? { ...i, status: "pending" }
            : i,
        ),
      );
      setPhase("pick");
      setNotice("Stopped. Images already converted are kept.");
      return;
    }
    const failed = [...results.values()].filter((r) => r.error).length;
    const ok = [...results.values()].filter((r) => r.blob).length;
    if (ok) track(TOOL, "complete", ok);
    if (failed) track(TOOL, "fail", failed);
    await buildZip();
  };

  const buildZip = async () => {
    setPhase("zipping");
    setZipProgress(0);
    const done = await new Promise<Item[]>((resolve) =>
      setItems((current) => {
        resolve(current.filter((i) => i.status === "done" && i.out));
        return current;
      }),
    );
    if (!done.length) {
      setPhase("done");
      setZip(null);
      return;
    }
    const { default: JSZip } = await import("jszip");
    const archive = new JSZip();
    const taken = new Set<string>();
    for (const item of done)
      archive.file(outputName(item.file, item.out!.type, taken), item.out!);
    const blob = await archive.generateAsync(
      { type: "blob", compression: "STORE", streamFiles: true },
      (meta) => setZipProgress(Math.round(meta.percent)),
    );
    if (zip) URL.revokeObjectURL(zip.url);
    const name = `BAPPI-Black-and-White-Images-${new Date().toISOString().slice(0, 10)}.zip`;
    const url = URL.createObjectURL(blob);
    let started = false;
    try {
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      started = true;
    } catch {
      started = false;
    }
    setZip({ url, name, bytes: blob.size, started });
    setPhase("done");
  };

  const cancel = () => {
    cancelled.current = true;
    workers.current.forEach((w) => w.terminate());
    workers.current = [];
  };
  const restart = () => {
    if (zip) URL.revokeObjectURL(zip.url);
    setZip(null);
    clear();
    setPhase("pick");
  };
  const retryFailed = () =>
    run(new Set(items.filter((i) => i.status === "failed").map((i) => i.id)));

  const counts = {
    total: items.length,
    done: items.filter((i) => i.status === "done").length,
    processing: items.filter((i) => i.status === "processing").length,
    pending: items.filter((i) => i.status === "pending").length,
    failed: items.filter((i) => i.status === "failed").length,
  };
  const finished = counts.done + counts.failed;
  const percent = counts.total
    ? Math.round((finished / counts.total) * 100)
    : 0;
  const busy = phase === "processing" || phase === "zipping";
  const changed = items.some((i) => i.changedType);

  return (
    <main className="home">
      <div className="home-wrap tool-page">
        <section className="head">
          <div>
            <p className="crumb">Image Tools</p>
            <h1>
              <Contrast size={26} aria-hidden="true" /> Batch Black &amp; White
              Converter
            </h1>
            <p>
              Convert many images to black and white at once. Everything happens
              in your browser, so your images are never uploaded.
            </p>
          </div>
        </section>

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
              if (e.key === "Enter" || e.key === " ") input.current?.click();
            }}
          >
            <UploadCloud size={34} aria-hidden="true" />
            <strong>Drop images here, or click to choose</strong>
            <span>
              JPG, PNG or WebP · up to {MAX_FILES} images · 30 MB each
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
                    {counts.total} {counts.total === 1 ? "image" : "images"} ·{" "}
                    {size(items.reduce((s, i) => s + i.file.size, 0))}
                  </span>
                  <div className="adm-actions">
                    <button className="btn ghost" onClick={clear}>
                      <Trash2 size={15} aria-hidden="true" /> Clear all
                    </button>
                    <button className="btn primary" onClick={() => run()}>
                      <Contrast size={16} aria-hidden="true" /> Convert{" "}
                      {counts.total - counts.done === counts.total
                        ? "all"
                        : `${counts.total - counts.done} left`}
                    </button>
                  </div>
                </>
              )}
              {busy && (
                <div className="bw-progress">
                  <div className="bw-progress-top">
                    <strong>
                      {phase === "zipping"
                        ? `Building ZIP ${zipProgress}%`
                        : `Converting ${percent}%`}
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
                        width: `${phase === "zipping" ? zipProgress : percent}%`,
                      }}
                    />
                  </div>
                  <p className="bw-counts">
                    <span>{counts.total} total</span>
                    <span className="ok">{counts.done} done</span>
                    <span>{counts.processing} working</span>
                    <span>{counts.pending} waiting</span>
                    {counts.failed > 0 && (
                      <span className="bad">{counts.failed} failed</span>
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
                      <CheckCircle2 size={20} aria-hidden="true" />{" "}
                      {zip.started
                        ? "Your ZIP is downloading"
                        : "Your ZIP is ready"}
                    </h2>
                    <div className="adm-cards">
                      <div className="stat">
                        <span>Converted</span>
                        <strong>{counts.done}</strong>
                      </div>
                      <div className={`stat${counts.failed ? " warn" : ""}`}>
                        <span>Failed</span>
                        <strong>{counts.failed}</strong>
                      </div>
                      <div className="stat">
                        <span>ZIP size</span>
                        <strong>{size(zip.bytes)}</strong>
                      </div>
                    </div>
                    <p className="adm-hint">
                      {zip.name}
                      {changed
                        ? " · Some images were saved as PNG because this browser can’t save their original format."
                        : ""}{" "}
                      If the download didn’t start, use the button below.
                    </p>
                  </>
                ) : (
                  <h2>
                    <XCircle size={20} aria-hidden="true" /> No images could be
                    converted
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
                  {counts.failed > 0 && (
                    <button className="btn ghost" onClick={retryFailed}>
                      <RotateCcw size={15} aria-hidden="true" /> Retry{" "}
                      {counts.failed} failed
                    </button>
                  )}
                  <button className="btn ghost" onClick={restart}>
                    Start again
                  </button>
                </div>
              </section>
            )}

            <ul className="bw-list">
              {items.map((item, n) => (
                <li key={item.id} className={item.status}>
                  <img
                    src={
                      item.status === "done" && item.outUrl
                        ? item.outUrl
                        : item.thumb
                    }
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
                      `#${n + 1} Waiting`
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
    </main>
  );
}
