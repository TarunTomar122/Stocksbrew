import { unstable_cache } from "next/cache";
import { cache } from "react";

import { benchmarkForDay, quoteDay } from "@/lib/benchmark-day";
import { todayET } from "@/lib/calendar-shared";
import type { AnomalyItem } from "@/lib/daily-anomalies";
import { readAnomalyRefs } from "@/lib/anomaly-refs";
import { adminFirestore } from "@/lib/firebase-admin";
import { localFirestoreFromEnv } from "@/lib/local-firestore";
import { needsPriceCheck, weekRanges } from "@/lib/follow";
import { slimInsiderTrade, type WeekRange } from "@/lib/follow-shared";
import { getMarketsData } from "@/lib/markets";
import { getScreenerSnapshot, isCompleteSnapshot, withFreshEarningsGap } from "@/lib/screener";
import { sectorSlug, type ScreenerRow } from "@/lib/screener-shared";
import {
  INSIDER_WINDOW_DAYS,
  MOVE_SITEMAP_DAYS,
  buildPairs,
  cleanTicker,
  dayMinus,
  isConfirmedMove,
  isIsoDay,
  moveSources,
  type StockPair,
} from "@/lib/seo/families";
import { TOP_STOCK_TICKERS, stockIsIndexable } from "@/lib/seo/stock-pages";

/**
 * Server loaders for the programmatic page families. Everything comes from
 * stored data: the screener snapshot (one row per covered stock), the daily
 * mover documents with their researched reasons, and Form 4 trades. Each
 * loader fails soft: a store error means fewer pages, never a broken one.
 */

/* ── Coverage ─────────────────────────────────────────────────────────── */

export type Coverage = {
  rows: ScreenerRow[];
  bySymbol: Map<string, ScreenerRow>;
  /** The S&P 500 (SPY) row, for "against the market" comparisons. */
  spy: ScreenerRow | null;
  /** The day the stocks are priced on (their quotes, else the last close in the history), YYYY-MM-DD. */
  priceDay: string | null;
  generatedAt: string | null;
};

// React's request cache only exists in the server-components build; elsewhere (tests, scripts) read each time.
const perRequest: typeof cache = typeof cache === "function" ? cache : (fn) => fn;

/** Deduped per request: a stock page asks for it from its metadata and two link rows. */
export const getCoverage = perRequest(async (): Promise<Coverage> => {
  // A failed or empty read must not look like "this page does not exist": the
  // pages would answer 404 and search engines would drop them. Throwing gives a
  // 500 instead, which crawlers retry; sitemap callers already catch it.
  const [snapshot, markets] = await Promise.all([getScreenerSnapshot(), getMarketsData().catch(() => null)]);
  const rows = (snapshot?.rows ?? []).filter((row) => !row.benchmark && !row.uncovered);
  if (rows.length === 0) throw new Error("coverage_unavailable");
  // Stocks are priced from the latest quotes; the history (and the SPY row built from it) can end a day earlier.
  const priceDay = quoteDay(rows, snapshot?.meta.price_history_to ?? null);
  const sp500 = markets?.assets.find((asset) => asset.id === "sp500") ?? null;
  return {
    rows,
    bySymbol: new Map(rows.map((row) => [row.symbol.toUpperCase(), row])),
    spy: benchmarkForDay(snapshot?.extras.find((row) => row.symbol === "SPY") ?? null, priceDay, sp500),
    priceDay,
    generatedAt: snapshot?.meta.generated_at ?? null,
  };
});

/**
 * One stock's place in the coverage: its row, the pair pages it is in (best
 * first, up to three) and the other stock's name in each. What a stock page
 * needs for its index rule and its "compare with" links, cached under its own
 * small key so the page does not read the whole snapshot.
 */
/** What a rival's compare card shows (components/seo/stock-family-links.tsx): a few figures, not the whole row. */
export type FamilyFigures = Pick<ScreenerRow, "symbol" | "name" | "day_pct" | "ret_1y" | "pe" | "market_cap">;

export type StockFamily = {
  row: ScreenerRow | null;
  pairs: StockPair[];
  names: Record<string, string>;
  /** The rivals' figures, by symbol, for the compare cards. */
  figures?: Record<string, FamilyFigures>;
};

function figuresOf(row: ScreenerRow): FamilyFigures {
  return { symbol: row.symbol, name: row.name, day_pct: row.day_pct, ret_1y: row.ret_1y, pe: row.pe, market_cap: row.market_cap };
}

const FAMILY_PAIRS = 3;

async function readStockFamily(symbol: string): Promise<StockFamily> {
  const [snapshot, coverage] = await Promise.all([getScreenerSnapshot(), getCoverage()]);
  // A partial snapshot would cache "not covered" (and a noindex) for this stock; throwing keeps it out of the cache.
  if (!isCompleteSnapshot(snapshot)) throw new Error("coverage_unavailable");
  const row = coverage.bySymbol.get(symbol) ?? null;
  if (!row) return { row: null, pairs: [], names: {} };
  const pairs = pairsFor(stockPairs(coverage), symbol).slice(0, FAMILY_PAIRS);
  const names: Record<string, string> = {};
  const figures: Record<string, FamilyFigures> = {};
  for (const pair of pairs) {
    const other = pair.a === symbol ? pair.b : pair.a;
    const rival = coverage.bySymbol.get(other);
    if (rival?.name) names[other] = rival.name;
    if (rival) figures[other] = figuresOf(rival);
  }
  return { row, pairs, names, figures };
}

// As fresh as the snapshot's own meta entry (lib/screener.ts).
const getStockFamilyCached = unstable_cache(readStockFamily, ["stock-family-v2"], { revalidate: 300 });

/** Throws when the coverage cannot be read, like getCoverage. Deduped per request. */
export const getStockFamily = perRequest(async (symbol: string): Promise<StockFamily> => {
  const family = await getStockFamilyCached(symbol.trim().toUpperCase());
  // The earnings gap counts from New York's today, which can be later than when the entry was cached.
  return family.row ? { ...family, row: withFreshEarningsGap(family.row, todayET()) } : family;
});

/** Stock pages that pass the index rule today (see stockIsIndexable), in ticker order. */
export function indexableStockSymbols(coverage: Coverage, today: string = todayET()): string[] {
  return coverage.rows
    .filter((row) => stockIsIndexable(row, today))
    .map((row) => row.symbol.toUpperCase())
    .sort();
}

/* ── Stock against stock ──────────────────────────────────────────────── */

/**
 * Well-known rivals whose stored industry label is too broad to pair them
 * (both are filed under the sector's name). They still have to share a sector.
 */
export const HAND_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ["NVDA", "AMD"],
  ["KO", "PEP"],
  ["JPM", "BAC"],
  ["JPM", "WFC"],
  ["BAC", "WFC"],
  ["LLY", "NVO"],
  ["XOM", "CVX"],
  ["V", "MA"],
];

export function stockPairs(coverage: Coverage): StockPair[] {
  return buildPairs(coverage.rows, { priority: TOP_STOCK_TICKERS, hand: HAND_PAIRS });
}

export function pairsFor(pairs: readonly StockPair[], symbol: string): StockPair[] {
  const upper = symbol.toUpperCase();
  return pairs.filter((pair) => pair.a === upper || pair.b === upper);
}

/* ── Why a stock moved ────────────────────────────────────────────────── */

export type ExplainedMove = {
  ticker: string;
  name: string | null;
  sector: string | null;
  industry: string | null;
  day: string;
  /** The change when the reason was researched, from the stored mover row. */
  pct: number;
  price: number | null;
  previousClose: number | null;
  volume: number | null;
  priceAsOf: string | null;
  researchedAt: string | null;
  headline: string;
  why: string | null;
  cause: string | null;
  confidence: string | null;
  sources: Array<{ title: string; url: string }>;
};

type AnomalyDoc = { date?: string; market?: string; anomalies?: AnomalyItem[] };

function toMove(row: AnomalyItem, day: string): ExplainedMove | null {
  if (!isConfirmedMove(row)) return null;
  const pct = typeof row.day_change_pct === "number" && Number.isFinite(row.day_change_pct) ? row.day_change_pct : null;
  if (pct === null || !row.ticker) return null;
  const explanation = row.move_explanation!;
  const name = String(row.name ?? "").trim();
  return {
    ticker: row.ticker.toUpperCase(),
    name: name && name.toUpperCase() !== row.ticker.toUpperCase() ? name : null,
    sector: row.sector || null,
    industry: row.industry || null,
    day,
    pct,
    price: typeof row.price === "number" ? row.price : null,
    previousClose: typeof row.previous_close === "number" ? row.previous_close : null,
    volume: typeof row.volume === "number" ? row.volume : null,
    priceAsOf: row.price_as_of ?? null,
    researchedAt: row.narrative_as_of ?? null,
    headline: String(explanation.headline ?? "").trim(),
    why: String(explanation.why_it_matters ?? "").trim() || null,
    cause: String(explanation.cause_type ?? "").trim() || null,
    confidence: String(explanation.confidence ?? "").trim() || null,
    sources: moveSources(row),
  };
}

/** Explained moves from one or more stored day documents, one per ticker and day (the latest research wins). */
function collectMoves(docs: Array<{ id: string; data: AnomalyDoc }>, onlyDay?: string): ExplainedMove[] {
  const byKey = new Map<string, ExplainedMove>();
  for (const { id, data } of docs) {
    if (!id.startsWith("US__")) continue;
    const day = String(data.date ?? "").slice(0, 10);
    if (!isIsoDay(day) || (onlyDay && day !== onlyDay)) continue;
    for (const row of data.anomalies ?? []) {
      const move = row ? toMove(row, day) : null;
      if (!move) continue;
      const key = `${move.ticker}|${day}`;
      const held = byKey.get(key);
      if (!held || (move.researchedAt ?? "") > (held.researchedAt ?? "")) byKey.set(key, move);
    }
  }
  return [...byKey.values()].sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct));
}

async function readMovesDay(day: string): Promise<ExplainedMove[]> {
  const collection = adminFirestore.collection("tm_daily_anomalies");
  const [dated, latest] = await Promise.all([collection.doc(`US__${day}`).get(), collection.doc("US__latest").get()]);
  const docs: Array<{ id: string; data: AnomalyDoc }> = [];
  if (dated.exists) docs.push({ id: dated.id, data: dated.data() as AnomalyDoc });
  if (latest.exists) docs.push({ id: latest.id, data: latest.data() as AnomalyDoc });
  return collectMoves(docs, day);
}

const getMovesDayCached = unstable_cache(readMovesDay, ["explained-moves-day-v1"], { revalidate: 300 });

/** The explained moves of one trading day, largest first. Empty when the day has none or the store cannot be read. */
export async function getMovesDay(day: string): Promise<ExplainedMove[]> {
  if (!isIsoDay(day)) return [];
  return getMovesDayCached(day).catch(() => []);
}

const MOVE_PATH_RE = /^(?:https?:\/\/(?:www\.)?stocksbrew\.online)?\/stock\/([^/?#]+)\/moves\/(\d{4}-\d{2}-\d{2})$/;

/**
 * The addresses without the "why it moved" pages that would answer 404 right now, read from the store, not the
 * cache, because the job that announces them has only just written the day. The job's own check (is_confirmed_move
 * in build_daily_anomalies.py) does not run the circular-reason test, so on Dec 29 it announced pages the site
 * refused (TER "slips as semiconductor rebound remains selective", SNDK, ARM ...) and a search engine fetched them
 * within a minute. The ticker is read the way the page reads it (cleanTicker). Every other address passes untouched,
 * and so does a move page whose day cannot be read: announcing is best effort.
 */
export async function withoutMissingMovePages(paths: string[]): Promise<{ paths: string[]; dropped: string[] }> {
  const days = new Map<string, Promise<Set<string> | null>>();
  const tickersOn = (day: string) => {
    let held = days.get(day);
    if (!held) {
      held = readMovesDay(day).then(
        (moves) => new Set(moves.map((move) => move.ticker)),
        () => null,
      );
      days.set(day, held);
    }
    return held;
  };
  const checked = await Promise.all(
    paths.map(async (path) => {
      const match = MOVE_PATH_RE.exec(path);
      if (!match || !isIsoDay(match[2])) return { path, live: true };
      let ticker: string | null;
      try {
        ticker = cleanTicker(decodeURIComponent(match[1]));
      } catch {
        ticker = null;
      }
      if (!ticker) return { path, live: false };
      const tickers = await tickersOn(match[2]);
      return { path, live: tickers === null || tickers.has(ticker) };
    }),
  );
  return {
    paths: checked.filter((item) => item.live).map((item) => item.path),
    dropped: checked.filter((item) => !item.live).map((item) => item.path),
  };
}

/** `priceAsOf` is when `pct` was measured; `researchedAt` is when the reason was written, often minutes later. */
export type MoveRef = Pick<ExplainedMove, "ticker" | "name" | "day" | "pct" | "headline" | "researchedAt" | "priceAsOf">;

function recentRefs(docs: Array<{ id: string; data: AnomalyDoc }>, since: string): MoveRef[] {
  return collectMoves(docs)
    .filter((move) => move.day >= since)
    .map(({ ticker, name, day, pct, headline, researchedAt, priceAsOf }) => ({ ticker, name, day, pct, headline, researchedAt, priceAsOf }));
}

/**
 * The same answer from the small copies of the day docs (lib/anomaly-refs.ts): the ids from a query that returns
 * no bodies, then one batch read of the copies and the sources' hashes. Undefined when any copy cannot be proven
 * current, and the day docs themselves are read.
 */
export async function readRecentMovesFromRefs(since: string, includeLatest: boolean): Promise<MoveRef[] | undefined> {
  if (!localFirestoreFromEnv()) return undefined;
  const snap = await adminFirestore.collection("tm_daily_anomalies").where("date", ">=", since).select().get();
  // Another market's docs never count (collectMoves keeps US ids only), so they need no copy.
  const dated = snap.docs.map((doc) => doc.id).filter((id) => id !== "US__latest" && id.startsWith("US__"));
  const docs = await readAnomalyRefs(dated, includeLatest ? "US__latest" : null);
  return docs ? recentRefs(docs, since) : undefined;
}

async function readRecentMoves(since: string, includeLatest: boolean): Promise<MoveRef[]> {
  const fromRefs = await readRecentMovesFromRefs(since, includeLatest).catch(() => undefined);
  return fromRefs ?? readRecentMovesFromSources(since, includeLatest);
}

/** The explained moves since `since` from the day docs themselves (~70 KB a day). */
export async function readRecentMovesFromSources(since: string, includeLatest: boolean): Promise<MoveRef[]> {
  const collection = adminFirestore.collection("tm_daily_anomalies");
  const [snap, latest] = await Promise.all([
    collection.where("date", ">=", since).get(),
    includeLatest ? collection.doc("US__latest").get() : Promise.resolve(null),
  ]);
  // The dated documents only: `US__latest` also carries a date and is added below when wanted.
  const docs = snap.docs.filter((doc) => doc.id !== "US__latest").map((doc) => ({ id: doc.id, data: doc.data() as AnomalyDoc }));
  if (latest?.exists) docs.push({ id: latest.id, data: latest.data() as AnomalyDoc });
  return recentRefs(docs, since);
}

const getRecentMovesCached = unstable_cache(readRecentMoves, ["explained-moves-recent-v3"], { revalidate: 1800 });

/**
 * Every explained move of the last MOVE_SITEMAP_DAYS days, newest day first.
 * With `archivedOnly` (the sitemap), only moves already kept in a dated
 * document (tm_daily_anomalies/US__YYYY-MM-DD): the live `US__latest` feed is
 * replaced every session, so its pages are only listed once archived.
 */
export async function getRecentMoves(
  today: string = todayET(),
  options: { archivedOnly?: boolean; /** Told when the read failed, so the sitemap does not cache an empty family. */ onError?: (error: unknown) => void } = {},
): Promise<MoveRef[]> {
  const moves = await getRecentMovesCached(dayMinus(today, MOVE_SITEMAP_DAYS), !options.archivedOnly).catch((error: unknown) => {
    options.onError?.(error);
    return [] as MoveRef[];
  });
  return [...moves].sort((a, b) => b.day.localeCompare(a.day) || Math.abs(b.pct) - Math.abs(a.pct));
}

/* ── Sectors ──────────────────────────────────────────────────────────── */

export type SectorGroup = { slug: string; name: string; rows: ScreenerRow[] };

/** Covered stocks grouped by sector, largest sector first. */
export function sectorGroups(coverage: Coverage): SectorGroup[] {
  const groups = new Map<string, SectorGroup>();
  for (const row of coverage.rows) {
    if (!row.sector) continue;
    const slug = sectorSlug(row.sector);
    if (!slug) continue;
    const group = groups.get(slug) ?? { slug, name: row.sector, rows: [] };
    group.rows.push(row);
    groups.set(slug, group);
  }
  const cap = (group: SectorGroup) => group.rows.reduce((sum, row) => sum + (row.market_cap ?? 0), 0);
  return [...groups.values()].sort((a, b) => cap(b) - cap(a));
}

/* ── Insiders ─────────────────────────────────────────────────────────── */

export type InsiderCount = { symbol: string; trades: number; lastFiled: string };

async function readInsiderCounts(since: string): Promise<InsiderCount[]> {
  type Row = Record<string, unknown> & { symbol?: unknown; filing_date?: unknown; filed_at?: unknown };
  let rows: Row[];
  try {
    rows = (
      await adminFirestore
        .collection("tm_insider_trades")
        .select("id", "symbol", "tx_type", "price", "price_comparable", "foreign_line", "filing_date", "filed_at")
        .get()
    ).docs.map((doc) => doc.data() as Row);
  } catch {
    rows = (await adminFirestore.collection("tm_insider_trades").limit(10000).get()).docs.map((doc) => doc.data() as Row);
  }
  // Count only the rows the insider pages show (lib/follow-shared.ts slimInsiderTrade), so "62 on file" matches the list.
  const ranges = await weekRanges(rows.filter(needsPriceCheck).map((row) => String(row.symbol ?? ""))).catch(() => new Map<string, WeekRange>());
  const counts = new Map<string, InsiderCount>();
  for (const row of rows) {
    const symbol = typeof row.symbol === "string" ? row.symbol.toUpperCase() : "";
    if (row.id !== undefined && !slimInsiderTrade(row, ranges.get(symbol))) continue;
    const day = String((typeof row.filing_date === "string" && row.filing_date) || row.filed_at || "").slice(0, 10);
    if (!symbol || !isIsoDay(day) || day < since) continue;
    const held = counts.get(symbol) ?? { symbol, trades: 0, lastFiled: day };
    held.trades += 1;
    if (day > held.lastFiled) held.lastFiled = day;
    counts.set(symbol, held);
  }
  return [...counts.values()].sort((a, b) => a.symbol.localeCompare(b.symbol));
}

const getInsiderCountsCached = unstable_cache(readInsiderCounts, ["insider-counts-v2"], { revalidate: 3600 });

/** Open-market Form 4 trades per stock in the insider window, with the last filing day. */
export async function getInsiderCounts(today: string = todayET(), onError?: (error: unknown) => void): Promise<InsiderCount[]> {
  return getInsiderCountsCached(dayMinus(today, INSIDER_WINDOW_DAYS)).catch((error: unknown) => {
    onError?.(error);
    return [] as InsiderCount[];
  });
}

/**
 * The middle price / earnings of the stocks we cover in a sector (positive and under 200x, at least five of them), so
 * a stock page can say whether its P/E is cheap or dear for its sector (owner, Nov 30). Null when unknown.
 */
async function readSectorMedianPe(sector: string): Promise<number | null> {
  const want = sectorSlug(sector);
  if (!want) return null;
  const coverage = await getCoverage();
  const values = coverage.rows
    .filter((row) => row.sector && sectorSlug(row.sector) === want && typeof row.pe === "number" && row.pe > 0 && row.pe < 200)
    .map((row) => row.pe as number)
    .sort((a, b) => a - b);
  if (values.length < 5) return null;
  const mid = Math.floor(values.length / 2);
  return values.length % 2 ? values[mid]! : (values[mid - 1]! + values[mid]!) / 2;
}

const getSectorMedianPeCached = unstable_cache(readSectorMedianPe, ["sector-median-pe-v1"], { revalidate: 3600 });

export function getSectorMedianPe(sector: string | null | undefined): Promise<number | null> {
  return sector ? getSectorMedianPeCached(sector).catch(() => null) : Promise.resolve(null);
}
