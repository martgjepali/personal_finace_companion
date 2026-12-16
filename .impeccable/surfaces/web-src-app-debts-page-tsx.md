---
version: 1
slug: "web-src-app-debts-page-tsx"
primary_target: "web/src/app/debts/page.tsx"
related_targets: []
---

# Debts

- **Scope:** the Debts screen (`/debts`), phone-first, responsive to desktop. Inherits the world in DESIGN.md.
- **Mode:** Operate.
- **Audience and job:** someone with anywhere from one to eight debts who mainly wants to know when they will be debt-free and how extra payments move that date.
- **Answers (2026-12-15):** main job "See when I'm debt-free"; debt count "Varies widely"; must not feel judged and must not use finance jargon.
- **Proof:** synthetic demo debts (car loan, credit card, family loan), labelled as demo data.
- **Constraints:** PRODUCT.md money rules; payoff math in integer minor units; plain words for snowball/avalanche; EN/SQ; WCAG 2.1 AA; reduced motion; light mirror.

## Direction contract

**THESIS:** Everything you owe as one shape that melts to zero, so the debt-free date is something you watch move. Refuses the category default of a red total over a list of loan rows.

**OWN-WORLD:** DESIGN.md unchanged: near-black ground, charcoal 24px cards, one lime signal for the debt-free date, slider and selection. Each debt's own pastel is its band in the stacked chart and its icon dot; no red totals, coral only as one debt's series hue.

**STORY:** The user reads the debt-free month, sees which band ends last, drags the extra-payment slider and watches the date and bands pull earlier, flips smallest-first versus highest-interest-first with a plain sentence each, and taps a debt card to light its band.

**FIRST VIEWPORT:** Phone 390px: "Debts" title, demo badge, then one hero card: "Debt-free by" label, big month and year, lime "N months sooner" when extra > 0, amount left and percent paid, the stacked melting chart with a lime pill on the debt-free month, legend, and the extra-payment slider. Debt cards begin below. Desktop: hero card left two-thirds with the plan controls, debt cards in the right column.

**FORM:** Melting bands, position 2 of the grounded list (dealt), seed:68b786db4be95443.

**FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"

Signature interaction: tapping a debt card (or legend chip) highlights its band and dims the rest; the slider re-runs the payoff live.
