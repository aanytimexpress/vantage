import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";

// Small AES-256-GCM helper for secrets kept in the database (Drive tokens).
// The key is derived from AUTH_SECRET plus a purpose label, so each use gets its own key.
const keyFor = (purpose: string) =>
  createHash("sha256")
    .update(`${process.env.AUTH_SECRET ?? ""}:${purpose}`)
    .digest();
export function seal(plain: string, purpose: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFor(purpose), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data]
    .map((b) => b.toString("base64url"))
    .join(".");
}
export function unseal(value: string | undefined | null, purpose: string) {
  if (!value) return "";
  try {
    const [iv, tag, data] = value
      .split(".")
      .map((p) => Buffer.from(p, "base64url"));
    const decipher = createDecipheriv("aes-256-gcm", keyFor(purpose), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString(
      "utf8",
    );
  } catch {
    return "";
  }
}
