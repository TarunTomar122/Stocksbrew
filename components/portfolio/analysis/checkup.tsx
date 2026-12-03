import { buildCheckup, betsWord, pickTiles, type CheckupRow } from "@/lib/portfolio-analysis/checkup";
import type { PortfolioAnalysis } from "@/lib/portfolio-analysis/types";
import type { Verdict } from "@/lib/portfolio-analysis/verdicts";
import { StockLogo } from "@/components/stock-logo";

import { NUM } from "./parts";

/** A tile's fill by what its verdict says: a soft red when it reads badly, green when well, sand when it is a fact. */
const TILE_TONE: Record<Verdict["tone"], string> = {
  bad: "bg-[color-mix(in_srgb,var(--signal-bearish)_13%,var(--oa-card))]",
  good: "bg-[color-mix(in_srgb,var(--signal-bullish)_13%,var(--oa-card))]",
  flat: "bg-oa-card",
};
const WORD_TONE: Record<Verdict["tone"], string> = {
  bad: "text-[color:var(--signal-bearish)]",
  good: "text-[color:var(--signal-bullish)]",
  flat: "text-oa-fg",
};
const TILE = "oa-surface flex min-w-0 flex-col gap-0.5 rounded-[14px] border border-oa-border px-4 py-3 outline-none transition-[filter] hover:brightness-[0.97] focus-visible:ring-2 focus-visible:ring-oa-fg/25 dark:hover:brightness-110";

/**
 * The mix's check-up as a bento (owner, Dec 3: Pinterest and Dribbble bento grids, one big number a tile): a dark lead
 * tile with how many stocks the mix behaves like, then up to four tiles, each a check's one figure, coloured by its
 * verdict against the S&P 500, the tile itself the link to its section. On Free the Pro checks are tiles with a lock
 * that share one tile and go to the one Pro card. lib/portfolio-analysis/checkup.ts picks what goes in; the share picture draws the same.
 */
export function Checkup({ analysis, share, className = "" }: { analysis: PortfolioAnalysis; share?: React.ReactNode; className?: string }) {
  const checkup = buildCheckup(analysis);
  if (!checkup) return null;
  const { rows, locked } = pickTiles(checkup);
  // The locked checks share one tile (one lock, one "Pro": owner rule 1, nothing repeated per card).
  const count = rows.length + (locked.length > 0 ? 1 : 0);
  // An odd last tile takes the row, so no slot is left empty.
  const wide = (index: number) => count % 2 === 1 && index === count - 1;
  const one = checkup.holdings === 1;
  return (
    <section aria-label="Check-up" className={`grid min-w-0 grid-cols-2 content-start gap-3 lg:gap-4 ${className}`}>
      <div className="col-span-2 flex items-start justify-between gap-3 rounded-[14px] bg-oa-fg px-5 py-4 text-oa-bg">
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-[13px] leading-4 opacity-70">
            {checkup.unit === "stocks" ? `${checkup.holdings} ${one ? "holding that behaves" : "holdings that behave"} like` : `${checkup.holdings} ${one ? "holding" : "holdings"}, spread like`}
          </p>
          <p className={`${NUM} flex items-baseline gap-2 text-[44px] font-medium leading-[48px] tracking-[-0.03em]`}>
            {betsWord(checkup.bets)}
            <span className="text-[18px] font-normal tracking-normal opacity-75">
              {checkup.bets >= 0.95 && checkup.bets < 1.05 ? (checkup.unit === "stocks" ? "stock" : "equal bet") : checkup.unit}
            </span>
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-[12.5px] font-medium">
            {checkup.spread ? <span className={`inline-flex h-6 items-center rounded-full px-2.5 ${checkup.spread.tone === "bad" ? "bg-[var(--signal-bearish)] text-white" : checkup.spread.tone === "good" ? "bg-[var(--signal-bullish)] text-white" : "bg-oa-bg/15"}`}>{checkup.spread.word}</span> : null}
            {checkup.spBets !== null ? <span className={`${NUM} opacity-70`}>S&amp;P {betsWord(checkup.spBets)}</span> : null}
            {checkup.lean ? <span className="inline-flex h-6 items-center rounded-full border border-oa-bg/30 px-2.5">{checkup.lean}</span> : null}
          </div>
        </div>
        {share ? <div className="shrink-0">{share}</div> : null}
      </div>
      {rows.map((row, index) => (
        <Tile key={row.key} row={row} wide={wide(index)} />
      ))}
      {locked.length > 0 ? (
        <a href="#crashes" className={`${TILE} justify-between border-dashed bg-oa-bg ${wide(rows.length) ? "col-span-2" : ""}`}>
          <span className="text-[12.5px] leading-4 text-oa-muted-fg">{locked.map((row) => row.label).join(" · ")}</span>
          <span className="flex items-center gap-2 py-1.5 text-oa-muted-fg">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-6">
              <rect x="5" y="11" width="14" height="9" rx="2" />
              <path d="M8 11V8a4 4 0 0 1 8 0v3" />
            </svg>
          </span>
          <span className="inline-flex h-6 w-fit items-center rounded-full bg-oa-fg px-2.5 text-[12.5px] font-medium text-oa-bg">Pro</span>
        </a>
      ) : null}
    </section>
  );
}

function Tile({ row, wide }: { row: CheckupRow; wide: boolean }) {
  const tone = row.verdict?.tone ?? "flat";
  return (
    <a href={row.href} title={row.title ?? undefined} className={`${TILE} ${TILE_TONE[tone]} ${wide ? "col-span-2" : ""}`}>
      <span className="flex items-center justify-between gap-2">
        <span className="text-[12.5px] leading-4 text-oa-muted-fg">{row.label}</span>
        {row.tickers.length > 0 ? (
          <span className="inline-flex shrink-0 -space-x-1.5">
            {row.tickers.map((ticker) => (
              <StockLogo key={ticker} ticker={ticker} size={20} circle atOnce />
            ))}
          </span>
        ) : null}
      </span>
      <span className={`${NUM} text-[30px] font-medium leading-9 tracking-[-0.02em] text-oa-fg`}>{row.figure}</span>
      {row.caption ? <span className="truncate text-[12.5px] leading-4 text-oa-muted-fg">{row.caption}</span> : null}
      {row.verdict ? <span className={`mt-1 text-[13px] font-semibold leading-4 ${WORD_TONE[tone]}`}>{row.verdict.word}</span> : null}
    </a>
  );
}
