import { NextResponse } from "next/server";
import { logActivity } from "@/lib/extras";
import { runScan } from "@/lib/scan";

// Runs every night (see vercel.json). Scans this month, and last month during the first week.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`)
    return NextResponse.json({ error: "Not allowed." }, { status: 401 });
  const now = new Date(Date.now() + 6 * 3600000); // Bangladesh time
  const jobs: [number, number][] = [[now.getUTCMonth(), now.getUTCFullYear()]];
  if (now.getUTCDate() <= 7)
    jobs.push(
      now.getUTCMonth() === 0
        ? [11, now.getUTCFullYear() - 1]
        : [now.getUTCMonth() - 1, now.getUTCFullYear()],
    );
  const done: string[] = [];
  for (const [month, year] of jobs) {
    try {
      const result = await runScan(month, year, "Nightly scan");
      done.push(`${month + 1}/${year}: ${result.inspected} messages`);
    } catch (error) {
      console.error("Nightly scan failed", error);
      done.push(`${month + 1}/${year}: failed`);
    }
  }
  await logActivity(null, "Nightly auto scan", done.join(", "));
  return NextResponse.json({ done });
}
export const dynamic = "force-dynamic";
export const maxDuration = 60;
