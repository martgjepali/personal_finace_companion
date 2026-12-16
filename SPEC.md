# Project: Personal Finance Companion

## Goal
A web app (responsive, PWA-installable) that gives a clear, fun, icon-first picture of a person's money:
what they have, what's coming in, what's going out, subscriptions, and debts. It must feel like a game
you enjoy opening, but it must never make money feel like a game of spending. Achievements reward
healthy behaviour: logging, planning, paying on time, reducing debt, building savings.

## Non-goals (v1)
- No bank logins or open-banking connections. Manual entry + CSV import only.
- No payments, transfers, or holding of funds. This is a ledger, not a wallet.
- No AI features yet. Only build the extension points described in "AI-ready architecture".
- No native mobile apps. Responsive web + PWA only.

## Tech stack
- Backend: Node.js 20+, TypeScript, Express (or Fastify), Zod for validation.
- Database: PostgreSQL 16, Prisma ORM with migrations.
- Frontend: React 18+, TypeScript, Vite, React Router, TanStack Query.
  - **Update (user, 2026-12-15): use Next.js as the framework** instead of Vite + React Router.
  - **Update (user, 2026-12-15): use the latest Node.js LTS** (Node 26) instead of Node 20+.
- Styling: Tailwind CSS. Icons: lucide-react (icon-first UI everywhere possible).
- Motion: Framer Motion for transitions, achievement pops, and micro-interactions.
- Charts: Recharts or ECharts, with icons as chart markers where sensible.
- Auth: email + password (argon2id hashing), HTTP-only secure cookie sessions, CSRF protection.
- Testing: Vitest (unit), Supertest (API), Playwright (critical flows).
- Infra: Docker Compose with `web`, `api`, and `db` services. `.env.example` provided. No secrets committed.
- i18n: English and Albanian from day one (react-i18next). Keys in both locales.

## Money rules (non-negotiable)
- Store every amount as an integer in minor units (cents/qindarka). Never use floats for money.
- Every monetary record carries its currency (ISO 4217). Support ALL and EUR in v1, with a table for
  exchange rates entered manually by the user, dated.
- Dates stored in UTC; displayed in the user's timezone.
- All recurring items (income, expenses, subscriptions, debt payments) generate projected occurrences
  using a single, well-tested recurrence utility (weekly, monthly, yearly, custom day-of-month, end date).

## Data model (Prisma, minimum)
- User, Account (name, type: cash/bank/card/savings, currency, manual balance + balance date)
- IncomeSource (payer, label, amount, currency, frequency, next expected date, icon, colour)
- IncomeEntry (actual received payment, links to IncomeSource optional, date, amount, account)
- Expense (label, category, amount, currency, frequency, due date, paid flag, account, icon)
- ExpenseCategory (name, icon, colour) with sensible seed set
- Subscription (provider, label, amount, currency, billing cycle, next renewal, cancel URL, icon, active)
- Debt (creditor, label, original principal, current balance, annual rate, minimum payment, due day,
  currency, icon)
- DebtPayment (date, amount, debt link)
- Achievement (code, title, description, icon, tier, criteria key) and UserAchievement (unlockedAt)
- ExchangeRate (base, quote, rate, effectiveDate, user-owned)
- Every user-owned row is scoped by userId. Enforce this in every query, not just the UI.

## Sensitive data
- Encrypt at rest (AES-256-GCM, key from env, versioned) the fields: account names, debt creditor names,
  notes, and any free text. Amounts may stay plain so that aggregates can run in SQL; document the
  trade-off in a SECURITY.md.
- Never log amounts, names, or account data. Use a redaction helper in the logger.
- Provide a full data export (JSON) and a full account deletion flow.

## Core features
1. **Dashboard ("Your Map")**
   - Hero cards with icons: total cash, money in next 30 days, money out next 30 days, lowest projected
     balance and its date, debt total, subscriptions per month.
   - "Coming up" timeline: upcoming income, bills, renewals, and debt payments, each with an icon and
     an overdue badge.
   - A simple 30/90-day forecast line chart with markers for due dates.
2. **Income** – sources with icons and colours; log received payments; monthly income vs. last month.
3. **Expenses** – one-off and recurring; category icons; mark as paid; monthly breakdown donut chart.
4. **Subscriptions** – card grid per subscription with brand-neutral icon picker, renewal countdown,
   "monthly total" and "yearly total", and a "cancel link" button.
5. **Debts** – per-debt card with a progress ring (paid off %), payoff timeline at minimum payment vs.
   extra payment (slider), and a "snowball / avalanche" comparison view (explain each in plain words).
6. **Accounts** – balance snapshots with balance date; reconcile prompt when a balance is stale.
7. **CSV import** – map columns, preview rows, detect duplicates, confirm before writing.
8. **Settings** – currency defaults, locale, timezone, notification preferences, data export, delete account.

## Gamification (the "fun" layer)
- Achievements are data-driven: defined in a seed file with code, title (EN/SQ), description, icon,
  tier (bronze/silver/gold), and a criteria key evaluated by a pure function on the server.
- Examples of approved achievements (behaviour-positive only):
  - "First Map" – add the first account.
  - "Income Logged" – log 10 income entries.
  - "On Time Hero" – pay 10 bills before their due date.
  - "Renewal Radar" – review all subscriptions in one session.
  - "Debt Slayer" – reduce a debt by 25 / 50 / 100 %.
  - "Rainy Day" – build a savings account balance above a user-set goal.
  - "Clean Books" – reconcile every account in the last 30 days.
- Forbidden: achievements or streaks for spending, for not spending, or that penalize a missed day.
  Missed days show a gentle "welcome back" message, never a broken-streak punishment.
- Level/XP is optional and must be derived from achievements, not from transaction volume.
- Unlock celebrations are short, skippable, and respect `prefers-reduced-motion`.
- Show a "Trophy Room" page with locked (silhouette) and unlocked badges.

## Icon-first UX rules
- Every list item, card, and nav entry has an icon. Provide an icon picker with a curated set (at least
  60 icons across categories: home, food, transport, health-neutral, education, travel, bills, leisure,
  savings, income types).
- Use icons plus short labels; avoid long paragraphs. Tooltips carry the extra detail.
- Interactive elements respond on hover and press with subtle motion. Keep it fast (<150 ms feedback).
- Empty states are illustrated with icons and a single clear call to action.

## AI-ready architecture (build hooks only, do not call any AI)
- Define an `AssistantProvider` interface with methods: `summarizeMonth(input)`, `suggestBudget(input)`,
  `explainDebtStrategy(input)`. Ship a `NullProvider` that returns "not enabled".
- Build an `aiContext` builder that produces a minimized, pseudonymized payload (no names, account
  labels, or IDs; amounts rounded to category totals). Unit test that it never includes raw identifiers.
- Feature flag `AI_ENABLED=false` by default. Future subscription gating will sit behind this flag.
- Add a consent model (`user.aiConsentAt`, nullable) even though nothing uses it yet.

## Security checklist
- Helmet headers, rate limiting on auth endpoints, input validation on every route with Zod.
- Parameterized queries only (Prisma), no raw SQL with interpolation.
- Dependency audit in CI; no secrets in git.

## Accessibility and quality
- WCAG 2.1 AA: colour contrast, keyboard navigation, focus rings, ARIA labels on icon-only buttons.
- Respect `prefers-reduced-motion` and `prefers-color-scheme`.
- Lighthouse PWA and accessibility scores of 90+ on the dashboard.

## Repository layout
_(Section was empty in the brief as provided; still to be decided.)_
