"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowLeft,
  CheckCircle2,
  Copy,
  Database,
  ExternalLink,
  Globe,
  Hash,
  KeyRound,
  LayoutDashboard,
  RefreshCw,
  Stethoscope,
  XCircle,
  Loader2,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2,
  UserPlus,
  Users,
  UsersRound,
  X,
} from "lucide-react";
import AccountButton, { roleLabel } from "@/components/AccountButton";
import { Face } from "@/components/LiveUsers";
import TeamFace from "@/components/TeamFace";
import TeamPhotosAdmin from "@/components/TeamPhotosAdmin";

type Role = "super_admin" | "admin" | "user";
type User = {
  id: number;
  email: string;
  name: string;
  role: Role;
  status: "active" | "blocked";
  createdAt: string;
  lastLoginAt: string | null;
  avatarUrl?: string | null;
  memberName?: string | null;
};
type Entry = {
  id: number;
  at: string;
  actor: string;
  action: string;
  detail: string;
};
type Online = {
  id: number;
  name: string;
  role: string;
  avatarUrl: string | null;
  page: string | null;
};
type Scan = {
  channelId: string;
  year: number;
  month: number;
  savedAt: string;
  inspected: number;
  complete: boolean;
};
type Member = { name: string; aliases: string[] };
type Site = {
  siteName: string;
  tagline: string;
  announcement: { show: boolean; text: string };
  developer: {
    show: boolean;
    name: string;
    role: string;
    bio: string;
    photoUrl: string;
    facebook?: string;
    youtube?: string;
  };
  footerText: string;
  allowSignup: boolean;
};
type Tab =
  "overview" | "users" | "team" | "site" | "channel" | "scans" | "activity";

const months = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const when = (iso: string | null) =>
  iso
    ? new Intl.DateTimeFormat("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
        timeZone: "Asia/Dhaka",
      }).format(new Date(iso))
    : "Never";
const json = async (response: Response) => {
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error ?? "That didn’t work.");
  return result;
};
const send = (url: string, method: string, body?: unknown) =>
  fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).then(json);

export default function AdminPage() {
  const [me, setMe] = useState<User | null | undefined>(undefined);
  const [tab, setTab] = useState<Tab>("overview");
  const [users, setUsers] = useState<User[]>([]);
  const [scans, setScans] = useState<Scan[]>([]);
  const [team, setTeam] = useState<Member[]>([]);
  const [site, setSite] = useState<Site | null>(null);
  const [channel, setChannel] = useState("");
  const [activity, setActivity] = useState<Entry[]>([]);
  const [online, setOnline] = useState<{ users: Online[]; guests: number }>({
    users: [],
    guests: 0,
  });
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  const isSuper = me?.role === "super_admin";
  const load = useCallback(async (superAdmin: boolean) => {
    const [u, s, t, c, cfg, a, o] = await Promise.all([
      fetch("/api/admin/users").then((r) => r.json()),
      fetch("/api/admin/scans").then((r) => r.json()),
      fetch("/api/admin/team").then((r) => r.json()),
      fetch("/api/settings").then((r) => r.json()),
      superAdmin
        ? fetch("/api/admin/site").then((r) => r.json())
        : Promise.resolve({}),
      fetch("/api/admin/activity")
        .then((r) => r.json())
        .catch(() => ({})),
      fetch("/api/presence")
        .then((r) => r.json())
        .catch(() => ({})),
    ]);
    setActivity(a.activity ?? []);
    setOnline({ users: o.users ?? [], guests: o.guests ?? 0 });
    setUsers(u.users ?? []);
    setScans(s.scans ?? []);
    setTeam(t.team ?? []);
    setChannel(c.channelId ?? "");
    if (cfg.site) setSite(cfg.site);
  }, []);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => {
        setMe(d.user ?? null);
        if (d.user && d.user.role !== "user")
          load(d.user.role === "super_admin");
      })
      .catch(() => setMe(null));
    const fromHash = window.location.hash.slice(1) as Tab;
    if (
      [
        "overview",
        "users",
        "team",
        "site",
        "channel",
        "scans",
        "activity",
      ].includes(fromHash)
    )
      setTab(fromHash);
  }, [load]);

  const go = (next: Tab) => {
    setTab(next);
    setError("");
    setDone("");
    history.replaceState(null, "", `#${next}`);
  };
  const act = async (
    key: string,
    run: () => Promise<unknown>,
    message = "",
  ) => {
    setBusy(key);
    setError("");
    setDone("");
    try {
      await run();
      await load(isSuper);
      if (message) setDone(message);
    } catch (actionError) {
      setError(
        actionError instanceof Error
          ? actionError.message
          : "That didn’t work.",
      );
    } finally {
      setBusy("");
    }
  };

  if (me === undefined)
    return (
      <Shell>
        <p className="admin-empty">
          <Loader2 className="spin" size={18} aria-hidden="true" /> Loading…
        </p>
      </Shell>
    );
  if (!me)
    return (
      <Shell>
        <div className="admin-gate">
          <h1>Admins only</h1>
          <p>Sign in with an admin account to open this page.</p>
          <Link className="btn primary" href="/login">
            Sign in
          </Link>
        </div>
      </Shell>
    );
  if (me.role === "user")
    return (
      <Shell>
        <div className="admin-gate">
          <h1>Admins only</h1>
          <p>
            Your account is a member account. Ask the super admin if you need
            admin access.
          </p>
          <Link className="btn ghost" href="/profile">
            Go to my profile
          </Link>
        </div>
      </Shell>
    );

  const nav: [Tab, string, React.ReactNode][] = [
    ["overview", "Overview", <LayoutDashboard key="i" size={16} />],
    ["users", "Accounts", <Users key="i" size={16} />],
    ["team", "Team members", <UsersRound key="i" size={16} />],
    ...(isSuper
      ? [
          ["site", "Site content", <Globe key="i" size={16} />] as [
            Tab,
            string,
            React.ReactNode,
          ],
        ]
      : []),
    ["channel", "Discord connection", <Hash key="i" size={16} />],
    ["scans", "Saved scans", <Database key="i" size={16} />],
    ["activity", "Activity log", <Activity key="i" size={16} />],
  ];

  return (
    <Shell title={isSuper ? "Super admin panel" : "Admin panel"}>
      <div className="adm">
        <nav className="adm-nav" aria-label="Admin sections">
          {nav.map(([key, label, icon]) => (
            <button
              key={key}
              className={tab === key ? "on" : ""}
              onClick={() => go(key)}
              aria-current={tab === key ? "page" : undefined}
            >
              {icon}
              <span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="adm-main">
          {error && (
            <div className="alert" role="alert">
              <div>
                <strong>That didn’t work</strong>
                <p>{error}</p>
              </div>
              <button
                className="x"
                onClick={() => setError("")}
                aria-label="Dismiss"
              >
                <X size={16} />
              </button>
            </div>
          )}
          {done && (
            <div className="adm-done" role="status">
              {done}
            </div>
          )}

          {tab === "overview" && (
            <Overview
              me={me}
              users={users}
              scans={scans}
              team={team}
              go={go}
              isSuper={isSuper}
              online={online}
            />
          )}
          {tab === "users" && (
            <Accounts
              users={users}
              team={team}
              isSuper={isSuper}
              busy={busy}
              act={act}
              setError={setError}
            />
          )}
          {tab === "team" && (
            <Team team={team} isSuper={isSuper} busy={busy} act={act} />
          )}
          {tab === "site" && isSuper && site && (
            <SiteForm site={site} busy={busy} act={act} />
          )}
          {tab === "channel" && (
            <Discord isSuper={isSuper} onChange={() => load(isSuper)} />
          )}
          {tab === "scans" && <Scans scans={scans} busy={busy} act={act} />}
          {tab === "activity" && <ActivityLog entries={activity} />}
        </div>
      </div>
    </Shell>
  );
}

function Shell({
  title = "Admin panel",
  children,
}: {
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <main className="app">
      <header className="top">
        <Link href="/" className="brand admin-brand">
          <ArrowLeft size={16} aria-hidden="true" />
          <div>
            <strong>{title}</strong>
            <span>Back to team hours</span>
          </div>
        </Link>
        <div className="top-right">
          <AccountButton />
        </div>
      </header>
      <div className="wrap">{children}</div>
    </main>
  );
}

function Overview({
  me,
  users,
  scans,
  team,
  go,
  isSuper,
  online,
}: {
  me: User;
  users: User[];
  scans: Scan[];
  team: Member[];
  go: (t: Tab) => void;
  isSuper: boolean;
  online: { users: Online[]; guests: number };
}) {
  const recent = [...users]
    .filter((u) => u.lastLoginAt)
    .sort((a, b) => (b.lastLoginAt ?? "").localeCompare(a.lastLoginAt ?? ""))
    .slice(0, 6);
  const cards: [string, number, Tab][] = [
    ["Accounts", users.length, "users"],
    ["Admins", users.filter((u) => u.role !== "user").length, "users"],
    ["Blocked", users.filter((u) => u.status === "blocked").length, "users"],
    ["Team members", team.length, "team"],
    ["Saved months", scans.length, "scans"],
  ];
  return (
    <>
      <section className="head">
        <div>
          <h1>Welcome, {me.name.split(" ")[0]}</h1>
          <p>
            You’re signed in as {roleLabel[me.role].toLowerCase()}.
            {isSuper
              ? " You can change everything on the site from here."
              : " Only the super admin can change roles, the team list and site content."}
          </p>
        </div>
      </section>
      <section className="adm-cards">
        {cards.map(([label, value, target]) => (
          <button key={label} className="stat" onClick={() => go(target)}>
            <span>{label}</span>
            <strong>{value}</strong>
          </button>
        ))}
      </section>
      <section className="adm-box">
        <h2>
          <span className="live-dot" aria-hidden="true" /> Online now ·{" "}
          {online.users.length + online.guests}
        </h2>
        {online.users.length || online.guests ? (
          <div className="adm-online">
            {online.users.map((u) => (
              <span key={u.id}>
                <Face name={u.name} avatarUrl={u.avatarUrl} size={26} />
                {u.name}
              </span>
            ))}
            {online.guests > 0 && (
              <span className="muted">
                + {online.guests} {online.guests === 1 ? "guest" : "guests"}
              </span>
            )}
          </div>
        ) : (
          <p className="none">Nobody right now.</p>
        )}
      </section>
      <section className="adm-box">
        <h2>Recent sign-ins</h2>
        {recent.length ? (
          <ul className="adm-list">
            {recent.map((u) => (
              <li key={u.id}>
                <span className="strong">{u.name}</span>
                <span>{u.email}</span>
                <span>{when(u.lastLoginAt)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="none">No sign-ins yet.</p>
        )}
      </section>
    </>
  );
}

function Accounts({
  users,
  team,
  isSuper,
  busy,
  act,
  setError,
}: {
  users: User[];
  team: Member[];
  isSuper: boolean;
  busy: string;
  act: (k: string, r: () => Promise<unknown>, m?: string) => Promise<void>;
  setError: (e: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState({ name: "", email: "", role: "user" });
  const [editing, setEditing] = useState<{ id: number; name: string } | null>(
    null,
  );
  const shown = useMemo(
    () =>
      users.filter((u) =>
        `${u.name} ${u.email}`
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
      ),
    [users, query],
  );

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    act(
      "add",
      async () => {
        await send("/api/admin/users", "POST", draft);
        setDraft({ name: "", email: "", role: "user" });
        setAdding(false);
      },
      `Added. ${draft.email} can now sign in with Google.`,
    );
  };
  const patch = (
    u: User,
    changes: Record<string, unknown>,
    message = "Saved.",
  ) =>
    act(
      `u${u.id}`,
      () => send("/api/admin/users", "PATCH", { id: u.id, ...changes }),
      message,
    );
  const remove = (u: User) => {
    if (
      window.confirm(
        `Remove ${u.name} (${u.email})? They can register again later.`,
      )
    )
      act(
        `u${u.id}`,
        () => send(`/api/admin/users?id=${u.id}`, "DELETE"),
        "Account removed.",
      );
  };

  return (
    <>
      <section className="head">
        <div>
          <h1>Accounts</h1>
          <p>
            Everyone who can sign in. Everyone signs in with Google.{" "}
            {isSuper
              ? "Add people by email, rename them, change roles, block or remove them."
              : "Only the super admin can change accounts."}
          </p>
        </div>
        {isSuper && (
          <button
            className="btn primary"
            onClick={() => {
              setAdding((a) => !a);
              setError("");
            }}
          >
            <UserPlus size={16} aria-hidden="true" /> Add account
          </button>
        )}
      </section>
      {adding && (
        <form className="adm-box adm-form" onSubmit={add}>
          <h2>New account</h2>
          <div className="adm-grid">
            <label className="field">
              <span>Name</span>
              <input
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                required
                minLength={2}
                maxLength={80}
              />
            </label>
            <label className="field">
              <span>Email</span>
              <input
                type="email"
                value={draft.email}
                onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                required
              />
            </label>
            <label className="field">
              <span>Role</span>
              <select
                value={draft.role}
                onChange={(e) => setDraft({ ...draft, role: e.target.value })}
              >
                <option value="user">Member</option>
                <option value="admin">Admin</option>
              </select>
            </label>
          </div>
          <p className="adm-hint">
            Use their Google (Gmail) address. They sign in with Continue with
            Google and get this name and role. This works even when new sign ups
            are closed.
          </p>
          <div className="adm-actions">
            <button className="btn primary" disabled={busy === "add"}>
              {busy === "add" ? (
                <Loader2 className="spin" size={15} />
              ) : (
                <Plus size={15} />
              )}{" "}
              Create account
            </button>
            <button
              type="button"
              className="btn ghost"
              onClick={() => setAdding(false)}
            >
              Cancel
            </button>
          </div>
        </form>
      )}
      <section className="team">
        <div className="team-bar">
          <label className="search">
            <Search size={15} aria-hidden="true" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Find by name or email"
              aria-label="Find an account"
            />
          </label>
          <span className="adm-count">
            {shown.length} of {users.length}
          </span>
        </div>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Team name</th>
                <th>Role</th>
                <th>Status</th>
                <th>Joined</th>
                <th>Last login</th>
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((u) => {
                const locked = u.role === "super_admin";
                return (
                  <tr
                    key={u.id}
                    className={u.status === "blocked" ? "blocked" : ""}
                  >
                    <td className="strong">
                      <span className="adm-who">
                        <Face
                          name={u.name}
                          avatarUrl={u.avatarUrl ?? null}
                          size={26}
                        />
                        {editing?.id === u.id ? (
                          <form
                            className="adm-inline"
                            onSubmit={(e) => {
                              e.preventDefault();
                              patch(
                                u,
                                { name: editing.name },
                                "Name updated.",
                              ).then(() => setEditing(null));
                            }}
                          >
                            <input
                              value={editing.name}
                              onChange={(e) =>
                                setEditing({ id: u.id, name: e.target.value })
                              }
                              autoFocus
                              minLength={2}
                              maxLength={80}
                              aria-label="New name"
                            />
                            <button
                              className="btn primary sm"
                              disabled={busy === `u${u.id}`}
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              className="btn ghost sm"
                              onClick={() => setEditing(null)}
                            >
                              Cancel
                            </button>
                          </form>
                        ) : (
                          <>
                            {u.name}
                            {isSuper && (
                              <button
                                className="adm-icon"
                                onClick={() =>
                                  setEditing({ id: u.id, name: u.name })
                                }
                                aria-label={`Rename ${u.name}`}
                              >
                                <Pencil size={13} />
                              </button>
                            )}
                          </>
                        )}
                      </span>
                    </td>
                    <td>{u.email}</td>
                    <td>
                      {isSuper ? (
                        <select
                          className="mini-select"
                          value={u.memberName ?? ""}
                          disabled={busy === `u${u.id}`}
                          onChange={(e) =>
                            patch(
                              u,
                              { memberName: e.target.value || null },
                              "Team link saved.",
                            )
                          }
                          aria-label={`Team name for ${u.name}`}
                        >
                          <option value="">Match by name</option>
                          {team.map((m) => (
                            <option key={m.name} value={m.name}>
                              {m.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        (u.memberName ?? <span className="muted">By name</span>)
                      )}
                    </td>
                    <td>
                      {isSuper && !locked ? (
                        <select
                          className="mini-select"
                          value={u.role}
                          disabled={busy === `u${u.id}`}
                          onChange={(e) =>
                            patch(u, { role: e.target.value }, "Role changed.")
                          }
                          aria-label={`Role for ${u.name}`}
                        >
                          <option value="user">Member</option>
                          <option value="admin">Admin</option>
                        </select>
                      ) : (
                        <em className={`role-tag ${u.role}`}>
                          {roleLabel[u.role]}
                        </em>
                      )}
                    </td>
                    <td>
                      {u.status === "blocked" ? (
                        <em className="role-tag blocked">Blocked</em>
                      ) : (
                        "Active"
                      )}
                    </td>
                    <td>{when(u.createdAt)}</td>
                    <td>{when(u.lastLoginAt)}</td>
                    <td className="actions">
                      {!locked && (
                        <>
                          {isSuper && (
                            <>
                              <button
                                className="btn ghost sm"
                                disabled={busy === `u${u.id}`}
                                onClick={() =>
                                  patch(
                                    u,
                                    {
                                      status:
                                        u.status === "blocked"
                                          ? "active"
                                          : "blocked",
                                    },
                                    u.status === "blocked"
                                      ? "Account unblocked."
                                      : "Account blocked.",
                                  )
                                }
                              >
                                {u.status === "blocked" ? "Unblock" : "Block"}
                              </button>
                              <button
                                className="btn ghost sm danger"
                                disabled={busy === `u${u.id}`}
                                onClick={() => remove(u)}
                                aria-label={`Remove ${u.name}`}
                              >
                                <Trash2 size={14} aria-hidden="true" />
                              </button>
                            </>
                          )}
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!shown.length && <p className="none">No account matches “{query}”.</p>}
      </section>
    </>
  );
}

function Team({
  team,
  isSuper,
  busy,
  act,
}: {
  team: Member[];
  isSuper: boolean;
  busy: string;
  act: (k: string, r: () => Promise<unknown>, m?: string) => Promise<void>;
}) {
  const [rows, setRows] = useState(() =>
    team.map((m) => ({ name: m.name, aliases: m.aliases.join(", ") })),
  );
  useEffect(() => {
    setRows(team.map((m) => ({ name: m.name, aliases: m.aliases.join(", ") })));
  }, [team]);
  const update = (i: number, key: "name" | "aliases", value: string) =>
    setRows((r) =>
      r.map((row, j) => (j === i ? { ...row, [key]: value } : row)),
    );
  const save = () =>
    act(
      "team",
      () =>
        send("/api/admin/team", "PUT", {
          team: rows
            .filter((r) => r.name.trim())
            .map((r) => ({
              name: r.name,
              aliases: r.aliases
                .split(",")
                .map((a) => a.trim())
                .filter(Boolean),
            })),
        }),
      "Team saved. Scan a month again to use the new list.",
    );
  return (
    <>
      <section className="head">
        <div>
          <h1>Team members</h1>
          <p>
            The people the Discord scan looks for. Other names are words a
            person might sign with, like a short name or nickname.
          </p>
        </div>
        {isSuper && (
          <div className="adm-actions">
            <button
              className="btn ghost"
              onClick={() => setRows((r) => [...r, { name: "", aliases: "" }])}
            >
              <Plus size={15} /> Add member
            </button>
            <button
              className="btn primary"
              onClick={save}
              disabled={busy === "team"}
            >
              {busy === "team" ? (
                <Loader2 className="spin" size={15} />
              ) : (
                <Save size={15} />
              )}{" "}
              Save team
            </button>
          </div>
        )}
      </section>
      <section className="team">
        <div className="adm-team-head" aria-hidden="true">
          <span>Full name</span>
          <span>Other names (comma separated)</span>
          <span />
        </div>
        {rows.map((row, i) => (
          <div className="adm-team-row" key={i}>
            <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
              {row.name.trim() && <TeamFace name={row.name} size={28} />}
              <input
                style={{ flex: 1, minWidth: 0 }}
                value={row.name}
                onChange={(e) => update(i, "name", e.target.value)}
                disabled={!isSuper}
                placeholder="Full name"
                aria-label={`Name ${i + 1}`}
                maxLength={80}
              />
            </span>
            <input
              value={row.aliases}
              onChange={(e) => update(i, "aliases", e.target.value)}
              disabled={!isSuper}
              placeholder="e.g. raju, raj"
              aria-label={`Other names for ${row.name || `member ${i + 1}`}`}
            />
            {isSuper ? (
              <button
                className="btn ghost sm danger"
                onClick={() => setRows((r) => r.filter((_, j) => j !== i))}
                aria-label={`Remove ${row.name || "this row"}`}
              >
                <Trash2 size={14} />
              </button>
            ) : (
              <span />
            )}
          </div>
        ))}
        <p className="adm-hint pad">
          Renaming someone hides their hours in months saved before the change,
          until that month is scanned again.
        </p>
      </section>
      <TeamPhotosAdmin isSuper={isSuper} />
    </>
  );
}

function SiteForm({
  site,
  busy,
  act,
}: {
  site: Site;
  busy: string;
  act: (k: string, r: () => Promise<unknown>, m?: string) => Promise<void>;
}) {
  const [draft, setDraft] = useState(site);
  useEffect(() => setDraft(site), [site]);
  const dev = (changes: Partial<Site["developer"]>) =>
    setDraft((d) => ({ ...d, developer: { ...d.developer, ...changes } }));
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    act(
      "site",
      () => send("/api/admin/site", "PUT", { site: draft }),
      "Site saved. Reload the home page to see it.",
    );
  };
  return (
    <form onSubmit={save}>
      <section className="head">
        <div>
          <h1>Site content</h1>
          <p>Names, text and switches shown across the site.</p>
        </div>
        <button className="btn primary" disabled={busy === "site"}>
          {busy === "site" ? (
            <Loader2 className="spin" size={15} />
          ) : (
            <Save size={15} />
          )}{" "}
          Save changes
        </button>
      </section>
      <section className="adm-box adm-form">
        <h2>Brand</h2>
        <div className="adm-grid">
          <label className="field">
            <span>Site name</span>
            <input
              value={draft.siteName}
              onChange={(e) => setDraft({ ...draft, siteName: e.target.value })}
              maxLength={40}
              required
            />
          </label>
          <label className="field">
            <span>Tagline under the name</span>
            <input
              value={draft.tagline}
              onChange={(e) => setDraft({ ...draft, tagline: e.target.value })}
              maxLength={80}
            />
          </label>
          <label className="field wide">
            <span>Footer text</span>
            <input
              value={draft.footerText}
              onChange={(e) =>
                setDraft({ ...draft, footerText: e.target.value })
              }
              maxLength={120}
            />
          </label>
        </div>
      </section>
      <section className="adm-box adm-form">
        <h2>Announcement bar</h2>
        <label className="adm-switch">
          <input
            type="checkbox"
            checked={draft.announcement.show}
            onChange={(e) =>
              setDraft({
                ...draft,
                announcement: { ...draft.announcement, show: e.target.checked },
              })
            }
          />{" "}
          Show a message at the top of the home page
        </label>
        <label className="field">
          <span>Message</span>
          <textarea
            rows={2}
            value={draft.announcement.text}
            onChange={(e) =>
              setDraft({
                ...draft,
                announcement: { ...draft.announcement, text: e.target.value },
              })
            }
            maxLength={300}
            placeholder="e.g. Office closed on Thursday for Eid."
          />
        </label>
      </section>
      <section className="adm-box adm-form">
        <h2>Sign ups</h2>
        <label className="adm-switch">
          <input
            type="checkbox"
            checked={draft.allowSignup}
            onChange={(e) =>
              setDraft({ ...draft, allowSignup: e.target.checked })
            }
          />{" "}
          Anyone with a Google account can sign in
        </label>
        <p className="adm-hint pad">
          When this is off, only accounts you add from Accounts can sign in.
        </p>
      </section>
      <section className="adm-box adm-form">
        <h2>Developer</h2>
        <label className="adm-switch">
          <input
            type="checkbox"
            checked={draft.developer.show}
            onChange={(e) => dev({ show: e.target.checked })}
          />{" "}
          Show the developer section on the home page
        </label>
        <div className="adm-dev">
          <img src={draft.developer.photoUrl || "/developer.jpg"} alt="" />
          <div className="adm-grid">
            <label className="field">
              <span>Name</span>
              <input
                value={draft.developer.name}
                onChange={(e) => dev({ name: e.target.value })}
                maxLength={80}
              />
            </label>
            <label className="field">
              <span>Role</span>
              <input
                value={draft.developer.role}
                onChange={(e) => dev({ role: e.target.value })}
                maxLength={80}
              />
            </label>
            <label className="field wide">
              <span>Photo link</span>
              <input
                value={draft.developer.photoUrl}
                onChange={(e) => dev({ photoUrl: e.target.value })}
                placeholder="https://… or /developer.jpg"
              />
            </label>
            <label className="field">
              <span>YouTube link</span>
              <input
                type="url"
                value={draft.developer.youtube ?? ""}
                onChange={(e) => dev({ youtube: e.target.value })}
                placeholder="https://www.youtube.com/@…"
              />
            </label>
            <label className="field">
              <span>Facebook link</span>
              <input
                type="url"
                value={draft.developer.facebook ?? ""}
                onChange={(e) => dev({ facebook: e.target.value })}
                placeholder="https://www.facebook.com/…"
              />
            </label>
          </div>
        </div>
        <label className="field">
          <span>About text</span>
          <textarea
            rows={5}
            value={draft.developer.bio}
            onChange={(e) => dev({ bio: e.target.value })}
            maxLength={1500}
          />
        </label>
      </section>
    </form>
  );
}

type Step = {
  key: string;
  label: string;
  ok: boolean;
  detail: string;
  fix?: string;
};
type Test = {
  steps: Step[];
  ok: boolean;
  bot: { id: string; name: string } | null;
  channel: { name: string; guildId: string } | null;
  inviteUrl: string;
};
type DiscordStatus = {
  channelId: string;
  token: {
    source: "panel" | "vercel" | "none";
    masked: string;
    savedAt: string | null;
    envAvailable: boolean;
  };
  health: { at: string; ok: boolean; source: string; message: string }[];
  lastScan: Scan | null;
  cronSecretSet: boolean;
};

// Everything needed to see and fix the Discord connection without opening Vercel or the code.
function Discord({
  isSuper,
  onChange,
}: {
  isSuper: boolean;
  onChange: () => void;
}) {
  const [s, setS] = useState<DiscordStatus | null>(null);
  const [test, setTest] = useState<Test | null>(null);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [channel, setChannel] = useState("");
  const [token, setToken] = useState("");
  const [canForce, setCanForce] = useState(false);
  const load = useCallback(
    () =>
      fetch("/api/admin/discord")
        .then(json)
        .then((d: DiscordStatus) => {
          setS(d);
          setChannel(d.channelId);
        })
        .catch((e) => setMsg({ ok: false, text: e.message })),
    [],
  );
  useEffect(() => {
    load();
  }, [load]);

  const run = async (key: string, body: Record<string, unknown>) => {
    setBusy(key);
    setMsg(null);
    setCanForce(false);
    try {
      const r = await fetch("/api/admin/discord", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const d = await r.json().catch(() => ({}));
      if (d.test) setTest(d.test);
      if (d.channelId) setS(d as DiscordStatus);
      if (!r.ok) {
        setMsg({ ok: false, text: d.error ?? "That didn’t work." });
        if (d.canForce) setCanForce(true);
        return;
      }
      setMsg({
        ok: true,
        text:
          d.message ??
          (d.test?.ok
            ? "Everything works."
            : "Test finished. See the results below."),
      });
      if (key === "token") setToken("");
      onChange();
    } catch {
      setMsg({ ok: false, text: "Could not reach the server." });
    } finally {
      setBusy("");
    }
  };
  if (!s)
    return (
      <p className="admin-empty">
        <Loader2 className="spin" size={18} aria-hidden="true" /> Loading…
      </p>
    );
  const last = s.health[0];
  const spin = (k: string, icon: React.ReactNode) =>
    busy === k ? <Loader2 className="spin" size={15} /> : icon;

  return (
    <>
      <section className="head">
        <div>
          <h1>Discord connection</h1>
          <p>
            The bot reads the team’s daily reports from one Discord channel. If
            hours stop updating, run the test: it shows which part broke and how
            to fix it.
          </p>
        </div>
      </section>
      {msg && (
        <div className={msg.ok ? "adm-done" : "alert"} role="status">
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

      <section className="adm-cards">
        <div className={`stat${last && !last.ok ? " warn" : ""}`}>
          <span>Last Discord read</span>
          <strong>
            {last ? (last.ok ? "Working" : "Failed") : "No reads yet"}
          </strong>
        </div>
        <div className="stat">
          <span>Bot token</span>
          <strong>
            {s.token.source === "panel"
              ? "Saved here"
              : s.token.source === "vercel"
                ? "From Vercel"
                : "Missing"}
          </strong>
        </div>
        <div className="stat">
          <span>Report channel</span>
          <strong>…{s.channelId.slice(-6)}</strong>
        </div>
        <div className="stat">
          <span>Latest saved month</span>
          <strong>
            {s.lastScan
              ? `${months[s.lastScan.month].slice(0, 3)} ${s.lastScan.year}`
              : "None"}
          </strong>
        </div>
      </section>

      <section className="adm-box">
        <h2>
          <Stethoscope size={17} /> Connection test
        </h2>
        <p className="adm-hint" style={{ marginBottom: 12 }}>
          Checks the token, the channel and reading messages, one after another.
        </p>
        <div className="adm-actions">
          <button
            className="btn primary"
            disabled={!!busy}
            onClick={() => run("test", { action: "test" })}
          >
            {spin("test", <Stethoscope size={15} />)} Test connection
          </button>
          <button
            className="btn ghost"
            disabled={!!busy}
            onClick={() => run("scan", { action: "scan" })}
          >
            {spin("scan", <RefreshCw size={15} />)} Scan this month now
          </button>
        </div>
        {test && (
          <ul className="adm-list" style={{ marginTop: 14 }}>
            {test.steps.map((step) => (
              <li key={step.key} style={{ display: "grid", gap: 4 }}>
                <span
                  className="strong"
                  style={{ display: "flex", gap: 8, alignItems: "center" }}
                >
                  {step.ok ? (
                    <CheckCircle2
                      size={16}
                      color="#3ecf7a"
                      aria-label="Passed"
                    />
                  ) : (
                    <XCircle size={16} color="#ff7b7e" aria-label="Failed" />
                  )}{" "}
                  {step.label}
                </span>
                <span>{step.detail}</span>
                {step.fix && (
                  <span style={{ color: "var(--yellow)" }}>
                    How to fix: {step.fix}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
        {test?.inviteUrl && (
          <div className="adm-actions" style={{ marginTop: 12 }}>
            <a
              className="btn ghost sm"
              href={test.inviteUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              <ExternalLink size={14} /> Add the bot to a server
            </a>
            <button
              className="btn ghost sm"
              onClick={() =>
                navigator.clipboard
                  ?.writeText(test.inviteUrl)
                  .then(() => setMsg({ ok: true, text: "Invite link copied." }))
              }
            >
              <Copy size={14} /> Copy invite link
            </button>
            <span className="adm-hint">
              The link asks only for View Channel and Read Message History.
            </span>
          </div>
        )}
      </section>

      <form
        className="adm-box adm-form"
        onSubmit={(e) => {
          e.preventDefault();
          run("channel", { action: "save-channel", channelId: channel });
        }}
      >
        <h2>
          <Hash size={17} /> Report channel
        </h2>
        <label className="field">
          <span>Channel ID</span>
          <input
            value={channel}
            onChange={(e) => setChannel(e.target.value)}
            inputMode="numeric"
            placeholder="1521085322648096930"
          />
        </label>
        <p className="adm-hint">
          In Discord: User Settings → Advanced → Developer Mode on. Then
          right-click the channel → Copy Channel ID. The channel is tested
          before it is saved.
        </p>
        <div className="adm-actions">
          <button
            className="btn primary"
            disabled={!!busy || channel === s.channelId}
          >
            {spin("channel", <Save size={15} />)} Save channel
          </button>
          {canForce && (
            <button
              type="button"
              className="btn ghost danger"
              disabled={!!busy}
              onClick={() =>
                run("channel", {
                  action: "save-channel",
                  channelId: channel,
                  force: true,
                })
              }
            >
              Save anyway
            </button>
          )}
        </div>
      </form>

      <section className="adm-box adm-form">
        <h2>
          <KeyRound size={17} /> Bot token
        </h2>
        <p>
          {s.token.source === "none" ? (
            "No token is set."
          ) : (
            <>
              In use: <code>{s.token.masked}</code>{" "}
              {s.token.source === "panel" ? (
                <>
                  saved here
                  {s.token.savedAt ? ` on ${when(s.token.savedAt)}` : ""}
                </>
              ) : (
                "from the Vercel setting DISCORD_BOT_TOKEN"
              )}
              .
            </>
          )}
        </p>
        {isSuper ? (
          <form
            className="adm-form"
            onSubmit={(e) => {
              e.preventDefault();
              run("token", { action: "save-token", token });
            }}
          >
            <label className="field">
              <span>New bot token</span>
              <input
                type="password"
                autoComplete="off"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Paste the token from Developer Portal → Bot → Reset Token"
              />
            </label>
            <p className="adm-hint">
              The token is checked with Discord before saving, then stored
              encrypted. It overrides the Vercel setting. Only use this if the
              bot stopped working or you reset the token.
            </p>
            <div className="adm-actions">
              <button
                className="btn primary"
                disabled={!!busy || token.trim().length < 50}
              >
                {spin("token", <Save size={15} />)} Check and save token
              </button>
              {s.token.source === "panel" && (
                <button
                  type="button"
                  className="btn ghost danger"
                  disabled={!!busy}
                  onClick={() => {
                    if (
                      window.confirm(
                        s.token.envAvailable
                          ? "Remove the token saved here and go back to the Vercel token?"
                          : "Remove the saved token? There is no Vercel token, so Discord reads will stop until you add one.",
                      )
                    )
                      run("remove", { action: "remove-token" });
                  }}
                >
                  Use the Vercel token instead
                </button>
              )}
            </div>
          </form>
        ) : (
          <p className="adm-hint">Only the super admin can change the token.</p>
        )}
      </section>

      <section className="adm-box">
        <h2>
          <Activity size={17} /> Recent Discord reads
        </h2>
        {s.health.length ? (
          <ul className="adm-list">
            {s.health.map((h, i) => (
              <li key={i}>
                <span
                  className="strong"
                  style={{ display: "flex", gap: 6, alignItems: "center" }}
                >
                  {h.ok ? (
                    <CheckCircle2
                      size={14}
                      color="#3ecf7a"
                      aria-label="Worked"
                    />
                  ) : (
                    <XCircle size={14} color="#ff7b7e" aria-label="Failed" />
                  )}{" "}
                  {h.source}
                </span>
                <span>{h.message}</span>
                <span>{when(h.at)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="none">
            Nothing recorded yet. Reads are recorded from now on.
          </p>
        )}
        {!s.cronSecretSet && (
          <p className="adm-hint" style={{ marginTop: 10 }}>
            The nightly scan needs CRON_SECRET in Vercel; it isn’t set, so only
            manual scans run.
          </p>
        )}
      </section>
    </>
  );
}

function Scans({
  scans,
  busy,
  act,
}: {
  scans: Scan[];
  busy: string;
  act: (k: string, r: () => Promise<unknown>, m?: string) => Promise<void>;
}) {
  const remove = (s: Scan) => {
    if (
      window.confirm(
        `Delete the saved scan for ${months[s.month]} ${s.year}? The hours can be scanned again from Discord.`,
      )
    )
      act(
        `s${s.year}-${s.month}`,
        () =>
          send(
            `/api/admin/scans?channelId=${s.channelId}&year=${s.year}&month=${s.month}`,
            "DELETE",
          ),
        "Scan deleted.",
      );
  };
  return (
    <>
      <section className="head">
        <div>
          <h1>Saved scans</h1>
          <p>Months already read from Discord. Delete one to scan it fresh.</p>
        </div>
      </section>
      <section className="team">
        {scans.length ? (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Month</th>
                  <th>Saved</th>
                  <th>Messages read</th>
                  <th>Channel</th>
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {scans.map((s) => (
                  <tr key={`${s.channelId}-${s.year}-${s.month}`}>
                    <td className="strong">
                      {months[s.month]} {s.year}
                    </td>
                    <td>{when(s.savedAt)}</td>
                    <td>
                      {s.inspected.toLocaleString()}
                      {!s.complete && " (partial)"}
                    </td>
                    <td>…{s.channelId.slice(-4)}</td>
                    <td className="actions">
                      <button
                        className="btn ghost sm danger"
                        disabled={busy === `s${s.year}-${s.month}`}
                        onClick={() => remove(s)}
                      >
                        <Trash2 size={14} aria-hidden="true" /> Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="none">No saved scans yet.</p>
        )}
      </section>
    </>
  );
}

function ActivityLog({ entries }: { entries: Entry[] }) {
  const [query, setQuery] = useState("");
  const shown = entries.filter((e) =>
    `${e.actor} ${e.action} ${e.detail}`
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  return (
    <>
      <section className="head">
        <div>
          <h1>Activity log</h1>
          <p>
            Who changed what, newest first. Sign-ins, scans, account changes and
            settings are all recorded.
          </p>
        </div>
      </section>
      <section className="team">
        <div className="team-bar">
          <label className="search">
            <Search size={15} aria-hidden="true" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Find by person or action"
              aria-label="Find in the activity log"
            />
          </label>
          <span className="adm-count">{shown.length} entries</span>
        </div>
        {shown.length ? (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Who</th>
                  <th>What</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((e) => (
                  <tr key={e.id}>
                    <td>{when(e.at)}</td>
                    <td className="strong">{e.actor}</td>
                    <td>{e.action}</td>
                    <td className="wrap-cell">{e.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="none">Nothing recorded yet.</p>
        )}
      </section>
    </>
  );
}
