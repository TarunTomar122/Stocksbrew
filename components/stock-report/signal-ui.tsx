import type { ReactNode } from "react";
import type { StockSignal, StockSignals } from "@/lib/stock-signals";
import { ToneGlyph } from "@/components/oa/kit/tone";

import { TONE_COLOR } from "./primitives";

/**
 * How the stock page shows its good and watch signals (lib/stock-signals.ts): the judged figure in its tone with a
 * small ▲ (good) or ▼ (watch), and "Good sign" or "Watch out" in its accessible name. Never a chip on every row
 * (owner rule 1), never a sentence. A neutral figure is plain; a signal without its inputs shows nothing.
 *
 * Watch is red, not amber: the brew kit has no amber (app/globals.css "collapsed to neutral").
 */

export const VERDICT_COLOR = { good: TONE_COLOR.up, watch: TONE_COLOR.down } as const;
const VERDICT_WORDS = { good: "Good sign", watch: "Watch out" } as const;

/** One tab's or one page's signals, by id; tabs read their own through this. */
export type SignalsProp = Pick<StockSignals, "byId" | "tabs"> | null;

/** The judged figure: tone colour and mark for good or watch, plain for neutral, nothing without inputs. */
export function SignalFigure({
  signal,
  children,
  className = "",
  showPeriod = false,
}: {
  signal: StockSignal | null | undefined;
  /** Shown instead of the signal's own display ("+14.1%"), e.g. a figure the panel already formats. */
  children?: ReactNode;
  className?: string;
  /** Say the period after the figure, small: "+14.1% FY2025 vs FY2024". */
  showPeriod?: boolean;
}) {
  if (!signal || !signal.eligible || (!signal.display && children == null)) return null;
  const tone = signal.verdict === "neutral" ? null : signal.verdict;
  const title = [signal.metric, signal.period, ...signal.evidence].filter(Boolean).join(" · ");
  return (
    <span
      className={`oa-mono inline-flex items-center gap-1 whitespace-nowrap font-medium ${tone ? "" : "text-oa-fg"} ${className}`}
      style={tone ? { color: VERDICT_COLOR[tone] } : undefined}
      title={title}
    >
      {tone ? <ToneGlyph tone={tone === "good" ? "up" : "down"} decorative className="size-2" /> : null}
      {children ?? signal.display}
      {tone ? <span className="sr-only">, {VERDICT_WORDS[tone]}</span> : null}
      {showPeriod && signal.period ? <span className="font-sans text-[12px] font-normal text-oa-muted-fg">{signal.period}</span> : null}
    </span>
  );
}

/** How many reasons a line names before "+N more". */
const NAMES_SHOWN = 3;

/** A signal's name inside a list: "Revenue growth" → "revenue growth", "High P/E" → "high P/E". */
function listName(name: string): string {
  return /^[A-Z][a-z]/.test(name) ? `${name.charAt(0).toLowerCase()}${name.slice(1)}` : name;
}

function ReasonLine({ label, names, color }: { label: string; names: string[]; color: string }) {
  if (!names.length) return null;
  const shown = names.slice(0, NAMES_SHOWN);
  const more = names.length - shown.length;
  return (
    <p className="text-pretty text-[13.5px] leading-5 text-oa-fg">
      <span className="font-semibold" style={{ color }}>{`${label}: `}</span>
      {shown.map(listName).join(", ")}
      {more > 0 ? <span className="text-oa-muted-fg">{` +${more} more`}</span> : null}
    </p>
  );
}

/**
 * The signals across the report, read at a glance (owner, Nov 30, option B): one segment per signal in a short bar,
 * good in green and watch in red, with "8 of 11 good" beside it, then the reasons in two plain lines, "Good:" and
 * "Watch:", three names each before "+N more". Counts are observations, not a vote on the call (council, Nov 12).
 */
export function SignalStrip({ tally }: { tally: NonNullable<StockSignals["tally"]> }) {
  const total = tally.good + tally.watch;
  if (!total) return null;
  const goodNames = tally.goodNames ?? (tally.topGood ? [tally.topGood.name] : []);
  const watchNames = tally.watchNames ?? (tally.topWatch ? [tally.topWatch.name] : []);
  return (
    <div aria-label="Signals across the report" className="flex flex-col gap-1">
      <div className="flex items-center gap-2.5">
        <span aria-hidden="true" className="flex gap-[3px]">
          {Array.from({ length: total }).map((_, index) => (
            <span
              key={index}
              className="h-2 w-2.5 rounded-[2px]"
              style={{ background: index < tally.good ? VERDICT_COLOR.good : VERDICT_COLOR.watch, opacity: index < tally.good ? 1 : 0.85 }}
            />
          ))}
        </span>
        <span className="oa-mono text-[13.5px] font-semibold leading-5 text-oa-fg">{`${tally.good} of ${total} good`}</span>
      </div>
      <ReasonLine label="Good" names={goodNames} color={VERDICT_COLOR.good} />
      <ReasonLine label="Watch" names={watchNames} color={VERDICT_COLOR.watch} />
    </div>
  );
}
