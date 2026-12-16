import { describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { decrypt, encrypt, needsRotation } from "./crypto";
import { redact } from "./log";
import { hashPassword, verifyPassword } from "./password";
import { sanitizeWallet } from "./wallet";
import { adminActionSchema, credentialsSchema, registerSchema, userIdSchema, walletPutSchema } from "@/lib/auth-schema";
import { emptyLedger, serialize } from "@/lib/store";

const k = () => randomBytes(32).toString("base64");
const env = { ENCRYPTION_KEY_1: k(), ENCRYPTION_KEY_VERSION: "1" };

describe("encryption at rest", () => {
  it("round-trips and never stores the plain text", () => {
    const sealed = encrypt('{"label":"Rent"}', "user-1", env);
    expect(sealed.startsWith("v1:")).toBe(true);
    expect(sealed).not.toContain("Rent");
    expect(decrypt(sealed, "user-1", env)).toBe('{"label":"Rent"}');
  });

  it("uses a fresh IV each time", () => {
    expect(encrypt("same", "u", env)).not.toBe(encrypt("same", "u", env));
  });

  it("rejects tampering and data moved to another user", () => {
    const sealed = encrypt("secret", "user-1", env);
    expect(() => decrypt(sealed, "user-2", env)).toThrow();
    const parts = sealed.split(":");
    parts[3] = Buffer.from("tampered").toString("base64url");
    expect(() => decrypt(parts.join(":"), "user-1", env)).toThrow();
    expect(() => decrypt("garbage", "user-1", env)).toThrow();
  });

  it("reads old versions after a key rotation and flags them for re-encryption", () => {
    const old = encrypt("v1 data", "u", env);
    const rotated = { ...env, ENCRYPTION_KEY_2: k(), ENCRYPTION_KEY_VERSION: "2" };
    expect(decrypt(old, "u", rotated)).toBe("v1 data");
    expect(needsRotation(old, rotated)).toBe(true);
    expect(encrypt("new", "u", rotated).startsWith("v2:")).toBe(true);
  });

  it("refuses a missing or short key", () => {
    expect(() => encrypt("x", "u", { ENCRYPTION_KEY_VERSION: "1" })).toThrow(/not set/);
    expect(() => encrypt("x", "u", { ENCRYPTION_KEY_1: "c2hvcnQ=", ENCRYPTION_KEY_VERSION: "1" })).toThrow(/32 bytes/);
  });
});

describe("passwords", () => {
  it("hashes with argon2id and verifies", async () => {
    const h = await hashPassword("correct horse battery");
    expect(h.startsWith("$argon2id$")).toBe(true);
    expect(h).not.toContain("correct horse");
    expect(await verifyPassword(h, "correct horse battery")).toBe(true);
    expect(await verifyPassword(h, "wrong password!")).toBe(false);
    expect(await verifyPassword("not a hash", "x")).toBe(false);
  });
});

describe("log redaction", () => {
  it("masks amounts, names, emails and tokens", () => {
    const out = redact({
      event: "x",
      email: "a@b.co",
      amount: 500,
      nested: { label: "Rent", ok: 1 },
      msg: "mail a@b.co now",
      token: "t",
    }) as Record<string, unknown>;
    expect(out.email).toBe("[redacted]");
    expect(out.amount).toBe("[redacted]");
    expect(out.token).toBe("[redacted]");
    expect((out.nested as Record<string, unknown>).label).toBe("[redacted]");
    expect((out.nested as Record<string, unknown>).ok).toBe(1);
    expect(out.msg).toBe("mail [email] now");
  });
});

describe("input validation", () => {
  it("normalises emails and enforces password length", () => {
    expect(credentialsSchema.parse({ email: "  Me@Example.COM ", password: "x" }).email).toBe("me@example.com");
    expect(credentialsSchema.safeParse({ email: "nope", password: "x" }).success).toBe(false);
    expect(registerSchema.safeParse({ email: "a@b.co", password: "short" }).success).toBe(false);
    expect(registerSchema.safeParse({ email: "a@b.co", password: "long enough pass" }).success).toBe(true);
    expect(registerSchema.safeParse({ email: "a@b.co", password: "x".repeat(129) }).success).toBe(false);
    expect(credentialsSchema.safeParse({ email: "a@b.co", password: "x", extra: 1 }).success).toBe(true);
  });

  it("checks wallet saves", () => {
    expect(walletPutSchema.safeParse({ version: null, data: "{}" }).success).toBe(true);
    expect(walletPutSchema.safeParse({ version: 0, data: "{}" }).success).toBe(false);
    expect(walletPutSchema.safeParse({ version: 1.5, data: "{}" }).success).toBe(false);
  });

  it("cleans a wallet before it is stored", () => {
    const good = serialize(emptyLedger("2026-12-16"), "own");
    expect(JSON.parse(sanitizeWallet(good)!).source).toBe("own");
    expect(sanitizeWallet("not json")).toBeNull();
    const dirty = JSON.stringify({ version: 1, source: "own", data: { accounts: [{ id: 1, name: "<script>" }], flows: "x" } });
    const clean = JSON.parse(sanitizeWallet(dirty)!);
    expect(clean.data.accounts).toEqual([]);
    expect(clean.data.flows).toEqual([]);
  });
});

describe("admin input", () => {
  it("accepts only the known actions and real user ids", () => {
    expect(adminActionSchema.safeParse({ action: "approve" }).success).toBe(true);
    expect(adminActionSchema.safeParse({ action: "makeAdmin" }).success).toBe(false);
    expect(adminActionSchema.safeParse({ action: "approve", role: "admin" }).data).toEqual({ action: "approve" });
    expect(userIdSchema.safeParse("00000000-0000-4000-8000-000000000000").success).toBe(true);
    expect(userIdSchema.safeParse("../../wallet").success).toBe(false);
  });
});
