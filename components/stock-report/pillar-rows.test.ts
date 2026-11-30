import { describe, expect, it } from "vitest";

import { pillarRows } from "./pillar-rows";
import type { SectionData } from "./types";

const metric = (label: string, value: number, extra: Record<string, unknown> = {}) => ({
  label,
  value,
  benchmark: null,
  benchmark_label: "",
  signal: "green",
  summary: "",
  score: 70,
  ...extra,
});

function data(overrides: Partial<SectionData> = {}): SectionData {
  return {
    stock: { ticker: "TEST", name: "Test", instrument_id: "US_TEST", price: 100, day_change_pct: 0 },
    facts: {
      financials: { revenue_growth_yoy_pct: 18 },
      financial_history: [{ period: "FY2025", gross_margin_pct: 60, operating_margin_pct: 20 }],
      quality: { roe_pct: 25, debt_to_equity: 0.5 },
      returns: { three_month_pct: 4 },
      analyst: { target_price: 120 },
    },
    fundamentals: { pe_ttm: 20 },
    intelPro: {
      pillars: {
        growth: { score: 80, verdict: "strong", weight: 1, metrics: [metric("EPS growth (TTM)", 30)] },
        quality: { score: 80, verdict: "strong", weight: 1, metrics: [] },
        valuation: {
          score: 60,
          verdict: "solid",
          weight: 1,
          metrics: [metric("Forward P/E", 18, { benchmark: 20, benchmark_label: "Sector avg" })],
        },
        momentum: { score: 60, verdict: "solid", weight: 1, metrics: [metric("Analyst rating", 1.8)] },
      },
    },
    technicals: { moving_averages: { sma_200: 90, sma_50: 99.5 } },
    sp500: { m1: 1, m3: 3.8 },
    sectorPe: 25,
    sectorMedians: { sector: "Technology", values: { rev_growth: 6, eps_growth: 29, gross_margin: 50, roe: 15, debt_equity: 0.8 } },
    ...overrides,
  } as unknown as SectionData;
}

describe("pillarRows", () => {
  it("sets each measure against the sector and says 'in line' when they are about the same", () => {
    const rows = pillarRows(["growth", "quality", "valuation", "momentum"], data(), false);
    expect(rows.growth[0]).toEqual({ label: "Sales growth", value: "+18%", against: "vs +6.0%", verdict: "better" });
    expect(rows.growth[1]).toMatchObject({ label: "EPS growth", value: "+30%", against: "in line", verdict: "same" });
    expect(rows.quality.map((row) => row.label)).toEqual(["Return on equity", "Gross margin"]);
    expect(rows.quality[1]).toMatchObject({ value: "60%", against: "vs 50%", verdict: "better" });
    // P/E against the sector P/E Key facts uses; lower is better.
    expect(rows.valuation[0]).toMatchObject({ label: "P/E", value: "20.0×", against: "vs 25.0×", verdict: "better" });
    expect(rows.momentum[0]).toMatchObject({ label: "3 months", value: "+4.0%", against: "in line with S&P 500", verdict: "same" });
    expect(rows.momentum[1]).toMatchObject({ label: "200-day average", value: "11% above", verdict: "better" });
  });

  it("cuts every pillar to the same count so the tiles end level", () => {
    const rows = pillarRows(["growth", "quality", "valuation", "momentum"], data(), false);
    // Growth has only two measures here, so every pillar shows two.
    expect(new Set(Object.values(rows).map((list) => list.length))).toEqual(new Set([2]));
  });

  it("judges nothing on negative equity and keeps the page's own P/E without a sector P/E", () => {
    const base = data();
    const negative = data({
      facts: { ...base.facts, quality: { roe_pct: -250, debt_to_equity: -3 } } as SectionData["facts"],
      sectorPe: null,
      intelPro: {
        ...base.intelPro!,
        pillars: {
          ...base.intelPro!.pillars,
          quality: { score: 60, verdict: "solid", weight: 1, metrics: [metric("ROE", -250)] },
          valuation: { score: 60, verdict: "solid", weight: 1, metrics: [metric("P/E TTM", 41.7, { benchmark: 25, benchmark_label: "Sector avg" })] },
        },
      } as SectionData["intelPro"],
    });
    const rows = pillarRows(["quality", "valuation"], negative, false);
    expect(rows.quality.map((row) => row.label)).not.toContain("Return on equity");
    expect(rows.valuation[0]).toMatchObject({ label: "P/E", value: "20.0×", against: "vs 25.0×", verdict: "better" });
  });

  it("does not set a twelve-month figure against a five-year sector average", () => {
    const base = data({ sectorMedians: null });
    const rows = pillarRows(["growth"], {
      ...base,
      intelPro: {
        ...base.intelPro!,
        pillars: { ...base.intelPro!.pillars, growth: { score: 80, verdict: "strong", weight: 1, metrics: [metric("EPS growth (TTM)", 40, { benchmark: 12, benchmark_label: "Sector 5Y avg" })] } },
      } as SectionData["intelPro"],
    }, false);
    expect(rows.growth.find((row) => row.label === "EPS growth")).toMatchObject({ value: "+40%", against: null, verdict: "better" });
  });

  it("leaves a bank's gross margin and debt out", () => {
    const rows = pillarRows(["quality"], data(), true);
    expect(rows.quality.map((row) => row.label)).not.toContain("Gross margin");
    expect(rows.quality.map((row) => row.label)).not.toContain("Debt to equity");
  });
});
