"use client";

import { useEffect, useRef, useState } from "react";

type Online = {
  id: number;
  name: string;
  role: string;
  avatarUrl: string | null;
  page: string | null;
};
const roleName: Record<string, string> = {
  super_admin: "Super admin",
  admin: "Admin",
  user: "Member",
};
const pageName = (page: string | null) =>
  page === "/admin"
    ? "Admin panel"
    : page === "/profile"
      ? "Profile"
      : page === "/my-hours"
        ? "My hours"
        : "Team hours";
const initialsOf = (name: string) =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase() || "?";

export function Face({
  name,
  avatarUrl,
  size = 28,
}: {
  name: string;
  avatarUrl: string | null;
  size?: number;
}) {
  const [broken, setBroken] = useState(false);
  return avatarUrl && !broken ? (
    <img
      className="face"
      src={avatarUrl}
      alt=""
      width={size}
      height={size}
      referrerPolicy="no-referrer"
      onError={() => setBroken(true)}
      style={{ width: size, height: size }}
    />
  ) : (
    <span
      className="face"
      style={{ width: size, height: size, fontSize: size * 0.4 }}
      aria-hidden="true"
    >
      {initialsOf(name)}
    </span>
  );
}

// Who is on the site right now, shown to everyone. Each tab pings every 25 seconds.
export default function LiveUsers() {
  const [users, setUsers] = useState<Online[]>([]);
  const [guests, setGuests] = useState(0);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let guestId = "";
    try {
      guestId = localStorage.getItem("jb-guest") ?? "";
      if (!guestId) {
        guestId = crypto.randomUUID();
        localStorage.setItem("jb-guest", guestId);
      }
    } catch {
      guestId = Math.random().toString(36).slice(2, 14);
    }
    const ping = () => {
      if (document.visibilityState === "hidden") return;
      fetch("/api/presence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ guestId, page: window.location.pathname }),
      })
        .then((r) => r.json())
        .then((d) => {
          setUsers(d.users ?? []);
          setGuests(d.guests ?? 0);
        })
        .catch(() => {});
    };
    ping();
    const timer = window.setInterval(ping, 25000);
    document.addEventListener("visibilitychange", ping);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", ping);
    };
  }, []);
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    const esc = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  const total = users.length + guests;
  if (!total) return null;
  return (
    <div className="live" ref={box}>
      <button
        className="live-btn"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={`${total} online now. Show who.`}
      >
        <span className="live-dot" aria-hidden="true" />
        <span className="live-faces" aria-hidden="true">
          {users.slice(0, 3).map((u) => (
            <Face key={u.id} name={u.name} avatarUrl={u.avatarUrl} size={22} />
          ))}
        </span>
        <span className="live-count">
          {total}
          <span className="live-word"> online</span>
        </span>
      </button>
      {open && (
        <div className="live-menu" role="dialog" aria-label="Online now">
          <p className="live-title">
            <span className="live-dot" aria-hidden="true" /> Online now ·{" "}
            {total}
          </p>
          <ul>
            {users.map((u) => (
              <li key={u.id}>
                <Face name={u.name} avatarUrl={u.avatarUrl} size={34} />
                <div>
                  <strong>{u.name}</strong>
                  <span>
                    {roleName[u.role] ?? "Member"} · on {pageName(u.page)}
                  </span>
                </div>
              </li>
            ))}
            {guests > 0 && (
              <li className="guest">
                <span
                  className="face"
                  style={{ width: 34, height: 34, fontSize: 13 }}
                  aria-hidden="true"
                >
                  ?
                </span>
                <div>
                  <strong>
                    {guests} {guests === 1 ? "guest" : "guests"}
                  </strong>
                  <span>Not signed in</span>
                </div>
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
