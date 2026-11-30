import { compareVerdict, figureVerdict, type FigureVerdict, type SectorMetric } from "@/lib/sector-medians-shared";
import { chronologicalHistory } from "@/lib/stock-readings";
import type { StockIntelMetric, StockIntelPillar } from "@/lib/types";

import type { SectionData } from "./types";

/**
 * The measures under each pillar of the fundamentals score (owner, Nov 30: the tiles "are thin"): two or three compact
 * rows of "label, the stock's figure, the figure it is set against" with a mark for better or worse. The page's own
 * figures come first (the same ones Key facts and Key figures show, against the same sector), the scoring model's
 * measures fill in where we have none. Pure.
 */

export type PillarKey = "growth" | "quality" | "valuation" | "momentum";

export type PillarRow = {
  label: string;
  /** The stock's figure: "+18%", "16.2×", "4% above". */
  value: string;
  /** What it is set against, in words: "vs +6%", "in line with sector"; null when it stands alone. */
  against: string | null;
  verdict: FigureVerdict | null;
};

/** Rows per tile: three, or two when some pillar has only two, so the four tiles end level. */
export const PILLAR_ROWS_MAX = 3;
export const PILLAR_ROWS_MIN = 2;

function fin(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function signed(value: number): string {
  const digits = Math.abs(value) < 10 ? 1 : 0;
  return `${value >= 0 ? "+" : "−"}${Math.abs(value).toFixed(digits)}%`;
}

function pct(value: number): string {
  const digits = Math.abs(value) < 10 ? 1 : 0;
  return `${value < 0 ? "−" : ""}${Math.abs(value).toFixed(digits)}%`;
}

function times(value: number): string {
  return `${value.toFixed(value >= 100 ? 0 : 1)}×`;
}

function ratio(value: number): string {
  return value.toFixed(2);
}

/** "vs +6%" when the figures differ, "in line with sector" when they are about the same. */
function against(verdict: FigureVerdict | null, reference: string, who = "sector"): string {
  return verdict === "same" ? (who === "sector" ? "in line" : `in line with ${who}`) : `vs ${reference}`;
}

function toneOf(signal: StockIntelMetric["signal"] | undefined): FigureVerdict | null {
  return signal === "green" ? "better" : signal === "red" ? "worse" : null;
}

function metricOf(pillar: Pick<StockIntelPillar, "metrics"> | undefined, label: string): StockIntelMetric | null {
  const metric = pillar?.metrics?.find((item) => item.label === label);
  return metric && fin(metric.value) ? metric : null;
}

/** A row set against the sector's middle figure (lib/sector-medians.ts), or against the model's own benchmark. */
function sectorRow(label: string, metric: SectorMetric, value: number, median: number | null | undefined, format: (value: number) => string): PillarRow {
  const verdict = figureVerdict(metric, value, median);
  return { label, value: format(value), against: fin(median) ? against(verdict, format(median)) : null, verdict };
}

/** A model measure as a row: against its sector benchmark when it has one, else marked by the model's own signal. */
function modelRow(rowLabel: string, metric: StockIntelMetric, format: (value: number) => string, better: "high" | "low" = "high"): PillarRow {
  const value = metric.value!;
  // "Sector avg" and "Sector fwd avg" are the same measure for the sector; "Sector 5Y avg" is a five-year mean, not a match.
  const label = metric.benchmark_label.trim().toLowerCase();
  if (fin(metric.benchmark) && (label === "sector avg" || label === "sector fwd avg")) {
    const verdict = compareVerdict(value, metric.benchmark, better, better === "high" ? 1 : 0.5);
    return { label: rowLabel, value: format(value), against: against(verdict, format(metric.benchmark)), verdict };
  }
  return { label: rowLabel, value: format(value), against: null, verdict: toneOf(metric.signal) };
}

type Candidate = () => PillarRow | null;

function first(candidates: Candidate[]): PillarRow[] {
  const rows: PillarRow[] = [];
  for (const candidate of candidates) {
    const row = candidate();
    if (row && !rows.some((item) => item.label === row.label)) rows.push(row);
  }
  return rows;
}

/** Every row a pillar could show, best first. `balanceSheet`: a bank or insurer, whose margins and debt read differently. */
export function pillarCandidates(key: PillarKey, data: SectionData, balanceSheet: boolean): PillarRow[] {
  const pillar = data.intelPro?.pillars?.[key];
  const medians = data.sectorMedians?.values ?? {};
  const facts = data.facts;
  // The latest fiscal year, as Key figures reads it.
  const history = chronologicalHistory(facts?.financial_history);
  const latest = history[history.length - 1];
  const model = (label: string) => metricOf(pillar, label);

  if (key === "growth") {
    return first([
      () => (fin(facts?.financials?.revenue_growth_yoy_pct) ? sectorRow("Sales growth", "rev_growth", facts.financials.revenue_growth_yoy_pct, medians.rev_growth, signed) : null),
      () => {
        const eps = model("EPS growth (TTM)");
        if (!eps) return null;
        return fin(medians.eps_growth) ? sectorRow("EPS growth", "eps_growth", eps.value!, medians.eps_growth, signed) : modelRow("EPS growth", eps, signed);
      },
      () => {
        const next = model("EPS next year");
        if (!next) return null;
        return fin(medians.eps_next_y) ? sectorRow("EPS next year", "eps_next_y", next.value!, medians.eps_next_y, signed) : modelRow("EPS next year", next, signed);
      },
      () => (model("EPS forecast (5Y)") ? modelRow("EPS, 5-year forecast", model("EPS forecast (5Y)")!, signed) : null),
      () => (model("Revenue CAGR (3Y)") ? modelRow("Sales growth, 3-year average", model("Revenue CAGR (3Y)")!, signed) : null),
      () => (model("Profit CAGR (3Y)") ? modelRow("Profit growth, 3-year average", model("Profit CAGR (3Y)")!, signed) : null),
      () => (model("Profit CAGR (5Y)") ? modelRow("Profit growth, 5-year average", model("Profit CAGR (5Y)")!, signed) : null),
    ]);
  }

  if (key === "quality") {
    const quality = facts?.quality;
    const negativeEquity = fin(quality?.debt_to_equity) && quality.debt_to_equity < 0;
    return first([
      () => (fin(quality?.roe_pct) && !negativeEquity ? sectorRow("Return on equity", "roe", quality.roe_pct, medians.roe, pct) : null),
      () => (!balanceSheet && fin(latest?.gross_margin_pct) ? sectorRow("Gross margin", "gross_margin", latest.gross_margin_pct, medians.gross_margin, pct) : null),
      () => (!balanceSheet && fin(quality?.debt_to_equity) && !negativeEquity ? sectorRow("Debt to equity", "debt_equity", quality.debt_to_equity, medians.debt_equity, ratio) : null),
      () => (fin(latest?.operating_margin_pct) ? sectorRow("Operating margin", "op_margin", latest.operating_margin_pct, medians.op_margin, pct) : null),
      () => (fin(quality?.roic_pct) ? sectorRow("Return on capital", "roic", quality.roic_pct, medians.roic, pct) : null),
      () => (model("ROE") && !negativeEquity ? modelRow("Return on equity", model("ROE")!, pct) : null),
      () => (model("Operating margin") ? modelRow("Operating margin", model("Operating margin")!, pct) : null),
    ]);
  }

  if (key === "valuation") {
    const pe = data.fundamentals?.pe_ttm ?? facts?.quick_stats?.pe_ttm ?? null;
    const price = data.stock.price;
    const target = facts?.analyst?.target_price;
    return first([
      () => {
        // The P/E and sector P/E Key facts shows (`sectorPe`), so the two never disagree.
        if (!fin(pe) || pe <= 0) return null;
        if (fin(data.sectorPe) && data.sectorPe > 0) {
          const verdict = compareVerdict(pe, data.sectorPe, "low", 0.5);
          return { label: "P/E", value: times(pe), against: against(verdict, times(data.sectorPe)), verdict };
        }
        // No sector P/E of ours: the model's sector average, but always the page's own P/E beside it.
        const modelPe = model("P/E TTM");
        const benchmark = modelPe?.benchmark;
        if (!fin(benchmark) || benchmark <= 0) return { label: "P/E", value: times(pe), against: null, verdict: null };
        const verdict = compareVerdict(pe, benchmark, "low", 0.5);
        return { label: "P/E", value: times(pe), against: against(verdict, times(benchmark)), verdict };
      },
      () => {
        const forward = model("Forward P/E");
        return forward && forward.value! > 0 ? modelRow("Forward P/E", forward, times, "low") : null;
      },
      () => {
        if (!fin(target) || target <= 0 || !fin(price) || price <= 0) return null;
        const upside = ((target - price) / price) * 100;
        // Room to the analysts' target: 10% or more is good, a target 5% or more below the price is bad.
        const verdict: FigureVerdict | null = upside >= 10 ? "better" : upside <= -5 ? "worse" : null;
        return { label: "To analysts' target", value: `${signed(upside)}`, against: null, verdict };
      },
      () => {
        const peg = model("PEG");
        return peg && peg.value! > 0 ? { label: "P/E to growth", value: peg.value!.toFixed(2), against: null, verdict: toneOf(peg.signal) } : null;
      },
    ]);
  }

  // Momentum: the price against the market and its own averages, then what analysts say.
  const price = data.stock.price;
  const averages = data.technicals?.moving_averages;
  const vsAverage = (label: string, average: number | null | undefined): PillarRow | null => {
    if (!fin(average) || average <= 0 || !fin(price) || price <= 0) return null;
    const gap = ((price - average) / average) * 100;
    const verdict: FigureVerdict | null = Math.abs(gap) < 1 ? "same" : gap > 0 ? "better" : "worse";
    return { label, value: Math.abs(gap) < 1 ? "right on it" : `${Math.abs(gap).toFixed(0)}% ${gap > 0 ? "above" : "below"}`, against: null, verdict };
  };
  return first([
    () => {
      const own = facts?.returns?.three_month_pct;
      const market = data.sp500?.m3;
      if (!fin(own) || !fin(market)) return null;
      const verdict = compareVerdict(own, market, "high", 1);
      return { label: "3 months", value: signed(own), against: against(verdict, `S&P ${signed(market)}`, "S&P 500"), verdict };
    },
    () => vsAverage("200-day average", averages?.sma_200),
    // Ahead of the 50-day line: it mostly repeats the 200-day one, and analysts are part of the score.
    () => {
      // The consensus word the Valuation tab prints, else the model's mean rating on the usual scale (buy up to 2.5).
      const said = String(facts?.analyst?.label ?? "").toLowerCase();
      const rating = model("Analyst rating");
      const lean = said.includes("buy") ? "buy" : said.includes("sell") ? "sell" : said ? "neither" : rating ? (rating.value! <= 2.5 ? "buy" : rating.value! >= 3.5 ? "sell" : "neither") : null;
      if (!lean) return null;
      return {
        label: "Analysts lean",
        value: lean === "buy" ? "To buying" : lean === "sell" ? "To selling" : "Neither way",
        against: null,
        verdict: lean === "buy" ? "better" : lean === "sell" ? "worse" : null,
      };
    },
    () => vsAverage("50-day average", averages?.sma_50),
    () => (model("1-month performance") ? modelRow("1 month", model("1-month performance")!, signed) : null),
    () => (model("Analyst consensus") ? { label: "Analysts saying buy", value: pct(model("Analyst consensus")!.value!), against: null, verdict: toneOf(model("Analyst consensus")!.signal) } : null),
  ]);
}

/**
 * Each pillar's rows, cut to one count for all of them so the tiles end level: three when every pillar has three, two
 * when one has only two (a pillar with fewer shows what it has).
 */
export function pillarRows(keys: ReadonlyArray<PillarKey>, data: SectionData, balanceSheet: boolean): Record<PillarKey, PillarRow[]> {
  const all = Object.fromEntries(keys.map((key) => [key, pillarCandidates(key, data, balanceSheet)])) as Record<PillarKey, PillarRow[]>;
  const fewest = keys.length ? Math.min(...keys.map((key) => all[key].length)) : 0;
  const count = Math.max(PILLAR_ROWS_MIN, Math.min(PILLAR_ROWS_MAX, fewest));
  for (const key of keys) all[key] = all[key].slice(0, count);
  return all;
}
