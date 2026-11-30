import type { ReactNode } from "react";

import { RangeBar } from "@/components/oa/kit";

import { NUM } from "./primitives";

/**
 * The stock's key facts as tiles with room (owner, Nov 30: the ruled rows "feel too cramped"): a small label, the
 * figure large, one plain line on what it means. The two ranges get wide tiles with a bar and where the price sits, in
 * words. Server and client safe.
 */

export type KeyFact = { label: string; value: ReactNode; meaning?: ReactNode; title?: string };
export type KeyRange = { label: string; low: number; high: number; value: number | null; format: (n: number) => string };

/** Where the price sits in a range, in words: "near the high", "near the low", "9% below the high". */
export function rangeWords(low: number, high: number, value: number | null, span: "day" | "year"): string | null {
  if (value == null || !Number.isFinite(value) || !(high > low)) return null;
  const at = (value - low) / (high - low);
  const fromHigh = ((high - value) / high) * 100;
  if (at >= 0.85) return span === "day" ? "near today's high" : "near its high for the year";
  if (at <= 0.15) return span === "day" ? "near today's low" : "near its low for the year";
  return `${Math.round(fromHigh)}% below the ${span === "day" ? "day's" : "year's"} high`;
}

export function KeyFactTiles({ facts, ranges }: { facts: KeyFact[]; ranges: Array<KeyRange & { span: "day" | "year" }> }) {
  if (!facts.length && !ranges.length) return null;
  return (
    <div className="flex flex-col gap-3 px-3.5 py-3.5 sm:px-4">
      {facts.length ? (
        <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {facts.map((fact) => (
            <div key={fact.label} title={fact.title} className="min-w-0 rounded-lg border border-oa-border bg-oa-bg px-3 py-2.5">
              <dt className="text-[13px] leading-[18px] text-oa-muted-fg">{fact.label}</dt>
              <dd className={`${NUM} mt-0.5 text-[20px] font-semibold leading-7 text-oa-fg`}>{fact.value}</dd>
              {fact.meaning ? <dd className="text-pretty text-[13px] leading-[18px] text-oa-muted-fg">{fact.meaning}</dd> : null}
            </div>
          ))}
        </dl>
      ) : null}
      {ranges.length ? (
        <dl className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {ranges.map((range) => (
            <div key={range.label} className="min-w-0 rounded-lg border border-oa-border bg-oa-card px-3 py-2.5">
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-[13px] leading-[18px] text-oa-muted-fg">{range.label}</dt>
                <dd className="text-[13px] font-medium leading-[18px] text-oa-fg">{rangeWords(range.low, range.high, range.value, range.span)}</dd>
              </div>
              <dd className="mt-2">
                <RangeBar low={range.low} high={range.high} value={range.value} format={range.format} className="w-full" />
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
    </div>
  );
}
