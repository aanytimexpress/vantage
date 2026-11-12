import { randomBytes } from "node:crypto";
import { sql } from "./db";
import { seal, unseal } from "./secret-box";
import { siteBase } from "./google";

// Google Drive for the Software Library. Two ways to connect, both read-only:
// 1. OAuth (recommended): the admin signs in with Google once; the refresh token is stored encrypted.
//    Needs GOOGLE_DRIVE_CLIENT_ID and GOOGLE_DRIVE_CLIENT_SECRET (or the sign-in GOOGLE_CLIENT_ID/SECRET).
// 2. API key: GOOGLE_DRIVE_API_KEY. Only sees files shared "Anyone with the link".
// Visitors always download straight from Google, so each downloadable file (or the whole
// Software Library folder) must be shared "Anyone with the link can view". Nothing passes through this server.

export const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.readonly";
const PURPOSE = "drive-token";
const FILE_FIELDS =
  "id,name,mimeType,size,modifiedTime,trashed,parents,webViewLink,iconLink";

const oauthConfig = () => {
  const id = process.env.GOOGLE_DRIVE_CLIENT_ID || process.env.GOOGLE_CLIENT_ID;
  const secret =
    process.env.GOOGLE_DRIVE_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET;
  return id && secret ? { id, secret } : null;
};
const apiKey = () => process.env.GOOGLE_DRIVE_API_KEY || "";
export const driveRedirectUri = (origin: string) =>
  `${siteBase(origin)}/api/admin/software/drive/callback`;

type Stored = {
  refresh?: string;
  access?: string;
  accessExp?: number;
  email?: string;
  connectedAt?: string;
  rootFolderId?: string;
  rootFolderName?: string;
};
async function load(): Promise<Stored> {
  await sql()`CREATE TABLE IF NOT EXISTS app_settings (key text PRIMARY KEY, value text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())`;
  const rows = await sql()`SELECT value FROM app_settings WHERE key = 'drive'`;
  try {
    return rows[0] ? (JSON.parse(rows[0].value as string) as Stored) : {};
  } catch {
    return {};
  }
}
async function store(next: Stored) {
  await sql()`INSERT INTO app_settings (key, value) VALUES ('drive', ${JSON.stringify(next)}) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`;
}

export async function driveStatus() {
  const s = await load();
  const oauth = Boolean(oauthConfig());
  const connected = Boolean(s.refresh && unseal(s.refresh, PURPOSE));
  return {
    oauthConfigured: oauth,
    apiKeyConfigured: Boolean(apiKey()),
    connected,
    email: s.email ?? "",
    connectedAt: s.connectedAt ?? null,
    mode: connected
      ? ("oauth" as const)
      : apiKey()
        ? ("apikey" as const)
        : ("none" as const),
    rootFolderId: s.rootFolderId ?? "",
    rootFolderName: s.rootFolderName ?? "",
  };
}

export function startDriveAuth(origin: string) {
  const cfg = oauthConfig();
  if (!cfg)
    throw new DriveError(
      503,
      "Google Drive sign-in is not set up. Add GOOGLE_DRIVE_CLIENT_ID and GOOGLE_DRIVE_CLIENT_SECRET in Vercel first.",
    );
  const state = randomBytes(18).toString("base64url");
  const params = new URLSearchParams({
    client_id: cfg.id,
    redirect_uri: driveRedirectUri(origin),
    response_type: "code",
    scope: `${DRIVE_SCOPE} email`,
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  return {
    url: `https://accounts.google.com/o/oauth2/v2/auth?${params}`,
    state,
  };
}

export async function finishDriveAuth(code: string, origin: string) {
  const cfg = oauthConfig();
  if (!cfg) throw new DriveError(503, "Google Drive sign-in is not set up.");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    cache: "no-store",
    body: new URLSearchParams({
      code,
      client_id: cfg.id,
      client_secret: cfg.secret,
      redirect_uri: driveRedirectUri(origin),
      grant_type: "authorization_code",
    }),
  });
  const t = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    scope?: string;
    error_description?: string;
  };
  if (!res.ok || !t.access_token)
    throw new DriveError(
      502,
      `Google did not accept the sign-in: ${t.error_description ?? res.status}`,
    );
  if (!t.refresh_token)
    throw new DriveError(
      502,
      "Google did not return a long-term token. Remove BAPPI.ONLINE from myaccount.google.com/permissions and connect again.",
    );
  if (!(t.scope ?? "").includes("drive"))
    throw new DriveError(
      403,
      "Drive access was not allowed. Connect again and tick the Google Drive permission.",
    );
  const info = (await fetch(
    "https://openidconnect.googleapis.com/v1/userinfo",
    {
      headers: { Authorization: `Bearer ${t.access_token}` },
      cache: "no-store",
    },
  )
    .then((r) => r.json())
    .catch(() => ({}))) as { email?: string };
  const prev = await load();
  await store({
    ...prev,
    refresh: seal(t.refresh_token, PURPOSE),
    access: seal(t.access_token, PURPOSE),
    accessExp: Date.now() + ((t.expires_in ?? 3600) - 120) * 1000,
    email: info.email ?? "",
    connectedAt: new Date().toISOString(),
  });
}

export async function disconnectDrive() {
  const s = await load();
  const refresh = unseal(s.refresh, PURPOSE);
  if (refresh)
    await fetch(
      `https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(refresh)}`,
      { method: "POST" },
    ).catch(() => {});
  await store({
    rootFolderId: s.rootFolderId,
    rootFolderName: s.rootFolderName,
  });
}
export async function setRootFolder(id: string, name: string) {
  const s = await load();
  await store({ ...s, rootFolderId: id, rootFolderName: name });
}

export class DriveError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

// A fresh access token for OAuth mode, refreshed when it is about to expire.
async function accessToken(): Promise<string | null> {
  const s = await load();
  const refresh = unseal(s.refresh, PURPOSE);
  if (!refresh) return null;
  const cached = unseal(s.access, PURPOSE);
  if (cached && (s.accessExp ?? 0) > Date.now()) return cached;
  const cfg = oauthConfig();
  if (!cfg)
    throw new DriveError(
      503,
      "Google Drive sign-in settings were removed from Vercel.",
    );
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    cache: "no-store",
    body: new URLSearchParams({
      client_id: cfg.id,
      client_secret: cfg.secret,
      refresh_token: refresh,
      grant_type: "refresh_token",
    }),
  });
  const t = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    expires_in?: number;
    error?: string;
  };
  if (!res.ok || !t.access_token) {
    if (t.error === "invalid_grant")
      throw new DriveError(
        401,
        "The Google Drive connection has expired. Open Admin → Software Library → Google Drive and connect again.",
      );
    throw new DriveError(
      502,
      `Google Drive token refresh failed (${res.status}).`,
    );
  }
  await store({
    ...s,
    access: seal(t.access_token, PURPOSE),
    accessExp: Date.now() + ((t.expires_in ?? 3600) - 120) * 1000,
  });
  return t.access_token;
}

// Calls the Drive API with the OAuth token, or the API key if Drive isn't connected.
async function drive(path: string, params: Record<string, string>) {
  const token = await accessToken();
  const key = apiKey();
  if (!token && !key)
    throw new DriveError(503, "Google Drive is not connected yet.");
  const query = new URLSearchParams({
    ...params,
    supportsAllDrives: "true",
    ...(token ? {} : { key }),
  });
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/${path}?${query}`,
    {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    },
  ).catch(() => null);
  if (!res)
    throw new DriveError(
      504,
      "Google Drive did not answer in time. Try again.",
    );
  const body = (await res.json().catch(() => ({}))) as Record<
    string,
    unknown
  > & { error?: { message?: string; errors?: { reason?: string }[] } };
  if (!res.ok) {
    const reason = body.error?.errors?.[0]?.reason ?? "";
    if (res.status === 404)
      throw new DriveError(
        404,
        "File not found in Google Drive (deleted, or not shared with this connection).",
      );
    if (res.status === 429 || /rateLimit|quota/i.test(reason))
      throw new DriveError(
        429,
        "Google Drive is busy (quota reached). Try again in a minute.",
      );
    if (res.status === 403)
      throw new DriveError(
        403,
        `Google Drive refused access: ${body.error?.message ?? reason}`,
      );
    throw new DriveError(
      res.status,
      body.error?.message ?? `Google Drive returned ${res.status}`,
    );
  }
  return body;
}

export type DriveFile = {
  id: string;
  name: string;
  mimeType: string;
  size: number | null;
  modifiedTime: string | null;
  isFolder: boolean;
  trashed: boolean;
  webViewLink: string;
  iconLink: string;
  parents: string[];
};
const toFile = (f: Record<string, unknown>): DriveFile => ({
  id: f.id as string,
  name: f.name as string,
  mimeType: f.mimeType as string,
  size: f.size ? Number(f.size) : null,
  modifiedTime: (f.modifiedTime as string) ?? null,
  isFolder: f.mimeType === "application/vnd.google-apps.folder",
  trashed: Boolean(f.trashed),
  webViewLink: (f.webViewLink as string) ?? "",
  iconLink: (f.iconLink as string) ?? "",
  parents: (f.parents as string[]) ?? [],
});
export const isGoogleDoc = (mime: string) =>
  mime.startsWith("application/vnd.google-apps.");

// Accepts a raw ID or any Drive link (file/d/ID, folders/ID, ?id=ID).
export function parseDriveId(value: string) {
  const v = value.trim();
  const m =
    v.match(/\/(?:file\/d|folders|d)\/([A-Za-z0-9_-]{10,})/) ??
    v.match(/[?&]id=([A-Za-z0-9_-]{10,})/);
  if (m) return m[1];
  return /^[A-Za-z0-9_-]{10,}$/.test(v) ? v : "";
}

export async function getFile(id: string) {
  return toFile(
    await drive(`files/${encodeURIComponent(id)}`, { fields: FILE_FIELDS }),
  );
}
export async function listFolder(
  folderId: string,
  search = "",
  pageToken = "",
) {
  const safe = search.replace(/['\\]/g, "");
  const q = safe
    ? `name contains '${safe}' and trashed = false` +
      (folderId ? ` and '${folderId}' in parents` : "")
    : `'${folderId || "root"}' in parents and trashed = false`;
  const body = await drive("files", {
    q,
    fields: `nextPageToken,files(${FILE_FIELDS})`,
    orderBy: "folder,name",
    pageSize: "100",
    includeItemsFromAllDrives: "true",
    ...(pageToken ? { pageToken } : {}),
  });
  return {
    files: ((body.files as Record<string, unknown>[]) ?? []).map(toFile),
    nextPageToken: (body.nextPageToken as string) ?? "",
  };
}
// Whether anyone with the link can open the file (only checkable with OAuth; with an API key, reaching it proves it).
export async function isPublic(id: string) {
  if (!(await accessToken())) return true;
  try {
    const body = await drive(`files/${encodeURIComponent(id)}/permissions`, {
      fields: "permissions(type,role)",
    });
    return ((body.permissions as { type: string }[]) ?? []).some(
      (p) => p.type === "anyone",
    );
  } catch (error) {
    // Files in a shared folder may not list permissions for non-owners; treat as unknown-but-reachable.
    if (error instanceof DriveError && error.status === 403) return true;
    throw error;
  }
}
// Google's direct download address. confirm=t skips the "can't scan for viruses" page on large files.
export const downloadUrl = (id: string) =>
  `https://drive.usercontent.google.com/download?id=${encodeURIComponent(id)}&export=download&confirm=t`;
