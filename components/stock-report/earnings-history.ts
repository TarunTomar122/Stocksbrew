/**
 * The Earnings tab's reports in numbers: EPS against the estimate and how the stock moved on the day the market could
 * first trade on the news. Shaped on the server (section-data.ts) from the calendar rows and the chart's daily closes.
 * Pure.
 */

import type { ClosePoint } from "./price-trend";

/** A calendar row as stored (`tm_earnings_events`): the page's EarningsEvent plus the reported figures when in. */
export type CalendarRow = {
  event_date: string;
  time?: string | null;
  eps_estimate?: number | null;
  estimated_eps?: number | null;
  reported_eps?: number | null;
  eps_surprise?: number | null;
};

export type ReportRow = {
  date: string;
  time: "bmo" | "amc" | "during" | null;
  actual: number | null;
  estimate: number | null;
  /** EPS against the estimate, in percent of the estimate's size. */
  surprisePct: number | null;
  /** The stock's close-to-close move on the first session that traded on the report. */
  movePct: number | null;
};

const DAY_MS = 86_400_000;

function fin(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function dayMs(iso: string): number {
  return Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
}

/** At most this many calendar days between two closes for them to count as back-to-back sessions (a long weekend). */
const MAX_SESSION_GAP_DAYS = 4;

/**
 * The stock's move on the session that first traded on a report: the report day against the close before it when it
 * came before the open or during the day, the next session against the report day when it came after the close. Null
 * when the closes do not have both sessions back to back (a thinned or missing stretch would stretch the move).
 */
export function reportMove(closes: ReadonlyArray<ClosePoint>, date: string, time: ReportRow["time"]): number | null {
  const day = date.slice(0, 10);
  const index = time === "amc" ? closes.findIndex((point) => point.date > day) : closes.findIndex((point) => point.date === day);
  if (index <= 0) return null;
  const session = closes[index]!;
  const before = closes[index - 1]!;
  if (time === "amc" && before.date !== day) return null;
  if ((dayMs(session.date) - dayMs(before.date)) / DAY_MS > MAX_SESSION_GAP_DAYS) return null;
  if (time === "amc" && (dayMs(session.date) - dayMs(day)) / DAY_MS > MAX_SESSION_GAP_DAYS) return null;
  return (session.close / before.close - 1) * 100;
}

/**
 * Every past report newest first with what we have on it. A row whose stored surprise disagrees with its two figures
 * mixes two bases, so neither figure is used (as lib/stock-signals.ts does).
 */
export function reportRows(rows: ReadonlyArray<CalendarRow>, closes: ReadonlyArray<ClosePoint>, today: string): ReportRow[] {
  const byDate = new Map<string, CalendarRow>();
  for (const row of rows) {
    const date = String(row.event_date ?? "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today) continue;
    byDate.set(date, row);
  }
  return [...byDate.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([date, row]) => {
      const time = row.time === "bmo" || row.time === "amc" || row.time === "during" ? row.time : null;
      const actual = fin(row.reported_eps) ? row.reported_eps : null;
      const estimate = fin(row.estimated_eps) ? row.estimated_eps : fin(row.eps_estimate) ? row.eps_estimate : null;
      const agrees = actual !== null && estimate !== null && (!fin(row.eps_surprise) || Math.abs(actual - estimate - row.eps_surprise) <= 0.015);
      const surprisePct = agrees && estimate !== 0 ? ((actual! - estimate!) / Math.abs(estimate!)) * 100 : null;
      return {
        date,
        time,
        actual: agrees ? actual : null,
        estimate: actual === null || agrees ? estimate : null,
        surprisePct,
        // Only a report we know came before the open or after the close has one session to read; "during" is what the
        // calendar says when it was not told, and reading the wrong day would contradict the write-up.
        movePct: time === "bmo" || time === "amc" ? reportMove(closes, date, time) : null,
      };
    });
}

/** "Beat by 5%", "Missed by 3%", "Matched estimates"; null without both figures. */
export function surpriseWords(surprisePct: number | null): string | null {
  if (surprisePct == null || !Number.isFinite(surprisePct)) return null;
  const whole = Math.round(Math.abs(surprisePct));
  if (whole === 0) return "Matched estimates";
  return `${surprisePct > 0 ? "Beat" : "Missed"} by ${whole}%`;
}

/**
 * "stock fell 1.8% that day" ("the next day" after an after-the-close report, "after the report" when we do not know
 * which session it was); null without a move.
 */
export function moveWords(movePct: number | null, time: ReportRow["time"]): string | null {
  if (movePct == null || !Number.isFinite(movePct)) return null;
  const when = time === "amc" ? "the next day" : time === "bmo" ? "that day" : "after the report";
  const size = Math.abs(movePct);
  if (size < 0.05) return `stock was flat ${when}`;
  return `stock ${movePct > 0 ? "rose" : "fell"} ${size.toFixed(1)}% ${when}`;
}

/**
 * The move our write-up states, when it states one in the usual form ("down 1.81% from the previous close"): a
 * fallback for a report whose closes are not in the chart. Null when it says no plain figure.
 */
export function writtenMove(text: string | null | undefined): number | null {
  const match = /\b(up|down|rose|fell|gained|lost|dropped|climbed|slid)\s+(?:by\s+)?(\d+(?:\.\d+)?)%/i.exec(String(text ?? ""));
  if (!match) return null;
  const size = Number(match[2]);
  if (!Number.isFinite(size)) return null;
  return /^(up|rose|gained|climbed)$/i.test(match[1]!) ? size : -size;
}

/**
 * Whether a write-up's line repeats a figure the card already shows (owner rule 1: no number said twice): any of the
 * given numbers as written ("1.56", "4.63", "1.81"), with a dollar sign or a percent or bare.
 */
export function repeatsFigure(line: string, figures: ReadonlyArray<number | null | undefined>): boolean {
  for (const figure of figures) {
    if (figure == null || !Number.isFinite(figure)) continue;
    const size = Math.abs(figure);
    for (const text of new Set([size.toFixed(2), size.toFixed(1)])) {
      if (text === "0.0" || text === "0.00") continue;
      if (new RegExp(`(?<![\\d.])${text.replace(".", "\\.")}(?![\\d])`).test(line)) return true;
    }
  }
  return false;
}

/** Guidance worth a line: a write-up's "No specific guidance was provided" says nothing. */
export function realGuidance(text: string | null | undefined): string | null {
  const clean = String(text ?? "").trim();
  if (!clean) return null;
  if (/\b(?:no|not any|did not (?:provide|give|issue|offer)|without)\b[^.]{0,40}\bguidance\b|\bguidance\b[^.]{0,40}\b(?:not (?:provided|given|available|disclosed)|unavailable)\b/i.test(clean)) return null;
  return clean;
}
