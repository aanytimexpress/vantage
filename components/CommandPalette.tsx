"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { CornerDownLeft, Home, Search, Shield, UserRound } from "lucide-react";
import ToolIcon from "./ToolIcon";
import { useTools } from "./useTools";

type Entry = {
  id: string;
  name: string;
  hint: string;
  route: string;
  icon: React.ReactNode;
};

// Ctrl+K / ⌘K anywhere opens a quick search over every tool and main page.
export default function CommandPalette() {
  const data = useTools();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((o) => !o);
      }
      if (event.key === "Escape") setOpen(false);
    };
    const show = () => setOpen(true);
    window.addEventListener("keydown", key);
    window.addEventListener("open-palette", show);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("open-palette", show);
    };
  }, []);
  useEffect(() => {
    if (open) {
      setQuery("");
      setIndex(0);
      requestAnimationFrame(() => input.current?.focus());
    }
  }, [open]);

  const entries = useMemo<Entry[]>(() => {
    const pages: Entry[] = [
      {
        id: "home",
        name: "Home",
        hint: "Page",
        route: "/",
        icon: <Home size={16} />,
      },
      {
        id: "all",
        name: "All tools",
        hint: "Page",
        route: "/tools",
        icon: <Search size={16} />,
      },
      {
        id: "profile",
        name: "My profile",
        hint: "Account",
        route: "/profile",
        icon: <UserRound size={16} />,
      },
    ];
    if (data?.role === "admin" || data?.role === "super_admin")
      pages.push({
        id: "admin",
        name: "Admin panel",
        hint: "Admin",
        route: "/admin",
        icon: <Shield size={16} />,
      });
    const tools = (data?.tools ?? [])
      .filter((t) => t.status === "active")
      .map((t) => ({
        id: t.id,
        name: t.name,
        hint: data?.categories.find((c) => c.id === t.category)?.name ?? "Tool",
        route: t.route,
        icon: <ToolIcon name={t.icon} size={16} />,
      }));
    const q = query.trim().toLowerCase();
    return [...tools, ...pages].filter(
      (e) => !q || `${e.name} ${e.hint}`.toLowerCase().includes(q),
    );
  }, [data, query]);

  const go = (entry?: Entry) => {
    if (!entry) return;
    setOpen(false);
    router.push(entry.route);
  };
  if (!open) return null;
  return (
    <div className="cmdk-back" onMouseDown={() => setOpen(false)}>
      <div
        className="cmdk"
        role="dialog"
        aria-label="Search"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <label className="cmdk-input">
          <Search size={18} aria-hidden="true" />
          <input
            ref={input}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setIndex(0);
            }}
            placeholder="Search tools and pages…"
            aria-label="Search tools and pages"
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setIndex((i) => Math.min(i + 1, entries.length - 1));
              }
              if (e.key === "ArrowUp") {
                e.preventDefault();
                setIndex((i) => Math.max(i - 1, 0));
              }
              if (e.key === "Enter") go(entries[index]);
            }}
          />
          <kbd>Esc</kbd>
        </label>
        <ul className="cmdk-list" role="listbox">
          {entries.length ? (
            entries.map((e, i) => (
              <li
                key={e.id}
                role="option"
                aria-selected={i === index}
                className={i === index ? "on" : ""}
                onMouseEnter={() => setIndex(i)}
                onClick={() => go(e)}
              >
                <span className="cmdk-ic">{e.icon}</span>
                <span className="cmdk-name">{e.name}</span>
                <span className="cmdk-hint">{e.hint}</span>
                {i === index && <CornerDownLeft size={14} aria-hidden="true" />}
              </li>
            ))
          ) : (
            <li className="cmdk-empty">Nothing matches “{query}”.</li>
          )}
        </ul>
      </div>
    </div>
  );
}
