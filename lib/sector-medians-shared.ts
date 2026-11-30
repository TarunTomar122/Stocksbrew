import { isBalanceSheetFinancial } from "@/lib/financial-company";
import { sectorSlug, type ScreenerRow } from "@/lib/screener-shared";

/**
 * The middle figure of each comparable metric across the covered stocks in a sector, so a stock page's key figures can
 * say "Sector 22.1%" and whether the stock does better or worse (owner, Nov 30: "these things don't mean anything
 * unless I have comparison from rivals or sector"). Pure: lib/sector-medians.ts reads and caches it on the server.
 */

/** The screener fields we compare, which way is better, and the smallest gap that counts (in the field's own units). */
export const SECTOR_METRICS = {
  rev_growth: { better: "high", floor: 1 },
  eps_growth: { better: "high", floor: 1 },
  eps_next_y: { better: "high", floor: 1 },
  gross_margin: { better: "high", floor: 1 },
  op_margin: { better: "high", floor: 1 },
  net_margin: { better: "high", floor: 1 },
  roe: { better: "high", floor: 1 },
  roic: { better: "high", floor: 1 },
  debt_equity: { better: "low", floor: 0.05 },
  current_ratio: { better: "high", floor: 0.05 },
  div_yield: { better: "high", floor: 0.2 },
  buyback_yield: { better: "high", floor: 0.2 },
  // Shown beside a bank's figures with no verdict: a lower payout is not plainly better or worse.
  payout: { better: null, floor: 1 },
} as const satisfies Record<string, { better: "high" | "low" | null; floor: number }>;

export type SectorMetric = keyof typeof SECTOR_METRICS;

/**
 * One sector's medians: its name as the screener writes it ("Industrials") and the middle figure by metric; a metric is
 * missing when fewer than `SECTOR_MIN_PEERS` stocks have it.
 */
export type SectorMedians = { sector: string; values: Partial<Record<SectorMetric, number>> };

/** Every sector's medians by slug, and each covered stock's sector slug, so a page compares with the sector we file it in. */
export type AllSectorMedians = { bySector: Record<string, SectorMedians>; symbolSector: Record<string, string> };

/** Figures a bank or insurer reads differently (lib/financial-company.ts); its own are not shown, so they stay out of the median. */
const NOT_FOR_BANKS: ReadonlySet<SectorMetric> = new Set(["gross_margin", "debt_equity", "current_ratio"]);

type MedianRow = Pick<ScreenerRow, "symbol" | "sector" | "industry"> & Partial<Record<SectorMetric, number>>;

export const SECTOR_MIN_PEERS = 5;

/** Which values take part: a negative debt to equity is negative equity, and a yield or payout of 0 is "pays none". */
function usable(metric: SectorMetric, value: unknown): value is number {
  if (typeof value !== "number" || !Number.isFinite(value)) return false;
  if (metric === "debt_equity") return value >= 0;
  if (metric === "current_ratio" || metric === "div_yield") return value > 0;
  if (metric === "payout") return value > 0 && value < 200;
  return true;
}

function middle(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** Every sector's medians, keyed by `sectorSlug` of the screener's sector name, with each stock's sector slug. */
export function allSectorMedians(rows: ReadonlyArray<MedianRow>): AllSectorMedians {
  const buckets = new Map<string, Map<SectorMetric, number[]>>();
  const names = new Map<string, string>();
  const symbolSector: Record<string, string> = {};
  for (const row of rows) {
    const slug = sectorSlug(row.sector);
    if (!slug) continue;
    if (row.symbol) symbolSector[row.symbol.toUpperCase()] = slug;
    if (!names.has(slug)) names.set(slug, row.sector!.trim());
    let bucket = buckets.get(slug);
    if (!bucket) buckets.set(slug, (bucket = new Map()));
    const bank = isBalanceSheetFinancial({ sector: row.sector, industry: row.industry, ticker: row.symbol });
    // Negative equity makes return on equity a sign flip, not a return.
    const negativeEquity = typeof row.debt_equity === "number" && row.debt_equity < 0;
    for (const metric of Object.keys(SECTOR_METRICS) as SectorMetric[]) {
      const value = row[metric];
      if (!usable(metric, value)) continue;
      if (bank && NOT_FOR_BANKS.has(metric)) continue;
      if (negativeEquity && metric === "roe") continue;
      const list = bucket.get(metric);
      if (list) list.push(value);
      else bucket.set(metric, [value]);
    }
  }
  const bySector: Record<string, SectorMedians> = {};
  for (const [slug, bucket] of buckets) {
    const values: SectorMedians["values"] = {};
    for (const [metric, list] of bucket) {
      if (list.length >= SECTOR_MIN_PEERS) values[metric] = Math.round(middle(list) * 100) / 100;
    }
    if (Object.keys(values).length) bySector[slug] = { sector: names.get(slug) ?? slug, values };
  }
  return { bySector, symbolSector };
}

export type FigureVerdict = "better" | "same" | "worse";

/**
 * Better, about the same or worse than the sector's middle figure, whichever way is better for the metric. Within 10%
 * of the median either way is about the same, and so is a gap under the metric's floor (1 point for growth, margins and
 * returns), so a 1.4% growth is not "better" than a 1.0% sector only because the median sits near zero. Null when
 * either figure is missing or the metric has no better side.
 */
export function figureVerdict(metric: SectorMetric, value: number | null | undefined, median: number | null | undefined): FigureVerdict | null {
  const { better, floor } = SECTOR_METRICS[metric];
  return better ? compareVerdict(value, median, better, floor) : null;
}

/** The same test against any reference figure (a sector P/E, the S&P 500's move): within 10% or `floor` is the same. */
export function compareVerdict(value: number | null | undefined, reference: number | null | undefined, better: "high" | "low", floor: number): FigureVerdict | null {
  if (typeof value !== "number" || !Number.isFinite(value) || typeof reference !== "number" || !Number.isFinite(reference)) return null;
  const gap = value - reference;
  if (Math.abs(gap) <= Math.max(Math.abs(reference) * 0.1, floor)) return "same";
  return (gap > 0) === (better === "high") ? "better" : "worse";
}
