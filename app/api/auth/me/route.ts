import { NextResponse } from "next/server";
import { getProfileExtras } from "@/lib/extras";
import { currentUser } from "@/lib/session";

export async function GET() {
  const user = await currentUser().catch(() => null);
  if (!user) return NextResponse.json({ user: null });
  const extras = await getProfileExtras(user.id).catch(() => ({
    avatarUrl: null,
    memberName: null,
  }));
  return NextResponse.json({ user: { ...user, ...extras } });
}
export const dynamic = "force-dynamic";
