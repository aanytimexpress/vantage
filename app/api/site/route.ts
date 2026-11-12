import { NextResponse } from "next/server";
import { getRoster, getSite } from "@/lib/site";

// Public: what the home page shows (site text and the team list).
export async function GET() {
  const [site, roster] = await Promise.all([getSite(), getRoster()]);
  return NextResponse.json({ site, team: roster.map((entry) => entry.name) });
}
export const dynamic = "force-dynamic";
