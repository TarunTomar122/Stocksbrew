import type { OverlapModule } from "@/lib/portfolio-analysis/types";
import { StockLogo } from "@/components/stock-logo";

import { overlapVerdict, type Verdict } from "@/lib/portfolio-analysis/verdicts";

import { RowsFold } from "./rows-fold";
import { ChartCard, Module, NUM, SPAN, Tick, VerdictChip, pct } from "./parts";

/**
 * Same stocks inside the funds: a tile per company (what the funds add to it), beside how much the funds repeat each
 * other when there are three or more (the grid); two funds are one figure and a verdict in the tiles' head.
 */
export function Overlap({ module, example }: { module: OverlapModule; example: boolean }) {
  const pair = module.matrix && module.matrix.funds.length === 2 ? module.matrix : null;
  const grid = module.matrix && module.matrix.funds.length > 2 ? module.matrix : null;
  const companies = module.companies.length > 0;
  const shared = pair ? { text: `${pair.funds[0]} and ${pair.funds[1]} share ${pct(pair.pct[0]![1]!)}`, verdict: overlapVerdict(pair.pct[0]![1]!) } : null;
  return (
    <Module id="overlap" title={example ? "What the funds add" : "What your funds add"}>
      {companies ? <Companies module={module} className={grid ? `${SPAN[7]} lg:self-stretch` : SPAN[12]} shared={shared} wide={!grid} /> : null}
      {grid ? <Matrix matrix={grid} className={companies ? `${SPAN[5]} lg:self-stretch` : SPAN[12]} /> : null}
    </Module>
  );
}

/** Company tiles shown before "Show N more" (RowsFold's `show`). */
const FOLD_TILES = 8;

/**
 * What the funds add, one tile per company (owner, Dec 3: no bars): its whole share of the money, then how much of it
 * you bought and how much comes through which funds, the funds as logos.
 */
function Companies({ module, className, shared, wide }: { module: OverlapModule; className: string; shared: { text: string; verdict: Verdict } | null; wide: boolean }) {
  const more = Math.max(0, module.companies.length - FOLD_TILES);
  return (
    <ChartCard
      title="By company"
      className={className}
      aside={
        shared ? (
          <span className="flex items-center gap-2">
            <span className={`${NUM} text-oa-fg`}>{shared.text}</span>
            <VerdictChip verdict={shared.verdict} />
          </span>
        ) : undefined
      }
    >
      <div className={`grid grid-cols-2 gap-2 ${wide ? "lg:grid-cols-4" : ""}`}>
        <RowsFold more={more} show={FOLD_TILES}>
          <ul className={`oa-fold-rows contents`}>
            {module.companies.map((row) => (
              <li
                key={row.ticker}
                className="flex min-w-0 flex-col gap-1 rounded-[10px] border border-oa-border bg-oa-bg/60 px-3 py-2.5"
                title={`${row.ticker}: ${pct(row.directPct)} bought, ${pct(row.fundPct)} through ${row.via.join(", ")}`}
              >
                <span className="flex items-center justify-between gap-2">
                  <Tick ticker={row.ticker} />
                  <span className={`${NUM} text-[17px] font-medium text-oa-fg`}>{pct(row.weight)}</span>
                </span>
                <span className="flex min-w-0 items-center gap-1.5 text-[12.5px] leading-4 text-oa-muted-fg">
                  <span className={`${NUM} truncate`}>
                    {row.directPct >= 0.05 ? <span className="max-sm:hidden">{pct(row.directPct)} bought · </span> : null}
                    {pct(row.fundPct)} via
                  </span>
                  <span className="inline-flex shrink-0 -space-x-1">
                    {row.via.slice(0, 3).map((fund) => (
                      <StockLogo key={fund} ticker={fund} size={16} circle atOnce />
                    ))}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </RowsFold>
      </div>
      {module.closed.length > 0 ? (
        <p className="mt-3 text-[12.5px] leading-4 text-oa-muted-fg">
          {module.closed.join(", ")} cannot be opened, {pct(module.closedPct)} of the money
        </p>
      ) : null}
    </ChartCard>
  );
}

function Matrix({ matrix, className }: { matrix: NonNullable<OverlapModule["matrix"]>; className: string }) {
  const n = matrix.funds.length;
  return (
    <ChartCard title="How much the funds repeat" className={className}>
      <div className="overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div className="mx-auto grid w-max gap-[2px]" style={{ gridTemplateColumns: `52px repeat(${n}, 52px)` }} role="table" aria-label="Fund overlap">
          <span />
          {matrix.funds.map((fund) => (
            <span key={`h-${fund}`} className="flex flex-col items-center gap-0.5 pb-1" role="columnheader">
              <StockLogo ticker={fund} size={18} atOnce />
              <span className={`${NUM} text-[11px] text-oa-muted-fg`}>{fund}</span>
            </span>
          ))}
          {matrix.funds.map((row, i) => (
            <div key={row} className="contents" role="row">
              <span className="flex items-center gap-1" role="rowheader">
                <StockLogo ticker={row} size={18} atOnce />
                <span className={`${NUM} text-[11px] text-oa-muted-fg`}>{row}</span>
              </span>
              {matrix.funds.map((col, j) => {
                const value = matrix.pct[i]![j]!;
                return (
                  <span
                    key={col}
                    role="cell"
                    className={`${NUM} flex h-10 items-center justify-center rounded-[3px] text-[12px] ${i !== j && value >= 45 ? "text-oa-primary-fg" : "text-oa-fg"}`}
                    style={{ background: i === j ? "var(--oa-bg)" : `color-mix(in srgb, var(--oa-primary) ${Math.round(Math.min(100, value) * 0.85)}%, var(--oa-card))` }}
                    title={i === j ? row : `${row} and ${col} share ${pct(value)}`}
                  >
                    {i === j ? "" : pct(value)}
                  </span>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </ChartCard>
  );
}
