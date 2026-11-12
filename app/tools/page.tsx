"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, Search } from "lucide-react";
import ToolIcon from "@/components/ToolIcon";
import { useTools } from "@/components/useTools";

// Searchable directory of every tool in the registry.
export default function ToolsPage() {
  const data = useTools();
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState("all");
  // Links like /tools?cat=image open with that category picked.
  useEffect(() => {
    const c = new URLSearchParams(window.location.search).get("cat");
    if (c) setCat(c);
  }, []);
  const q = query.trim().toLowerCase();
  const tools = (data?.tools ?? []).filter(
    (t) =>
      (cat === "all" || t.category === cat) &&
      `${t.name} ${t.description}`.toLowerCase().includes(q),
  );
  const used = new Set((data?.tools ?? []).map((t) => t.category));
  return (
    <main className="home">
      <div className="home-wrap">
        <section className="head">
          <div>
            <h1>All tools</h1>
            <p>
              {data
                ? `${data.tools.filter((t) => t.status === "active").length} ready to use, more on the way.`
                : "Loading…"}
            </p>
          </div>
        </section>
        <div className="tools-bar">
          <label className="search">
            <Search size={15} aria-hidden="true" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tools"
              aria-label="Search tools"
              autoFocus
            />
          </label>
          <div className="chips" role="tablist">
            <button
              role="tab"
              aria-selected={cat === "all"}
              className={cat === "all" ? "on" : ""}
              onClick={() => setCat("all")}
            >
              All
            </button>
            {(data?.categories ?? [])
              .filter((c) => used.has(c.id))
              .map((c) => (
                <button
                  key={c.id}
                  role="tab"
                  aria-selected={cat === c.id}
                  className={cat === c.id ? "on" : ""}
                  onClick={() => setCat(c.id)}
                >
                  {c.name}
                </button>
              ))}
          </div>
        </div>
        {!data ? (
          <div className="skel-grid">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <span key={i} className="skel" />
            ))}
          </div>
        ) : tools.length ? (
          <div className="tool-grid">
            {tools.map((t) =>
              t.status === "active" ? (
                <Link key={t.id} href={t.route} className="tool-card">
                  <span className="tool-ic">
                    <ToolIcon name={t.icon} size={20} />
                  </span>
                  <strong>{t.name}</strong>
                  <p>{t.description}</p>
                  <em>
                    Open <ArrowRight size={14} aria-hidden="true" />
                  </em>
                </Link>
              ) : (
                <div key={t.id} className="tool-card off">
                  <span className="tool-ic">
                    <ToolIcon name={t.icon} size={20} />
                  </span>
                  <strong>{t.name}</strong>
                  <p>{t.description}</p>
                  <em className="soon">
                    {t.status === "maintenance"
                      ? "Under maintenance"
                      : "Coming soon"}
                  </em>
                </div>
              ),
            )}
          </div>
        ) : (
          <p className="none">No tool matches “{query}”.</p>
        )}
      </div>
    </main>
  );
}
