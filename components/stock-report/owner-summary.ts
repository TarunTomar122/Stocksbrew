/**
 * The Who owns it tab in a few words and three tiles: what insiders, the funds we follow and members of Congress did,
 * and the rows of each list biggest first. Pure.
 */

import type { PowerTrade } from "@/lib/power-trades";
import type { FundExitRow, FundPositionRow, InsiderTradeRow } from "@/lib/stock-ownership";

function fin(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

// ─── Insiders ────────────────────────────────────────────────────────────────

export type InsiderSummary = { sold: number; bought: number; sellers: number; buyers: number; trades: number };

/** Dollars sold and bought and how many people did each, over every open-market trade listed (one filing counted once). */
export function insiderSummary(rows: ReadonlyArray<InsiderTradeRow>): InsiderSummary {
  const seen = new Set<string>();
  const sellers = new Set<string>();
  const buyers = new Set<string>();
  let sold = 0;
  let bought = 0;
  let trades = 0;
  for (const row of rows) {
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    trades += 1;
    const value = fin(row.valueUsd) && row.valueUsd > 0 ? row.valueUsd : 0;
    if (row.action === "buy") {
      bought += value;
      buyers.add(row.insider);
    } else {
      sold += value;
      sellers.add(row.insider);
    }
  }
  return { sold, bought, sellers: sellers.size, buyers: buyers.size, trades };
}

/** "Insiders are selling." when the dollars lean clearly one way (two to one), "mixed" otherwise; null with no trades. */
export function insiderWord(summary: InsiderSummary): string | null {
  if (!summary.trades) return null;
  if (summary.sold > 2 * summary.bought) return "Insiders are selling.";
  if (summary.bought > 2 * summary.sold) return "Insiders are buying.";
  return "Insiders are mixed.";
}

/** A Form 4 title in a word or two: "Chief Executive Officer, Director" is "CEO", "EVP - Global Sales" is "EVP". */
export function shortRole(role: string | null | undefined): string {
  const text = String(role ?? "").trim();
  if (!text) return "";
  const first = text.split(/[,;]|\s+-\s+|\s+&\s+(?=Pres)/)[0]!.trim();
  const chief = /^chief\s+(\w+)(?:\s+(\w+))?\s+officer$/i.exec(first);
  if (chief) {
    const words = [chief[1], chief[2]].filter(Boolean) as string[];
    return `C${words.map((word) => word.charAt(0).toUpperCase()).join("")}O`;
  }
  if (/^(?:s?e?vp|senior vice president|executive vice president)\b/i.test(first)) {
    if (/^executive vice president/i.test(first)) return "EVP";
    if (/^senior vice president/i.test(first)) return "SVP";
    return first.split(/\s+/)[0]!.toUpperCase();
  }
  if (/10%\s*owner/i.test(text) && !/officer|director|president/i.test(text)) return "10% owner";
  return first.length > 22 ? `${first.slice(0, 21).trimEnd()}…` : first;
}

/** Biggest trade first; a trade without a dollar value goes after those with one, newest first. */
export function biggestInsiders(rows: ReadonlyArray<InsiderTradeRow>): InsiderTradeRow[] {
  return [...rows].sort((a, b) => (b.valueUsd ?? -1) - (a.valueUsd ?? -1) || b.transactionDate.localeCompare(a.transactionDate));
}

// ─── Funds ───────────────────────────────────────────────────────────────────

export type FundMove = { kind: "row"; row: FundPositionRow } | { kind: "exit"; row: FundExitRow };

/** A fund's manager by surname ("Warren Buffett" is "Buffett"), else the fund's own name. */
export function fundWho(fund: string, manager: string | null | undefined): string {
  const name = String(manager ?? "").trim();
  if (name && !/,|\b(?:llc|lp|inc|management|capital|partners|advisors|group)\b/i.test(name)) {
    const words = name.split(/\s+/).filter((word) => !/^(?:jr|sr|ii|iii|iv)\.?$/i.test(word));
    return words[words.length - 1] ?? name;
  }
  return fund;
}

/** What one fund did, in a few words: "Buffett added 12%", "Ackman bought in", "Burry sold out". Null when it held. */
export function fundActionWords(move: FundMove): string | null {
  const who = fundWho(move.row.fund, move.row.manager);
  if (move.kind === "exit") return `${who} sold out`;
  const row = move.row;
  if (row.action === "new") return `${who} bought in`;
  if (row.action === "added") return fin(row.changePct) && row.changePct > 0 ? `${who} added ${Math.round(row.changePct)}%` : `${who} added`;
  if (row.action === "trimmed") return fin(row.changePct) && row.changePct < 0 ? `${who} cut ${Math.round(Math.abs(row.changePct))}%` : `${who} cut`;
  return null;
}

/**
 * The single most notable fund move: the biggest position (by its share of the fund) that was opened, added to, cut or
 * sold out. Null when every fund only held.
 */
export function notableFundMove(rows: ReadonlyArray<FundPositionRow>, exits: ReadonlyArray<FundExitRow>): FundMove | null {
  const moves: Array<{ move: FundMove; weight: number }> = [
    ...rows.filter((row) => row.action && row.action !== "held").map((row) => ({ move: { kind: "row" as const, row }, weight: row.portfolioPct ?? 0 })),
    ...exits.map((row) => ({ move: { kind: "exit" as const, row }, weight: row.prevPortfolioPct ?? 0 })),
  ];
  moves.sort((a, b) => b.weight - a.weight);
  return moves[0]?.move ?? null;
}

/** "Funds are adding." / "cutting" / "mixed"; null when no fund moved. */
export function fundWord(added: number, cut: number): string | null {
  if (!added && !cut) return null;
  if (added > cut) return "Funds are adding.";
  if (cut > added) return "Funds are cutting.";
  return "Funds are mixed.";
}

/** Every fund row and exit, biggest position first (by dollars, then share of the fund). */
export function biggestFunds(rows: ReadonlyArray<FundPositionRow>, exits: ReadonlyArray<FundExitRow>): FundMove[] {
  return [
    ...rows.map((row) => ({ move: { kind: "row" as const, row }, size: row.valueUsd ?? -1, pct: row.portfolioPct ?? -1 })),
    ...exits.map((row) => ({ move: { kind: "exit" as const, row }, size: -1, pct: row.prevPortfolioPct ?? -1 })),
  ]
    .sort((a, b) => b.size - a.size || b.pct - a.pct)
    .map((item) => item.move);
}

// ─── Congress ────────────────────────────────────────────────────────────────

/** A trade of this much or more (its range's top) is worth listing; below it the tile alone says it. */
export const CONGRESS_LIST_MIN = 50_000;

export type CongressSummary = { buys: number; sales: number; low: number | null; high: number | null; small: boolean; trades: number };

/** Buys and sales, the smallest and largest disclosed amounts, and whether every trade was under $50K. */
export function congressSummary(trades: ReadonlyArray<PowerTrade>): CongressSummary {
  let low: number | null = null;
  let high: number | null = null;
  let small = true;
  for (const trade of trades) {
    const top = fin(trade.amount_high) ? trade.amount_high : fin(trade.amount_low) ? trade.amount_low : null;
    if (fin(trade.amount_low)) low = low == null ? trade.amount_low : Math.min(low, trade.amount_low);
    if (top != null) high = high == null ? top : Math.max(high, top);
    if (top == null || top > CONGRESS_LIST_MIN) small = false;
  }
  return {
    buys: trades.filter((trade) => trade.tx_type === "buy").length,
    sales: trades.filter((trade) => trade.tx_type === "sell").length,
    low,
    high,
    small: trades.length > 0 && small,
    trades: trades.length,
  };
}

/** "Congress is buying." only when its trades are not all small and lean one way. */
export function congressWord(summary: CongressSummary): string | null {
  if (!summary.trades || summary.small) return null;
  if (summary.buys > summary.sales) return "Congress is buying.";
  if (summary.sales > summary.buys) return "Congress is selling.";
  return null;
}

/** Biggest disclosed range first, then newest. */
export function biggestCongress(trades: ReadonlyArray<PowerTrade>): PowerTrade[] {
  const top = (trade: PowerTrade) => (fin(trade.amount_high) ? trade.amount_high : fin(trade.amount_low) ? trade.amount_low : -1);
  return [...trades].sort((a, b) => top(b) - top(a) || b.transaction_date.localeCompare(a.transaction_date));
}

// ─── Layout ──────────────────────────────────────────────────────────────────

/**
 * Rows a group shows before its "N more" toggle (TopRows: three, or four when only one would fold). A locked group's
 * placeholder counts as three.
 */
function visibleRows(count: number): number {
  return count <= 4 ? count : 4;
}

/**
 * The groups in pairs where two sit side by side, else alone at full width: side by side only when their visible rows
 * differ by one at most, so neither card ends far above the other (owner, Nov 30).
 */
export function pairOwnerGroups<T extends { size: number }>(groups: T[]): T[][] {
  const out: T[][] = [];
  let index = 0;
  while (index < groups.length) {
    const here = groups[index]!;
    const next = groups[index + 1];
    if (next && Math.abs(visibleRows(here.size) - visibleRows(next.size)) <= 1) {
      out.push([here, next]);
      index += 2;
    } else {
      out.push([here]);
      index += 1;
    }
  }
  return out;
}

/**
 * The teaser over a locked group's rows (owner, Nov 30): what is behind the lock in counts we may show, never a name
 * or an amount of one trade. "See the 4 insiders who sold $12.1M", "See which 1 fund added and 2 cut".
 */
export function insiderTeaser(totals: InsiderSummary, money: (value: number) => string): string {
  const people = (n: number) => (n === 1 ? "the insider" : `the ${n} insiders`);
  if (totals.sold > 0 && totals.sold >= 2 * totals.bought) return `See ${people(totals.sellers)} who sold ${money(totals.sold)}`;
  if (totals.bought > 0 && totals.bought >= 2 * totals.sold) return `See ${people(totals.buyers)} who bought ${money(totals.bought)}`;
  return `See who made the ${totals.trades} insider ${totals.trades === 1 ? "trade" : "trades"}`;
}

export function fundTeaser(added: number, cut: number, holders: number): string {
  const funds = (n: number) => `${n} ${n === 1 ? "fund" : "funds"}`;
  if (added && cut) return `See which ${funds(added)} added and ${cut} cut`;
  if (added) return `See which ${funds(added)} added`;
  if (cut) return `See which ${funds(cut)} cut`;
  return `See the ${funds(holders)} that hold it`;
}

export function congressTeaser(listed: number): string {
  return `See the ${listed} ${listed === 1 ? "trade" : "trades"} by members of Congress`;
}

/** The tab's verdict: the parts that have something to say, at most three short sentences. */
export function ownershipVerdict(parts: Array<string | null>): string | null {
  const said = parts.filter((part): part is string => Boolean(part));
  return said.length ? said.join(" ") : null;
}
