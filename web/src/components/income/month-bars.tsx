"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { Bar, BarChart, Cell, LabelList, XAxis, YAxis } from "recharts";
import type { Currency } from "@/lib/money";
import { formatMoney, money } from "@/lib/money";

export interface MonthBar {
  month: string; // "YYYY-MM"
  label: string; // "Dec"
  received: number; // minor units
  expected: number; // minor units, current month only
}

const HEIGHT = 190;

/** Six months of received income; the current month is solid lime with what's still expected stacked on top, dashed. */
export function MonthBars({ data, currency, lang, ariaLabel }: { data: MonthBar[]; currency: Currency; lang: string; ariaLabel: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    if (!ref.current) return;
    setWidth(Math.round(ref.current.getBoundingClientRect().width));
    const ro = new ResizeObserver(([e]) => setWidth(Math.round(e.contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);

  const last = data.length - 1;
  const rows = data.map((d, i) => ({ ...d, total: d.received + d.expected, i }));
  const label = (minor: number) => formatMoney(money(minor, currency), lang, { compact: true });

  return (
    <div ref={ref} className="-mx-1" role="img" aria-label={ariaLabel}>
      {width > 0 ? (
        <BarChart width={width} height={HEIGHT} data={rows} margin={{ top: 22, right: 4, bottom: 0, left: 4 }} barCategoryGap="22%">
          <XAxis
            dataKey="label"
            axisLine={false}
            tickLine={false}
            interval={0}
            tickMargin={8}
            tick={(p) => (
              <text
                x={Number(p.x)}
                y={Number(p.y) + 4}
                textAnchor="middle"
                fontSize={11.5}
                fontWeight={p.payload.index === last ? 800 : 600}
                fill={p.payload.index === last ? "var(--text)" : "var(--text-3)"}
              >
                {p.payload.value}
              </text>
            )}
          />
          <YAxis hide domain={[0, "dataMax"]} />
          <Bar dataKey="received" stackId="m" radius={[0, 0, 0, 0]} isAnimationActive={false}>
            {rows.map((r) => (
              <Cell
                key={r.month}
                // Past months in lime ink so they read on paper too; the current month is the one lime signal.
                fill={r.i === last ? "var(--lime)" : "var(--lime-ink)"}
                fillOpacity={r.i === last ? 1 : 0.3}
                // Round the top of a bar only when nothing is stacked on it.
                radius={(r.i === last && r.expected > 0 ? [0, 0, 6, 6] : 6) as unknown as number}
              />
            ))}
            {rows.length > 0 && (
              <LabelList
                dataKey="received"
                content={(p: { x?: number | string; y?: number | string; width?: number | string; index?: number }) => {
                  const r = rows[p.index ?? 0];
                  if (r.i === last && r.expected > 0) return null;
                  return (
                    <text
                      x={Number(p.x) + Number(p.width) / 2}
                      y={Number(p.y) - 7}
                      textAnchor="middle"
                      fontSize={11}
                      fontWeight={r.i === last ? 800 : 600}
                      fill={r.i === last ? "var(--text)" : "var(--text-2)"}
                    >
                      {r.received > 0 ? label(r.received) : ""}
                    </text>
                  );
                }}
              />
            )}
          </Bar>
          <Bar dataKey="expected" stackId="m" isAnimationActive={false}>
            {rows.map((r) => (
              <Cell
                key={r.month}
                fill="color-mix(in oklab, var(--lime) 14%, transparent)"
                stroke="var(--lime-ink)"
                strokeWidth={1.5}
                strokeDasharray="4 3"
                radius={[6, 6, 0, 0] as unknown as number}
              />
            ))}
            <LabelList
              dataKey="expected"
              content={(p: { x?: number | string; y?: number | string; width?: number | string; index?: number }) => {
                const r = rows[p.index ?? 0];
                if (r.expected <= 0) return null;
                return (
                  <text
                    x={Number(p.x) + Number(p.width) / 2}
                    y={Number(p.y) - 7}
                    textAnchor="middle"
                    fontSize={11}
                    fontWeight={800}
                    fill="var(--text)"
                  >
                    {label(r.total)}
                  </text>
                );
              }}
            />
          </Bar>
        </BarChart>
      ) : (
        <div style={{ height: HEIGHT }} />
      )}
    </div>
  );
}
