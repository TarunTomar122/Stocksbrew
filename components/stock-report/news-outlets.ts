/**
 * The News tab's rows: who wrote each story (the original outlet, not the feed that passed it on), a stable colour and
 * initials for its round mark, and one row per event when several outlets carry the same story. Pure.
 */

/** `logo`: the outlet's icon under /outlet-logos (scripts/fetch-outlet-logos.mjs), null for an outlet we have none for. */
export type Outlet = { name: string; initials: string; color: string; logo: string | null };

type Known = { name: string; initials: string; color: string; hosts?: string[]; aliases?: string[]; logo?: string };

/** Outlets we name and mark in their own colour. Colours are close to each brand's own, for a recognisable dot. */
const KNOWN: Known[] = [
  { name: "Zacks", initials: "Z", color: "#1f4e8c", hosts: ["zacks.com"] , logo: "zacks" },
  { name: "Simply Wall St", initials: "SW", color: "#0c1a2b", hosts: ["simplywall.st"], aliases: ["simply wall st.", "simply wall street"] , logo: "simply-wall-st" },
  { name: "Benzinga", initials: "B", color: "#0d6efd", hosts: ["benzinga.com"] , logo: "benzinga" },
  { name: "Motley Fool", initials: "MF", color: "#5b2a86", hosts: ["fool.com"], aliases: ["the motley fool", "fool"] , logo: "motley-fool" },
  { name: "Reuters", initials: "R", color: "#e36c0a", hosts: ["reuters.com"] , logo: "reuters" },
  { name: "Bloomberg", initials: "B", color: "#1a1a1a", hosts: ["bloomberg.com"] , logo: "bloomberg" },
  { name: "CNBC", initials: "C", color: "#005594", hosts: ["cnbc.com"] , logo: "cnbc" },
  { name: "MarketWatch", initials: "MW", color: "#3a7d2c", hosts: ["marketwatch.com"] , logo: "marketwatch" },
  { name: "Barron's", initials: "B", color: "#0b3a5e", hosts: ["barrons.com"], aliases: ["barrons"] , logo: "barrons" },
  { name: "WSJ", initials: "W", color: "#222222", hosts: ["wsj.com"], aliases: ["the wall street journal", "wall street journal"] , logo: "wsj" },
  { name: "Investor's Business Daily", initials: "IBD", color: "#00467f", hosts: ["investors.com"], aliases: ["investors business daily", "ibd"] , logo: "ibd" },
  { name: "TipRanks", initials: "T", color: "#2457d6", hosts: ["tipranks.com"] , logo: "tipranks" },
  { name: "GuruFocus", initials: "G", color: "#1f6fb2", hosts: ["gurufocus.com"] },
  { name: "Insider Monkey", initials: "IM", color: "#c0392b", hosts: ["insidermonkey.com"] , logo: "insider-monkey" },
  { name: "Seeking Alpha", initials: "SA", color: "#f26a21", hosts: ["seekingalpha.com"] , logo: "seeking-alpha" },
  { name: "Forbes", initials: "F", color: "#1a1a1a", hosts: ["forbes.com"] , logo: "forbes" },
  { name: "Business Insider", initials: "BI", color: "#1b5ead", hosts: ["businessinsider.com", "markets.businessinsider.com"], aliases: ["insider"] , logo: "business-insider" },
  { name: "Investopedia", initials: "I", color: "#2c6e49", hosts: ["investopedia.com"] , logo: "investopedia" },
  { name: "AP", initials: "AP", color: "#c8102e", hosts: ["apnews.com"], aliases: ["associated press", "the associated press"] , logo: "ap" },
  { name: "Fox Business", initials: "FB", color: "#003366", hosts: ["foxbusiness.com"] , logo: "fox-business" },
  { name: "TheStreet", initials: "TS", color: "#d32f2f", hosts: ["thestreet.com"], aliases: ["the street"] , logo: "thestreet" },
  { name: "Nasdaq", initials: "N", color: "#0996c7", hosts: ["nasdaq.com"] , logo: "nasdaq" },
  { name: "PR Newswire", initials: "PR", color: "#00649c", hosts: ["prnewswire.com"], aliases: ["prnewswire", "pr newswire"] , logo: "pr-newswire" },
  { name: "Business Wire", initials: "BW", color: "#4a4a8a", hosts: ["businesswire.com"], aliases: ["businesswire"] , logo: "business-wire" },
  { name: "GlobeNewswire", initials: "G", color: "#14639e", hosts: ["globenewswire.com"], aliases: ["globe newswire"] , logo: "globenewswire" },
  { name: "Accesswire", initials: "A", color: "#2e7d32", hosts: ["accesswire.com", "accessnewswire.com"], aliases: ["access newswire"] , logo: "accesswire" },
  { name: "MT Newswires", initials: "MT", color: "#334e68", hosts: ["mtnewswires.com"] , logo: "mt-newswires" },
  { name: "Financial Times", initials: "FT", color: "#f2dfce", hosts: ["ft.com"], aliases: ["ft", "the financial times"], logo: "financial-times" },
  { name: "The Information", initials: "TI", color: "#e8344e", hosts: ["theinformation.com"], logo: "the-information" },
  { name: "Axios", initials: "A", color: "#2b2b2b", hosts: ["axios.com"], logo: "axios" },
  { name: "CNN", initials: "CNN", color: "#cc0000", hosts: ["cnn.com"], aliases: ["cnn business"], logo: "cnn" },
  { name: "NYT", initials: "NYT", color: "#111111", hosts: ["nytimes.com"], aliases: ["the new york times", "new york times"], logo: "nyt" },
  { name: "24/7 Wall St", initials: "24", color: "#3c6e2f", hosts: ["247wallst.com"], aliases: ["24/7 wall st.", "247wallst"], logo: "247-wall-st" },
  { name: "Kiplinger", initials: "K", color: "#c8202f", hosts: ["kiplinger.com"], logo: "kiplinger" },
  { name: "Morningstar", initials: "M", color: "#e3120b", hosts: ["morningstar.com"], logo: "morningstar" },
  { name: "Investing.com", initials: "I", color: "#2a2a2a", hosts: ["investing.com"], aliases: ["investing"], logo: "investing-com" },
  { name: "Barchart", initials: "B", color: "#1d63a8", hosts: ["barchart.com"] },
  { name: "Trefis", initials: "T", color: "#555555", hosts: ["trefis.com"], logo: "trefis" },
  { name: "Stocktwits", initials: "S", color: "#1d9bf0", hosts: ["stocktwits.com"], logo: "stocktwits" },
  { name: "Yahoo Finance", initials: "Y", color: "#6001d2", hosts: ["finance.yahoo.com", "yahoo.com"], aliases: ["yahoo"] , logo: "yahoo-finance" },
];

/** Feeds that carry other outlets' stories: their name is only used when the original cannot be found. */
const SYNDICATORS = new Set(["yahoo finance", "yahoo", "msn", "msn money", "google news", "aol"]);

/**
 * Stories a syndicator carries without naming the writer, known by their house headlines. Only the ones that are
 * unmistakable: a guess here would put a wrong name on the row.
 */
const HOUSE_HEADLINES: Array<{ name: string; test: RegExp }> = [
  { name: "Zacks", test: /:\s*what you should know\s*$|\bshould you buy\?\s*$|^here's why .+ (?:fell|rose|dipped|climbed|gained|outpaced|lagged|declined|increased|decreased|moved)\b|\bearnings expected to grow\b|\b(?:surpasses|lags|tops|misses) q\d earnings\b|\bzacks\b/i },
  { name: "Simply Wall St", test: /\bfair value\b|\binvestment (?:case|narrative|story)\b|\binvestors (?:may|might) be (?:underestimating|overestimating)\b/i },
  { name: "MT Newswires", test: /^market chatter:/i },
];

/**
 * The same, by the excerpt a syndicated story carries: each house opens its stories its own way ("In the most recent
 * trading session, X closed at", Simply Wall St's "(NYSE:DAL)" exchange tag, Benzinga's "View more earnings on").
 */
const HOUSE_SUMMARIES: Array<{ name: string; test: RegExp }> = [
  { name: "Zacks", test: /\bzacks\b|^in the (?:closing of the )?(?:most )?recent trading (?:day|session)|\baverage brokerage recommendation \(ABR\)/i },
  { name: "Benzinga", test: /^view more earnings on\b|\bbenzinga\b/i },
  { name: "MT Newswires", test: /^\(updates? with\b|\bmt newswires\b/i },
  { name: "Motley Fool", test: /\bmotley fool\b/i },
  { name: "Insider Monkey", test: /\binsider monkey\b|\breleased its (?:first|second|third|fourth|q[1-4])[- ]quarter (?:\d{4} )?investor letter\b/i },
  { name: "GuruFocus", test: /\bgurufocus\b|\([A-Z.]{1,6}, Financial\)/ },
  { name: "TipRanks", test: /\btipranks\b/i },
  { name: "Investor's Business Daily", test: /\binvestor's business daily\b/i },
  { name: "Simply Wall St", test: /\bsimply wall st\b|\((?:NYSE|NasdaqGS|NasdaqGM|NasdaqCM|NYSEAMERICAN|NYSEArca):[A-Z.]{1,6}\)/i },
];

function norm(text: string): string {
  return text.toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, " ").trim();
}

function byName(name: string): Known | null {
  const key = norm(name).replace(/\.$/, "");
  return KNOWN.find((item) => norm(item.name) === key || item.aliases?.some((alias) => norm(alias) === key)) ?? null;
}

function byHost(url: string): Known | null {
  let host = "";
  try {
    host = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
  // Yahoo's own domain says only who carried it.
  return KNOWN.find((item) => item.name !== "Yahoo Finance" && item.hosts?.some((h) => host === h || host.endsWith(`.${h}`))) ?? null;
}

/** "DoorDash, Inc." to "DoorDash": the company's short name, without its legal suffix. */
export function shortCompany(name: string): string {
  return name
    .replace(/,?\s+(?:inc|incorporated|corp|corporation|co|company|ltd|limited|plc|llc|lp|sa|ag|nv|n\.v|holdings|group)\.?$/i, "")
    .replace(/,?\s+(?:inc|corp|ltd|plc)\.?$/i, "")
    .replace(/[,.\s]+$/, "")
    .trim();
}

/** Initials for an outlet we do not know: the first letter of up to two words. */
function initialsOf(name: string): string {
  const words = name.replace(/[^A-Za-z0-9 ]+/g, " ").split(/\s+/).filter(Boolean);
  if (!words.length) return "N";
  return words.length === 1 ? words[0]!.charAt(0).toUpperCase() : (words[0]!.charAt(0) + words[1]!.charAt(0)).toUpperCase();
}

/** A stable, readable colour for an outlet we have no brand colour for. */
export function outletColor(name: string): string {
  let hash = 0;
  for (const char of norm(name)) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return `hsl(${hash % 360} 42% 38%)`;
}

function make(known: Known | null, name: string): Outlet {
  if (known) return { name: known.name, initials: known.initials, color: known.color, logo: known.logo ? `/outlet-logos/${known.logo}.png` : null };
  return { name, initials: initialsOf(name), color: outletColor(name), logo: null };
}

/**
 * Who wrote a story: the outlet the link points to when we know it ("thestreet.com" via Yahoo is TheStreet), a known
 * outlet by its name, a syndicated story's house headline or excerpt ("…: What you should know" is Zacks), the company
 * a Yahoo symbol feed names ("DoorDash, Inc. via Yahoo Finance" is DoorDash) when nothing better is known, and the
 * feed's own name last.
 */
export function newsOutlet(article: { source_name?: string | null; url?: string | null; title?: string | null; summary?: string | null }): Outlet {
  const source = String(article.source_name ?? "").trim();
  const host = article.url ? byHost(article.url) : null;
  if (host) return make(host, host.name);
  // Yahoo labels a story from a stock's own feed "<Company> via Yahoo Finance": that names the feed, not who wrote it,
  // so the story's own house marks come first and the company's name is only the last resort.
  const via = /^(.+?)\s+via\s+(.+)$/i.exec(source);
  const viaKnown = via ? byName(via[1]!.trim()) : null;
  if (viaKnown) return make(viaKnown, viaKnown.name);
  const named = source && !via ? byName(source) : null;
  if (!source || via || SYNDICATORS.has(norm(source))) {
    const title = String(article.title ?? "");
    const summary = String(article.summary ?? "").trim();
    const house = HOUSE_HEADLINES.find((item) => item.test.test(title)) ?? (summary ? HOUSE_SUMMARIES.find((item) => item.test.test(summary)) : undefined);
    if (house) return make(byName(house.name), house.name);
  }
  if (via) {
    const original = via[1]!.trim();
    return make(null, shortCompany(original) || original);
  }
  if (named) return make(named, named.name);
  return make(null, source || "News");
}

/** Whether the outlet is only a feed that passed the story on. */
export function isSyndicator(name: string): boolean {
  return SYNDICATORS.has(norm(name));
}

const STOP = new Set(
  (
    "a an the and or but of to in on at for from by with as is are was were be been its it this that these those " +
    "after before over under into about than then up down out new says said say will would could may might has have " +
    "had not no more most why how what when who stock stocks shares share inc corp co ltd"
  ).split(" "),
);

/** A headline's words that say what happened: lower case, no stop words, no words of the stock's own name. */
export function significantWords(title: string, skip: ReadonlySet<string> = new Set()): Set<string> {
  const words = norm(title)
    .replace(/[^a-z0-9%$. ]+/g, " ")
    .split(/\s+/)
    .map((word) => word.replace(/^[.]+|[.]+$/g, ""))
    .filter((word) => word.length > 1 && !STOP.has(word) && !skip.has(word));
  return new Set(words);
}

/** The words of a stock's ticker and name, left out when two of its headlines are compared. */
export function stockWords(ticker: string, name: string | null | undefined): Set<string> {
  const words = new Set<string>([ticker.toLowerCase()]);
  for (const word of norm(shortCompany(String(name ?? ""))).split(/[^a-z0-9]+/)) if (word) words.add(word);
  return words;
}

/** Share of the smaller headline's words the two have in common. */
export function overlap(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  const small = a.size <= b.size ? a : b;
  const large = small === a ? b : a;
  if (!small.size) return 0;
  let shared = 0;
  for (const word of small) if (large.has(word)) shared += 1;
  return shared / small.size;
}

/** New York's calendar day of a stamp, so two stories of the same evening count as one day. */
function etDay(iso: string): string {
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return iso.slice(0, 10);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(at));
}

/**
 * One row per event: stories on the same New York day that share at least half their significant words are one story.
 * The kept row is the first one from the outlet that wrote it (not a feed that passed it on), else the first listed.
 * Order is kept.
 */
export function collapseSameStory<T extends { title: string; published_at: string; outlet: Outlet; source_name?: string | null }>(
  articles: readonly T[],
  skip: ReadonlySet<string> = new Set(),
  threshold = 0.5,
): T[] {
  const groups: Array<{ day: string; words: Set<string>; items: T[] }> = [];
  for (const article of articles) {
    const day = etDay(article.published_at);
    const words = significantWords(article.title, skip);
    const group = groups.find((item) => item.day === day && overlap(item.words, words) >= threshold);
    if (group) group.items.push(article);
    else groups.push({ day, words, items: [article] });
  }
  const original = (item: T) => !isSyndicator(item.source_name ?? "") || !isSyndicator(item.outlet.name);
  return groups.map((group) => group.items.find(original) ?? group.items[0]!);
}
