import Link from "next/link";
import type * as React from "react";

import { SectorIcon } from "@/components/oa/sector-icon";
import { StockLogo } from "@/components/stock-logo";
import type { ConcentrationModule, PortfolioAnalysis, SectorName } from "@/lib/portfolio-analysis/types";

import { Checkup } from "./checkup";
import { sectorTint } from "@/lib/portfolio-analysis/money-map";

import { MoneyMap } from "./money-map";
import { ChartCard, Module, NUM, SPAN, pct } from "./parts";

/**
 * How the money sits (owner, Dec 3: "more visual, easy to follow, shareable"): the money map (7 columns), a treemap of
 * the biggest holdings, beside the check-up (5), both ending level; then the sectors across the page, each with its
 * tint from the map. On a phone the map comes first. No bars: every comparison is a figure and a verdict word.
 */
export function Concentration({
  module,
  analysis,
  example,
  share,
}: {
  module: ConcentrationModule;
  analysis: PortfolioAnalysis;
  example: boolean;
  share?: React.ReactNode;
}) {
  const tiles = module.tiles ?? [];
  return (
    <Module id="concentration" title={example ? "How the money sits" : "How your money sits"}>
      {tiles.length > 0 ? (
        <ChartCard
          title={module.basis === "look-through" ? "By company" : "By holding"}
          className={`${SPAN[7]} lg:self-stretch`}
          aside={<span>Size is share of the money</span>}
        >
          <MoneyMap tiles={tiles} className="h-[260px] lg:h-auto lg:min-h-[300px] lg:flex-1" />
        </ChartCard>
      ) : null}
      <Checkup analysis={analysis} share={share} className={`${tiles.length > 0 ? SPAN[5] : SPAN[12]} lg:self-stretch`} />
      {module.sectors.length > 0 ? <Sectors module={module} /> : null}
    </Module>
  );
}

/**
 * Sectors as a compact table: the share of the money, the S&P 500's, and two or three names per row, the person's
 * own in a solid chip and the S&P 500's largest (for a sector they skip or hold far less of) in a dashed one. The
 * names cell is one line tall and clips whole chips that do not fit, so a narrow card shows fewer, never half of one.
 * Across the page the rows run in two halves side by side; each sector's square is its tint on the money map. On a
 * phone the names go under the sector name.
 */
function Sectors({ module }: { module: ConcentrationModule }) {
  const rows = module.sectors;
  const anySp = rows.some((row) => row.spPct !== null);
  // Results cached before the names were added have none: the column then stays out.
  const anyNames = rows.some((row) => (row.names ?? []).length > 0);
  const anyIdeas = rows.some((row) => (row.names ?? []).some((name) => name.idea));
  const grid = `grid items-center gap-x-3 ${
    anyNames
      ? "grid-cols-[minmax(0,1fr)_3.5rem_4rem] sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_3.75rem_4.25rem]"
      : "grid-cols-[minmax(0,1fr)_3.5rem_4rem] sm:grid-cols-[minmax(0,1fr)_3.75rem_4.25rem]"
  }`;
  // Names under the sector on a phone (second line, all three columns), their own column from `sm`.
  const youCol = anyNames ? "col-start-2 row-start-1 sm:col-start-3" : "";
  const spCol = anyNames ? "col-start-3 row-start-1 sm:col-start-4" : "";
  const list = "max-h-[24rem] sm:max-h-[20.25rem]";
  // Across the page the rows run in two halves side by side (owner rule 4: no empty middle in a wide table), filled
  // down the first half, then the second.
  const halves = rows.length >= 6;
  const perHalf = Math.ceil(rows.length / 2);
  const head = (
    <>
      <span>Sector</span>
      {anyNames ? <span className="max-sm:hidden">{anyIdeas ? "Yours / Ideas" : "Yours"}</span> : null}
      <span className={`${youCol} text-right`}>You</span>
      <span className={`${spCol} text-right`}>{anySp ? "S&P 500" : ""}</span>
    </>
  );
  return (
    <ChartCard
      title="Sectors"
      flush
      className={SPAN[12]}
    >
      <div className={`border-b border-oa-border px-4 py-1.5 text-[12px] leading-4 text-oa-muted-fg ${halves ? "lg:grid lg:grid-cols-2 lg:gap-x-10" : ""}`}>
        <div className={grid}>{head}</div>
        {halves ? <div className={`${grid} max-lg:hidden`}>{head}</div> : null}
      </div>
      <ul
        className={`${list} overflow-y-auto px-4 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
          halves ? "lg:grid lg:max-h-none lg:grid-flow-col lg:grid-cols-2 lg:grid-rows-[repeat(var(--half),2.25rem)] lg:gap-x-10" : ""
        }`}
        style={halves ? ({ "--half": perHalf } as React.CSSProperties) : undefined}
      >
        {rows.map((row) => (
          <li key={row.sector} className={`${grid} gap-y-1 py-1.5 sm:h-9 sm:py-0`}>
            <span className="col-start-1 row-start-1 flex min-w-0 items-center gap-2 text-[13px] leading-5 text-oa-fg" title={row.sector}>
              {/* The sector's tint on the money map, so the table doubles as its key. */}
              <span aria-hidden="true" className="size-2.5 shrink-0 rounded-[3px]" style={{ background: sectorTint(row.sector) }} />
              <SectorIcon id={row.sector} size={15} />
              <span className="truncate">{row.sector}</span>
            </span>
            {anyNames && (row.names ?? []).length > 0 ? (
              <span className="col-span-3 col-start-1 row-start-2 flex h-6 min-w-0 flex-wrap gap-1 overflow-hidden pl-[23px] sm:col-span-1 sm:col-start-2 sm:row-start-1 sm:pl-0">
                {(row.names ?? []).map((name) => (
                  <NameChip key={name.ticker} name={name} sector={row.sector} />
                ))}
              </span>
            ) : null}
            <span className={`${youCol} ${NUM} text-right text-[13px] text-oa-fg`}>{pct(row.pct)}</span>
            <span className={`${spCol} ${NUM} text-right text-[13px] text-oa-muted-fg`}>{row.spPct !== null ? pct(row.spPct) : anySp ? "–" : ""}</span>
          </li>
        ))}
      </ul>
      {module.unplacedPct >= 0.5 ? (
        <p className="mt-auto border-t border-oa-border px-4 py-2 text-[12.5px] leading-4 text-oa-muted-fg">{pct(module.unplacedPct)} of the money we cannot place in a company</p>
      ) : null}
    </ChartCard>
  );
}

/** A name on a sector row: logo and ticker to the stock page (plain when we have none); an idea in a dashed, quieter chip. */
function NameChip({ name, sector }: { name: SectorName; sector: string }) {
  const title = name.idea ? `${name.name}, one of the S&P 500's largest in ${sector}` : name.name;
  const className = `inline-flex h-6 shrink-0 items-center gap-1 rounded-md border px-1.5 text-[12px] leading-4 ${
    name.idea ? "border-dashed border-oa-border text-oa-muted-fg" : "border-oa-border bg-oa-bg text-oa-fg"
  }`;
  const body = (
    <>
      <StockLogo ticker={name.ticker} size={14} atOnce />
      <span className={`${NUM} font-medium`}>{name.ticker}</span>
    </>
  );
  if (name.page === false) {
    return (
      <span title={title} className={className}>
        {body}
      </span>
    );
  }
  return (
    <Link href={`/stock/${encodeURIComponent(name.ticker)}`} prefetch={false} title={title} className={`${className} transition-colors hover:border-oa-fg`}>
      {body}
    </Link>
  );
}
