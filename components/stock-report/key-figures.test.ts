import { describe, expect, it } from "vitest";

import { allSectorMedians, figureVerdict } from "@/lib/sector-medians-shared";
import type { StockFacts } from "@/lib/stock";

import { keyFigureColumns, keyFigures } from "./key-figures";

describe("figureVerdict", () => {
  it("reads higher as better for margins and lower as better for debt", () => {
    expect(figureVerdict("gross_margin", 42, 31)).toBe("better");
    expect(figureVerdict("gross_margin", 20, 31)).toBe("worse");
    expect(figureVerdict("debt_equity", 0.4, 1.2)).toBe("better");
    expect(figureVerdict("debt_equity", 2.5, 1.2)).toBe("worse");
  });

  it("calls a gap within 10% of the median about the same", () => {
    expect(figureVerdict("roe", 21.9, 20)).toBe("same");
    expect(figureVerdict("roe", 18.1, 20)).toBe("same");
    expect(figureVerdict("roe", 22.5, 20)).toBe("better");
    expect(figureVerdict("current_ratio", 1.08, 1.0)).toBe("same");
    expect(figureVerdict("current_ratio", 1.2, 1.0)).toBe("better");
  });

  it("does not call a small gap better or worse because the median sits near zero", () => {
    expect(figureVerdict("rev_growth", 1.4, 1.0)).toBe("same");
    expect(figureVerdict("rev_growth", -0.5, 0.3)).toBe("same");
    expect(figureVerdict("rev_growth", -3, 0.3)).toBe("worse");
    expect(figureVerdict("buyback_yield", 0.15, 0.05)).toBe("same");
    expect(figureVerdict("rev_growth", -8, -4)).toBe("worse");
    expect(figureVerdict("debt_equity", 0.12, 0.1)).toBe("same");
  });

  it("gives no verdict without both figures or for a metric with no better side", () => {
    expect(figureVerdict("roe", 20, null)).toBeNull();
    expect(figureVerdict("roe", undefined, 20)).toBeNull();
    expect(figureVerdict("roe", Number.NaN, 20)).toBeNull();
    expect(figureVerdict("payout", 30, 50)).toBeNull();
  });
});

describe("allSectorMedians", () => {
  const row = (symbol: string, sector: string, extra: Record<string, number>, industry = "") => ({ symbol, sector, industry, ...extra });

  it("takes the middle of at least five stocks per sector and metric, and files each stock under its sector", () => {
    const rows = [1, 2, 3, 4, 5, 6].map((value) => row(`I${value}`, "Industrials", { roe: value * 10 }));
    rows.push(row("NEE", "Utilities", { roe: 5 }));
    const out = allSectorMedians(rows);
    expect(out.bySector.industrials).toEqual({ sector: "Industrials", values: { roe: 35 } });
    // One utility is not a sector median.
    expect(out.bySector.utilities).toBeUndefined();
    expect(out.symbolSector.I3).toBe("industrials");
  });

  it("leaves out negative equity, zero yields, missing sectors and banks' debt", () => {
    const rows = [
      ...[0.5, 0.8, 1.0, 1.4, 2.0].map((debt_equity, index) => row(`S${index}`, "Consumer Staples", { debt_equity, div_yield: 0, roe: 20 })),
      row("NEG", "Consumer Staples", { debt_equity: -4, roe: 900 }),
      { symbol: "X", sector: "", roe: 99 },
    ];
    const out = allSectorMedians(rows);
    expect(out.bySector["consumer-staples"]?.values.debt_equity).toBe(1);
    expect(out.bySector["consumer-staples"]?.values.roe).toBe(20);
    expect(out.bySector["consumer-staples"]?.values.div_yield).toBeUndefined();
    expect(Object.keys(out.bySector)).toEqual(["consumer-staples"]);
    const banks = allSectorMedians([1, 2, 3, 4, 5].map((value) => row(`B${value}`, "Financials", { debt_equity: value, roe: value }, "Banks - Regional")));
    expect(banks.bySector.financials?.values.debt_equity).toBeUndefined();
    expect(banks.bySector.financials?.values.roe).toBe(3);
  });
});

describe("keyFigures", () => {
  const facts = {
    financials: { fiscal_year: "FY2025", revenue: 61.6e9, revenue_growth_yoy_pct: 6.1, net_income: 3.5e9 },
    quality: { roe_pct: 25, roic_pct: 9, debt_to_equity: 1.3, current_ratio: 0.4 },
    dividends: { buyback_yield_pct: 0 },
  } as StockFacts;
  const latest = { period: "FY2025", gross_margin_pct: 30, operating_margin_pct: 10, profit_margin_pct: 5.7 };

  it("sets each figure against its sector and words revenue and net income by growth and margin", () => {
    const figures = keyFigures({
      facts,
      latest,
      yieldPct: 1.1,
      balanceSheet: false,
      currency: "$",
      medians: { sector: "Industrials", values: { rev_growth: 4.2, net_margin: 8.1, gross_margin: 31, roe: 14, debt_equity: 0.6, div_yield: 2 } },
    });
    const byKey = Object.fromEntries(figures.map((figure) => [figure.key, figure]));
    expect(byKey.revenue).toMatchObject({ value: "$61.6B", compare: "Up 6.1%, sector up 4.2%", verdict: "better", word: "Grows faster" });
    expect(byKey.net_income).toMatchObject({ value: "$3.5B", compare: "Margin 5.7%, sector 8.1%", verdict: "worse", word: "Thinner margin" });
    expect(byKey.gross_margin).toMatchObject({ compare: "Sector 31.0%", verdict: "same", word: "About the same" });
    expect(byKey.debt_equity).toMatchObject({ value: "1.30", compare: "Sector 0.60", verdict: "worse" });
    expect(byKey.div_yield).toMatchObject({ value: "1.10%", compare: "Sector 2.00%", verdict: "worse" });
    // No sector figure: plain, and after every compared one.
    expect(byKey.current_ratio).toMatchObject({ compare: null, verdict: null });
    const firstPlain = figures.findIndex((figure) => figure.compare == null);
    expect(figures.slice(firstPlain).every((figure) => figure.compare == null)).toBe(true);
    expect(figures.some((figure) => figure.label.includes("EPS"))).toBe(false);
  });

  it("keeps revenue growth and net margin words without a sector", () => {
    const figures = keyFigures({ facts, latest, yieldPct: null, balanceSheet: false, currency: "$", medians: null });
    expect(figures[0]).toMatchObject({ key: "revenue", compare: "Up 6.1% on last year", verdict: null });
    expect(figures[1]).toMatchObject({ key: "net_income", compare: "Margin 5.7%", verdict: null });
  });

  it("drops a bank's gross margin, debt and current ratio, and judges nothing on negative equity", () => {
    const bank = keyFigures({ facts, latest, yieldPct: null, balanceSheet: true, currency: "$", medians: { sector: "Financials", values: { roe: 10 } } });
    expect(bank.map((figure) => figure.key)).not.toContain("gross_margin");
    expect(bank.map((figure) => figure.key)).not.toContain("debt_equity");
    const negative = keyFigures({
      facts: { ...facts, quality: { ...facts.quality, debt_to_equity: -3 } },
      latest,
      yieldPct: null,
      balanceSheet: false,
      currency: "$",
      medians: { sector: "Industrials", values: { roe: 10, debt_equity: 0.8 } },
    });
    expect(negative.find((figure) => figure.key === "roe")).toMatchObject({ compare: null, verdict: null });
    expect(negative.find((figure) => figure.key === "debt_equity")).toMatchObject({ compare: null, verdict: null });
  });
});

describe("keyFigureColumns", () => {
  it("picks three or four columns, whichever leaves fewer empty slots", () => {
    expect(keyFigureColumns(2)).toBe(2);
    expect(keyFigureColumns(3)).toBe(3);
    expect(keyFigureColumns(5)).toBe(3);
    expect(keyFigureColumns(6)).toBe(3);
    expect(keyFigureColumns(7)).toBe(4);
    expect(keyFigureColumns(8)).toBe(4);
    expect(keyFigureColumns(9)).toBe(3);
    expect(keyFigureColumns(10)).toBe(4);
    expect(keyFigureColumns(11)).toBe(4);
  });
});
