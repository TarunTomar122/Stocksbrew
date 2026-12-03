import type { PortfolioAnalysis } from "./types";
import {
  fallVerdict,
  leanLabel,
  overlapVerdict,
  riseVerdict,
  spreadVerdict,
  swingVerdict,
  weightVerdict,
  type Verdict,
} from "./verdicts";

/**
 * The mix's check-up (owner, Dec 3): how many stocks it behaves like, its lean, then one row per question the analysis
 * answers, each a figure and a verdict word against the S&P 500. The page's check-up card
 * (components/portfolio/analysis/checkup.tsx) and the page's share picture (lib/og/tool-cards.ts) both draw this, so
 * the two never disagree. Pure, safe on both sides.
 */

export type CheckupRow = {
  key: "largest" | "top5" | "swings" | "overlap" | "shock";
  label: string;
  /** Logos to draw beside the figure (a holding, two funds). */
  tickers: string[];
  /** The one big number on the tile. */
  figure: string;
  /** A few words under it when the label and logos do not already say what it is of; empty otherwise. */
  caption: string;
  verdict: Verdict | null;
  /** The section on /portfolio/xray the row opens. */
  href: string;
  /** The S&P 500's own figure, for a hover title. */
  title: string | null;
};

export type Checkup = {
  holdings: number;
  /**
   * "stocks" when every line is a company (or the funds were opened into theirs); "equal bets" when a fund counts as
   * one line, since a fund held as typed is not one stock.
   */
  unit: "stocks" | "equal bets";
  /** How many equal-sized stocks the spread behaves like, and the S&P 500's own. */
  bets: number;
  spBets: number | null;
  spread: Verdict | null;
  lean: string | null;
  rows: CheckupRow[];
  /** On Free, the deeper rows held back (label only): they go to the Pro card. */
  locked: { key: CheckupRow["key"]; label: string }[];
};

/** "11", "7.2": whole once it is big enough to read that way. */
export function betsWord(value: number): string {
  return value >= 9.95 ? `${Math.round(value)}` : value.toFixed(1);
}

function pct(value: number): string {
  if (value === 0) return "0%";
  return `${value.toFixed(Math.abs(value) >= 9.95 ? 0 : 1).replace(/^-/, "−")}%`;
}

function signed(value: number): string {
  const shown = Math.round(value);
  if (shown === 0) return "0%";
  return `${shown > 0 ? "+" : "−"}${Math.abs(shown)}%`;
}

/** The two funds that repeat each other most, and how much: the overlap grid's biggest cell off the diagonal. */
export function closestFunds(matrix: { funds: string[]; pct: number[][] } | null | undefined): { a: string; b: string; shared: number } | null {
  if (!matrix || matrix.funds.length < 2) return null;
  let best: { a: string; b: string; shared: number } | null = null;
  for (let i = 0; i < matrix.funds.length; i++) {
    for (let j = i + 1; j < matrix.funds.length; j++) {
      const shared = matrix.pct[i]?.[j];
      if (typeof shared === "number" && (!best || shared > best.shared)) best = { a: matrix.funds[i]!, b: matrix.funds[j]!, shared };
    }
  }
  return best;
}

/** The most tiles the check-up draws: a two-by-two under its lead tile (the locked checks share one tile). */
export const CHECKUP_TILES = 4;

/**
 * Which rows get a tile: the biggest holding, the swings, the doubling up and the worst shock first; the top five
 * only when there is room (the money map already shows it). Locked rows fill the rest on Free.
 */
export function pickTiles(checkup: Checkup): { rows: CheckupRow[]; locked: Checkup["locked"] } {
  const order: CheckupRow["key"][] = ["largest", "swings", "overlap", "shock", "top5"];
  const rows = [...checkup.rows].sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
  const kept = rows.filter((row) => row.key !== "top5").slice(0, CHECKUP_TILES);
  const locked = checkup.locked.slice(0, CHECKUP_TILES - kept.length);
  const top5 = rows.find((row) => row.key === "top5");
  if (top5 && kept.length + (locked.length > 0 ? 1 : 0) < CHECKUP_TILES) kept.splice(1, 0, top5);
  return { rows: kept, locked };
}

export function buildCheckup(analysis: PortfolioAnalysis): Checkup | null {
  const c = analysis.concentration;
  if (!c) return null;
  const rows: CheckupRow[] = [];
  if (c.largest) {
    rows.push({
      key: "largest",
      label: "Biggest",
      tickers: [c.largest.ticker],
      figure: pct(c.largest.weight),
      caption: "",
      verdict: weightVerdict(c.largest.weight, c.sp.largest?.weight),
      href: "#concentration",
      title: c.sp.largest ? `The S&P 500's biggest, ${c.sp.largest.ticker}, is ${pct(c.sp.largest.weight)}` : null,
    });
  }
  if (c.top5Tickers.length > 1) {
    rows.push({
      key: "top5",
      label: `Top ${Math.min(5, c.top5Tickers.length)}`,
      tickers: [],
      figure: pct(c.top5),
      caption: "",
      verdict: weightVerdict(c.top5, c.sp.top5),
      href: "#concentration",
      title: c.sp.top5 !== null ? `The S&P 500's top five are ${pct(c.sp.top5)}` : null,
    });
  }
  const risk = analysis.risk;
  if (risk) {
    rows.push({
      key: "swings",
      label: "Swings",
      tickers: [],
      figure: pct(risk.swing),
      caption: "up and down a year",
      verdict: swingVerdict(risk.swing, risk.spSwing),
      href: "#swings",
      title: `The S&P 500 swings ${pct(risk.spSwing)} a year`,
    });
  }
  const funds = closestFunds(analysis.overlap?.matrix);
  if (funds) {
    rows.push({
      key: "overlap",
      label: "Doubling up",
      tickers: [funds.a, funds.b],
      figure: pct(funds.shared),
      caption: "",
      verdict: overlapVerdict(funds.shared),
      href: "#overlap",
      title: `${funds.a} and ${funds.b} hold ${pct(funds.shared)} of the same companies`,
    });
  }
  const crashes = analysis.crashes;
  const worst = crashes?.worst ? crashes.episodes.find((episode) => episode.id === crashes.worst!.id) : null;
  if (worst) {
    rows.push({
      key: "shock",
      label: "Worst shock",
      tickers: [],
      figure: signed(worst.book),
      caption: `in the ${worst.name.replace(/^\d{4}\s+/, "")}`,
      verdict: worst.kind === "fall" ? fallVerdict(worst.book, worst.sp) : riseVerdict(worst.book, worst.sp),
      href: "#crashes",
      title: worst.sp !== null ? `The S&P 500 went ${signed(worst.sp)}` : null,
    });
  }
  const locked: Checkup["locked"] = [];
  if (analysis.locked && analysis.mode === "mine") {
    const held = new Set(analysis.locked.modules);
    if (held.has("risk")) locked.push({ key: "swings", label: "Swings" });
    if (held.has("overlap")) locked.push({ key: "overlap", label: "Doubling up" });
    if (held.has("crashes")) locked.push({ key: "shock", label: "Worst shock" });
  }
  const fundsAsTyped = c.basis === "as-typed" && (c.tiles ?? []).some((tile) => tile.fund);
  return {
    holdings: analysis.holdings,
    unit: fundsAsTyped ? "equal bets" : "stocks",
    bets: c.equalBets,
    spBets: c.sp.equalBets,
    spread: spreadVerdict(c.equalBets, c.sp.equalBets),
    lean: leanLabel(c.sectors),
    rows,
    locked,
  };
}
