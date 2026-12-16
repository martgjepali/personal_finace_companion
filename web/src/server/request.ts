import "server-only";
import { NextResponse } from "next/server";
import type { z } from "zod";

/**
 * CSRF protection for state-changing requests. The session cookie is SameSite=Lax, and on top of that
 * every non-GET request must come from this site's own pages (Origin or Sec-Fetch-Site) and send JSON,
 * which a cross-site form or image can't do.
 */
export function sameOrigin(req: Request): boolean {
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return false;
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export const fail = (status: number, code: string) =>
  NextResponse.json({ error: code }, { status, headers: { "Cache-Control": "no-store" } });
export const ok = (body: unknown = { ok: true }) => NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });

/** Read and validate a JSON body. Returns null for anything that isn't valid. */
export async function readJson<T>(req: Request, schema: z.ZodType<T>, maxBytes = 4_096): Promise<T | null> {
  if (!req.headers.get("content-type")?.startsWith("application/json")) return null;
  const text = await req.text();
  if (text.length > maxBytes) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  const parsed = schema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

/** The caller's IP as Vercel reports it (first hop of x-forwarded-for). */
export const clientIp = (req: Request) => req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
