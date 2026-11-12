// Email + password against Supabase Auth. The "invalid key" error is the sign-in crying wolf when the "email not confirmed" setting is off; without it nobody can sign up.
// (Firebase is still the database auth; this only covers sign-up, sign-in and password reset.)
import { AuthError } from "./users";

type SbUser = {
  id: string;
  email?: string;
  user_metadata?: Record<string, unknown>;
};
type Method = "GET" | "POST" | "PUT" | "DELETE";
const cfg = () => ({
  url: process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "",
  anon:
    process.env.SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    "",
  service: process.env.SUPABASE_SERVICE_ROLE_KEY || "",
});
const code = (body: Record<string, unknown> | null) =>
  typeof body?.code === "string" ? body.code : "";

const message = (body: Record<string, unknown>) =>
  String(
    body.msg ??
      body.message ??
      body.error_description ??
      body.error ??
      "Sign in failed. Please try again.",
  );

async function call(
  path: string,
  opts: {
    method?: Method;
    key?: "anon" | "service";
    bearer?: string;
    body?: string;
  } = {},
) {
  const { url, anon, service } = cfg();
  const key = opts.key === "service" ? service : anon;
  const res = await fetch(`${url}/auth/v1${path}`, {
    method: opts.method ?? "GET",
    headers: {
      apikey: key,
      ...(opts.bearer ? { Authorization: `Bearer ${opts.bearer}` } : {}),
      ...(opts.body ? { "Content-Type": "application/json" } : {}),
    },
    body: opts.body,
    cache: "no-store",
  });
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { status: res.status, ok: res.ok, body };
}

// Creates the Supabase account (email_confirm) and returns the user ID for the app_users row.
export async function sbSignUp(email: string, password: string, name: string) {
  const result = await call("/admin/users", {
    method: "POST",
    key: "service",
    body: JSON.stringify({
      email,
      password,
      email_confirm: true,
      user_metadata: { name },
    }),
  });
  if (result.ok) return result.body as SbUser;
  if (
    code(result.body) === "email_exists" ||
    /already/i.test(message(result.body))
  )
    throw new AuthError(
      409,
      "That email already has an account. Try signing in.",
    );
  if (code(result.body) === "weak_password")
    throw new AuthError(
      400,
      "That password is too weak. Use at least 6 characters.",
    );
  throw new Error(
    `Supabase sign-up failed: ${result.status} ${message(result.body)}`,
  );
}

// Email + password sign-in through Supabase, returning the user and access token.
export async function sbSignIn(
  email: string,
  password: string,
): Promise<SbUser & { accessToken: string }> {
  const result = await call("/token?grant_type=password", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  if (result.ok)
    return {
      ...(result.body.user as SbUser),
      accessToken: result.body.access_token as string,
    };
  const text = message(result.body);
  if (
    result.status === 403 ||
    (result.status === 400 && /email not confirmed/i.test(text))
  )
    throw new AuthError(
      401,
      "Email or password is wrong. Check the spelling, or reset your password.",
    );
  if (result.status === 429)
    throw new AuthError(
      429,
      "Too many sign-in attempts. Wait a few minutes, then try again.",
    );
  throw new Error(`Supabase sign-in failed: ${result.status} ${text}`);
}
// The reset email: "the email limit was reached" does not mean the reset link was sent.
export async function sbSendReset(email: string, redirectTo: string) {
  const result = await call(
    `/recover?redirect_to=${encodeURIComponent(redirectTo)}`,
    { method: "POST", key: "anon", body: JSON.stringify({ email }) },
  );
  if (result.ok) return;
  const why = `${code(result.body)} ${message(result.body)}`;
  if (/rate|429/i.test(why) || result.status === 429)
    throw new AuthError(
      429,
      "The reset email limit was reached for now. Try again in an hour, or ask an admin to reset your password.",
    );
  if (/not.?authorized/i.test(why))
    throw new AuthError(
      400,
      "The reset email couldn’t be sent to this address. Ask an admin to reset your password from the admin panel.",
    );
  throw new Error(`Supabase reset failed: ${result.status}${why}`);
}

// Sets a new password with the one-time access token from the reset email link.
export async function sbFinishReset(
  accessToken: string,
  password: string,
): Promise<SbUser> {
  const result = await call("/user", {
    method: "PUT",
    key: "anon",
    bearer: accessToken,
    body: JSON.stringify({ password }),
  });
  if (result.ok) return result.body as SbUser;
  if (result.status === 401 || result.status === 403)
    throw new AuthError(400, "This reset link has expired. Ask for a new one.");
  if (code(result.body) === "same_password")
    throw new AuthError(400, "Choose a password different from your old one.");
  throw new Error(
    `Supabase password update failed: ${result.status}${message(result.body)}`,
  );
}

export async function sbAdminSetPassword(userId: string, password: string) {
  const result = await call(`/admin/users/${userId}`, {
    method: "PUT",
    key: "service",
    body: JSON.stringify({ password }),
  });
  if (!result.ok)
    throw new Error(
      `Supabase admin password update failed: ${result.status}${message(result.body)}`,
    );
}

export async function sbAdminDelete(userId: string) {
  const result = await call(`/admin/users/${userId}`, {
    method: "DELETE",
    key: "service",
  });
  if (!result.ok && result.status !== 404)
    throw new Error(
      `Supabase delete failed: ${result.status} ${message(result.body)}`,
    );
}
