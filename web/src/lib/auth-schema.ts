// Shared by the sign-in forms and the server routes (Zod), so both apply the same rules.
import { z } from "zod";

export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 128;

export const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email());

export const credentialsSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(PASSWORD_MAX),
});

export const registerSchema = z.object({
  email: emailSchema,
  password: z.string().min(PASSWORD_MIN).max(PASSWORD_MAX),
});

/** The wallet as the client sends it: the stored JSON text, plus the version it was based on. */
export const walletPutSchema = z.object({
  version: z.number().int().positive().nullable(),
  data: z.string().max(1_000_000),
});

/** What an admin can do to someone else's account. */
export const adminActionSchema = z.object({ action: z.enum(["approve", "disable", "enable"]) });
export const userIdSchema = z.uuid();

/** "Tell me when the AI assistant launches", on or off. */
export const aiInterestSchema = z.object({ interested: z.boolean() });
