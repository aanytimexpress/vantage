"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Loader2, Save } from "lucide-react";
import ToolIcon from "@/components/ToolIcon";
import type { Category, Tool, ToolStatus } from "@/lib/tools";

type Usage = Record<
  string,
  { opens: number; completes: number; fails: number; items: number }
>;
const statusName: Record<ToolStatus, string> = {
  active: "Live",
  coming_soon: "Coming soon",
  maintenance: "Maintenance",
  hidden: "Hidden",
};

// Tool manager: turn tools on or off, rename them, and see real usage for the last 30 days.
export default function AdminToolsPage() {
  const [role, setRole] = useState<string | null | undefined>(undefined);
  const [tools, setTools] = useState<Tool[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [usage, setUsage] = useState<Usage>({});
  const [drafts, setDrafts] = useState<
    Record<string, { name: string; description: string }>
  >({});
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");

  const load = () =>
    fetch("/api/admin/tools")
      .then((r) => r.json())
      .then((d) => {
        setTools(d.tools ?? []);
        setCategories(d.categories ?? []);
        setUsage(d.usage ?? {});
      });
  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => {
        setRole(d.user?.role ?? null);
        if (d.user && d.user.role !== "user") load();
      })
      .catch(() => setRole(null));
  }, []);

  const save = async (id: string, changes: Record<string, string>) => {
    setBusy(id);
    setMessage("");
    try {
      const response = await fetch("/api/admin/tools", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...changes }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "That didn’t save.");
      setTools(result.tools);
      setMessage("Saved. The menu updates on the next page load.");
      setDrafts((d) => {
        const next = { ...d };
        delete next[id];
        return next;
      });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "That didn’t save.");
    } finally {
      setBusy("");
    }
  };

  if (role === undefined)
    return (
      <main className="home">
        <div className="home-wrap">
          <p className="admin-empty">
            <Loader2 className="spin" size={18} /> Loading…
          </p>
        </div>
      </main>
    );
  if (!role || role === "user")
    return (
      <main className="home">
        <div className="home-wrap">
          <div className="admin-gate">
            <h1>Admins only</h1>
            <p>Sign in with an admin account.</p>
            <Link className="btn primary" href="/login">
              Sign in
            </Link>
          </div>
        </div>
      </main>
    );
  const isSuper = role === "super_admin";
  const ranked = [...tools].sort(
    (a, b) => (usage[b.id]?.opens ?? 0) - (usage[a.id]?.opens ?? 0),
  );

  return (
    <main className="home">
      <div className="home-wrap">
        <section className="head">
          <div>
            <p className="crumb">
              <Link href="/admin">Admin panel</Link>
            </p>
            <h1>Tool manager</h1>
            <p>
              Every tool in the registry, with real usage from the last 30 days.{" "}
              {isSuper
                ? "Change a status to show, hide or pause a tool."
                : "Only the super admin can change tools."}
            </p>
          </div>
        </section>
        {message && (
          <div className="adm-done" role="status">
            {message}
          </div>
        )}
        <section className="team" style={{ marginTop: 20 }}>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Tool</th>
                  <th>Category</th>
                  <th>Status</th>
                  <th>Opened</th>
                  <th>Completed</th>
                  <th>Items</th>
                  <th>Failed</th>
                  <th>
                    <span className="sr-only">Save</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {ranked.map((tool) => {
                  const draft = drafts[tool.id];
                  const u = usage[tool.id];
                  return (
                    <tr key={tool.id}>
                      <td className="tm-tool">
                        <span className="tool-ic sm">
                          <ToolIcon name={tool.icon} />
                        </span>
                        {isSuper ? (
                          <div className="tm-edit">
                            <input
                              value={draft?.name ?? tool.name}
                              onChange={(e) =>
                                setDrafts((d) => ({
                                  ...d,
                                  [tool.id]: {
                                    name: e.target.value,
                                    description:
                                      draft?.description ?? tool.description,
                                  },
                                }))
                              }
                              aria-label={`Name of ${tool.name}`}
                              maxLength={60}
                            />
                            <input
                              value={draft?.description ?? tool.description}
                              onChange={(e) =>
                                setDrafts((d) => ({
                                  ...d,
                                  [tool.id]: {
                                    name: draft?.name ?? tool.name,
                                    description: e.target.value,
                                  },
                                }))
                              }
                              aria-label={`Description of ${tool.name}`}
                              maxLength={200}
                            />
                          </div>
                        ) : (
                          <div>
                            <strong>{tool.name}</strong>
                            <p className="muted">{tool.route}</p>
                          </div>
                        )}
                      </td>
                      <td>
                        {categories.find((c) => c.id === tool.category)?.name}
                      </td>
                      <td>
                        {isSuper ? (
                          <select
                            className="mini-select"
                            value={tool.status}
                            disabled={busy === tool.id}
                            onChange={(e) =>
                              save(tool.id, { status: e.target.value })
                            }
                            aria-label={`Status of ${tool.name}`}
                          >
                            {Object.entries(statusName).map(([k, v]) => (
                              <option key={k} value={k}>
                                {v}
                              </option>
                            ))}
                          </select>
                        ) : (
                          statusName[tool.status]
                        )}
                      </td>
                      <td>{u?.opens ?? 0}</td>
                      <td>{u?.completes ?? 0}</td>
                      <td>{u?.items ?? 0}</td>
                      <td>{u?.fails ?? 0}</td>
                      <td>
                        {isSuper && draft && (
                          <button
                            className="btn primary sm"
                            disabled={busy === tool.id}
                            onClick={() => save(tool.id, draft)}
                          >
                            <Save size={14} aria-hidden="true" /> Save
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="adm-hint pad">
            “Opened” counts each visitor once per 10 minutes. “Items” is how
            many images or files were processed. New tools are added in code
            (lib/tools.ts) and appear here automatically.
          </p>
        </section>
      </div>
    </main>
  );
}
