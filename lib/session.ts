import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { findUserById, type Role, type User } from "./users";

const COOKIE = "dx_session";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days

function secret() {
  const value = process.env.AUTH_SECRET;
  if (!value || value.length < 32) throw new Error("AUTH_SECRET is not set");
  return value;
}
const sign = (payload: string) =>
  createHmac("sha256", secret()).update(payload).digest("base64url");

export async function startSession(user: User) {
  const payload = Buffer.from(
    JSON.stringify({ uid: user.id, exp: Date.now() + MAX_AGE * 1000 }),
  ).toString("base64url");
  const jar = await cookies();
  jar.set(COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function endSession() {
  const jar = await cookies();
  jar.delete(COOKIE);
}

// The signed-in user, read fresh from the database so role changes and blocks apply at once.
export async function currentUser(): Promise<User | null> {
  const jar = await cookies();
  const raw = jar.get(COOKIE)?.value;
  if (!raw) return null;
  const [payload, signature] = raw.split(".");
  if (!payload || !signature) return null;
  try {
    const expected = Buffer.from(sign(payload));
    const given = Buffer.from(signature);
    if (expected.length !== given.length || !timingSafeEqual(expected, given))
      return null;
    const { uid, exp } = JSON.parse(
      Buffer.from(payload, "base64url").toString(),
    ) as { uid: number; exp: number };
    if (!uid || exp < Date.now()) return null;
    const user = await findUserById(uid);
    return user && user.status === "active" ? user : null;
  } catch {
    return null;
  }
}

export const isAdmin = (role?: Role) =>
  role === "admin" || role === "super_admin";
