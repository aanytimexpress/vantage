import { NextResponse } from "next/server";
import { getProfileExtras } from "@/lib/extras";
import { savedScan } from "@/lib/scan";
import { currentUser } from "@/lib/session";
import { getRoster } from "@/lib/site";

const norm = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

// The signed-in person's own hours for a month, from the saved scan.
export async function GET(request: Request) {
  const me = await currentUser();
  if (!me)
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const params = new URL(request.url).searchParams;
  const month = Number(params.get("month")),
    year = Number(params.get("year"));
  if (
    !Number.isInteger(month) ||
    month < 0 ||
    month > 11 ||
    !Number.isInteger(year)
  )
    return NextResponse.json(
      { error: "Pick a month and year." },
      { status: 400 },
    );
  const [{ memberName }, roster] = await Promise.all([
    getProfileExtras(me.id),
    getRoster(),
  ]);
  const member =
    roster.find((entry) =>
      memberName
        ? entry.name === memberName
        : norm(entry.name) === norm(me.name),
    )?.name ?? null;
  if (!member)
    return NextResponse.json({
      member: null,
      team: roster.map((entry) => entry.name),
    });
  const saved = await savedScan(month, year);
  const reports =
    (
      saved?.members as { employee: string; reports: unknown[] }[] | undefined
    )?.find((m) => m.employee === member)?.reports ?? [];
  return NextResponse.json({
    member,
    scanned: Boolean(saved),
    savedAt: saved?.savedAt ?? null,
    reports,
  });
}
export const dynamic = "force-dynamic";
