/**
 * The Valuation tab's multiples against the stock's rivals (the peers the Rivals tab lists): each multiple's plain
 * name, the rivals' median, one word for where the stock sits, and the tab's one-line verdict. Pure.
 */

export type MultipleKey = "pe" | "fpe" | "ps" | "pfcf" | "ev";

/** Plain names for the multiples, with the technical name kept for a hover title. */
export const MULTIPLE_NAMES: Record<MultipleKey, { plain: string; technical: string }> = {
  pe: { plain: "Price / earnings", technical: "P/E, trailing 12 months" },
  fpe: { plain: "Price / next year's earnings", technical: "Forward P/E" },
  ps: { plain: "Price / sales", technical: "P/S" },
  pfcf: { plain: "Price / cash it makes", technical: "P/FCF, price to free cash flow" },
  ev: { plain: "Value / profit before costs", technical: "EV/EBITDA" },
};

export type CompareWord = "cheaper" | "about the same" | "pricier";

function fin(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** The middle of the positive, finite values; null under `min` of them. */
export function median(values: ReadonlyArray<number | null | undefined>, min = 2): number | null {
  const kept = values.filter((value): value is number => fin(value) && value > 0).sort((a, b) => a - b);
  if (kept.length < min) return null;
  const mid = kept.length >> 1;
  return kept.length % 2 ? kept[mid]! : (kept[mid - 1]! + kept[mid]!) / 2;
}

/** How far the stock's multiple sits from its rivals', in percent of theirs. */
export function gapPct(own: number, rivals: number): number {
  return ((own - rivals) / rivals) * 100;
}

/** A lower multiple is cheaper; within 10% either way is about the same. */
export function compareWord(own: number, rivals: number): CompareWord {
  const gap = gapPct(own, rivals);
  if (Math.abs(gap) <= 10) return "about the same";
  return gap < 0 ? "cheaper" : "pricier";
}

/**
 * The tab's verdict in one line: "Priced a bit above its rivals · analysts see 21% upside". The rivals part reads the
 * price / earnings gap when it has one, else the middle gap of the multiples that have a rival figure. Only the parts
 * we have data for; null when neither.
 */
export function valuationVerdict(input: {
  gaps: Array<{ key: MultipleKey; gap: number }>;
  price: number | null | undefined;
  target: number | null | undefined;
}): string | null {
  const parts: string[] = [];
  const pe = input.gaps.find((row) => row.key === "pe");
  const sorted = input.gaps.map((row) => row.gap).sort((a, b) => a - b);
  const gap = pe ? pe.gap : sorted.length ? sorted[sorted.length >> 1]! : null;
  if (gap != null && Number.isFinite(gap)) {
    const size = Math.abs(gap);
    if (size <= 10) parts.push("Priced about the same as its rivals");
    else parts.push(`Priced ${size <= 30 ? "a bit" : "well"} ${gap > 0 ? "above" : "below"} its rivals`);
  }
  if (fin(input.price) && input.price > 0 && fin(input.target) && input.target > 0) {
    const upside = ((input.target - input.price) / input.price) * 100;
    const whole = Math.round(Math.abs(upside));
    if (whole < 2) parts.push("analysts' target is about today's price");
    else parts.push(`analysts see ${whole}% ${upside > 0 ? "upside" : "downside"}`);
  }
  if (!parts.length) return null;
  const line = parts.join(" · ");
  return line.charAt(0).toUpperCase() + line.slice(1);
}
