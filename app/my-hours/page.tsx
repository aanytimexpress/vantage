"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarX2,
  ChevronDown,
  Clock3,
  ExternalLink,
} from "lucide-react";
import AccountButton from "@/components/AccountButton";
import TeamFace from "@/components/TeamFace";

type Report = {
  date: string;
  in: string;
  out: string;
  duration: string;
  note: string;
  status: "accepted" | "review";
  sourceUrl?: string;
  fixed?: boolean;
};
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
const toMinutes = (d: string) => {
  const m = d.match(/(\d+)h\s*(\d+)m/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : 0;
};
const hours = (minutes: number) =>
  `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
const to12h = (v: string) => {
  const m = v.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return v;
  const h = Number(m[1]);
  return `${h % 12 === 0 ? 12 : h % 12}:${m[2]} ${h < 12 ? "AM" : "PM"}`;
};
const day = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${iso}T00:00:00Z`));

export default function MyHoursPage() {
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth());
  const [year, setYear] = useState(now.getFullYear());
  const [data, setData] = useState<
    | {
        member: string | null;
        scanned?: boolean;
        savedAt?: string | null;
        reports?: Report[];
      }
    | null
    | undefined
  >(undefined);
  const [signedOut, setSignedOut] = useState(false);

  useEffect(() => {
    setData(undefined);
    fetch(`/api/my-hours?month=${month}&year=${year}`)
      .then(async (r) => {
        if (r.status === 401) {
          setSignedOut(true);
          setData(null);
          return;
        }
        setData(await r.json());
      })
      .catch(() => setData(null));
  }, [month, year]);

  const reports = useMemo(() => data?.reports ?? [], [data]);
  const accepted = reports.filter((r) => r.status === "accepted");
  const minutes = accepted.reduce((sum, r) => sum + toMinutes(r.duration), 0);
  const workedDays = new Set(accepted.map((r) => r.date));
  const review = reports.filter((r) => r.status === "review");
  const missing = useMemo(() => {
    const last =
      year === now.getFullYear() && month === now.getMonth()
        ? now.getDate() - 1
        : new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const out: string[] = [];
    for (let d = 1; d <= last; d += 1) {
      const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      if (
        new Date(Date.UTC(year, month, d)).getUTCDay() !== 5 &&
        !reports.some((r) => r.date === iso)
      )
        out.push(iso);
    }
    return out;
  }, [reports, month, year]); // eslint-disable-line react-hooks/exhaustive-deps
  const average = workedDays.size ? Math.round(minutes / workedDays.size) : 0;

  return (
    <main className="app">
      <header className="top">
        <Link href="/" className="brand admin-brand">
          <ArrowLeft size={16} aria-hidden="true" />
          <div>
            <strong>My hours</strong>
            <span>Back to team hours</span>
          </div>
        </Link>
        <div className="top-right">
          <AccountButton />
        </div>
      </header>
      <div className="wrap my">
        {signedOut ? (
          <div className="admin-gate">
            <h1>Sign in first</h1>
            <p>Sign in to see your own hours.</p>
            <Link className="btn primary" href="/login">
              Sign in
            </Link>
          </div>
        ) : (
          <>
            <section className="head">
              <div>
                <h1 style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  {data?.member && <TeamFace name={data.member} size={40} />}My
                  hours
                </h1>
                <p>
                  {data?.member ? (
                    <>
                      Your reports as <strong>{data.member}</strong>
                      {data.savedAt
                        ? `, from the scan saved ${new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Dhaka" }).format(new Date(data.savedAt))}`
                        : ""}
                      .
                    </>
                  ) : (
                    "Your own office hours for the month."
                  )}
                </p>
              </div>
              <div className="controls">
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
              </div>
            </section>

            {data === undefined ? (
              <div className="skel-grid" aria-label="Loading">
                {[0, 1, 2, 3].map((i) => (
                  <span key={i} className="skel" />
                ))}
              </div>
            ) : !data ? (
              <div className="alert" role="alert">
                <AlertTriangle size={17} />
                <div>
                  <strong>Couldn’t load your hours</strong>
                  <p>Try again in a minute.</p>
                </div>
              </div>
            ) : !data.member ? (
              <div className="adm-box">
                <h2>Your account isn’t linked to the team yet</h2>
                <p className="adm-hint">
                  Your name doesn’t match anyone on the team list. Ask the super
                  admin to link your account to your team name from Admin panel
                  → Accounts.
                </p>
              </div>
            ) : !data.scanned ? (
              <div className="adm-box">
                <h2>
                  {months[month]} {year} hasn’t been scanned yet
                </h2>
                <p className="adm-hint">
                  Hours show up after the month is scanned from Discord. It runs
                  by itself every night, or an admin can scan it from the home
                  page.
                </p>
              </div>
            ) : (
              <>
                <section className="adm-cards">
                  <div className="stat my-big">
                    <span>Total hours</span>
                    <strong>{hours(minutes)}</strong>
                  </div>
                  <div className="stat">
                    <span>Days worked</span>
                    <strong>{workedDays.size}</strong>
                  </div>
                  <div className="stat">
                    <span>Average a day</span>
                    <strong>{hours(average)}</strong>
                  </div>
                  <div className={`stat${review.length ? " warn" : ""}`}>
                    <span>Needs review</span>
                    <strong>{review.length}</strong>
                  </div>
                </section>

                {review.length > 0 && (
                  <div className="note">
                    {review.length === 1
                      ? "One report"
                      : `${review.length} reports`}{" "}
                    couldn’t be read. An admin can fix{" "}
                    {review.length === 1 ? "it" : "them"}, or post a clearer
                    report in Discord.
                  </div>
                )}

                <section className="adm-box">
                  <h2>
                    <Clock3 size={17} aria-hidden="true" /> Reports
                  </h2>
                  {reports.length ? (
                    <div className="list">
                      {reports.map((r, i) => (
                        <div
                          key={`${r.date}-${i}`}
                          className={`line ${r.status}`}
                        >
                          <span className="l-date">{day(r.date)}</span>
                          <span className="l-time">
                            {to12h(r.in)} <span className="arrow">to</span>{" "}
                            {to12h(r.out)}
                          </span>
                          <span className="l-hours">
                            {r.status === "accepted" ? (
                              r.duration
                            ) : (
                              <s>{r.duration}</s>
                            )}
                          </span>
                          <span className="l-note">
                            {r.status === "review" ? (
                              <span className="pill warn">{r.note}</span>
                            ) : r.fixed ? (
                              <span className="pill ok">{r.note}</span>
                            ) : null}
                          </span>
                          {r.sourceUrl ? (
                            <a
                              className="l-src"
                              href={r.sourceUrl}
                              target="_blank"
                              rel="noreferrer"
                              aria-label={`Open the Discord message for ${day(r.date)}`}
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
                      No reports found for {months[month]}.
                    </p>
                  )}
                </section>

                {missing.length > 0 && (
                  <section className="adm-box">
                    <h2>
                      <CalendarX2 size={17} aria-hidden="true" /> Days with no
                      report
                    </h2>
                    <p className="adm-hint">
                      Working days (not Friday) with no report found. Holidays
                      and leave also show here.
                    </p>
                    <div className="miss">
                      {missing.map((iso) => (
                        <span key={iso}>{day(iso)}</span>
                      ))}
                    </div>
                  </section>
                )}
              </>
            )}
          </>
        )}
      </div>
    </main>
  );
}
