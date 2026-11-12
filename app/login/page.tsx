"use client";

import { useEffect, useState } from "react";
import {
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogOut,
  MailCheck,
  ShieldCheck,
} from "lucide-react";

const css = `.google-btn { display: flex; align-items: center; justify-content: center; gap: 10px; width: 100%; height: 48px; margin-top: 28px; border: 0; border-radius: 10px; background: #fff; color: #1f1f1f; font-size: 15px; font-weight: 600; text-decoration: none; transition: opacity .15s, transform .15s; } .google-btn:hover { opacity: .92; transform: translateY(-1px); } .google-btn[aria-disabled="true"] { opacity: .6; pointer-events: none; } .login-note { margin: 14px 0 0; color: var(--faint); font-size: 12.5px; } .trust { margin-top: 26px; padding: 14px 16px; border-radius: 10px; background: rgba(35,165,90,.08); box-shadow: inset 0 0 0 1px rgba(35,165,90,.25); text-align: left; } .trust-head { display: flex; align-items: center; gap: 6px; color: #6fdc9b; font-size: 14px; font-weight: 700; } .trust ul { margin: 10px 0 0; padding: 0; list-style: none; display: grid; gap: 8px; } .trust li { display: grid; grid-template-columns: 16px 1fr; gap: 8px; color: var(--text); font-size: 13px; line-height: 1.45; } .trust li svg { margin-top: 2px; color: var(--muted); } .or { display: flex; align-items: center; gap: 12px; margin: 22px 0 0; color: var(--faint); font-size: 12.5px; } .or::before, .or::after { content: ''; flex: 1; height: 1px; background: var(--line); }`;

const googleErrors: Record<string, string> = {
  cancelled: "Google sign-in was cancelled.",
  expired: "That sign-in took too long. Try again.",
  blocked: "This account has been blocked. Contact the admin.",
  not_configured: "Google sign-in isn’t set up yet.",
  provider:
    "Google sign-in isn’t switched on yet. The admin needs to enable it.",
  failed: "Google sign-in didn’t work. Try again in a minute.",
  closed: "New accounts are closed right now. Ask the admin to add your email.",
};

function GoogleIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

type Mode = "signin" | "signup" | "reset";

// Email + password accounts (Firebase). New accounts must open the verification link before signing in.
function EmailAuth({ next }: { next: string }) {
  const [mode, setMode] = useState<Mode>("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [unverified, setUnverified] = useState(false);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("verified"))
      setInfo("Your email is verified. Sign in below.");
  }, []);
  const go = (m: Mode) => {
    setMode(m);
    setError("");
    setInfo("");
    setUnverified(false);
  };
  const send = async (action: string) => {
    setBusy(true);
    setError("");
    setInfo("");
    try {
      const r = await fetch("/api/auth/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, email, password, name, next }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(d.error ?? "That didn’t work.");
        setUnverified(d.code === "unverified");
        return;
      }
      if (action === "signin") {
        window.location.href = d.next ?? "/";
        return;
      }
      setUnverified(false);
      setInfo(d.message ?? "Done.");
      if (action === "signup") {
        setMode("signin");
        setPassword("");
      }
    } catch {
      setError("Could not reach the server. Check your connection.");
    } finally {
      setBusy(false);
    }
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    send(mode);
  };

  return (
    <>
      <p className="or">or use your email</p>
      {mode !== "reset" && (
        <div className="auth-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "signin"}
            className={mode === "signin" ? "on" : ""}
            onClick={() => go("signin")}
          >
            Sign in
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "signup"}
            className={mode === "signup" ? "on" : ""}
            onClick={() => go("signup")}
          >
            Create account
          </button>
        </div>
      )}
      {error && (
        <p className="auth-error" role="alert">
          {error}
        </p>
      )}
      {info && (
        <p className="auth-info" role="status">
          <MailCheck
            size={15}
            aria-hidden="true"
            style={{ verticalAlign: "-3px", marginRight: 6 }}
          />
          {info}
        </p>
      )}
      <form className="auth-form" onSubmit={submit}>
        {mode === "reset" && (
          <p className="auth-sub" style={{ textAlign: "left" }}>
            Enter your email and we’ll send a link to choose a new password.
          </p>
        )}
        {mode === "signup" && (
          <label>
            <span>Full name</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="name"
              required
              minLength={2}
              maxLength={80}
            />
          </label>
        )}
        <label>
          <span>Email</span>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
          />
        </label>
        {mode !== "reset" && (
          <label>
            <span>Password</span>
            <span
              className="pw"
              style={{ display: "block", margin: 0, textTransform: "none" }}
            >
              <input
                type={show ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={
                  mode === "signup" ? "new-password" : "current-password"
                }
                required
                minLength={mode === "signup" ? 8 : 1}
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
        )}
        {mode === "signin" && (
          <button
            type="button"
            className="link-btn forgot"
            onClick={() => go("reset")}
          >
            Forgot password?
          </button>
        )}
        {mode === "signup" && (
          <p className="auth-hint" style={{ textAlign: "left", margin: 0 }}>
            At least 8 characters. We’ll email you a link to confirm the address
            before you can sign in.
          </p>
        )}
        <button className="btn primary wide" disabled={busy}>
          {busy && <Loader2 className="spin" size={16} aria-hidden="true" />}{" "}
          {mode === "signin"
            ? "Sign in"
            : mode === "signup"
              ? "Create account"
              : "Send reset link"}
        </button>
        {unverified && (
          <button
            type="button"
            className="btn ghost wide"
            disabled={busy}
            onClick={() => send("resend")}
          >
            Send the verification email again
          </button>
        )}
        {mode === "reset" && (
          <button
            type="button"
            className="link-btn"
            style={{ justifySelf: "center" }}
            onClick={() => go("signin")}
          >
            Back to sign in
          </button>
        )}
      </form>
    </>
  );
}

// Sign in with Google, or with an email and password. Afterwards, people land back on the page they wanted.
export default function LoginPage() {
  const [error, setError] = useState("");
  const [leaving, setLeaving] = useState(false);
  const [href, setHref] = useState("/api/auth/google");
  const [next, setNext] = useState("");
  const [emailOn, setEmailOn] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("error");
    if (code) setError(googleErrors[code] ?? googleErrors.failed);
    const target = params.get("next");
    if (target && target.startsWith("/") && !target.startsWith("//")) {
      setHref(`/api/auth/google?next=${encodeURIComponent(target)}`);
      setNext(target);
    }
    if (code)
      history.replaceState(
        null,
        "",
        window.location.pathname +
          (target ? `?next=${encodeURIComponent(target)}` : ""),
      );
    fetch("/api/auth/email")
      .then((r) => r.json())
      .then((d) => setEmailOn(Boolean(d.enabled)))
      .catch(() => {});
  }, []);

  return (
    <main className="auth-page">
      <style>{css}</style>
      <span className="auth-back" aria-hidden="true" />
      <div className="auth-card">
        <img src="/logo.svg" alt="BAPPI.ONLINE" className="auth-logo" />
        <h1>Welcome to BAPPI.ONLINE</h1>
        <p className="auth-sub">Sign in to use the tools and team hours.</p>

        {error && (
          <p className="auth-error" role="alert">
            {error}
          </p>
        )}

        <a
          href={href}
          className="google-btn"
          aria-disabled={leaving}
          onClick={() => setLeaving(true)}
        >
          {leaving ? (
            <Loader2 className="spin" size={18} aria-hidden="true" />
          ) : (
            <GoogleIcon />
          )}{" "}
          Continue with Google
        </a>
        <p className="login-note">
          New here? The same button creates your account.
        </p>

        {emailOn && <EmailAuth next={next} />}

        <div className="trust">
          <p className="trust-head">
            <ShieldCheck size={16} aria-hidden="true" /> Your account stays safe
          </p>
          <ul>
            <li>
              <Lock size={14} aria-hidden="true" /> Passwords are kept by Google
              (Google sign-in or Firebase), never by this site.
            </li>
            <li>
              <MailCheck size={14} aria-hidden="true" /> New email accounts must
              confirm their address before they can sign in.
            </li>
            <li>
              <ShieldCheck size={14} aria-hidden="true" /> Every connection to
              this site is encrypted (HTTPS).
            </li>
            <li>
              <LogOut size={14} aria-hidden="true" /> You can log out any time
              from the menu at the top right.
            </li>
          </ul>
        </div>
      </div>
    </main>
  );
}
