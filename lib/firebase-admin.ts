import { createSign } from "node:crypto";

// Server-side Firebase access with a service account (FIREBASE_SERVICE_ACCOUNT = the JSON key file).
// Used only to create verification / password-reset links, so the site can send its own branded emails
// instead of Firebase's plain ones. No extra package: the token request is signed with node:crypto.
type ServiceAccount = {
  project_id: string;
  client_email: string;
  private_key: string;
};
function account(): ServiceAccount | null {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) return null;
  try {
    const parsed = JSON.parse(
      raw.trim().startsWith("{")
        ? raw
        : Buffer.from(raw, "base64").toString("utf8"),
    ) as ServiceAccount;
    return parsed.client_email && parsed.private_key && parsed.project_id
      ? { ...parsed, private_key: parsed.private_key.replace(/\\n/g, "\n") }
      : null;
  } catch {
    return null;
  }
}
export const adminReady = () => Boolean(account());

let cached: { token: string; exp: number } | null = null;
async function accessToken() {
  if (cached && cached.exp > Date.now()) return cached.token;
  const sa = account();
  if (!sa) throw new Error("FIREBASE_SERVICE_ACCOUNT is not set.");
  const b64 = (v: object | string) =>
    Buffer.from(typeof v === "string" ? v : JSON.stringify(v)).toString(
      "base64url",
    );
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/cloud-platform https://www.googleapis.com/auth/identitytoolkit", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 })}`;
  const signature = createSign("RSA-SHA256")
    .update(unsigned)
    .sign(sa.private_key)
    .toString("base64url");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    cache: "no-store",
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${unsigned}.${signature}`,
    }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    expires_in?: number;
    error_description?: string;
  };
  if (!res.ok || !data.access_token)
    throw new Error(
      `Firebase service account was rejected: ${data.error_description ?? res.status}`,
    );
  cached = {
    token: data.access_token,
    exp: Date.now() + ((data.expires_in ?? 3600) - 120) * 1000,
  };
  return cached.token;
}

// Creates a one-time code for verifying an email or resetting a password, without Firebase sending anything.
export async function createActionCode(
  requestType: "VERIFY_EMAIL" | "PASSWORD_RESET",
  email: string,
) {
  const sa = account()!;
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/projects/${sa.project_id}/accounts:sendOobCode`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${await accessToken()}`,
      },
      cache: "no-store",
      body: JSON.stringify({ requestType, email, returnOobLink: true }),
    },
  );
  const data = (await res.json().catch(() => ({}))) as {
    oobLink?: string;
    error?: { message?: string };
  };
  if (!res.ok || !data.oobLink) {
    if (/EMAIL_NOT_FOUND/.test(data.error?.message ?? "")) return null;
    throw new Error(
      `Firebase could not create the link: ${data.error?.message ?? res.status}`,
    );
  }
  return new URL(data.oobLink).searchParams.get("oobCode");
}
