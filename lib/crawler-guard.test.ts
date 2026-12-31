import { describe, expect, it } from "vitest";
import { GET as robotsTxt } from "@/app/robots.txt/route";
import { SITEMAP_FAMILIES } from "@/lib/seo/sitemap-families";
import {
  BLOCKED_ROBOTS_NAMES,
  CRAWL_RATE,
  DIRECT_FILTER_VIEW_RATE,
  crawlRate,
  FORGED_HINTS_RATE,
  ANON_PAGE_RATE,
  NO_BROWSER_HEADERS_RATE,
  SAME_ORIGIN_RATE,
  KNOWN_AFTER_PAGES,
  BUSY_RETRY_MS,
  SIGNED_IN_RATE,
  VISITOR_KEYS_MAX,
  VISITOR_RATE,
  crawlerOf,
  crawlerVerdict,
  isFilterView,
  isForgedReferer,
  isPageMethod,
  isRouterFetch,
  looksLikeSession,
  takeCrawlToken,
  takeVisitorToken,
  visitorKey,
} from "./crawler-guard";
import { CALENDAR_TYPES } from "./calendar-shared";

const GPTBOT = "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.4; +https://openai.com/gptbot)";
const PERPLEXITY = "Mozilla/5.0 (compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)";
const GOOGLEBOT = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";
const MJ12 = "Mozilla/5.0 (compatible; MJ12bot/v1.4.8; http://mj12bot.com/)";
const CHROME = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
const CUBOT_PHONE = "Mozilla/5.0 (Linux; Android 10; CUBOT_X30) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36";

const params = (query: string) => new URLSearchParams(query);
const verdict = (ua: string, url: string, now = 0, store = new Map()) => {
  const parsed = new URL(url, "https://www.stocksbrew.online");
  return crawlerVerdict({ userAgent: ua, pathname: parsed.pathname, searchParams: parsed.searchParams }, now, store);
};

describe("crawlerOf", () => {
  it("names the crawlers from the Nov 14 logs", () => {
    expect(crawlerOf(GPTBOT)).toEqual({ family: "gptbot", kind: "ai" });
    expect(crawlerOf(PERPLEXITY)).toEqual({ family: "perplexity", kind: "ai" });
    expect(crawlerOf(GOOGLEBOT)).toEqual({ family: "google", kind: "search" });
    expect(crawlerOf(MJ12)).toEqual({ family: "mj12bot", kind: "blocked" });
  });

  it("leaves people, link previews and fetches a person asked for alone", () => {
    expect(crawlerOf(CHROME)).toBeNull();
    expect(crawlerOf(CUBOT_PHONE)).toBeNull();
    expect(crawlerOf("Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)")).toBeNull();
    expect(crawlerOf("Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot")).toBeNull();
    expect(crawlerOf("Twitterbot/1.0")).toBeNull();
    expect(crawlerOf(null)).toBeNull();
    expect(crawlerOf("")).toBeNull();
  });

  it("puts every unknown self-declared bot in one slow family, named from outside its URL", () => {
    expect(crawlerOf("Mozilla/5.0 (compatible; NewThingBot/2.0; +https://example.com/info)")).toEqual({ family: "other", kind: "ai" });
    expect(crawlerOf("Mozilla/5.0 (compatible; Something/1.0; +https://example.com/bot.html)")).toBeNull();
    expect(crawlerOf("Mozilla/5.0 (compatible; AhrefsSiteAudit/6.1; +http://ahrefs.com/robot/site-audit)")?.kind).toBe("blocked");
    expect(crawlerOf("Mozilla/5.0 (compatible; SERankingBacklinksBot/1.0; +https://seranking.com/backlinks-crawler)")).toEqual({ family: "seranking", kind: "blocked" });
  });

  it("names the crawlers from the Nov 18 logs that leave no URL", () => {
    expect(crawlerOf("Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ShapBot/0.1.0")).toEqual({ family: "parallel", kind: "ai" });
    expect(crawlerOf("Lightpanda/1.0 ShapBot/0.1.0")).toEqual({ family: "parallel", kind: "ai" });
    expect(
      crawlerOf(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36 (compatible; meta-webindexer/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler))",
      ),
    ).toEqual({ family: "meta", kind: "ai" });
    expect(crawlerOf("Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; AzureAI-SearchBot/1.0;")).toEqual({ family: "other", kind: "ai" });
    expect(crawlerOf("Mozilla/5.0 (compatible; ibou-search/2.0; +https://ibou.com/crawlers.html)")).toEqual({ family: "other", kind: "ai" });
    // Still people: an old Internet Explorer and a phone whose model name ends in "bot".
    expect(crawlerOf("Mozilla/5.0 (compatible; MSIE 10.0; Windows NT 6.1; Trident/6.0)")).toBeNull();
    expect(crawlerOf("Mozilla/5.0 (Linux; Android 9; CUBOT/X19) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36")).toBeNull();
  });

  it("lists the sitemap index and every family file in robots.txt", async () => {
    const body = await (await robotsTxt()).text();
    expect(body).toContain("Sitemap: https://www.stocksbrew.online/sitemap.xml\n");
    for (const family of SITEMAP_FAMILIES) expect(body).toContain(`Sitemap: https://www.stocksbrew.online/sitemaps/${family}.xml\n`);
  });

  it("blocks in middleware every scraper robots.txt shuts out", () => {
    for (const name of BLOCKED_ROBOTS_NAMES) {
      expect(crawlerOf(`Mozilla/5.0 (compatible; ${name}/1.0; +https://example.com/)`)?.kind, name).toBe("blocked");
    }
  });
});

describe("isFilterView", () => {
  it("is any query beyond sharing tags and the calendar types the sitemap lists", () => {
    expect(isFilterView("/news", params("ticker=NU&topic=product"))).toBe(true);
    expect(isFilterView("/calendar", params("day=2030-07-18&type=economic&view=list"))).toBe(true);
    expect(isFilterView("/calendar", params("type=ipo&w=2026-11-17"))).toBe(true);
    expect(isFilterView("/calendar", params("type=earnings"))).toBe(false);
    expect(isFilterView("/calendar", params("type=bogus"))).toBe(true);
    expect(isFilterView("/stock/NVDA", params(""))).toBe(false);
    expect(isFilterView("/stock/NVDA", params("utm_source=x&ref=share"))).toBe(false);
    expect(isFilterView("/calendar", params("type=earnings&utm_source=x"))).toBe(false);
    expect(isFilterView("/calendar", params("type=earnings&type=ipo"))).toBe(true);
    expect(isFilterView("/stock/NVDA", params("_rsc=abc&tab=news"))).toBe(true);
  });

  it("lets crawlers read every filter view with a page of its own: the sitemap's and the screener's canonicals", () => {
    for (const type of CALENDAR_TYPES) expect(isFilterView("/calendar", params(`type=${type.id}`)), type.id).toBe(false);
    expect(isFilterView("/screener", params("tab=sectors"))).toBe(false);
    expect(isFilterView("/screener", params("preset=dividend-growers"))).toBe(false);
    expect(isFilterView("/screener", params("sector=technology"))).toBe(false);
    expect(isFilterView("/screener", params("sector=technology&sort=pe"))).toBe(true);
    expect(isFilterView("/screener", params("tab=movers"))).toBe(true);
  });
});

describe("takeCrawlToken", () => {
  it("allows a burst, then refills at the family's rate", () => {
    const store = new Map();
    const gpt = { family: "gptbot", kind: "ai" as const };
    for (let i = 0; i < CRAWL_RATE.ai.burst; i += 1) expect(takeCrawlToken(gpt, 0, store)).toBe(true);
    expect(takeCrawlToken(gpt, 0, store)).toBe(false);
    // 0.5 a second: one more page after two seconds, not before.
    expect(takeCrawlToken(gpt, 1_000, store)).toBe(false);
    expect(takeCrawlToken(gpt, 3_000, store)).toBe(true);
    // Another family has its own allowance.
    expect(takeCrawlToken({ family: "claudebot", kind: "ai" }, 3_000, store)).toBe(true);
  });

  it("caps the AI crawlers together, not only one by one", () => {
    const store = new Map();
    let allowed = 0;
    for (const family of ["gptbot", "claudebot", "perplexity", "other"]) {
      for (let i = 0; i < 10; i += 1) if (takeCrawlToken({ family, kind: "ai" }, 0, store)) allowed += 1;
    }
    expect(allowed).toBe(CRAWL_RATE.allAi.burst);
    // Search engines keep their own allowance.
    expect(takeCrawlToken({ family: "google", kind: "search" }, 0, store)).toBe(true);
  });

  it("gives Yandex less than the other search engines", () => {
    const store = new Map();
    const yandex = crawlerOf("Mozilla/5.0 (compatible; YandexBot/3.0; +http://yandex.com/bots)")!;
    expect(yandex).toEqual({ family: "yandex", kind: "search" });
    // Its Dec 15 burst, 44 pages over 20 seconds, as one of the two instances saw it.
    let served = 0;
    for (let i = 0; i < 22; i += 1) if (takeCrawlToken(yandex, Math.round((i * 20_000) / 22), store)) served += 1;
    expect(served).toBe(8);
    // Its usual pace, a page every few minutes, is never refused.
    expect(takeCrawlToken(yandex, 200_000, store)).toBe(true);
    expect(crawlRate({ family: "google", kind: "search" })).toEqual(CRAWL_RATE.search);
  });

  it("never lets a clock step back add pages", () => {
    const store = new Map();
    const bot = { family: "x", kind: "ai" as const };
    for (let i = 0; i < 10; i += 1) takeCrawlToken(bot, 10_000, store);
    expect(takeCrawlToken(bot, 0, store)).toBe(false);
  });
});

describe("crawlerVerdict", () => {
  it("refuses the filter combinations GPTBot and PerplexityBot crawled", () => {
    expect(verdict(GPTBOT, "/news?ticker=NU&topic=product")?.status).toBe(403);
    expect(verdict(PERPLEXITY, "/calendar?day=2030-07-18&type=economic&view=list")?.status).toBe(403);
    expect(verdict(GOOGLEBOT, "/calendar?type=dividend")).toBeNull();
  });

  it("refuses SEO scrapers everywhere but robots.txt", () => {
    expect(verdict(MJ12, "/stock/AMD")?.status).toBe(403);
    expect(verdict(MJ12, "/robots.txt")).toBeNull();
  });

  it("rate-limits a crawler on real pages, never a person", () => {
    const store = new Map();
    const burst = CRAWL_RATE.ai.burst;
    const results = Array.from({ length: burst + 2 }, () => verdict(GPTBOT, "/stock/AMD", 0, store)?.status ?? 200);
    expect(results.slice(0, burst).every((status) => status === 200)).toBe(true);
    expect(results.slice(burst)).toEqual([429, 429]);
    expect(verdict(CHROME, "/news?ticker=NU&topic=product", 0, store)).toBeNull();
    // robots.txt and the sitemaps stay readable even when the allowance is spent.
    expect(verdict(GPTBOT, "/robots.txt", 0, store)).toBeNull();
    expect(verdict(GPTBOT, "/sitemaps/stocks.xml", 0, store)).toBeNull();
  });
});

describe("visitor page rate (scrapers that pass for a browser)", () => {
  const CHROME_152 = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36";
  const visit = (
    url: string,
    visitor: { key: string | null; signedIn?: boolean; routerRequest?: boolean; referer?: string | null; secFetchSite?: string | null; secChUa?: string | null },
    now: number,
    visitorStore: Map<string, { tokens: number; at: number }>,
    ua = CHROME_152,
  ) => {
    const parsed = new URL(url, "https://www.stocksbrew.online");
    return crawlerVerdict(
      {
        userAgent: ua,
        pathname: parsed.pathname,
        searchParams: parsed.searchParams,
        visitor: {
          key: visitor.key,
          signedIn: visitor.signedIn ?? false,
          routerRequest: visitor.routerRequest ?? false,
          referer: visitor.referer,
          secFetchSite: visitor.secFetchSite === undefined ? "none" : visitor.secFetchSite,
          secChUa: visitor.secChUa,
        },
      },
      now,
      new Map(),
      visitorStore,
    );
  };

  it("keys on CF-Connecting-IP only, IPv6 by its /64", () => {
    expect(visitorKey("203.0.113.7")).toBe("203.0.113.7");
    expect(visitorKey(" 203.0.113.7 ")).toBe("203.0.113.7");
    expect(visitorKey("2001:db8:0:12::1")).toBe("2001:db8:0:12::/64");
    expect(visitorKey("2001:0db8:0000:0012:abcd:ef01:2345:6789")).toBe("2001:db8:0:12::/64");
    expect(visitorKey("::1")).toBe("0:0:0:0::/64");
    expect(visitorKey(null)).toBeNull();
    expect(visitorKey("")).toBeNull();
    expect(visitorKey("not-an-ip")).toBeNull();
    expect(visitorKey("1:2:3")).toBeNull();
    expect(visitorKey("1::2::3")).toBeNull();
  });

  it("lets a burst through, then 429s a scraper at 100 pages a minute, and refills", () => {
    const store = new Map();
    // From a search result, so only this address's own allowance counts (no DIRECT_FILTER_VIEW_RATE).
    const fromSearch = { key: "198.51.100.1", referer: "https://www.google.com/", secFetchSite: "cross-site" };
    const statuses = Array.from({ length: 100 }, (_, i) => visit(`/screener?n=${i}&sector=technology`, fromSearch, i * 600, store)?.status ?? 200);
    const served = statuses.filter((status) => status === 200).length;
    // 30 at once, plus 0.25 a second over the minute: 44 of 100.
    expect(served).toBe(VISITOR_RATE.burst + Math.floor((99 * 0.6) * VISITOR_RATE.perSecond));
    expect(statuses.at(-1)).toBe(429);
    // Another address has its own allowance; this one has a page again four seconds on.
    expect(visit("/stock/NVDA", { key: "198.51.100.2" }, 60_000, store)).toBeNull();
    expect(visit("/stock/NVDA", { key: "198.51.100.1" }, 59_400 + 4_000, store)).toBeNull();
  });

  it("tells the client router's fetches from page loads by the headers Next 13.5 leaves for middleware", () => {
    // Next strips RSC, Next-Router-* and _rsc before middleware; Next-Url stays on every router fetch and prefetch.
    expect(isRouterFetch(new Headers({ "next-url": "/screener" }))).toBe(true);
    expect(isRouterFetch(new Headers({ "sec-fetch-dest": "empty" }))).toBe(true);
    expect(isRouterFetch(new Headers({ "sec-fetch-dest": "document", "sec-fetch-mode": "navigate" }))).toBe(false);
    // The scrapers sent no Sec-Fetch headers at all: a page load.
    expect(isRouterFetch(new Headers({ accept: "text/html" }))).toBe(false);
  });

  it("gives a session cookie a bigger allowance, not an unlimited one", () => {
    const store = new Map();
    const statuses = Array.from({ length: 200 }, () => visit("/stock/NVDA", { key: "198.51.100.5", signedIn: true }, 0, store)?.status ?? 200);
    expect(statuses.filter((status) => status === 200).length).toBe(SIGNED_IN_RATE.burst);
    // The signed-out allowance of the same address is its own.
    expect(visit("/stock/NVDA", { key: "198.51.100.5" }, 0, store)).toBeNull();
  });

  it("never counts client-router requests, requests from the box, static files or crawler files", () => {
    const store = new Map();
    for (let i = 0; i < 200; i++) {
      expect(visit("/stock/NVDA", { key: null }, 0, store)).toBeNull();
      expect(visit("/robots.txt", { key: "198.51.100.3" }, 0, store)).toBeNull();
      expect(visit("/founder.jpg", { key: "198.51.100.3" }, 0, store)).toBeNull();
      expect(visit("/fonts/inter.woff2", { key: "198.51.100.3" }, 0, store)).toBeNull();
    }
    expect(store.size).toBe(0);
    // A ticker with a dot is a page.
    expect(visit("/stock/BRK.B", { key: "198.51.100.3" }, 0, store)).toBeNull();
    expect([...store.keys()]).toEqual(["198.51.100.3", "signed-out-pages"]);
  });

  it("refuses page loads with a made-up Referer (an origin with no path) that no link started", () => {
    // Nov 21 19:10: 377 page loads in two minutes, each from a different address, all sent this way.
    expect(isForgedReferer("https://www.stocksbrew.online", "none")).toBe(true);
    expect(isForgedReferer("http://stocksbrew.online", null)).toBe(true);
    expect(isForgedReferer(" HTTPS://www.stocksbrew.online:443 ", "None")).toBe(true);
    expect(isForgedReferer("https://[::1]:8080", undefined)).toBe(true);
    // What browsers send: a whole URL, so at least "/".
    expect(isForgedReferer("https://www.stocksbrew.online/", "none")).toBe(false);
    expect(isForgedReferer("https://www.google.com/", null)).toBe(false);
    expect(isForgedReferer("https://www.stocksbrew.online/stock/NVDA?tab=news", "none")).toBe(false);
    expect(isForgedReferer("https://x.com?", "none")).toBe(false);
    expect(isForgedReferer("https://a.com, https://b.com", "none")).toBe(false);
    expect(isForgedReferer("android-app://com.google.android.gm", null)).toBe(false);
    expect(isForgedReferer(null, "none")).toBe(false);
    expect(isForgedReferer("", null)).toBe(false);
    // Facebook's Android app sets "http://m.facebook.com" itself; the navigation is marked cross-site.
    expect(isForgedReferer("http://m.facebook.com", "cross-site")).toBe(false);
    expect(isForgedReferer("https://chatgpt.com", "cross-site")).toBe(false);
    expect(isForgedReferer("https://www.stocksbrew.online", "same-origin")).toBe(false);
    // The bare domain only redirects, so no page there can be the Referer (Nov 29 13:48 proxy fleet).
    expect(isForgedReferer("https://stocksbrew.online/calendar", "none")).toBe(true);
    expect(isForgedReferer("https://stocksbrew.online/docs/compare/spy-vs-qqq", null)).toBe(true);
    expect(isForgedReferer("http://STOCKSBREW.online/filings", "same-site")).toBe(true);
    expect(isForgedReferer("https://stocksbrew.online/", "cross-site")).toBe(true);
    expect(isForgedReferer("https://stocksbrew.online:443?x=1", "same-origin")).toBe(true);
    expect(isForgedReferer("https://stocksbrew.online.evil.com/", "cross-site")).toBe(false);
    expect(isForgedReferer("https://notstocksbrew.online/", "cross-site")).toBe(false);
    expect(isForgedReferer("https://www.stocksbrew.online/calendar", "same-origin")).toBe(false);

    const store = new Map();
    const forged = { referer: "https://www.stocksbrew.online", secFetchSite: "none" };
    expect(visit("/stock/IBM", { key: "198.51.100.6", ...forged }, 0, store)?.status).toBe(403);
    // Refused before the address is counted, and even with no address or a session cookie.
    expect(store.size).toBe(0);
    expect(visit("/stock/IBM", { key: null, ...forged }, 0, store)?.status).toBe(403);
    expect(visit("/stock/IBM", { key: "198.51.100.6", signedIn: true, ...forged }, 0, store)?.status).toBe(403);
    // A real Referer, a cross-site app link, a router fetch or a static file goes on as before.
    expect(visit("/stock/IBM", { key: "198.51.100.6", referer: "https://www.stocksbrew.online/", secFetchSite: "none" }, 0, store)).toBeNull();
    expect(visit("/?fbclid=x", { key: "198.51.100.8", referer: "http://m.facebook.com", secFetchSite: "cross-site" }, 0, store)).toBeNull();
    expect(visit("/stock/IBM", { key: "198.51.100.6", routerRequest: true, ...forged }, 0, store)).toBeNull();
    expect(visit("/founder.jpg", { key: "198.51.100.6", ...forged }, 0, store)).toBeNull();
    expect(visit("/robots.txt", { key: "198.51.100.6", ...forged }, 0, store)).toBeNull();
    // Crawlers that send one (DuckDuckBot, GPTBot) keep their own rules.
    const duck = "DuckDuckBot/1.1; (+http://duckduckgo.com/duckduckbot.html)";
    expect(visit("/stock/IBM", { key: "198.51.100.7", referer: "http://www.stocksbrew.online" }, 0, store, duck)).toBeNull();
  });

  it("refuses page loads from a forged browser: hints that contradict the User-Agent, or Lightpanda", () => {
    // Nov 22: ~200 page loads an hour on /news and /calendar/earnings/*, each claiming an old Chrome or Firefox
    // while the browser's own hints said Chrome 146.
    const hints146 = '"Chromium";v="146", "Not-A.Brand";v="24", "Google Chrome";v="146"';
    const oldChrome = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36";
    const firefox = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:121.0) Gecko/20100101 Firefox/121.0";
    const chrome146 = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36";
    const store = new Map();
    expect(visit("/news", { key: "198.51.100.20", secChUa: hints146 }, 0, store, oldChrome)?.status).toBe(403);
    expect(visit("/news", { key: "198.51.100.21", secChUa: hints146 }, 0, store, firefox)?.status).toBe(403);
    expect(visit("/news", { key: null }, 0, store, "Lightpanda/1.0")?.status).toBe(403);
    expect(store.size).toBe(0);
    // The real thing passes, and so does a browser that sends no hints (Firefox, Safari) or a router fetch.
    expect(visit("/news", { key: "198.51.100.22", secChUa: hints146 }, 0, store, chrome146)).toBeNull();
    expect(visit("/news", { key: "198.51.100.23" }, 0, store, firefox)).toBeNull();
    expect(visit("/news", { key: "198.51.100.20", routerRequest: true, secChUa: hints146 }, 0, store, oldChrome)).toBeNull();
    // Parallel's agent names itself and keeps its crawler rules.
    expect(visit("/news", { key: "198.51.100.24" }, 0, store, "Lightpanda/1.0 ShapBot/0.1.0")).toBeNull();
  });

  it("gives page loads with a forged GREASE brand one shared bucket, whatever the address", () => {
    // Nov 27 08:13: ~280 page loads in two minutes, a new address nearly every time, all with Chrome 116's brand.
    const chrome154 = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/154.0.0.0 Safari/537.36";
    const forged = '"Google Chrome";v="154", "Chromium";v="154", "Not)A;Brand";v="24"';
    const real = '"Chromium";v="154", "Not A(Brand";v="99", "Google Chrome";v="154"';
    const store = new Map<string, { tokens: number; at: number }>();
    for (let i = 0; i < FORGED_HINTS_RATE.burst; i++) {
      expect(visit(`/stock/T${i}`, { key: `203.0.113.${i}`, secChUa: forged }, 0, store, chrome154)).toBeNull();
    }
    expect(visit("/stock/IBM", { key: "198.51.100.40", secChUa: forged }, 0, store, chrome154)?.status).toBe(429);
    // Real hints, a signed-in visitor, a router fetch and a load from this box are not in that bucket.
    expect(visit("/stock/IBM", { key: "198.51.100.41", secChUa: real }, 0, store, chrome154)).toBeNull();
    expect(visit("/stock/IBM", { key: "198.51.100.42", signedIn: true, secChUa: forged }, 0, store, chrome154)).toBeNull();
    expect(visit("/stock/IBM", { key: "198.51.100.43", routerRequest: true, secChUa: forged }, 0, store, chrome154)).toBeNull();
    expect(visit("/stock/IBM", { key: null, secChUa: forged }, 0, store, chrome154)).toBeNull();
    // It refills like any bucket.
    const refill = Math.ceil(1000 / FORGED_HINTS_RATE.perSecond);
    expect(visit("/stock/IBM", { key: "198.51.100.44", secChUa: forged }, refill, store, chrome154)).toBeNull();
    expect(visit("/stock/IBM", { key: "198.51.100.45", secChUa: forged }, refill, store, chrome154)?.status).toBe(429);
  });

  it("gives page loads that say Chrome without Chrome's own headers one shared bucket, whatever the address", () => {
    // Dec 16 08:00-13:00: "Chrome/131.0.0.0" with only Accept headers, ~1,800 pages an hour.
    const bare = { secFetchSite: null, secChUa: null };
    const store = new Map();
    for (let i = 0; i < NO_BROWSER_HEADERS_RATE.burst; i++) {
      expect(visit(`/news?ticker=T${i}`, { key: `203.0.113.${i}`, ...bare }, 0, store)).toBeNull();
    }
    expect(visit("/news?ticker=IBM", { key: "198.51.100.50", ...bare }, 0, store)?.status).toBe(429);
    // Any of Chrome's headers, a session, a router fetch, a load from this box, or Firefox and Safari: not in it.
    const safari = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";
    expect(visit("/news", { key: "198.51.100.51", secFetchSite: "none", secChUa: null }, 0, store)).toBeNull();
    expect(visit("/news", { key: "198.51.100.52", ...bare, signedIn: true }, 0, store)).toBeNull();
    expect(visit("/news", { key: "198.51.100.53", ...bare, routerRequest: true }, 0, store)).toBeNull();
    expect(visit("/news", { key: null, ...bare }, 0, store)).toBeNull();
    expect(visit("/news", { key: "198.51.100.54", ...bare }, 0, store, safari)).toBeNull();
    // A fetch someone asked for, even when it puts Chrome in its name.
    const chatgptUser = "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36; compatible; ChatGPT-User/1.0; +https://openai.com/bot";
    expect(visit("/news", { key: "198.51.100.57", ...bare }, 0, store, chatgptUser)).toBeNull();
    // It refills like any bucket.
    const refill = Math.ceil(1000 / NO_BROWSER_HEADERS_RATE.perSecond);
    expect(visit("/news", { key: "198.51.100.55", ...bare }, refill, store)).toBeNull();
    expect(visit("/news", { key: "198.51.100.56", ...bare }, refill, store)?.status).toBe(429);
  });

  it("gives signed-out page loads another page of ours started one shared bucket, whatever the address", () => {
    // Dec 18 14:05: a proxy fleet with full Chrome headers, a Referer of /screener and Sec-Fetch-Site: same-origin.
    const store = new Map<string, { tokens: number; at: number }>();
    const fleet = { referer: "https://www.stocksbrew.online/screener", secFetchSite: "same-origin" };
    for (let i = 0; i < SAME_ORIGIN_RATE.burst; i++) {
      expect(visit(`/stock/T${i}`, { key: `203.0.113.${i}`, ...fleet }, 0, store)).toBeNull();
    }
    expect(visit("/stock/IBM", { key: "198.51.100.60", ...fleet }, 0, store)?.status).toBe(429);
    // A typed address or a link from elsewhere, a session, a router fetch or a load from this box: not in it.
    expect(visit("/stock/IBM", { key: "198.51.100.61", secFetchSite: "none" }, 0, store)).toBeNull();
    expect(visit("/stock/IBM", { key: "198.51.100.62", referer: "https://www.google.com/", secFetchSite: "cross-site" }, 0, store)).toBeNull();
    expect(visit("/stock/IBM", { key: "198.51.100.63", ...fleet, signedIn: true }, 0, store)).toBeNull();
    expect(visit("/stock/IBM", { key: "198.51.100.64", ...fleet, routerRequest: true }, 0, store)).toBeNull();
    expect(visit("/stock/IBM", { key: null, ...fleet }, 0, store)).toBeNull();
    expect(visit("/stock/IBM", { key: "198.51.100.67", secFetchSite: " Same-Origin " }, 0, store)?.status).toBe(429);
    const refill = Math.ceil(1000 / SAME_ORIGIN_RATE.perSecond);
    expect(visit("/stock/IBM", { key: "198.51.100.65", ...fleet }, refill, store)).toBeNull();
    expect(visit("/stock/IBM", { key: "198.51.100.66", ...fleet }, refill, store)?.reason).toMatch(/busy/);
  });

  it("gives list filters typed in by an address the instance does not know yet one shared bucket, whatever the address", () => {
    // Dec 21-28: a proxy fleet walks /news?ticker=X&topic=Y as typed addresses (Sec-Fetch-Site none, no Referer).
    const store = new Map<string, { tokens: number; at: number }>();
    for (let i = 0; i < DIRECT_FILTER_VIEW_RATE.burst; i++) {
      expect(visit(`/news?ticker=T${i}&topic=product`, { key: `203.0.113.${i}` }, 0, store)).toBeNull();
    }
    const busy = visit("/news?ticker=NU&topic=mna", { key: "198.51.100.90" }, 0, store);
    expect(busy?.status).toBe(429);
    expect(busy?.reason).toMatch(/busy/);
    // A browser with no Sec-Fetch headers at all counts as typed too; so does a blank Referer.
    const firefox115 = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:115.0) Gecko/20100101 Firefox/115.0";
    expect(visit("/calendar?day=2030-07-18&view=list", { key: "198.51.100.91", secFetchSite: null, referer: " " }, 0, store, firefox115)?.status).toBe(429);
    expect(visit("/screener?sector=energy&sort=pe", { key: "198.51.100.101", secFetchSite: " NONE " }, 0, store)?.status).toBe(429);
    // A list without filters, a listed view, other pages with a query (email links, the brief's ?try=), a click from
    // our own page or a search result, a link preview, a session, a router fetch or a load from this box: not in it.
    expect(visit("/news", { key: "198.51.100.92" }, 0, store)).toBeNull();
    expect(visit("/calendar?type=ipo", { key: "198.51.100.93" }, 0, store)).toBeNull();
    expect(visit("/news?utm_source=x", { key: "198.51.100.94" }, 0, store)).toBeNull();
    expect(visit("/email/confirm?s=abc&t=def", { key: "198.51.100.102" }, 0, store)).toBeNull();
    expect(visit("/?try=AAPL,NVDA&utm_source=brief", { key: "198.51.100.103" }, 0, store)).toBeNull();
    expect(visit("/backtest?t=NU", { key: "198.51.100.104" }, 0, store)).toBeNull();
    expect(visit("/news?ticker=NU&topic=mna", { key: "198.51.100.95", referer: "https://www.google.com/", secFetchSite: "cross-site" }, 0, store)).toBeNull();
    expect(visit("/news?ticker=NU&topic=mna", { key: "198.51.100.96", referer: "https://www.stocksbrew.online/news?ticker=NU", secFetchSite: "same-origin" }, 0, store)).toBeNull();
    const slackbot = "Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)";
    expect(visit("/news?ticker=NU&topic=mna", { key: "198.51.100.105", secFetchSite: null }, 0, store, slackbot)).toBeNull();
    expect(visit("/news?ticker=NU&topic=mna", { key: "198.51.100.97", signedIn: true }, 0, store)).toBeNull();
    expect(visit("/news?ticker=NU&topic=mna", { key: "198.51.100.98", routerRequest: true }, 0, store)).toBeNull();
    expect(visit("/news?ticker=NU&topic=mna", { key: null }, 0, store)).toBeNull();
    // An address this instance has already seen (one instance only: the other keeps its own memory) is not in it.
    expect(visit("/news?ticker=NU&topic=mna", { key: "198.51.100.92" }, 0, store)).toBeNull();
    const refill = Math.ceil(1000 / DIRECT_FILTER_VIEW_RATE.perSecond);
    expect(visit("/news?ticker=NU&topic=mna", { key: "198.51.100.99" }, refill, store)).toBeNull();
    expect(visit("/news?ticker=NU&topic=mna", { key: "198.51.100.100" }, refill, store)?.status).toBe(429);
  });

  it("keeps a slow shared bucket through an address flood, however long it sat idle", () => {
    const store = new Map<string, { tokens: number; at: number }>();
    for (let i = 0; i < DIRECT_FILTER_VIEW_RATE.burst; i++) visit(`/news?ticker=T${i}&topic=product`, { key: `203.0.113.${i}` }, 0, store);
    // Ten minutes on: idle long enough for any address bucket to have refilled, not this one (it takes ~17).
    const later = 600_000;
    for (let i = 0; i < VISITOR_KEYS_MAX; i++) visit("/stock/IBM", { key: `10.${i >> 8}.${i & 255}.1`, signedIn: true }, later, store);
    expect(store.get("direct-filter-views")?.tokens).toBe(0);
    const left = Math.floor((later / 1000) * DIRECT_FILTER_VIEW_RATE.perSecond);
    const served = Array.from({ length: left + 5 }, (_, i) => visit(`/news?ticker=U${i}&topic=mna`, { key: `198.18.0.${i}` }, later, store)).filter((v) => v === null).length;
    expect(served).toBe(left);
  });

  it("counts only an address's first few page loads, so one reader cannot empty it for everyone", () => {
    const store = new Map<string, { tokens: number; at: number }>();
    const tab = { referer: "https://www.stocksbrew.online/screener", secFetchSite: "same-origin" };
    // One address opening a tab every 4 s (its own allowance) for ten minutes: only its first KNOWN_AFTER_PAGES count.
    for (let i = 0; i <= KNOWN_AFTER_PAGES; i++) expect(visit(`/stock/T${i}`, { key: "198.51.100.80", ...tab }, 0, store)).toBeNull();
    expect(store.get("same-origin")?.tokens).toBe(SAME_ORIGIN_RATE.burst - KNOWN_AFTER_PAGES);
    for (let i = 0; i < 150; i++) expect(visit(`/stock/T${i}`, { key: "198.51.100.80", ...tab }, i * 4_000, store)).toBeNull();
    expect(store.get("same-origin")?.tokens).toBe(SAME_ORIGIN_RATE.burst - KNOWN_AFTER_PAGES);
    expect(visit("/stock/IBM", { key: "198.51.100.81", ...tab }, 600_000, store)).toBeNull();
  });

  it("keeps an address new until a page load of its own is let through, so a refused one cannot come back as known", () => {
    // Dec 29 03:20 and Dec 31 06:35: a fleet sending one or two /screener-referred page loads per address.
    const store = new Map<string, { tokens: number; at: number }>();
    const fleet = { referer: "https://www.stocksbrew.online/screener", secFetchSite: "same-origin" };
    for (let i = 0; i < SAME_ORIGIN_RATE.burst; i++) expect(visit(`/stock/T${i}`, { key: `203.0.113.${i}`, ...fleet }, 0, store)).toBeNull();
    // Refused, and refused again on its second try: the first refusal did not make it known.
    expect(visit("/stock/IBM", { key: "198.51.100.70", ...fleet }, 0, store)?.status).toBe(429);
    expect(visit("/stock/MSFT", { key: "198.51.100.70", ...fleet }, 0, store)?.status).toBe(429);
    // One let through same-origin is not known yet either: its next one still draws on the empty bucket.
    expect(visit("/stock/MSFT", { key: "203.0.113.0", ...fleet }, 0, store)?.status).toBe(429);
    // An address that landed by itself (typed, bookmarked, from a search result) opens tabs freely at once.
    expect(visit("/", { key: "198.51.100.71", secFetchSite: "none" }, 0, store)).toBeNull();
    expect(visit("/stock/IBM", { key: "198.51.100.71", ...fleet }, 0, store)).toBeNull();
    expect(visit("/", { key: "198.51.100.72", referer: "https://www.google.com/", secFetchSite: "cross-site" }, 0, store)).toBeNull();
    expect(visit("/stock/IBM", { key: "198.51.100.72", ...fleet }, 0, store)).toBeNull();
    // So does one with KNOWN_AFTER_PAGES same-origin loads let through (its landing went to the other instance).
    const store2 = new Map<string, { tokens: number; at: number }>();
    for (let i = 0; i < KNOWN_AFTER_PAGES; i++) expect(visit(`/stock/T${i}`, { key: "198.51.100.73", ...fleet }, 0, store2)).toBeNull();
    expect(store2.get("same-origin")?.tokens).toBe(SAME_ORIGIN_RATE.burst - KNOWN_AFTER_PAGES);
    for (let i = 0; i < SAME_ORIGIN_RATE.burst - KNOWN_AFTER_PAGES; i++) visit(`/stock/U${i}`, { key: `203.0.115.${i}`, ...fleet }, 0, store2);
    expect(store2.get("same-origin")?.tokens).toBe(0);
    expect(visit("/stock/IBM", { key: "198.51.100.73", ...fleet }, 0, store2)).toBeNull();
    // A typed list filter from an address refused before still meets its bucket.
    const store3 = new Map<string, { tokens: number; at: number }>();
    for (let i = 0; i < DIRECT_FILTER_VIEW_RATE.burst; i++) visit(`/news?ticker=T${i}&topic=product`, { key: `203.0.113.${i}` }, 0, store3);
    expect(visit("/news?ticker=NU&topic=mna", { key: "198.51.100.74" }, 0, store3)?.status).toBe(429);
    expect(visit("/news?ticker=NU&topic=ipo", { key: "198.51.100.74" }, 0, store3)?.status).toBe(429);
    // A landing first, then a typed filter: known, not in the bucket.
    expect(visit("/", { key: "198.51.100.75" }, 0, store3)).toBeNull();
    expect(visit("/news?ticker=NU&topic=mna", { key: "198.51.100.75" }, 0, store3)).toBeNull();
  });

  it("lets a person told the site is busy in when they retry after a while, once", () => {
    const store = new Map<string, { tokens: number; at: number }>();
    const fleet = { referer: "https://www.stocksbrew.online/screener", secFetchSite: "same-origin" };
    for (let i = 0; i < SAME_ORIGIN_RATE.burst; i++) visit(`/stock/T${i}`, { key: `203.0.113.${i}` }, 0, store);
    for (let i = 0; i < SAME_ORIGIN_RATE.burst; i++) visit(`/stock/T${i}`, { key: `203.0.114.${i}`, ...fleet }, 0, store);
    expect(visit("/stock/IBM", { key: "198.51.100.76", ...fleet }, 0, store)?.status).toBe(429);
    // A quick reload, still refused (and that does not push the wait back) ...
    expect(visit("/stock/IBM", { key: "198.51.100.76", ...fleet }, 5_000, store)?.status).toBe(429);
    // ... the one after the wait gets in, and from then on the address is known, while the bucket stays empty.
    const back = BUSY_RETRY_MS;
    const drain = Math.ceil((back / 1000) * SAME_ORIGIN_RATE.perSecond) + 1;
    for (let i = 0; i < drain; i++) visit(`/stock/T${i}`, { key: `203.0.115.${i}`, ...fleet }, back, store);
    expect(visit("/stock/IBM", { key: "198.51.100.77", ...fleet }, back, store)?.status).toBe(429);
    expect(visit("/stock/IBM", { key: "198.51.100.76", ...fleet }, back, store)).toBeNull();
    expect(visit("/stock/MSFT", { key: "198.51.100.76", ...fleet }, back + 5_000, store)).toBeNull();
  });

  it("learns nothing about an address from a refusal or a session", () => {
    const store = new Map<string, { tokens: number; at: number; pages?: number }>();
    // Refused by the last shared bucket: a landing that did not get in is not a landing.
    for (let i = 0; i < ANON_PAGE_RATE.burst; i++) visit(`/stock/T${i}`, { key: `203.0.113.${i}` }, 0, store);
    expect(visit("/stock/IBM", { key: "198.51.100.78" }, 0, store)?.status).toBe(429);
    expect(store.get("198.51.100.78")?.pages).toBeUndefined();
    // Past its own allowance: neither.
    const store2 = new Map<string, { tokens: number; at: number; pages?: number }>([["198.51.100.83", { tokens: 0, at: 0 }]]);
    expect(visit("/stock/IBM", { key: "198.51.100.83" }, 0, store2)?.reason).toMatch(/too fast/i);
    expect(store2.get("198.51.100.83")?.pages).toBeUndefined();
    // A session never marks the bare address.
    visit("/stock/IBM", { key: "198.51.100.84", signedIn: true }, 0, store2);
    expect(store2.has("198.51.100.84")).toBe(false);
  });

  it("never drops a shared bucket to make room for new addresses", () => {
    const store = new Map<string, { tokens: number; at: number }>();
    const fleet = { referer: "https://www.stocksbrew.online/screener", secFetchSite: "same-origin" };
    for (let i = 0; i < SAME_ORIGIN_RATE.burst; i++) visit(`/stock/T${i}`, { key: `203.0.113.${i}` }, 0, store);
    for (let i = 0; i < SAME_ORIGIN_RATE.burst; i++) visit(`/stock/T${i}`, { key: `203.0.114.${i}`, ...fleet }, 0, store);
    for (let i = 0; i < VISITOR_KEYS_MAX; i++) visit("/stock/IBM", { key: `10.${i >> 8}.${i & 255}.1`, signedIn: true }, 0, store);
    expect(store.has("same-origin")).toBe(true);
    expect(store.has("signed-out-pages")).toBe(true);
    expect(visit("/stock/IBM", { key: "198.51.100.82", ...fleet }, 0, store)?.status).toBe(429);
  });

  it("takes only a Firebase-shaped session cookie for a session", () => {
    expect(looksLikeSession("eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJ4In0.c2ln-_x")).toBe(true);
    expect(looksLikeSession("x")).toBe(false);
    expect(looksLikeSession("")).toBe(false);
    expect(looksLikeSession(undefined)).toBe(false);
    expect(looksLikeSession("eyJ.a.b.c")).toBe(false);
  });

  it("caps every signed-out page load on an instance together, past every other bucket", () => {
    const store = new Map<string, { tokens: number; at: number }>();
    for (let i = 0; i < ANON_PAGE_RATE.burst; i++) {
      expect(visit(`/stock/T${i}`, { key: `203.0.${Math.floor(i / 200)}.${i % 200}` }, 0, store)).toBeNull();
    }
    const busy = visit("/stock/IBM", { key: "198.51.100.70" }, 0, store);
    expect(busy?.status).toBe(429);
    expect(busy?.reason).toMatch(/busy/);
    // Signed in, the client router, a load from this box (deploy warm-up, a load test against Caddy): never in it.
    expect(visit("/stock/IBM", { key: "198.51.100.71", signedIn: true }, 0, store)).toBeNull();
    expect(visit("/stock/IBM", { key: "198.51.100.72", routerRequest: true }, 0, store)).toBeNull();
    expect(visit("/stock/IBM", { key: null }, 0, store)).toBeNull();
    // An address over its own allowance is refused for that and leaves the shared bucket alone.
    const solo = new Map<string, { tokens: number; at: number }>();
    for (let i = 0; i < VISITOR_RATE.burst + 10; i++) visit(`/stock/T${i}`, { key: "198.51.100.73" }, 0, solo);
    expect(solo.get("signed-out-pages")?.tokens).toBe(ANON_PAGE_RATE.burst - VISITOR_RATE.burst);
    const refill = Math.ceil(1000 / ANON_PAGE_RATE.perSecond);
    expect(visit("/stock/IBM", { key: "198.51.100.74" }, refill, store)).toBeNull();
    expect(visit("/stock/IBM", { key: "198.51.100.75" }, refill, store)?.status).toBe(429);
  });

  it("leaves self-declared crawlers to their own rules", () => {
    const store = new Map();
    expect(visit("/news?ticker=NU", { key: "198.51.100.4" }, 0, store, GPTBOT)?.status).toBe(403);
    expect(store.size).toBe(0);
  });

  it("drops the least recently seen busy address, not the first one seen", () => {
    const store = new Map<string, { tokens: number; at: number }>();
    takeVisitorToken("early-and-busy", 0, store);
    for (let i = 1; i < VISITOR_KEYS_MAX; i++) takeVisitorToken(`other-${i}`, 0, store);
    takeVisitorToken("early-and-busy", 1, store);
    takeVisitorToken("newcomer", 2, store);
    expect(store.has("early-and-busy")).toBe(true);
    expect(store.has("other-1")).toBe(false);
  });

  it("keeps its memory bounded, dropping idle addresses first", () => {
    const store = new Map<string, { tokens: number; at: number }>();
    for (let i = 0; i < VISITOR_KEYS_MAX; i++) takeVisitorToken(`idle-${i}`, 0, store);
    takeVisitorToken("busy", 1_000_000, store);
    expect(store.size).toBe(1);
    for (let i = 0; i < VISITOR_KEYS_MAX * 2; i++) takeVisitorToken(`busy-${i}`, 1_000_000, store);
    expect(store.size).toBeLessThanOrEqual(VISITOR_KEYS_MAX);
  });
});

/** RFC 9309 matching, enough for this file: longest rule wins, Allow on a tie; `*` any run, `$` end. */
function robotsAllows(body: string, agent: string, url: string): boolean {
  const groups = body.split(/\n\s*\n/).map((block) => {
    const lines = block.split("\n").map((line) => line.trim()).filter((line) => line && !line.startsWith("#"));
    const agents = lines.filter((line) => /^user-agent:/i.test(line)).map((line) => line.split(":")[1]!.trim().toLowerCase());
    const rules = lines
      .filter((line) => /^(allow|disallow):/i.test(line))
      .map((line) => ({ allow: /^allow/i.test(line), path: line.slice(line.indexOf(":") + 1).trim() }));
    return { agents, rules };
  });
  const group = groups.find((entry) => entry.agents.includes(agent.toLowerCase())) ?? groups.find((entry) => entry.agents.includes("*"))!;
  let best: { allow: boolean; length: number } | null = null;
  for (const rule of group.rules) {
    const pattern = new RegExp(`^${rule.path.replace(/[.+?^{}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\\\$$/, "$")}`);
    if (!pattern.test(url)) continue;
    if (!best || rule.path.length > best.length || (rule.path.length === best.length && rule.allow)) best = { allow: rule.allow, length: rule.path.length };
  }
  return best?.allow ?? true;
}

describe("robots.txt", () => {
  it("keeps pages, listed views, the favicon and share images open, and filter views closed", async () => {
    const body = await robotsTxt().text();
    for (const agent of ["Googlebot", "GPTBot"]) {
      for (const url of ["/stock/NVDA", "/calendar?type=ipo", "/screener?tab=sectors", "/screener?sector=technology", "/icon.svg?abc123", "/api/og/stock/X?v=4&d=2026-11-13", "/calendar/earnings/NU", "/?ref=fazier", "/?utm_source=scrolllaunch&utm_medium=feed"]) {
        expect(robotsAllows(body, agent, url), `${agent} ${url}`).toBe(true);
      }
      for (const url of ["/news?ticker=NU&topic=product", "/calendar?day=2030-07-18&view=list", "/calendar?type=ipo&w=2026-11-17", "/screener?sector=communication-services&sort=price.desc", "/screener?preset=value&sort=symbol.asc", "/api/watchlist", "/admin"]) {
        expect(robotsAllows(body, agent, url), `${agent} ${url}`).toBe(false);
      }
    }
    expect(robotsAllows(body, "MJ12bot", "/stock/NVDA")).toBe(false);
  });
});

describe("isPageMethod", () => {
  it("lets pages be read and refuses posts to them", () => {
    expect(isPageMethod("GET")).toBe(true);
    expect(isPageMethod("HEAD")).toBe(true);
    for (const method of ["POST", "PUT", "PATCH", "DELETE", "OPTIONS"]) expect(isPageMethod(method)).toBe(false);
  });
});
