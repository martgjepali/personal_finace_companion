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
export const adminActionSchema = z.object({ action: z.enum(["approve", "disable", "enable", "resetPassword"]) });

/** Changing your own password: the current one proves it's you. */
export const changePasswordSchema = z.object({
  current: z.string().min(1).max(PASSWORD_MAX),
  next: z.string().min(PASSWORD_MIN).max(PASSWORD_MAX),
});
export const userIdSchema = z.uuid();

/** "Tell me when the AI assistant launches", on or off. */
export const aiInterestSchema = z.object({ interested: z.boolean() });

/** A question for the assistant preview, with the asker's own date and display currency. */
export const askSchema = z.object({
  question: z.string().trim().min(1).max(300),
  today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  currency: z.enum(["ALL", "EUR"]),
  lang: z.enum(["en", "sq"]).default("en"),
  /** Earlier turns of this chat, for the AI model: the person's questions and the model's own words only. */
  history: z
    .array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().trim().min(1).max(600) }))
    .max(8)
    .default([]),
});

/** The owner's assistant settings (limits match LIMITS in lib/ai/rules.ts). */
export const botConfigSchema = z.object({
  name: z.string().trim().min(1).max(24),
  cushion: z.number().min(0).max(1e9),
  cushionCurrency: z.enum(["ALL", "EUR"]),
  rules: z
    .array(
      z.object({
        keywords: z.array(z.string().trim().min(1).max(40)).min(1).max(8),
        reply: z.string().trim().min(1).max(500),
      }),
    )
    .max(20),
  engine: z.enum(["ai", "rules"]).default("rules"),
});
