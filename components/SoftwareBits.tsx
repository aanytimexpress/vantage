"use client";

import Link from "next/link";
import {
  CalendarDays,
  Download,
  ExternalLink,
  HardDrive,
  Star,
} from "lucide-react";

export type Card = {
  id: number;
  slug: string;
  name: string;
  shortDesc: string;
  categoryId: number | null;
  type: string;
  version: string;
  license: string;
  hasIcon: boolean;
  featured: boolean;
  downloads: number;
  updatedAt: string;
  os: string[];
  size: number | null;
  official: boolean;
  options: number;
};
export type Cat = {
  id: number;
  slug: string;
  name: string;
  description: string;
  icon: string;
  count?: number;
};

export const formatBytes = (n: number | null | undefined) => {
  if (!n) return "";
  const u = ["B", "KB", "MB", "GB"];
  let i = 0,
    v = n;
  while (v >= 1024 && i < u.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v >= 100 || i === 0 ? Math.round(v) : v.toFixed(1)} ${u[i]}`;
};
export const formatDate = (iso: string | null | undefined) =>
  iso
    ? new Date(iso).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "";
export const mediaUrl = (id: number, n: "icon" | number, version: string) =>
  `/api/software/media?id=${id}&n=${n}&v=${encodeURIComponent(version)}`;

export function SoftwareIcon({
  item,
  size = "",
}: {
  item: { id: number; name: string; hasIcon: boolean; updatedAt: string };
  size?: "" | "xl";
}) {
  return (
    <span className={`sl-icon${size ? ` ${size}` : ""}`} aria-hidden="true">
      {item.hasIcon ? (
        <img
          src={mediaUrl(item.id, "icon", item.updatedAt)}
          alt=""
          loading="lazy"
        />
      ) : (
        item.name.trim().charAt(0).toUpperCase()
      )}
    </span>
  );
}

// Licence colour tells people what they'll get: green = free to download here, blue = limited free use, amber = paid / official link.
export function LicenseBadge({ license }: { license: string }) {
  const tone =
    license === "Open Source"
      ? "open"
      : license === "Freeware" || license === "Free for Commercial Use"
        ? "free"
        : license === "Free for Personal Use" || license === "Trial Version"
          ? "limited"
          : "paid";
  return <span className={`sl-lic ${tone}`}>{license}</span>;
}

export function SoftwareCard({
  item,
  category,
}: {
  item: Card;
  category?: string;
}) {
  return (
    <Link
      href={`/software-library/${item.slug}`}
      className="sl-card"
      aria-label={`${item.name}: view details`}
    >
      {item.featured && (
        <span className="sl-star">
          <Star size={11} aria-hidden="true" /> Featured
        </span>
      )}
      <div className="sl-card-top">
        <SoftwareIcon item={item} />
        <div style={{ minWidth: 0 }}>
          <h3>{item.name}</h3>
          <p>
            {[category, item.version && `v${item.version}`]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
      </div>
      <p>{item.shortDesc || "No description yet."}</p>
      <div style={{ display: "grid", gap: 10 }}>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 6,
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <LicenseBadge license={item.license} />
          {item.os.length > 0 && (
            <span className="sl-os">
              {item.os.slice(0, 3).map((o) => (
                <i key={o}>{o}</i>
              ))}
              {item.os.length > 3 && <i>+{item.os.length - 3}</i>}
            </span>
          )}
        </div>
        <div className="sl-meta">
          {item.official ? (
            <span>
              <ExternalLink size={13} aria-hidden="true" /> Official link
            </span>
          ) : item.size ? (
            <span>
              <HardDrive size={13} aria-hidden="true" />{" "}
              {formatBytes(item.size)}
            </span>
          ) : null}
          <span>
            <CalendarDays size={13} aria-hidden="true" />{" "}
            {formatDate(item.updatedAt)}
          </span>
          <span>
            <Download size={13} aria-hidden="true" />{" "}
            {item.downloads.toLocaleString("en")}
          </span>
        </div>
      </div>
    </Link>
  );
}
