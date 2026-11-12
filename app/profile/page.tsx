"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Loader2,
  LogOut,
  Save,
  Shield,
  Trash2,
  UserRound,
} from "lucide-react";
import AccountButton, { roleLabel } from "@/components/AccountButton";

type User = {
  id: number;
  email: string;
  name: string;
  role: "super_admin" | "admin" | "user";
  status: string;
  createdAt: string;
  lastLoginAt: string | null;
};
const when = (iso: string | null) =>
  iso
    ? new Intl.DateTimeFormat("en-GB", {
        day: "numeric",
        month: "long",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
        timeZone: "Asia/Dhaka",
      }).format(new Date(iso))
    : "Never";
const call = async (url: string, method: string, body?: unknown) => {
  const response = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error ?? "That didn’t work.");
  return result;
};

export default function ProfilePage() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  useEffect(() => {
    fetch("/api/profile")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        setUser(d?.user ?? null);
        setName(d?.user?.name ?? "");
      })
      .catch(() => setUser(null));
  }, []);

  const run = async (key: string, task: () => Promise<void>) => {
    setBusy(key);
    setError("");
    setDone("");
    try {
      await task();
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn’t work.");
    } finally {
      setBusy("");
    }
  };
  const saveName = (e: React.FormEvent) => {
    e.preventDefault();
    run("name", async () => {
      const r = await call("/api/profile", "PATCH", { name });
      setUser(r.user);
      setDone("Your name is saved.");
    });
  };
  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/";
  };
  const remove = () => {
    if (
      !window.confirm(
        "Delete your account? You’ll be signed out and this can’t be undone.",
      )
    )
      return;
    run("delete", async () => {
      await call("/api/profile", "DELETE");
      window.location.href = "/";
    });
  };

  const initials =
    (user?.name ?? "")
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join("")
      .toUpperCase() || "?";
  const admin = user?.role === "admin" || user?.role === "super_admin";

  return (
    <main className="app">
      <header className="top">
        <Link href="/" className="brand admin-brand">
          <ArrowLeft size={16} aria-hidden="true" />
          <div>
            <strong>My profile</strong>
            <span>Back to team hours</span>
          </div>
        </Link>
        <div className="top-right">
          <AccountButton />
        </div>
      </header>
      <div className="wrap prof">
        {user === undefined ? (
          <p className="admin-empty">
            <Loader2 className="spin" size={18} aria-hidden="true" /> Loading…
          </p>
        ) : !user ? (
          <div className="admin-gate">
            <h1>Sign in first</h1>
            <p>Sign in to see your profile.</p>
            <Link className="btn primary" href="/login">
              Sign in
            </Link>
          </div>
        ) : (
          <>
            <section className="prof-card">
              <span className="prof-av" aria-hidden="true">
                {initials}
              </span>
              <div className="prof-who">
                <h1>{user.name}</h1>
                <p>{user.email}</p>
                <div className="prof-tags">
                  <em className={`role-tag ${user.role}`}>
                    {roleLabel[user.role]}
                  </em>
                  <em className="role-tag">Signs in with Google</em>
                </div>
              </div>
              <div className="prof-acts">
                {admin && (
                  <Link className="btn primary" href="/admin">
                    <Shield size={15} aria-hidden="true" />{" "}
                    {user.role === "super_admin"
                      ? "Super admin panel"
                      : "Admin panel"}
                  </Link>
                )}
                <button className="btn ghost" onClick={logout}>
                  <LogOut size={15} aria-hidden="true" /> Log out
                </button>
              </div>
            </section>

            <section className="adm-cards prof-facts">
              <div className="stat">
                <span>Joined</span>
                <strong>{when(user.createdAt)}</strong>
              </div>
              <div className="stat">
                <span>Last sign-in</span>
                <strong>{when(user.lastLoginAt)}</strong>
              </div>
            </section>

            {error && (
              <div className="alert" role="alert">
                <div>
                  <strong>That didn’t work</strong>
                  <p>{error}</p>
                </div>
              </div>
            )}
            {done && (
              <div className="adm-done" role="status">
                {done}
              </div>
            )}

            <form className="adm-box adm-form" onSubmit={saveName}>
              <h2>
                <UserRound size={17} aria-hidden="true" /> Your name
              </h2>
              <label className="field">
                <span>Name shown on the site</span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  minLength={2}
                  maxLength={80}
                  required
                />
              </label>
              <p className="adm-hint">
                Your email comes from your Google account and can’t be changed
                here.
              </p>
              <div className="adm-actions">
                <button
                  className="btn primary"
                  disabled={busy === "name" || name.trim() === user.name}
                >
                  {busy === "name" ? (
                    <Loader2 className="spin" size={15} />
                  ) : (
                    <Save size={15} />
                  )}{" "}
                  Save name
                </button>
              </div>
            </form>

            {user.role !== "super_admin" && (
              <section className="adm-box adm-form prof-danger">
                <h2>
                  <Trash2 size={17} aria-hidden="true" /> Delete account
                </h2>
                <p className="adm-hint">
                  This removes your account and signs you out. Team hours from
                  Discord stay as they are.
                </p>
                <div className="adm-actions">
                  <button
                    className="btn ghost danger"
                    onClick={remove}
                    disabled={busy === "delete"}
                  >
                    {busy === "delete" ? (
                      <Loader2 className="spin" size={15} />
                    ) : (
                      <Trash2 size={15} />
                    )}{" "}
                    Delete my account
                  </button>
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </main>
  );
}
