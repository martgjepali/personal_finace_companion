"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { Area, AreaChart, ReferenceDot, ReferenceLine, Tooltip, XAxis, YAxis } from "recharts";
import type { ForecastPoint, Occurrence } from "@/lib/ledger";
import type { Currency } from "@/lib/money";
import { formatMoney, money } from "@/lib/money";
import { iconFor } from "@/lib/icons";
import { fmtDay } from "./format";

interface Props {
  points: ForecastPoint[];
  markers: Occurrence[];
  lowest: { date: string; balance: number };
  currency: Currency;
  lang: string;
  today: string;
  active: string[];
  onSelect: (keys: string[]) => void;
  clusterLabel: (items: Occurrence[]) => string;
  todayLabel: string;
  ariaLabel: string;
  labelOf: (o: Occurrence) => string;
}

const HEIGHT = 232;
const MARGIN = { top: 42, right: 14, bottom: 4, left: 14 };
const R = 11; // marker radius; 2R + halo + gap = minimum spacing
const MARKER_GAP = 2 * R + 6;

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.round(e.contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return { ref, width };
}

export function ForecastChart({ points, markers, lowest, currency, lang, today, active, onSelect, ariaLabel, labelOf, clusterLabel, todayLabel }: Props) {
  const { ref, width } = useWidth<HTMLDivElement>();
  const reduce = useReducedMotion();
  const data = useMemo(() => points.map((p) => ({ date: p.date, v: p.balance / 100 })), [points]);
  const byDate = useMemo(() => new Map(data.map((d) => [d.date, d.v])), [data]);

  const values = data.map((d) => d.v);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pad = Math.max((max - min) * 0.35, max * 0.02);
  const domain: [number, number] = [min - pad, max + pad * 0.4];

  const step = points.length > 40 ? 21 : 7;
  const ticks = data.filter((_, i) => i % step === 0).map((d) => d.date);

  // Cluster markers in pixel space: anything closer than one marker width
  // merges into a single count marker, so no two tap targets ever overlap.
  const plotW = Math.max(width - MARGIN.left - MARGIN.right, 1);
  const clusters = useMemo(() => {
    const index = new Map(data.map((d, i) => [d.date, i]));
    const span = Math.max(data.length - 1, 1);
    const xOf = (day: string) => MARGIN.left + (plotW * (index.get(day) ?? 0)) / span;
    const sorted = markers
      .map((o) => ({ o, day: o.overdue ? today : o.date }))
      .sort((p, q) => p.day.localeCompare(q.day));
    const out: { day: string; x: number; items: Occurrence[] }[] = [];
    for (const { o, day } of sorted) {
      const x = xOf(day);
      const last = out.at(-1);
      if (last && x - last.x < MARKER_GAP) last.items.push(o);
      else out.push({ day, x, items: [o] });
    }
    return out;
  }, [markers, today, data, plotW]);
  const lowCluster = clusters.find((c) => c.day === lowest.date);

  const lowestLabel = formatMoney(money(lowest.balance, currency), lang);

  return (
    <div ref={ref} className="relative -mx-1" role="group" aria-label={ariaLabel}>
      {width > 0 && (
        <AreaChart width={width} height={HEIGHT} data={data} margin={MARGIN}>
          <defs>
            <linearGradient id="fc-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--lime-ink)" stopOpacity={0.22} />
              <stop offset="100%" stopColor="var(--lime-ink)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <XAxis
            dataKey="date"
            ticks={ticks}
            tickFormatter={(d: string) => (d === today ? todayLabel : fmtDay(d, lang))}
            axisLine={false}
            tickLine={false}
            tick={{ fill: "var(--text-3)", fontSize: 11, fontWeight: 600 }}
            interval={0}
            tickMargin={8}
          />
          <YAxis hide domain={domain} />
          <Tooltip
            cursor={{ stroke: "var(--text-3)", strokeDasharray: "3 4" }}
            content={({ active: on, payload }) =>
              on && payload?.length ? (
                <div className="rounded-2xl border border-line bg-surface px-3 py-2 text-xs shadow-card">
                  <div className="font-semibold text-text-2">{fmtDay(String(payload[0].payload.date), lang, { weekday: "short", day: "numeric", month: "short" })}</div>
                  <div className="num text-sm font-bold text-text">
                    {formatMoney(money(Math.round(Number(payload[0].value) * 100), currency), lang)}
                  </div>
                </div>
              ) : null
            }
          />
          <ReferenceLine x={lowest.date} stroke="var(--lime-ink)" strokeOpacity={0.5} strokeDasharray="2 4" />
          <Area
            type="monotone"
            dataKey="v"
            stroke="var(--lime-ink)"
            strokeWidth={2.75}
            fill="url(#fc-fill)"
            isAnimationActive={!reduce}
            animationDuration={450}
            animationEasing="ease-out"
            activeDot={{ r: 4, fill: "var(--lime-ink)", stroke: "var(--surface)", strokeWidth: 2 }}
          />

          {/* Lowest point: drawn under the markers and never takes the pointer. */}
          <ReferenceDot
            x={lowest.date}
            y={lowest.balance / 100}
            ifOverflow="visible"
            shape={(p: { cx?: number; cy?: number }) => {
              const cx = p.cx ?? 0;
              const cy = p.cy ?? 0;
              const w = lowestLabel.length * 7.4 + 22;
              const left = Math.min(Math.max(cx - w / 2, MARGIN.left - 4), MARGIN.left + plotW - w + 4);
              const top = 4;
              return (
                <g aria-hidden style={{ pointerEvents: "none" }}>
                  <line x1={cx} x2={cx} y1={top + 26} y2={MARGIN.top} stroke="var(--lime-ink)" strokeOpacity={0.5} strokeDasharray="2 4" />
                  {lowCluster ? (
                    <circle cx={cx} cy={cy} r={R + 5.5} fill="none" stroke="var(--lime-ink)" strokeWidth={2.5} />
                  ) : (
                    <circle cx={cx} cy={cy} r={6.5} fill="var(--surface)" stroke="var(--lime-ink)" strokeWidth={3} />
                  )}
                  <rect x={left} y={top} width={w} height={26} rx={13} fill="var(--lime)" />
                  <text x={left + w / 2} y={top + 17.5} textAnchor="middle" fontSize={12.5} fontWeight={800} fill="var(--on-lime)" style={{ fontVariantNumeric: "tabular-nums" }}>
                    {lowestLabel}
                  </text>
                </g>
              );
            }}
          />

          {clusters.map((c) => {
            const keys = c.items.map((o) => o.key);
            const isActive = keys.some((k) => active.includes(k));
            const single = c.items.length === 1 ? c.items[0] : null;
            // A merged marker wears its largest item's icon plus a count badge.
            const lead = [...c.items].sort((p, q) => Number(q.overdue) - Number(p.overdue) || Math.abs(q.signed.minor) - Math.abs(p.signed.minor))[0];
            const hue = lead.overdue ? "coral" : lead.flow.hue;
            return (
              <ReferenceDot
                key={c.day}
                x={c.day}
                y={byDate.get(c.day) ?? 0}
                ifOverflow="visible"
                shape={(p: { cx?: number; cy?: number }) => {
                  const cx = p.cx ?? 0;
                  const cy = p.cy ?? 0;
                  const Icon = iconFor(lead.flow.icon);
                  return (
                    <g
                      className={`marker hue-${hue} cursor-pointer`}
                      role="button"
                      tabIndex={0}
                      aria-label={single ? labelOf(single) : clusterLabel(c.items)}
                      aria-pressed={isActive}
                      onClick={() => onSelect(keys)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          onSelect(keys);
                        }
                      }}
                    >
                      <circle cx={cx} cy={cy} r={R + 2.5} fill="var(--surface)" />
                      <circle className="marker-ring" cx={cx} cy={cy} r={R + 2.5} fill="none" strokeWidth={2} />
                      <circle cx={cx} cy={cy} r={R} fill="var(--surface-2)" />
                      <circle cx={cx} cy={cy} r={R} fill="color-mix(in oklab, var(--h) 26%, transparent)" stroke={isActive ? "var(--h)" : "none"} strokeWidth={2} />
                      <Icon x={cx - R * 0.55} y={cy - R * 0.55} width={R * 1.1} height={R * 1.1} stroke="var(--h)" strokeWidth={2.1} aria-hidden />
                      {!single && (
                        <g aria-hidden>
                          <circle cx={cx + R * 0.8} cy={cy - R * 0.8} r={7} fill="var(--text)" stroke="var(--surface)" strokeWidth={1.5} />
                          <text x={cx + R * 0.8} y={cy - R * 0.8 + 3.4} textAnchor="middle" fontSize={9.5} fontWeight={800} fill="var(--surface)">
                            {c.items.length}
                          </text>
                        </g>
                      )}
                    </g>
                  );
                }}
              />
            );
          })}
        </AreaChart>
      )}
      {width === 0 && <div style={{ height: HEIGHT }} />}
    </div>
  );
}
