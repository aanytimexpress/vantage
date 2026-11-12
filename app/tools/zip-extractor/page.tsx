"use client";

import { useEffect, useRef, useState } from "react";
import {
  Download,
  File,
  FileArchive,
  Folder,
  Loader2,
  Search,
  UploadCloud,
  X,
} from "lucide-react";
import { track } from "@/lib/track";
import { size } from "@/components/BatchImageTool";
import "../tools.css";

type Entry = {
  path: string;
  name: string;
  dir: string;
  bytes: number;
  date: Date;
};
type Zip = {
  file(path: string): { async(type: "blob"): Promise<Blob> } | null;
};
const IMG = /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i;

// Open a ZIP in the browser, see what's inside, and save single files. Nothing is uploaded.
export default function ZipExtractor() {
  const [name, setName] = useState("");
  const [entries, setEntries] = useState<Entry[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [preview, setPreview] = useState<{ name: string; url: string } | null>(
    null,
  );
  const [dragging, setDragging] = useState(false);
  const zip = useRef<Zip | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    track("zip-extractor", "open");
  }, []);

  const open = async (file?: File) => {
    if (!file) return;
    if (
      !/\.zip$/i.test(file.name) &&
      file.type !== "application/zip" &&
      file.type !== "application/x-zip-compressed"
    ) {
      setError("That isn’t a ZIP file.");
      return;
    }
    if (file.size > 500 * 1024 * 1024) {
      setError("ZIP files up to 500 MB can be opened here.");
      return;
    }
    setBusy(true);
    setError("");
    setEntries([]);
    setName(file.name);
    try {
      const { default: JSZip } = await import("jszip");
      const archive = await JSZip.loadAsync(file);
      zip.current = archive as unknown as Zip;
      const list: Entry[] = [];
      archive.forEach((path, item) => {
        if (
          item.dir ||
          path.startsWith("__MACOSX/") ||
          path.endsWith(".DS_Store")
        )
          return;
        const parts = path.split("/");
        list.push({
          path,
          name: parts.pop() ?? path,
          dir: parts.join("/"),
          bytes:
            (item as unknown as { _data?: { uncompressedSize?: number } })._data
              ?.uncompressedSize ?? 0,
          date: item.date,
        });
      });
      list.sort((a, b) => a.path.localeCompare(b.path));
      setEntries(list);
      track("zip-extractor", "complete", list.length);
    } catch {
      setError(
        "This ZIP couldn’t be opened. It may be damaged or password protected.",
      );
      track("zip-extractor", "fail", 1);
    } finally {
      setBusy(false);
    }
  };
  const save = async (entry: Entry) => {
    const blob = await zip.current?.file(entry.path)?.async("blob");
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = entry.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };
  const show = async (entry: Entry) => {
    const blob = await zip.current?.file(entry.path)?.async("blob");
    if (!blob) return;
    const type = entry.name.toLowerCase().endsWith(".svg")
      ? "image/svg+xml"
      : blob.type;
    if (preview) URL.revokeObjectURL(preview.url);
    setPreview({
      name: entry.name,
      url: URL.createObjectURL(type ? new Blob([blob], { type }) : blob),
    });
  };
  const reset = () => {
    setEntries([]);
    setName("");
    setError("");
    zip.current = null;
    if (preview) URL.revokeObjectURL(preview.url);
    setPreview(null);
  };

  const q = query.trim().toLowerCase();
  const shown = entries.filter((e) => e.path.toLowerCase().includes(q));
  const total = entries.reduce((s, e) => s + e.bytes, 0);
  const folders = new Set(entries.map((e) => e.dir).filter(Boolean)).size;

  return (
    <main className="home">
      <div className="home-wrap tool-page">
        <section className="head">
          <div>
            <p className="crumb">File Tools</p>
            <h1>
              <FileArchive size={26} aria-hidden="true" /> ZIP Extractor
            </h1>
            <p>
              Open a ZIP file right in your browser, look inside, preview images
              and save only the files you need.
            </p>
          </div>
        </section>

        {!entries.length && (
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
              open(e.dataTransfer.files[0]);
            }}
            onClick={() => !busy && input.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") input.current?.click();
            }}
          >
            {busy ? (
              <Loader2 className="spin" size={34} aria-hidden="true" />
            ) : (
              <UploadCloud size={34} aria-hidden="true" />
            )}
            <strong>
              {busy
                ? `Opening ${name}…`
                : "Drop a ZIP file here, or click to choose"}
            </strong>
            <span>Up to 500 MB · stays on your computer</span>
            <input
              ref={input}
              type="file"
              accept=".zip,application/zip"
              hidden
              onChange={(e) => {
                open(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </div>
        )}
        {error && (
          <div className="alert" role="alert">
            <div>
              <strong>That didn’t work</strong>
              <p>{error}</p>
            </div>
          </div>
        )}

        {entries.length > 0 && (
          <>
            <section className="adm-cards">
              <div className="stat">
                <span>ZIP file</span>
                <strong className="zx-name" title={name}>
                  {name}
                </strong>
              </div>
              <div className="stat">
                <span>Files</span>
                <strong>{entries.length}</strong>
              </div>
              <div className="stat">
                <span>Folders</span>
                <strong>{folders}</strong>
              </div>
              <div className="stat">
                <span>Unpacked size</span>
                <strong>{size(total)}</strong>
              </div>
            </section>
            <section className="team">
              <div className="team-bar">
                <label className="search">
                  <Search size={15} aria-hidden="true" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Find a file"
                    aria-label="Find a file"
                  />
                </label>
                <button className="btn ghost sm" onClick={reset}>
                  Open another ZIP
                </button>
              </div>
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Folder</th>
                      <th>Size</th>
                      <th>
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.slice(0, 2000).map((e) => (
                      <tr key={e.path}>
                        <td className="strong">
                          <span className="adm-who">
                            <File size={15} aria-hidden="true" />
                            {e.name}
                          </span>
                        </td>
                        <td>
                          {e.dir ? (
                            <span className="adm-who muted">
                              <Folder size={14} aria-hidden="true" />
                              {e.dir}
                            </span>
                          ) : (
                            <span className="muted">—</span>
                          )}
                        </td>
                        <td>{size(e.bytes)}</td>
                        <td className="actions">
                          {IMG.test(e.name) && (
                            <button
                              className="btn ghost sm"
                              onClick={() => show(e)}
                            >
                              Preview
                            </button>
                          )}
                          <button
                            className="btn ghost sm"
                            onClick={() => save(e)}
                          >
                            <Download size={14} aria-hidden="true" /> Save
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {shown.length > 2000 && (
                <p className="adm-hint pad">
                  Showing the first 2,000 files. Search to find others.
                </p>
              )}
              {!shown.length && (
                <p className="none">No file matches “{query}”.</p>
              )}
            </section>
          </>
        )}

        {preview && (
          <div
            className="cmdk-back"
            onMouseDown={() => {
              URL.revokeObjectURL(preview.url);
              setPreview(null);
            }}
          >
            <div
              className="zx-preview"
              onMouseDown={(e) => e.stopPropagation()}
            >
              <div className="zx-preview-head">
                <strong>{preview.name}</strong>
                <button
                  className="adm-icon"
                  onClick={() => {
                    URL.revokeObjectURL(preview.url);
                    setPreview(null);
                  }}
                  aria-label="Close preview"
                >
                  <X size={16} />
                </button>
              </div>
              <img src={preview.url} alt={preview.name} />
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
