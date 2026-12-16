"use client";

import { Cell, Pie, PieChart } from "recharts";

export interface DonutSlice {
  key: string;
  value: number;
  hue: string; // hue class suffix: peri, sky, mint, apricot, neutral
}

/**
 * Month breakdown ring. Segments take their colour from the hue classes, a
 * selected segment stays full strength while the rest step back, and the
 * centre carries the total. Decorative to assistive tech: the legend beside
 * it carries the same numbers as buttons.
 */
export function Donut({
  slices,
  active,
  size = 200,
  center,
  caption,
}: {
  slices: DonutSlice[];
  active: string | null;
  size?: number;
  center: string;
  caption: string;
}) {
  const thick = Math.round(size * 0.13);
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} aria-hidden>
      <PieChart width={size} height={size}>
        <Pie
          data={slices}
          dataKey="value"
          nameKey="key"
          cx="50%"
          cy="50%"
          innerRadius={size / 2 - thick}
          outerRadius={size / 2}
          paddingAngle={slices.length > 1 ? 2.5 : 0}
          cornerRadius={thick / 2}
          startAngle={90}
          endAngle={-270}
          stroke="none"
          isAnimationActive={false}
        >
          {slices.map((s) => (
            <Cell
              key={s.key}
              className={`hue-${s.hue}`}
              // "Other" is a catch-all, so it gets a quiet grey rather than the neutral ink.
              fill={s.hue === "neutral" ? "var(--text-3)" : "var(--h)"}
              fillOpacity={active === null || active === s.key ? 1 : 0.22}
              style={{ transition: "fill-opacity 160ms ease-out" }}
            />
          ))}
        </Pie>
      </PieChart>
      <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
        <div>
          <div className="num text-[1.35rem] font-bold leading-none tracking-[-0.03em]">{center}</div>
          <div className="mt-1 text-[0.7rem] font-semibold text-text-2">{caption}</div>
        </div>
      </div>
    </div>
  );
}
