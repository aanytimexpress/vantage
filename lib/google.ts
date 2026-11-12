import { createHash, randomBytes } from "node:crypto";

// Google sign-in. Two ways, picked automatically:
// 1. Direct with Google (when GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are set). Google's screen then
//    says "continue to bappi.online", because the redirect comes back straight to this site.
// 2. Through Supabase Auth (the older way), used when those two settings are missing.
// Both use PKCE. The cookie holds "mode|verifier|state" for the callback to check.
export const GOOGLE_COOKIE = "dx_google";
const b64url = (buffer: Buffer) => buffer.toString("base64url");

export function supabaseConfig() {
  const url = (
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    ""
  ).replace(/\/$/, "");
  const anon =
    process.env.SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    "";
  return url && anon ? { url, anon } : null;
}
const directConfig = () => {
  const id = process.env.GOOGLE_CLIENT_ID,
    secret = process.env.GOOGLE_CLIENT_SECRET;
  return id && secret ? { id, secret } : null;
};
// One fixed address for Google to send people back to (it must match Google Cloud exactly).
export const siteBase = (origin: string) =>
  (process.env.GOOGLE_REDIRECT_BASE || origin).replace(/\/$/, "");
export const redirectUri = (origin: string) =>
  `${siteBase(origin)}/api/auth/google/callback`;
export const googleReady = () => Boolean(directConfig() || supabaseConfig());

export function startGoogle(origin: string) {
  const verifier = b64url(randomBytes(48));
  const challenge = b64url(createHash("sha256").update(verifier).digest());
  const state = b64url(randomBytes(18));
  const direct = directConfig();
  if (direct) {
    const params = new URLSearchParams({
      client_id: direct.id,
      redirect_uri: redirectUri(origin),
      response_type: "code",
      scope: "openid email profile",
      state,
      code_challenge: challenge,
      code_challenge_method: "S256",
      prompt: "select_account",
    });
    return {
      url: `https://accounts.google.com/o/oauth2/v2/auth?${params}`,
      cookie: `direct|${verifier}|${state}`,
    };
  }
  const sb = supabaseConfig()!;
  const params = new URLSearchParams({
    provider: "google",
    redirect_to: redirectUri(origin),
    code_challenge: challenge,
    code_challenge_method: "S256",
    scopes: "openid email profile",
  });
  return {
    url: `${sb.url}/auth/v1/authorize?${params}`,
    cookie: `supabase|${verifier}|`,
  };
}

export type GoogleProfile = {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
};
const clean = (
  email: string | undefined,
  name: string | undefined,
  picture: string | undefined,
  id: string,
): GoogleProfile => {
  const mail = email?.trim().toLowerCase();
  if (!mail) throw new Error("Google did not share an email address");
  return {
    id,
    email: mail,
    name: (name || "").trim() || mail.split("@")[0],
    avatarUrl: picture && /^https:\/\//.test(picture) ? picture : null,
  };
};

// Swaps the one-time code for the signed-in person's Google profile.
export async function finishGoogle(
  code: string,
  cookie: string,
  state: string | null,
  origin: string,
): Promise<GoogleProfile> {
  const [mode, verifier, expected] = cookie.split("|");
  if (mode === "direct") {
    const direct = directConfig();
    if (!direct) throw new Error("Google sign-in is not configured");
    if (!expected || state !== expected)
      throw new Error("Sign-in state did not match");
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      cache: "no-store",
      body: new URLSearchParams({
        code,
        client_id: direct.id,
        client_secret: direct.secret,
        redirect_uri: redirectUri(origin),
        grant_type: "authorization_code",
        code_verifier: verifier,
      }),
    });
    const token = (await tokenRes.json().catch(() => ({}))) as {
      access_token?: string;
      error?: string;
    };
    if (!tokenRes.ok || !token.access_token)
      throw new Error(
        `Google token exchange failed: ${tokenRes.status} ${token.error ?? ""}`,
      );
    const infoRes = await fetch(
      "https://openidconnect.googleapis.com/v1/userinfo",
      {
        headers: { Authorization: `Bearer ${token.access_token}` },
        cache: "no-store",
      },
    );
    const info = (await infoRes.json().catch(() => ({}))) as {
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
      picture?: string;
    };
    if (!infoRes.ok || !info.sub)
      throw new Error("Google profile could not be read");
    if (info.email_verified === false)
      throw new Error("Google email is not verified");
    return clean(info.email, info.name, info.picture, `google:${info.sub}`);
  }
  const config = supabaseConfig();
  if (!config) throw new Error("Supabase keys are not set");
  const response = await fetch(`${config.url}/auth/v1/token?grant_type=pkce`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: config.anon,
      Authorization: `Bearer ${config.anon}`,
    },
    body: JSON.stringify({ auth_code: code, code_verifier: verifier }),
    cache: "no-store",
  });
  const body = (await response.json().catch(() => ({}))) as {
    user?: {
      id: string;
      email?: string;
      user_metadata?: {
        name?: string;
        full_name?: string;
        avatar_url?: string;
        picture?: string;
      };
    };
  } & Record<string, unknown>;
  if (!response.ok || !body.user?.id)
    throw new Error(
      `Supabase code exchange failed: ${response.status} ${String(body.msg ?? body.error_description ?? body.error ?? "")}`,
    );
  const meta = body.user.user_metadata ?? {};
  return clean(
    body.user.email,
    meta.full_name || meta.name,
    meta.avatar_url || meta.picture,
    body.user.id,
  );
}
