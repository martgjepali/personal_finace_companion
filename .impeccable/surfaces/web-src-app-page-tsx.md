---
version: 1
slug: "web-src-app-page-tsx"
primary_target: "web/src/app/page.tsx"
related_targets: []
---

# Your Map (dashboard)

- **Scope:** the signed-in home screen, phone-first, responsive to desktop.
- **Mode:** Operate.
- **Audience and job:** someone checking their money on their phone, often in the evening; wants to know what they have, what lands and leaves in the next 30/90 days, the lowest point ahead, debt and subscription load, and what to act on next.
- **Proof:** synthetic demo ledger (ALL and EUR, dated exchange rate), visibly labelled as demo data until the API exists.
- **Constraints:** PRODUCT.md money rules (integer minor units, explicit currency), EN/SQ, WCAG 2.1 AA, reduced motion, light scheme via prefers-color-scheme.
- **Open decisions:** API shape (separate service vs Next route handlers); real auth.

## Direction contract

**THESIS:** Your money as a map of the next month: the forecast line is the page, and every bill, payday and renewal sits on it as an icon. Refuses the category default of a balance card followed by an undifferentiated transaction feed.

**OWN-WORLD:** From the user's pinned references: near-black ground, charcoal cards with large 24px radii, a single lime that means "money in / you're fine", and a small pastel set (periwinkle, coral, mint, sky, apricot) used only for categories and data series. Pill chips and pill segmented controls. Big tabular numerals in a rounded geometric sans (Manrope). Icon-in-circle everywhere (lucide, 1.75 stroke). Light scheme mirrors it on warm off-white with the same pastels deepened for contrast.

**STORY:** The user sees total cash, then sees the line dip to its lowest point and the date, recognises which icons on the line cause it, scans "Coming up" for anything overdue, reconciles a stale account, and leaves calm.

**FIRST VIEWPORT:** Phone 390px: header (greeting, trophy count, settings), cash card with in/out 30-day pills, then the forecast map card (30/90 pill toggle, line with icon markers, lime callout on the lowest point) beginning above the fold. Desktop: left rail nav; cash card + forecast map spanning two-thirds, Coming up in a right column.

**FORM:** seed: none (pinned), "use those first images as reference" plus SPEC.md's Your Map definition (hero cards, Coming up timeline, 30/90-day forecast with due-date markers).

**FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"

Signature interaction: tapping an icon marker on the forecast (or a Coming up row) highlights its counterpart in the other view.
