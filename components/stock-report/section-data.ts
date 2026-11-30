import { firmIsSubject } from "@/lib/analyst-firms";
import { newsMatters } from "@/lib/briefing-news";
import { todayET } from "@/lib/calendar-shared";
import { isWithinPreEarningsWindow } from "@/lib/pre-earnings-intel-shared";
import { caseWireHeadlines } from "@/lib/wire-casing";

import { can } from "@/lib/entitlements";

import { reportRows, type CalendarRow } from "./earnings-history";
import { collapseSameStory, newsOutlet, stockWords } from "./news-outlets";
import { CONGRESS_LIST_MIN, congressSummary, fundActionWords, insiderSummary, notableFundMove } from "./owner-summary";
import { mergeCuts, trendPoints } from "./price-trend";
import type { ReportData, ReportExtras, SectionData, SectionNewsArticle, SectionOwnership } from "./types";

/**
 * The slice of the report the sections draw, shaped on the server so only
 * what they show goes to the browser (types.ts `SectionData`). The chart's
 * ranges, article summaries and tags, and every Follow slug on the site are
 * left behind.
 */
export function toSectionData(data: ReportData, extras: Omit<ReportExtras, "timeline">): SectionData {
  const { stock } = data;
  const today = todayET(Number.isFinite(Date.parse(data.nowIso)) ? Date.parse(data.nowIso) : Date.now());
  // Who owns it, row by row, is Pro; a showcase stock opens its whole report to everyone (lib/entitlements.ts).
  const plan = data.gate?.plan ?? "anon";
  const ownershipOpen = can("ownership_detail", plan) || Boolean(data.gate?.example);
  const congress = ownershipOpen ? extras.congress : extras.congress ? [] : null;
  const people = new Set((congress ?? []).map((trade) => trade.person_id));
  return {
    stock: {
      ticker: stock.ticker,
      name: stock.name,
      instrument_id: stock.instrument_id,
      price: stock.price,
      day_change_pct: stock.day_change_pct,
      description: stock.description,
      sector: stock.sector,
      industry: stock.industry,
      exchange: stock.exchange,
      country: stock.country,
    },
    market: data.market,
    currency: data.currency,
    nowIso: data.nowIso,
    // The largest institutional holders are part of the ownership detail.
    facts: ownershipOpen || !data.facts?.institutions?.top_holders?.length ? data.facts : { ...data.facts, institutions: { ...data.facts.institutions, top_holders: [] } },
    fundamentals: data.fundamentals,
    intelPro: data.intelPro,
    technicals: extras.technicals,
    earnings: data.earnings,
    ownership: { ...sectionOwnership(extras.ownership, extras.congress, ownershipOpen, today), plan },
    congress,
    followSlugs: extras.followSlugs.filter((slug) => people.has(slug)),
    // The News tab is gone (owner, Nov 30: "just remove the news part"): no headlines or Reddit travel to the browser.
    // `stockNewsRows` below still shapes them if a tab comes back.
    news: [],
    reddit: null,
    peers: extras.peers,
    series: data.series
      ? {
          source: data.series.source,
          adjusted: data.series.adjusted,
          firstDate: data.series.firstDate,
          lastDate: data.series.lastDate,
          fetchedAt: data.series.fetchedAt,
          allTimeHigh: data.series.allTimeHigh,
          allTimeLow: data.series.allTimeLow,
          longReturns: data.series.longReturns,
        }
      : null,
    multiple: data.multiple,
    // Our coverage is US stocks: a US sector's figures say nothing about an Indian company's.
    sectorMedians: data.market === "US" ? (data.sectorMedians ?? null) : null,
    sectorPe: data.market === "US" ? (data.sectorPe ?? null) : null,
    // Until the page says whether a score exists, a US stock without the levels is taken to have one (nearly all do).
    scoreLocked: !data.intelPro && !data.gate?.levels && (data.scoreHidden ?? data.market === "US"),
    trend: sectionTrend(data),
    sp500: data.sp500 ?? null,
    reports: sectionReports(data),
    // The read itself is stripped on the server for a plan without the levels (stock-page-stream.tsx); say it is there.
    preLocked: !data.gate?.levels && !data.earnings.pre && Boolean(data.earnings.next && isWithinPreEarningsWindow(data.earnings.next.event_date, 7, new Date(data.nowIso))),
    plan,
  };
}

/**
 * The headlines the News tab lists: in sentence case as /news writes them (lib/wire-casing.ts; the stock's own name kept
 * as written, a company's own release keeps its product names, excerpts teach it the day's words), only those that name
 * the stock and say something happened (`newsMatters`, the same test as What changed), one row per story when several
 * outlets carry it, each with the outlet that wrote it. The tab's count follows this list.
 */
export function stockNewsRows(stock: ReportData["stock"], news: ReportExtras["news"]): SectionNewsArticle[] {
  const cased = caseWireHeadlines(
    news.map((article) => ({ ...article, sourceKind: article.source_kind ?? "", excerpt: article.summary })),
    { [stock.ticker]: stock.name },
  );
  const subject = { ticker: stock.ticker, name: stock.name };
  const rows = cased
    // Judged as shown and as written, like What changed (lib/stock-timeline.ts); a bank named only as the analyst
    // ("Bloom Energy tumbles despite Morgan Stanley reiterating…") is not the bank's news.
    .filter((article, index) => newsMatters(article.title, subject) && newsMatters(news[index]!.title, subject) && firmIsSubject(stock.ticker, news[index]!.title))
    .map((article) => ({
      id: article.id,
      title: article.title,
      url: article.url,
      source_name: article.source_name,
      // One ISO form, so the row's day words read it whatever shape the feed stored.
      published_at: isoOr(article.published_at),
      tone: article.tone ?? null,
      // The excerpt only helps name the outlet; it is not sent.
      outlet: newsOutlet({ source_name: article.source_name, url: article.url, title: article.title, summary: article.summary }),
    }));
  return collapseSameStory(rows, stockWords(stock.ticker, stock.name));
}

/** The chart's cuts, densest first: a month and six months daily, then the year and longer, thinned. */
function chartCuts(data: ReportData, keys: ReadonlyArray<string>) {
  const ranges = data.chart?.ranges ?? [];
  return keys.map((key) => ranges.find((range) => range.key === key)?.points ?? []).filter((points) => points.length);
}

/** Six months of closes with their averages, worked out from the chart's own series (the live quote last). */
function sectionTrend(data: ReportData): SectionData["trend"] {
  const series = mergeCuts(chartCuts(data, ["1M", "6M", "1Y", "5Y", "MAX"]));
  return trendPoints(series, 6);
}

/** Past reports with their figures and the day's move, from the daily closes only (a thinned year would stretch it). */
function sectionReports(data: ReportData): SectionData["reports"] {
  const today = todayET(Number.isFinite(Date.parse(data.nowIso)) ? Date.parse(data.nowIso) : Date.now());
  const daily = mergeCuts(chartCuts(data, ["1M", "6M"]));
  // The calendar rows carry the reported figures beside the page's EarningsEvent fields.
  return reportRows(data.earnings.past as unknown as CalendarRow[], daily, today).slice(0, 8);
}

/** The stamp as ISO when it parses, else as it came. */
function isoOr(value: string): string {
  const at = Date.parse(value);
  return Number.isFinite(at) ? new Date(at).toISOString() : value;
}

/** Fund rows and exits the Ownership section shows (sections.tsx); the rest only count toward the flow line. */
const FUND_ROWS = 8;
const FUND_EXITS = 4;

function sectionOwnership(
  ownership: ReportExtras["ownership"],
  congressFeed: ReportExtras["congress"],
  open: boolean,
  today: string,
): Omit<SectionOwnership, "plan"> {
  const funds = ownership.funds;
  const insiders = ownership.insiders;
  const yearAgo = new Date(Date.parse(`${today}T00:00:00Z`) - 365 * 86_400_000).toISOString().slice(0, 10);
  const recent = (congressFeed ?? []).filter((trade) => trade.transaction_date.slice(0, 10) >= yearAgo && trade.transaction_date.slice(0, 10) <= today);
  const notable = funds && open ? notableFundMove(funds.rows, funds.exits) : null;
  return {
    insiders: insiders ? { ...insiders, rows: open ? insiders.rows : [] } : null,
    funds: funds
      ? {
          ...funds,
          rows: open ? funds.rows.slice(0, FUND_ROWS) : [],
          exits: open ? funds.exits.slice(0, FUND_EXITS) : [],
          added: funds.rows.filter((row) => row.action === "new" || row.action === "added").length,
          cut: funds.rows.filter((row) => row.action === "trimmed").length + funds.exits.length,
        }
      : null,
    detailLocked: !open,
    insiderTotals: insiders ? insiderSummary(insiders.rows) : null,
    fundNote: notable ? fundActionWords(notable) : null,
    congressTotals: congressFeed ? congressSummary(recent) : null,
    congressListed: recent.filter((trade) => (trade.amount_high ?? trade.amount_low ?? 0) >= CONGRESS_LIST_MIN).length,
  };
}

/** No extras yet: what the top of the page alone says about which sections will have something. */
export const NO_EXTRAS: Omit<ReportExtras, "timeline"> = {
  technicals: null,
  ownership: { funds: null, insiders: null },
  congress: null,
  followSlugs: [],
  news: [],
  reddit: null,
  peers: [],
};
