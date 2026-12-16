// Server logging that never prints amounts, names, emails or account data.
// Pass an event name and only the fields you need; anything that looks sensitive is masked.

const SENSITIVE = /(email|password|name|label|amount|balance|minor|token|cookie|data|note|description|creditor|account)/i;
const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/g;

export function redact(value: unknown, key = "", depth = 0): unknown {
  if (SENSITIVE.test(key)) return "[redacted]";
  if (typeof value === "string") return value.replace(EMAIL, "[email]");
  if (typeof value === "number" || typeof value === "boolean" || value === null || value === undefined) return value;
  if (value instanceof Error) return { error: value.name, message: redact(value.message) };
  if (depth > 3) return "[…]";
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => redact(v, "", depth + 1));
  if (typeof value === "object") {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, redact(v, k, depth + 1)]));
  }
  return String(value);
}

export const log = {
  info: (event: string, fields: Record<string, unknown> = {}) =>
    console.info(JSON.stringify({ level: "info", event, ...(redact(fields) as object) })),
  warn: (event: string, fields: Record<string, unknown> = {}) =>
    console.warn(JSON.stringify({ level: "warn", event, ...(redact(fields) as object) })),
  error: (event: string, fields: Record<string, unknown> = {}) =>
    console.error(JSON.stringify({ level: "error", event, ...(redact(fields) as object) })),
};
