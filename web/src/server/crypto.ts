// AES-256-GCM encryption for data at rest, with versioned keys from the environment:
//   ENCRYPTION_KEY_<n>      base64, 32 bytes (one per version; old ones stay set to read old data)
//   ENCRYPTION_KEY_VERSION  the version new data is written with
// Output: "v<n>:<iv>:<tag>:<ciphertext>" (base64url). `context` (the user id) is bound in as
// additional authenticated data, so one person's ciphertext can't be pasted onto another's row.

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

type Env = Record<string, string | undefined>;

function key(version: number, env: Env): Buffer {
  const raw = env[`ENCRYPTION_KEY_${version}`];
  if (!raw) throw new Error(`Encryption key version ${version} is not set`);
  const buf = Buffer.from(raw, "base64");
  if (buf.length !== 32) throw new Error(`Encryption key version ${version} must be 32 bytes`);
  return buf;
}

function currentVersion(env: Env): number {
  const v = Number(env.ENCRYPTION_KEY_VERSION ?? "1");
  if (!Number.isInteger(v) || v < 1) throw new Error("ENCRYPTION_KEY_VERSION must be a positive integer");
  return v;
}

export function encrypt(plain: string, context: string, env: Env = process.env): string {
  const version = currentVersion(env);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(version, env), iv);
  cipher.setAAD(Buffer.from(context, "utf8"));
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [`v${version}`, iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), body.toString("base64url")].join(":");
}

export function decrypt(sealed: string, context: string, env: Env = process.env): string {
  const [v, iv, tag, body] = sealed.split(":");
  const version = Number(v?.slice(1));
  if (!v?.startsWith("v") || !Number.isInteger(version) || !iv || !tag || body === undefined) throw new Error("Malformed ciphertext");
  const decipher = createDecipheriv("aes-256-gcm", key(version, env), Buffer.from(iv, "base64url"));
  decipher.setAAD(Buffer.from(context, "utf8"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(body, "base64url")), decipher.final()]).toString("utf8");
}

/** True when the data was written with an older key and should be re-encrypted on its next save. */
export const needsRotation = (sealed: string, env: Env = process.env) => !sealed.startsWith(`v${currentVersion(env)}:`);
