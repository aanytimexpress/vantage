"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  ChevronDown,
  Download,
  FileBarChart,
  Loader2,
  Printer,
} from "lucide-react";
import TeamFace from "@/components/TeamFace";
import { track } from "@/lib/track";
import "../../tools/tools.css";

type Report = { date: string; duration: string; status: "accepted" | "review" };
type Member = { employee: string; reports: Report[] };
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
const toMin = (d: string) => {
  const m = d.match(/(\d+)h\s*(\d+)m/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : 0;
};
const hrs = (m: number) =>
  `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}m`;
const pretty = (n: string) =>
  n === n.toUpperCase()
    ? n.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())
    : n;

// Printable monthly team report, built from the saved Discord scan. Admins only.
export default function MonthlyReports() {
  const now = new Date();
  const [role, setRole] = useState<string | null | undefined>(undefined);
  const [month, setMonth] = useState(now.getMonth());
  const [year, setYear] = useState(now.getFullYear());
  const [data, setData] = useState<
    { members: Member[]; savedAt: string; inspected: number } | null | undefined
  >(undefined);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => setRole(d.user?.role ?? null))
      .catch(() => setRole(null));
    track("monthly-reports", "open");
  }, []);
  useEffect(() => {
    setData(undefined);
    fetch(`/api/discord/team?month=${month}&year=${year}`)
      .then((r) => r.json())
      .then((d) => setData(d.saved ?? null))
      .catch(() => setData(null));
  }, [month, year]);

  const rows = useMemo(
    () =>
      (data?.members ?? [])
        .map((m) => {
          const ok = m.reports.filter((r) => r.status === "accepted");
          const minutes = ok.reduce((s, r) => s + toMin(r.duration), 0);
          const days = new Set(ok.map((r) => r.date)).size;
          return {
            employee: m.employee,
            name: pretty(m.employee),
            minutes,
            days,
            avg: days ? Math.round(minutes / days) : 0,
            review: m.reports.length - ok.length,
          };
        })
        .sort((a, b) => b.minutes - a.minutes),
    [data],
  );
  const total = rows.reduce((s, r) => s + r.minutes, 0);
  const reported = rows.filter((r) => r.minutes > 0).length;
  const top = Math.max(1, ...rows.map((r) => r.minutes));

  const csv = () => {
    const lines = [
      [
        "Rank",
        "Team member",
        "Total hours",
        "Total minutes",
        "Days worked",
        "Average per day",
        "Needs review",
      ],
      ...rows.map((r, i) => [
        i + 1,
        r.name,
        hrs(r.minutes),
        r.minutes,
        r.days,
        hrs(r.avg),
        r.review,
      ]),
    ];
    const text = lines
      .map((l) =>
        l.map((v) => `"${String(v).replaceAll('"', '""')}"`).join(","),
      )
      .join("\r\n");
    const url = URL.createObjectURL(
      new Blob(["\uFEFF" + text], { type: "text/csv;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `BAPPI-Monthly-Report-${months[month]}-${year}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    track("monthly-reports", "complete", rows.length);
  };
  const print = () => {
    track("monthly-reports", "complete", rows.length);
    window.print();
  };

  if (role === undefined)
    return (
      <main className="home">
        <div className="home-wrap">
          <p className="admin-empty">
            <Loader2 className="spin" size={18} /> Loading…
          </p>
        </div>
      </main>
    );
  if (role !== "admin" && role !== "super_admin")
    return (
      <main className="home">
        <div className="home-wrap">
          <div className="admin-gate">
            <h1>Admins only</h1>
            <p>
              Monthly reports are for admins. You can see your own hours in My
              hours.
            </p>
            <Link className="btn primary" href="/my-hours">
              Go to My hours
            </Link>
          </div>
        </div>
      </main>
    );

  return (
    <main className="home">
      <div className="home-wrap tool-page mr">
        <section className="head">
          <div>
            <p className="crumb">Work Management</p>
            <h1>
              <FileBarChart size={26} aria-hidden="true" /> Monthly Report
            </h1>
            <p>
              {months[month]} {year} · DesignXpress team hours from Discord
              reports
              {data?.savedAt
                ? ` · scanned ${new Date(data.savedAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Dhaka" })}`
                : ""}
            </p>
          </div>
          <div className="controls mr-noprint">
            <label className="select">
              <select
                aria-label="Month"
                value={month}
                onChange={(e) => setMonth(Number(e.target.value))}
              >
                {months.map((m, i) => (
                  <option key={m} value={i}>
                    {m}
                  </option>
                ))}
              </select>
              <ChevronDown size={14} aria-hidden="true" />
            </label>
            <label className="select">
              <select
                aria-label="Year"
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
              >
                {[2026, 2025, 2024].map((y) => (
                  <option key={y}>{y}</option>
                ))}
              </select>
              <ChevronDown size={14} aria-hidden="true" />
            </label>
            <button className="btn ghost" onClick={csv} disabled={!rows.length}>
              <Download size={15} aria-hidden="true" /> CSV
            </button>
            <button
              className="btn primary"
              onClick={print}
              disabled={!rows.length}
            >
              <Printer size={15} aria-hidden="true" /> Print / PDF
            </button>
          </div>
        </section>

        {data === undefined ? (
          <div className="skel-grid">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className="skel" />
            ))}
          </div>
        ) : !data ? (
          <div className="adm-box">
            <h2>
              {months[month]} {year} hasn’t been scanned yet
            </h2>
            <p className="adm-hint">
              Open Team hours and scan this month, or wait for tonight’s
              automatic scan.
            </p>
            <div className="adm-actions" style={{ marginTop: 12 }}>
              <Link className="btn primary" href="/work-hours">
                Open Team hours
              </Link>
            </div>
          </div>
        ) : (
          <>
            <section className="adm-cards">
              <div className="stat">
                <span>Team total</span>
                <strong>{hrs(total)}</strong>
              </div>
              <div className="stat">
                <span>Reported</span>
                <strong>
                  {reported} of {rows.length}
                </strong>
              </div>
              <div className="stat">
                <span>Average per person</span>
                <strong>
                  {hrs(reported ? Math.round(total / reported) : 0)}
                </strong>
              </div>
              <div className="stat">
                <span>Needs review</span>
                <strong>{rows.reduce((s, r) => s + r.review, 0)}</strong>
              </div>
            </section>
            <section className="team">
              <div className="admin-table-wrap">
                <table className="admin-table mr-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Team member</th>
                      <th>Total hours</th>
                      <th className="mr-bar-col">Share</th>
                      <th>Days</th>
                      <th>Avg / day</th>
                      <th>Review</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, i) => (
                      <tr key={r.name}>
                        <td className="muted">{i + 1}</td>
                        <td className="strong">
                          <span
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 8,
                            }}
                          >
                            <TeamFace name={r.employee} size={24} />
                            {r.name}
                          </span>
                        </td>
                        <td>
                          {r.minutes ? (
                            hrs(r.minutes)
                          ) : (
                            <span className="muted">No hours</span>
                          )}
                        </td>
                        <td className="mr-bar-col">
                          <span className="mr-bar">
                            <span
                              style={{ width: `${(r.minutes / top) * 100}%` }}
                            />
                          </span>
                        </td>
                        <td>{r.days}</td>
                        <td>{r.avg ? hrs(r.avg) : "—"}</td>
                        <td>{r.review || <span className="muted">0</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td />
                      <td className="strong">Team total</td>
                      <td className="strong">{hrs(total)}</td>
                      <td className="mr-bar-col" />
                      <td>{rows.reduce((s, r) => s + r.days, 0)}</td>
                      <td>{rows.reduce((s, r) => s + r.review, 0)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </section>
            <p className="adm-hint mr-foot">
              Generated by BAPPI.ONLINE on{" "}
              {new Date().toLocaleDateString("en-GB", {
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
              . Only accepted reports are counted; reports that need review are
              listed separately.
            </p>
          </>
        )}
      </div>
    </main>
  );
}
