"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Area, AreaChart, ReferenceDot, Tooltip, XAxis, YAxis } from "recharts";
import type { Hue } from "@/lib/ledger";
import type { Currency } from "@/lib/money";
import { formatMoney, money } from "@/lib/money";
import { addMonths } from "@/lib/payoff";
import { fmtMonth } from "@/components/map/format";

interface Props {
  series: Record<string, number>[];
  order: { id: string; hue: Hue; label: string }[]; // bottom of the stack first
  startMonth: string;
  freeMonth: string | null;
  lang: string;
  currency: Currency;
  active: string | null;
  ariaLabel: string;
  nowLabel: string;
}

const HEIGHT = 210;
const MARGIN = { top: 38, right: 10, bottom: 0, left: 10 };

export function MeltChart({ series, order, startMonth, freeMonth, lang, currency, active, ariaLabel, nowLabel }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  // Measure before the first paint so the reserved height already matches the chart.
  useLayoutEffect(() => {
    if (!ref.current) return;
    setWidth(Math.round(ref.current.getBoundingClientRect().width));
    const ro = new ResizeObserver(([e]) => setWidth(Math.round(e.contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);

  // After a debt reaches zero its value becomes null, so its band (and stroke)
  // stops at its own payoff month instead of tracing the stack above.
  const data = useMemo(
    () =>
      series.map((row, i) => ({
        i,
        month: addMonths(startMonth, i),
        ...Object.fromEntries(
          Object.entries(row).map(([k, v]) => [k, v === 0 && i > 0 && series[i - 1][k] === 0 ? null : v / 100]),
        ),
      })),
    [series, startMonth],
  );
  // Where each band ends: its payoff month, sitting on top of the bands below it.
  const ends = useMemo(() => {
    const out: { id: string; hue: Hue; i: number; y: number }[] = [];
    order.forEach((o, k) => {
      const i = series.findIndex((row, j) => j > 0 && row[o.id] === 0 && series[j - 1][o.id] > 0);
      if (i <= 0 || i === series.length - 1) return;
      const y = order.slice(0, k).reduce((a, b) => a + (series[i][b.id] ?? 0), 0) / 100;
      out.push({ id: o.id, hue: o.hue, i, y });
    });
    return out;
  }, [series, order]);
  const last = data.length - 1;
  // Year ticks: every January, plus today.
  const plotW = Math.max(width - MARGIN.left - MARGIN.right, 1);
  const height = width >= 560 ? 280 : HEIGHT;
  // "Now", then Januaries thinned to what fits (~56px a label), always keeping the last.
  const januaries = data.filter((d) => d.month.endsWith("-01") && d.i >= 4).map((d) => d.i);
  const room = Math.max(1, Math.floor(plotW / 56) - 1);
  const every = Math.ceil(januaries.length / room);
  const kept = januaries.filter((_, k) => (januaries.length - 1 - k) % every === 0);
  const ticks = [0, ...kept];
  const yearOf = (i: number) => (i === 0 ? nowLabel : data[i]?.month.slice(0, 4));
  const label = freeMonth ? fmtMonth(freeMonth, lang) : "";

  return (
    <div ref={ref} className="relative -mx-1" role="img" aria-label={ariaLabel}>
      {width > 0 && (
        <AreaChart width={width} height={height} data={data} margin={MARGIN}>
          <XAxis
            dataKey="i"
            type="number"
            domain={[0, last]}
            ticks={ticks}
            tickFormatter={yearOf}
            interval={0}
            axisLine={false}
            tickLine={false}
            tick={{ fill: "var(--text-3)", fontSize: 11, fontWeight: 600 }}
            tickMargin={8}
          />
          <YAxis hide domain={[0, "dataMax"]} />
          <Tooltip
            cursor={{ stroke: "var(--text-3)", strokeDasharray: "3 4" }}
            content={({ active: on, payload }) => {
              if (!on || !payload?.length) return null;
              const row = payload[0].payload as Record<string, number | string>;
              const total = order.reduce((a, o) => a + Number(row[o.id] ?? 0), 0);
              return (
                <div className="rounded-2xl border border-line bg-surface px-3 py-2 text-xs shadow-card">
                  <div className="font-semibold text-text-2">{fmtMonth(String(row.month), lang)}</div>
                  <div className="num text-sm font-bold">{formatMoney(money(Math.round(total * 100), currency), lang)}</div>
                </div>
              );
            }}
          />
          {order.map((o) => {
            const dim = active !== null && active !== o.id;
            return (
              <Area
                key={o.id}
                className={`hue-${o.hue}`}
                type="monotone"
                dataKey={o.id}
                stackId="debt"
                stroke="var(--h)"
                strokeWidth={dim ? 1 : 1.75}
                strokeOpacity={dim ? 0.3 : 1}
                fill="var(--h)"
                fillOpacity={dim ? 0.08 : active === o.id ? 0.7 : 0.45}
                isAnimationActive={false}
                activeDot={false}
                name={o.label}
              />
            );
          })}
          {ends.map((e) => (
            <ReferenceDot
              key={e.id}
              x={e.i}
              y={e.y}
              ifOverflow="visible"
              shape={(p: { cx?: number; cy?: number }) => (
                <circle
                  className={`hue-${e.hue}`}
                  cx={p.cx}
                  cy={p.cy}
                  r={4}
                  fill="var(--h)"
                  stroke="var(--surface)"
                  strokeWidth={2}
                  opacity={active !== null && active !== e.id ? 0.3 : 1}
                  aria-hidden
                />
              )}
            />
          ))}
          {freeMonth && (
            <ReferenceDot
              x={last}
              y={0}
              ifOverflow="visible"
              shape={(p: { cx?: number; cy?: number }) => {
                const cx = p.cx ?? 0;
                const cy = p.cy ?? 0;
                const w = label.length * 7.4 + 22;
                const left = Math.min(Math.max(cx - w / 2, MARGIN.left - 4), MARGIN.left + plotW - w + 4);
                return (
                  <g aria-hidden style={{ pointerEvents: "none" }}>
                    <line x1={cx} x2={cx} y1={30} y2={cy} stroke="var(--lime-ink)" strokeOpacity={0.6} strokeDasharray="2 4" />
                    <circle cx={cx} cy={cy} r={5} fill="var(--lime)" stroke="var(--lime-ink)" strokeWidth={1.5} />
                    <rect x={left} y={4} width={w} height={26} rx={13} fill="var(--lime)" />
                    <text x={left + w / 2} y={21.5} textAnchor="middle" fontSize={12.5} fontWeight={800} fill="var(--on-lime)">
                      {label}
                    </text>
                  </g>
                );
              }}
            />
          )}
        </AreaChart>
      )}
      {width === 0 && <div style={{ height: HEIGHT }} />}
    </div>
  );
}
