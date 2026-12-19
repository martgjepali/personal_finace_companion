# Security

How Personal Finance Companion protects people's accounts and money data, and the trade-offs made.

## Accounts and sign-in
- Email + password. Passwords are hashed with **argon2id** (19 MiB memory, 2 passes, 1 lane: OWASP's baseline) and never stored or logged in plain text.
- Minimum password length 10, maximum 128.
- A wrong email and a wrong password get the same answer, in about the same time (an unknown email still runs a hash check).
- Registering with an email that already has an account says so, which reveals that the email is registered. This is accepted for usability; registration is rate-limited to keep it from being used to scan for emails.

## Approval and admins
- New accounts start as **waiting**. Until an admin lets them in, they can only see the waiting screen, sign out or delete their account; every wallet route answers 403.
- Admins manage people at `/admin`: let in, decline, turn off, turn back on, remove. Turning someone off deletes all their sessions at once; they can't sign in again until turned back on. "Account turned off" is only said after the right password, so it reveals nothing to a guesser.
- Admin routes check the role on the server for every request and answer 404 to everyone else. Admins can't act on their own account, and the last admin can't delete their account.
- Admins see emails and dates (joined, last sign-in, last wallet save) only. Wallets stay encrypted per person; there is no admin route that reads them.
- To make someone an admin, run this against the database (there is deliberately no button for it):
  `UPDATE "User" SET role = 'admin', status = 'approved', "approvedAt" = now() WHERE email = 'person@example.com';`

## Sessions
- A random 256-bit token in an **HTTP-only, Secure (in production), SameSite=Lax** cookie, valid 30 days and renewed when past half its life.
- The database stores only the token's SHA-256, so a database leak can't be used to sign in.
- Signing out deletes the session on the server. Deleting the account deletes every session.

## CSRF
- The cookie is SameSite=Lax.
- Every state-changing API request must come from this site (`Origin` must match the host, and `Sec-Fetch-Site`, when sent, must be `same-origin`) and send `Content-Type: application/json`, which cross-site forms can't do.

## Rate limiting
Kept in the database so limits hold across serverless instances; keys are hashed (no IPs or emails stored in plain text).
- Sign-in: 20 tries per IP and 8 per email, per 15 minutes.
- Registration: 5 per IP per hour.

## Input validation
Every API route validates its body with **Zod** (`src/lib/auth-schema.ts`); bodies have size caps. Saved wallets are also parsed by the app's strict loader (`src/lib/store.ts`), which drops anything malformed before it is stored.

## Data scoping
Every query on user-owned rows is filtered by the signed-in user's id, taken from the server-side session, never from the request. Queries go through Prisma (parameterised); there is no raw SQL.

## Encryption at rest
- The whole wallet (account names, creditor names, labels, notes, amounts, everything) is encrypted with **AES-256-GCM** before it is stored, with a random 96-bit IV per save.
- Keys come from the environment and are **versioned** (`ENCRYPTION_KEY_<n>`, `ENCRYPTION_KEY_VERSION`). Ciphertext records its key version, so keys can be rotated while old data stays readable.
- The user's id is bound in as additional authenticated data, so one user's ciphertext can't be moved onto another user's row.

**Trade-off (differs from the spec):** the spec suggested encrypting only free-text fields and keeping amounts plain so totals could be computed in SQL. This version stores each wallet as one encrypted document instead, because all totals are computed in the app, not the database. The upside is that amounts are encrypted too; the cost is that the server can't run SQL reports over amounts. If server-side reports are needed later, amounts can move into their own plain columns.

## Saving and conflicts
Each save names the wallet version it was based on. If another device saved first, nothing is overwritten: the server answers 409 with the newer copy, and the app shows it.

## Headers
Helmet-style headers on every response (`next.config.ts`): Content-Security-Policy (same-origin only, no framing, no plugins), HSTS, X-Frame-Options DENY, X-Content-Type-Options nosniff, Referrer-Policy, Permissions-Policy, Cross-Origin-Opener-Policy. `script-src` allows `'unsafe-inline'` because Next.js streams page data in inline scripts and the theme is set by an inline script before first paint; moving to nonces would make every page dynamic.

## Logging
`src/server/log.ts` redacts anything that looks like an email, amount, name, label, balance, token or note before it is printed. Routes log event names only.

## Secrets and dependencies
- No secrets in git: `.env*` files are ignored; `web/.env.example` lists the variables with placeholders. Production values live in Vercel's environment settings (the encryption key is marked sensitive).
- `npm audit` reports no known vulnerabilities. Prisma pins `effect` 3.20.0, which has a ReDoS advisory; `package.json` overrides it to the patched 3.22.6 (same major version).
- CI (`.github/workflows/ci.yml`) runs the dependency audit, typecheck, lint and tests on every push and pull request.

## What is still on the device
Language, currency, theme, time zone and in-app reminder preferences stay in the browser's localStorage. Subscription renewal reminder choices (on/off, how many days ahead, push, email, language, time zone) are stored on the server in `User.reminderPrefs` so the daily job can use them. A wallet kept in the browser before accounts existed is moved into the account on first sign-in, then removed from the browser.

## Reporting a problem
Please report security issues privately to the repository owner rather than opening a public issue.

## AI assistant (future paid feature)

- Nothing calls an AI today. `AI_ENABLED` is off unless set to exactly `"true"`, and the only provider is `NullProvider`, which answers "not enabled".
- Any future provider receives only `aiContext()` (`src/lib/ai/context.ts`): rounded totals by category, with no names, account or lender labels, notes, links, ids or exact dates. A unit test enforces this.
- A person's data is used only after they consent (`User.aiConsentAt`). `User.aiInterestAt` just records "tell me when it launches"; the admin panel shows the count.
- **Owner preview (free, no AI model).** Admins get a rule-based assistant at `/assistant`. `POST /api/assistant/ask` (admin only, 60 a minute) reads the asker's own wallet on the server and answers with built-in rules (`src/lib/ai/rules.ts`); questions are never stored or logged. Its settings (name, cushion, custom answers) live in `AssistantConfig`, encrypted with AES-256-GCM and bound to `assistant:<userId>`. Members get 404 from these routes.
- **AI model (owner preview, Claude Haiku 5.5).** Off until the owner picks "AI" under Rules, which sets `User.aiConsentAt`; picking "Built-in rules" clears it. Needs `ANTHROPIC_API_KEY` in the server environment (Vercel settings, or `web/.env.local` locally; never committed, never sent to the browser). The model receives only `aiContext()` (rounded category totals), the owner's own instructions and the chat's questions; it picks one of the app's calculators and the app computes and shows the exact answer itself, so names and exact figures never reach the model. Capped at 300 model calls a day per person; on any error, refusal or the cap, the built-in rules answer.
- **Subscription reminders.** A private Vercel Schedules function (`/api/jobs/reminders`, trigger `schedule/v1beta`, not publicly routable) runs each morning at 08:00 Europe/Tirane. It decrypts each opted-in wallet in memory, finds subscriptions renewing within the chosen days and records a SHA-256 of "subscription id + date" in `ReminderSent` so each renewal is announced once (rows older than 60 days are deleted). Nothing about the wallet is logged.
  - *Phone notifications* use Web Push with VAPID keys from env (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`). A device's push address and keys are stored AES-256-GCM encrypted (`PushSubscription.data`, context `push:<userId>`), deduplicated by a SHA-256 of the address; at most 10 devices per person; addresses the browser has dropped (404/410) are deleted. Push payloads are end-to-end encrypted, so they may name the subscription and amount.
  - *Email* goes through Resend (`RESEND_API_KEY`). Without a verified sending domain Resend only delivers to its own account owner, so email is offered to admins only unless `REMINDER_EMAIL_ALL=true`. Emails say only how many subscriptions renew and when, never names or amounts, because the email provider keeps a copy.
- **Password reset (no email needed).** An admin can reset someone's password from the admin panel. The server makes a random one-time password (about 98 bits), stores only its argon2id hash, signs the person out everywhere and shows the password once to the admin, never logged or saved. The person sees a reminder until they choose their own under Settings → Password (`User.mustChangePassword`). Changing a password needs the current one, is rate-limited (8 tries per 15 minutes) and signs out every other device.
- **Installable app (PWA).** `public/sw.js` only handles page loads and serves a static offline page when there's no connection. It caches nothing private: no pages with numbers, no API answers.
