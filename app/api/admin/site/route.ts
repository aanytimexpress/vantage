import { NextResponse } from "next/server";
import { logActivity } from "@/lib/extras";
import { currentUser } from "@/lib/session";
import { cleanSite, getSite, setSite, type SiteConfig } from "@/lib/site";

// Site text and switches. Only the super admin can change them.
export async function GET() {
  const me = await currentUser();
  if (me?.role !== "super_admin")
    return NextResponse.json(
      { error: "Only the super admin can do this." },
      { status: 403 },
    );
  return NextResponse.json({ site: await getSite() });
}

export async function PUT(request: Request) {
  const me = await currentUser();
  if (me?.role !== "super_admin")
    return NextResponse.json(
      { error: "Only the super admin can do this." },
      { status: 403 },
    );
  const body = (await request.json().catch(() => ({}))) as {
    site?: Partial<SiteConfig>;
  };
  const site = cleanSite(body.site ?? {});
  try {
    await setSite(site);
    await logActivity(me, "Changed site content", site.siteName);
    return NextResponse.json({ site });
  } catch (error) {
    console.error("Saving site settings failed", error);
    return NextResponse.json(
      { error: "The settings couldn’t be saved." },
      { status: 500 },
    );
  }
}
export const dynamic = "force-dynamic";
