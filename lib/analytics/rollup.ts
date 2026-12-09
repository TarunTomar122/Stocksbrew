import type { BrowserFamily, DeviceClass, OsFamily } from "@/lib/analytics/ua";
import type { KeyEventName } from "@/lib/analytics/normalize";

/**
 * The analytics data model and its math. Pure: the store code feeds it
 * documents and the tests feed it fixtures.
 *
 * Raw events are kept in chunks (one document per flush, a few seconds of
 * traffic) and every finished UTC day is folded into one small rollup document,
 * which is all the dashboard reads for past days. Visitors are unique per day
 * (the visitor id rotates daily, see lib/analytics/visitor.ts), so a range's
 * visitor count is the sum of its days, the way Plausible counts.
 */

export type StoredEvent = {
  /** Server time, epoch ms. */
  t: number;
  n: KeyEventName;
  /** Session id: random, made by the browser tab, kept in sessionStorage. Empty on account events. */
  sid: string;
  /** Daily visitor hash (16 hex). */
  vid: string;
  /** Path, cleaned (no query or hash). */
  p: string;
  /** The route the path belongs to ("/stock/[symbol]"). */
  r: string;
  /** Referrer host, first pageview of a visit only; null for direct. */
  ref?: string | null;
  us?: string | null;
  um?: string | null;
  uc?: string | null;
  dev?: DeviceClass;
  br?: BrowserFamily;
  /** Operating system family, pageviews only (stored since the Dec 9 2026 deploy). */
  os?: OsFamily;
  sw?: string | null;
  cc?: string | null;
  /** Signed in when the event was sent: a yes/no flag only, never who. */
  si?: boolean | null;
  q?: string;
  found?: boolean;
  decision?: "accepted" | "dismissed";
  kind?: string;
};

export type EventChunk = {
  days: string[];
  first_ts: number;
  last_ts: number;
  count: number;
  events: StoredEvent[];
  created_at: string;
};

export type Counter = Record<string, number>;
export type PageRow = { pv: number; v: number; x: number; e: number };
export type HourRow = { pv: number; v: number; s: number; b: number; d: number };

export type DayRollup = {
  day: string;
  /** Unique visitors that day. */
  v: number;
  pv: number;
  /** Sessions (visits). */
  s: number;
  /** Sessions with one pageview and nothing else. */
  b: number;
  /** Total visit length, seconds. */
  d: number;
  /** Pageviews and visitors while signed in (the anonymous flag). */
  si_pv: number;
  si_v: number;
  /** By UTC hour: pageviews, visitors first seen that hour, and visits started that hour. */
  hours: HourRow[];
  pages: Record<string, PageRow>;
  routes: Record<string, PageRow>;
  /** Visitors by source (referrer host, or "(direct)"). */
  refs: Counter;
  utm_source: Counter;
  utm_medium: Counter;
  utm_campaign: Counter;
  countries: Counter;
  devices: Counter;
  browsers: Counter;
  screens: Counter;
  /** Stock pages: views and visitors by ticker. */
  stocks: Record<string, { pv: number; v: number }>;
  /** Search queries that found something, and ones that found nothing. */
  searches: Counter;
  search_misses: Counter;
  /** Key events: how many and by how many visitors. */
  events: Record<string, { n: number; v: number }>;
  /** proposal_decided split by decision. */
  proposals: Counter;
  /** Visits left out as scripted (scriptedVisit), counted here only. */
  scripted?: number;
  /** ROLLUP_VERSION when folded: a stored final rollup from an older version is folded again while its raw events last. */
  ver?: number;
  /** Set when the day was over (plus a grace period) when this was computed: it will not change again. */
  complete: boolean;
  computed_at: string;
};

/** Caps so one rollup stays a small document whatever the traffic. */
export const CAPS = { pages: 300, routes: 150, refs: 100, utm: 60, countries: 250, stocks: 150, searches: 150 } as const;

export function emptyHours(): HourRow[] {
  return Array.from({ length: 24 }, () => ({ pv: 0, v: 0, s: 0, b: 0, d: 0 }));
}

export function emptyRollup(day: string, complete = false, now = Date.now()): DayRollup {
  return {
    day,
    v: 0,
    pv: 0,
    s: 0,
    b: 0,
    d: 0,
    si_pv: 0,
    si_v: 0,
    hours: emptyHours(),
    pages: {},
    routes: {},
    refs: {},
    utm_source: {},
    utm_medium: {},
    utm_campaign: {},
    countries: {},
    devices: {},
    browsers: {},
    screens: {},
    stocks: {},
    searches: {},
    search_misses: {},
    events: {},
    proposals: {},
    scripted: 0,
    ver: ROLLUP_VERSION,
    complete,
    computed_at: new Date(now).toISOString(),
  };
}

/** 2: scripted visits are left out (Dec 9 2026). */
export const ROLLUP_VERSION = 2;

/** Raw event chunks are kept this many days past their day (lib/analytics/retention.ts); rollups stay. */
export const RAW_KEEP_DAYS = 5;

/** When the headless Chrome waves began: from here, a pageview stored before `os` existed is judged by its country. */
export const SCRIPTED_WAVES_FROM = Date.parse("2026-12-07T00:00:00.000Z");

/**
 * A visit that is one bare pageview from a scripted browser, left out of every count. Since Dec 7 2026 a headless
 * Chrome on Linux (US, rotating addresses, a genuine Chrome 158 fingerprint with navigator.webdriver hidden) loads
 * ~2,000 pages a day in waves, each in a fresh tab with no referrer: 1,800-1,950 one-page "visits" a day against
 * ~120 real pageviews, 99% bounce. The rule: exactly one event, a pageview, direct (no referrer or UTM tags), signed
 * out, desktop Chrome on Linux. A real Linux desktop visitor who lands directly and leaves is dropped too: a handful
 * a day before the waves. Pageviews stored before `os` existed (Dec 7 to this change's deploy on Dec 9) have no OS,
 * so for them the US stands in for Linux: any US desktop Chrome direct bounce of those days, whatever its OS.
 */
export function scriptedVisit(list: readonly StoredEvent[]): boolean {
  if (list.length !== 1) return false;
  const view = list[0]!;
  if (view.n !== "pageview" || view.ref || view.us || view.um || view.uc || view.si) return false;
  if (view.dev !== "desktop" || view.br !== "Chrome") return false;
  if (view.os) return view.os === "Linux";
  return view.t >= SCRIPTED_WAVES_FROM && view.cc === "US";
}

/** The events left once scripted visits are taken out, and how many visits that was. */
export function withoutScripted(input: readonly StoredEvent[]): { events: StoredEvent[]; scripted: number } {
  const sessions = new Map<string, StoredEvent[]>();
  for (const e of input) {
    if (!e.sid) continue;
    const key = `${e.vid}:${e.sid}`;
    let list = sessions.get(key);
    if (!list) sessions.set(key, (list = []));
    list.push(e);
  }
  const dropped = new Set<StoredEvent>();
  let scripted = 0;
  for (const list of sessions.values()) {
    if (!scriptedVisit(list)) continue;
    scripted += 1;
    for (const e of list) dropped.add(e);
  }
  return { events: scripted === 0 ? [...input] : input.filter((e) => !dropped.has(e)), scripted };
}

function hourOf(t: number): number {
  return new Date(t).getUTCHours();
}

/**
 * A key's current count, own properties only: a referrer or UTM value of
 * "constructor" must not read Object's, and "__proto__" is never a counter.
 */
function countOf(counter: Counter, key: string): number | null {
  if (key === "__proto__") return null;
  return Object.prototype.hasOwnProperty.call(counter, key) ? Number(counter[key]) || 0 : 0;
}

function bump(counter: Counter, key: string, by = 1) {
  const n = countOf(counter, key);
  if (n != null) counter[key] = n + by;
}

function topN<T>(record: Record<string, T>, n: number, weight: (value: T) => number): Record<string, T> {
  const entries = Object.entries(record);
  if (entries.length <= n) return record;
  return Object.fromEntries(entries.sort((a, b) => weight(b[1]) - weight(a[1])).slice(0, n));
}

/** Count of distinct visitors per key, from (key, visitor) pairs. */
function visitorsBy(pairs: Iterable<[string, string]>): Counter {
  const sets = new Map<string, Set<string>>();
  for (const [key, vid] of pairs) {
    let set = sets.get(key);
    if (!set) sets.set(key, (set = new Set()));
    set.add(vid);
  }
  return Object.fromEntries([...sets].map(([key, set]) => [key, set.size]));
}

/** One day's rollup from that day's events (any order; events from other days are ignored). */
export function rollupDay(day: string, input: readonly StoredEvent[], options: { complete?: boolean; now?: number } = {}): DayRollup {
  const out = emptyRollup(day, options.complete ?? false, options.now);
  const kept = withoutScripted(input.filter((e) => new Date(e.t).toISOString().slice(0, 10) === day));
  out.scripted = kept.scripted;
  const events = kept.events.sort((a, b) => a.t - b.t);
  if (events.length === 0) return out;

  const visitors = new Set<string>();
  const signedVisitors = new Set<string>();
  const firstSeenHour = new Map<string, number>();
  const sessions = new Map<string, StoredEvent[]>();

  for (const e of events) {
    visitors.add(e.vid);
    if (!firstSeenHour.has(e.vid)) firstSeenHour.set(e.vid, hourOf(e.t));
    // A session id is only trusted together with the visitor it started with. Account events carry none
    // (lib/analytics/ingest.ts ACCOUNT_EVENTS): they count as events, never as part of a visit.
    if (e.sid) {
      const key = `${e.vid}:${e.sid}`;
      let list = sessions.get(key);
      if (!list) sessions.set(key, (list = []));
      list.push(e);
    }
    if (e.n === "pageview") {
      out.pv += 1;
      out.hours[hourOf(e.t)]!.pv += 1;
      if (e.si) {
        out.si_pv += 1;
        signedVisitors.add(e.vid);
      }
    }
  }
  out.v = visitors.size;
  out.si_v = signedVisitors.size;
  for (const hour of firstSeenHour.values()) out.hours[hour]!.v += 1;

  const pagePairs: Array<[string, string]> = [];
  const routePairs: Array<[string, string]> = [];
  const stockPairs: Array<[string, string]> = [];
  const refPairs: Array<[string, string]> = [];
  const utmPairs = { utm_source: [] as Array<[string, string]>, utm_medium: [] as Array<[string, string]>, utm_campaign: [] as Array<[string, string]> };
  const countryPairs: Array<[string, string]> = [];
  const devicePairs: Array<[string, string]> = [];
  const browserPairs: Array<[string, string]> = [];
  const screenPairs: Array<[string, string]> = [];
  const eventPairs: Array<[string, string]> = [];

  for (const list of sessions.values()) {
    const views = list.filter((e) => e.n === "pageview");
    const first = list[0]!;
    const start = views[0] ?? first;
    const startHour = hourOf(first.t);
    const length = Math.max(0, Math.round((list[list.length - 1]!.t - first.t) / 1000));
    const bounced = views.length <= 1 && list.every((e) => e.n === "pageview");
    if (views.length > 0) {
      out.s += 1;
      out.d += length;
      out.hours[startHour]!.s += 1;
      out.hours[startHour]!.d += length;
      if (bounced) {
        out.b += 1;
        out.hours[startHour]!.b += 1;
      }
      const entry = views[0]!;
      const exit = views[views.length - 1]!;
      for (const [record, entryKey, exitKey] of [
        [out.pages, entry.p, exit.p],
        [out.routes, entry.r, exit.r],
      ] as const) {
        (record[entryKey] ??= { pv: 0, v: 0, x: 0, e: 0 }).e += 1;
        (record[exitKey] ??= { pv: 0, v: 0, x: 0, e: 0 }).x += 1;
      }
    }
    // Events with no pageview in the visit (a tab left open past midnight) are not a visit of their own.
    if (views.length === 0) continue;
    // A visit's source is how it started: its first pageview's referrer and UTM tags.
    refPairs.push([start.ref || "(direct)", start.vid]);
    if (start.us) utmPairs.utm_source.push([start.us, start.vid]);
    if (start.um) utmPairs.utm_medium.push([start.um, start.vid]);
    if (start.uc) utmPairs.utm_campaign.push([start.uc, start.vid]);
    countryPairs.push([start.cc || "??", start.vid]);
    if (start.dev) devicePairs.push([start.dev, start.vid]);
    if (start.br) browserPairs.push([start.br, start.vid]);
    if (start.sw) screenPairs.push([start.sw, start.vid]);
  }

  for (const e of events) {
    if (e.n === "pageview") {
      const page = (out.pages[e.p] ??= { pv: 0, v: 0, x: 0, e: 0 });
      page.pv += 1;
      pagePairs.push([e.p, e.vid]);
      const route = (out.routes[e.r] ??= { pv: 0, v: 0, x: 0, e: 0 });
      route.pv += 1;
      routePairs.push([e.r, e.vid]);
      const symbol = stockFromRoute(e);
      if (symbol) {
        const row = (out.stocks[symbol] ??= { pv: 0, v: 0 });
        row.pv += 1;
        stockPairs.push([symbol, e.vid]);
      }
      continue;
    }
    const row = (out.events[e.n] ??= { n: 0, v: 0 });
    row.n += 1;
    eventPairs.push([e.n, e.vid]);
    if (e.n === "search" && e.q) bump(e.found === false ? out.search_misses : out.searches, e.q);
    if (e.n === "proposal_decided" && e.decision) bump(out.proposals, e.decision);
  }

  for (const [key, n] of Object.entries(visitorsBy(pagePairs))) out.pages[key]!.v = n;
  for (const [key, n] of Object.entries(visitorsBy(routePairs))) out.routes[key]!.v = n;
  for (const [key, n] of Object.entries(visitorsBy(stockPairs))) out.stocks[key]!.v = n;
  for (const [key, n] of Object.entries(visitorsBy(eventPairs))) out.events[key]!.v = n;
  out.refs = visitorsBy(refPairs);
  out.utm_source = visitorsBy(utmPairs.utm_source);
  out.utm_medium = visitorsBy(utmPairs.utm_medium);
  out.utm_campaign = visitorsBy(utmPairs.utm_campaign);
  out.countries = visitorsBy(countryPairs);
  out.devices = visitorsBy(devicePairs);
  out.browsers = visitorsBy(browserPairs);
  out.screens = visitorsBy(screenPairs);

  out.pages = topN(out.pages, CAPS.pages, (row) => row.pv);
  out.routes = topN(out.routes, CAPS.routes, (row) => row.pv);
  out.stocks = topN(out.stocks, CAPS.stocks, (row) => row.pv);
  out.refs = topN(out.refs, CAPS.refs, (n) => n);
  out.utm_source = topN(out.utm_source, CAPS.utm, (n) => n);
  out.utm_medium = topN(out.utm_medium, CAPS.utm, (n) => n);
  out.utm_campaign = topN(out.utm_campaign, CAPS.utm, (n) => n);
  out.countries = topN(out.countries, CAPS.countries, (n) => n);
  out.searches = topN(out.searches, CAPS.searches, (n) => n);
  out.search_misses = topN(out.search_misses, CAPS.searches, (n) => n);
  return out;
}

function stockFromRoute(e: StoredEvent): string | null {
  if (!e.r.startsWith("/stock/[symbol]")) return null;
  const match = /^\/stock\/([^/]+)/.exec(e.p);
  const symbol = match?.[1]?.toUpperCase();
  return symbol && /^[A-Z0-9.\-]{1,12}$/.test(symbol) ? symbol : null;
}

/* ── merging days into a range ─────────────────────────────────────────── */

export type RangeTotals = Omit<DayRollup, "day" | "hours" | "complete" | "computed_at">;

function addCounter(into: Counter, from: Counter | undefined) {
  for (const [key, n] of Object.entries(from ?? {})) bump(into, key, Number(n) || 0);
}

function addRows<T extends Record<string, number>>(into: Record<string, T>, from: Record<string, T> | undefined) {
  for (const [key, row] of Object.entries(from ?? {})) {
    if (key === "__proto__" || !row || typeof row !== "object") continue;
    if (!Object.prototype.hasOwnProperty.call(into, key)) into[key] = Object.fromEntries(Object.keys(row).map((k) => [k, 0])) as T;
    const target = into[key]!;
    for (const [field, n] of Object.entries(row)) (target as Record<string, number>)[field] = ((target as Record<string, number>)[field] ?? 0) + (Number(n) || 0);
  }
}

/** Sum of several days. Visitors add up across days (the id rotates daily). */
export function mergeRollups(days: readonly DayRollup[]): RangeTotals {
  const out = emptyRollup("range");
  for (const day of days) {
    out.v += day.v;
    out.pv += day.pv;
    out.s += day.s;
    out.b += day.b;
    out.d += day.d;
    out.si_pv += day.si_pv;
    out.si_v += day.si_v;
    addRows(out.pages, day.pages);
    addRows(out.routes, day.routes);
    addRows(out.stocks, day.stocks);
    addRows(out.events, day.events);
    addCounter(out.refs, day.refs);
    addCounter(out.utm_source, day.utm_source);
    addCounter(out.utm_medium, day.utm_medium);
    addCounter(out.utm_campaign, day.utm_campaign);
    addCounter(out.countries, day.countries);
    addCounter(out.devices, day.devices);
    addCounter(out.browsers, day.browsers);
    addCounter(out.screens, day.screens);
    addCounter(out.searches, day.searches);
    addCounter(out.search_misses, day.search_misses);
    addCounter(out.proposals, day.proposals);
    out.scripted = (out.scripted ?? 0) + (Number(day.scripted) || 0);
  }
  const { day: _day, hours: _hours, complete: _complete, computed_at: _at, ver: _ver, ...totals } = out;
  return totals;
}

/** The headline numbers of a day cut at an hour (inclusive), for "today so far" against "yesterday by this hour". */
export function hoursUpTo(day: DayRollup, lastHour: number): HourRow {
  const out: HourRow = { pv: 0, v: 0, s: 0, b: 0, d: 0 };
  for (let h = 0; h <= Math.min(23, lastHour); h += 1) {
    const row = day.hours[h];
    if (!row) continue;
    out.pv += row.pv;
    out.v += row.v;
    out.s += row.s;
    out.b += row.b;
    out.d += row.d;
  }
  return out;
}

export function bounceRate(sessions: number, bounced: number): number | null {
  return sessions > 0 ? bounced / sessions : null;
}

export function avgSeconds(sessions: number, seconds: number): number | null {
  return sessions > 0 ? seconds / sessions : null;
}

export function exitRate(row: PageRow): number | null {
  return row.pv > 0 ? Math.min(1, row.x / row.pv) : null;
}

/* ── live ──────────────────────────────────────────────────────────────── */

export type LiveView = { visitors: number; pageviews: number; pages: Array<{ path: string; visitors: number }>; countries: Array<{ code: string; visitors: number }> };

/** Who is on the site in the last `windowMs` (5 minutes by default), from raw events. */
export function liveView(events: readonly StoredEvent[], now: number, windowMs = 5 * 60 * 1000): LiveView {
  // Visits are judged on everything given (loadLive passes the last half hour), then cut to the window: a real
  // visitor whose only pageview in the window is their fifth stays in.
  const recent = withoutScripted(events.filter((e) => e.t <= now + 60_000)).events.filter((e) => e.t >= now - windowMs);
  const visitors = new Set(recent.map((e) => e.vid));
  // Each visitor counts on the page they viewed last.
  const lastPage = new Map<string, StoredEvent>();
  for (const e of [...recent].sort((a, b) => a.t - b.t)) if (e.n === "pageview") lastPage.set(e.vid, e);
  const byPage = new Map<string, number>();
  const byCountry = new Map<string, number>();
  for (const e of lastPage.values()) {
    byPage.set(e.p, (byPage.get(e.p) ?? 0) + 1);
    byCountry.set(e.cc || "??", (byCountry.get(e.cc || "??") ?? 0) + 1);
  }
  return {
    visitors: visitors.size,
    pageviews: recent.filter((e) => e.n === "pageview").length,
    pages: [...byPage].map(([path, n]) => ({ path, visitors: n })).sort((a, b) => b.visitors - a.visitors).slice(0, 12),
    countries: [...byCountry].map(([code, n]) => ({ code, visitors: n })).sort((a, b) => b.visitors - a.visitors).slice(0, 8),
  };
}
