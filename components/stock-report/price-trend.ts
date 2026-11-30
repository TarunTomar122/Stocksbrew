/**
 * The Price trend tab's chart data and words: the last six months of closes with their 20-, 50- and 200-day averages,
 * the trend in one line, and momentum (RSI) in a word. Pure; the chart's data is shaped on the server
 * (section-data.ts) so only the six months it draws travel to the browser.
 */

export type ClosePoint = { date: string; close: number };

/** One drawn day: the close and each average, null where the history is too short to work it out. */
export type TrendPoint = { d: string; c: number; a20: number | null; a50: number | null; a200: number | null };

const DAY_MS = 86_400_000;

function fin(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function dayMs(iso: string): number {
  return Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
}

/**
 * Several cuts of one series (the chart's ranges: six months daily, a year and five years thinned) as one series,
 * oldest first: each day from the densest cut that covers it. A cut is used only before the start of the denser ones.
 */
export function mergeCuts(cuts: ReadonlyArray<ReadonlyArray<ClosePoint>>): ClosePoint[] {
  const byDate = new Map<string, number>();
  let earliest = "9999-12-31";
  for (const cut of cuts) {
    const clean = cut.filter((point) => /^\d{4}-\d{2}-\d{2}$/.test(point.date) && fin(point.close) && point.close > 0);
    if (!clean.length) continue;
    const start = clean.reduce((min, point) => (point.date < min ? point.date : min), clean[0]!.date);
    for (const point of clean) if (point.date < earliest) byDate.set(point.date, point.close);
    if (start < earliest) earliest = start;
  }
  return [...byDate.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([date, close]) => ({ date, close }));
}

/** Trading days to calendar days: about 252 sessions in 365 days. */
export function calendarSpan(tradingDays: number): number {
  return Math.round((tradingDays * 365) / 252);
}

/**
 * The simple moving average over the last `tradingDays` sessions at each point, as a time-weighted mean of the closes
 * in the matching calendar window: each close holds until the next one, so a series thinned to every other day (the
 * year's cut) weighs the same as a daily one. Null where the series does not reach back the whole window.
 */
export function movingAverage(series: ReadonlyArray<ClosePoint>, tradingDays: number): Array<number | null> {
  const span = calendarSpan(tradingDays) * DAY_MS;
  const times = series.map((point) => dayMs(point.date));
  const first = times[0] ?? 0;
  const out: Array<number | null> = [];
  let lo = 0;
  for (let i = 0; i < series.length; i += 1) {
    const end = times[i]! + DAY_MS;
    const start = end - span;
    if (start < first) {
      out.push(null);
      continue;
    }
    // The first close whose holding period ends after the window starts.
    while (lo < i && times[lo + 1]! <= start) lo += 1;
    let sum = 0;
    let weight = 0;
    for (let j = lo; j <= i; j += 1) {
      const from = Math.max(times[j]!, start);
      const to = j < i ? times[j + 1]! : end;
      if (to <= from) continue;
      sum += series[j]!.close * (to - from);
      weight += to - from;
    }
    out.push(weight > 0 ? sum / weight : null);
  }
  return out;
}

const round2 = (value: number | null) => (value == null ? null : Math.round(value * 100) / 100);

/** The last `months` of the merged series with each average, for the chart. Null under 20 drawn days. */
export function trendPoints(series: ReadonlyArray<ClosePoint>, months = 6): TrendPoint[] | null {
  if (series.length < 20) return null;
  const a20 = movingAverage(series, 20);
  const a50 = movingAverage(series, 50);
  const a200 = movingAverage(series, 200);
  const last = series[series.length - 1]!.date;
  const from = new Date(dayMs(last));
  from.setUTCMonth(from.getUTCMonth() - months);
  const cutoff = from.toISOString().slice(0, 10);
  const points: TrendPoint[] = [];
  series.forEach((point, index) => {
    if (point.date < cutoff) return;
    points.push({ d: point.date, c: round2(point.close)!, a20: round2(a20[index]!), a50: round2(a50[index]!), a200: round2(a200[index]!) });
  });
  return points.length >= 20 ? points : null;
}

export type Averages = { sma20?: number | null; sma50?: number | null; sma200?: number | null };

/** Within this share of an average the price is "just" above or under it. */
const NEAR_PCT = 2;

function listDays(labels: string[]): string {
  if (labels.length <= 1) return labels.join("");
  return `${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]}`;
}

/**
 * The trend in one line: "Uptrend: above its 50 and 200-day averages, just under its 20-day." The word reads the 50-
 * and 200-day averages (the longer trend); the 20-day only adds to the sentence. Null without a price or an average.
 */
export function trendVerdict(price: number | null | undefined, averages: Averages): string | null {
  if (!fin(price) || price <= 0) return null;
  const rows = [
    { days: "20", value: averages.sma20 },
    { days: "50", value: averages.sma50 },
    { days: "200", value: averages.sma200 },
  ].filter((row): row is { days: string; value: number } => fin(row.value) && row.value > 0);
  if (!rows.length) return null;
  const above = rows.filter((row) => price >= row.value);
  const below = rows.filter((row) => price < row.value);
  const longer = rows.filter((row) => row.days !== "20");
  const longAbove = longer.filter((row) => price >= row.value).length;
  const word = !longer.length
    ? above.length
      ? "Short-term uptrend"
      : "Short-term downtrend"
    : longAbove === longer.length
      ? "Uptrend"
      : longAbove === 0
        ? "Downtrend"
        : "Mixed";
  const near = (group: typeof rows) => group.every((row) => Math.abs(((price - row.value) / row.value) * 100) < NEAR_PCT);
  const clause = (group: typeof rows, side: "above" | "under", first: boolean) => {
    const days = listDays(group.map((row) => row.days));
    const noun = first ? (group.length > 1 ? "-day averages" : "-day average") : "-day";
    return `${near(group) ? "just " : ""}${side} its ${days}${noun}`;
  };
  // The side the longer trend is on first, so "Uptrend" reads "above ..." before "under ...".
  const lead = word === "Downtrend" || word === "Short-term downtrend" ? "under" : "above";
  const groups = lead === "above" ? ([[above, "above"], [below, "under"]] as const) : ([[below, "under"], [above, "above"]] as const);
  const parts = groups.filter(([group]) => group.length > 0).map(([group, side], index) => clause(group, side, index === 0));
  return `${word}: ${parts.join(", ")}.`;
}

export type Momentum = { word: "overbought" | "oversold" | "neutral"; rsi: number; tone: "up" | "down" | null };

/** RSI as a word: 70 and over is overbought (red), 30 and under oversold (green), else neutral. */
export function momentumOf(rsi: number | null | undefined): Momentum | null {
  if (!fin(rsi) || rsi < 0 || rsi > 100) return null;
  if (rsi >= 70) return { word: "overbought", rsi, tone: "down" };
  if (rsi <= 30) return { word: "oversold", rsi, tone: "up" };
  return { word: "neutral", rsi, tone: null };
}
