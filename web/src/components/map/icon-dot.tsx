import { createElement } from "react";
import type { Hue } from "@/lib/ledger";
import { iconFor } from "@/lib/icons";

export function IconDot({ icon, hue, size = "md" }: { icon: string; hue: Hue | "neutral"; size?: "sm" | "md" | "lg" }) {
  const box = size === "lg" ? "size-12" : size === "sm" ? "size-8" : "size-10";
  const glyph = size === "lg" ? "size-[1.35rem]" : size === "sm" ? "size-4" : "size-[1.15rem]";
  return (
    <span className={`hue-${hue} icon-dot grid shrink-0 place-items-center rounded-full ${box}`} aria-hidden>
      {createElement(iconFor(icon), { className: glyph, strokeWidth: 1.9 })}
    </span>
  );
}
