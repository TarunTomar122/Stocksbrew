import type { Metadata } from "next";

import { JsonLd, breadcrumbLd } from "@/components/docs/json-ld";
import { closeWords } from "@/lib/benchmark-day";
import { AppPage, CardGrid, NUM, PageHead, Panel, SourceLine, fmtDay } from "@/components/oa/kit";
import { KindIcon, type KindIconName } from "@/components/oa/nav-icon";
import { StockLogo } from "@/components/stock-logo";
import { BEST_LISTS, LIST_GROUPS, bestListHref, monthYear, type ListGroup } from "@/lib/best-stocks";
import { getAllBestLists } from "@/lib/best-stocks-data";
import { ogImage } from "@/lib/og/url";
import Link from "next/link";
import { ListGrid, type ListCard } from "@/components/best-stocks/list-grid";

/**
 * The hub of the "best stocks for X" lists (/best): every list by group with its rule, how many stocks meet it today
 * and the first three.
 */

export const revalidate = 900;

/** Each group of lists is a kind, so it carries its icon (owner VISUALS CHECK). */
const GROUP_ICON: Record<ListGroup, KindIconName> = {
  Dividends: "coins",
  Value: "scale",
  "Growth and momentum": "growth",
  "Analysts and trading": "star",
  "By share price": "tag",
  Industries: "factory",
  "Insiders and funds": "follow",
};

/**
 * The hub's order: groups with as many lists side by side, so each pair of cards ends level with no empty band under
 * the shorter one (owner rule 4). The three-list group goes last, alone and one column wide. A group not named here
 * keeps its place after these.
 */
const HUB_ORDER: ListGroup[] = ["Dividends", "Value", "Growth and momentum", "Analysts and trading", "Industries", "Insiders and funds", "By share price"];
const hubOrder = (group: ListGroup) => {
  const at = HUB_ORDER.indexOf(group);
  return at === -1 ? HUB_ORDER.length : at;
};

/** Each list's name on its card, three words or so (owner, Nov 30: "too much text"); the full heading is on its page. */
const SHORT_TITLE: Record<string, string> = {
  "dividend-stocks": "Best dividends",
  "dividend-stocks-under-50": "Dividends under $50",
  "high-dividend-yield-stocks": "High yield",
  "dividend-growth-stocks": "Growing dividends",
  "dividend-raised-25-years": "25 years of raises",
  "undervalued-stocks": "Cheap for growth",
  "undervalued-tech-stocks": "Cheap tech",
  "low-pe-stocks": "Low P/E",
  "high-free-cash-flow-yield-stocks": "Cash machines",
  "cheapest-ai-stocks": "Cheapest AI",
  "growth-stocks": "Fast growers",
  "best-performing-stocks-this-year": "Best this year",
  "worst-performing-stocks-this-year": "Worst this year",
  "stocks-near-52-week-highs": "Near their highs",
  "long-term-stocks": "Long-term compounders",
  "near-52-week-lows-analysts-like": "Lows analysts like",
  "strong-buy-stocks": "Strong buys",
  "most-upside-to-analyst-targets": "Most upside",
  "oversold-stocks": "Oversold",
  "most-shorted-stocks": "Most shorted",
  "stocks-under-10": "Under $10",
  "stocks-under-20": "Under $20",
  "stocks-under-50": "Under $50",
  "ai-stocks": "AI stocks",
  "semiconductor-stocks": "Chip stocks",
  "stocks-insiders-are-buying": "Insiders buying",
  "stocks-hedge-funds-bought": "Funds buying",
};

/** The filter chips' words. */
const GROUP_SHORT: Partial<Record<ListGroup, string>> = {
  "Growth and momentum": "Growth",
  "Analysts and trading": "Analysts",
  "By share price": "By price",
  "Insiders and funds": "Insiders",
};

const BASE = "https://www.stocksbrew.online";

export async function generateMetadata(): Promise<Metadata> {
  const { input } = await getAllBestLists();
  const month = monthYear(input.priceDay);
  const title = `Best Stock Lists${month ? ` (${month})` : ""}: Dividend, Value, Growth and AI Stocks, Ranked`;
  const description = `${BEST_LISTS.length} lists of US stocks, each with its exact rule and ranked by one number: dividend stocks under $50, undervalued stocks, growth stocks, AI and chip stocks, stocks insiders are buying, what hedge funds bought and more. Rebuilt after every trading day.`;
  const shareImage = ogImage(["page", "screener"], "Best stock lists", { daily: true });
  return {
    title,
    description,
    alternates: { canonical: "/best" },
    robots: { index: true, follow: true },
    openGraph: { title: `${title} · stocksbrew`, description, url: `${BASE}/best`, images: [shareImage] },
    twitter: { card: "summary_large_image", title: `${title} · stocksbrew`, description, images: [shareImage] },
  };
}

export default async function BestHubPage() {
  const { input, lists } = await getAllBestLists();
  const closeDay = input.priceDay ? closeWords(input.priceDay, fmtDay(input.priceDay, true)) : undefined;
  const ordered = [...LIST_GROUPS].sort((a, b) => hubOrder(a) - hubOrder(b));
  const groups = ordered.filter((group) => lists.some((item) => item.built.list.group === group)).map((group) => GROUP_SHORT[group] ?? group);
  // Each card's three logos: the list's top names, preferring ones no earlier card has shown, so the same three stocks
  // do not front every dividend list.
  const used = new Map<string, number>();
  const cards: ListCard[] = ordered.flatMap((group) =>
    lists
      .filter((item) => item.built.list.group === group)
      .map(({ built }) => {
        const top = built.shown.map((row) => row.symbol);
        const symbols = top
          .map((symbol, index) => ({ symbol, index, seen: used.get(symbol) ?? 0 }))
          .sort((x, y) => x.seen - y.seen || x.index - y.index)
          .slice(0, 3)
          .sort((x, y) => x.index - y.index)
          .map((entry) => entry.symbol);
        for (const symbol of symbols) used.set(symbol, (used.get(symbol) ?? 0) + 1);
        return {
          slug: built.list.slug,
          href: bestListHref(built.list.slug),
          title: SHORT_TITLE[built.list.slug] ?? built.list.heading,
          group: GROUP_SHORT[group] ?? group,
          count: built.count,
          symbols,
        };
      }),
  );

  return (
    <AppPage>
      <JsonLd data={breadcrumbLd([{ name: "Best stock lists", path: "/best" }])} />
      <PageHead
        crumb={<Link prefetch={false} href="/screener">Find stocks</Link>}
        title="Best stock lists"
        meta={<SourceLine source="Prices, company data and filings" asOf={closeDay} />}
        note={false}
      />
      <div className="mb-4">
        <ListGrid cards={cards} groups={groups} />
      </div>

      <SourceLine className="px-2 sm:px-0" source="Prices, company data and filings" asOf={closeDay} note="Updated after every trading day" />
    </AppPage>
  );
}
