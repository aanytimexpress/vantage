"use client";

// Sends a tool usage event. Never includes file names or contents.
export function visitorId() {
  try {
    let id = localStorage.getItem("jb-guest");
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem("jb-guest", id);
    }
    return id;
  } catch {
    return "";
  }
}
export function track(
  tool: string,
  kind: "open" | "complete" | "fail",
  items = 0,
) {
  const body = JSON.stringify({ tool, kind, items, visitorId: visitorId() });
  try {
    if (navigator.sendBeacon)
      navigator.sendBeacon(
        "/api/events",
        new Blob([body], { type: "application/json" }),
      );
    else
      fetch("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        keepalive: true,
      });
  } catch {}
}
