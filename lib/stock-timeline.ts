/**
 * One dated list of everything that changed for a stock.
 *
 * The stock page used to scatter these across cards (news, earnings, Congress,
 * Reddit, analysts). This builder merges them into a single timeline, newest
 * first, where every row keeps the source it came from and the time it
 * happened. It is pure: no I/O, no clock other than `now`, so it can be tested.
 *
 * Nothing here is generated at request time. Rows are either facts from a data
 * source or text a pipeline wrote earlier and stored.
 */

import { firmIsSubject } from "@/lib/analyst-firms";
import { newsMatters } from "@/lib/briefing-news";
import { headlineNamesStock, headlineWordTone } from "@/lib/wire-headline-tone";
import type { EarningsIntelDoc } from "@/lib/earnings-intel";
import type { NewsArticle } from "@/lib/news";
import type { PowerTrade } from "@/lib/power-trades";
import type { StockFacts, TimelineEvent } from "@/lib/stock";
import { etDay } from "@/lib/insight-format";
import { cleanHeadline, fitHeadline } from "@/lib/headline-short";
import { CALL_PLAIN, headlineCase, plainAction, shortCompanyName } from "@/lib/plain-copy";
import { isBaitTitle, plainExcerpt } from "@/lib/wire-companies";

/** The ledger's call ("Add") as a reader sees it ("Buy more"); anything else as it came. */
const callWord = (call: string): string => CALL_PLAIN[call as keyof typeof CALL_PLAIN] ?? call;

export type StockTimelineKind =
  | "move"
  | "earnings"
  | "analyst"
  | "news"
  | "congress"
  | "discussion"
  | "dividend"
  | "call"
  /** A 10-K or 10-Q's risk changes (components/stock-report/below.tsx filingItem). */
  | "filing";

export type StockTimelineItem = {
  id: string;
  kind: StockTimelineKind;
  /** ISO datetime (`precision: "time"`) or ISO date (`"day"` / `"month"`). */
  at: string;
  precision: "time" | "day" | "month";
  title: string;
  detail?: string;
  /** Where the row came from, shown beside it. */
  source: string;
  sourceUrl?: string;
  tone?: "up" | "down" | "flat";
  /** True when the row has more detail that is part of Pro. */
  locked?: boolean;
  /** Internal link for the full story (earnings report, Congress page). */
  href?: string;
};

export type StockTimelineUpcoming = {
  id: string;
  kind: "earnings" | "dividend";
  /** ISO date. */
  date: string;
  title: string;
  detail?: string;
  source: string;
};

export type StockTimelineInput = {
  ticker: string;
  /** The company's name, so its own words keep their capitals when a Title Case headline goes to sentence case. */
  companyName?: string | null;
  now: Date;
  /** Today's move, already reduced to what we can stand behind. */
  move?: {
    asOf?: string | null;
    dayChangePct: number;
    headline: string;
    detail?: string | null;
    evidenceUrl?: string | null;
    evidenceTitle?: string | null;
  } | null;
  news?: NewsArticle[];
  /** Curated events from the brief pipeline (Pro). */
  briefEvents?: TimelineEvent[] | null;
  /** Latest post-earnings report. `earningsLocked` hides the analysis for free readers. */
  earnings?: Pick<EarningsIntelDoc, "event_date" | "report" | "ticker"> | null;
  earningsLocked?: boolean;
  /** Last reported earnings date when we have no report to show. */
  lastEarningsDate?: string | null;
  powerTrades?: PowerTrade[] | null;
  reddit?: {
    generatedAt?: string | null;
    postCount?: number | null;
    sentiment?: string | null;
    windowHours?: number | null;
  } | null;
  facts?: Pick<StockFacts, "dividends" | "analyst_trend" | "events"> | null;
  /** The call changed since the previous brief. */
  /** `from` / `to` are the call words a reader sees ("Buy more", "Keep"), when the ledger confirms the switch. */
  callChange?: { at?: string | null; reason?: string | null; headline?: string | null; from?: string | null; to?: string | null } | null;
  /** Days our call switched between add, hold and trim, from the call ledger. */
  callHistory?: Array<{ date: string; from: string | null; to: string; text?: string | null; priceAtCall?: number | null }> | null;
  /** Where a congressional trade row links to. Defaults to the Congress page. */
  congressHref?: (trade: PowerTrade) => string;
  /** Next scheduled report from the earnings calendar. */
  nextEarnings?: { date: string; time?: string | null; epsEstimate?: number | null; source: string } | null;
};

const DAY_MS = 86_400_000;

/**
 * A headline that says what happened, as the row shows it: a bait headline ("Is Novo Nordisk stock a buy now?",
 * "Here's how much you would have made…") is told by the publisher's plain first sentence when the summary has one,
 * and left out otherwise (owner rule 8, the same test as /news: lib/wire-companies.ts `plainStory`). Never invented.
 */
function sayingHeadline(shown: string, summary: string | null | undefined, ticker: string, companyName: string): string | null {
  if (!isBaitTitle(shown)) return shown;
  const sentence = plainExcerpt({ excerpt: summary ?? "", excerptOrigin: summary ? "summary" : "" });
  // On a stock's own page the sentence must name the stock: "JPMorgan predicted Wegovy sales… Is Novo Nordisk a buy?"
  // retold as "Novo Nordisk lived up to expectations…" is not something that changed for JPMorgan.
  // The ticker as written (so "NOW" or "ON" never matches an ordinary word), and the company's own first word unless it
  // is a common one ("The", "Bank", "American"), else its whole short name, both with their capitals.
  const short = shortCompanyName(companyName).trim();
  const first = short.split(/\s+/)[0] ?? "";
  const name = first.length >= 3 && !GENERIC_NAME_WORDS.has(first.toLowerCase()) ? first : short;
  const names = [ticker, name].filter((word) => word.length >= 2).map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return sentence && names.length && new RegExp(`(?<![A-Za-z0-9])(?:${names.join("|")})(?![A-Za-z0-9])`).test(sentence) ? sentence : null;
}

/** A company name's first word that names nothing on its own ("The Trade Desk", "Bank of America", "First Solar"). */
const GENERIC_NAME_WORDS = new Set(["the", "bank", "american", "general", "first", "united", "national", "new", "global", "international", "southern", "western", "eastern", "northern"]);

/**
 * A source headline as a person would write it (owner rule 8): Scraped Title Case goes to sentence case and stray
 * capitals in a mixed-case headline are lowered, keeping the company's own words (the same `headlineCase` the
 * briefing and /news use), and a trailing " - Benzinga" goes when the row already names that publisher.
 */
export function timelineHeadline(title: string, source: string | null | undefined, companyName = ""): string {
  const publisher = String(source ?? "").trim();
  let text = title.trim();
  const bareSource = publisher.replace(/^the\s+/i, "");
  if (bareSource) {
    // "- The Motley Fool" for the source "Motley Fool" goes too.
    const tail = new RegExp(`\\s+[-–—|]\\s+(?:the\\s+)?${bareSource.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*$`, "i");
    const stripped = text.replace(tail, "");
    if (stripped) text = stripped;
  }
  // A site's own tag on the end ("| Seeking Alpha") and a bracketed ticker after the last word ("(NASDAQ:NVDA)") say
  // nothing the row does not; the row names its source and the page is the stock's own.
  const untagged = text
    .replace(SITE_TAIL, "")
    .replace(/\s*\((?:(?:NASDAQ|NYSE|NYSEARCA|AMEX|OTC)\s*:\s*)?[A-Z][A-Z.]{0,5}\)\s*$/, "");
  if (untagged.trim()) text = untagged.trim();
  // A funding round keeps its letter ("Series A"), which the sentence casing reads as the article "a".
  return headlineCase(text, companyName).replace(/\b(Series) ([a-h])\b(?=\s+(?:round|funding|financing|and|to|led)\b|\s*[,.;]|\s*$)/gi, (_m, word: string, letter: string) => `${word} ${letter.toUpperCase()}`);
}

/**
 * The row's headline within the word budget (owner rule 8): no roundup prefix ("Stock market today, Nov. 12:") or
 * bracketed ticker, and at most ten words, cut only at a clause boundary (lib/headline-short.ts). Run after the bait
 * test, which reads the whole headline.
 */
export function rowHeadline(shown: string): string {
  return fitHeadline(cleanHeadline(shown));
}

// A site's own name after a bar at the end of a headline: only known sites, so "Stock market today | Nifty 50 ends
// higher" keeps its second half.
const SITE_TAIL =
  /\s+\|\s+(?:seeking alpha|yahoo finance|yahoo|benzinga|marketwatch|investing\.com|reuters|bloomberg|cnbc|barron['’]s|the motley fool|motley fool|zacks|tipranks|forbes|business insider|insider monkey|nasdaq|thestreet|investopedia|morningstar|fortune|gurufocus|simply wall st|the economic times|economic times|livemint|mint|moneycontrol)\s*$/i;

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** "Sep 10, 2026" or "2026-09-10" to "2026-09-10". Returns null when unparseable. */
export function parseLooseDate(raw: string | null | undefined): string | null {
  const text = String(raw ?? "").trim();
  if (!text) return null;
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const named = /^([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})$/.exec(text);
  if (named) {
    const month = MONTHS.indexOf(named[1]!.toLowerCase());
    if (month < 0) return null;
    return `${named[3]}-${String(month + 1).padStart(2, "0")}-${String(Number(named[2])).padStart(2, "0")}`;
  }
  return null;
}

/** "Jun '26" to "2026-06-01". */
export function parseMonthPeriod(raw: string | null | undefined): string | null {
  const match = /^([A-Za-z]{3})[a-z]*\.?\s+'?(\d{2}|\d{4})$/.exec(String(raw ?? "").trim());
  if (!match) return null;
  const month = MONTHS.indexOf(match[1]!.toLowerCase());
  if (month < 0) return null;
  const year = match[2]!.length === 2 ? 2000 + Number(match[2]) : Number(match[2]);
  return `${year}-${String(month + 1).padStart(2, "0")}-01`;
}

/** Sort key in ms. Day rows sort to the end of their day, month rows to the end of their month (never past now). */
export function timelineSortMs(item: Pick<StockTimelineItem, "at" | "precision">, now: Date): number {
  if (item.precision === "time") {
    const ms = new Date(item.at).getTime();
    return Number.isFinite(ms) ? ms : 0;
  }
  const [y, m, d] = item.at.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return 0;
  if (item.precision === "day") return Math.min(Date.UTC(y, m - 1, d, 23, 59, 0), now.getTime());
  return Math.min(Date.UTC(y, m, 0, 12, 0, 0), now.getTime() - 1);
}

const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-10-01" to "Oct 1", with the year when it is not the current one. */
export function prettyDay(iso: string, now: Date): string {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return iso;
  const label = `${MONTH_LABELS[m - 1]} ${d}`;
  return y === now.getUTCFullYear() ? label : `${label}, ${y}`;
}

/** Dividends are often quoted to a tenth of a cent; keep that, drop padding past two places. */
function dividendAmount(amount: number): string {
  const three = amount.toFixed(3);
  return three.endsWith("0") ? amount.toFixed(2) : three;
}

/** A rating action, as one word of a headline. */
const ANALYST_ACTION = /^(upgrade[sd]?|downgrade[sd]?|initiate[sd]?|initiating)$/i;
/** Capitalised words that are never the firm: Title Case filler and rating words ("AMD Gets An Upgrade From Mizuho"). */
const NOT_A_FIRM = new Set(
  (
    "a an the and or of to on for in after as amid with from by at its it is are gets get got sees wins earns lands receives " +
    "analyst analysts wall street top stock stocks shares share rating ratings price target targets buy sell hold outperform " +
    "underperform neutral overweight underweight equal weight market perform sector new more why what how today this week"
  ).split(" "),
);
const FIRM_LEAD = /^(?:by|at|from)$/i;

/**
 * The analyst action a headline reports, as a key that stays the same however the story is worded: "William Blair
 * upgrade boosts AMD", "William Blair upgrades Advanced Micro Devices to Outperform" and "AMD rises as William Blair
 * upgrades" are all `up|blair`. Null when the headline reports no rating action or names no firm apart from the
 * company itself ("Analyst Upgrades And Downgrades For Thursday"), so only the same firm's same action on the same
 * stock is ever folded together.
 */
export function analystStoryKey(title: string, ticker: string, companyName = ""): string | null {
  const words = title.split(/\s+/).map((raw) => raw.replace(/[’']s$/i, "").replace(/^[^\w&]+|[^\w&.]+$/g, "")).filter(Boolean);
  const at = words.findIndex((word) => ANALYST_ACTION.test(word));
  if (at < 0) return null;
  const word = words[at]!.toLowerCase();
  const action = word.startsWith("up") ? "up" : word.startsWith("down") ? "down" : "start";
  const own = new Set([ticker.toLowerCase(), ...companyName.toLowerCase().split(/[^a-z0-9&]+/).filter((part) => part.length > 2)]);
  const firmWord = (w: string) => /^[A-Z&]/.test(w) && !NOT_A_FIRM.has(w.toLowerCase());
  // The firm's last word: from the capitalised run right before the action ("William Blair upgrades"), else from the
  // run after "by", "at" or "from" ("AMD downgraded to Hold at Morgan Stanley"). The company's own words never count.
  const lastOf = (run: string[]) => run.filter((w) => !own.has(w.toLowerCase())).pop()?.toLowerCase() ?? null;
  const before: string[] = [];
  for (let i = at - 1; i >= 0 && firmWord(words[i]!); i--) before.unshift(words[i]!);
  let firm = lastOf(before);
  if (!firm) {
    const lead = words.findIndex((w, i) => i > at && FIRM_LEAD.test(w));
    const after: string[] = [];
    for (let i = lead + 1; lead >= 0 && i < words.length && firmWord(words[i]!); i++) after.push(words[i]!);
    firm = lastOf(after);
  }
  return firm ? `${action}|${firm}` : null;
}

function normTitle(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().slice(0, 80);
}

function fin(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function amountShort(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(n % 1_000_000 === 0 ? 0 : 1)}M`;
  if (n >= 1_000) return `$${Math.round(n / 1_000)}K`;
  return `$${Math.round(n)}`;
}

function amountRange(low: number | null, high: number | null): string | null {
  if (low != null && high != null) return `${amountShort(low)} to ${amountShort(high)}`;
  if (low != null) return `${amountShort(low)} or more`;
  return null;
}

type RatingRow = NonNullable<NonNullable<StockFacts["analyst_trend"]>["recommendation_trend"]>[number];

function ratingCounts(row: RatingRow) {
  const strongBuy = fin(row.strong_buy) ? row.strong_buy : 0;
  const buy = fin(row.buy) ? row.buy : 0;
  const hold = fin(row.hold) ? row.hold : 0;
  const sell = (fin(row.sell) ? row.sell : 0) + (fin(row.strong_sell) ? row.strong_sell : 0);
  return { buy: strongBuy + buy, hold, sell, total: strongBuy + buy + hold + sell };
}

/** Month-over-month shifts in analyst ratings. Only months where something moved. */
export function analystTrendChanges(
  trend: RatingRow[] | null | undefined,
): Array<{ at: string; title: string; detail: string; tone: "up" | "down" | "flat"; buyShare: { now: number; before: number } }> {
  const rows = (trend ?? [])
    .map((row) => ({ at: parseMonthPeriod(row.period), period: row.period, counts: ratingCounts(row) }))
    .filter((row): row is { at: string; period: string; counts: ReturnType<typeof ratingCounts> } =>
      Boolean(row.at) && row.counts.total > 0,
    )
    .sort((a, b) => a.at.localeCompare(b.at));
  const out: Array<{ at: string; title: string; detail: string; tone: "up" | "down" | "flat"; buyShare: { now: number; before: number } }> = [];
  for (let i = 1; i < rows.length; i++) {
    const prev = rows[i - 1]!;
    const cur = rows[i]!;
    const dBuy = cur.counts.buy - prev.counts.buy;
    const dHold = cur.counts.hold - prev.counts.hold;
    const dSell = cur.counts.sell - prev.counts.sell;
    if (dBuy === 0 && dHold === 0 && dSell === 0) continue;
    const moves: string[] = [];
    const say = (delta: number, label: string) => {
      if (delta === 0) return;
      moves.push(`${Math.abs(delta)} ${delta > 0 ? "more" : "fewer"} ${label}`);
    };
    say(dBuy, "buy");
    say(dHold, "hold");
    say(dSell, "sell");
    const tone = dBuy - dSell > 0 ? "up" : dBuy - dSell < 0 ? "down" : "flat";
    out.push({
      at: cur.at,
      title: `Analyst ratings shifted: ${moves.join(", ")}`,
      // No "Nov '26" here: the row's own day words say when (judges, ship 71).
      detail: `${cur.counts.buy} buy, ${cur.counts.hold} hold, ${cur.counts.sell} sell, against ${prev.counts.buy} buy, ${prev.counts.hold} hold, ${prev.counts.sell} sell the month before.`,
      tone,
      // Both totals are above zero (the filter above), so the shares are real.
      buyShare: { now: (cur.counts.buy / cur.counts.total) * 100, before: (prev.counts.buy / prev.counts.total) * 100 },
    });
  }
  return out;
}

/** "Options price an 8.5% post-Q3 move", "options imply a 6% swing after earnings": a line about one report's priced move. */
// Within one sentence: a full stop ends it, the point in "8.5%" does not.
const OPTIONS_MOVE = /\boptions?\b(?:[^.]|\.(?=\d)){0,60}?\b(?:price[sd]?|pricing|impl(?:y|ies|ied)|expect(?:s|ed|ing)?)\b(?:[^.]|\.(?=\d)){0,60}?\b(?:move|swing)\b/i;
const REPORT_WORD = /\b(?:(?:pre|post)-?\s?)?(?:Q[1-4]|earnings|report|results|quarter)\b/i;
/** How far ahead a report can be for a line about its priced move to still be the current one. */
const OPTIONS_MOVE_WINDOW_DAYS = 21;

/**
 * Whether a line about the move options price around a report refers to a report that has already happened (judges,
 * Nov 12: "Options price an 8.5% post-Q3 move" on a stock that reported Q3 on Nov 3). Such a line holds only for the
 * NEXT report: one on the calendar within three weeks, with the line written after the last report. Anything else is
 * stale: the report it priced is past, or none is close enough for options to price it. Other lines are never stale.
 */
export function staleOptionsMoveLine(
  text: string | null | undefined,
  at: string | null | undefined,
  reports: { today: string; lastReport: string | null; nextReport: string | null },
): boolean {
  const line = String(text ?? "");
  if (!OPTIONS_MOVE.test(line) || !REPORT_WORD.test(line)) return false;
  const next = reports.nextReport;
  if (!next || next < reports.today) return true;
  const ahead = (Date.parse(`${next}T12:00:00Z`) - Date.parse(`${reports.today}T12:00:00Z`)) / DAY_MS;
  if (!(ahead <= OPTIONS_MOVE_WINDOW_DAYS)) return true;
  const written = parseLooseDate(at ?? null);
  return Boolean(reports.lastReport && written && written <= reports.lastReport);
}

/**
 * A brief's lines without the ones about a report's priced move that is no longer the next report
 * (staleOptionsMoveLine), for the call's reasons and what would change it. `writtenAt` is when the brief was written.
 */
export function withoutStaleOptionsLines(
  lines: readonly string[],
  writtenAt: string | null | undefined,
  reports: { today: string; lastReport: string | null; nextReport: string | null },
): string[] {
  return lines.filter((line) => !staleOptionsMoveLine(line, writtenAt, reports));
}

/** The last and next report days from a stock's earnings calendar rows, as staleOptionsMoveLine takes them. */
export function reportDaysOf(
  calendar: ReadonlyArray<{ event_date: string }>,
  today: string,
  next?: { event_date: string } | null,
): { today: string; lastReport: string | null; nextReport: string | null } {
  const days = calendar.map((event) => parseLooseDate(event.event_date)).filter((day): day is string => Boolean(day)).sort();
  return {
    today,
    lastReport: days.filter((day) => day < today).pop() ?? null,
    nextReport: parseLooseDate(next?.event_date) ?? days.find((day) => day >= today) ?? null,
  };
}

/**
 * A row's mark when the story has no stored tone: what the headline's own words say ("sinks 10%" is down), and only
 * when the headline names this stock, so "rival sinks" never marks it.
 */
function wordTone(title: string, ticker: string, companyName: string | null | undefined): "up" | "down" | "flat" {
  if (!headlineNamesStock(title, ticker, companyName)) return "flat";
  const tone = headlineWordTone(title);
  if (tone) return tone === "positive" ? "up" : "down";
  // Softer words the shared reader leaves alone, on the stock's own feed only: "concerns weighed on", "tapped for a deal".
  const bad = SOFT_BAD.test(title);
  const good = SOFT_GOOD.test(title);
  return bad && !good ? "down" : good && !bad ? "up" : "flat";
}

const SOFT_BAD = /\b(?:concerns?|worr(?:y|ies|ied)|weigh(?:s|ed)? on|pressure[sd]?|headwinds?|probe[sd]?|lawsuits?|sued|fined|outage|halt(?:s|ed)?|delays?|delayed|cuts? (?:jobs|forecast|outlook|guidance)|warns?|warned|downgrade[sd]?)\b/i;
const SOFT_GOOD = /\b(?:tapped for|wins?|won|awarded|secures?|secured|lands?|landed|upgrade[sd]?|raises? (?:forecast|outlook|guidance|dividend)|record (?:high|revenue|profit|quarter)|approv(?:al|ed|es)|partnership|expands?|expanded)\b/i;

export function buildStockTimeline(input: StockTimelineInput): {
  items: StockTimelineItem[];
  upcoming: StockTimelineUpcoming[];
} {
  const { ticker, now } = input;
  const today = isoDay(now);
  const items: StockTimelineItem[] = [];
  // The report a line about options' priced move must be about: the next one (staleOptionsMoveLine).
  const lastReport = [parseLooseDate(input.earnings?.event_date), parseLooseDate(input.lastEarningsDate)]
    .filter((day): day is string => Boolean(day) && day! <= today)
    .sort()
    .pop() ?? null;
  const reportDays = { today, lastReport, nextReport: parseLooseDate(input.nextEarnings?.date) };
  const staleOptions = (text: string | null | undefined, at: string | null | undefined) => staleOptionsMoveLine(text, at, reportDays);
  const seenUrls = new Set<string>();
  const seenTitles = new Set<string>();

  // The same analyst action told by several outlets (and by our own move research) is one entry: the first kept, the
  // rest skipped when they fall within a few days of it (judges, ship 71: one William Blair upgrade listed twice).
  const seenStories = new Map<string, number>();
  const STORY_DAYS = 3;
  const storyKey = (title: string) => analystStoryKey(title, ticker, input.companyName ?? "");
  // `raw` is the headline as the outlet wrote it: its firm names keep their capitals, which the key reads.
  const remember = (title: string, url?: string | null, at?: string | null, raw?: string) => {
    if (url) seenUrls.add(url.split("?")[0]!);
    seenTitles.add(normTitle(title));
    const key = storyKey(raw ?? title);
    const ms = at ? Date.parse(at) : now.getTime();
    if (key && Number.isFinite(ms) && !seenStories.has(key)) seenStories.set(key, ms);
  };
  const sameStory = (title: string, at?: string | null) => {
    const key = storyKey(title);
    const seen = key ? seenStories.get(key) : undefined;
    const ms = at ? Date.parse(at) : now.getTime();
    return seen !== undefined && Number.isFinite(ms) && Math.abs(ms - seen) <= STORY_DAYS * DAY_MS;
  };
  const isDuplicate = (title: string, url?: string | null, at?: string | null, raw?: string) =>
    (url ? seenUrls.has(url.split("?")[0]!) : false) || seenTitles.has(normTitle(title)) || sameStory(raw ?? title, at);

  // Today's move, when we researched it.
  if (input.move?.headline) {
    const at = input.move.asOf && Number.isFinite(new Date(input.move.asOf).getTime()) ? input.move.asOf : null;
    items.push({
      id: "move",
      kind: "move",
      at: at ?? today,
      precision: at ? "time" : "day",
      title: input.move.headline,
      detail: input.move.detail ?? undefined,
      source: input.move.evidenceTitle ? `stocksbrew move research, citing ${input.move.evidenceTitle}` : "stocksbrew move research",
      sourceUrl: input.move.evidenceUrl ?? undefined,
      tone: input.move.dayChangePct >= 0 ? "up" : "down",
    });
    remember(input.move.headline, null, at ?? today);
  }

  // The call changed.
  if (input.callChange?.at && (input.callChange.reason || input.callChange.headline)) {
    items.push({
      id: "call-change",
      kind: "call",
      at: input.callChange.at,
      precision: "time",
      title:
        input.callChange.from && input.callChange.to
          ? `We changed our call from ${input.callChange.from} to ${input.callChange.to}`
          : input.callChange.headline
            ? `We changed our call to "${plainAction(input.callChange.headline, null) ?? input.callChange.headline}"`
            : "We changed our call",
      detail: input.callChange.reason ?? undefined,
      source: "stocksbrew brief",
      href: "#read",
    });
  }

  // Earlier switches from the call ledger. A switch on the same day as the
  // brief's own change note is skipped: the brief already explains it.
  const briefChangeDay = items.find((item) => item.id === "call-change")?.at.slice(0, 10) ?? null;
  for (const change of input.callHistory ?? []) {
    const day = parseLooseDate(change.date);
    if (!day || day > today || day === briefChangeDay) continue;
    const label = change.text?.trim().replace(/\.+$/, "");
    const price = fin(change.priceAtCall) ? `${ticker} was at $${change.priceAtCall.toFixed(2)}.` : "";
    items.push({
      id: `call-${day}`,
      kind: "call",
      at: day,
      precision: "day",
      // Call words are always Buy more / Keep / Sell some (owner rule 8), never the ledger's Add / Hold / Trim.
      title: change.from
        ? `Our call moved from ${callWord(change.from)} to ${callWord(change.to)}`
        : `We started covering ${ticker} with a ${callWord(change.to)} call`,
      detail: [label ? `${label}.` : "", price].filter(Boolean).join(" ") || undefined,
      source: "stocksbrew call ledger",
      tone: change.to === "Add" ? "up" : change.to === "Trim" ? "down" : "flat",
    });
  }

  // News, newest first. The feed is already filtered to this ticker.
  for (const article of input.news ?? []) {
    if (!article.title || !article.published_at) continue;
    // Compared as shown (publisher tail off), so "X - Benzinga" here and "X" from the brief are one story.
    const cased = timelineHeadline(article.title, article.source_name, input.companyName ?? "");
    if (isDuplicate(cased, article.url, article.published_at, article.title)) continue;
    remember(cased, article.url, article.published_at, article.title);
    const said = sayingHeadline(cased, article.summary, ticker, input.companyName ?? "");
    // The stale-options test reads the whole headline; only what is shown is cut.
    // Only news that says something happened (owner, Nov 30: "only show whats important"): results, a rating, a deal,
    // a move. Questions, listicles, "draws investor focus" and quote pages are left out. Judged on the line the row
    // would show (a bait headline told by its plain summary is judged by that summary).
    if (!said || staleOptions(said, article.published_at)) continue;
    const shown = rowHeadline(said);
    // Judged as shown: a headline cut to its first clause ("Oklo slides 7%" of "…; NuScale drops 6%") must still name it.
    if (!newsMatters(shown, { ticker, name: input.companyName }) || !newsMatters(said, { ticker, name: input.companyName })) continue;
    // A bank named only as the analyst ("Bloom Energy tumbles despite Morgan Stanley reiterating…") is not its news.
    if (!firmIsSubject(ticker, said)) continue;
    const tone = article.sentiment_label === "bullish" ? "up" : article.sentiment_label === "bearish" ? "down" : wordTone(shown, ticker, input.companyName);
    items.push({
      id: `news-${article.id || article.url}`,
      kind: "news",
      at: article.published_at,
      precision: "time",
      title: shown,
      detail:
        article.summary && normTitle(article.summary) !== normTitle(article.title) && !staleOptions(article.summary, article.published_at)
          ? article.summary
          : undefined,
      source: article.source_name || "News",
      sourceUrl: article.url,
      tone,
    });
  }

  // Events the brief pipeline picked out. Skip anything the news feed already carries.
  for (const event of input.briefEvents ?? []) {
    const title = event.title?.trim();
    if (!title || !event.timestamp) continue;
    // A bank quoted as the analyst ("JPMorgan says Strategy could face...") is not news about the bank.
    if (!firmIsSubject(ticker, title)) continue;
    const cased = timelineHeadline(title, event.source_name, input.companyName ?? "");
    if (isDuplicate(cased, event.article_url, event.timestamp, title)) continue;
    remember(cased, event.article_url, event.timestamp, title);
    const said = sayingHeadline(cased, event.summary, ticker, input.companyName ?? "");
    // The stale-options test reads the whole headline; only what is shown is cut.
    if (!said || staleOptions(said, event.timestamp)) continue;
    const shown = rowHeadline(said);
    if (!newsMatters(shown, { ticker, name: input.companyName }) || !newsMatters(said, { ticker, name: input.companyName })) continue;
    const label = (event.sentiment_label ?? "").toLowerCase();
    items.push({
      id: `evt-${event.event_id ?? title}`,
      kind: "news",
      at: event.timestamp,
      precision: "time",
      title: shown,
      detail:
        event.summary && normTitle(event.summary) !== normTitle(title) && !staleOptions(event.summary, event.timestamp) ? event.summary : undefined,
      source: event.source_name || "News",
      sourceUrl: event.article_url,
      tone: label === "bullish" ? "up" : label === "bearish" ? "down" : wordTone(shown, ticker, input.companyName),
    });
  }

  // The last earnings report.
  const earningsDay = parseLooseDate(input.earnings?.event_date) ?? parseLooseDate(input.lastEarningsDate);
  if (earningsDay && earningsDay <= today) {
    const report = input.earnings?.report;
    const showReport = Boolean(report?.headline) && !input.earningsLocked;
    const facts = report?.facts;
    const detail = showReport
      ? [facts?.reported_vs_expected, facts?.guidance_signal, facts?.price_reaction].filter(Boolean).join(" ")
      : undefined;
    items.push({
      id: `earnings-${earningsDay}`,
      kind: "earnings",
      at: earningsDay,
      precision: "day",
      title: showReport ? report!.headline : `${ticker} reported earnings`,
      detail: detail || undefined,
      source: showReport ? "stocksbrew earnings report" : "Earnings calendar",
      locked: Boolean(report?.headline) && Boolean(input.earningsLocked),
      href: report?.headline ? `/earnings-intel/${ticker}` : undefined,
    });
  }

  // Congressional trades, dated by when the trade happened; the disclosure date rides in the detail.
  for (const trade of input.powerTrades ?? []) {
    const day = parseLooseDate(trade.transaction_date);
    if (!day) continue;
    const verb = trade.tx_type === "buy" ? "bought" : trade.tx_type === "sell" ? "sold" : "traded";
    const range = amountRange(trade.amount_low, trade.amount_high);
    const chamber = trade.chamber ? trade.chamber.charAt(0).toUpperCase() + trade.chamber.slice(1) : "";
    const who = [chamber, [trade.party, trade.state].filter(Boolean).join("-")].filter(Boolean).join(", ");
    const disclosed = parseLooseDate(trade.disclosure_date);
    const parts = [
      who ? `${who}.` : "",
      range ? `Amount ${range}.` : "Amount not disclosed.",
      disclosed
        ? `Disclosed ${prettyDay(disclosed, now)}${fin(trade.lag_days) && trade.lag_days > 0 ? `, ${trade.lag_days} ${trade.lag_days === 1 ? "day" : "days"} after the trade` : ""}.`
        : "",
    ].filter(Boolean);
    items.push({
      id: `congress-${trade.trade_id}`,
      kind: "congress",
      at: day,
      precision: "day",
      title: `${trade.person_name} ${verb} ${ticker}`,
      detail: parts.join(" "),
      source: trade.source || "Congressional disclosure",
      sourceUrl: trade.source_url || undefined,
      tone: trade.tx_type === "buy" ? "up" : trade.tx_type === "sell" ? "down" : "flat",
      href: input.congressHref ? input.congressHref(trade) : "/power-trades",
    });
  }

  // No Reddit post counts: a count of posts is not something that happened to the company (owner, Nov 30).

  // Dividends that went ex in the last six months.
  for (const row of input.facts?.dividends?.history ?? []) {
    const day = parseLooseDate(row.ex_date);
    if (!day || day > today || !fin(row.amount)) continue;
    if (now.getTime() - new Date(`${day}T00:00:00Z`).getTime() > 183 * DAY_MS) continue;
    const pay = parseLooseDate(row.pay_date);
    items.push({
      id: `dividend-${day}`,
      kind: "dividend",
      at: day,
      precision: "day",
      title: `Went ex-dividend: $${dividendAmount(row.amount)} a share`,
      detail: pay ? `${pay <= today ? "Paid" : "Pays"} ${prettyDay(pay, now)}.` : undefined,
      source: "StockAnalysis",
    });
  }

  // Analyst rating shifts over the last four months.
  for (const change of analystTrendChanges(input.facts?.analyst_trend?.recommendation_trend)) {
    if (now.getTime() - new Date(`${change.at}T00:00:00Z`).getTime() > 124 * DAY_MS) continue;
    // A shuffle that leaves the share of buy ratings where it was (33% buy both months) changed nothing worth a row.
    if (change.buyShare && Math.abs(change.buyShare.now - change.buyShare.before) < 5) continue;
    items.push({
      id: `analyst-${change.at}`,
      kind: "analyst",
      at: change.at,
      precision: "month",
      title: change.title,
      detail: change.detail,
      source: "Nasdaq analyst research",
      tone: change.tone,
    });
  }

  items.sort((a, b) => timelineSortMs(b, now) - timelineSortMs(a, now));

  // What is scheduled.
  const upcoming: StockTimelineUpcoming[] = [];
  const nextDay = parseLooseDate(input.nextEarnings?.date);
  if (nextDay && nextDay >= today) {
    const when =
      input.nextEarnings?.time === "bmo"
        ? "before the market opens"
        : input.nextEarnings?.time === "amc"
          ? "after the market closes"
          : null;
    const estimate = fin(input.nextEarnings?.epsEstimate)
      ? `Analysts expect $${input.nextEarnings!.epsEstimate!.toFixed(2)} a share.`
      : null;
    upcoming.push({
      id: `next-earnings-${nextDay}`,
      kind: "earnings",
      date: nextDay,
      title: `${ticker} reports earnings${when ? ` ${when}` : ""}`,
      detail: estimate ?? undefined,
      source: input.nextEarnings!.source,
    });
  }
  const nextEx = parseLooseDate(input.facts?.dividends?.next_ex_dividend_date);
  if (nextEx && nextEx >= today) {
    upcoming.push({
      id: `next-ex-${nextEx}`,
      kind: "dividend",
      date: nextEx,
      title: "Next ex-dividend date",
      detail: fin(input.facts?.dividends?.annual_dividend)
        ? `$${input.facts!.dividends!.annual_dividend!.toFixed(2)} a share a year at the current rate.`
        : undefined,
      source: "StockAnalysis",
    });
  }
  upcoming.sort((a, b) => a.date.localeCompare(b.date));

  return { items, upcoming };
}

// ── what changed this week, in one line ─────────────────────────────────────

/** Subjects that run through several headlines under different words: OpenAI and Anthropic stories are AI stories. */
const TOPICS: Array<{ label: string; re: RegExp }> = [
  { label: "AI", re: /\b(?:AI|OpenAI|Anthropic|ChatGPT|artificial intelligence|generative)\b|\bA\.I\.(?!\w)/i },
  { label: "its results", re: /\b(?:earnings|quarterly results|Q[1-4] results|beats? estimates|misse[sd] estimates|EPS)\b/i },
  { label: "dividends and buybacks", re: /\b(?:dividends?|buybacks?|repurchases?|distributions?)\b/i },
  { label: "deals", re: /\b(?:acquir(?:e|es|ed|ing)|acquisitions?|mergers?|takeover|buyout|agrees to buy)\b/i },
  { label: "IPOs", re: /\bIPOs?\b/ },
  { label: "legal and regulatory questions", re: /\b(?:lawsuits?|probes?|investigations?|antitrust|regulators?|sued|subpoena)\b/i },
  { label: "analyst ratings", re: /\b(?:upgrades?|upgraded|downgrades?|downgraded|price targets?|outperform|underperform|overweight|underweight)\b/i },
  { label: "tariffs", re: /\btariffs?\b/i },
  { label: "layoffs", re: /\b(?:layoffs?|job cuts)\b/i },
];

/** Capitalised words that name no subject: market words, filler and the parts of a company's name. */
const NOT_A_SUBJECT = new Set(
  (
    "a an the and or of for in on at to by with from as is are was be it its this that these those here what why how who when where which " +
    "i we you they he she new top best big stock stocks shares share market markets wall street dow jones nasdaq nasdaq-100 nyse s&p sp " +
    "inc corp corporation co company ltd plc llc group holdings etf etfs fund funds ceo cfo coo chair chairman president director board " +
    "us u.s usa america american fed live update updates news report reports week today year quarter fy q1 q2 q3 q4 buy sell hold " +
    "zacks motley fool benzinga yahoo finance reuters bloomberg cnbc marketwatch investing.com barron " +
    "january february march april may june july august september october november december monday tuesday wednesday thursday friday"
  ).split(" "),
);

/** "Nvidia's" → "Nvidia"; trailing punctuation off. */
function bareWord(word: string): string {
  return word.replace(/[’']s$/i, "").replace(/^[^\w&]+|[^\w&]+$/g, "");
}

/**
 * The proper names in a headline (people, companies, places), as runs of capitalised words: "Jensen Huang",
 * "Qualtrics". The first word of each sentence counts only when it is an acronym or has an inner capital (OpenAI),
 * or when `proper` already knows it as a name from the middle of another headline.
 */
function namesIn(title: string, skip: Set<string>, proper?: Set<string>): string[][] {
  const runs: string[][] = [];
  let run: string[] = [];
  let start = true;
  for (const raw of title.split(/\s+/)) {
    const word = bareWord(raw);
    const lower = word.toLowerCase();
    const capital = /^[A-Z]/.test(word);
    const special = /^[A-Z]{2,}$/.test(word) || /^[A-Z][a-z]+[A-Z]/.test(word);
    const counts = capital && word.length > 1 && !skip.has(lower) && !NOT_A_SUBJECT.has(lower) && (!start || special || Boolean(proper?.has(word)));
    if (counts) run.push(word);
    else if (run.length) {
      runs.push(run);
      run = [];
    }
    // A run stops at punctuation, so "OpenAI: What" is two pieces.
    if (run.length && /[:;,.!?—–|-]$/.test(raw)) {
      runs.push(run);
      run = [];
    }
    start = /[:.!?—–|]$/.test(raw) || /^[—–|-]$/.test(raw);
  }
  if (run.length) runs.push(run);
  return runs;
}

// Headline verbs for something that happened, said in the past tense: "JPMorgan partners with OpenAI" is "JPMorgan
// partnered with OpenAI on Nov 11." Price-move verbs are not here: the move has its own line on the page.
const DONE: Record<string, string> = {
  partners: "partnered", signs: "signed", agrees: "agreed", announces: "announced", launches: "launched", unveils: "unveiled",
  buys: "bought", acquires: "acquired", takes: "took", raises: "raised", cuts: "cut", wins: "won", files: "filed",
  hires: "hired", names: "named", appoints: "appointed", completes: "completed", secures: "secured", lands: "landed", inks: "inked",
  strikes: "struck", settles: "settled", declares: "declared", approves: "approved", reports: "reported", posts: "posted",
  beats: "beat", misses: "missed", expands: "expanded", invests: "invested", backs: "backed", joins: "joined",
  boosts: "boosted", hikes: "hiked", lifts: "lifted", lowers: "lowered",
};
// Verbs for something still going on, kept in the present ("Nvidia's board is weighing ..."), only for a story from
// the last two days: a week-old "is weighing" may long be settled.
const ONGOING: Record<string, string> = {
  weighs: "is weighing", considers: "is considering", explores: "is exploring", plans: "plans", prepares: "is preparing",
  meets: "is meeting", seeks: "is seeking", eyes: "is eyeing", mulls: "is weighing", nears: "is nearing",
};

/**
 * One headline about the company as a plain sentence, when it says that the company did something: "JPMorgan
 * partners with OpenAI: What it means for JPM's AI strategy" is "JPMorgan partnered with OpenAI on Nov 11.". Null
 * for anything else (a question, a list, a price move, a story led by another company, "may", "could"). `done` is
 * false for something still going on ("Nvidia's board is weighing ...").
 */
export function developmentSentence(
  title: string,
  input: { ticker: string; companyName?: string | null; day: string; recent: boolean },
): { text: string; done: boolean } | null {
  // The headline's own first clause: up to a colon, a dash, a bar or the end of its first sentence.
  // "..., source says" is who said it, and "..., shares jump" is the price: neither is part of what happened. A full
  // stop counts only after a word of two or more letters, so "U.S." stays inside the clause.
  const clause = (title.split(/\s*(?::|\s[-–—|]\s|(?<=[a-z]{2})[.!?](?:\s|$)|[!?](?:\s|$))\s*/)[0]?.trim() ?? "")
    .replace(/,\s+(?:a\s+)?(?:sources?|reports?|people|filing)\s+(?:says?|said|shows?)$/i, "")
    .replace(/,\s+(?:its\s+)?(?:shares|stock)\b.*$/i, "");
  if (!clause || /[?]/.test(title.slice(0, clause.length + 1))) return null;
  const words = clause.split(/\s+/);
  if (words.length < 3 || words.length > 16) return null;
  const nameWords = (input.companyName ?? "")
    .split(/[\s,.&()]+/)
    .map((word) => word.replace(/[’']s$/i, "").toLowerCase())
    .filter((word) => word.length > 1 && !["inc", "corp", "corporation", "co", "company", "ltd", "plc", "the", "group", "holdings"].includes(word));
  // The company's own words match in any case; "name:" marks a ticker that is also one of them (NVIDIA's "nvda" is not).
  const own = new Set([input.ticker.toLowerCase(), ...nameWords, ...nameWords.map((word) => `name:${word}`)]);
  // The subject: the company's own words (and its ticker in brackets), then optionally its board.
  let index = 0;
  const subject: string[] = [];
  while (index < words.length) {
    const word = words[index]!;
    const bare = word.replace(/[’']s$/i, "").replace(/[^\w&.-]/g, "").toLowerCase();
    if (/^\([A-Z.]{1,6}\)$/.test(word) && word.slice(1, -1).toLowerCase() === input.ticker.toLowerCase()) {
      index += 1;
      continue;
    }
    if (!own.has(bare) || !/^[A-Z]/.test(word)) break;
    // The ticker counts only as written, in capitals: "All signed..." is not ALL, "It took..." is not IT.
    if (bare === input.ticker.toLowerCase() && !own.has(`name:${bare}`) && word.replace(/[’']s$/i, "").replace(/[^\w&.-]/g, "") !== input.ticker.toUpperCase()) break;
    subject.push(word.replace(/[’']s$/i, ""));
    index += 1;
    if (/[’']s$/i.test(word)) break;
  }
  if (!subject.length) return null;
  let who = subject.join(" ");
  if (/^board$/i.test(words[index] ?? "")) {
    who = `${who}'s board`;
    index += 1;
  }
  const verb = (words[index] ?? "").toLowerCase();
  const rest = words.slice(index + 1).join(" ");
  if (!rest) return null;
  // A price move ("raises ... higher", "closes at a record"), an analyst's note on another company ("raises Nvidia
  // target") or a date the headline gives in its own words ("today", "on Tuesday") is not said as what happened.
  if (/^(?:higher|lower|off|up|down|gains?|losses|at a record|to a record|\d)/i.test(rest)) return null;
  if (/\b(?:price targets?|targets?|ratings?|stake in|shares of)\b/i.test(rest)) return null;
  if (/\b(?:today|tonight|tomorrow|yesterday|this week|next week|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i.test(rest)) return null;
  const done = Object.hasOwn(DONE, verb) ? DONE[verb] : null;
  if (done) return { text: `${who} ${done} ${rest} on ${input.day}.`, done: true };
  const ongoing = Object.hasOwn(ONGOING, verb) ? ONGOING[verb] : null;
  if (ongoing && input.recent) return { text: `${who} ${ongoing} ${rest}.`, done: false };
  return null;
}

/**
 * True when the week's line only says again a row of the list right under it ("Cerebras shares fell 3.24% after
 * results." over the row with that headline; "Our call moved to Keep on Nov 9." over the "Our call moved to Keep"
 * row). Compared without case, punctuation or the trailing day the line adds. The line then goes: the row says it,
 * with its day and source (owner rule 1, Nov 13: no number or sentence twice in one block).
 */
export function lineRepeatsRow(line: string | null | undefined, rows: ReadonlyArray<Pick<StockTimelineItem, "title">>): boolean {
  if (!line) return false;
  const bare = (text: string) =>
    text
      .toLowerCase()
      .replace(/\s+on\s+(?:[a-z]{3,9}\s+\d{1,2}|today|yesterday|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\.?\s*$/, "")
      .replace(/[^a-z0-9%$]+/g, " ")
      .trim();
  const said = bare(line);
  return said.length > 0 && rows.some((row) => bare(row.title) === said);
}

/**
 * One line that says what changed for the stock in the past week, built from the timeline rows the page already
 * has (no model call): a results report; else the development behind the subject most of the week's stories share,
 * said from its strongest headline ("JPMorgan partnered with OpenAI on Nov 11."); else our call moving. Null when the
 * week has nothing to say: a count of stories is a read of the feed, not of the company (owner rule 8).
 */
export function weekChange(items: StockTimelineItem[], input: { ticker: string; companyName?: string | null; now: Date }): string | null {
  const { ticker, now } = input;
  const nowMs = now.getTime();
  const week = items.filter((item) => {
    const ms = timelineSortMs(item, now);
    return ms > 0 && ms <= nowMs + 60_000 && nowMs - ms <= 7 * DAY_MS;
  });
  const sentence = (text: string) => (/[.!?]$/.test(text.trim()) ? text.trim() : `${text.trim()}.`);
  const day = (item: StockTimelineItem) => prettyDay(item.at.slice(0, 10), now);

  // A results report is the change; then the subject most stories share; then our own call moving (the read above
  // the list already says that, so it leads here only when the news has no subject of its own).
  const earnings = week.find((item) => item.kind === "earnings");
  if (earnings) return earnings.title === `${ticker} reported earnings` ? `${ticker} reported earnings on ${day(earnings)}.` : sentence(earnings.title);
  const call = week.find((item) => item.kind === "call");
  const callLine = call ? `${call.title.replace(/[.]$/, "")} on ${day(call)}.` : null;

  const stories = week.filter((item) => item.kind === "news");
  if (stories.length === 0) return callLine;
  if (stories.length === 1) return callLine;

  // Names that are part of the company's own name or ticker never make a subject ("JPMorgan", "Chase").
  const skip = new Set(
    [ticker, ...(input.companyName ?? "").split(/[\s,.&()]+/)]
      .map((word) => bareWord(word).toLowerCase())
      .filter((word) => word.length > 1),
  );
  const proper = new Set<string>();
  for (const story of stories) for (const run of namesIn(story.title, skip)) for (const word of run) proper.add(word);

  // Each candidate subject with the stories it appears in, newest first, so a tie goes to the newer subject.
  const hits = new Map<string, { label: string; stories: Set<number>; newest: number; topic: boolean }>();
  const add = (key: string, label: string, index: number, topic: boolean) => {
    const entry = hits.get(key) ?? { label, stories: new Set<number>(), newest: index, topic };
    entry.stories.add(index);
    entry.newest = Math.min(entry.newest, index);
    // The longest way the name was written ("Jensen Huang" over "Huang").
    if (label.length > entry.label.length) entry.label = label;
    hits.set(key, entry);
  };
  stories.forEach((story, index) => {
    for (const topic of TOPICS) if (topic.re.test(story.title)) add(`topic:${topic.label}`, topic.label, index, true);
    for (const run of namesIn(story.title, skip, proper)) {
      const label = run.join(" ");
      // A name a topic already covers ("OpenAI" under AI) is counted there.
      if (TOPICS.some((topic) => topic.re.test(label))) continue;
      for (const word of run) add(`name:${word.toLowerCase()}`, label, index, false);
    }
  });
  const best = [...hits.values()]
    .filter((entry) => entry.stories.size >= 2)
    // Most stories first; on a tie the named subject beats the broad topic, then the newer one.
    .sort((a, b) => b.stories.size - a.stories.size || Number(a.topic) - Number(b.topic) || a.newest - b.newest)[0];

  if (!best) return callLine;
  // The strongest row behind the subject: a headline that says the company did something, newest first, a finished
  // thing ("partnered") before one still going on ("is weighing").
  let ongoing: string | null = null;
  for (const index of [...best.stories].sort((a, b) => a - b)) {
    const story = stories[index]!;
    const ms = timelineSortMs(story, now);
    const sentence = developmentSentence(story.title, { ticker, companyName: input.companyName, day: prettyDay(etDay(story.at) ?? story.at.slice(0, 10), now), recent: nowMs - ms <= 2 * DAY_MS });
    if (!sentence) continue;
    if (sentence.done) return sentence.text;
    ongoing ??= sentence.text;
  }
  return ongoing ?? callLine;
}

const SHORT_MONTHS = new Set(["jan", "feb", "mar", "apr", "jun", "jul", "aug", "sep", "sept", "oct", "nov", "dec"]);

/**
 * Whether the week's one line (`weekChange`) says the same development as the brief's lead above it (owner rules 1
 * and 7: say a development once). The same development names the same subject: every proper name in the line,
 * other than the company's own and a date's month, is in the lead ("JPMorgan partnered with OpenAI on Nov 11." under
 * "JPMorgan has a new partnership with OpenAI..."). A line that names nothing is never taken for a repeat.
 */
export function saysSameDevelopment(line: string | null | undefined, lead: string | null | undefined, input: { ticker: string; companyName?: string | null }): boolean {
  if (!line || !lead) return false;
  const skip = new Set(
    [input.ticker, ...(input.companyName ?? "").split(/[\s,.&()]+/)].map((word) => bareWord(word).toLowerCase()).filter((word) => word.length > 1),
  );
  // Every word of the line is read as mid-sentence, so its first word (often the company) is judged like the rest.
  const names = namesIn(`, ${line}`, skip)
    .flat()
    .filter((word) => !SHORT_MONTHS.has(word.toLowerCase()));
  if (names.length === 0) return false;
  const haystack = lead.toLowerCase();
  return names.every((word) => new RegExp(`(?:^|[^a-z0-9])${word.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![a-z0-9])`).test(haystack));
}
