import { createElement } from "react";
import { Lock } from "lucide-react";
import { iconFor } from "@/lib/icons";
import type { Hue } from "@/lib/ledger";
import type { Tier, TrophyDef } from "@/lib/trophies";

/** Tiers reach the screen as tinted circles (The Tint Not Fill Rule): bronze apricot, silver sky, gold lime. */
export const TIER_HUE: Record<Tier, Hue> = { bronze: "apricot", silver: "sky", gold: "lime" };

/**
 * A trophy medal. Unlocked: the icon inked in its tier hue on a tint, with a tier ring.
 * Locked: a silhouette (the same shape, no colour) with a small lock.
 */
export function TrophyBadge({ def, unlocked, size = "lg" }: { def: TrophyDef; unlocked: boolean; size?: "md" | "lg" | "xl" }) {
  const box = size === "xl" ? "size-20" : size === "lg" ? "size-16" : "size-12";
  const glyph = size === "xl" ? "size-9" : size === "lg" ? "size-7" : "size-5";
  const hue = TIER_HUE[def.tier];
  return (
    <span className={`relative grid shrink-0 place-items-center ${box}`} aria-hidden>
      {unlocked ? (
        <span className={`hue-${hue} icon-dot trophy-ring grid size-full place-items-center rounded-full`}>
          {createElement(iconFor(def.icon), { className: glyph, strokeWidth: 1.9 })}
        </span>
      ) : (
        <span className="grid size-full place-items-center rounded-full bg-surface-2 text-text-3">
          {createElement(iconFor(def.icon), { className: `${glyph} opacity-60`, strokeWidth: 1.9 })}
          <span className="absolute -bottom-0.5 -right-0.5 grid size-6 place-items-center rounded-full bg-surface shadow-card">
            <Lock className="size-3 text-text-2" strokeWidth={2.4} />
          </span>
        </span>
      )}
    </span>
  );
}
