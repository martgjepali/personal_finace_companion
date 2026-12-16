---
name: Personal Finance Companion
description: A clear, icon-first map of your money.
colors:
  night-ground: "#0e0f0c"
  charcoal-card: "#1a1b18"
  charcoal-raised: "#242521"
  charcoal-well: "#2e2f2a"
  charcoal-line: "#2b2c27"
  chalk-text: "#f2f3ec"
  chalk-text-2: "#a7a99f"
  chalk-text-3: "#8d8f85"
  signal-lime: "#d2f45c"
  on-lime: "#15160f"
  periwinkle: "#9ba1ff"
  coral: "#ff8f80"
  mint: "#74d495"
  sky: "#8fcdf5"
  apricot: "#ffbd70"
  paper-ground: "#f2f2ec"
  paper-card: "#ffffff"
  paper-raised: "#ebece4"
  paper-well: "#e0e1d8"
  paper-line: "#dfe0d6"
  ink-text: "#15160f"
  ink-text-2: "#52544a"
  ink-text-3: "#64665c"
  lime-ink-day: "#4a6400"
  periwinkle-day: "#5b63d6"
  coral-day: "#c8473a"
  mint-day: "#2f8a4f"
  sky-day: "#2b78ad"
  apricot-day: "#8a4f00"
typography:
  display:
    fontFamily: "Manrope, ui-sans-serif, system-ui, sans-serif"
    fontSize: "3rem"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "-0.04em"
    fontFeature: "\"tnum\" 1, \"cv11\" 1"
  headline:
    fontFamily: "Manrope, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.03em"
  figure:
    fontFamily: "Manrope, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.03em"
    fontFeature: "\"tnum\" 1"
  title:
    fontFamily: "Manrope, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 700
    lineHeight: 1.5
    letterSpacing: "-0.025em"
  body:
    fontFamily: "Manrope, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.43
  label:
    fontFamily: "Manrope, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 700
    lineHeight: 1.33
  tab-label:
    fontFamily: "Manrope, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.68rem"
    fontWeight: 600
    lineHeight: 1.2
rounded:
  pill: "9999px"
  card: "1.5rem"
  inset: "1rem"
  mark: "0.75rem"
spacing:
  gutter-phone: "16px"
  gutter-tablet: "24px"
  gutter-desktop: "32px"
  card-pad: "20px"
  card-pad-wide: "24px"
  stack: "16px"
  column-gap-wide: "24px"
components:
  card:
    backgroundColor: "{colors.charcoal-card}"
    textColor: "{colors.chalk-text}"
    rounded: "{rounded.card}"
    padding: "24px"
  button-primary:
    backgroundColor: "{colors.signal-lime}"
    textColor: "{colors.on-lime}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "0 16px"
    height: "36px"
  button-quiet:
    backgroundColor: "{colors.charcoal-raised}"
    textColor: "{colors.chalk-text}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "8px 14px"
  button-quiet-hover:
    backgroundColor: "{colors.charcoal-well}"
  header-chip:
    backgroundColor: "{colors.charcoal-card}"
    textColor: "{colors.chalk-text}"
    typography: "{typography.body}"
    rounded: "{rounded.pill}"
    padding: "0 12px"
    height: "40px"
  segmented-track:
    backgroundColor: "{colors.charcoal-raised}"
    rounded: "{rounded.pill}"
    padding: "4px"
  segmented-option-selected:
    backgroundColor: "{colors.signal-lime}"
    textColor: "{colors.on-lime}"
    rounded: "{rounded.pill}"
    padding: "0 14px"
    height: "36px"
  segmented-option:
    textColor: "{colors.chalk-text-2}"
    rounded: "{rounded.pill}"
    padding: "0 14px"
    height: "36px"
  nav-item-active:
    backgroundColor: "{colors.signal-lime}"
    textColor: "{colors.on-lime}"
    rounded: "{rounded.pill}"
    height: "44px"
  tab-bar:
    backgroundColor: "{colors.charcoal-card}"
    rounded: "{rounded.pill}"
    padding: "6px"
  icon-dot:
    rounded: "{rounded.pill}"
    size: "40px"
  timeline-row:
    rounded: "{rounded.inset}"
    padding: "8px"
  timeline-row-hover:
    backgroundColor: "{colors.charcoal-raised}"
    rounded: "{rounded.inset}"
  flow-pill:
    rounded: "{rounded.inset}"
    padding: "14px"
  range-track:
    backgroundColor: "{colors.charcoal-well}"
    rounded: "{rounded.pill}"
    height: "6px"
  range-thumb:
    backgroundColor: "{colors.chalk-text}"
    rounded: "{rounded.pill}"
    size: "24px"
  debt-card:
    backgroundColor: "{colors.charcoal-card}"
    rounded: "{rounded.card}"
    padding: "16px"
  debt-card-active:
    backgroundColor: "{colors.charcoal-raised}"
  legend-chip:
    textColor: "{colors.chalk-text-2}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "0 10px"
    height: "32px"
  legend-chip-active:
    backgroundColor: "{colors.charcoal-well}"
    textColor: "{colors.chalk-text}"
  stat-tile:
    backgroundColor: "{colors.charcoal-raised}"
    rounded: "{rounded.inset}"
    padding: "14px"
---

# Design System: Personal Finance Companion

## Overview

**Creative North Star: "The Evening Money Map"**

The system is a phone checked in the evening: a near-black ground, charcoal cards with generous 24px corners, and one signal lime that answers the only question that matters at a glance, "am I fine?". Everything else is quiet. Money is shown as a place you can read, not a feed you scroll: the forecast line is the centrepiece, and each bill, payday and renewal sits on it as a small tinted icon you can tap to find again in the list.

Daylight is the mirror, not a different product. The theme is a System / Light / Dark choice (header button on Your Map, saved per device; System follows `prefers-color-scheme`). An inline script sets `data-theme` on `<html>` and the single `theme-color` tag before first paint, so there is no flash. The light scheme lays the same structure on warm off-white paper, with the pastels deepened until they read as ink. The pastel set exists to tell categories and data series apart, never to decorate. Numbers carry the hierarchy: big, bold, tabular, tightly tracked, with the currency mark and fraction set smaller and dimmer so the whole amount lands first.

The build refuses the category default of a balance card followed by an undifferentiated transaction feed, and refuses alarm aesthetics: spending is periwinkle, not red. Red-adjacent coral is kept for things that are actually late or owed.

**Key Characteristics:**
- Near-black ground, charcoal cards, one lime signal; warm paper mirror in light mode.
- Pill everything: chips, toggles, nav, tab bar, buttons.
- Icon-in-circle as the universal atom, tinted from the item's hue.
- Big tabular numerals in Manrope bold with negative tracking.
- Soft ambient depth only; no hard edges, no borders on cards.

## Colors

One signal color on a neutral ground, plus five pastels that mean "which category", never "how good".

### Primary
- **Signal Lime** (#d2f45c): money in, "you're fine", and "you are here". Fills the selected segment, the active nav pill, the primary action (Mark paid, Back to your map), the lowest-point callout, the debt-free-month pill, the extra-payment slider fill, debt progress, and the dark-mode forecast line. Text on it is always **On-Lime** (#15160f).
- **Lime Ink, day** (#4a6400): the light-scheme stand-in wherever lime must be read as ink on paper (forecast line, positive amounts, focus ring, check marks). In dark mode the same role resolves to Signal Lime.

### Secondary (category and series hues)
- **Periwinkle** (#9ba1ff / day #5b63d6): money out, subscriptions. The outflow pill wears it.
- **Coral** (#ff8f80 / day #c8473a): overdue items and debt only. Overdue group heading, "N days late" lines, debt tile icon, and at most one debt's series hue on the Debts screen.
- **Mint** (#74d495 / day #2f8a4f): health and wellbeing categories.
- **Sky** (#8fcdf5 / day #2b78ad): utilities and connectivity; the language chip icon.
- **Apricot** (#ffbd70 / day #8a4f00): attention-without-alarm: demo-data badge, trophy count, stale-balance reconcile prompt.

### Neutral
- **Night Ground** (#0e0f0c) / **Paper Ground** (#f2f2ec): page background; also the browser `theme-color`.
- **Charcoal Card** (#1a1b18) / **Paper Card** (#ffffff): every card, header chip and the tab bar.
- **Charcoal Raised** (#242521) / **Paper Raised** (#ebece4): segmented tracks, row hover, quiet buttons, the paid/undo strip.
- **Charcoal Well** (#2e2f2a) / **Paper Well** (#e0e1d8): progress-bar track, quiet-button hover, scrollbar thumb.
- **Line** (#2b2c27 / #dfe0d6): the tab bar's hairline and tooltip border; cards carry no border.
- **Text tiers** (#f2f3ec, #a7a99f, #8d8f85 / #15160f, #52544a, #64665c): primary, secondary labels, tertiary metadata (axis ticks, fractions, currency marks, hints).

### Named Rules
**The One Signal Rule.** Lime is the only saturated fill on screen. If a second element wants a bright solid fill, it gets a tinted circle in its hue instead.

**The Calm Outflow Rule.** Spending is periwinkle. Coral appears only when something is late or is debt; a normal bill is never red.

**The Tint Not Fill Rule.** Category hues reach the surface as a 14% (light) or 18% (dark) `color-mix` tint behind an icon inked in the full hue; full-strength hue fills are limited to the small direction badges in the flow pills.

**The Series Hue Rule.** When debts (or any set of items) become chart series, each keeps its stored hue if no earlier item has claimed it; lime is never a series hue, coral appears at most once, and the rest take the first free hue of sky, periwinkle, mint, apricot, cycling that order once all are used. Hues follow the stored list, not the sort order, so a band, its legend chip and its card's icon dot keep one colour when the payoff method changes (`chartHues` in `debts-view.tsx`).

## Typography

**Sans Font:** Manrope (via `next/font`, latin + latin-ext), falling back to `ui-sans-serif, system-ui, sans-serif`. One family does everything; a rounded geometric sans that keeps numerals friendly at 3rem and legible at 11px. The body sets `"tnum" 1, "cv11" 1` globally so every figure aligns in columns.

### Hierarchy
- **Display** (700, 2.6rem phone / 3rem from 640px, line-height 1, -0.04em): the one hero figure per screen: total cash on the map (fraction and currency suffix drop to 1.5rem/1.875rem in tertiary text), the debt-free month and year on Debts (`clamp(1.9rem, 9.5vw, 3rem)` so a long month name never wraps at 390px).
- **Headline** (700, 1.25rem phone / 1.875rem, -0.03em): the page greeting and empty-state titles (1.5rem).
- **Figure** (700, 1.25rem phone / 1.5rem, -0.03em, tabular): tile amounts; flow-pill amounts at 1.125rem.
- **Title** (700, 1rem, tight tracking): card titles ("Where your balance is heading", "Coming up").
- **Body** (600 for labels, 400 for prose, 0.875rem): row names, card subtitles, links.
- **Label** (700 or 600, 0.75rem): day-group headings, buttons, metadata, hints.
- **Tab label** (600, 0.68rem): phone tab bar only; the smallest size in the system.

**The Numbers Lead Rule.** Every money amount uses the `.num` treatment (tabular, -0.02em or tighter) and the true minus sign (U+2212). Lek shows whole units with an "L" suffix; euro shows cents, with "€" before the amount in English and after it in Albanian.

**The Plain Sentence Rule.** Money choices are named by what they do ("Smallest first", "Highest interest first", "Pay extra each month"); a technique name (snowball, avalanche) appears only as a trailing gloss in the help line ("Also called the snowball method."). Copy states outcomes ("Interest you skip", "Not paid off at this rate", "the balance isn't shrinking") and never judges the person.

## Layout

Phone-first, one column, cards stacked with a 16px gap. Page gutters are 16px on phone, 24px from 640px, 32px from 1024px; content caps at 78rem and centres.

- **Below 1024px:** no rail; a floating pill tab bar sits 12px from the screen edges and above the safe-area inset, and `main` reserves 7rem of bottom padding for it.
- **From 1024px:** a 15rem sticky left rail (brand mark, pill nav) replaces the tab bar.
- **From 1280px:** the map splits into a flexible main column and a 23rem right column ("Coming up", reconcile prompts), 24px apart. Debts uses the same split: plan card left, debt cards right (two columns of cards from 640px, one column again from 1280px).
- Inside cards: 20px padding on phone, 24px from 640px. Pairs (in/out pills, debt/subscription tiles) sit in a two-column grid at every width.
- Header respects `env(safe-area-inset-top)` with a 1.25rem minimum.

## Elevation & Depth

Depth is soft and ambient, never structural. Cards separate from the ground by tone first and a diffuse shadow second.

**Shadow Vocabulary:**
- **Card, light** (`0 1px 2px rgb(21 22 15 / 0.05), 0 8px 24px -12px rgb(21 22 15 / 0.12)`): every card, header chip, tab bar, chart tooltip.
- **Card, dark** (`0 1px 0 rgb(255 255 255 / 0.03) inset, 0 12px 32px -16px rgb(0 0 0 / 0.6)`): the same roles; a faint top highlight replaces the light-mode contact shadow.

The tab bar adds a 90% opaque surface with `backdrop-filter: blur(12px)` so content reads through as it scrolls under.

**The Tone Before Shadow Rule.** Hierarchy comes from ground, card, raised and well tones; a shadow never stands in for a missing tonal step, and nothing gets an offset or hard-edged shadow.

## Shapes

Two shape words: the pill and the soft card.
- **Pill** (fully rounded): buttons, chips, segmented tracks and options, nav items, the tab bar, progress bars, slider tracks and thumbs, legend chips, badges, the lowest-point and debt-free callouts.
- **Card** (24px radius): every top-level surface.
- **Inset** (16px radius): elements inside a card: flow pills, timeline rows, the paid/undo strip, tooltips.
- **Mark** (12px radius): the brand mark tile only.
- **Circle:** every icon container (32, 40, 48 or 64px).

Borders are rare: the tab bar's hairline, the tooltip, the dashed apricot outline of the demo badge, and one line-tone hairline inside the Debts plan card separating the chart from its controls. Lucide icons are drawn at stroke 1.9 for nav and icon dots, 2 to 2.6 for small action glyphs.

## Components

### Cards
Soft charcoal (or white) slabs, 24px radius, card shadow, no border. Tappable cards (debt, subscriptions tiles) take the raised tone on hover and press to `scale(0.985)` over 150ms ease-out; a trailing chevron nudges 2px right on hover.

### Buttons
- **Primary:** lime pill, on-lime 0.75rem bold text, 36px tall (44px for full-page actions), leading check or map glyph. Press scales to 0.985/0.98.
- **Quiet:** raised-tone pill, 0.75rem bold text, well tone on hover ("Reconcile", "Show N more").
- **Text:** secondary text that turns primary on hover ("Undo", "Across 3 accounts ›").

### Header chips
40px surface pills with card shadow: trophy count (apricot trophy glyph), language toggle (sky glyph), settings (circle). Raised tone on hover.

### Segmented control
Raised-tone pill track with 4px padding; options are pills (32px small, 36px default). The selected option is a lime pill that slides between options with a shared-layout animation; options are `role="radio"` in a labelled `radiogroup`.

Keyboard follows the radio-group pattern: one Tab stop (the selected option); arrows and Home/End move and select. On paper the selected pill carries a 1.5px inset lime-ink edge (`.seg-pill`, ~5.6:1 against the track); on charcoal the lime fill stands alone.

### Navigation
- **Rail (≥1024px):** 44px pill links, secondary text; the active one sits on a lime pill that slides between items.
- **Tab bar (<1024px):** floating pill, five 56px-tall items with icon over a 0.68rem label; active item on a sliding lime pill.

### Icon dot (signature atom)
A circle tinted with its hue at the tint percentage, holding a lucide glyph inked in the full hue. Sizes 32 / 40 / 48px with 16 / 18 / 22px glyphs. Overdue items switch to coral regardless of category.

### Flow pills
Inset-radius blocks tinted from lime (in) or periwinkle (out) over the card; a 28px solid hue circle with a direction arrow, a bold label, a tabular amount (lime ink for money in), and a "next 30 days" sub-line.

### Forecast map (signature component)
A 232px area chart: lime-ink line at 2.75px over a lime-ink gradient fading from 22% to 0. Ticks are 11px semibold tertiary text, no axis lines. The lowest point gets a dashed lime guide and a lime pill callout with the amount in 12.5px heavy tabular text. Events sit on the line as 11px-radius icon markers on a surface halo; markers closer than 28px merge into one with a small count badge. Markers are focusable buttons with a ring drawn on focus; tapping one highlights its row in "Coming up" (lime-ink 2px ring on raised tone) and scrolls to it, respecting reduced motion.

### Coming up timeline
Rows grouped under 0.75rem bold day headings (coral "Overdue" group first). Each row: icon dot, bold name, kind or "N days late" line, signed tabular amount. Hover and selection take the raised tone. Overdue rows carry a right-aligned primary "Mark paid" pill; paying shows an animated paid/undo strip.

### Hero date
Card label in 0.875rem semibold secondary text ("Debt-free by"), then the full month and year in Display, first letter capitalised. Beside it on the shared baseline (wrapping beneath on a narrow phone), "N months sooner" in 0.875rem bold lime ink, shown only when the extra payment actually moves the date. A secondary tabular line follows: amount left and percent paid off. With no reachable date the figure becomes "No debt-free date yet" and a raised-tone inset note explains in one sentence.

### Melt chart (signature component)
A stacked area chart, one band per debt in its series hue: stroke 1.75px at full hue, fill at 45% opacity. Longest-running debt sits at the bottom so bands melt off the top. A band's value turns null after its payoff month, so it ends there instead of tracing the stack, and a 4px hue end dot with a 2px surface ring marks where it ends. The debt-free month gets a lime pill (26px, 12.5px heavy on-lime text) at the top, clamped inside the plot, with a dashed lime-ink connector (2 4, 60%) down to a 5px lime dot on zero. X ticks: "Now" plus Januaries thinned to about one per 56px, always keeping the last; 11px semibold tertiary, no axis lines, Y hidden. Height 210px, or 280px once the chart is at least 560px wide. Hovering shows the month and stacked total in the inset tooltip. Highlighting a debt raises its fill to 70% and dims the others to 8% fill and 30% stroke. Never longer than ten years when the plan stalls.

### Legend chips
32px pills under the chart, one per debt in card order: an 8px hue dot and a bold 0.75rem name in secondary text. Hover takes the raised tone; pressed (`aria-pressed`) takes the well tone with primary text and highlights the band.

### Range slider
Native `input[type=range]` styled as `.range`: a 6px pill track filled with Signal Lime up to the thumb (`--fill` set inline) and the well tone after it. The 24px thumb is a text-tone disc inside a 5px lime ring (light on charcoal, ink on paper) and grows to 1.12 while held; focus draws a 2px lime-ink outline 3px out. The label sits left, the signed tabular amount right, and the min and max amounts in 0.7rem tertiary text beneath. Currency switches keep the chosen amount, snapped to the new step.

### Debt card
A tappable card (16px padding, 14px gap): 40px icon dot in the series hue; bold name with the tabular balance flush right; a 6px lime progress bar on the well tone; "N% paid off" in secondary text with "Paid off Mon YYYY" in primary text flush right; then rate ("6.9% a year" or "No interest") and monthly payment in 0.75rem secondary text. Press scales to 0.985; selected takes the raised tone with the 2px lime-ink ring shared with timeline rows and lights its band. Cards are listed in payoff order.

### Stat tiles
Paired inset tiles in a two-column grid: a raised-tone tile for a neutral figure ("Interest from here") and a lime-tinted tile (`color-mix` at the tint percentage over the surface) with the figure in lime ink for money kept ("Interest you skip"). 0.75rem bold secondary label over a 1.125rem bold tabular figure.

### Badges and prompts
Demo badge: dashed apricot outline pill, bold apricot text. Reconcile prompt: apricot icon dot, bold title, small body, quiet pill action.

## Do's and Don'ts

### Do:
- **Do** reserve Signal Lime (#d2f45c) for money in, "you're fine", selection and the one primary action per region, always with On-Lime (#15160f) text.
- **Do** put every category or event in an icon dot: a 14% (light) / 18% (dark) hue tint with the glyph inked in the full hue.
- **Do** set money in Manrope bold, tabular, negatively tracked, with the true minus sign and the currency mark smaller and dimmer than the whole amount.
- **Do** use pills for every control and 24px-radius cards for every surface; 16px radius for anything nested inside a card.
- **Do** mirror every dark token in the light scheme with deepened hues (lime becomes #4a6400 wherever it is read as ink).
- **Do** keep transitions at 150ms and let shared-layout pills slide; collapse all motion under `prefers-reduced-motion`.
- **Do** give chart series hues by the Series Hue Rule, so a debt's band, legend chip and icon dot always share one colour.
- **Do** name a money choice by what it does, with the technique name only as a trailing gloss.

### Don't:
- **Don't** show ordinary spending in coral or red; coral (#ff8f80 / #c8473a) is for overdue and debt only.
- **Don't** add a second saturated fill color; use a tint.
- **Don't** put borders on cards or use offset, hard-edged shadows.
- **Don't** lead a page with a balance card followed by an undifferentiated transaction feed; the forecast map is the page.
- **Don't** add labels above titles; card titles stand alone at 1rem bold.
- **Don't** use emoji or text glyphs as icons; icons come from the lucide registry.
- **Don't** show debt as a red total or use judging words ("behind", "bad debt"); debt is a shape that melts, in calm series hues.
