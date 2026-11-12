"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, ImageIcon, Loader2, RefreshCw, RotateCcw } from "lucide-react";
import TeamFace, { reloadTeamPhotos } from "./TeamFace";

type Photo = {
  url: string;
  source: "discord" | "manual";
  discordId?: string;
  discordName?: string;
  updatedAt: string;
};
type Row = { name: string; photo: Photo | null };
const pretty = (name: string) =>
  name === name.toUpperCase()
    ? name.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())
    : name;

// Team photos in the admin panel: where each photo came from, refresh from Discord, or fix one by hand.
export default function TeamPhotosAdmin({ isSuper }: { isSuper: boolean }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [edit, setEdit] = useState<{ name: string; value: string } | null>(
    null,
  );
  const load = useCallback(
    () =>
      fetch("/api/admin/team-photos")
        .then((r) => r.json())
        .then((d) => setRows(d.members ?? []))
        .catch(() => setRows([])),
    [],
  );
  useEffect(() => {
    load();
  }, [load]);

  const run = async (key: string, body: Record<string, unknown>) => {
    setBusy(key);
    setMsg(null);
    try {
      const r = await fetch("/api/admin/team-photos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setMsg({ ok: false, text: d.error ?? "That didn’t work." });
        return;
      }
      setRows(d.members ?? rows);
      setMsg({ ok: true, text: d.message ?? "Saved." });
      setEdit(null);
      reloadTeamPhotos();
    } catch {
      setMsg({ ok: false, text: "Could not reach the server." });
    } finally {
      setBusy("");
    }
  };
  if (!rows)
    return (
      <p className="admin-empty">
        <Loader2 className="spin" size={16} aria-hidden="true" /> Loading
        photos…
      </p>
    );
  const missing = rows.filter((r) => !r.photo).length;

  return (
    <section className="adm-box">
      <h2>
        <ImageIcon size={17} /> Team photos
      </h2>
      <p className="adm-hint" style={{ marginBottom: 12 }}>
        Photos come from each person’s Discord profile picture and update by
        themselves on every scan. If a photo is wrong or missing, set it by hand
        with their Discord user ID (in Discord, right-click the person → Copy
        User ID) or an image link.
        {missing
          ? ` ${missing} ${missing === 1 ? "person has" : "people have"} no photo yet.`
          : ""}
      </p>
      {msg && (
        <div
          className={msg.ok ? "adm-done" : "alert"}
          role="status"
          style={{ marginBottom: 12 }}
        >
          {msg.ok ? (
            msg.text
          ) : (
            <div>
              <strong>That didn’t work</strong>
              <p>{msg.text}</p>
            </div>
          )}
        </div>
      )}
      {isSuper && (
        <div className="adm-actions" style={{ marginBottom: 12 }}>
          <button
            className="btn ghost"
            disabled={!!busy}
            onClick={() => run("refresh", { action: "refresh" })}
          >
            {busy === "refresh" ? (
              <Loader2 className="spin" size={15} />
            ) : (
              <RefreshCw size={15} />
            )}{" "}
            Refresh photos from Discord
          </button>
        </div>
      )}
      <ul className="adm-list">
        {rows.map((r) => (
          <li
            key={r.name}
            style={{
              display: "grid",
              gridTemplateColumns: "40px minmax(0, 1fr) auto",
              gap: 12,
              alignItems: "center",
            }}
          >
            <TeamFace name={r.name} size={36} />
            <div style={{ minWidth: 0 }}>
              <span className="strong">{pretty(r.name)}</span>
              <div className="adm-hint">
                {!r.photo
                  ? "No photo yet"
                  : r.photo.source === "manual"
                    ? `Set by hand${r.photo.discordName ? ` (Discord: ${r.photo.discordName})` : ""}`
                    : `From Discord: ${r.photo.discordName ?? "profile picture"}`}
              </div>
              {edit?.name === r.name && (
                <form
                  style={{
                    display: "flex",
                    gap: 8,
                    marginTop: 8,
                    flexWrap: "wrap",
                  }}
                  onSubmit={(e) => {
                    e.preventDefault();
                    run(`pin-${r.name}`, {
                      action: "pin",
                      name: r.name,
                      value: edit.value,
                    });
                  }}
                >
                  <input
                    className="mini-select"
                    style={{
                      flex: 1,
                      minWidth: 220,
                      height: 34,
                      padding: "0 10px",
                    }}
                    autoFocus
                    value={edit.value}
                    onChange={(e) =>
                      setEdit({ name: r.name, value: e.target.value })
                    }
                    placeholder="Discord user ID or https image link"
                    aria-label={`Photo for ${pretty(r.name)}`}
                  />
                  <button
                    className="btn primary sm"
                    disabled={!!busy || !edit.value.trim()}
                  >
                    {busy === `pin-${r.name}` ? (
                      <Loader2 className="spin" size={14} />
                    ) : (
                      <Check size={14} />
                    )}{" "}
                    Save
                  </button>
                  <button
                    type="button"
                    className="btn ghost sm"
                    onClick={() => setEdit(null)}
                  >
                    Cancel
                  </button>
                </form>
              )}
            </div>
            {isSuper && edit?.name !== r.name && (
              <div className="adm-actions">
                <button
                  className="btn ghost sm"
                  onClick={() =>
                    setEdit({ name: r.name, value: r.photo?.discordId ?? "" })
                  }
                >
                  Set photo
                </button>
                {r.photo && (
                  <button
                    className="btn ghost sm"
                    disabled={!!busy}
                    onClick={() =>
                      run(`reset-${r.name}`, { action: "reset", name: r.name })
                    }
                    aria-label={`Reset ${pretty(r.name)}’s photo`}
                    title="Forget this photo and learn it from Discord again"
                  >
                    <RotateCcw size={14} />
                  </button>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
