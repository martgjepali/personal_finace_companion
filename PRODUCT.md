# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

Responsive web app, installable as a PWA, designed phone-first. No native mobile apps in v1.

## Stack

User-specified (full detail in [SPEC.md](SPEC.md)):

- Backend: Node.js, TypeScript, Express or Fastify, Zod validation. Runtime: latest Node.js LTS (Node 26 as of December 2026), per the user.
- Database: PostgreSQL 16 with Prisma ORM and migrations.
- Frontend framework: **Next.js** (App Router, TypeScript), replacing the spec's Vite + React Router. TanStack Query still available for client data. Open: whether the API stays a separate Express/Fastify service or moves into Next.js route handlers.
- Styling: Tailwind CSS. Icons: lucide-react. Motion: Framer Motion. Charts: Recharts or ECharts.
- Auth: email + password (argon2id), HTTP-only secure cookie sessions, CSRF protection.
- Testing: Vitest, Supertest, Playwright.
- Infra: Docker Compose (`web`, `api`, `db`), `.env.example`, no committed secrets.
- i18n: react-i18next, English and Albanian from day one.

## Users

Individuals managing their own money by hand who want one clear picture of what they have, what is coming in, what is going out, their subscriptions, and their debts. Their job is to understand where they stand today and in the next 30 to 90 days, catch bills and renewals before they land, and steadily pay down debt and build savings. Primary market includes Albanian speakers handling both lek (ALL) and euro (EUR). Secondary audiences not yet defined.

## Product Purpose

A personal finance companion that turns manually entered money data into an icon-first map of the user's finances, with forecasts and an upcoming-items timeline. It should feel like something people enjoy opening, while never making money feel like a game of spending. Success means users log regularly, see upcoming shortfalls in time, pay on time, and reduce debt.

Working title: "Personal Finance Companion". Final product name undecided.

## Positioning

**Open decision.** The user has not chosen a positioning. Candidate differentiators already present in the spec, not yet confirmed as the pitch:

- Gamification that rewards only healthy behaviour (logging, planning, paying on time, reducing debt, saving), with no streak punishment.
- A ledger, not a wallet: no bank logins, no money movement, manual entry and CSV only.
- Bilingual English/Albanian with ALL/EUR and user-entered exchange rates from day one.

## Operating Context

- Used on phones most of the time, also on desktop; installed to the home screen as a PWA.
- Data arrives by manual entry and CSV import (column mapping, preview, duplicate detection, confirm before write).
- Users reconcile account balances against their real bank or cash; stale balances trigger a reconcile prompt.
- Recurring items (income, expenses, subscriptions, debt payments) drive projected occurrences and the forecast.

## Capabilities and Constraints

**Core surfaces (v1):**
1. Dashboard, called "Your Map": hero cards (total cash, money in next 30 days, money out next 30 days, lowest projected balance and date, debt total, subscriptions per month), a "Coming up" timeline with overdue badges, and a 30/90-day forecast line with due-date markers.
2. Income: sources with icons and colours, logged payments, this month vs last month.
3. Expenses: one-off and recurring, category icons, mark as paid, monthly breakdown donut.
4. Subscriptions: card grid, brand-neutral icon picker, renewal countdown, monthly and yearly totals, cancel-link button.
5. Debts: per-debt progress ring (percent paid), payoff timeline at minimum vs extra payment (slider), snowball vs avalanche comparison explained in plain words.
6. Accounts: balance snapshots with balance date, reconcile prompt when stale.
7. CSV import.
8. Settings: currency defaults, locale, timezone, notifications, JSON data export, full account deletion.
9. Trophy Room: locked (silhouette) and unlocked achievement badges.

**Non-goals (v1):** no bank connections or open banking; no payments, transfers, or held funds; no AI calls; no native apps.

**Money rules (non-negotiable):** amounts stored as integer minor units, never floats; every amount carries an ISO 4217 currency; ALL and EUR in v1 with dated, user-entered exchange rates; dates stored in UTC and shown in the user's timezone; one tested recurrence utility for all recurring items.

**Gamification rules:** achievements are data-driven (code, EN/SQ title and description, icon, bronze/silver/gold tier, server-side criteria key). Approved examples: First Map, Income Logged, On Time Hero, Renewal Radar, Debt Slayer (25/50/100%), Rainy Day, Clean Books. Forbidden: achievements or streaks for spending, for not spending, or that penalise a missed day. Missed days get a gentle "welcome back", never a broken streak. Optional level/XP derives from achievements only, never from transaction volume. Unlock celebrations are short and skippable.

**Icon-first rules:** every list item, card, and nav entry has an icon; curated picker of at least 60 icons across home, food, transport, health, education, travel, bills, leisure, savings, and income types; icons plus short labels, details in tooltips; hover and press feedback under 150 ms; empty states use an icon and one clear call to action.

**Privacy and security:** encrypt free text, account names, and creditor names at rest (AES-256-GCM, versioned key from env); amounts stay plain for SQL aggregates, with the trade-off documented in SECURITY.md; never log amounts, names, or account data; every user-owned row scoped by userId in every query; Helmet, auth rate limiting, Zod on every route, no interpolated raw SQL, dependency audit in CI.

**AI-ready hooks only:** `AssistantProvider` interface with a `NullProvider`, a pseudonymised `aiContext` builder with tests, `AI_ENABLED=false` flag, nullable `user.aiConsentAt`.

**Terminology:** "Your Map" (dashboard), "Coming up" (timeline), "Trophy Room" (achievements), "reconcile" (confirm a balance against reality).

**Undecided:** product name, positioning, secondary audiences, repository layout (the spec's section was cut off).

## Brand Commitments

No name, logo, or brand assets yet. Voice commitments from the spec: encouraging and gentle, never punitive; short labels over paragraphs; plain-language explanations of financial concepts (for example snowball vs avalanche).

**Binding visual references:** the user shared four reference images of dark-themed mobile finance apps when starting the project and asked that future design work use them as the reference. They show: a "Statistics" screen with a card summary, segmented donut and pie charts with coloured legends, and a lime income line chart; a "WealthWave" portfolio home with a total balance, sparkline, quick-action tiles, and a multi-line performance chart; a near-black banking home and analytics pair with a lime-green card, pill filters, and an income/outcome wave chart; and a black and lime wallet set with balance card, budget progress bar, transaction list, keypad, and a bar chart with one highlighted bar. new-work turns these into the visual world; they are references, not designs to copy.

## Evidence on Hand

None yet: no real user data, testimonials, screenshots, or metrics. Seed data (expense categories, achievements) will be authored as part of the build. Do not fabricate user counts, ratings, testimonials, or savings claims.

## Product Principles

1. **Clarity before cleverness.** The user should know where their money stands in one glance, mostly through icons and numbers.
2. **Reward care, never spending.** Every fun mechanic reinforces logging, planning, paying on time, reducing debt, or saving.
3. **Kind by default.** No guilt, no broken streaks, no alarmist copy; overdue items are flagged clearly but calmly.
4. **The user owns the ledger.** Manual control, full export, full deletion, minimal data exposure.
5. **Correct money, always.** Integer minor units, explicit currencies, dated exchange rates; no rounding surprises.

## Accessibility & Inclusion

- WCAG 2.1 AA: colour contrast, keyboard navigation, visible focus rings, ARIA labels on icon-only buttons.
- Respect `prefers-reduced-motion` (including achievement celebrations) and `prefers-color-scheme`.
- English and Albanian from day one; no hard-coded strings.
- Target Lighthouse PWA and accessibility scores of 90+ on the dashboard.
