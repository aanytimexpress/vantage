"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  Image,
  LayoutGrid,
  Menu,
  Package,
  Search,
  X,
} from "lucide-react";
import AccountButton from "./AccountButton";
import ToolIcon from "./ToolIcon";
import { useTools } from "./useTools";

const label = (status: string) =>
  status === "coming_soon" ? "Soon" : status === "maintenance" ? "Paused" : "";

// One header for the whole site. Menus are built from the tool registry.
export default function GlobalNav() {
  const data = useTools();
  const path = usePathname();
  const [open, setOpen] = useState("");
  const [drawer, setDrawer] = useState(false);
  const bar = useRef<HTMLElement>(null);

  useEffect(() => {
    setOpen("");
    setDrawer(false);
  }, [path]);
  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (!bar.current?.contains(event.target as Node)) setOpen("");
    };
    const esc = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen("");
        setDrawer(false);
      }
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, []);
  if (path?.startsWith("/login") || path?.startsWith("/reset")) return null;

  const groups = (data?.categories ?? [])
    .map((category) => ({
      category,
      tools: (data?.tools ?? []).filter((t) => t.category === category.id),
    }))
    .filter((g) => g.tools.length);
  const item = (t: NonNullable<typeof data>["tools"][number]) =>
    t.status === "active" ? (
      <Link
        key={t.id}
        href={t.route}
        className={`gnav-item${path === t.route ? " on" : ""}`}
      >
        <ToolIcon name={t.icon} />
        <span>
          <strong>{t.name}</strong>
          <em>{t.description}</em>
        </span>
      </Link>
    ) : (
      <div key={t.id} className="gnav-item off" aria-disabled="true">
        <ToolIcon name={t.icon} />
        <span>
          <strong>
            {t.name} <i>{label(t.status)}</i>
          </strong>
          <em>{t.description}</em>
        </span>
      </div>
    );

  return (
    <header className="gnav" ref={bar}>
      <div className="gnav-in">
        <button
          className="gnav-burger"
          onClick={() => setDrawer((d) => !d)}
          aria-label={drawer ? "Close menu" : "Open menu"}
          aria-expanded={drawer}
        >
          {drawer ? <X size={20} /> : <Menu size={20} />}
        </button>
        <Link href="/" className="gnav-brand">
          <img src="/logo.svg" alt="" />
          <span>
            <strong>BAPPI.ONLINE</strong>
            <em>Your all-in-one digital workspace</em>
          </span>
        </Link>
        <nav className="gnav-links" aria-label="Main">
          {groups.map(({ category, tools }) => (
            <div key={category.id} className="gnav-group">
              <button
                className={open === category.id ? "on" : ""}
                onClick={() =>
                  setOpen((o) => (o === category.id ? "" : category.id))
                }
                aria-expanded={open === category.id}
              >
                {category.name}
                <ChevronDown size={14} aria-hidden="true" />
              </button>
              {open === category.id && (
                <div className="gnav-menu">{tools.map(item)}</div>
              )}
            </div>
          ))}
          <Link
            href="/portfolio"
            className={`gnav-all${path?.startsWith("/portfolio") ? " on" : ""}`}
          >
            <Image size={15} aria-hidden="true" /> Portfolio
          </Link>
          <Link
            href="/software-library"
            className={`gnav-all${path?.startsWith("/software-library") ? " on" : ""}`}
          >
            <Package size={15} aria-hidden="true" /> Software
          </Link>
          <Link
            href="/tools"
            className={`gnav-all${path === "/tools" ? " on" : ""}`}
          >
            <LayoutGrid size={15} aria-hidden="true" /> All tools
          </Link>
        </nav>
        <div className="gnav-right">
          <button
            className="gnav-search"
            onClick={() => window.dispatchEvent(new Event("open-palette"))}
            aria-label="Search tools (Ctrl+K)"
          >
            <Search size={15} aria-hidden="true" />
            <span>Search</span>
            <kbd>Ctrl K</kbd>
          </button>
          <AccountButton />
        </div>
      </div>
      {drawer && (
        <div className="gnav-drawer">
          <Link href="/tools" className="gnav-all">
            <LayoutGrid size={15} aria-hidden="true" /> All tools
          </Link>
          <Link href="/portfolio" className="gnav-all">
            <Image size={15} aria-hidden="true" /> Portfolio
          </Link>
          <Link href="/software-library" className="gnav-all">
            <Package size={15} aria-hidden="true" /> Software Library
          </Link>
          {groups.map(({ category, tools }) => (
            <section key={category.id}>
              <h3>{category.name}</h3>
              {tools.map(item)}
            </section>
          ))}
        </div>
      )}
    </header>
  );
}
