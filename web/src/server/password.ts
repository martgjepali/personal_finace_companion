// argon2id with OWASP's baseline settings (19 MiB memory, 2 passes, 1 lane).
import { hash, verify } from "@node-rs/argon2";

// The library defaults to Argon2id (a test checks the hash prefix).
const OPTIONS = { memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;

export const hashPassword = (password: string) => hash(password, OPTIONS);

export async function verifyPassword(stored: string, password: string): Promise<boolean> {
  try {
    return await verify(stored, password);
  } catch {
    return false;
  }
}

// Checked when the email has no account, so a wrong email takes as long as a wrong password.
let dummy: Promise<string> | undefined;
export async function burnTime(password: string) {
  dummy ??= hashPassword("pfc-timing-equaliser");
  await verifyPassword(await dummy, password);
}
