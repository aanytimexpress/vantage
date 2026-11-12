import { NextResponse } from "next/server";
import { getPhotos } from "@/lib/team-photos";

// Team member photo links for every page that shows the team (signed-in people only, see proxy.ts).
export async function GET() {
  const photos = await getPhotos();
  return NextResponse.json(
    {
      photos: Object.fromEntries(
        Object.entries(photos).map(([k, p]) => [k, p.url]),
      ),
    },
    { headers: { "Cache-Control": "private, max-age=300" } },
  );
}
export const dynamic = "force-dynamic";
