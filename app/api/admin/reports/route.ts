import { NextResponse } from "next/server";
import { logActivity, removeFix, saveFix } from "@/lib/extras";
import { currentUser, isAdmin } from "@/lib/session";
import { getChannelId } from "@/lib/settings";

const MONTHS = [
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
const time = (value: unknown) =>
  typeof value === "string" && /^([01]?\d|2[0-3]):[0-5]\d$/.test(value)
    ? value.padStart(5, "0")
    : null;

// Admins fix a report the scan couldn't read: accept it with the right times, reject it, or undo.
export async function POST(request: Request) {
  const me = await currentUser();
  if (!me || !isAdmin(me.role))
    return NextResponse.json({ error: "Admins only." }, { status: 403 });
  const body = (await request.json().catch(() => ({}))) as {
    month?: number;
    year?: number;
    employee?: string;
    messageId?: string;
    date?: string;
    action?: string;
    in?: string;
    out?: string;
  };
  const { month, year, employee, messageId, action } = body;
  if (
    !Number.isInteger(month) ||
    !Number.isInteger(year) ||
    !employee ||
    !messageId ||
    !["accept", "reject", "undo"].includes(action ?? "")
  )
    return NextResponse.json(
      { error: "Something is missing." },
      { status: 400 },
    );
  const channelId = await getChannelId();
  const label = `${employee}, ${body.date ?? ""} (${MONTHS[month!]} ${year})`;
  if (action === "undo") {
    await removeFix(channelId, year!, month!, employee, messageId);
    await logActivity(me, "Undid a report fix", label);
    return NextResponse.json({ ok: true });
  }
  const start = time(body.in),
    end = time(body.out);
  if (action === "accept" && (!start || !end || start === end))
    return NextResponse.json(
      { error: "Enter the office in and out times." },
      { status: 400 },
    );
  await saveFix(channelId, year!, month!, {
    employee,
    messageId,
    status: action === "accept" ? "accepted" : "rejected",
    in: start,
    out: end,
    by: me.name,
  });
  await logActivity(
    me,
    action === "accept" ? "Fixed a report" : "Rejected a report",
    action === "accept" ? `${label}: ${start} to ${end}` : label,
  );
  return NextResponse.json({ ok: true });
}
export const dynamic = "force-dynamic";
