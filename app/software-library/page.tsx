"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { PackageSearch, Search } from "lucide-react";
import ToolIcon from "@/components/ToolIcon";
import { SoftwareCard, type Card, type Cat } from "@/components/SoftwareBits";
import "../tools/tools.css";
import "./software.css";

type Data = {
  items: Card[];
  total: number;
  page: number;
  pages: number;
  featured: Card[];
  popular: Card[];
  categories: Cat[];
  filters: { os: string[]; licenses: string[]; types: string[] };
};
type Query = {
  q: string;
  cat: string;
  os: string;
  license: string;
  type: string;
  sort: string;
  page: number;
};
const EMPTY: Query = {
  q: "",
  cat: "",
  os: "",
  license: "",
  type: "",
  sort: "updated",
  page: 1,
};

// Reads and writes the filters in the address bar, so a filtered view can be bookmarked or shared.
const fromUrl = (): Query => {
  const u = new URLSearchParams(window.location.search);
  return {
    q: u.get("q") ?? "",
    cat: u.get("cat") ?? "",
    os: u.get("os") ?? "",
    license: u.get("license") ?? "",
    type: u.get("type") ?? "",
    sort: u.get("sort") ?? "updated",
    page: Number(u.get("page")) || 1,
  };
};
const toParams = (q: Query) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q))
    if (v && !(k === "sort" && v === "updated") && !(k === "page" && v === 1))
      p.set(k, String(v));
  return p;
};

export default function SoftwareLibrary() {
  const [query, setQuery] = useState<Query | null>(null);
  const [typed, setTyped] = useState("");
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const top = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const q = fromUrl();
    setQuery(q);
    setTyped(q.q);
  }, []);
  useEffect(() => {
    if (!query) return;
    const params = toParams(query);
    window.history.replaceState(
      null,
      "",
      `/software-library${params.size ? `?${params}` : ""}`,
    );
    let live = true;
    fetch(`/api/software?${params}`)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error);
        if (live) {
          setData(d);
          setError("");
        }
      })
      .catch(() => {
        if (live)
          setError(
            "The library could not be loaded. Refresh the page to try again.",
          );
      });
    return () => {
      live = false;
    };
  }, [query]);
  // Search as you type, after a short pause.
  useEffect(() => {
    if (!query || typed === query.q) return;
    const t = setTimeout(
      () => setQuery((q) => q && { ...q, q: typed, page: 1 }),
      300,
    );
    return () => clearTimeout(t);
  }, [typed, query]);
  const set = (patch: Partial<Query>) =>
    setQuery((q) => q && { ...q, page: 1, ...patch });
  const catName = useMemo(
    () => new Map((data?.categories ?? []).map((c) => [c.id, c.name])),
    [data],
  );
  const filtered =
    !!query &&
    (query.q || query.cat || query.os || query.license || query.type);
  const total = (data?.categories ?? []).reduce(
    (n, c) => n + (c.count ?? 0),
    0,
  );
  const goPage = (page: number) => {
    set({ page });
    top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <main className="home">
      <div className="sl-wrap">
        <header className="sl-head">
          <h1>Software Library</h1>
          <p>
            Useful apps, plugins and utilities for everyday design work. Free
            tools download straight from our Drive; paid apps link to their
            official download page.
          </p>
          <label className="sl-search">
            <Search size={19} aria-hidden="true" />
            <span className="sr-only">Search software</span>
            <input
              type="search"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder="Search by name, developer or category"
              autoComplete="off"
            />
          </label>
        </header>

        <nav className="sl-cats" aria-label="Categories">
          <button
            className={`sl-cat${!query?.cat ? " on" : ""}`}
            onClick={() => set({ cat: "" })}
          >
            All <em>{total}</em>
          </button>
          {(data?.categories ?? []).map((c) => (
            <button
              key={c.id}
              className={`sl-cat${query?.cat === c.slug ? " on" : ""}`}
              onClick={() => set({ cat: c.slug })}
            >
              <ToolIcon name={c.icon} size={15} /> {c.name}{" "}
              <em>{c.count ?? 0}</em>
            </button>
          ))}
        </nav>

        <div className="sl-filters" ref={top}>
          <select
            aria-label="Operating system"
            value={query?.os ?? ""}
            onChange={(e) => set({ os: e.target.value })}
          >
            <option value="">Any system</option>
            {data?.filters.os.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
          <select
            aria-label="License"
            value={query?.license ?? ""}
            onChange={(e) => set({ license: e.target.value })}
          >
            <option value="">Any license</option>
            {data?.filters.licenses.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
          <select
            aria-label="Software type"
            value={query?.type ?? ""}
            onChange={(e) => set({ type: e.target.value })}
          >
            <option value="">Any type</option>
            {data?.filters.types.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
          <select
            aria-label="Sort"
            value={query?.sort ?? "updated"}
            onChange={(e) => set({ sort: e.target.value })}
          >
            <option value="updated">Recently updated</option>
            <option value="newest">Newest</option>
            <option value="downloads">Most downloaded</option>
            <option value="name">A to Z</option>
          </select>
          {filtered && (
            <button
              className="sl-clear"
              onClick={() => {
                setTyped("");
                setQuery({ ...EMPTY });
              }}
            >
              Clear filters
            </button>
          )}
          {data && (
            <span className="sl-count">
              {data.total} {data.total === 1 ? "result" : "results"}
            </span>
          )}
        </div>

        {error && (
          <p className="sl-msg" role="alert">
            {error}
          </p>
        )}
        {!data && !error && (
          <div className="sl-grid">
            {Array.from({ length: 8 }, (_, i) => (
              <span
                key={i}
                className="skel"
                style={{ height: 236, borderRadius: 12 }}
              />
            ))}
          </div>
        )}

        {data && !filtered && query?.page === 1 && data.featured.length > 0 && (
          <section className="sl-sec">
            <h2>Featured</h2>
            <div className="sl-grid">
              {data.featured.map((i) => (
                <SoftwareCard
                  key={i.id}
                  item={i}
                  category={catName.get(i.categoryId ?? 0)}
                />
              ))}
            </div>
          </section>
        )}
        {data && !filtered && query?.page === 1 && data.popular.length > 2 && (
          <section className="sl-sec">
            <h2>Most downloaded</h2>
            <div className="sl-grid">
              {data.popular.map((i) => (
                <SoftwareCard
                  key={i.id}
                  item={i}
                  category={catName.get(i.categoryId ?? 0)}
                />
              ))}
            </div>
          </section>
        )}

        {data && (
          <section className="sl-sec">
            {!filtered && (
              <h2>
                {query?.sort === "downloads"
                  ? "Most downloaded"
                  : query?.sort === "newest"
                    ? "Recently added"
                    : query?.sort === "name"
                      ? "All software"
                      : "Recently updated"}
              </h2>
            )}
            {data.items.length ? (
              <div className="sl-grid">
                {data.items.map((i) => (
                  <SoftwareCard
                    key={i.id}
                    item={i}
                    category={catName.get(i.categoryId ?? 0)}
                  />
                ))}
              </div>
            ) : (
              <div className="sl-empty">
                <PackageSearch size={30} aria-hidden="true" />
                <strong>
                  {filtered
                    ? "Nothing matches these filters"
                    : "The library is empty for now"}
                </strong>
                <span>
                  {filtered
                    ? "Try another search word or clear the filters."
                    : "New software is added regularly. Check back soon."}
                </span>
                {filtered && (
                  <button
                    className="btn ghost"
                    onClick={() => {
                      setTyped("");
                      setQuery({ ...EMPTY });
                    }}
                  >
                    Clear filters
                  </button>
                )}
              </div>
            )}
            {data.pages > 1 && (
              <nav className="sl-pages" aria-label="Pages">
                <button
                  className="btn ghost sm"
                  disabled={data.page <= 1}
                  onClick={() => goPage(data.page - 1)}
                >
                  Previous
                </button>
                <span>
                  Page {data.page} of {data.pages}
                </span>
                <button
                  className="btn ghost sm"
                  disabled={data.page >= data.pages}
                  onClick={() => goPage(data.page + 1)}
                >
                  Next
                </button>
              </nav>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
