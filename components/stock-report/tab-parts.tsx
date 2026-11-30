"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";

import { StockLogo } from "@/components/stock-logo";

import type { Outlet } from "./news-outlets";
import type { TrendPoint } from "./price-trend";
import { Details, NUM, ToneGlyph } from "./primitives";

/**
 * Small pieces the report tabs draw with (sections.tsx): an outlet's round mark, the price trend chart, a period's
 * return beside the S&P 500's, ranked bars for the rivals, and a list that shows three rows and folds the rest.
 */

function fin(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

// ─── News ────────────────────────────────────────────────────────────────────

/**
 * An outlet's round mark: its own icon, served from our domain (public/outlet-logos, fetched once by
 * scripts/fetch-outlet-logos.mjs), else its initials on its colour. Never fetched from the outlet or a favicon service.
 */
export function OutletMark({ outlet, size = 20 }: { outlet: Outlet; size?: number }) {
  const letters = outlet.initials.slice(0, 3);
  if (outlet.logo) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- a 64px icon from our own public folder; no optimisation needed.
      <img
        src={outlet.logo}
        alt=""
        aria-hidden="true"
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        className="inline-block shrink-0 rounded-full bg-white object-cover ring-1 ring-oa-border"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className="inline-grid shrink-0 place-items-center rounded-full font-sans font-semibold leading-none text-white ring-1 ring-oa-border"
      style={{ width: size, height: size, background: outlet.color, fontSize: letters.length >= 3 ? size * 0.34 : letters.length === 2 ? size * 0.4 : size * 0.5 }}
    >
      {letters}
    </span>
  );
}

// ─── Lists ───────────────────────────────────────────────────────────────────

/** The first `show` rows, then the rest behind one quiet "N more" toggle. */
export function TopRows({ rows, show = 3, track }: { rows: ReactNode[]; show?: number; track?: { section: string; ticker?: string } }) {
  if (rows.length <= show + 1) return <>{rows}</>;
  return (
    <>
      {rows.slice(0, show)}
      <Details summary={<span className="text-[13px] text-oa-muted-fg">{rows.length - show} more</span>} track={track}>
        {rows.slice(show)}
      </Details>
    </>
  );
}

// ─── Rivals ──────────────────────────────────────────────────────────────────

export type RankedItem = { ticker: string; value: number; isSelf: boolean };

/** "1st", "2nd", "3rd", "8th". */
export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${n % 10 === 1 ? "st" : n % 10 === 2 ? "nd" : n % 10 === 3 ? "rd" : "th"}`;
}

/** Best first: highest first, or lowest first when a lower figure is better (a P/E). */
export function rankItems(items: ReadonlyArray<RankedItem>, lowerIsBetter: boolean): RankedItem[] {
  return [...items].sort((a, b) => (lowerIsBetter ? a.value - b.value : b.value - a.value));
}

/** One row per company, best to worst, a bar for each figure on a shared zero line; the stock in the primary colour. */
export function RankedBars({ items, format, market }: { items: RankedItem[]; format: (value: number) => string; market: "US" | "IN" }) {
  const neg = Math.max(0, ...items.map((item) => -item.value));
  const pos = Math.max(0, ...items.map((item) => item.value));
  const total = neg + pos || 1;
  const zero = (neg / total) * 100;
  return (
    <ul className="flex flex-col">
      {items.map((item) => {
        const width = (Math.abs(item.value) / total) * 100;
        const up = item.value >= 0;
        const body = (
          <>
            <span className="flex min-w-0 items-center gap-2">
              <StockLogo ticker={item.ticker} market={market} size={18} atOnce />
              <span className={`oa-mono truncate text-[13px] ${item.isSelf ? "font-semibold text-oa-primary" : "font-medium text-oa-fg"}`}>{item.ticker}</span>
            </span>
            <span aria-hidden="true" className="relative h-2.5">
              {neg > 0 ? <span className="absolute inset-y-[-3px] w-px bg-oa-fg/30" style={{ left: `${zero}%` }} /> : null}
              <span
                className={`absolute inset-y-0 ${up ? "rounded-r-[3px]" : "rounded-l-[3px]"}`}
                style={{
                  left: up ? `${zero}%` : `${zero - width}%`,
                  width: `max(${width}%, 2px)`,
                  background: item.isSelf ? "var(--oa-primary)" : "color-mix(in srgb, var(--oa-muted-fg) 40%, transparent)",
                }}
              />
            </span>
            <span className={`${NUM} text-right text-[13px] ${item.isSelf ? "font-semibold text-oa-fg" : "text-oa-fg"}`}>{format(item.value)}</span>
          </>
        );
        const cls = "grid min-h-8 grid-cols-[5.5rem_minmax(0,1fr)_3.75rem] items-center gap-x-3 border-b border-oa-border px-3.5 py-1 last:border-b-0 sm:px-4";
        return (
          <li key={item.ticker}>
            {item.isSelf ? (
              <div className={`${cls} bg-oa-bg`}>{body}</div>
            ) : (
              <Link prefetch={false} href={`/stock/${item.ticker}`} className={`${cls} outline-none transition-colors hover:bg-oa-accent focus-visible:bg-oa-accent`}>
                {body}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}

// ─── Price trend ─────────────────────────────────────────────────────────────

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** The plot's own units: 0 at the top, 100 at the bottom, so every position is a percent of its drawn height. */
const PLOT_H = 100;
/** Labels at least this far apart, in percent of the plot's height: about 18px on a phone's 260px, 28px at 400px. */
const LABEL_GAP = 7;
/** The plot's height: taller from sm, where it has the width for it. */
const PLOT_HEIGHT_CLASS = "h-[260px] sm:h-[400px]";

/** The lines a reader can switch, in the order of the chips. Price is always drawn. */
export type TrendLineKey = "a20" | "a50" | "a200" | "sup" | "res";
export const TREND_LINES: Array<{ key: TrendLineKey; label: string; color: string; dashed?: boolean; on: boolean }> = [
  { key: "a20", label: "20-day", color: "color-mix(in srgb, var(--oa-fg) 32%, transparent)", on: false },
  { key: "a50", label: "50-day", color: "var(--oa-primary)", on: true },
  { key: "a200", label: "200-day", color: "color-mix(in srgb, var(--oa-fg) 60%, transparent)", on: true },
  { key: "sup", label: "Support", color: "var(--signal-bullish)", dashed: true, on: false },
  { key: "res", label: "Resistance", color: "var(--signal-bearish)", dashed: true, on: false },
];

function fmtDay(iso: string): string {
  return `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${Number(iso.slice(8, 10))}`;
}

/** Labels at the right edge, pushed apart so none overlap, kept inside the plot. */
export function spreadLabels(ys: number[], gap: number, height: number): number[] {
  const order = ys.map((y, index) => ({ y, index })).sort((a, b) => a.y - b.y);
  const placed: number[] = [];
  for (const item of order) placed.push(Math.max(item.y, placed.length ? placed[placed.length - 1]! + gap : -Infinity));
  // Run off the bottom: shift the stack up as a whole, keeping the gaps.
  const over = placed.length ? placed[placed.length - 1]! - (height - gap / 2) : 0;
  if (over > 0) for (let i = placed.length - 1; i >= 0; i -= 1) placed[i] = Math.min(placed[i]! - over, i < placed.length - 1 ? placed[i + 1]! - gap : Infinity);
  const out = new Array<number>(ys.length);
  order.forEach((item, rank) => (out[item.index] = Math.max(gap / 2, placed[rank]!)));
  return out;
}

/**
 * Six months of closes with the 20-, 50- and 200-day averages and support and resistance, each switched on or off by
 * its chip above the plot (price, the 50- and 200-day on to start). Every drawn line is named with its value at the
 * right edge, the labels pushed apart so none overlap. Hover or touch shows the day's close and the drawn averages.
 */
export function PriceTrendChart({
  points,
  averages,
  levels,
  format,
}: {
  points: TrendPoint[];
  /** The averages' current values as the page states them (the technicals feed), for the labels. */
  averages: { sma20?: number | null; sma50?: number | null; sma200?: number | null };
  levels: { support?: number | null; resistance?: number | null };
  format: (value: number) => string;
}) {
  const plot = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [shown, setShown] = useState<Record<TrendLineKey, boolean>>(() => Object.fromEntries(TREND_LINES.map((line) => [line.key, line.on])) as Record<TrendLineKey, boolean>);

  // Which lines exist at all: an average needs at least two points, a level a positive figure.
  const available = useMemo(() => {
    const has = (key: "a20" | "a50" | "a200") => points.filter((point) => fin(point[key])).length >= 2;
    return {
      a20: has("a20"),
      a50: has("a50"),
      a200: has("a200"),
      sup: fin(levels.support) && levels.support > 0,
      res: fin(levels.resistance) && levels.resistance > 0,
    } as Record<TrendLineKey, boolean>;
  }, [points, levels.support, levels.resistance]);

  const model = useMemo(() => {
    const on = (key: TrendLineKey) => available[key] && shown[key];
    const lastOf = (key: "a20" | "a50" | "a200") => [...points].reverse().find((point) => fin(point[key]))?.[key] ?? null;
    const ends: Record<"a20" | "a50" | "a200", number | null> = {
      a20: fin(averages.sma20) ? averages.sma20 : lastOf("a20"),
      a50: fin(averages.sma50) ? averages.sma50 : lastOf("a50"),
      a200: fin(averages.sma200) ? averages.sma200 : lastOf("a200"),
    };
    const averageLines = (["a200", "a50", "a20"] as const).filter(on).map((key) => ({
      key,
      spec: TREND_LINES.find((line) => line.key === key)!,
      values: points.map((point) => point[key]),
      end: ends[key],
    }));
    const levelLines = (["res", "sup"] as const).filter(on).map((key) => ({
      key,
      spec: TREND_LINES.find((line) => line.key === key)!,
      value: (key === "sup" ? levels.support : levels.resistance) as number,
    }));
    const closes = points.map((point) => point.c);
    // The scale fits what is drawn, so switching a line off gives the rest the room.
    const drawn = [...closes, ...averageLines.flatMap((line) => line.values.filter(fin)), ...levelLines.map((line) => line.value)];
    let lo = Math.min(...drawn);
    let hi = Math.max(...drawn);
    const pad = (hi - lo) * 0.06 || hi * 0.02 || 1;
    lo -= pad;
    hi += pad;
    const n = points.length;
    const x = (index: number) => (n > 1 ? (index / (n - 1)) * 1000 : 500);
    const y = (value: number) => ((hi - value) / (hi - lo)) * PLOT_H;
    const path = (values: Array<number | null>) => {
      let d = "";
      let pen = false;
      values.forEach((value, index) => {
        if (!fin(value)) {
          pen = false;
          return;
        }
        d += `${pen ? "L" : "M"}${x(index).toFixed(1)},${y(value).toFixed(2)} `;
        pen = true;
      });
      return d;
    };
    const labels = [
      { key: "price", text: "Price", value: closes[n - 1]!, color: "var(--oa-fg)", strong: true, dashed: false },
      ...averageLines.filter((line) => fin(line.end)).map((line) => ({ key: line.key, text: line.spec.label, value: line.end!, color: line.spec.color, strong: false, dashed: false })),
      ...levelLines.map((line) => ({ key: line.key, text: line.spec.label, value: line.value, color: line.spec.color, strong: false, dashed: true })),
    ];
    const ys = spreadLabels(labels.map((label) => y(label.value)), LABEL_GAP, PLOT_H);
    const months: Array<{ at: number; text: string }> = [];
    points.forEach((point, index) => {
      if (index === 0) return;
      if (point.d.slice(0, 7) === points[index - 1]!.d.slice(0, 7)) return;
      const at = (x(index) / 1000) * 100;
      if (at > 96) return;
      if (months.length && at - months[months.length - 1]!.at < 9) return;
      months.push({ at, text: MONTHS[Number(point.d.slice(5, 7)) - 1] ?? "" });
    });
    return { averageLines, levelLines, path, x, y, labels, ys, months, closes };
  }, [points, averages.sma20, averages.sma50, averages.sma200, levels.support, levels.resistance, shown, available]);

  const n = points.length;
  const onMove = (clientX: number) => {
    const box = plot.current?.getBoundingClientRect();
    if (!box || box.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (clientX - box.left) / box.width));
    setHover(Math.round(ratio * (n - 1)));
  };
  const hovered = hover != null ? points[hover] : null;
  const hoverAt = hover != null ? (model.x(hover) / 1000) * 100 : 0;
  const first = points[0]!;
  const last = points[n - 1]!;
  const summary = `Price from ${fmtDay(first.d)} to ${fmtDay(last.d)}, ${format(first.c)} to ${format(last.c)}. ${model.labels
    .filter((label) => label.key !== "price")
    .map((label) => `${label.text} ${format(label.value)}`)
    .join(", ")}.`;
  const chips = TREND_LINES.filter((line) => available[line.key]);

  return (
    <div className="px-3.5 pb-3 pt-2.5 sm:px-4">
      <div className="mb-2.5 flex flex-wrap items-center gap-1.5" role="group" aria-label="Lines on the chart">
        <span className="inline-flex h-7 items-center gap-1.5 rounded-full border border-oa-border px-2.5 text-[12.5px] font-medium text-oa-fg">
          <span aria-hidden="true" className="inline-block h-0 w-3" style={{ borderTop: "2px solid var(--oa-fg)" }} />
          Price
        </span>
        {chips.map((line) => {
          const on = shown[line.key];
          return (
            <button
              key={line.key}
              type="button"
              aria-pressed={on}
              onClick={() => setShown((state) => ({ ...state, [line.key]: !state[line.key] }))}
              className={`inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[12.5px] outline-none transition-colors focus-visible:bg-oa-accent ${
                on ? "border-oa-border bg-oa-accent font-medium text-oa-fg" : "border-dashed border-oa-border text-oa-muted-fg hover:bg-oa-accent"
              }`}
            >
              <span
                aria-hidden="true"
                className="inline-block h-0 w-3"
                style={{ borderTop: `2px ${line.dashed ? "dashed" : "solid"} ${line.color}`, opacity: on ? 1 : 0.45 }}
              />
              {line.label}
            </button>
          );
        })}
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_7.75rem] gap-x-2.5">
        <div
          ref={plot}
          className={`relative touch-pan-y ${PLOT_HEIGHT_CLASS}`}
          role="img"
          aria-label={summary}
          onPointerMove={(event) => onMove(event.clientX)}
          onPointerDown={(event) => onMove(event.clientX)}
          onPointerLeave={() => setHover(null)}
        >
          <svg viewBox={`0 0 1000 ${PLOT_H}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
            {model.levelLines.map((line) => (
              <line key={line.key} x1="0" x2="1000" y1={model.y(line.value)} y2={model.y(line.value)} stroke={line.spec.color} strokeOpacity="0.8" strokeWidth="1.25" strokeDasharray="5 5" vectorEffect="non-scaling-stroke" />
            ))}
            {model.averageLines.map((line) => (
              <path key={line.key} d={model.path(line.values)} fill="none" stroke={line.spec.color} strokeWidth={line.key === "a20" ? 1.25 : 1.75} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            ))}
            <path d={model.path(model.closes)} fill="none" stroke="var(--oa-fg)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            {hover != null ? (
              <line x1={model.x(hover)} x2={model.x(hover)} y1="0" y2={PLOT_H} stroke="var(--oa-muted-fg)" strokeOpacity="0.6" strokeWidth="1" vectorEffect="non-scaling-stroke" />
            ) : null}
          </svg>
          <span
            aria-hidden="true"
            className="absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-oa-card bg-oa-fg"
            style={{ left: "100%", top: `${model.y(last.c)}%` }}
          />
          {hovered ? (
            <>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-oa-card bg-oa-fg"
                style={{ left: `${hoverAt}%`, top: `${model.y(hovered.c)}%` }}
              />
              <span
                className="pointer-events-none absolute top-1 z-10 min-w-[8.5rem] rounded-md border border-oa-border bg-oa-card px-2.5 py-1.5 text-[12px] leading-[18px] text-oa-fg shadow-sm"
                style={hoverAt > 60 ? { right: `${100 - hoverAt + 1.5}%` } : { left: `${hoverAt + 1.5}%` }}
              >
                <span className="block text-oa-muted-fg">{fmtDay(hovered.d)}</span>
                <span className="flex justify-between gap-3">
                  <span>Price</span>
                  <span className={`${NUM} font-medium`}>{format(hovered.c)}</span>
                </span>
                {model.averageLines.map((line) =>
                  fin(hovered[line.key]) ? (
                    <span key={line.key} className="flex justify-between gap-3">
                      <span className="inline-flex items-center gap-1.5 text-oa-muted-fg">
                        <span aria-hidden="true" className="inline-block h-0 w-2.5" style={{ borderTop: `2px solid ${line.spec.color}` }} />
                        {line.spec.label}
                      </span>
                      <span className={NUM}>{format(hovered[line.key] as number)}</span>
                    </span>
                  ) : null,
                )}
              </span>
            </>
          ) : null}
        </div>
        <div className={`relative ${PLOT_HEIGHT_CLASS}`} aria-hidden="true">
          {model.labels.map((label, index) => (
            <span
              key={label.key}
              className="absolute left-0 flex -translate-y-1/2 items-center gap-1.5 whitespace-nowrap text-[11.5px] leading-4"
              style={{ top: `${model.ys[index]}%` }}
            >
              <span className="inline-block h-0 w-2.5 shrink-0" style={{ borderTop: `${label.strong ? 2 : 1.5}px ${label.dashed ? "dashed" : "solid"} ${label.color}` }} />
              <span className={label.strong ? "font-medium text-oa-fg" : "text-oa-muted-fg"}>{label.text}</span>
              <span className={`${NUM} ${label.strong ? "font-medium" : ""} text-oa-fg`}>{format(label.value)}</span>
            </span>
          ))}
        </div>
      </div>
      <div className="relative mr-[8.375rem] mt-1.5 h-4 border-t border-oa-border pt-0.5" aria-hidden="true">
        {model.months.map((month) => (
          <span key={`${month.at}`} className="absolute top-0.5 -translate-x-1/2 text-[11px] leading-4 text-oa-muted-fg" style={{ left: `${month.at}%` }}>
            {month.text}
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * The stock's return over a period, big, with the S&P 500's over the same period small and whether it beat the market,
 * in words. The S&P line is left out when we have no figure for that period.
 */
export function ReturnCard({ label, value, market, title }: { label: string; value: number; market?: number | null; title?: string }) {
  const up = value >= 0;
  const beat = fin(market) ? value >= market : null;
  return (
    <div title={title} className="oa-surface flex min-w-0 flex-col border border-oa-border bg-oa-card px-3 py-2.5 text-oa-fg sm:px-4 sm:py-3">
      <p className="text-[12.5px] leading-4 text-oa-muted-fg sm:text-[13px] sm:leading-5">{label}</p>
      <p className={`${NUM} mt-0.5 text-[19px] font-medium leading-7 sm:text-[24px] sm:leading-8 ${up ? "text-signal-bullish" : "text-signal-bearish"}`}>
        {value >= 0 ? "+" : "−"}
        {Math.abs(value).toFixed(Math.abs(value) >= 100 ? 0 : 1)}%
      </p>
      {fin(market) ? (
        <p className="mt-0.5 text-[12px] leading-4 text-oa-muted-fg sm:text-[13px] sm:leading-5">
          S&amp;P 500{" "}
          <span className={NUM}>
            {market >= 0 ? "+" : "−"}
            {Math.abs(market).toFixed(1)}%
          </span>
          <span className="block sm:inline">
            <span className="hidden sm:inline"> · </span>
            <span style={{ color: beat ? "var(--signal-bullish)" : "var(--signal-bearish)" }}>{beat ? "beat the market" : "lagged the market"}</span>
          </span>
        </p>
      ) : null}
    </div>
  );
}

// ─── Earnings ────────────────────────────────────────────────────────────────

/**
 * EPS reported against expected, one column per report oldest to newest: the expected figure a hollow ring, the
 * reported one a dot in green (beat) or red (missed), joined by a thin line, the reported figure printed over it.
 */
export function EpsChart({ rows, format }: { rows: Array<{ date: string; actual: number; estimate: number }>; format: (value: number) => string }) {
  if (rows.length < 2) return null;
  const values = rows.flatMap((row) => [row.actual, row.estimate]);
  let lo = Math.min(...values);
  let hi = Math.max(...values);
  const pad = (hi - lo) * 0.2 || Math.abs(hi) * 0.1 || 0.1;
  lo -= pad;
  hi += pad;
  const y = (value: number) => ((hi - value) / (hi - lo)) * 100;
  const label = rows.map((row) => `${fmtDay(row.date)}: ${format(row.actual)} reported, ${format(row.estimate)} expected`).join(". ");
  return (
    <div className="px-3.5 pb-3 pt-2 sm:px-4">
      <div className="mb-2 flex items-center gap-4 text-[12px] leading-4 text-oa-muted-fg" aria-hidden="true">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block size-2 rounded-full bg-oa-fg" />
          Reported
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block size-2 rounded-full border-[1.5px] border-oa-muted-fg" />
          Expected
        </span>
      </div>
      <div className="grid h-28" style={{ gridTemplateColumns: `repeat(${rows.length}, minmax(0, 1fr))` }} role="img" aria-label={label}>
        {rows.map((row) => {
          const beat = row.actual >= row.estimate;
          const color = beat ? "var(--signal-bullish)" : "var(--signal-bearish)";
          const top = Math.min(y(row.actual), y(row.estimate));
          const bottom = Math.max(y(row.actual), y(row.estimate));
          return (
            <div key={row.date} className="relative">
              <span className="absolute left-1/2 w-px -translate-x-1/2" style={{ top: `${top}%`, height: `${bottom - top}%`, background: color, opacity: 0.6 }} />
              <span className="absolute left-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[1.5px] border-oa-muted-fg bg-oa-card" style={{ top: `${y(row.estimate)}%` }} />
              <span className="absolute left-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ top: `${y(row.actual)}%`, background: color }} />
              <span
                className={`${NUM} absolute left-1/2 -translate-x-1/2 whitespace-nowrap text-[11.5px] leading-4 text-oa-fg`}
                style={beat ? { top: `calc(${y(row.actual)}% - 22px)` } : { top: `calc(${y(row.actual)}% + 8px)` }}
              >
                {format(row.actual)}
              </span>
            </div>
          );
        })}
      </div>
      <div className="mt-1 grid border-t border-oa-border pt-1" style={{ gridTemplateColumns: `repeat(${rows.length}, minmax(0, 1fr))` }} aria-hidden="true">
        {rows.map((row) => (
          <span key={row.date} className="text-center text-[11px] leading-4 text-oa-muted-fg">
            {fmtDay(row.date)}
          </span>
        ))}
      </div>
    </div>
  );
}
