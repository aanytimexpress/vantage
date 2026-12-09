"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import {
  BadgeCheck,
  ChevronRight,
  Download,
  ExternalLink,
  Loader2,
  LogIn,
  ShieldAlert,
} from "lucide-react";
import {
  formatBytes,
  formatDate,
  LicenseBadge,
  mediaUrl,
  SoftwareCard,
  SoftwareIcon,
  type Card,
  type Cat,
} from "@/components/SoftwareBits";
import "../../tools/tools.css";
import "../software.css";

type Item = Card & {
  description: string;
  developer: string;
  website: string;
  verification: string;
  sourceNote: string;
  verifiedAt: string | null;
  requirements: string;
  installSteps: string;
  changelog: string;
  screenshotCount: number;
  status: string;
};
type Option = {
  id: number;
  label: string;
  os: string;
  arch: string;
  version: string;
  kind: "drive" | "external";
  size: number | null;
  modifiedAt: string | null;
  filename: string;
  available: boolean;
};
type Data = {
  item: Item;
  category: Cat | null;
  related: Item[];
  variants: Option[];
  signedIn: boolean;
};

const MESSAGES: Record<string, string> = {
  unavailable:
    "That file isn’t available right now. The admin has been shown the problem; try another download option or come back later.",
  busy: "Google Drive is busy right now. Wait a minute and try the download again.",
  limit:
    "You’ve started a lot of downloads in the last hour. Try again a little later.",
};

export default function SoftwareDetails() {
  const { slug } = useParams<{ slug: string }>();
  const [data, setData] = useState<Data | null | undefined>(undefined);
  const [shot, setShot] = useState<number | null>(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    setNotice(
      MESSAGES[
        new URLSearchParams(window.location.search).get("download") ?? ""
      ] ?? "",
    );
    fetch(`/api/software/${encodeURIComponent(slug)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then(setData)
      .catch(() => setData(null));
  }, [slug]);
  useEffect(() => {
    if (shot === null) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShot(null);
    };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [shot]);

  if (data === undefined)
    return (
      <main className="home">
        <div className="sl-wrap">
          <p className="admin-empty">
            <Loader2 className="spin" size={18} /> Loading…
          </p>
        </div>
      </main>
    );
  if (!data)
    return (
      <main className="home">
        <div className="sl-wrap">
          <div className="sl-empty">
            <strong>This software isn’t in the library</strong>
            <span>It may have been removed or renamed.</span>
            <Link className="btn primary" href="/software-library">
              Browse the library
            </Link>
          </div>
        </div>
      </main>
    );

  const { item, category, variants } = data;
  const os = [...new Set(variants.map((v) => v.os))];
  const label = (v: Option) =>
    v.label || [v.os, v.arch].filter(Boolean).join(" ");
  const files = variants.filter((v) => v.kind === "drive"),
    links = variants.filter((v) => v.kind === "external");

  return (
    <main className="home">
      <div className="sl-wrap">
        <nav className="sl-crumb" aria-label="Breadcrumb">
          <Link href="/software-library">Software Library</Link>
          {category && (
            <>
              <ChevronRight size={14} aria-hidden="true" />
              <Link href={`/software-library?cat=${category.slug}`}>
                {category.name}
              </Link>
            </>
          )}
        </nav>
        {item.status !== "published" && (
          <p className="sl-msg" style={{ marginTop: 12 }}>
            Preview: this listing is a draft and only admins can see it.
          </p>
        )}

        <div className="sl-detail">
          <article>
            <div className="sl-hero">
              <SoftwareIcon item={item} size="xl" />
              <div>
                <h1>{item.name}</h1>
                {item.shortDesc && <p>{item.shortDesc}</p>}
                <div className="sl-badges">
                  <LicenseBadge license={item.license} />
                  {item.version && (
                    <span className="sl-ver">Version {item.version}</span>
                  )}
                  {(item.verification === "Verified" ||
                    item.verification === "Official Source") && (
                    <span className="sl-ver ok">
                      <BadgeCheck size={13} aria-hidden="true" />{" "}
                      {item.verification}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {notice && (
              <p className="sl-msg" role="status" style={{ marginTop: 18 }}>
                {notice}
              </p>
            )}

            {item.screenshotCount > 0 && (
              <section className="sl-block" aria-label="Screenshots">
                <div className="sl-shots">
                  {Array.from({ length: item.screenshotCount }, (_, i) => (
                    <button
                      key={i}
                      onClick={() => setShot(i)}
                      aria-label={`Screenshot ${i + 1}`}
                    >
                      <img src={mediaUrl(item.id, i, item.updatedAt)} alt="" />
                    </button>
                  ))}
                </div>
              </section>
            )}

            {item.description && (
              <section className="sl-block">
                <h2>About</h2>
                <p className="sl-prose">{item.description}</p>
              </section>
            )}
            {item.requirements && (
              <section className="sl-block">
                <h2>System requirements</h2>
                <p className="sl-prose">{item.requirements}</p>
              </section>
            )}
            {item.installSteps && (
              <section className="sl-block">
                <h2>How to install</h2>
                <p className="sl-prose">{item.installSteps}</p>
              </section>
            )}
            {item.changelog && (
              <section className="sl-block">
                <h2>What’s new</h2>
                <p className="sl-prose">{item.changelog}</p>
              </section>
            )}
          </article>

          <aside className="sl-panel" aria-label="Download">
            <h2>{files.length ? "Download" : "Get it"}</h2>
            {!variants.length && (
              <p className="sl-note">No download is available yet.</p>
            )}
            {files.map((v) => (
              <a
                key={v.id}
                className={`sl-dl${v.available ? "" : " off"}`}
                href={`/api/downloads/${v.id}`}
                rel="nofollow"
              >
                <strong>{label(v)}</strong>
                <span>
                  {[
                    v.version && `v${v.version}`,
                    formatBytes(v.size),
                    v.filename,
                  ]
                    .filter(Boolean)
                    .join(" · ") || "File"}
                </span>
                <span className="go">
                  {data.signedIn ? (
                    <>
                      <Download size={15} aria-hidden="true" /> Download
                    </>
                  ) : (
                    <>
                      <LogIn size={15} aria-hidden="true" /> Sign in
                    </>
                  )}
                </span>
              </a>
            ))}
            {links.map((v) => (
              <a
                key={v.id}
                className="sl-dl official"
                href={`/api/downloads/${v.id}`}
                rel="nofollow noopener"
                target="_blank"
              >
                <strong>{label(v)}</strong>
                <span>From the developer’s website</span>
                <span className="go">
                  <ExternalLink size={15} aria-hidden="true" /> Official page
                </span>
              </a>
            ))}
            {!data.signedIn && files.length > 0 && (
              <p className="sl-note">
                Downloads need a free account. You’ll come back here after
                signing in.
              </p>
            )}
            {item.license === "Paid Software" && (
              <p className="sl-note">
                <ShieldAlert
                  size={13}
                  aria-hidden="true"
                  style={{ verticalAlign: "-2px" }}
                />{" "}
                Paid software: buy a license from the developer. This library
                never shares cracked or modified installers.
              </p>
            )}

            <dl className="sl-facts">
              {item.version && (
                <>
                  <dt>Latest version</dt>
                  <dd>{item.version}</dd>
                </>
              )}
              {os.length > 0 && (
                <>
                  <dt>Systems</dt>
                  <dd>{os.join(", ")}</dd>
                </>
              )}
              {files.some((v) => v.size) && (
                <>
                  <dt>File size</dt>
                  <dd>
                    {[
                      ...new Set(
                        files.map((v) => formatBytes(v.size)).filter(Boolean),
                      ),
                    ].join(" / ")}
                  </dd>
                </>
              )}
              <dt>License</dt>
              <dd>{item.license}</dd>
              <dt>Type</dt>
              <dd>{item.type}</dd>
              {item.developer && (
                <>
                  <dt>Developer</dt>
                  <dd>{item.developer}</dd>
                </>
              )}
              {item.website && (
                <>
                  <dt>Website</dt>
                  <dd>
                    <a
                      href={item.website}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {new URL(item.website).hostname.replace(/^www\./, "")}
                    </a>
                  </dd>
                </>
              )}
              <dt>Updated</dt>
              <dd>{formatDate(item.updatedAt)}</dd>
              <dt>Downloads</dt>
              <dd>{item.downloads.toLocaleString("en")}</dd>
              {item.verification !== "Not Verified" && (
                <>
                  <dt>Checked</dt>
                  <dd>
                    {item.verification}
                    {item.verifiedAt ? `, ${formatDate(item.verifiedAt)}` : ""}
                  </dd>
                </>
              )}
            </dl>
          </aside>
        </div>

        {data.related.length > 0 && (
          <section className="sl-sec">
            <h2>More in {category?.name}</h2>
            <div className="sl-grid">
              {data.related.map((r) => (
                <SoftwareCard
                  key={r.id}
                  item={{
                    ...r,
                    os: [],
                    size: null,
                    official: false,
                    options: 0,
                  }}
                  category={category?.name}
                />
              ))}
            </div>
          </section>
        )}

        {shot !== null && (
          <button
            className="sl-lightbox"
            onClick={() => setShot(null)}
            aria-label="Close screenshot"
          >
            <img
              src={mediaUrl(item.id, shot, item.updatedAt)}
              alt={`${item.name} screenshot ${shot + 1}`}
            />
          </button>
        )}
      </div>
    </main>
  );
}
