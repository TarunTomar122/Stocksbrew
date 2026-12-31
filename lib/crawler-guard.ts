/**
 * Keeps crawlers from taking the site down (Nov 14: GPTBot and PerplexityBot fetched ~13,000 pages an hour, nearly all
 * of them filter combinations like /news?ticker=NU&topic=product and /calendar?day=2030-07-18&view=list; every one
 * was a fresh server render, and the box ran out of memory).
 *
 * Runs in middleware.ts, before anything is rendered:
 * - SEO-tool scrapers that send nobody to the site are refused (403).
 * - Every other crawler is refused filter views: a page address with a query string, other than the few the sitemap
 *   lists (robots.txt says the same, but crawlers re-read it only about once a day).
 * - Each crawler family gets a token bucket per web instance; past it, 429 with Retry-After, which they back off on.
 * - Scrapers that pass for a browser: each signed-out visitor address gets a page-load bucket per instance (VISITOR_RATE),
 *   and a page load with a made-up Referer (an origin with no path on a navigation no link started, or any page on the
 *   bare domain, which only redirects) is refused (403),
 *   as is one from a forged browser (a User-Agent its own client hints contradict, or Lightpanda; isForgedBrowser).
 *   Page loads whose hints carry a GREASE brand Chromium would not send for that version share one bucket per instance
 *   (FORGED_HINTS_RATE), however many addresses they come from. So do those that say Chrome but send none of
 *   Chrome's own headers (NO_BROWSER_HEADERS_RATE), and, from an address the instance does not know yet
 *   (KNOWN_AFTER_PAGES), those another page of ours started (SAME_ORIGIN_RATE) and list filters typed in
 *   (DIRECT_FILTER_VIEW_RATE).
 *   Past all that, every signed-out page load on an instance shares one last bucket (ANON_PAGE_RATE), for the next
 *   fleet whose tell none of these knows.
 * Link previews (Slack, X, WhatsApp...) and fetches a person asked for (ChatGPT-User, Perplexity-User) are not
 * crawlers here: they are someone reading a page.
 */

import { hasForgedGrease, isForgedBrowser, lacksBrowserHeaders } from "@/lib/analytics/ua";

export type CrawlerKind = "search" | "ai" | "blocked";
export type Crawler = { family: string; kind: CrawlerKind };

/** Someone is behind these: a link preview or a fetch a person asked an assistant for. */
const PERSON_FETCHERS =
  /ChatGPT-User|Perplexity-User|Claude-User|Claude-Web|facebookexternalhit|Twitterbot|Slackbot|LinkedInBot|Discordbot|WhatsApp|TelegramBot|redditbot|Pinterestbot|SkypeUriPreview|Embedly|Iframely|Google-PageRenderer|vercel-screenshot|Mastodon/i;

const KNOWN: Array<[RegExp, string, CrawlerKind]> = [
  // Search and answer engines: they send people to the pages they read.
  [/Googlebot|GoogleOther|Google-InspectionTool|AdsBot-Google|Storebot-Google/i, "google", "search"],
  [/bingbot|BingPreview|msnbot/i, "bing", "search"],
  [/Applebot/i, "apple", "search"],
  [/DuckDuckBot|DuckAssistBot/i, "duckduckgo", "search"],
  [/YandexBot/i, "yandex", "search"],
  [/OAI-SearchBot/i, "oai-search", "search"],
  [/Claude-SearchBot/i, "claude-search", "search"],
  // Model training and other AI crawlers: welcome, slower, and sharing one allowance between them.
  // (PerplexityBot answers questions with links, but alone it fetched 5,600 pages an hour on Nov 14.)
  [/PerplexityBot/i, "perplexity", "ai"],
  [/GPTBot/i, "gptbot", "ai"],
  [/ClaudeBot|anthropic-ai/i, "claudebot", "ai"],
  [/CCBot/i, "ccbot", "ai"],
  [/Amazonbot/i, "amazonbot", "ai"],
  [/meta-externalagent|meta-externalfetcher|meta-webindexer|FacebookBot/i, "meta", "ai"],
  // Parallel's web agent: a headless browser that runs every page's scripts (Nov 18: 21,000 requests in 50 minutes,
  // 1,256 stock pages) and leaves no URL in its name, so it read as a visitor.
  [/ShapBot/i, "parallel", "ai"],
  // A small search engine with no "bot" in its name, so it read as a visitor (Dec 1: ~300 stock pages, some 8-9 s
  // renders). It shares the unlisted crawlers' allowance.
  [/ibou-search/i, "other", "ai"],
  // SEO tools and scrapers: nothing in it for the site. Bytespider is known to ignore robots.txt.
  [/Bytespider/i, "bytespider", "blocked"],
  [/MJ12bot/i, "mj12bot", "blocked"],
  [/Semrush/i, "semrush", "blocked"],
  [/Ahrefs/i, "ahrefs", "blocked"],
  [/DotBot/i, "dotbot", "blocked"],
  [/DataForSeoBot/i, "dataforseo", "blocked"],
  [/PetalBot/i, "petalbot", "blocked"],
  [/BLEXBot/i, "blexbot", "blocked"],
  [/serpstatbot/i, "serpstat", "blocked"],
  [/barkrowler/i, "barkrowler", "blocked"],
  // SE Ranking's backlink crawler (Dec 20: ~1,000 uncached calendar, follow and stock renders a day).
  [/SERanking/i, "seranking", "blocked"],
];

/** The SEO scrapers robots.txt shuts out, by their robots.txt names. */
export const BLOCKED_ROBOTS_NAMES = [
  "Bytespider",
  "MJ12bot",
  "SemrushBot",
  "AhrefsBot",
  // Ahrefs' site audit obeys its own User-agent group, not AhrefsBot's (Dec 21: 4,000 requests in two hours).
  "AhrefsSiteAudit",
  "DotBot",
  "DataForSeoBot",
  "PetalBot",
  "BLEXBot",
  "serpstatbot",
  "barkrowler",
  "SERankingBacklinksBot",
];

/** Which crawler sent this request, or null for a person (or a link preview). */
export function crawlerOf(userAgent: string | null | undefined): Crawler | null {
  const ua = userAgent ?? "";
  if (!ua || PERSON_FETCHERS.test(ua)) return null;
  for (const [pattern, family, kind] of KNOWN) {
    if (pattern.test(ua)) return { family, kind };
  }
  // Any other self-declared crawler: they name themselves (...bot, ...spider) and leave a URL. The URL check keeps
  // phones whose model name ends in "bot" (CUBOT) out; the name is looked for outside the URL ("/robot/site-audit"
  // is a path, not a name). They all share one allowance, so made-up names cannot buy more pages.
  if (/https?:\/\/|\+http|@/i.test(ua)) {
    const name = ua.replace(/\+?https?:\/\/[^\s;)]*/gi, " ");
    if (/[a-z0-9_.-]*(?:bot|spider|crawler)\b/i.test(name)) return { family: "other", kind: "ai" };
  }
  // Or, with no URL, as a "compatible;" product with a version (AzureAI-SearchBot/1.0): a phone's model name never is.
  if (/compatible;\s*[a-z0-9_.-]*(?:bot|spider|crawler)\//i.test(ua)) return { family: "other", kind: "ai" };
  return null;
}

/** Filter views with a page of their own (in the sitemap, or their own canonical address): a crawler may read these.
 * Kept in step with lib/seo/sitemap.ts and the canonicals in app/(app)/calendar and app/(app)/screener (tested). */
const SLUG = /^[a-z0-9-]{1,60}$/;
const LISTED_FILTER_VIEWS: Record<string, Record<string, (value: string) => boolean>> = {
  "/calendar": { type: (value) => ["earnings", "economic", "ipo", "dividend"].includes(value) },
  "/screener": { tab: (value) => value === "sectors", preset: (value) => SLUG.test(value), sector: (value) => SLUG.test(value) },
};

/** Query parameters that only say where a link was shared (or are the client router's own, _rsc): a page with
 * nothing else is the page itself. */
const TRACKING_PARAM = /^(utm_[a-z]+|ref|fbclid|gclid|msclkid|mc_cid|mc_eid|igshid|si|_rsc)$/i;

/** True when this address is a filter view a crawler should not fetch (robots.txt says the same). */
export function isFilterView(pathname: string, searchParams: URLSearchParams): boolean {
  const keys = Array.from(searchParams.keys()).filter((key) => !TRACKING_PARAM.test(key));
  if (keys.length === 0) return false;
  if (keys.length === 1) {
    const allowed = LISTED_FILTER_VIEWS[pathname]?.[keys[0]!];
    const values = searchParams.getAll(keys[0]!);
    if (allowed && values.length === 1 && allowed(values[0]!)) return false;
  }
  return true;
}

/** Files a crawler must always be able to read, whatever else happens: refusing robots.txt means "crawl anything". */
export function isCrawlerFile(pathname: string): boolean {
  return (
    pathname === "/robots.txt" ||
    pathname === "/sitemap.xml" ||
    pathname.startsWith("/sitemaps/") ||
    pathname === "/llms.txt" ||
    pathname === "/llms-full.txt" ||
    pathname === "/feed.xml" ||
    pathname === "/manifest.webmanifest" ||
    /^\/(icon|apple-icon|opengraph-image|twitter-image)/.test(pathname)
  );
}

/** Pages per second (and burst) per web instance; there are two instances. Each crawler family has its own
 * allowance, and the AI crawlers also share one between them, so together they stay under ~2 renders a second.
 * Dec 6: PerplexityBot took its whole burst at once twice (60 stock pages in a minute at 13:45, 20 of them in the
 * first seconds), stock pages took 6-11 s for everyone and ops health went red. AI bursts are now 5 per instance:
 * the opening spike halves, the steady 60 pages a minute per family stays. */
export const CRAWL_RATE = {
  search: { perSecond: 1, burst: 20 },
  ai: { perSecond: 0.5, burst: 5 },
  allAi: { perSecond: 1, burst: 8 },
} as const;

/** A family that needs less than its kind's allowance. YandexBot reads ~170 pages a day but takes them in bursts of
 * 20 stock pages per ten seconds, often at 21:25-21:50 UTC while the after-close jobs run: on Dec 15 21:50, 44 in 20
 * seconds took up to 31 s each and the home page did not answer for 15 s. It sends almost nobody here. */
const FAMILY_RATE: Partial<Record<string, { perSecond: number; burst: number }>> = {
  yandex: { perSecond: 0.25, burst: 4 },
};

/** Pages per second (and burst) this crawler gets from one web instance. */
export function crawlRate(crawler: Crawler): { perSecond: number; burst: number } {
  if (crawler.kind === "blocked") return { perSecond: 0, burst: 0 };
  return FAMILY_RATE[crawler.family] ?? CRAWL_RATE[crawler.kind];
}

/** Visitor addresses only (visitorBuckets), see KNOWN_AFTER_PAGES. pages: same-origin page loads let through on this
 * instance, capped at KNOWN_AFTER_PAGES; any other page load let through sets it there at once. refusedAt: when a
 * shared bucket first told this address the site is busy. */
type Bucket = { tokens: number; at: number; pages?: number; refusedAt?: number };
/** Keys are the known families, "other" and "ai:all": a short, fixed list. */
const buckets = new Map<string, Bucket>();

function refill(store: Map<string, Bucket>, key: string, rate: { perSecond: number; burst: number }, now: number): Bucket {
  const bucket = store.get(key) ?? { tokens: rate.burst, at: now };
  bucket.tokens = Math.min(rate.burst, bucket.tokens + (Math.max(0, now - bucket.at) / 1000) * rate.perSecond);
  bucket.at = Math.max(bucket.at, now);
  store.set(key, bucket);
  return bucket;
}

/** Takes one page from this family's allowance (and, for AI crawlers, the shared one); false when it is spent. */
export function takeCrawlToken(crawler: Crawler, now: number = Date.now(), store: Map<string, Bucket> = buckets): boolean {
  if (crawler.kind === "blocked") return false;
  const own = refill(store, crawler.family, crawlRate(crawler), now);
  const shared = crawler.kind === "ai" ? refill(store, "ai:all", CRAWL_RATE.allAi, now) : null;
  if (own.tokens < 1 || (shared && shared.tokens < 1)) return false;
  own.tokens -= 1;
  if (shared) shared.tokens -= 1;
  return true;
}

/** Page loads per second (and burst) per visitor address per web instance, for visitors who are not signed in and do
 * not call themselves crawlers. Nov 15-16: two scrapers with plain Chrome user agents (from Hong Kong and Korea) took
 * ~27,000 uncached pages a day, up to 100 a minute each, walking every screener, news and calendar filter. A person
 * reading pages stays far under this; the client router's own requests (a tab, a sort, a prefetch) are not counted. */
export const VISITOR_RATE = { perSecond: 0.25, burst: 30 } as const;
/** Anyone with a session cookie: middleware cannot verify the cookie, only its shape (looksLikeSession), so a made-up
 * one buys a bigger allowance, not an unlimited one. */
export const SIGNED_IN_RATE = { perSecond: 1, burst: 120 } as const;
/** Page loads per second (and burst) per web instance shared by every signed-out visitor whose client hints carry the
 * wrong GREASE brand for their Chromium version (hasForgedGrease). A proxy fleet sends each page from a new address, so
 * no address bucket fills: Nov 27 08:13, ~280 page loads in two minutes this way. Outside bursts such page loads come
 * a few dozen an hour across both instances, far under 720 an hour each, so a stray visitor with odd hints never meets
 * this. */
export const FORGED_HINTS_RATE = { perSecond: 0.2, burst: 20 } as const;
const FORGED_HINTS_KEY = "forged-hints";
/** The same for page loads that say Chrome and send none of Chrome's own headers (lacksBrowserHeaders). On Dec 16 one
 * scraper was held to the per-address limit and still got ~1,800 pages an hour. The rest come ~80 an hour,
 * a few hundred in a burst, and mostly from other scrapers: a burst meets this limit too, which is the point. Both
 * instances together serve at most ~720 an hour of these. */
export const NO_BROWSER_HEADERS_RATE = { perSecond: 0.1, burst: 20 } as const;
const NO_BROWSER_HEADERS_KEY = "no-browser-headers";
/** The same for page loads the browser says another page of ours started (Sec-Fetch-Site: same-origin), counting
 * only an address this instance does not know yet (KNOWN_AFTER_PAGES), so one busy address cannot hold it empty for
 * everyone else. In the app a click is a client-router fetch, not a page load, so these are a link opened in a new tab, a hard navigation
 * after a deploy, a sign-out, the few plain links and reloads (the earnings and moves breadcrumbs, the wire's search
 * form, docs search, the screener's filter reload): 0-40 an hour across both instances. Dec 18 14:05: a proxy fleet (BR, ID, MY, PH addresses,
 * full Chrome headers, a Referer of /screener marked same-origin) asked for ~2,300 stock pages in seven minutes, one
 * or two from each address; every one was an uncached render, both instances ran out of heap four times between 14:05
 * and 14:09 and pages failed or took ~18 s until 14:25. */
export const SAME_ORIGIN_RATE = { perSecond: 0.1, burst: 30 } as const;
const SAME_ORIGIN_KEY = "same-origin";
/** When an instance knows an address, so its same-origin page loads and typed list filters stop drawing on the shared
 * buckets above and below: after a landing let through (a page load not marked same-origin: typed, a bookmark, a
 * search result or other site, or a browser that sends no Sec-Fetch-Site), after this many same-origin ones, or when
 * it comes back BUSY_RETRY_MS or more after being told the site is busy. Until Dec 31 any page load made an address
 * known, even one the shared bucket had just refused, so a fleet sending two page loads per address got its second
 * one past SAME_ORIGIN_RATE: Dec 29 03:20 (~113 rendered in 30 s) and Dec 31 06:35, when ~750 /screener-referred
 * stock pages in a minute put ~180 renders on the two instances within 3 s, every page took up to 18 s and
 * ops-health mailed a red. Counting a few same-origin loads lets a reader whose landing never reached this instance
 * (Varnish alternates them, and a cached page never reaches either) open tabs from the screener without holding the
 * bucket empty. A fleet whose first load per address is a landing still gets known at once: not this check's job. */
export const KNOWN_AFTER_PAGES = 3;
/** A person told the site is busy reloads after Retry-After (30 s) and gets in, at most once per address before it
 * is known, so a fleet holding the bucket empty does not lock them out for as long as it runs. The fleets so far
 * sent their one or two page loads per address within seconds. */
export const BUSY_RETRY_MS = 20_000;
/** Every signed-out page load on one instance, whatever it looks like: the backstop for a fleet with a tell none of
 * the buckets above knows. Normal is ~6 page loads a minute across both instances (p99 45); the box held ~150 a
 * minute of uncached pages (Dec 18 22:25, another fleet) with only slow-probe warnings and fell over at 600-800. */
export const ANON_PAGE_RATE = { perSecond: 1, burst: 60 } as const;
const ANON_PAGE_KEY = "signed-out-pages";
/** The same for signed-out page loads of a filter view of the lists a scraper walks (/news, /calendar, /screener:
 * every ticker times every topic, day or sector), from an address this instance does not know yet, that no page started
 * and none referred (Sec-Fetch-Site none or no such header, and no Referer). Since Dec 21 a proxy fleet with a new
 * address and a new browser User-Agent nearly every request walks /news?ticker=X&topic=Y this way: 650 page loads on
 * Dec 21, 3,344 on Dec 27, up to 450 an hour, never a cookie, each an uncached render. People reach these views from
 * a page of ours or a search result, which is not in here; a typed or pasted one from someone new is (since Dec 31
 * also from an address whose only page loads were a tab or two from our pages), and while the fleet keeps this empty
 * (most of the day at Dec 27's pace) that person is told the site is busy until they retry (BUSY_RETRY_MS). Email links
 * (/email/..., /?try=) are on other pages, and link previews are exempt. */
export const DIRECT_FILTER_VIEW_RATE = { perSecond: 0.02, burst: 20 } as const;
const DIRECT_FILTER_VIEW_KEY = "direct-filter-views";
const WALKED_LISTS: ReadonlySet<string> = new Set(["/news", "/calendar", "/screener"]);
/** The buckets every address shares: never dropped to make room, or a flood of new addresses would refill them. */
const SHARED_KEYS: ReadonlySet<string> = new Set([
  FORGED_HINTS_KEY,
  NO_BROWSER_HEADERS_KEY,
  SAME_ORIGIN_KEY,
  ANON_PAGE_KEY,
  DIRECT_FILTER_VIEW_KEY,
]);
/** Addresses remembered per instance; past this, idle (refilled) ones are dropped first, then the oldest. */
export const VISITOR_KEYS_MAX = 5000;
const visitorBuckets = new Map<string, Bucket>();

function expandIpv6(ip: string): string[] | null {
  const halves = ip.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const missing = 8 - head.length - tail.length;
  if (halves.length === 1 ? missing !== 0 : missing < 1) return null;
  const groups = [...head, ...Array<string>(halves.length === 2 ? missing : 0).fill("0"), ...tail];
  return groups.every((group) => /^[0-9a-f]{1,4}$/i.test(group)) ? groups : null;
}

/** The visitor's address as Cloudflare reports it (CF-Connecting-IP), or null when there is none: a request from this
 * box (deploy warm-up, a load test against Caddy) is never limited. Forms Cloudflare never sends (IPv4-mapped IPv6,
 * zone ids) also give null. IPv6 visitors are one network (/64), since one
 * device can rotate through its prefix. Never X-Forwarded-For: behind Cloudflare its first entry is Cloudflare's. */
export function visitorKey(cfConnectingIp: string | null | undefined): string | null {
  const ip = cfConnectingIp?.trim() ?? "";
  if (/^(\d{1,3})(\.\d{1,3}){3}$/.test(ip)) return ip;
  if (!ip.includes(":") || ip.length > 45) return null;
  const groups = expandIpv6(ip.toLowerCase());
  return groups ? `${groups.slice(0, 4).map((group) => group.replace(/^0+(?=.)/, "")).join(":")}::/64` : null;
}

function forgetIdleVisitors(store: Map<string, Bucket>, now: number): void {
  if (store.size < VISITOR_KEYS_MAX) return;
  const fullAfterMs =
    Math.max(
      SIGNED_IN_RATE.burst / SIGNED_IN_RATE.perSecond,
      VISITOR_RATE.burst / VISITOR_RATE.perSecond,
      FORGED_HINTS_RATE.burst / FORGED_HINTS_RATE.perSecond,
      NO_BROWSER_HEADERS_RATE.burst / NO_BROWSER_HEADERS_RATE.perSecond,
      SAME_ORIGIN_RATE.burst / SAME_ORIGIN_RATE.perSecond,
      ANON_PAGE_RATE.burst / ANON_PAGE_RATE.perSecond,
    ) * 1000;
  for (const [key, bucket] of store) if (!SHARED_KEYS.has(key) && now - bucket.at >= fullAfterMs) store.delete(key);
  // Still full of busy addresses: drop the least recently seen (takeVisitorToken moves each address to the end).
  for (const key of store.keys()) {
    if (store.size < VISITOR_KEYS_MAX * 0.9) break;
    if (!SHARED_KEYS.has(key)) store.delete(key);
  }
}

/** Takes one page load from this visitor's allowance; false when it is spent. */
export function takeVisitorToken(
  key: string,
  now: number = Date.now(),
  store: Map<string, Bucket> = visitorBuckets,
  rate: { perSecond: number; burst: number } = VISITOR_RATE,
): boolean {
  const seen = store.get(key);
  if (seen) store.delete(key); // re-added below, so the Map's order is least recently seen first
  else forgetIdleVisitors(store, now);
  if (seen) store.set(key, seen);
  const bucket = refill(store, key, rate, now);
  if (bucket.tokens < 1) return false;
  bucket.tokens -= 1;
  return true;
}

export type CrawlerVerdict = { status: 403 | 429; reason: string } | null;

const TOO_FAST: CrawlerVerdict = { status: 429, reason: "Too many pages too fast; wait a few seconds and try again." };
/** For a refusal from a bucket every address shares: whoever meets it is most likely not the one who emptied it. */
const BUSY: CrawlerVerdict = { status: 429, reason: "The site is busy right now; try again in half a minute." };

/** Firebase session cookies are JWTs (app/api/auth/session/route.ts). Anything else in tikrr_session is not a session,
 * and must not buy the signed-in allowance or skip the shared buckets. */
export function looksLikeSession(value: string | null | undefined): boolean {
  return /^eyJ[\w-]+\.[\w-]+\.[\w-]+$/.test(value ?? "");
}

/** Public files the middleware also sees (images, fonts, the manifest): a page pulls several, so they are not page
 * loads. /stock/BRK.B is a page, so this goes by file type, not by any dot. */
const STATIC_FILE = /\.(png|jpe?g|gif|webp|avif|svg|ico|css|js|mjs|map|woff2?|ttf|otf|txt|xml|json|webmanifest|mp4|webm|pdf)$/i;

/** A visitor who is not a self-declared crawler. Only page loads count: never the client router's fetches. */
export type VisitorInput = {
  key: string | null;
  signedIn: boolean;
  routerRequest: boolean;
  referer?: string | null;
  secFetchSite?: string | null;
  /** The Sec-CH-UA client hint: a Chromium browser's real brands and versions. */
  secChUa?: string | null;
};

/** A page on the bare domain, which serves none: it redirects every address to www (backend/vps/web/Caddyfile.web),
 * and a browser following that redirect keeps the Referer it started with. A proxy-fleet scraper sends it all the same
 * (~300 page loads a day all week, never signed in; Nov 29 13:48, ~110 calendar and stock pages in five minutes from
 * BR/BD/PK/AR addresses that pushed p95 past 5 s). */
const APEX_REFERER = /^https?:\/\/stocksbrew\.online(?::\d+)?(?:[/?#]|$)/i;

/** True for a page load with a Referer a browser does not send by itself: an http(s) origin with no path
 * ("https://www.stocksbrew.online"; browsers end even an origin-only Referer in "/"), on a navigation the browser says
 * no page started (Sec-Fetch-Site "none", or no such header). Nov 21 19:10: a scraper on residential proxies (a
 * different address and country nearly every request, so no per-address bucket filled) sent 387 page loads in the hour,
 * 377 of them in two minutes, all this way; both web instances stalled and every page took 5-19 s. In-app browsers can
 * set a pathless Referer themselves (Facebook's Android app sends "http://m.facebook.com"), but those are marked
 * cross-site, so they pass. App links (android-app://...) are not http(s) and are left alone. Any Referer on the bare
 * domain is made up too, whatever Sec-Fetch-Site says (APEX_REFERER). */
export function isForgedReferer(referer: string | null | undefined, secFetchSite: string | null | undefined): boolean {
  const value = referer?.trim() ?? "";
  if (APEX_REFERER.test(value)) return true;
  const site = secFetchSite?.trim().toLowerCase() ?? "";
  if (site !== "" && site !== "none") return false;
  return /^https?:\/\/[^/?#\s]+$/i.test(value);
}

/** True for the client router's own fetches (navigation, prefetch, refresh). Next 13.5 strips RSC, Next-Router-*
 * and _rsc before middleware sees the request, so this goes by what is left: the router sends Next-Url on every
 * fetch, and a browser marks a fetch() as Sec-Fetch-Dest: empty. A page load is "document" (or has no such header,
 * from a non-browser client). A scraper could send these headers to skip the count; the two from Nov 15-16 did not. */
export function isRouterFetch(headers: Headers): boolean {
  if (headers.has("next-url")) return true;
  const dest = headers.get("sec-fetch-dest");
  return dest !== null && dest !== "document";
}

/** A navigation no page started (Sec-Fetch-Site "none", or no such header) that carries no Referer. */
function isDirectLoad(visitor: VisitorInput): boolean {
  const site = visitor.secFetchSite?.trim().toLowerCase() ?? "";
  return (site === "" || site === "none") && !visitor.referer?.trim();
}

/** What to do with this request: null lets it through. */
export function crawlerVerdict(
  input: { userAgent: string | null; pathname: string; searchParams: URLSearchParams; visitor?: VisitorInput },
  now: number = Date.now(),
  store: Map<string, Bucket> = buckets,
  visitorStore: Map<string, Bucket> = visitorBuckets,
): CrawlerVerdict {
  if (isCrawlerFile(input.pathname)) return null;
  const crawler = crawlerOf(input.userAgent);
  if (!crawler) {
    const visitor = input.visitor;
    if (!visitor || visitor.routerRequest || STATIC_FILE.test(input.pathname)) return null;
    if (isForgedReferer(visitor.referer, visitor.secFetchSite) || isForgedBrowser(input.userAgent, visitor.secChUa)) {
      return { status: 403, reason: "This request does not look like it came from a browser. Open https://www.stocksbrew.online/ directly." };
    }
    if (!visitor.key) return null;
    if (!visitor.signedIn && hasForgedGrease(visitor.secChUa) && !takeVisitorToken(FORGED_HINTS_KEY, now, visitorStore, FORGED_HINTS_RATE)) {
      return BUSY;
    }
    if (
      !visitor.signedIn &&
      !PERSON_FETCHERS.test(input.userAgent ?? "") &&
      lacksBrowserHeaders(input.userAgent, visitor.secFetchSite, visitor.secChUa) &&
      !takeVisitorToken(NO_BROWSER_HEADERS_KEY, now, visitorStore, NO_BROWSER_HEADERS_RATE)
    ) {
      return BUSY;
    }
    if (visitor.signedIn) return takeVisitorToken(`session ${visitor.key}`, now, visitorStore, SIGNED_IN_RATE) ? null : TOO_FAST;
    const before = visitorStore.get(visitor.key);
    const known =
      (before?.pages ?? 0) >= KNOWN_AFTER_PAGES || (before?.refusedAt !== undefined && now - before.refusedAt >= BUSY_RETRY_MS);
    if (!takeVisitorToken(visitor.key, now, visitorStore)) return TOO_FAST;
    const own = visitorStore.get(visitor.key);
    const busy = (): CrawlerVerdict => {
      if (own && own.refusedAt === undefined) own.refusedAt = now;
      return BUSY;
    };
    const sameOrigin = visitor.secFetchSite?.trim().toLowerCase() === "same-origin";
    if (
      !known &&
      sameOrigin &&
      !takeVisitorToken(SAME_ORIGIN_KEY, now, visitorStore, SAME_ORIGIN_RATE)
    ) {
      return busy();
    }
    if (
      !known &&
      WALKED_LISTS.has(input.pathname) &&
      !PERSON_FETCHERS.test(input.userAgent ?? "") &&
      isDirectLoad(visitor) &&
      isFilterView(input.pathname, input.searchParams) &&
      !takeVisitorToken(DIRECT_FILTER_VIEW_KEY, now, visitorStore, DIRECT_FILTER_VIEW_RATE)
    ) {
      return busy();
    }
    if (!takeVisitorToken(ANON_PAGE_KEY, now, visitorStore, ANON_PAGE_RATE)) return busy();
    // Only now, let through: a refused page load teaches the instance nothing about the address.
    if (own) {
      own.pages = sameOrigin && !known ? Math.min(KNOWN_AFTER_PAGES, (own.pages ?? 0) + 1) : KNOWN_AFTER_PAGES;
      delete own.refusedAt;
    }
    return null;
  }
  if (crawler.kind === "blocked") return { status: 403, reason: "This crawler is not allowed here (see /robots.txt)." };
  if (isFilterView(input.pathname, input.searchParams)) {
    return { status: 403, reason: "Filtered views are not for crawling (see /robots.txt); the pages in /sitemap.xml are." };
  }
  if (!takeCrawlToken(crawler, now, store)) return { status: 429, reason: "Too many requests; slow down." };
  return null;
}

/** Pages answer GET and HEAD only: the app has no Server Actions and every form posts to /api (which the middleware
 * does not see). Nov 23 01:46: a scanner POSTed form data to phpunit's eval-stdin.php under six prefixes; Next took
 * each for a Server Action, rendered the not-found page, failed to decode the body and answered 500 (24 of them), so
 * ops-health warned "Server errors" three runs in a row. Exploit probes (POST / with a made-up Next-Action) also land here. */
export function isPageMethod(method: string): boolean {
  return method === "GET" || method === "HEAD";
}
