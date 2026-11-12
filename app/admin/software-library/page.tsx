"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  Check,
  ChevronLeft,
  Cloud,
  Eye,
  File,
  Folder,
  FolderOpen,
  HardDrive,
  ImagePlus,
  Link2,
  Loader2,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Search,
  Tags,
  Trash2,
  Unplug,
  X,
} from "lucide-react";
import ToolIcon from "@/components/ToolIcon";
import {
  formatBytes,
  formatDate,
  mediaUrl,
  SoftwareIcon,
} from "@/components/SoftwareBits";
import "../../tools/tools.css";
import "../../software-library/software.css";

type Variant = {
  id?: number;
  label: string;
  os: string;
  arch: string;
  version: string;
  kind: "drive" | "external";
  driveFileId: string;
  externalUrl: string;
  driveName?: string;
  size?: number | null;
  modifiedAt?: string | null;
  availability?: string;
  checkedAt?: string | null;
  note?: string;
};
type Item = {
  id: number;
  slug: string;
  name: string;
  shortDesc: string;
  description: string;
  categoryId: number | null;
  type: string;
  version: string;
  developer: string;
  website: string;
  license: string;
  verification: string;
  sourceNote: string;
  verifiedAt: string | null;
  requirements: string;
  installSteps: string;
  changelog: string;
  hasIcon: boolean;
  screenshotCount: number;
  featured: boolean;
  status: "draft" | "published";
  downloads: number;
  updatedAt: string;
  variants: Variant[];
};
type Cat = {
  id: number;
  slug: string;
  name: string;
  description: string;
  icon: string;
  sort: number;
  count?: number;
};
type Options = {
  licenses: string[];
  verification: string[];
  os: string[];
  arch: string[];
  types: string[];
};
type Shot = { src: string; value: string };
type Draft = Omit<
  Item,
  | "id"
  | "hasIcon"
  | "screenshotCount"
  | "downloads"
  | "updatedAt"
  | "verifiedAt"
> & {
  id?: number;
  verifiedAt: string;
  icon: string;
  iconSrc: string;
  shots: Shot[];
  redistributionOk: boolean;
};
type DriveStatus = {
  oauthConfigured: boolean;
  apiKeyConfigured: boolean;
  connected: boolean;
  email: string;
  connectedAt: string | null;
  mode: "oauth" | "apikey" | "none";
  rootFolderId: string;
  rootFolderName: string;
};
type DriveFile = {
  id: string;
  name: string;
  mimeType: string;
  size: number | null;
  modifiedTime: string | null;
  isFolder: boolean;
};
type Tab = "software" | "categories" | "drive" | "stats";

const CAT_ICONS = [
  "PenTool",
  "LayoutTemplate",
  "Type",
  "Image",
  "Video",
  "Wrench",
  "Palette",
  "Puzzle",
  "Package",
  "Zap",
  "FileArchive",
  "Tags",
];
const blankVariant = (): Variant => ({
  label: "",
  os: "Windows",
  arch: "64-bit",
  version: "",
  kind: "drive",
  driveFileId: "",
  externalUrl: "",
});
const blank = (): Draft => ({
  name: "",
  slug: "",
  shortDesc: "",
  description: "",
  categoryId: null,
  type: "Application",
  version: "",
  developer: "",
  website: "",
  license: "Freeware",
  verification: "Not Verified",
  sourceNote: "",
  verifiedAt: "",
  requirements: "",
  installSteps: "",
  changelog: "",
  featured: false,
  status: "draft",
  variants: [blankVariant()],
  iconSrc: "",
  shots: [],
  redistributionOk: false,
});
const AVAIL: Record<string, string> = {
  ok: "Available",
  missing: "Missing",
  private: "Not shared",
  error: "Problem",
  unknown: "Not checked",
};

// Shrinks an uploaded image in the browser and returns a WebP data URL under the size limit.
async function shrink(file: File, max: number, limit: number) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const q of [0.86, 0.75, 0.62, 0.5]) {
    const url = canvas.toDataURL("image/webp", q);
    if (url.length <= limit) return url;
  }
  throw new Error(
    "That image is too detailed to shrink enough. Try a smaller one.",
  );
}
async function api<T = Record<string, unknown>>(
  url: string,
  init?: RequestInit,
): Promise<T> {
  const r = await fetch(url, {
    ...init,
    headers: init?.body ? { "Content-Type": "application/json" } : undefined,
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok)
    throw new Error((d as { error?: string }).error ?? "That didn’t work.");
  return d as T;
}

// Browse the connected Google Drive and pick a file (or, in folder mode, a folder).
function DrivePicker({
  start,
  mode,
  onPick,
  onClose,
}: {
  start: string;
  mode: "file" | "folder";
  onPick: (f: DriveFile) => void;
  onClose: () => void;
}) {
  const [folder, setFolder] = useState(start);
  const [q, setQ] = useState("");
  const [data, setData] = useState<{
    folder: { id: string; name: string; parent: string };
    files: DriveFile[];
  } | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const t = setTimeout(
      () => {
        setData(null);
        setError("");
        api<{
          folder: { id: string; name: string; parent: string };
          files: DriveFile[];
        }>(
          `/api/admin/software/drive?folder=${encodeURIComponent(folder)}&q=${encodeURIComponent(q)}`,
        )
          .then(setData)
          .catch((e) => setError(e.message));
      },
      q ? 300 : 0,
    );
    return () => clearTimeout(t);
  }, [folder, q]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);
  return (
    <div
      className="sl-picker"
      role="dialog"
      aria-modal="true"
      aria-label="Choose from Google Drive"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {data?.folder.parent && !q && (
            <button
              className="btn ghost sm"
              onClick={() => setFolder(data.folder.parent)}
              aria-label="Up one folder"
            >
              <ChevronLeft size={15} />
            </button>
          )}
          <strong style={{ flex: 1, color: "var(--head)" }}>
            {q ? `Search: ${q}` : (data?.folder.name ?? "Google Drive")}
          </strong>
          {mode === "folder" && data && !q && (
            <button
              className="btn primary sm"
              onClick={() =>
                onPick({
                  id: data.folder.id,
                  name: data.folder.name,
                  mimeType: "application/vnd.google-apps.folder",
                  size: null,
                  modifiedTime: null,
                  isFolder: true,
                })
              }
            >
              <Check size={14} /> Use this folder
            </button>
          )}
          <button className="btn ghost sm" onClick={onClose} aria-label="Close">
            <X size={15} />
          </button>
        </div>
        <label className="sl-search" style={{ maxWidth: "none" }}>
          <Search size={17} aria-hidden="true" />
          <input
            style={{ height: 44 }}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={
              mode === "file"
                ? "Search files by name"
                : "Search folders by name"
            }
            aria-label="Search Drive"
          />
        </label>
        {error ? (
          <p className="sl-msg">{error}</p>
        ) : !data ? (
          <p className="admin-empty">
            <Loader2 className="spin" size={16} /> Loading…
          </p>
        ) : (
          <ul>
            {data.files
              .filter((f) => mode === "file" || f.isFolder)
              .map((f) => (
                <li key={f.id}>
                  <button
                    onClick={() =>
                      f.isFolder ? (setQ(""), setFolder(f.id)) : onPick(f)
                    }
                  >
                    {f.isFolder ? (
                      <Folder size={18} aria-hidden="true" />
                    ) : (
                      <File size={18} aria-hidden="true" />
                    )}
                    <span
                      style={{
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {f.name}
                    </span>
                    <em>{f.isFolder ? "Folder" : formatBytes(f.size)}</em>
                    <em>{formatDate(f.modifiedTime)}</em>
                  </button>
                </li>
              ))}
            {!data.files.length && (
              <li style={{ padding: 16, color: "var(--muted)" }}>
                {q ? "No files match." : "This folder is empty."}
              </li>
            )}
          </ul>
        )}
        <p className="adm-hint">
          {mode === "file"
            ? "Folders open on click; clicking a file attaches it. Google Docs files can’t be downloaded as installers."
            : 'Open the folder you want, then press "Use this folder".'}
        </p>
      </div>
    </div>
  );
}

export default function SoftwareAdmin() {
  const [tab, setTab] = useState<Tab>("software");
  const [data, setData] = useState<
    { items: Item[]; categories: Cat[]; options: Options } | null | undefined
  >(undefined);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [drive, setDrive] = useState<{
    status: DriveStatus;
    redirectUri: string;
  } | null>(null);
  const [picker, setPicker] = useState<{
    mode: "file" | "folder";
    index?: number;
  } | null>(null);
  const [filter, setFilter] = useState("");

  const load = useCallback(
    () =>
      api<{ items: Item[]; categories: Cat[]; options: Options }>(
        "/api/admin/software",
      )
        .then(setData)
        .catch(() => setData(null)),
    [],
  );
  const loadDrive = useCallback(
    () =>
      api<{ status: DriveStatus; redirectUri: string }>(
        "/api/admin/software/drive",
      )
        .then(setDrive)
        .catch(() => {}),
    [],
  );
  useEffect(() => {
    load();
    loadDrive();
    const u = new URLSearchParams(window.location.search);
    const t = u.get("tab") as Tab | null;
    if (t && ["software", "categories", "drive", "stats"].includes(t))
      setTab(t);
    const d = u.get("drive");
    if (d) {
      setMsg(d === "connected" ? "Google Drive is connected." : d);
      window.history.replaceState(
        null,
        "",
        "/admin/software-library?tab=drive",
      );
    }
  }, [load, loadDrive]);

  if (data === undefined)
    return (
      <main className="home">
        <div className="home-wrap">
          <p className="admin-empty">
            <Loader2 className="spin" size={16} /> Loading…
          </p>
        </div>
      </main>
    );
  if (!data)
    return (
      <main className="home">
        <div className="home-wrap">
          <div className="admin-gate">
            <h1>Admins only</h1>
            <p>Only admins can manage the Software Library.</p>
            <Link className="btn primary" href="/">
              Home
            </Link>
          </div>
        </div>
      </main>
    );
  const opt = data.options;

  const edit = (item?: Item) => {
    setMsg("");
    if (!item) {
      setDraft(blank());
      return;
    }
    setDraft({
      ...item,
      verifiedAt: item.verifiedAt ?? "",
      icon: item.hasIcon ? "keep" : "",
      iconSrc: item.hasIcon ? mediaUrl(item.id, "icon", item.updatedAt) : "",
      shots: Array.from({ length: item.screenshotCount }, (_, i) => ({
        src: mediaUrl(item.id, i, item.updatedAt),
        value: `keep:${i}`,
      })),
      variants: item.variants.length ? item.variants : [blankVariant()],
      redistributionOk: false,
    });
  };
  const setV = (i: number, patch: Partial<Variant>) =>
    setDraft(
      (d) =>
        d && {
          ...d,
          variants: d.variants.map((v, j) =>
            j === i ? { ...v, ...patch } : v,
          ),
        },
    );
  const save = async (status: "draft" | "published") => {
    if (!draft) return;
    setBusy(true);
    setMsg("");
    try {
      const body = {
        ...draft,
        status,
        icon: draft.icon,
        screenshots: draft.shots.map((s) => s.value),
        variants: draft.variants.filter((v) => v.driveFileId || v.externalUrl),
      };
      const r = await api<{ id: number; slug: string; notes: string[] }>(
        "/api/admin/software",
        { method: draft.id ? "PUT" : "POST", body: JSON.stringify(body) },
      );
      await load();
      setMsg(
        `${status === "published" ? "Published" : "Saved as draft"}.${r.notes.length ? `Check the downloads: ${r.notes.join(" ")}` : ""}`,
      );
      setDraft(null);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "That didn’t save.");
    } finally {
      setBusy(false);
    }
  };
  const remove = async (item: Item) => {
    if (
      !window.confirm(
        `Remove “${item.name}” from the website?\n\nThe files stay in your Google Drive; only the listing is deleted.`,
      )
    )
      return;
    try {
      await api(`/api/admin/software?id=${item.id}`, { method: "DELETE" });
      setMsg(`Removed ${item.name}.`);
      load();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "That didn’t work.");
    }
  };
  const check = async (variantId?: number) => {
    setBusy(true);
    setMsg("");
    try {
      const r = await api<{
        results: { availability: string; message: string }[];
      }>("/api/admin/software/drive", {
        method: "POST",
        body: JSON.stringify({ action: "check", variantId }),
      });
      const bad = r.results.filter((x) => x.availability !== "ok");
      setMsg(
        variantId
          ? (r.results[0]?.message ?? "Checked.")
          : `Checked ${r.results.length} Drive downloads: ${r.results.length - bad.length} available${bad.length ? `, ${bad.length} need attention` : ""}.`,
      );
      await load();
      if (draft?.id) {
        const fresh = (
          await api<{ items: Item[] }>("/api/admin/software")
        ).items.find((i) => i.id === draft.id);
        if (fresh)
          setDraft(
            (d) =>
              d && {
                ...d,
                variants: d.variants.map(
                  (v) => fresh.variants.find((f) => f.id === v.id) ?? v,
                ),
              },
          );
      }
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Check failed.");
    } finally {
      setBusy(false);
    }
  };
  const pasteFile = async (i: number, value: string) => {
    setV(i, {
      driveFileId: value,
      driveName: "",
      size: null,
      availability: "unknown",
    });
    if (!value.trim()) return;
    try {
      const r = await api<{ file: DriveFile }>("/api/admin/software/drive", {
        method: "POST",
        body: JSON.stringify({ action: "inspect", file: value }),
      });
      setV(i, {
        driveFileId: r.file.id,
        driveName: r.file.name,
        size: r.file.size,
        modifiedAt: r.file.modifiedTime,
        note: "",
      });
    } catch (e) {
      setV(i, {
        note: e instanceof Error ? e.message : "Could not read that file.",
      });
    }
  };
  const addShots = async (files: FileList | null) => {
    if (!files || !draft) return;
    try {
      const room = 6 - draft.shots.length;
      const added: Shot[] = [];
      for (const f of [...files].slice(0, room)) {
        const url = await shrink(f, 1600, 880_000);
        added.push({ src: url, value: url });
      }
      setDraft((d) => d && { ...d, shots: [...d.shots, ...added] });
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "That image could not be used.");
    }
  };

  const items = data.items.filter(
    (i) =>
      !filter ||
      `${i.name}${i.developer}`.toLowerCase().includes(filter.toLowerCase()),
  );
  const issues = data.items.flatMap((i) =>
    i.variants.filter(
      (v) =>
        v.kind === "drive" &&
        v.availability &&
        !["ok", "unknown"].includes(v.availability),
    ),
  ).length;
  const paidFile =
    draft &&
    draft.license === "Paid Software" &&
    draft.variants.some((v) => v.kind === "drive" && v.driveFileId);

  return (
    <main className="home">
      <div className="home-wrap tool-page" style={{ maxWidth: 1400 }}>
        <section className="head">
          <div>
            <p className="crumb">
              <Link href="/admin">Admin panel</Link>
            </p>
            <h1>
              <Package size={26} aria-hidden="true" /> Software Library
            </h1>
            <p>
              Add software, connect files from Google Drive, and see what people
              download.
            </p>
          </div>
          <Link className="btn ghost" href="/software-library" target="_blank">
            <Eye size={15} /> View library
          </Link>
        </section>
        {msg && (
          <div className="adm-done" role="status" style={{ marginTop: 16 }}>
            {msg}
          </div>
        )}

        <div className="adm" style={{ marginTop: 20 }}>
          <nav className="adm-nav" aria-label="Software Library admin">
            <button
              className={tab === "software" ? "on" : ""}
              onClick={() => setTab("software")}
            >
              <Package size={16} /> Software
            </button>
            <button
              className={tab === "categories" ? "on" : ""}
              onClick={() => {
                setTab("categories");
                setDraft(null);
              }}
            >
              <Tags size={16} /> Categories
            </button>
            <button
              className={tab === "drive" ? "on" : ""}
              onClick={() => {
                setTab("drive");
                setDraft(null);
              }}
            >
              <Cloud size={16} /> Google Drive
            </button>
            <button
              className={tab === "stats" ? "on" : ""}
              onClick={() => {
                setTab("stats");
                setDraft(null);
              }}
            >
              <BarChart3 size={16} /> Downloads
            </button>
          </nav>

          <div className="adm-main">
            {tab === "software" && !draft && (
              <>
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: 10,
                    alignItems: "center",
                  }}
                >
                  <button className="btn primary" onClick={() => edit()}>
                    <Plus size={15} /> Add software
                  </button>
                  <button
                    className="btn ghost"
                    disabled={busy}
                    onClick={() => check()}
                  >
                    {busy ? (
                      <Loader2 className="spin" size={15} />
                    ) : (
                      <RefreshCw size={15} />
                    )}{" "}
                    Check all Drive files
                  </button>
                  <input
                    className="sl-code"
                    style={{
                      height: 40,
                      minWidth: 220,
                      flex: 1,
                      border: 0,
                      padding: "0 12px",
                    }}
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                    placeholder="Find a listing"
                    aria-label="Find a listing"
                  />
                </div>
                {issues > 0 && (
                  <p className="sl-msg" style={{ marginTop: 12 }}>
                    {issues} Drive download{issues === 1 ? "" : "s"} can’t be
                    downloaded right now (missing or not shared). Open the
                    listing to see which.
                  </p>
                )}
                <div className="sl-adm-list" style={{ marginTop: 14 }}>
                  {items.map((i) => (
                    <div key={i.id} className="sl-row">
                      <SoftwareIcon item={i} />
                      <div style={{ minWidth: 0 }}>
                        <strong>{i.name}</strong>
                        <small>
                          {[
                            data.categories.find((c) => c.id === i.categoryId)
                              ?.name ?? "No category",
                            i.version && `v${i.version}`,
                            i.license,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </small>
                      </div>
                      <div
                        style={{ display: "flex", flexWrap: "wrap", gap: 6 }}
                      >
                        <span className={`sl-state ${i.status}`}>
                          {i.status === "published" ? "Published" : "Draft"}
                        </span>
                        {i.featured && (
                          <span className="sl-state">Featured</span>
                        )}
                        <span className="sl-state">
                          {i.variants.length} download
                          {i.variants.length === 1 ? "" : "s"}
                        </span>
                        {i.variants.some(
                          (v) =>
                            v.kind === "drive" &&
                            v.availability &&
                            !["ok", "unknown"].includes(v.availability),
                        ) && (
                          <span className="sl-state error">
                            Needs attention
                          </span>
                        )}
                        <span className="sl-state">{i.downloads} started</span>
                      </div>
                      <div className="adm-actions">
                        <button
                          className="btn ghost sm"
                          onClick={() => edit(i)}
                        >
                          <Pencil size={14} /> Edit
                        </button>
                        <a
                          className="btn ghost sm"
                          href={`/software-library/${i.slug}`}
                          target="_blank"
                          rel="noopener"
                        >
                          <Eye size={14} /> Preview
                        </a>
                        <button
                          className="btn ghost sm danger"
                          onClick={() => remove(i)}
                          aria-label={`Delete ${i.name}`}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                  {!items.length && (
                    <div className="sl-empty">
                      <strong>
                        {filter ? "No listing matches" : "No software yet"}
                      </strong>
                      <span>
                        {filter
                          ? "Try another name."
                          : "Add your first listing. Connect Google Drive first if it will have files."}
                      </span>
                    </div>
                  )}
                </div>
              </>
            )}

            {tab === "software" && draft && (
              <form
                className="adm-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  save(draft.status);
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <button
                    type="button"
                    className="btn ghost sm"
                    onClick={() => setDraft(null)}
                  >
                    <ChevronLeft size={15} /> Back
                  </button>
                  <h2 style={{ margin: 0, color: "var(--head)" }}>
                    {draft.id ? `Edit ${draft.name}` : "Add software"}
                  </h2>
                </div>

                <section className="adm-box adm-form" style={{ marginTop: 0 }}>
                  <h2>Basics</h2>
                  <div className="adm-grid">
                    <label className="field">
                      <span>Software name</span>
                      <input
                        required
                        value={draft.name}
                        onChange={(e) =>
                          setDraft({ ...draft, name: e.target.value })
                        }
                        placeholder="7-Zip"
                      />
                    </label>
                    <label className="field">
                      <span>Address (slug)</span>
                      <input
                        value={draft.slug}
                        onChange={(e) =>
                          setDraft({ ...draft, slug: e.target.value })
                        }
                        placeholder="made from the name if empty"
                      />
                    </label>
                    <label className="field">
                      <span>Category</span>
                      <select
                        value={draft.categoryId ?? ""}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            categoryId: Number(e.target.value) || null,
                          })
                        }
                      >
                        <option value="">No category</option>
                        {data.categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="field">
                      <span>Type</span>
                      <select
                        value={draft.type}
                        onChange={(e) =>
                          setDraft({ ...draft, type: e.target.value })
                        }
                      >
                        {opt.types.map((t) => (
                          <option key={t}>{t}</option>
                        ))}
                      </select>
                    </label>
                    <label className="field">
                      <span>Latest version</span>
                      <input
                        value={draft.version}
                        onChange={(e) =>
                          setDraft({ ...draft, version: e.target.value })
                        }
                        placeholder="24.08"
                      />
                    </label>
                    <label className="field">
                      <span>Developer</span>
                      <input
                        value={draft.developer}
                        onChange={(e) =>
                          setDraft({ ...draft, developer: e.target.value })
                        }
                        placeholder="Igor Pavlov"
                      />
                    </label>
                    <label className="field wide">
                      <span>Short description</span>
                      <input
                        maxLength={200}
                        value={draft.shortDesc}
                        onChange={(e) =>
                          setDraft({ ...draft, shortDesc: e.target.value })
                        }
                        placeholder="One sentence shown on the card"
                      />
                    </label>
                    <label className="field wide">
                      <span>Full description</span>
                      <textarea
                        rows={5}
                        value={draft.description}
                        onChange={(e) =>
                          setDraft({ ...draft, description: e.target.value })
                        }
                      />
                    </label>
                  </div>
                </section>

                <section className="adm-box adm-form" style={{ marginTop: 0 }}>
                  <h2>Icon and screenshots</h2>
                  <div
                    style={{
                      display: "flex",
                      gap: 14,
                      alignItems: "center",
                      flexWrap: "wrap",
                    }}
                  >
                    <span className="sl-icon xl">
                      {draft.iconSrc ? (
                        <img src={draft.iconSrc} alt="" />
                      ) : (
                        draft.name.charAt(0).toUpperCase() || "?"
                      )}
                    </span>
                    <label className="btn ghost">
                      <ImagePlus size={15} />{" "}
                      {draft.iconSrc ? "Change icon" : "Upload icon"}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        hidden
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          e.target.value = "";
                          if (!f) return;
                          try {
                            const url = await shrink(f, 256, 190_000);
                            setDraft((d) => ({
                              ...d,
                              icon: url,
                              iconSrc: url,
                            }));
                          } catch (er) {
                            setMsg(
                              er instanceof Error ? er.message : "Icon failed",
                            );
                          }
                        }}
                      />
                    </label>
                    {draft.iconSrc && (
                      <button
                        type="button"
                        className="btn ghost danger"
                        onClick={() =>
                          setDraft({ ...draft, icon: "", iconSrc: "" })
                        }
                      >
                        Remove icon
                      </button>
                    )}
                  </div>
                  <div className="sl-thumbs">
                    {draft.shots.map((s, i) => (
                      <div key={i} className="sl-thumb">
                        <img src={s.src} alt={`Screenshot ${i + 1}`} />
                        <button
                          type="button"
                          onClick={() =>
                            setDraft({
                              ...draft,
                              shots: draft.shots.filter((_, j) => j !== i),
                            })
                          }
                          aria-label={`Remove screenshot ${i + 1}`}
                        >
                          <X size={13} />
                        </button>
                      </div>
                    ))}
                    {draft.shots.length < 6 && (
                      <label
                        className="sl-thumb"
                        style={{
                          display: "grid",
                          placeItems: "center",
                          cursor: "pointer",
                          color: "var(--muted)",
                        }}
                      >
                        <ImagePlus size={22} aria-label="Add screenshots" />
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          multiple
                          hidden
                          onChange={(e) => {
                            addShots(e.target.files);
                            e.target.value = "";
                          }}
                        />
                      </label>
                    )}
                  </div>
                  <p className="adm-hint">
                    Images are resized in your browser (icon 256 px, screenshots
                    up to 1600 px, at most 6).
                  </p>
                </section>

                <section className="adm-box adm-form" style={{ marginTop: 0 }}>
                  <h2>Downloads</h2>
                  <p className="adm-hint">
                    Add one option per system or version. Use a Drive file only
                    for software you’re allowed to share (freeware, open source,
                    your own). For paid apps like Adobe, add the official
                    download page.
                  </p>
                  {draft.variants.map((v, i) => (
                    <div key={i} className="sl-variant">
                      <div className="sl-variant-head">
                        <div className="tl-seg" style={{ maxWidth: 320 }}>
                          <button
                            type="button"
                            className={v.kind === "drive" ? "on" : ""}
                            onClick={() => setV(i, { kind: "drive" })}
                          >
                            <HardDrive size={14} /> Drive file
                          </button>
                          <button
                            type="button"
                            className={v.kind === "external" ? "on" : ""}
                            onClick={() => setV(i, { kind: "external" })}
                          >
                            <Link2 size={14} /> Official link
                          </button>
                        </div>
                        <div className="adm-actions">
                          {v.id && v.kind === "drive" && v.driveFileId && (
                            <button
                              type="button"
                              className="btn ghost sm"
                              disabled={busy}
                              onClick={() => check(v.id)}
                            >
                              <RefreshCw size={14} /> Check
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn ghost sm danger"
                            onClick={() =>
                              setDraft({
                                ...draft,
                                variants: draft.variants.filter(
                                  (_, j) => j !== i,
                                ),
                              })
                            }
                            aria-label="Remove this download"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                      <div className="adm-grid">
                        <label className="field">
                          <span>Button label</span>
                          <input
                            value={v.label}
                            onChange={(e) => setV(i, { label: e.target.value })}
                            placeholder="Windows 64-bit"
                          />
                        </label>
                        <label className="field">
                          <span>Operating system</span>
                          <select
                            value={v.os}
                            onChange={(e) => setV(i, { os: e.target.value })}
                          >
                            {opt.os.map((o) => (
                              <option key={o}>{o}</option>
                            ))}
                          </select>
                        </label>
                        <label className="field">
                          <span>Architecture</span>
                          <select
                            value={v.arch}
                            onChange={(e) => setV(i, { arch: e.target.value })}
                          >
                            {opt.arch.map((o) => (
                              <option key={o}>{o}</option>
                            ))}
                          </select>
                        </label>
                        <label className="field">
                          <span>Version</span>
                          <input
                            value={v.version}
                            onChange={(e) =>
                              setV(i, { version: e.target.value })
                            }
                            placeholder={draft.version || "24.08"}
                          />
                        </label>
                        {v.kind === "drive" ? (
                          <label className="field wide">
                            <span>Google Drive file</span>
                            <div style={{ display: "flex", gap: 8 }}>
                              <input
                                style={{ flex: 1 }}
                                value={v.driveFileId}
                                onChange={(e) =>
                                  setV(i, { driveFileId: e.target.value })
                                }
                                onBlur={(e) => pasteFile(i, e.target.value)}
                                placeholder="Paste a Drive link or file ID"
                              />
                              <button
                                type="button"
                                className="btn ghost"
                                disabled={
                                  !drive || drive.status.mode === "none"
                                }
                                onClick={() =>
                                  setPicker({ mode: "file", index: i })
                                }
                              >
                                <FolderOpen size={15} /> Choose
                              </button>
                            </div>
                          </label>
                        ) : (
                          <label className="field wide">
                            <span>Official download page</span>
                            <input
                              value={v.externalUrl}
                              onChange={(e) =>
                                setV(i, { externalUrl: e.target.value })
                              }
                              placeholder="https://www.adobe.com/products/photoshop.html"
                            />
                          </label>
                        )}
                      </div>
                      {v.kind === "drive" &&
                        (v.driveName || v.note || v.availability) && (
                          <div className="sl-file">
                            {v.driveName && <strong>{v.driveName}</strong>}
                            {v.size ? <span>{formatBytes(v.size)}</span> : null}
                            {v.modifiedAt && (
                              <span>Modified {formatDate(v.modifiedAt)}</span>
                            )}
                            {v.availability && (
                              <span className={`sl-state ${v.availability}`}>
                                {AVAIL[v.availability] ?? v.availability}
                              </span>
                            )}
                            {v.checkedAt && (
                              <span>Checked {formatDate(v.checkedAt)}</span>
                            )}
                            {v.note && (
                              <span style={{ color: "#ff7b7e" }}>{v.note}</span>
                            )}
                          </div>
                        )}
                    </div>
                  ))}
                  <button
                    type="button"
                    className="btn ghost"
                    style={{ justifySelf: "start" }}
                    onClick={() =>
                      setDraft({
                        ...draft,
                        variants: [...draft.variants, blankVariant()],
                      })
                    }
                  >
                    <Plus size={15} /> Add another download
                  </button>
                  {drive?.status.mode === "none" && (
                    <p className="adm-hint">
                      Google Drive isn’t connected, so you can only paste file
                      IDs once it is. Set it up in the Google Drive tab.
                    </p>
                  )}
                </section>

                <section className="adm-box adm-form" style={{ marginTop: 0 }}>
                  <h2>License and source</h2>
                  <div className="adm-grid">
                    <label className="field">
                      <span>License</span>
                      <select
                        value={draft.license}
                        onChange={(e) =>
                          setDraft({ ...draft, license: e.target.value })
                        }
                      >
                        {opt.licenses.map((o) => (
                          <option key={o}>{o}</option>
                        ))}
                      </select>
                    </label>
                    <label className="field">
                      <span>Official website</span>
                      <input
                        value={draft.website}
                        onChange={(e) =>
                          setDraft({ ...draft, website: e.target.value })
                        }
                        placeholder="https://www.7-zip.org"
                      />
                    </label>
                    <label className="field">
                      <span>Verification</span>
                      <select
                        value={draft.verification}
                        onChange={(e) =>
                          setDraft({ ...draft, verification: e.target.value })
                        }
                      >
                        {opt.verification.map((o) => (
                          <option key={o}>{o}</option>
                        ))}
                      </select>
                    </label>
                    <label className="field">
                      <span>Verified on</span>
                      <input
                        type="date"
                        value={draft.verifiedAt}
                        onChange={(e) =>
                          setDraft({ ...draft, verifiedAt: e.target.value })
                        }
                      />
                    </label>
                    <label className="field wide">
                      <span>Where the file came from (admins only)</span>
                      <input
                        value={draft.sourceNote}
                        onChange={(e) =>
                          setDraft({ ...draft, sourceNote: e.target.value })
                        }
                        placeholder="Downloaded from 7-zip.org on 2 Nov 2026, SHA-256 checked"
                      />
                    </label>
                  </div>
                  {paidFile && (
                    <label className="tl-check">
                      <input
                        type="checkbox"
                        checked={draft.redistributionOk}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            redistributionOk: e.target.checked,
                          })
                        }
                      />{" "}
                      I have written permission to redistribute this paid
                      software’s installer.
                    </label>
                  )}
                </section>

                <section className="adm-box adm-form" style={{ marginTop: 0 }}>
                  <h2>Details for the software page</h2>
                  <div className="adm-grid">
                    <label className="field wide">
                      <span>System requirements</span>
                      <textarea
                        rows={3}
                        value={draft.requirements}
                        onChange={(e) =>
                          setDraft({ ...draft, requirements: e.target.value })
                        }
                        placeholder={"Windows 10 or 11\n4 GB RAM"}
                      />
                    </label>
                    <label className="field wide">
                      <span>Installation instructions</span>
                      <textarea
                        rows={4}
                        value={draft.installSteps}
                        onChange={(e) =>
                          setDraft({ ...draft, installSteps: e.target.value })
                        }
                      />
                    </label>
                    <label className="field wide">
                      <span>Changelog</span>
                      <textarea
                        rows={4}
                        value={draft.changelog}
                        onChange={(e) =>
                          setDraft({ ...draft, changelog: e.target.value })
                        }
                        placeholder={
                          "24.08 – faster extraction\n24.07 – bug fixes"
                        }
                      />
                    </label>
                  </div>
                  <label className="tl-check">
                    <input
                      type="checkbox"
                      checked={draft.featured}
                      onChange={(e) =>
                        setDraft({ ...draft, featured: e.target.checked })
                      }
                    />{" "}
                    Feature on the library page
                  </label>
                </section>

                <div className="adm-actions">
                  <button
                    type="button"
                    className="btn primary"
                    disabled={busy}
                    onClick={() => save("published")}
                  >
                    {busy ? (
                      <Loader2 className="spin" size={15} />
                    ) : (
                      <Check size={15} />
                    )}{" "}
                    Publish
                  </button>
                  <button
                    type="button"
                    className="btn ghost"
                    disabled={busy}
                    onClick={() => save("draft")}
                  >
                    <Save size={15} /> Save as draft
                  </button>
                  {draft.id && (
                    <a
                      className="btn ghost"
                      href={`/software-library/${draft.slug}`}
                      target="_blank"
                      rel="noopener"
                    >
                      <Eye size={15} /> Preview saved version
                    </a>
                  )}
                </div>
              </form>
            )}

            {tab === "categories" && (
              <Categories
                categories={data.categories}
                onChange={(cats) => setData({ ...data, categories: cats })}
                say={setMsg}
              />
            )}
            {tab === "drive" && (
              <DriveTab
                drive={drive}
                reload={loadDrive}
                say={setMsg}
                pickFolder={() => setPicker({ mode: "folder" })}
                check={() => check()}
                busy={busy}
              />
            )}
            {tab === "stats" && <Stats />}
          </div>
        </div>
      </div>
      {picker && (
        <DrivePicker
          start={drive?.status.rootFolderId ?? ""}
          mode={picker.mode}
          onClose={() => setPicker(null)}
          onPick={async (f) => {
            const p = picker;
            setPicker(null);
            if (p.mode === "file" && p.index !== undefined)
              setV(p.index, {
                driveFileId: f.id,
                driveName: f.name,
                size: f.size,
                modifiedAt: f.modifiedTime,
                availability: "unknown",
                note: "",
              });
            if (p.mode === "folder") {
              try {
                const r = await api<{ status: DriveStatus }>(
                  "/api/admin/software/drive",
                  {
                    method: "POST",
                    body: JSON.stringify({
                      action: "set-folder",
                      folder: f.id,
                    }),
                  },
                );
                setDrive((d) => d && { ...d, status: r.status });
                setMsg(`Library folder set to "${f.name}".`);
              } catch (e) {
                setMsg(e instanceof Error ? e.message : "That didn’t work.");
              }
            }
          }}
        />
      )}
    </main>
  );
}

function Categories({
  categories,
  onChange,
  say,
}: {
  categories: Cat[];
  onChange: (c: Cat[]) => void;
  say: (m: string) => void;
}) {
  const [rows, setRows] = useState(categories);
  const [busy, setBusy] = useState(false);
  useEffect(() => setRows(categories), [categories]);
  const post = async (body: Record<string, unknown>, done: string) => {
    setBusy(true);
    try {
      const r = await api<{ categories: Cat[] }>(
        "/api/admin/software/categories",
        { method: "POST", body: JSON.stringify(body) },
      );
      onChange(r.categories);
      say(done);
    } catch (e) {
      say(e instanceof Error ? e.message : "That didn’t work.");
    } finally {
      setBusy(false);
    }
  };
  const move = (i: number, d: number) => {
    const next = [...rows];
    const [c] = next.splice(i, 1);
    next.splice(i + d, 0, c);
    setRows(next);
    post({ action: "reorder", ids: next.map((c) => c.id) }, "Order saved.");
  };
  const set = (i: number, patch: Partial<Cat>) =>
    setRows((r) => r.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  return (
    <section className="adm-box" style={{ marginTop: 0 }}>
      <h2>
        <Tags size={17} /> Categories
      </h2>
      <div className="sl-adm-list">
        {rows.map((c, i) => (
          <div key={c.id || `new-${i}`} className="sl-variant">
            <div
              className="adm-grid"
              style={{
                gridTemplateColumns:
                  "minmax(180px, 1fr) minmax(220px, 2fr) 160px",
              }}
            >
              <label className="field">
                <span>Name</span>
                <input
                  value={c.name}
                  onChange={(e) => set(i, { name: e.target.value })}
                />
              </label>
              <label className="field">
                <span>Description</span>
                <input
                  value={c.description}
                  onChange={(e) => set(i, { description: e.target.value })}
                />
              </label>
              <label className="field">
                <span>Icon</span>
                <select
                  value={c.icon}
                  onChange={(e) => set(i, { icon: e.target.value })}
                >
                  {CAT_ICONS.map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="sl-variant-head">
              <span className="sl-file">
                <ToolIcon name={c.icon} size={16} />{" "}
                {c.id
                  ? `${c.count ?? 0} listing${c.count === 1 ? "" : "s"}`
                  : "New category"}
              </span>
              <div className="adm-actions">
                {c.id > 0 && (
                  <>
                    <button
                      className="btn ghost sm"
                      disabled={busy || i === 0}
                      onClick={() => move(i, -1)}
                      aria-label="Move up"
                    >
                      <ArrowUp size={14} />
                    </button>
                    <button
                      className="btn ghost sm"
                      disabled={
                        busy || i === rows.length - 1 || !rows[i + 1]?.id
                      }
                      onClick={() => move(i, 1)}
                      aria-label="Move down"
                    >
                      <ArrowDown size={14} />
                    </button>
                  </>
                )}
                <button
                  className="btn primary sm"
                  disabled={busy || !c.name.trim()}
                  onClick={() =>
                    post(
                      {
                        id: c.id || undefined,
                        name: c.name,
                        slug: c.slug,
                        description: c.description,
                        icon: c.icon,
                      },
                      c.id ? "Category saved." : "Category added.",
                    )
                  }
                >
                  <Save size={14} /> Save
                </button>
                {c.id > 0 ? (
                  <button
                    className="btn ghost sm danger"
                    disabled={busy}
                    onClick={() => {
                      if (
                        window.confirm(
                          `Delete the “${c.name}” category? Its software stays, without a category.`,
                        )
                      )
                        post(
                          { action: "delete", id: c.id },
                          "Category deleted.",
                        );
                    }}
                    aria-label={`Delete ${c.name}`}
                  >
                    <Trash2 size={14} />
                  </button>
                ) : (
                  <button
                    className="btn ghost sm"
                    onClick={() => setRows((r) => r.filter((_, j) => j !== i))}
                  >
                    Cancel
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
      <button
        className="btn ghost"
        style={{ marginTop: 12 }}
        onClick={() =>
          setRows((r) => [
            ...r,
            {
              id: 0,
              slug: "",
              name: "",
              description: "",
              icon: "Package",
              sort: r.length,
            },
          ])
        }
      >
        <Plus size={15} /> Add category
      </button>
    </section>
  );
}

function DriveTab({
  drive,
  reload,
  say,
  pickFolder,
  check,
  busy,
}: {
  drive: { status: DriveStatus; redirectUri: string } | null;
  reload: () => void;
  say: (m: string) => void;
  pickFolder: () => void;
  check: () => void;
  busy: boolean;
}) {
  const [folder, setFolder] = useState("");
  if (!drive)
    return (
      <p className="admin-empty">
        <Loader2 className="spin" size={16} /> Loading…
      </p>
    );
  const s = drive.status;
  const post = async (body: Record<string, unknown>, done: string) => {
    try {
      await api("/api/admin/software/drive", {
        method: "POST",
        body: JSON.stringify(body),
      });
      say(done);
      reload();
    } catch (e) {
      say(e instanceof Error ? e.message : "That didn’t work.");
    }
  };
  return (
    <>
      <section className="adm-box" style={{ marginTop: 0 }}>
        <h2>
          <Cloud size={17} /> Connection
        </h2>
        {s.connected ? (
          <div style={{ display: "grid", gap: 10 }}>
            <p>
              <span className="sl-state ok">Connected</span>
              {s.email && (
                <>
                  {" "}
                  as <strong style={{ color: "var(--head)" }}>{s.email}</strong>
                </>
              )}
              {s.connectedAt && (
                <span className="adm-hint">
                  {" "}
                  since {formatDate(s.connectedAt)}
                </span>
              )}
            </p>
            <p className="adm-hint">
              Read-only access: the website can list and check files, never
              change or delete them.
            </p>
            <div className="adm-actions">
              <button
                className="btn ghost danger"
                onClick={() => {
                  if (
                    window.confirm(
                      "Disconnect Google Drive? Downloads stop working until you connect again (unless an API key is set).",
                    )
                  )
                    post(
                      { action: "disconnect" },
                      "Google Drive disconnected.",
                    );
                }}
              >
                <Unplug size={15} /> Disconnect
              </button>
            </div>
          </div>
        ) : s.oauthConfigured ? (
          <div style={{ display: "grid", gap: 10 }}>
            <p>
              Google Drive isn’t connected yet
              {s.apiKeyConfigured
                ? " (an API key is set, so public files already work)"
                : ""}
              .
            </p>
            <div className="adm-actions">
              <a
                className="btn primary"
                href="/api/admin/software/drive/connect"
              >
                <Cloud size={15} /> Connect Google Drive
              </a>
            </div>
            <p className="adm-hint">
              Only the super admin can connect. You’ll be asked to allow
              read-only Drive access.
            </p>
          </div>
        ) : (
          <div style={{ display: "grid", gap: 12 }}>
            <p>
              {s.apiKeyConfigured
                ? "Running with an API key: only files shared “Anyone with the link” are visible. For private browsing, set up Google sign-in below."
                : "Google Drive isn’t set up yet. Do this once in Google Cloud and Vercel:"}
            </p>
            <ol className="sl-steps">
              <li>
                Open <code>console.cloud.google.com</code>, pick your project,
                then <strong>APIs &amp; Services → Library</strong> and enable
                the <strong>Google Drive API</strong>.
              </li>
              <li>
                <strong>Google Auth Platform → Clients → Create client</strong>:
                type <em>Web application</em>. Under Authorized redirect URIs
                add <code>{drive.redirectUri}</code>.
              </li>
              <li>
                <strong>Data access → Add scopes</strong>: add{" "}
                <code>…/auth/drive.readonly</code>. Under{" "}
                <strong>Audience</strong> add your Google account as a test
                user, or publish the app.
              </li>
              <li>
                In Vercel → vantage → Settings → Environment Variables add{" "}
                <code>GOOGLE_DRIVE_CLIENT_ID</code> and{" "}
                <code>GOOGLE_DRIVE_CLIENT_SECRET</code>, then redeploy.
              </li>
              <li>
                Come back here and press <strong>Connect Google Drive</strong>.
              </li>
            </ol>
            <p className="adm-hint">
              Simpler alternative: create an API key (APIs &amp; Services →
              Credentials), restrict it to the Drive API, and add it as{" "}
              <code>GOOGLE_DRIVE_API_KEY</code>. That works as long as the
              library folder is shared “Anyone with the link”.
            </p>
          </div>
        )}
      </section>

      <section className="adm-box">
        <h2>
          <FolderOpen size={17} /> Library folder
        </h2>
        <p style={{ marginBottom: 10 }}>
          {s.rootFolderId ? (
            <>
              The file picker opens in{" "}
              <strong style={{ color: "var(--head)" }}>
                {s.rootFolderName}
              </strong>
              .
            </>
          ) : (
            "No folder chosen yet; the picker opens in My Drive."
          )}
        </p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <input
            className="sl-code"
            style={{
              flex: 1,
              minWidth: 240,
              height: 42,
              border: 0,
              padding: "0 12px",
            }}
            value={folder}
            onChange={(e) => setFolder(e.target.value)}
            placeholder="Paste a Drive folder link"
            aria-label="Drive folder link"
          />
          <button
            className="btn ghost"
            disabled={!folder.trim()}
            onClick={() =>
              post({ action: "set-folder", folder }, "Library folder saved.")
            }
          >
            Save folder
          </button>
          <button
            className="btn ghost"
            disabled={s.mode === "none"}
            onClick={pickFolder}
          >
            <Folder size={15} /> Browse
          </button>
        </div>
        <p className="adm-hint" style={{ marginTop: 10 }}>
          Visitors download straight from Google, so share the library folder as{" "}
          <strong>Anyone with the link · Viewer</strong> (right-click the folder
          → Share → General access). Files inside inherit it. Keep anything you
          don’t want public outside this folder.
        </p>
      </section>

      <section className="adm-box">
        <h2>
          <RefreshCw size={17} /> File checks
        </h2>
        <p className="adm-hint" style={{ marginBottom: 10 }}>
          Each download is checked again when someone clicks it (at most every
          10 minutes). Run a full check after moving or renaming files in Drive.
        </p>
        <button
          className="btn ghost"
          disabled={busy || s.mode === "none"}
          onClick={check}
        >
          {busy ? (
            <Loader2 className="spin" size={15} />
          ) : (
            <RefreshCw size={15} />
          )}{" "}
          Check all Drive files now
        </button>
        <p className="adm-hint" style={{ marginTop: 10 }}>
          Deleting a listing never deletes its Drive file. To remove a file,
          delete it in Google Drive yourself.
        </p>
      </section>
    </>
  );
}

function Stats() {
  type S = {
    totals: {
      files: number;
      official: number;
      unique_files: number;
      today: number;
      people: number;
    };
    daily: { day: string; files: number; official: number }[];
    monthly: { month: string; n: number }[];
    top: { name: string; slug: string; n: number }[];
    byCategory: { name: string; n: number }[];
    recent: {
      name: string;
      kind: string;
      label: string;
      os: string;
      created_at: string;
    }[];
  };
  const [s, setS] = useState<S | null>(null);
  useEffect(() => {
    api<S>("/api/admin/software/stats")
      .then(setS)
      .catch(() => {});
  }, []);
  if (!s)
    return (
      <p className="admin-empty">
        <Loader2 className="spin" size={16} /> Loading…
      </p>
    );
  const bars = (rows: { name: string; n: number }[]) => {
    const max = Math.max(1, ...rows.map((r) => r.n));
    return (
      <div className="sl-bars">
        {rows.map((r) => (
          <div key={r.name} className="sl-bar">
            <span title={r.name}>{r.name}</span>
            <span>
              <i style={{ width: `${(r.n / max) * 100}%` }} />
            </span>
            <b>{r.n}</b>
          </div>
        ))}
      </div>
    );
  };
  return (
    <>
      <section className="adm-cards" style={{ marginTop: 0 }}>
        <div className="stat">
          <span>File downloads started</span>
          <strong>{s.totals.files}</strong>
        </div>
        <div className="stat">
          <span>Unique (person · file · day)</span>
          <strong>{s.totals.unique_files}</strong>
        </div>
        <div className="stat">
          <span>Official links opened</span>
          <strong>{s.totals.official}</strong>
        </div>
        <div className="stat">
          <span>Last 24 hours</span>
          <strong>{s.totals.today}</strong>
        </div>
        <div className="stat">
          <span>People</span>
          <strong>{s.totals.people}</strong>
        </div>
      </section>
      <p className="adm-hint" style={{ marginTop: 10 }}>
        “Started” means the file was checked and the person was sent to Google’s
        download. Whether their browser finished saving it can’t be seen from
        the server.
      </p>
      <div
        className="tl-layout"
        style={{
          gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)",
          marginTop: 16,
        }}
      >
        <section className="adm-box" style={{ marginTop: 0 }}>
          <h2>Most downloaded</h2>
          {s.top.length ? (
            bars(s.top)
          ) : (
            <p className="none">No downloads yet.</p>
          )}
        </section>
        <section className="adm-box" style={{ marginTop: 0 }}>
          <h2>By category</h2>
          {s.byCategory.length ? (
            bars(s.byCategory)
          ) : (
            <p className="none">No downloads yet.</p>
          )}
        </section>
        <section className="adm-box" style={{ marginTop: 0 }}>
          <h2>Last 30 days</h2>
          {s.daily.length ? (
            bars(s.daily.map((d) => ({ name: d.day, n: d.files + d.official })))
          ) : (
            <p className="none">No downloads yet.</p>
          )}
        </section>
        <section className="adm-box" style={{ marginTop: 0 }}>
          <h2>By month</h2>
          {s.monthly.length ? (
            bars(s.monthly.map((m) => ({ name: m.month, n: m.n })))
          ) : (
            <p className="none">No downloads yet.</p>
          )}
        </section>
      </div>
      <section className="adm-box">
        <h2>Recent</h2>
        {s.recent.length ? (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Software</th>
                  <th>Option</th>
                  <th>Kind</th>
                  <th>When</th>
                </tr>
              </thead>
              <tbody>
                {s.recent.map((r, i) => (
                  <tr key={i}>
                    <td className="strong">{r.name}</td>
                    <td>{r.label || r.os || "–"}</td>
                    <td>{r.kind === "drive" ? "File" : "Official link"}</td>
                    <td>
                      {new Date(r.created_at).toLocaleString("en-GB", {
                        day: "numeric",
                        month: "short",
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="none">No downloads yet.</p>
        )}
      </section>
    </>
  );
}
