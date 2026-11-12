"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  CalendarCheck2,
  Clock3,
  Lock,
  MonitorSmartphone,
  Package,
  Search,
  Sparkles,
  X,
  Zap,
} from "lucide-react";
import { SoftwareCard, type Card } from "@/components/SoftwareBits";
import "@/app/software-library/software.css";
import ToolIcon from "@/components/ToolIcon";
import { useTools } from "@/components/useTools";
import type { Tool } from "@/lib/tools";
import "./home.css";

type Site = {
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
  announcement: { show: boolean; text: string };
};

// Flagship tools get a large card with an illustration. Everything else comes from the registry.
const FEATURED = ["black-and-white-converter", "team-hours"];

// Brand marks drawn inline (the icon library has no brand logos).
const FacebookIcon = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    aria-hidden="true"
    fill="currentColor"
  >
    <path d="M24 12.07C24 5.4 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.79-4.69 4.53-4.69 1.31 0 2.69.24 2.69.24v2.97h-1.51c-1.49 0-1.96.93-1.96 1.89v2.26h3.33l-.53 3.49h-2.8V24C19.61 23.1 24 18.1 24 12.07z" />
  </svg>
);
const YoutubeIcon = () => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    aria-hidden="true"
    fill="currentColor"
  >
    <path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31.3 31.3 0 0 0 0 12a31.3 31.3 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31.3 31.3 0 0 0 24 12a31.3 31.3 0 0 0-.5-5.8zM9.6 15.6V8.4l6.3 3.6-6.3 3.6z" />
  </svg>
);

function FeatureArt({ id }: { id: string }) {
  if (id === "black-and-white-converter")
    return (
      <div className="art art-bw" aria-hidden="true">
        <span className="art-color" />
        <span className="art-gray" />
        <i className="art-split" />
      </div>
    );
  return (
    <div className="art art-cal" aria-hidden="true">
      {Array.from({ length: 28 }, (_, i) => (
        <span key={i} className={i % 7 === 6 ? "off" : `l${(i * 7 + 3) % 4}`} />
      ))}
    </div>
  );
}

export default function Home() {
  const data = useTools();
  const [site, setSite] = useState<Site | null>(null);
  const [online, setOnline] = useState<number | null>(null);
  const [hidden, setHidden] = useState(true);
  const [software, setSoftware] = useState<{
    items: Card[];
    total: number;
  } | null>(null);
  useEffect(() => {
    fetch("/api/site")
      .then((r) => r.json())
      .then((d) => {
        setSite(d.site);
        try {
          setHidden(
            localStorage.getItem("jb-announce") === d.site?.announcement?.text,
          );
        } catch {
          setHidden(false);
        }
      })
      .catch(() => {});
    fetch("/api/software?sort=updated")
      .then((r) => r.json())
      .then((d) =>
        setSoftware({
          items: [...(d.featured ?? []), ...(d.items ?? [])]
            .filter(
              (x: Card, i: number, a: Card[]) =>
                a.findIndex((y) => y.id === x.id) === i,
            )
            .slice(0, 4),
          total: d.total ?? 0,
        }),
      )
      .catch(() => {});
    fetch("/api/presence")
      .then((r) => r.json())
      .then((d) => setOnline((d.users?.length ?? 0) + (d.guests ?? 0)))
      .catch(() => {});
  }, []);

  // A closed announcement stays closed until the admin writes a new one.
  const dismiss = () => {
    setHidden(true);
    try {
      localStorage.setItem("jb-announce", site?.announcement.text ?? "");
    } catch {}
  };

  const tools = data?.tools ?? [];
  const live = tools.filter((t) => t.status === "active");
  const soon = tools.filter((t) => t.status === "coming_soon");
  const featured = FEATURED.map((id) => live.find((t) => t.id === id)).filter(
    Boolean,
  ) as Tool[];
  const groups = (data?.categories ?? [])
    .map((c) => ({ c, tools: tools.filter((t) => t.category === c.id) }))
    .filter((g) => g.tools.length);

  return (
    <main className="home lp">
      {site?.announcement.show && site.announcement.text && !hidden && (
        <div className="announce lp-announce" role="status">
          <span>{site.announcement.text}</span>
          <button onClick={dismiss} aria-label="Hide this message">
            <X size={14} />
          </button>
        </div>
      )}

      <section className="lp-hero">
        <p className="hero-kicker">
          <Sparkles size={14} aria-hidden="true" /> New tools added regularly
        </p>
        <h1>
          Your all-in-one <span>digital workspace</span>
        </h1>
        <p className="lp-lead">
          Track your team’s work hours straight from Discord, and get everyday
          image and design jobs done right in your browser. Free, fast and
          private.
        </p>
        <div className="hero-cta">
          <Link href="/tools" className="btn primary">
            Browse all tools <ArrowRight size={16} aria-hidden="true" />
          </Link>
          <button
            className="btn ghost lp-k"
            onClick={() => window.dispatchEvent(new Event("open-palette"))}
          >
            <Search size={15} aria-hidden="true" /> Search tools{" "}
            <kbd>Ctrl K</kbd>
          </button>
        </div>
        <dl className="lp-stats">
          <div>
            <dd>{data ? live.length : "–"}</dd>
            <dt>tools ready</dt>
          </div>
          <div>
            <dd>{data ? soon.length : "–"}</dd>
            <dt>coming soon</dt>
          </div>
          <div>
            <dd>
              <span className="live-dot" aria-hidden="true" />
              {online ?? "–"}
            </dd>
            <dt>online now</dt>
          </div>
        </dl>
      </section>

      <section className="lp-quickrow" aria-label="Quick launch">
        {!data
          ? [0, 1, 2, 3].map((i) => <span key={i} className="skel lp-skel" />)
          : live.slice(0, 4).map((t) => (
              <Link key={t.id} href={t.route} className="lp-quick">
                <span className="tool-ic sm">
                  <ToolIcon name={t.icon} size={16} />
                </span>
                <span>
                  <strong>{t.name}</strong>
                  <em>
                    {data.categories.find((c) => c.id === t.category)?.name}
                  </em>
                </span>
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            ))}
      </section>

      <div className="home-wrap lp-wrap">
        {featured.length > 0 && (
          <section className="lp-sec">
            <div className="lp-sec-head">
              <div>
                <h2>Featured tools</h2>
                <p>Our flagship tools, ready to use.</p>
              </div>
              <Link href="/tools" className="lp-more">
                See all tools <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>
            <div className="lp-featured">
              {featured.map((t) => (
                <Link key={t.id} href={t.route} className="lp-feature">
                  <FeatureArt id={t.id} />
                  <div className="lp-feature-body">
                    <span className="lp-tag">
                      <ToolIcon name={t.icon} size={14} />{" "}
                      {data?.categories.find((c) => c.id === t.category)?.name}
                    </span>
                    <h3>{t.name}</h3>
                    <p>{t.description}</p>
                    <em>
                      Open tool <ArrowRight size={14} aria-hidden="true" />
                    </em>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        <section className="lp-sec">
          <div className="lp-sec-head">
            <div>
              <h2>Software Library</h2>
              <p>
                Useful apps, plugins and utilities for designers, with direct
                downloads and official links.
              </p>
            </div>
            <Link href="/software-library" className="lp-more">
              Open the library <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>
          {software?.items.length ? (
            <div className="sl-grid">
              {software.items.map((i) => (
                <SoftwareCard key={i.id} item={i} />
              ))}
            </div>
          ) : (
            <Link
              href="/software-library"
              className="lp-quick"
              style={{ maxWidth: 520 }}
            >
              <span className="tool-ic sm">
                <Package size={16} aria-hidden="true" />
              </span>
              <span>
                <strong>Browse the Software Library</strong>
                <em>Design apps, utilities, plugins and extensions</em>
              </span>
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          )}
        </section>

        {groups.length > 0 && (
          <section className="lp-sec">
            <div className="lp-sec-head">
              <div>
                <h2>Browse by category</h2>
                <p>Every tool, grouped by what it helps you do.</p>
              </div>
            </div>
            <div className="lp-cats">
              {groups.map(({ c, tools: list }) => (
                <article key={c.id} className="lp-cat">
                  <div className="lp-cat-top">
                    <span className="tool-ic">
                      <ToolIcon name={c.icon} size={20} />
                    </span>
                    <span className="lp-count">
                      {list.filter((t) => t.status === "active").length} ready
                    </span>
                  </div>
                  <h3>{c.name}</h3>
                  <p>{c.description}</p>
                  <ul>
                    {list.map((t) => (
                      <li key={t.id}>
                        {t.status === "active" ? (
                          <Link href={t.route}>
                            {t.name}
                            <ArrowRight size={13} aria-hidden="true" />
                          </Link>
                        ) : (
                          <span className="dim">
                            {t.name}
                            <i>
                              {t.status === "maintenance" ? "Paused" : "Soon"}
                            </i>
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                  <Link href={`/tools?cat=${c.id}`} className="lp-more">
                    View {c.name.toLowerCase()}{" "}
                    <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                </article>
              ))}
            </div>
          </section>
        )}

        <section className="lp-sec">
          <div className="lp-why">
            <div>
              <span className="tool-ic">
                <Lock size={20} aria-hidden="true" />
              </span>
              <h3>Private by design</h3>
              <p>
                Image tools run in your browser. Your files are never uploaded
                to a server.
              </p>
            </div>
            <div>
              <span className="tool-ic">
                <Zap size={20} aria-hidden="true" />
              </span>
              <h3>Fast batch work</h3>
              <p>
                Process hundreds of files at once and download everything as a
                single ZIP.
              </p>
            </div>
            <div>
              <span className="tool-ic">
                <CalendarCheck2 size={20} aria-hidden="true" />
              </span>
              <h3>Hours without spreadsheets</h3>
              <p>
                Daily Discord reports turn into monthly totals automatically,
                every night.
              </p>
            </div>
            <div>
              <span className="tool-ic">
                <MonitorSmartphone size={20} aria-hidden="true" />
              </span>
              <h3>Works everywhere</h3>
              <p>
                Phone, tablet or desktop, light or dark. Nothing to install.
              </p>
            </div>
          </div>
        </section>

        {site?.developer.show && (
          <section className="lp-sec lp-dev" id="developer">
            <img
              src={site.developer.photoUrl || "/developer.jpg"}
              alt={site.developer.name}
            />
            <div>
              <p className="dev-kicker">Built by</p>
              <h2>{site.developer.name}</h2>
              {site.developer.role && (
                <p className="dev-role">{site.developer.role}</p>
              )}
              {site.developer.bio
                .split(/\n+/)
                .filter(Boolean)
                .map((line, i) => (
                  <p key={i} className="lp-dev-bio">
                    {line}
                  </p>
                ))}
              {(site.developer.facebook || site.developer.youtube) && (
                <div className="lp-social">
                  {site.developer.youtube && (
                    <a
                      href={site.developer.youtube}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="lp-yt"
                    >
                      <YoutubeIcon /> YouTube
                    </a>
                  )}
                  {site.developer.facebook && (
                    <a
                      href={site.developer.facebook}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="lp-fb"
                    >
                      <FacebookIcon /> Facebook
                    </a>
                  )}
                </div>
              )}
            </div>
          </section>
        )}
      </div>

      <footer className="lp-foot">
        <div className="lp-foot-in">
          <div className="lp-foot-brand">
            <img src="/logo.svg" alt="" />
            <div>
              <strong>BAPPI.ONLINE</strong>
              <p>Your all-in-one digital workspace.</p>
            </div>
          </div>
          <nav aria-label="Tools">
            <h4>Tools</h4>
            {groups.map(({ c }) => (
              <Link key={c.id} href={`/tools?cat=${c.id}`}>
                {c.name}
              </Link>
            ))}
            <Link href="/tools">All tools</Link>
          </nav>
          <nav aria-label="Work">
            <h4>Work</h4>
            <Link href="/work-hours">Team hours</Link>
            <Link href="/my-hours">
              <Clock3 size={13} aria-hidden="true" /> My hours
            </Link>
          </nav>
          <nav aria-label="Account">
            <h4>Account</h4>
            <Link href="/login">Sign in</Link>
            <Link href="/profile">My profile</Link>
          </nav>
        </div>
        <div className="lp-foot-bottom">
          <span>© {new Date().getFullYear()} BAPPI.ONLINE</span>
          {site?.footerText && <span>{site.footerText}</span>}
        </div>
      </footer>
    </main>
  );
}
