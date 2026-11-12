"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  XCircle,
} from "lucide-react";

// Where the links in BAPPI.ONLINE account emails land: confirms an email, or lets people pick a new password.
type State =
  | { kind: "loading" }
  | { kind: "verified"; email: string }
  | { kind: "reset"; email: string }
  | { kind: "reset-done" }
  | { kind: "error"; message: string };

export default function EmailAction() {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const post = async (body: Record<string, string>) => {
    const r = await fetch("/api/auth/email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "link@bappi.online", ...body }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error ?? "That didn’t work.");
    return d as { email?: string };
  };
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const mode = p.get("mode"),
      oob = p.get("oobCode") ?? "";
    setCode(oob);
    history.replaceState(null, "", "/login/action");
    if (!oob) {
      setState({
        kind: "error",
        message: "This link is incomplete. Open it again from the email.",
      });
      return;
    }
    if (mode === "verifyEmail")
      post({ action: "verify-code", oobCode: oob })
        .then((d) => setState({ kind: "verified", email: d.email ?? "" }))
        .catch((e) => setState({ kind: "error", message: e.message }));
    else if (mode === "resetPassword")
      post({ action: "check-reset", oobCode: oob })
        .then((d) => setState({ kind: "reset", email: d.email ?? "" }))
        .catch((e) => setState({ kind: "error", message: e.message }));
    else setState({ kind: "error", message: "This link isn’t recognised." });
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await post({ action: "confirm-reset", oobCode: code, password });
      setState({ kind: "reset-done" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn’t work.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="auth-page">
      <span className="auth-back" aria-hidden="true" />
      <div className="auth-card">
        <img src="/logo.svg" alt="BAPPI.ONLINE" className="auth-logo" />
        {state.kind === "loading" && (
          <>
            <h1>One moment…</h1>
            <p className="auth-sub">
              <Loader2
                className="spin"
                size={16}
                aria-hidden="true"
                style={{ verticalAlign: "-3px" }}
              />{" "}
              Checking your link
            </p>
          </>
        )}
        {state.kind === "verified" && (
          <>
            <CheckCircle2
              size={44}
              color="#3ecf7a"
              aria-hidden="true"
              style={{ margin: "18px auto 0", display: "block" }}
            />
            <h1>Email confirmed</h1>
            <p className="auth-sub">
              {state.email ? (
                <>
                  <strong>{state.email}</strong> is verified.
                </>
              ) : (
                "Your email is verified."
              )}{" "}
              You can sign in now.
            </p>
            <Link
              className="btn primary wide"
              style={{ marginTop: 24 }}
              href="/login?verified=1"
            >
              Go to sign in
            </Link>
          </>
        )}
        {state.kind === "reset" && (
          <>
            <h1>Choose a new password</h1>
            <p className="auth-sub">
              For <strong>{state.email}</strong>
            </p>
            {error && (
              <p className="auth-error" role="alert">
                {error}
              </p>
            )}
            <form className="auth-form" onSubmit={save}>
              <label>
                <span>New password</span>
                <span
                  className="pw"
                  style={{ display: "block", margin: 0, textTransform: "none" }}
                >
                  <input
                    type={show ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="new-password"
                    required
                    minLength={8}
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => setShow((v) => !v)}
                    aria-label={show ? "Hide password" : "Show password"}
                  >
                    {show ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </span>
              </label>
              <p className="auth-hint" style={{ textAlign: "left", margin: 0 }}>
                At least 8 characters.
              </p>
              <button className="btn primary wide" disabled={busy}>
                {busy ? (
                  <Loader2 className="spin" size={16} aria-hidden="true" />
                ) : (
                  <KeyRound size={16} aria-hidden="true" />
                )}{" "}
                Save new password
              </button>
            </form>
          </>
        )}
        {state.kind === "reset-done" && (
          <>
            <CheckCircle2
              size={44}
              color="#3ecf7a"
              aria-hidden="true"
              style={{ margin: "18px auto 0", display: "block" }}
            />
            <h1>Password changed</h1>
            <p className="auth-sub">Sign in with your new password.</p>
            <Link
              className="btn primary wide"
              style={{ marginTop: 24 }}
              href="/login"
            >
              Go to sign in
            </Link>
          </>
        )}
        {state.kind === "error" && (
          <>
            <XCircle
              size={44}
              color="#ff7b7e"
              aria-hidden="true"
              style={{ margin: "18px auto 0", display: "block" }}
            />
            <h1>That link didn’t work</h1>
            <p className="auth-sub">{state.message}</p>
            <Link
              className="btn primary wide"
              style={{ marginTop: 24 }}
              href="/login"
            >
              Back to sign in
            </Link>
          </>
        )}
      </div>
    </main>
  );
}
