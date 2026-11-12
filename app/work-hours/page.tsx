"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDownUp,
  Megaphone,
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  ExternalLink,
  Hash,
  Loader2,
  RefreshCw,
  Search,
  Settings2,
  X,
} from "lucide-react";
import { EMPLOYEES } from "@/lib/employees";
import AccountButton from "@/components/AccountButton";
import Charts from "@/components/Charts";
import TeamFace from "@/components/TeamFace";

const months = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const weekdays = ["Sat", "Sun", "Mon", "Tue", "Wed", "Thu", "Fri"]; // Bangladesh work week, Friday off
const avatarColors = [
  "#5865F2",
  "#3BA55C",
  "#FAA61A",
  "#ED4245",
  "#EB459E",
  "#00A8FC",
  "#9B84EE",
  "#1ABC9C",
];

type Report = {
  date: string;
  in: string;
  out: string;
  duration: string;
  note: string;
  status: "accepted" | "review";
  sourceUrl?: string;
  messageId?: string;
  fixed?: boolean;
};
type FixAction = (
  report: Report,
  action: "accept" | "reject" | "undo",
  times?: { in: string; out: string },
) => Promise<void>;
type Member = { employee: string; reports: Report[] };
type DayInfo = { minutes: number; accepted: number; review: number };
type Summary = {
  employee: string;
  reports: Report[];
  minutes: number;
  days: number;
  accepted: number;
  review: number;
  dayMap: Map<string, DayInfo>;
};
type SortKey = "hours" | "name" | "review";
type Site = {
  siteName: string;
  tagline: string;
  announcement: { show: boolean; text: string };
  developer: {
    show: boolean;
    name: string;
    role: string;
    bio: string;
    photoUrl: string;
  };
  footerText: string;
};
const DEFAULT_SITE: Site = {
  siteName: "JUST BAPPI",
  tagline: "DesignXpress work hours",
  announcement: { show: false, text: "" },
  developer: {
    show: false,
    name: "",
    role: "",
    bio: "",
    photoUrl: "/developer.jpg",
  },
  footerText: "Made by Shahadat Hossain Bappi",
};

const toMinutes = (duration: string) => {
  const match = duration.match(/(\d+)h\s*(\d+)m/);
  return match ? Number(match[1]) * 60 + Number(match[2]) : 0;
};
const formatHours = (minutes: number) =>
  `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
const to12h = (value: string) => {
  const match = value.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return value;
  const hour = Number(match[1]);
  return `${hour % 12 === 0 ? 12 : hour % 12}:${match[2]} ${hour < 12 ? "AM" : "PM"}`;
};
const formatDay = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${iso}T00:00:00Z`));
const displayName = (name: string) =>
  name === name.toUpperCase()
    ? name.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())
    : name;
const initials = (name: string) =>
  displayName(name)
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
const colorFor = (name: string) =>
  avatarColors[
    [...name].reduce((sum, c) => sum + c.charCodeAt(0), 0) % avatarColors.length
  ];
const formatSaved = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Dhaka",
  }).format(new Date(iso));
const savedStyle: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 4,
  marginLeft: 10,
  padding: "1px 8px",
  borderRadius: 99,
  background: "rgba(35,165,90,.15)",
  color: "#57d38c",
  fontSize: 12,
  fontWeight: 600,
  verticalAlign: 1,
};
const isoFor = (year: number, month: number, day: number) =>
  `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

function summarize(member: Member): Summary {
  const dayMap = new Map<string, DayInfo>();
  let minutes = 0,
    accepted = 0,
    review = 0;
  for (const r of member.reports) {
    const info = dayMap.get(r.date) ?? { minutes: 0, accepted: 0, review: 0 };
    if (r.status === "accepted") {
      const m = toMinutes(r.duration);
      info.minutes += m;
      info.accepted += 1;
      minutes += m;
      accepted += 1;
    } else {
      info.review += 1;
      review += 1;
    }
    dayMap.set(r.date, info);
  }
  const days = [...dayMap.values()].filter((d) => d.minutes > 0).length;
  return {
    employee: member.employee,
    reports: member.reports,
    minutes,
    days,
    accepted,
    review,
    dayMap,
  };
}

function useCountUp(target: number, runKey: number) {
  const [value, setValue] = useState(target);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setValue(target);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min((now - start) / 1000, 1);
      setValue(Math.round(target * (1 - Math.pow(1 - t, 3))));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, runKey]);
  return value;
}

function Select({
  label,
  value,
  onChange,
  options,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: string[];
  disabled?: boolean;
}) {
  return (
    <label className="select">
      <span className="sr-only">{label}</span>
      <select
        aria-label={label}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      >
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
      <ChevronDown size={14} aria-hidden="true" />
    </label>
  );
}

// Discord profile picture when known, initials otherwise (see components/TeamFace).
function Avatar({ name, size = 32 }: { name: string; size?: number }) {
  return <TeamFace name={name} size={size} />;
}

function DayStrip({
  summary,
  year,
  month,
  daysInMonth,
  maxMinutes,
}: {
  summary?: Summary;
  year: number;
  month: number;
  daysInMonth: number;
  maxMinutes: number;
}) {
  return (
    <div className="strip" aria-hidden="true">
      {Array.from({ length: daysInMonth }, (_, i) => {
        const iso = isoFor(year, month, i + 1);
        const info = summary?.dayMap.get(iso);
        const isFri = new Date(Date.UTC(year, month, i + 1)).getUTCDay() === 5;
        const h = info?.minutes
          ? Math.max(18, Math.round((info.minutes / maxMinutes) * 100))
          : 0;
        return (
          <span
            key={iso}
            className={`bar${isFri ? " fri" : ""}${info?.review && !info.minutes ? " rev" : ""}`}
            style={{ "--h": `${h}%`, "--i": i } as React.CSSProperties}
          />
        );
      })}
    </div>
  );
}

function FixForm({ report, onFix }: { report: Report; onFix: FixAction }) {
  const [open, setOpen] = useState(false);
  const [start, setStart] = useState(
    /^\d{1,2}:\d{2}$/.test(report.in) ? report.in.padStart(5, "0") : "",
  );
  const [end, setEnd] = useState(
    /^\d{1,2}:\d{2}$/.test(report.out) ? report.out.padStart(5, "0") : "",
  );
  const [busy, setBusy] = useState(false);
  const run = async (action: "accept" | "reject" | "undo") => {
    setBusy(true);
    try {
      await onFix(report, action, { in: start, out: end });
    } finally {
      setBusy(false);
    }
  };
  if (report.fixed)
    return (
      <span className="fix">
        <button
          className="btn ghost sm"
          disabled={busy}
          onClick={() => run("undo")}
        >
          Undo fix
        </button>
      </span>
    );
  if (report.status !== "review") return null;
  return (
    <span className="fix">
      {open ? (
        <>
          <input
            type="time"
            value={start}
            onChange={(e) => setStart(e.target.value)}
            aria-label="Office in"
          />
          <span className="arrow">to</span>
          <input
            type="time"
            value={end}
            onChange={(e) => setEnd(e.target.value)}
            aria-label="Office out"
          />
          <button
            className="btn primary sm"
            disabled={busy || !start || !end}
            onClick={() => run("accept")}
          >
            Accept
          </button>
          <button className="btn ghost sm" onClick={() => setOpen(false)}>
            Cancel
          </button>
        </>
      ) : (
        <>
          <button className="btn ghost sm" onClick={() => setOpen(true)}>
            Fix
          </button>
          <button
            className="btn ghost sm danger"
            disabled={busy}
            onClick={() => run("reject")}
          >
            Reject
          </button>
        </>
      )}
    </span>
  );
}

function Detail({
  summary,
  year,
  month,
  daysInMonth,
  onExport,
  onFix,
}: {
  summary: Summary;
  year: number;
  month: number;
  daysInMonth: number;
  onExport: () => void;
  onFix?: FixAction;
}) {
  const [filter, setFilter] = useState<"all" | "review">("all");
  const [focus, setFocus] = useState("");
  const rows =
    filter === "review"
      ? summary.reports.filter((r) => r.status === "review")
      : summary.reports;
  const maxDay = Math.max(
    1,
    ...[...summary.dayMap.values()].map((d) => d.minutes),
  );
  const blanks = (new Date(Date.UTC(year, month, 1)).getUTCDay() + 1) % 7;
  const jump = (iso: string) => {
    setFocus(iso);
    const info = summary.dayMap.get(iso);
    setFilter(info && !info.accepted ? "review" : "all");
    requestAnimationFrame(() =>
      document
        .getElementById(`r-${summary.employee}-${iso}`)
        ?.scrollIntoView({ behavior: "smooth", block: "nearest" }),
    );
  };
  const firstIndex = new Map<string, number>();
  rows.forEach((r, i) => {
    if (!firstIndex.has(r.date)) firstIndex.set(r.date, i);
  });

  return (
    <div className="detail">
      <div className="cal">
        <div className="cal-head">
          {weekdays.map((d) => (
            <span key={d} className={d === "Fri" ? "fri" : ""}>
              {d}
            </span>
          ))}
        </div>
        <div className="cal-grid">
          {Array.from({ length: blanks }, (_, i) => (
            <span key={`b${i}`} />
          ))}
          {Array.from({ length: daysInMonth }, (_, i) => {
            const iso = isoFor(year, month, i + 1);
            const info = summary.dayMap.get(iso);
            const isFri =
              new Date(Date.UTC(year, month, i + 1)).getUTCDay() === 5;
            const lv = info?.minutes
              ? Math.max(1, Math.ceil((info.minutes / maxDay) * 4))
              : 0;
            const cls = [
              "day",
              isFri ? "fri" : "",
              lv ? `lv${lv}` : "",
              info?.review ? "rev" : "",
              focus === iso ? "focus" : "",
            ]
              .filter(Boolean)
              .join(" ");
            const label = `${formatDay(iso)}: ${info ? (info.minutes ? formatHours(info.minutes) : "needs review") : "no report"}`;
            return info ? (
              <button
                key={iso}
                className={cls}
                onClick={() => jump(iso)}
                title={label}
                aria-label={label}
              >
                <b>{i + 1}</b>
                <em>
                  {info.minutes ? `${(info.minutes / 60).toFixed(1)}h` : "?"}
                </em>
              </button>
            ) : (
              <span key={iso} className={cls} title={label}>
                <b>{i + 1}</b>
              </span>
            );
          })}
        </div>
      </div>
      <div className="reports">
        <div className="reports-bar">
          <div className="tabs" role="tablist">
            <button
              role="tab"
              aria-selected={filter === "all"}
              className={filter === "all" ? "on" : ""}
              onClick={() => setFilter("all")}
            >
              All <i>{summary.reports.length}</i>
            </button>
            <button
              role="tab"
              aria-selected={filter === "review"}
              className={filter === "review" ? "on" : ""}
              onClick={() => setFilter("review")}
            >
              Needs review{" "}
              <i className={summary.review ? "warn" : ""}>{summary.review}</i>
            </button>
          </div>
          <button
            className="btn ghost sm"
            onClick={onExport}
            disabled={!summary.reports.length}
          >
            <Download size={13} />
            Download
          </button>
        </div>
        {summary.reports.some((r) => r.note.startsWith("AM/PM")) && (
          <p className="hint">
            Some reports have no AM/PM. A 7:00 start is read as 7 AM, so evening
            shifts may be off. An admin can fix the times with your Discord
            link.
          </p>
        )}
        {rows.length ? (
          <div className="list">
            {rows.map((r, i) => (
              <div
                key={`${r.date}-${i}`}
                id={
                  firstIndex.get(r.date) === i
                    ? `r-${summary.employee}-${r.date}`
                    : undefined
                }
                className={`line ${r.status}${focus === r.date ? " focus" : ""}`}
              >
                <span className="l-date">{formatDay(r.date)}</span>
                <span className="l-time">
                  {to12h(r.in)} <span className="arrow">to</span> {to12h(r.out)}
                </span>
                <span className="l-hours">
                  {r.status === "accepted" ? r.duration : <s>{r.duration}</s>}
                </span>
                <span className="l-note">
                  {r.status === "review" ? (
                    <span className="pill warn">{r.note}</span>
                  ) : r.fixed ? (
                    <span className="pill ok">{r.note}</span>
                  ) : (
                    r.note.includes("Overnight") && (
                      <span className="pill">Overnight</span>
                    )
                  )}
                  {onFix && r.messageId && <FixForm report={r} onFix={onFix} />}
                </span>
                {r.sourceUrl ? (
                  <a
                    className="l-src"
                    href={r.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`Open the Discord message for ${formatDay(r.date)}`}
                  >
                    <ExternalLink size={14} />
                  </a>
                ) : (
                  <span />
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="none">
            {filter === "review"
              ? "Nothing needs review."
              : "No reports this month."}
          </p>
        )}
      </div>
    </div>
  );
}

export default function Page() {
  const now = new Date();
  const [month, setMonth] = useState(months[now.getMonth()]);
  const [year, setYear] = useState(String(now.getFullYear()));
  const [isAdmin, setIsAdmin] = useState(false);
  const [channelId, setChannelId] = useState("");
  const [channelDraft, setChannelDraft] = useState("");
  const [savingChannel, setSavingChannel] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState("");
  const [error, setError] = useState("");
  const [members, setMembers] = useState<Member[] | null>(null);
  const [inspected, setInspected] = useState(0);
  const [complete, setComplete] = useState(true);
  const [savedAt, setSavedAt] = useState("");
  const [saveFailed, setSaveFailed] = useState(false);
  const [loadingSaved, setLoadingSaved] = useState(true);
  const [scannedFor, setScannedFor] = useState({ month: "", year: "" });
  const [scanCount, setScanCount] = useState(0);
  const [open, setOpen] = useState("");
  const [sort, setSort] = useState<SortKey>("hours");
  const [query, setQuery] = useState("");
  const [site, setSite] = useState<Site | null>(null);
  const [team, setTeam] = useState<string[]>(EMPLOYEES);
  const [reloadKey, setReloadKey] = useState(0);

  // Site text and the team list, both set by the super admin.
  useEffect(() => {
    fetch("/api/site")
      .then((r) => r.json())
      .then((d) => {
        setSite(d.site ?? DEFAULT_SITE);
        if (d.team?.length) setTeam(d.team);
      })
      .catch(() => setSite(DEFAULT_SITE));
  }, []);

  // Only admins see and change the report channel.
  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then(async (d) => {
        const admin =
          d.user?.role === "admin" || d.user?.role === "super_admin";
        setIsAdmin(admin);
        if (!admin) return;
        const settings = await fetch("/api/settings").then((r) => r.json());
        if (settings.channelId) {
          setChannelId(settings.channelId);
          setChannelDraft(settings.channelId);
        }
      })
      .catch(() => setIsAdmin(false));
  }, []);

  // Show the last saved scan for the picked month, if there is one.
  useEffect(() => {
    let cancelled = false;
    setLoadingSaved(true);
    fetch(`/api/discord/team?month=${months.indexOf(month)}&year=${year}`)
      .then((response) => response.json())
      .then((result) => {
        if (cancelled) return;
        const saved = result.saved;
        if (saved) {
          setMembers(saved.members);
          setInspected(saved.inspected);
          setComplete(saved.complete);
          setSavedAt(saved.savedAt);
          setScannedFor({ month, year });
          setScanCount((c) => c + 1);
        } else {
          setMembers(null);
          setSavedAt("");
          setScannedFor({ month: "", year: "" });
        }
        setSaveFailed(false);
      })
      .catch(() => {
        if (!cancelled) {
          setMembers(null);
          setSavedAt("");
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingSaved(false);
      });
    return () => {
      cancelled = true;
    };
  }, [month, year, channelId, reloadKey]);

  // Admins correct a report the scan couldn't read, then the saved month reloads.
  const fixReport: FixAction = async (report, action, times) => {
    const employee =
      summaries.find((s) => s.reports.includes(report))?.employee ?? open;
    try {
      const response = await fetch("/api/admin/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          month: months.indexOf(scannedFor.month),
          year: Number(scannedFor.year),
          employee,
          messageId: report.messageId,
          date: report.date,
          action,
          ...times,
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(result.error ?? "The fix couldn’t be saved.");
      setReloadKey((k) => k + 1);
    } catch (fixError) {
      setError(
        fixError instanceof Error
          ? fixError.message
          : "The fix couldn’t be saved.",
      );
    }
  };

  const scanned = members !== null;
  const calMonth = months.indexOf(scanned ? scannedFor.month : month);
  const calYear = Number(scanned ? scannedFor.year : year);
  const daysInMonth = new Date(Date.UTC(calYear, calMonth + 1, 0)).getUTCDate();

  const summaries = useMemo(() => {
    const byName = new Map(
      (members ?? []).map((m) => [m.employee, summarize(m)]),
    );
    return team.map(
      (name) => byName.get(name) ?? summarize({ employee: name, reports: [] }),
    );
  }, [members, team]);
  const maxDayMinutes = Math.max(
    60,
    ...summaries.flatMap((s) => [...s.dayMap.values()].map((d) => d.minutes)),
  );
  const teamMinutes = summaries.reduce((sum, s) => sum + s.minutes, 0);
  const reporting = summaries.filter((s) => s.reports.length).length;
  const reviewTotal = summaries.reduce((sum, s) => sum + s.review, 0);
  const shownTeam = useCountUp(teamMinutes, scanCount);

  const visible = summaries
    .filter((s) =>
      displayName(s.employee)
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
    )
    .sort((a, b) =>
      sort === "name"
        ? displayName(a.employee).localeCompare(displayName(b.employee))
        : sort === "review"
          ? b.review - a.review || b.minutes - a.minutes
          : b.minutes - a.minutes ||
            displayName(a.employee).localeCompare(displayName(b.employee)),
    );

  const scan = async () => {
    setScanning(true);
    setProgress(8);
    setStage("Connecting to Discord");
    setError("");
    const timer = window.setInterval(() => {
      setProgress((current) => {
        if (current >= 92) return current;
        const next = Math.min(current + (current < 45 ? 8 : 3), 92);
        setStage(
          next < 35
            ? "Reading message history"
            : next < 75
              ? "Finding work reports"
              : "Adding up everyone’s hours",
        );
        return next;
      });
    }, 650);
    try {
      const response = await fetch("/api/discord/team", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          month: months.indexOf(month),
          year: Number(year),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Discord scan failed");
      setMembers(result.members);
      setInspected(result.inspected);
      setComplete(result.complete !== false);
      setSavedAt(result.savedAt ?? "");
      setSaveFailed(!result.savedAt);
      setScannedFor({ month, year });
      setScanCount((c) => c + 1);
      setOpen("");
    } catch (scanError) {
      setError(
        scanError instanceof Error ? scanError.message : "Discord scan failed",
      );
    } finally {
      window.clearInterval(timer);
      setScanning(false);
    }
  };

  const saveChannel = async () => {
    const trimmed = channelDraft.trim();
    if (!/^\d{17,20}$/.test(trimmed)) {
      setError(
        "That channel ID isn’t valid. Discord channel IDs are 17 to 20 digits.",
      );
      return;
    }
    setSavingChannel(true);
    setError("");
    try {
      const response = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channelId: trimmed }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error ?? "The channel couldn’t be saved.");
      setChannelId(result.channelId);
      setSettingsOpen(false);
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "The channel couldn’t be saved.",
      );
    } finally {
      setSavingChannel(false);
    }
  };

  const download = (name: string, rows: (string | number)[][]) => {
    const csv = rows
      .map((cells) =>
        cells.map((v) => `"${String(v).replaceAll('"', '""')}"`).join(","),
      )
      .join("\r\n");
    const url = URL.createObjectURL(
      new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    URL.revokeObjectURL(url);
  };
  const exportTeam = () =>
    download(`team-hours-${scannedFor.month}-${scannedFor.year}.csv`, [
      [
        "Team member",
        "Total hours",
        "Total minutes",
        "Days with hours",
        "Accepted reports",
        "Needs review",
      ],
      ...summaries.map((s) => [
        displayName(s.employee),
        formatHours(s.minutes),
        s.minutes,
        s.days,
        s.accepted,
        s.review,
      ]),
    ]);
  const exportPerson = (s: Summary) =>
    download(
      `work-hours-${displayName(s.employee).replace(/\s+/g, "-").toLowerCase()}-${scannedFor.month}-${scannedFor.year}.csv`,
      [
        ["Date", "Office in", "Office out", "Duration", "Status", "Note"],
        ...s.reports.map((r) => [
          r.date,
          to12h(r.in),
          to12h(r.out),
          r.duration,
          r.status === "accepted" ? "Accepted" : "Needs review",
          r.note,
        ]),
      ],
    );
  const cycleSort = () =>
    setSort((s) =>
      s === "hours" ? "name" : s === "name" ? "review" : "hours",
    );

  return (
    <main className="app">
      <header className="top">
        <div className="brand">
          <img src="/logo.svg" alt="" />
          <div>
            <strong>{site?.siteName ?? "JUST BAPPI"}</strong>
            <span>{site?.tagline ?? ""}</span>
          </div>
        </div>
        <div className="top-right">
          {isAdmin && (
            <button
              className={`chan${settingsOpen ? " on" : ""}`}
              onClick={() => setSettingsOpen((o) => !o)}
              aria-expanded={settingsOpen}
              aria-controls="settings"
            >
              <Hash size={16} aria-hidden="true" />
              <span>work-reports</span>
              <small>…{channelId.slice(-4)}</small>
              <Settings2 size={15} aria-hidden="true" />
            </button>
          )}
          <AccountButton />
        </div>
      </header>

      {isAdmin && (
        <div
          className={`drawer${settingsOpen ? " on" : ""}`}
          id="settings"
          inert={!settingsOpen}
        >
          <div className="drawer-in">
            <div>
              <h2>Report channel</h2>
              <p>
                The Discord channel where the team posts daily reports. The bot
                needs View Channel and Read Message History there. Only admins
                see this, and the change applies for everyone.
              </p>
            </div>
            <div className="drawer-form">
              <label>
                <span>Channel ID</span>
                <input
                  value={channelDraft}
                  onChange={(e) => setChannelDraft(e.target.value)}
                  inputMode="numeric"
                  placeholder="1521085322648096930"
                />
              </label>
              <button
                className="btn primary"
                onClick={saveChannel}
                disabled={savingChannel}
              >
                {savingChannel && (
                  <Loader2 size={15} className="spin" aria-hidden="true" />
                )}
                Save channel
              </button>
              <button
                className="btn ghost"
                onClick={() => {
                  setChannelDraft(channelId);
                  setSettingsOpen(false);
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {site?.announcement.show && site.announcement.text && (
        <div className="announce" role="status">
          <Megaphone size={16} aria-hidden="true" />
          <span>{site.announcement.text}</span>
        </div>
      )}

      <div className="wrap">
        <section className="head">
          <div>
            <h1>Team hours</h1>
            <p>
              {loadingSaved ? (
                "Loading saved hours…"
              ) : scanned ? (
                <>
                  {scannedFor.month} {scannedFor.year}, from{" "}
                  {inspected.toLocaleString()} Discord messages
                  {savedAt && (
                    <span className="saved" style={savedStyle}>
                      <Check size={13} aria-hidden="true" /> Saved{" "}
                      {formatSaved(savedAt)}
                    </span>
                  )}
                </>
              ) : (
                `Nothing saved for ${month} ${year} yet. Scan the channel to count everyone’s hours.`
              )}
            </p>
          </div>
          <div className="controls">
            <Select
              label="Month"
              value={month}
              onChange={setMonth}
              options={months}
              disabled={scanning}
            />
            <Select
              label="Year"
              value={year}
              onChange={setYear}
              options={["2026", "2025", "2024"]}
              disabled={scanning}
            />
            <button
              className="btn primary scan"
              onClick={scan}
              disabled={scanning}
            >
              {scanning ? (
                <Loader2 className="spin" size={16} aria-hidden="true" />
              ) : (
                <RefreshCw size={16} aria-hidden="true" />
              )}
              {scanning
                ? `Scanning ${progress}%`
                : scanned
                  ? "Scan again"
                  : "Scan team"}
            </button>
          </div>
        </section>

        <div className={`progress${scanning ? " on" : ""}`} aria-live="polite">
          <span style={{ width: `${progress}%` }} />
          <p>{scanning ? stage : ""}</p>
        </div>

        {error && (
          <div className="alert" role="alert">
            <AlertTriangle size={17} aria-hidden="true" />
            <div>
              <strong>The scan didn’t finish</strong>
              <p>{error}</p>
            </div>
            <button
              className="x"
              onClick={() => setError("")}
              aria-label="Dismiss"
            >
              <X size={16} />
            </button>
          </div>
        )}
        {saveFailed && scanned && (
          <div className="note">
            This scan is showing, but it couldn’t be saved. It will be gone
            after a reload.
          </div>
        )}

        <section className="stats" aria-label="Team summary">
          <div className="stat big">
            <span>Team total</span>
            <strong>
              {scanned ? (
                <>
                  {Math.floor(shownTeam / 60)}
                  <small>h</small> {String(shownTeam % 60).padStart(2, "0")}
                  <small>m</small>
                </>
              ) : (
                "—"
              )}
            </strong>
          </div>
          <div className="stat">
            <span>Reported this month</span>
            <strong>
              {scanned ? (
                <>
                  {reporting}
                  <small> of {team.length}</small>
                </>
              ) : (
                "—"
              )}
            </strong>
          </div>
          <div className={`stat${reviewTotal ? " warn" : ""}`}>
            <span>Needs review</span>
            <strong>{scanned ? reviewTotal : "—"}</strong>
          </div>
        </section>

        {scanned && (
          <Charts
            summaries={summaries}
            year={calYear}
            month={calMonth}
            daysInMonth={daysInMonth}
          />
        )}

        <section className="team" aria-label="Team members">
          <div className="team-bar">
            <label className="search">
              <Search size={15} aria-hidden="true" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Find a team member"
                aria-label="Find a team member"
              />
            </label>
            <div className="team-actions">
              <button className="btn ghost sm" onClick={cycleSort}>
                <ArrowDownUp size={14} aria-hidden="true" /> Sort:{" "}
                {sort === "hours"
                  ? "Most hours"
                  : sort === "name"
                    ? "Name"
                    : "Needs review"}
              </button>
              <button
                className="btn ghost sm"
                onClick={exportTeam}
                disabled={!scanned}
              >
                <Download size={14} aria-hidden="true" /> Export CSV
              </button>
            </div>
          </div>

          <div className="thead" aria-hidden="true">
            <span>Member</span>
            <span className="c-strip">
              {scanned
                ? `${scannedFor.month} 1 to ${daysInMonth}`
                : "Daily hours"}
            </span>
            <span>Days</span>
            <span>Review</span>
            <span className="c-total">Total</span>
            <span />
          </div>

          <div className={`rows${scanning ? " busy" : ""}`} key={scanCount}>
            {visible.map((s) => {
              const isOpen = open === s.employee;
              const empty = scanned && !s.reports.length;
              return (
                <Fragment key={s.employee}>
                  <button
                    className={`row${isOpen ? " open" : ""}${empty ? " empty" : ""}`}
                    onClick={() => setOpen(isOpen ? "" : s.employee)}
                    aria-expanded={isOpen}
                    disabled={!scanned}
                  >
                    <span className="who">
                      <Avatar name={s.employee} />
                      <span className="name">{displayName(s.employee)}</span>
                    </span>
                    <span className="c-strip">
                      <DayStrip
                        summary={scanned ? s : undefined}
                        year={calYear}
                        month={calMonth}
                        daysInMonth={daysInMonth}
                        maxMinutes={maxDayMinutes}
                      />
                    </span>
                    <span className="num">{scanned ? s.days : "—"}</span>
                    <span className="num">
                      {scanned ? (
                        s.review ? (
                          <span className="badge">{s.review}</span>
                        ) : (
                          <span className="zero">0</span>
                        )
                      ) : (
                        "—"
                      )}
                    </span>
                    <span className="c-total">
                      {scanned ? (
                        s.minutes ? (
                          formatHours(s.minutes)
                        ) : (
                          <span className="zero">No hours</span>
                        )
                      ) : (
                        "—"
                      )}
                    </span>
                    <span className="chev">
                      {scanned && <ChevronRight size={16} aria-hidden="true" />}
                    </span>
                  </button>
                  {isOpen && (
                    <Detail
                      summary={s}
                      year={calYear}
                      month={calMonth}
                      daysInMonth={daysInMonth}
                      onExport={() => exportPerson(s)}
                      onFix={isAdmin ? fixReport : undefined}
                    />
                  )}
                </Fragment>
              );
            })}
            {!visible.length && (
              <p className="none">No team member matches “{query}”.</p>
            )}
          </div>
          {scanned && !complete && (
            <p className="limit">
              The scan stopped at {inspected.toLocaleString()} messages before
              reaching the start of {scannedFor.month}, so some early reports
              may be missing.
            </p>
          )}
        </section>
      </div>

      {site?.developer.show && (
        <section className="dev" id="developer" aria-labelledby="dev-title">
          <p className="dev-kicker">Developer</p>
          <div className="dev-card">
            <img
              src={site.developer.photoUrl || "/developer.jpg"}
              alt={site.developer.name}
              className="dev-photo"
            />
            <div className="dev-body">
              <h2 id="dev-title">{site.developer.name}</h2>
              {site.developer.role && (
                <p className="dev-role">{site.developer.role}</p>
              )}
              {site.developer.bio
                .split(/\n+/)
                .filter(Boolean)
                .map((line, i) => (
                  <p key={i}>{line}</p>
                ))}
            </div>
          </div>
        </section>
      )}

      <footer className="foot">
        <span>{site?.siteName ?? "JUST BAPPI"} v1.4</span>
        <span>{team.length} team members</span>
        {site?.footerText && (
          <span>
            {site.developer.show ? (
              <a href="#developer">{site.footerText}</a>
            ) : (
              site.footerText
            )}
          </span>
        )}
      </footer>
    </main>
  );
}
