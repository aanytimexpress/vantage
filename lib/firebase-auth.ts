// Email + password accounts through Firebase Authentication (REST API, no extra package).
// Firebase stores the password and sends the verification and reset emails; this site only
// lets someone in after Firebase confirms their email is verified. Needs FIREBASE_API_KEY
// (the Web API key from Firebase → Project settings), with Email/Password turned on in Firebase.
import { adminReady, createActionCode } from "./firebase-admin";
import { brandMailReady, sendBrandMail } from "./brand-mail";

const API = "https://identitytoolkit.googleapis.com/v1/accounts";
const apiKey = () =>
  process.env.FIREBASE_API_KEY ||
  process.env.NEXT_PUBLIC_FIREBASE_API_KEY ||
  "";
export const firebaseReady = () => Boolean(apiKey());

export class FirebaseError extends Error {
  constructor(
    public status: number,
    message: string,
    public code = "",
  ) {
    super(message);
  }
}

const MESSAGES: Record<string, [number, string]> = {
  EMAIL_EXISTS: [
    409,
    "An account with this email already exists. Sign in, or use “Forgot password”.",
  ],
  EMAIL_NOT_FOUND: [401, "Wrong email or password."],
  INVALID_PASSWORD: [401, "Wrong email or password."],
  INVALID_LOGIN_CREDENTIALS: [401, "Wrong email or password."],
  INVALID_EMAIL: [400, "That email address isn’t valid."],
  USER_DISABLED: [403, "This account has been turned off. Contact the admin."],
  TOO_MANY_ATTEMPTS_TRY_LATER: [
    429,
    "Too many attempts. Wait a few minutes and try again.",
  ],
  OPERATION_NOT_ALLOWED: [
    503,
    "Email sign-in isn’t switched on yet. The admin needs to enable Email/Password in Firebase.",
  ],
  PASSWORD_LOGIN_DISABLED: [
    503,
    "Email sign-in isn’t switched on yet. The admin needs to enable Email/Password in Firebase.",
  ],
  EXPIRED_OOB_CODE: [
    410,
    "This link has expired. Ask for a new one from the sign-in page.",
  ],
  INVALID_OOB_CODE: [
    410,
    "This link was already used or isn’t valid. Ask for a new one from the sign-in page.",
  ],
  API_KEY_INVALID: [
    503,
    "Email sign-in isn’t set up correctly (the Firebase key is wrong).",
  ],
};

async function call<T>(
  action: string,
  body: Record<string, unknown>,
): Promise<T> {
  if (!apiKey())
    throw new FirebaseError(
      503,
      "Email sign-in isn’t set up yet. Use Continue with Google for now.",
      "NOT_CONFIGURED",
    );
  const res = await fetch(
    `${API}:${action}?key=${encodeURIComponent(apiKey())}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    },
  ).catch(() => null);
  if (!res)
    throw new FirebaseError(
      504,
      "The sign-in service didn’t answer. Try again.",
    );
  const data = (await res.json().catch(() => ({}))) as T & {
    error?: { message?: string };
  };
  if (!res.ok) {
    const raw = data.error?.message ?? "";
    const code = raw.split(/[\s:]/)[0];
    if (code === "WEAK_PASSWORD")
      throw new FirebaseError(
        400,
        "That password is too weak. Use at least 8 characters.",
        code,
      );
    if (code.startsWith("API_KEY"))
      throw new FirebaseError(...MESSAGES.API_KEY_INVALID, code);
    const [status, message] = MESSAGES[code] ?? [
      502,
      "Sign-in didn't work. Try again in a minute.",
    ];
    throw new FirebaseError(status, message, code);
  }
  return data;
}

// Our own branded emails when the service account and Gmail are set up; Firebase's plain email otherwise.
export const brandedEmails = () => adminReady() && brandMailReady();
const actionLink = (site: string, mode: string, code: string) =>
  `${site}/login/action?mode=${mode}&oobCode=${encodeURIComponent(code)}`;

// Sends the "verify your email" message. Branded: a link straight to this site. Fallback: Firebase's own email,
// whose link returns to the login page when the site's domain is on Firebase's authorized list.
async function sendVerification(
  idToken: string,
  continueUrl: string,
  email = "",
  name = "",
) {
  if (email && brandedEmails()) {
    const site = new URL(continueUrl).origin;
    const code = await createActionCode("VERIFY_EMAIL", email);
    if (code) {
      await sendBrandMail(
        "verify",
        email,
        name || email.split("@")[0],
        actionLink(site, "verifyEmail", code),
        site,
      );
      return;
    }
  }
  try {
    await call("sendOobCode", {
      requestType: "VERIFY_EMAIL",
      idToken,
      continueUrl,
    });
  } catch (error) {
    if (
      error instanceof FirebaseError &&
      /UNAUTHORIZED|CONTINUE_URI|DOMAIN/.test(error.code)
    )
      await call("sendOobCode", { requestType: "VERIFY_EMAIL", idToken });
    else throw error;
  }
}

// Finishes a link from a branded email: marks the email verified, or sets the new password.
export async function applyVerifyCode(oobCode: string) {
  const r = await call<{ email?: string }>("update", { oobCode });
  return r.email ?? "";
}
export async function checkResetCode(oobCode: string) {
  const r = await call<{ email?: string }>("resetPassword", { oobCode });
  return r.email ?? "";
}
export async function confirmReset(oobCode: string, newPassword: string) {
  const r = await call<{ email?: string }>("resetPassword", {
    oobCode,
    newPassword,
  });
  return r.email ?? "";
}

type Tokens = { idToken: string; localId: string; email: string };
type Account = {
  localId: string;
  email: string;
  emailVerified?: boolean;
  displayName?: string;
};

export async function firebaseSignUp(
  email: string,
  password: string,
  name: string,
  continueUrl: string,
) {
  const t = await call<Tokens>("signUp", {
    email,
    password,
    returnSecureToken: true,
  });
  await call("update", {
    idToken: t.idToken,
    displayName: name,
    returnSecureToken: false,
  }).catch(() => {});
  await sendVerification(t.idToken, continueUrl, email, name);
  return t.localId;
}

// Checks the password, then whether the email has been verified.
export async function firebaseSignIn(email: string, password: string) {
  const t = await call<Tokens>("signInWithPassword", {
    email,
    password,
    returnSecureToken: true,
  });
  const info = await call<{ users?: Account[] }>("lookup", {
    idToken: t.idToken,
  });
  const user = info.users?.[0];
  return {
    idToken: t.idToken,
    uid: t.localId,
    email: (user?.email ?? t.email).toLowerCase(),
    verified: Boolean(user?.emailVerified),
    name: user?.displayName ?? "",
  };
}

export async function firebaseResendVerification(
  email: string,
  password: string,
  continueUrl: string,
) {
  const s = await firebaseSignIn(email, password);
  if (s.verified) return false;
  await sendVerification(s.idToken, continueUrl, s.email, s.name);
  return true;
}

// Always looks successful, so nobody can use this to find out which emails have accounts.
export async function firebaseSendReset(email: string, site = "") {
  if (site && brandedEmails()) {
    const code = await createActionCode("PASSWORD_RESET", email).catch(
      (error) => {
        console.error("Reset link failed", error);
        return null;
      },
    );
    if (code)
      await sendBrandMail(
        "reset",
        email,
        email.split("@")[0],
        actionLink(site, "resetPassword", code),
        site,
      );
    return;
  }
  try {
    await call("sendOobCode", { requestType: "PASSWORD_RESET", email });
  } catch (error) {
    if (
      error instanceof FirebaseError &&
      (error.code === "NOT_CONFIGURED" ||
        error.status === 503 ||
        error.status === 429)
    )
      throw error;
  }
}
