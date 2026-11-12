"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { KeyRound, LifeBuoy, Loader2, Save, Sparkles } from "lucide-react";
import "../../tools/tools.css";

type KeyState = { saved: boolean; masked: string; ready: boolean };
type Settings = {
  provider: string;
  model: string;
  backupProvider: string;
  backupModel: string;
  cfAccountId: string;
  maxUploadMb: number;
  maxBatch: number;
  concurrency: number;
  perMinute: number;
  keys: Record<string, KeyState>;
  ready: boolean;
};
type Usage = {
  done: number;
  failed: number;
  inputTokens: number;
  outputTokens: number;
  users: number;
  today: Record<string, number>;
  daily: { day: string; done: number; failed: number }[];
  failures: { filename: string; error: string; at: string }[];
};
type ProviderInfo = {
  label: string;
  defaultModel: string;
  models: string[];
  free: boolean;
  keyHint: string;
  needsAccountId?: boolean;
};
type Providers = Record<string, ProviderInfo>;

// Picks a model from the provider's list, or lets the admin type any other model name.
function ModelPicker({
  info,
  value,
  onChange,
}: {
  info?: ProviderInfo;
  value: string;
  onChange: (v: string) => void;
}) {
  const known = info?.models.includes(value) ?? false;
  return (
    <>
      <select
        value={known ? value : "__custom"}
        onChange={(e) =>
          onChange(e.target.value === "__custom" ? "" : e.target.value)
        }
      >
        {info?.models.map((m) => (
          <option key={m} value={m}>
            {m}
            {m === info.defaultModel ? " (recommended)" : ""}
          </option>
        ))}
        <option value="__custom">Other model…</option>
      </select>
      {!known && (
        <input
          style={{ marginTop: 8 }}
          placeholder="Type the exact model name"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </>
  );
}

const fmt = (n?: number | null) =>
  n === null || n === undefined ? "—" : n.toLocaleString();
const weekly = (members: { totalMinutes?: number }[]) =>
  members.reduce((a, m) => a + (m.totalMinutes ?? 0), 0) / 60;

// AI provider settings and usage for the metadata generator. Super admin only.
export default function AiSettingsPage() {
  const [data, setData] = useState<
    | { settings: Settings; providers: Providers; usage: Usage }
    | null
    | undefined
  >(undefined);
  const [draft, setDraft] = useState<Settings | null>(null);
  const [newKeys, setNewKeys] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const load = () =>
    fetch("/api/admin/ai")
      .then(async (r) => {
        if (!r.ok) {
          setData(null);
          return;
        }
        const d = await r.json();
        setData(d);
        setDraft(d.settings);
      })
      .catch(() => setData(null));
  useEffect(() => {
    load();
  }, []);

  const save = async (extra: Record<string, unknown> = {}) => {
    if (!draft) return;
    setBusy(true);
    setMessage("");
    try {
      const r = await fetch("/api/admin/ai", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...draft, apiKeys: newKeys, ...extra }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error ?? "That didn’t save.");
      setNewKeys({});
      setMessage(
        d.settings?.ready
          ? "Saved. The generator is ready to use."
          : "Saved. Add an API key for the main provider to turn the generator on.",
      );
      await load();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "That didn’t save.");
    } finally {
      setBusy(false);
    }
  };

  if (data === undefined)
    return (
      <main className="home">
        <div className="home-wrap">
          <p className="admin-empty">
            <Loader2 className="spin" size={18} /> Loading…
          </p>
        </div>
      </main>
    );
  if (!data || !draft)
    return (
      <main className="home">
        <div className="home-wrap">
          <div className="admin-gate">
            <h1>Super admin only</h1>
            <p>Only the super admin can change AI settings.</p>
            <Link className="btn primary" href="/">
              Home
            </Link>
          </div>
        </div>
      </main>
    );
  const P = data.providers;
  const u = data.usage;
  const name = (p: string) =>
    `${P[p]?.label ?? p}${P[p]?.free ? " (free tier)" : ""}`;
  const used = [draft.provider, draft.backupProvider].filter(Boolean);
  const keyOrder = [
    ...used,
    ...Object.keys(P).filter((p) => !used.includes(p)),
  ];

  return (
    <main className="home">
      <div className="home-wrap tool-page">
        <section className="head">
          <div>
            <p className="crumb">
              <Link href="/admin">Admin panel</Link>
            </p>
            <h1>
              <Sparkles size={26} aria-hidden="true" /> AI settings
            </h1>
            <p>
              The AI used by the Adobe Stock Metadata Generator. The main
              provider is tried first; if it fails (too slow, daily limit
              reached, server error) the backup takes over automatically. Keys
              are stored encrypted and never shown again.
            </p>
          </div>
          <Link
            className="btn ghost"
            href="/tools/adobe-stock-metadata-generator"
          >
            Open the generator
          </Link>
        </section>
        {message && (
          <div className="adm-done" role="status">
            {message}
          </div>
        )}

        <section className="adm-cards">
          <div className="stat">
            <span>Generated (30 days)</span>
            <strong>{u.done}</strong>
          </div>
          <div className={`stat${u.failed ? " warn" : ""}`}>
            <span>Failed</span>
            <strong>{u.failed}</strong>
          </div>
          <div className="stat">
            <span>People using it</span>
            <strong>{u.users}</strong>
          </div>
          <div className="stat">
            <span>Last 24 h by provider</span>
            <strong>
              {Object.entries(u.today)
                .map(([p, n]) => `${P[p]?.label.split(" ")[0] ?? p} ${n}`)
                .join(" · ") || "0"}
            </strong>
          </div>
        </section>

        <div
          className="tl-layout"
          style={{ gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)" }}
        >
          <form
            className="adm-box adm-form"
            style={{ marginTop: 0 }}
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <h2>
              <Sparkles size={17} /> Main provider
            </h2>
            <div className="adm-grid">
              <label className="field">
                <span>Provider</span>
                <select
                  value={draft.provider}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      provider: e.target.value,
                      model: P[e.target.value].defaultModel,
                    })
                  }
                >
                  {Object.keys(P).map((k) => (
                    <option key={k} value={k}>
                      {name(k)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Model</span>
                <ModelPicker
                  info={P[draft.provider]}
                  value={draft.model}
                  onChange={(model) => setDraft({ ...draft, model })}
                />
              </label>
            </div>

            <h2>
              <LifeBuoy size={17} /> Backup provider
            </h2>
            <div className="adm-grid">
              <label className="field">
                <span>Provider</span>
                <select
                  value={draft.backupProvider}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      backupProvider: e.target.value,
                      backupModel: e.target.value
                        ? P[e.target.value].defaultModel
                        : "",
                    })
                  }
                >
                  <option value="">No backup</option>
                  {Object.keys(P).map((k) => (
                    <option key={k} value={k}>
                      {name(k)}
                    </option>
                  ))}
                </select>
              </label>
              {draft.backupProvider && (
                <label className="field">
                  <span>Model</span>
                  <ModelPicker
                    info={P[draft.backupProvider]}
                    value={draft.backupModel}
                    onChange={(backupModel) =>
                      setDraft({ ...draft, backupModel })
                    }
                  />
                </label>
              )}
            </div>
            <p className="adm-hint">
              The models must be able to read images. Each provider needs its
              own key below.
            </p>

            <h2>
              <KeyRound size={17} /> API keys
            </h2>
            <div className="adm-grid">
              {keyOrder.map((p) => {
                const k = draft.keys[p];
                return (
                  <label key={p} className="field wide">
                    <span>
                      {name(p)}
                      {used.includes(p)
                        ? p === draft.provider
                          ? " · main"
                          : " · backup"
                        : ""}
                    </span>
                    <input
                      type="password"
                      autoComplete="off"
                      value={newKeys[p] ?? ""}
                      onChange={(e) =>
                        setNewKeys({ ...newKeys, [p]: e.target.value })
                      }
                      placeholder={
                        k?.saved
                          ? `Saved: ${k.masked} (leave empty to keep)`
                          : `Paste the key · ${P[p].keyHint}`
                      }
                    />
                    {k?.saved && (
                      <button
                        type="button"
                        className="btn ghost danger"
                        style={{ marginTop: 6, justifySelf: "start" }}
                        disabled={busy}
                        onClick={() => {
                          if (
                            window.confirm(
                              `Remove the saved ${P[p].label} key?`,
                            )
                          )
                            save({ removeKeys: [p] });
                        }}
                      >
                        Remove key
                      </button>
                    )}
                  </label>
                );
              })}
              {(P[draft.provider]?.needsAccountId ||
                P[draft.backupProvider]?.needsAccountId ||
                draft.cfAccountId) && (
                <label className="field wide">
                  <span>Cloudflare account ID</span>
                  <input
                    value={draft.cfAccountId}
                    onChange={(e) =>
                      setDraft({ ...draft, cfAccountId: e.target.value.trim() })
                    }
                    placeholder="32 characters, from the right side of the Cloudflare dashboard"
                  />
                </label>
              )}
            </div>

            <h2>Limits</h2>
            <div className="adm-grid">
              <label className="field">
                <span>Max upload size (MB)</span>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={draft.maxUploadMb}
                  onChange={(e) =>
                    setDraft({ ...draft, maxUploadMb: Number(e.target.value) })
                  }
                />
              </label>
              <label className="field">
                <span>Max images per batch</span>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={draft.maxBatch}
                  onChange={(e) =>
                    setDraft({ ...draft, maxBatch: Number(e.target.value) })
                  }
                />
              </label>
              <label className="field">
                <span>Images at the same time</span>
                <input
                  type="number"
                  min={1}
                  max={6}
                  value={draft.concurrency}
                  onChange={(e) =>
                    setDraft({ ...draft, concurrency: Number(e.target.value) })
                  }
                />
              </label>
              <label className="field">
                <span>Requests per person per minute</span>
                <input
                  type="number"
                  min={5}
                  max={200}
                  value={draft.perMinute}
                  onChange={(e) =>
                    setDraft({ ...draft, perMinute: Number(e.target.value) })
                  }
                />
              </label>
            </div>
            <div className="adm-actions">
              <button className="btn primary" disabled={busy}>
                {busy ? (
                  <Loader2 className="spin" size={15} />
                ) : (
                  <Save size={15} />
                )}{" "}
                Save
              </button>
            </div>
            <p className="adm-hint">
              Free tiers have daily limits. Fewer “Images at the same time”
              helps stay under per-minute limits. To turn the tool off for
              everyone, use the Tool manager.
            </p>
          </form>

          <div style={{ display: "grid", gap: 16, alignContent: "start" }}>
            <section className="adm-box" style={{ marginTop: 0 }}>
              <h2>Last 14 days</h2>
              {u.daily.length ? (
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Day</th>
                        <th>Generated</th>
                        <th>Failed</th>
                      </tr>
                    </thead>
                    <tbody>
                      {u.daily.map((d) => (
                        <tr key={d.day}>
                          <td>{d.day}</td>
                          <td>{d.done}</td>
                          <td>
                            {d.failed || <span className="muted">0</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="none">No use yet.</p>
              )}
            </section>
            <section className="adm-box" style={{ marginTop: 0 }}>
              <h2>Recent failures</h2>
              {u.failures.length ? (
                <ul className="adm-list">
                  {u.failures.map((f, i) => (
                    <li key={i}>
                      <span className="strong">{f.filename}</span>
                      <span>{f.error}</span>
                      <span>
                        {new Date(f.at).toLocaleString("en-GB", {
                          day: "numeric",
                          month: "short",
                          hour: "numeric",
                          minute: "2-digit",
                        })}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="none">No failures.</p>
              )}
            </section>
          </div>
        </div>
      </div>
    </main>
  );
}
