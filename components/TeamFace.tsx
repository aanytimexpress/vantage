"use client";

import { useEffect, useState } from "react";

// A team member's face: their Discord profile picture when we know it, otherwise their initials.
// Photos are loaded once per page and shared by every TeamFace on it.
const COLORS = [
  "#5865F2",
  "#3BA55C",
  "#FAA61A",
  "#ED4245",
  "#EB459E",
  "#00A8FC",
  "#9B84EE",
  "#1ABC9C",
];
export const teamKey = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
const pretty = (name: string) =>
  name === name.toUpperCase()
    ? name.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())
    : name;
const initials = (name: string) =>
  pretty(name)
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
const color = (name: string) =>
  COLORS[
    [...name].reduce((sum, c) => sum + c.charCodeAt(0), 0) % COLORS.length
  ];

let shared: Promise<Record<string, string>> | null = null;
const listeners = new Set<() => void>();
export function reloadTeamPhotos() {
  shared = null;
  listeners.forEach((fn) => fn());
}
export function useTeamPhotos() {
  const [photos, setPhotos] = useState<Record<string, string>>({});
  useEffect(() => {
    let live = true;
    const load = () => {
      shared ??= fetch("/api/team-photos", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : { photos: {} }))
        .then((d) => d.photos ?? {})
        .catch(() => ({}));
      shared.then((p) => {
        if (live) setPhotos(p);
      });
    };
    load();
    listeners.add(load);
    return () => {
      live = false;
      listeners.delete(load);
    };
  }, []);
  return photos;
}

export default function TeamFace({
  name,
  size = 32,
}: {
  name: string;
  size?: number;
}) {
  const photos = useTeamPhotos();
  const [broken, setBroken] = useState("");
  const url = photos[teamKey(name)];
  const style = { width: size, height: size, flex: "none" as const };
  if (url && broken !== url)
    return (
      <img
        className="avatar"
        src={url}
        alt=""
        width={size}
        height={size}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setBroken(url)}
        style={{ ...style, objectFit: "cover" }}
      />
    );
  return (
    <span
      className="avatar"
      style={{ ...style, background: color(name), fontSize: size * 0.38 }}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  );
}
