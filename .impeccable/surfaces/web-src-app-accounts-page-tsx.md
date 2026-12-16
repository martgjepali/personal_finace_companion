---
version: 1
slug: "web-src-app-accounts-page-tsx"
primary_target: "web/src/app/accounts/page.tsx"
related_targets: []
---

# Accounts

- **Scope:** the Accounts screen (`/accounts`), phone-first, responsive to desktop. Inherits the world in DESIGN.md.
- **Mode:** Operate.
- **Audience and job:** someone who keeps manual balances (no bank logins) for a few accounts in ALL and EUR, and needs updating them to take seconds, so Your Map stays true.
- **Spec:** SPEC.md feature 6: balance snapshots with balance date; reconcile prompt when a balance is stale (STALE_AFTER_DAYS = 14).
- **Proof:** synthetic demo accounts (current, savings in EUR, cash wallet), labelled as demo data.
- **Constraints:** PRODUCT.md money rules (integer minor units, every amount carries its currency, user-entered dated rates); no judgement for a stale balance; EN/SQ; WCAG 2.1 AA; reduced motion; System/Light/Dark.

## Direction contract

**THESIS:** Balances as a running log of check-ins, so keeping them true feels like jotting a note rather than balancing books. Refuses the category default of a bank-style account table with red overdraft numbers.

**OWN-WORLD:** DESIGN.md unchanged: near-black ground, charcoal 24px cards, one lime signal (the Update action and today's check-in), pastel icon dots per account; apricot only as the gentle tint on a "time for a check" prompt.

**STORY:** The user sees the total across accounts, notices a soft prompt for an account not checked in two weeks, taps Update, types what is in it now (or taps "Still the same"), and watches a new check-in land at the top of the log with what changed since last time.

**FIRST VIEWPORT:** Phone 390px: "Accounts" title with the count, demo badge, total card (all accounts in the display currency, the EUR conversion line), any stale prompts with an Update button, then the "Check-ins" log grouped by day, each entry an icon dot, account name, change since the previous check-in, and the balance. Desktop: log on the left; on the right a column of account cards (latest balance, "checked N days ago", Update).

**FORM:** Check-in log, position 5 of the grounded list (assigned, THE ROLL), seed:30268fe138c5aed5.

**FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"

Signature interaction: the inline check-in form (amount field with currency, Save, "Still X") and the new entry settling at the top of the log; changes are shown as neutral "+/−" text, never red.
