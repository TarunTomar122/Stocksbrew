/**
 * The verdict chips on /portfolio/xray: each figure against the S&P 500's own, said as a word instead of two bars
 * (owner, Dec 3: "too much sliders for no reason"). Every chip comes from one rule here, so "Calmer" means the same
 * thing wherever it shows. `good` and `bad` colour the chip; `flat` is a plain fact, neither.
 *
 * Pure, safe on both sides.
 */

export type VerdictTone = "good" | "bad" | "flat";
export type Verdict = { word: string; tone: VerdictTone };

/** "2.1×", "3×": a ratio said once it is big enough to matter. */
function times(ratio: number): string {
  return `${ratio >= 9.95 ? Math.round(ratio) : Number(ratio.toFixed(1))}×`;
}

/** One holding, or the top five, against the S&P 500's: twice its share is the point a stock starts to steer the mix. */
export function weightVerdict(mine: number, sp: number | null | undefined): Verdict | null {
  if (sp === null || sp === undefined || sp <= 0) return null;
  const ratio = mine / sp;
  if (ratio >= 1.5) return { word: `${times(ratio)} the S&P`, tone: "bad" };
  if (ratio <= 0.67) return { word: "More spread", tone: "good" };
  return { word: "Like the S&P", tone: "flat" };
}

/** "Behaves like N stocks" against the S&P 500's own N. */
export function spreadVerdict(mine: number, sp: number | null | undefined): Verdict | null {
  if (sp === null || sp === undefined || sp <= 0) return null;
  const ratio = mine / sp;
  if (ratio < 0.5) return { word: "Concentrated", tone: "bad" };
  if (ratio < 0.85) return { word: "Tighter", tone: "flat" };
  return { word: "Well spread", tone: "good" };
}

/** How much the mix moves when the S&P 500 moves 1%. */
export function sensitivityVerdict(mine: number): Verdict {
  if (mine >= 1.15) return { word: "Moves more", tone: "bad" };
  if (mine <= 0.85) return { word: "Moves less", tone: "good" };
  return { word: "Moves with it", tone: "flat" };
}

/** The yearly up-and-down against the S&P 500's. */
export function swingVerdict(mine: number, sp: number): Verdict | null {
  if (!(sp > 0)) return null;
  const ratio = mine / sp;
  if (ratio >= 1.15) return { word: "Wilder", tone: "bad" };
  if (ratio <= 0.85) return { word: "Calmer", tone: "good" };
  return { word: "Like the S&P", tone: "flat" };
}

/** A fall (negative percent) against the S&P 500's over the same days: two points either way is the same fall. */
export function fallVerdict(mine: number, sp: number | null | undefined): Verdict | null {
  if (sp === null || sp === undefined) return null;
  if (mine < sp - 2) return { word: "Fell more", tone: "bad" };
  if (mine > sp + 2) return { word: "Fell less", tone: "good" };
  return { word: "Like the S&P", tone: "flat" };
}

/** A rise against the S&P 500's over the same days. */
export function riseVerdict(mine: number, sp: number | null | undefined): Verdict | null {
  if (sp === null || sp === undefined) return null;
  if (mine > sp + 2) return { word: "Rose more", tone: "good" };
  if (mine < sp - 2) return { word: "Rose less", tone: "bad" };
  return { word: "Like the S&P", tone: "flat" };
}

/** A return over a window against the S&P 500's: half a point either way is even. */
export function returnVerdict(mine: number, sp: number | null | undefined): Verdict | null {
  if (sp === null || sp === undefined) return null;
  const gap = mine - sp;
  if (Math.abs(gap) < 0.5) return { word: "Even", tone: "flat" };
  const pts = `${Math.abs(gap) >= 9.95 ? Math.round(Math.abs(gap)) : Math.abs(gap).toFixed(1)} pts`;
  return gap > 0 ? { word: `Beat by ${pts}`, tone: "good" } : { word: `Behind by ${pts}`, tone: "bad" };
}

/**
 * How much two funds repeat each other (shared weight, the smaller of the two), in the bands fund-overlap tools use:
 * under 20% low, 20 to 50 moderate, 50 to 80 high, 80 and up very high.
 */
export function overlapVerdict(shared: number): Verdict {
  if (shared >= 80) return { word: "Very high", tone: "bad" };
  if (shared >= 50) return { word: "High", tone: "bad" };
  if (shared >= 20) return { word: "Moderate", tone: "flat" };
  return { word: "Low", tone: "good" };
}

export type LeanVerdictKey = "pe" | "growth" | "margin" | "giants" | "yield";

/**
 * A "what it's made of" figure against the S&P 500's: a tenth either way is the same. Price and size are facts, not
 * good or bad; growth and margin read better higher.
 */
export function leanVerdict(key: LeanVerdictKey, mine: number, sp: number | null | undefined): Verdict | null {
  if (sp === null || sp === undefined || sp === 0) return null;
  const ratio = mine / sp;
  const higher = ratio >= 1.1;
  const lower = ratio <= 0.9;
  if (!higher && !lower) return { word: "Like the S&P", tone: "flat" };
  switch (key) {
    case "pe":
      return { word: higher ? "Pricier" : "Cheaper", tone: "flat" };
    case "growth":
      return higher ? { word: "Faster growth", tone: "good" } : { word: "Slower growth", tone: "bad" };
    case "margin":
      return higher ? { word: "Higher margins", tone: "good" } : { word: "Thinner margins", tone: "bad" };
    case "giants":
      return { word: higher ? "More giants" : "Fewer giants", tone: "flat" };
    case "yield":
      return { word: higher ? "Pays more" : "Pays less", tone: "flat" };
  }
}

/**
 * The largest sector's lean, for the mix's one-word label: "Tech-heavy" when it holds at least ten points more than
 * the S&P 500 does (or, with no S&P figure, over 40% of the money); null when nothing leans that far.
 */
export function leanLabel(sectors: readonly { sector: string; pct: number; spPct: number | null }[]): string | null {
  // Funds as typed and money we cannot place are not a sector to lean on.
  const top = [...sectors].filter((row) => row.sector !== "Funds" && row.sector !== "Unclassified").sort((a, b) => b.pct - a.pct)[0];
  if (!top) return null;
  const leans = top.spPct !== null ? top.pct - top.spPct >= 10 : top.pct >= 40;
  if (!leans) return null;
  return `${SHORT_SECTOR[top.sector] ?? top.sector}-heavy`;
}

const SHORT_SECTOR: Record<string, string> = {
  Technology: "Tech",
  "Communication Services": "Media",
  "Consumer Discretionary": "Consumer",
  "Consumer Staples": "Staples",
  "Health Care": "Health",
  Financials: "Finance",
  "Real Estate": "Property",
};
