import { Suspense, type ReactNode } from "react";
import { todayET } from "@/lib/calendar-shared";

import { CALL_PLAIN, plainAction, wholeSentences } from "@/lib/plain-copy";
import { ReportUpsell, ZonesNotice } from "@/components/oa/gate";
import { limitFor } from "@/lib/entitlements";
import { ProCheckoutButton } from "@/components/oa/pro-checkout-button";
import { StockLogo } from "@/components/stock-logo";
import { TrackButton } from "@/components/track-button";
import { TrackView } from "@/components/track-view";
import { AskPageHint } from "@/components/ask/ask-page-hint";
import { capitalize } from "@/lib/day-words";
import { sessionLabel } from "@/lib/session-label";
import { packChartRanges, type CallWord, type ChartRange, type PackedChartRanges } from "@/lib/stock-chart";

import { AlertControls, type SuggestedAlert } from "./alert-controls";
import { callMeaning } from "./call-line";
import { briefFacts, briefLeadOf, capTier, compactMoney, daysBetween, fin, fmtDate, fmtStamp, levelFormatter, moneyFormatter, shortFact, signedPct } from "./format";
import { ExtendedHoursLine } from "./extended-hours-line";
import { FactCards } from "./fact-cards";
import { KeyFactTiles, type KeyFact } from "./key-facts";
import { PricePanel, type PanelZone } from "./price-panel";
import { LockIcon, Missing, MoreLink, NUM, Panel, Tag, TONE_COLOR, type Tone } from "./primitives";
import { PhoneSections } from "./phone-sections";
import { NO_EXTRAS, toSectionData } from "./section-data";
import { sectionAvailability } from "./sections";
import type { ReportData } from "./types";
import Link from "next/link";
import { AppLink } from "@/components/oa/app-link";
import { ownCallLevel, type CallLevel } from "@/lib/call-level";
import { askContext, formatAskContext } from "@/lib/ask-context";
import { LatestResults } from "@/components/results/latest-results";


/** A hook, not a fact: "isn't just financial", "more than meets the eye", "here's why", "what it means". */
const TEASER = /\b(?:isn['’]t just|is(?:n['’]t| not) only|more than (?:meets|just)|here['’]s (?:why|what|how)|what (?:it|this) means|the real story|the bigger picture|why it matters)\b/i;

/** "Cheaper than its sector (21.3x)", "Pricier than its sector (12.1x)", "About level with its sector (16.0x)". */
function peVersusSector(pe: number, sector: number | null): string | undefined {
  if (sector == null || !Number.isFinite(sector) || sector <= 0) return undefined;
  const ratio = pe / sector;
  const at = `${sector.toFixed(1)}×`;
  if (ratio < 0.9) return `Cheaper than its sector (${at})`;
  if (ratio > 1.1) return `Pricier than its sector (${at})`;
  return `About level with its sector (${at})`;
}

/** Words in a "news behind our call" row at most: one concise line (judges, ship 85). */
const NEWS_FACT_WORDS = 12;


/**
 * The long research report on a US stock, for a signed-in reader, who can run it on their plan's monthly allowance.
 * Not for a signed-out reader who sees the full-report box: it says the long report comes with a free account, so the
 * page keeps one lock.
 */
function ProLock({ ticker, market, what, compact = false }: { ticker: string; market: "US" | "IN"; what: string; compact?: boolean }) {
  return (
    <div className="flex flex-col gap-3 px-3.5 py-4 sm:px-4">
      <p className="flex items-start gap-2 text-[14px] leading-5 text-oa-fg">
        <span className="mt-0.5 text-oa-primary">
          <LockIcon />
        </span>
        <span>
          {what}
          {compact ? null : ` The numbers, filings, news and charts on this page are free for every stock, including ${ticker}.`}
        </span>
      </p>
      <div className="flex flex-wrap items-center gap-3">
        {market === "US" ? (
          <ProCheckoutButton size="sm">Unlock with Pro</ProCheckoutButton>
        ) : null}
        <MoreLink href="/pricing">See what Pro includes</MoreLink>
      </div>
    </div>
  );
}

/** The chart's ranges as one shared series when they pack (a quarter of the bytes), else as they are. */
function packedOrRanges(ranges: ChartRange[]): { packed: PackedChartRanges } | { ranges: ChartRange[] } {
  const packed = packChartRanges(ranges);
  return packed ? { packed } : { ranges };
}

export function StockReport({
  data,
  related,
  below,
  signals,
  changed,
}: {
  data: ReportData;
  /** What changed (below.tsx `StockChangedPanel`), streamed in beside the read and the risk changes. */
  changed?: ReactNode;
  /** The good and watch tally (./signal-ui.tsx `SignalStrip`), streamed in once every section it counts has loaded. */
  signals?: ReactNode;
  /** Links to the stock's sector, rivals, insiders and earnings pages, streamed in under the head. */
  related?: ReactNode;
  /** What changed and the deeper report (below.tsx), streamed in after the top. */
  below?: ReactNode;
}) {
  const { stock, market, currency, nowIso, read, readState, facts, fundamentals } = data;
  const today = todayET(Number.isFinite(Date.parse(nowIso)) ? Date.parse(nowIso) : Date.now());
  const money = moneyFormatter(currency);
  const level = levelFormatter(currency);


  const dayPct = fin(stock.day_change_pct) ? stock.day_change_pct : null;
  const dayAbs = fin(stock.day_change_abs) ? stock.day_change_abs : null;
  const dayTone: Tone | undefined = dayPct == null ? undefined : dayPct >= 0 ? "up" : "down";
  const marketCap = facts?.quick_stats?.market_cap ?? fundamentals?.market_cap ?? null;
  const tierLabel = capTier(marketCap);
  const subline = [stock.exchange, stock.sector, stock.industry && stock.industry !== stock.sector ? stock.industry : null, tierLabel]
    .filter(Boolean)
    .join(" · ");

  // ── the call on the chart ─────────────────────────────────────────────────
  const zones: PanelZone[] = [];
  const suggested: SuggestedAlert[] = [];
  // The call's own price level, the one source for the chart, the alert suggestions and the call block below.
  let own: CallLevel | null = null;
  if (read && readState === "ready") {
    // Levels more than half the price away are left out everywhere on the page: header, chart, read and alert suggestions.
    const within = (value: number | null | undefined) =>
      value && fin(stock.price) && stock.price > 0 && Math.abs(value - stock.price) / stock.price <= 0.5 ? value : null;
    const addBelow = within(read.zones.addBelow);
    const addAbove = within(read.zones.addAbove);
    const trimAbove = within(read.zones.trimAbove);
    // The call shows only its own level (owner rule 8, lib/call-level.ts): the buy-more price on Buy more, the
    // sell-some price on Sell some, none on Keep. The chart and the alert suggestions follow it, so a Keep never sits
    // beside a price to buy or sell at.
    own = ownCallLevel(read.call, { addBelow, addAbove, trimAbove: trimAbove && (!addBelow || trimAbove > addBelow) ? trimAbove : null });
    if (own?.label === "We'd buy more below") {
      zones.push({ key: "add", price: own.price, side: "below", tone: "up", label: `Buy more below ${level(own.price)}` });
      suggested.push({ id: "add", label: "Buy-more price", condition: "below", price: own.price, note: `Buy more below ${level(own.price)}` });
    } else if (own?.label === "We'd buy more above") {
      suggested.push({ id: "add", label: "Buy if it breaks higher", condition: "above", price: own.price, note: `Buy more above ${level(own.price)}` });
    } else if (own?.label === "We'd sell some above") {
      zones.push({ key: "trim", price: own.price, side: "above", tone: "down", label: `Sell some above ${level(own.price)}` });
      suggested.push({ id: "trim", label: "Sell-some price", condition: "above", price: own.price, note: `Sell some above ${level(own.price)}` });
    } else if (read.call === "Hold") {
      // A Keep draws both sides as quiet bands (owner, Nov 30), so the price is seen sitting between them: the reason
      // it is a Keep. Only a sell price above the buy price, so the bands never cross.
      const trim = trimAbove && (!addBelow || trimAbove > addBelow) ? trimAbove : null;
      if (addBelow) zones.push({ key: "add", price: addBelow, side: "below", tone: "up", label: `Buy more below ${level(addBelow)}` });
      if (trim) zones.push({ key: "trim", price: trim, side: "above", tone: "down", label: `Sell some above ${level(trim)}` });
    }
  }
  // Support and resistance stay in Technicals: the chart carries at most two labels.

  const nextEarnings = data.earnings.next;
  const earningsIn = nextEarnings ? daysBetween(today, nextEarnings.event_date) : null;
  const earningsLabel = nextEarnings
    ? `${fmtDate(nextEarnings.event_date, false)}${nextEarnings.time === "bmo" ? " before open" : nextEarnings.time === "amc" ? " after close" : ""}`
    : null;

  // ── header stats ──────────────────────────────────────────────────────────
  const pe = fundamentals?.pe_ttm ?? facts?.quick_stats?.pe_ttm ?? null;
  const high52 = fundamentals?.week_52_high;
  const low52 = fundamentals?.week_52_low;
  // Key facts as tiles (./key-facts.tsx, owner, Nov 30: "too cramped"): each figure with one plain line on what it
  // means, the two ranges as wide tiles. Not yesterday's close (the day's change says it) nor the next report (the
  // timeline's "Next" line says it).
  const keyFacts: KeyFact[] = [
    fin(marketCap) && marketCap > 0
      ? { label: "Company value", value: compactMoney(marketCap, currency), meaning: tierLabel ? `${tierLabel.charAt(0).toUpperCase()}${tierLabel.slice(1).toLowerCase()}` : undefined }
      : null,
    fin(pe) && pe > 0
      ? {
          label: "Price / earnings",
          value: `${pe.toFixed(1)}×`,
          // Cheap or dear for its sector (owner, Nov 30), against the middle P/E of the sector's covered stocks.
          meaning: peVersusSector(pe, data.sectorPe ?? null),
          title: "Price over the last four quarters' earnings per share",
        }
      : null,
    fin(fundamentals?.beta)
      ? {
          label: "Swings vs the market",
          value: `${fundamentals.beta.toFixed(1)}×`,
          meaning: fundamentals.beta >= 1.3 ? "Swings more than the market" : fundamentals.beta <= 0.8 ? "Calmer than the market" : "About as much as the market",
        }
      : null,
    // One yield on the whole page: the annual dividend at the current rate over today's price (lib/stock-header-facts.ts).
    fin(fundamentals?.dividend_yield_pct) && fundamentals.dividend_yield_pct > 0
      ? {
          label: "Dividend",
          value: `${fundamentals.dividend_yield_pct.toFixed(2)}%`,
          meaning: fin(fundamentals.annual_dividend) && fundamentals.annual_dividend > 0 ? `${money(fundamentals.annual_dividend)} a share a year` : "A year, at today's price",
        }
      : null,
  ].filter((item): item is NonNullable<typeof item> => Boolean(item));
  const keyRanges = [
    fin(stock.day_low) && fin(stock.day_high) && stock.day_high > stock.day_low
      ? { label: "Today", low: stock.day_low, high: stock.day_high, value: fin(stock.price) ? stock.price : null, format: (n: number) => money(n), span: "day" as const }
      : null,
    fin(low52) && fin(high52) && high52 > low52
      ? { label: "Past year", low: low52, high: high52, value: fin(stock.price) ? stock.price : null, format: (n: number) => money(n), span: "year" as const }
      : null,
  ].filter((item): item is NonNullable<typeof item> => Boolean(item));

  // ── whether the deeper report will have anything (the sections themselves stream in below) ──
  // From the top's own data (a US stock always has ownership). below.tsx gets the same answer, so a stock whose only
  // sections come from the lower half's reads (news, rivals) shows them with "Changes" on a phone.
  const hasReport = Object.values(sectionAvailability(toSectionData(data, NO_EXTRAS))).some(Boolean);

  const askStock = askContext("stock", { ticker: stock.ticker });

  const ready = readState === "ready" && read ? read : null;
  // A missing or zero quote must not turn into "Infinity% from here".
  // The evidence under the call (each line with its source and date) and the measurable conditions that would change
  // it (lib/call-evidence.ts). Both are open on every stock, for every reader, like the call itself.
  const evidence = ready ? data.callEvidence?.evidence ?? [] : [];
  // The brief leads with its own first sentence (what is happening to the company, in plain facts), not the
  // engine's title ("AI growth remains powerful as scrutiny raises the proof required"); the title is the fallback.
  // The lead goes through plainBriefLead (./format.ts): a sentence that only describes the coverage ("Recent coverage is
  // thin for AA.") is dropped and the next one leads; "X's fresh news centers on a partnership..." says what happened.
  const { lead: briefLead } = briefLeadOf(ready);
  // "The news behind our call" as rows: the lead and the reasons, one specific fact each, with the story behind it.
  // One concise line each, at most 12 words (judges, ship 85), and the sourced ones only when there are any: a row is
  // stock-specific evidence with its story behind it, not another unsourced sentence.
  // A reason says a figure or a named event, never a teaser ("The $2B Marvell investment isn't just financial.": owner,
  // Nov 30, "wtf is this line"): a line with a number that is only a hook, or with no figure and no event, is left out.
  const concrete = (text: string) =>
    !TEASER.test(text) && (/\d/.test(text) ? true : /\b(?:beat|missed|raised|cut|launched|signed|bought|sold|agreed|approved|named|reported|won|lost|added|dropped|grew|fell|rose)\b/i.test(text));
  const cutFacts = briefFacts(ready, briefLead, { ticker: stock.ticker, companyName: stock.name ?? "" })
    .map((fact) => ({ ...fact, text: shortFact(fact.text, NEWS_FACT_WORDS) }))
    .filter((fact) => fact.text && concrete(fact.text));
  const sourcedFacts = cutFacts.filter((fact) => fact.source);
  const shortFacts = sourcedFacts.length ? sourcedFacts : cutFacts;
  // A brief with no clause short enough still says its lead's first sentence, rather than leave the panel empty.
  const leadSentence = shortFacts.length ? "" : [wholeSentences(briefLead, 1)].filter((text) => text && concrete(text))[0] ?? "";
  const newsFacts = leadSentence ? [{ text: leadSentence, source: null }] : shortFacts;
  const changeReason = shortFact(ready?.changed?.reason);
  const callWord = ready?.call ? (CALL_PLAIN[ready.call as keyof typeof CALL_PLAIN] ?? ready.call) : null;
  const callAction = ready ? plainAction(ready.actionLabel, ready.call) : null;
  // The heading is the call word alone (Buy more, Keep, Sell some); the line under it is the call's own price against
  // today's, in plain words, or, where the plan does not show the price, what the call waits for (./call-line.ts).
  // `meaning` is the heading when there is no call word.
  const meaning = callMeaning(callWord, callAction);
  // The page's one lock, beside the call it unlocks: only the full report is behind it (the call, its reasons and
  // what would change it are open on every stock).
  const showLock = Boolean(ready) && !data.gate.levels;
  // No "What would change it" cards on the page (owner, Nov 30: "soo confusing to look at"); Ask still answers it.

  // What the call rests on, under the header (no "Why:" label over it, owner rule 6): fact cards with a big figure,
  // a short label, one line and bars where two numbers compare (./fact-cards.tsx), each card's source in its hover
  // title. Only facts with structured figures become cards; without any the row is not shown, and the call's own line
  // above says what the call is (council, Nov 12: no text-only fact cards). Never a bulleted list (owner, Nov 12).
  const reasonsBlock = ready && evidence.some((line) => line.card) ? <FactCards lines={evidence} label={`Why we say ${callWord ?? "this"}`} /> : null;


  // Beside the lock, the side column is a little wider (it fills from 17rem up to 1/2.25 of the row) so the lock's
  // words wrap less and its card ends near the call's last line; the strip under it uses the same columns so the
  // checks line up under the lock (owner rule 4: no empty left side beside a tall lock).
  // Beside the price and signals, the facts the call rests on (owner, Nov 30: "the right side feels empty").
  const sideCols = ready && reasonsBlock ? "md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]" : "md:grid-cols-[minmax(0,1fr)_minmax(17rem,23rem)]";

  const stats = keyFacts.length || keyRanges.length ? <KeyFactTiles facts={keyFacts} ranges={keyRanges} /> : null;
  // On a phone the page below the chart is one part at a time (PhoneSections).
  // Signed out, the lock's "Sign in" is the one next step under the call (owner rule 1): no alerts box beside it,
  // since setting an alert needs the same account. Follow stays (on a phone, in its own part).
  const anon = data.gate.plan === "anon";
  const phoneSections = [
    // Short enough that all of them fit across a phone, so none is cut at the edge. What changed is in "Our view",
    // so its rows are on the first screen without tapping a chip (owner rule 2).
    { id: "view", label: "Our view" },
    ...(stats ? [{ id: "facts", label: "Facts" }] : []),
    ...(hasReport ? [{ id: "report", label: "Report" }] : []),
    // Signed out there are no alerts to set: Follow sits at the foot of the read on a phone, not behind a chip.
    ...(anon ? [] : [{ id: "alerts", label: "Alerts" }]),
  ];

  return (
    <div data-phone-tab="view" className="mx-auto w-full max-w-[84rem] px-2 pb-10 pt-3 sm:px-6 sm:pt-6 lg:pb-8">
      <div className="grid grid-cols-1 gap-4">
        {/* ── the lead: price and call, then the chart, across the full width ── */}
        <div className="order-1 min-w-0">
          <Panel>
            <header className="px-3.5 pb-3 pt-3 sm:px-4 sm:pt-3.5">
              {/* One line on top (owner rule 6: no small label over a big heading): the call word large, the company
                  beside it at reading size, so the name never sits as a caption over the call. Without a call the
                  name leads alone. No "Research ›
                  Technology" trail either; search engines still get the page's BreadcrumbList JSON-LD
                  (components/seo/stock-page-schema.tsx). */}
              <div className="flex min-w-0 items-start gap-3">
                <StockLogo ticker={stock.ticker} logoUrl={stock.logo_url} market={market} size={ready && callWord ? 40 : 36} eager />
                <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3 gap-y-0.5">
                  {/* The stock leads; our call is a chip beside it (owner, Nov 12: "can I have the stock name in focus
                      instead of Buy more"). */}
                  <h1 className="flex min-w-0 flex-wrap items-baseline gap-x-2 text-[26px] font-semibold leading-8 tracking-[-0.02em] text-oa-fg sm:text-[32px] sm:leading-[38px]">
                    <span className="min-w-0">{stock.name}</span>
                    <span className="oa-mono text-[15px] font-semibold tracking-normal text-oa-muted-fg sm:text-[16px]">{stock.ticker}</span>
                  </h1>
                </div>
                {/* One action up here, Follow, on every width (owner, Nov 30: "Watch CEG for me" beside "Follow CEG" read
                    as the same thing twice). A quiet outline: the call is the one coloured thing up here. */}
                <div className="oa-track-outline shrink-0">
                  <TrackButton
                    ticker={stock.ticker}
                    instrumentId={stock.instrument_id}
                    tier={data.tier}
                    isSubscribed={data.subscribed}
                    isTracked={data.isTracked}
                    untrackedLabel={`+ Follow ${stock.ticker}`}
                    signedOutLabel={`+ Follow ${stock.ticker}`}
                  />
                </div>
              </div>
              {/* Without a call there is no big word, so the exchange and sector line stays under the name. */}
              {!(ready && callWord) && subline ? <p className="mt-0.5 text-pretty text-[13px] leading-5 text-oa-muted-fg">{subline}</p> : null}

              {/* The call is the page's heading (owner rules 8 and 10): the word large on the top line, one line under it
                  that says the same instruction with its level, and today's price as the figure under that. The page's
                  one lock sits beside the level line; the reasons and what would change the call are the strip under
                  the header. */}
              <div className={`mt-2 grid gap-x-6 gap-y-3 md:items-start ${reasonsBlock ? sideCols : ""}`}>
                {/* id "call": the briefing and the example check link here. */}
                <section
                  id={ready ? "call" : undefined}
                  aria-label={ready ? `Our call on ${stock.ticker}` : `${stock.ticker} price`}
                  className="min-w-0 scroll-mt-16 lg:scroll-mt-4"
                >
                  {ready && !callWord && meaning ? (
                    <h2 className="text-pretty text-[22px] font-semibold leading-7 tracking-tight text-oa-fg">{meaning}</h2>
                  ) : null}
                  {/* The one level line: the same instruction as the word, with its price, or without it where this plan
                      does not show it (the lock beside it names what it holds). */}
                  {/* Only when the chart has no line to say it: with the call's own level drawn on the chart ("Buy more
                      below $509"), the header does not repeat it (owner rule 1, judges ship 85). A level the chart does
                      not draw (a buy-more-above, or no chart) keeps its line here. */}
                  {/* Today's price first; our call sits under it (owner, Nov 30: the call by the name "not the right place"). */}
                  <div>
                    <p className="flex flex-wrap items-baseline gap-x-2.5">
                      <span className={`${NUM} font-semibold text-oa-fg ${ready ? "text-[26px] leading-8" : "text-[36px] leading-[44px] sm:text-[42px] sm:leading-[48px]"}`}>
                        {money(stock.price)}
                      </span>
                      {dayPct != null ? (
                        <span className={`${NUM} text-[16px] font-medium`} style={{ color: TONE_COLOR[dayTone ?? "flat"] }}>
                          {dayAbs != null ? `${dayAbs >= 0 ? "+" : "−"}${Math.abs(dayAbs).toFixed(2)} ` : ""}({signedPct(dayPct, 2)})
                        </span>
                      ) : null}
                    </p>
                    {/* After hours or pre-market, the one line under the price (owner, Nov 30: no price time, market
                        clock or exchange line stacked under it). */}
                    <Suspense fallback={null}>
                      <ExtendedHoursLine ticker={stock.ticker} market={market} regularAt={stock.captured_at ?? null} premarket={data.premarketQuote} nowIso={nowIso} />
                    </Suspense>
                  </div>
                  {/* No call chip or line here (owner, Nov 30: "remove it all, buy more zones are already in the graph"):
                      the zones are on the chart, or the chart's notice says how to see them. Under the price, the
                      signals: a bar, "8 of 11 good", and the reasons each way (./signal-ui.tsx). */}
                  {ready && signals ? <div className="mt-3 empty:hidden">{signals}</div> : null}
                </section>

                {/* Beside the price and signals: the facts the call rests on (owner, Nov 30: "the right side feels
                    empty"). Nothing in place of a missing call ("why would u even show this"). */}
                {reasonsBlock ? <div className="min-w-0">{reasonsBlock}</div> : null}
              </div>
            </header>



            {related}

            {data.chart ? (
              <PricePanel
                ticker={stock.ticker}
                {...packedOrRanges(data.chart.ranges)}
                events={data.chart.events}
                zones={zones}
                currency={currency}
                defaultRange={data.chart.ranges.some((range) => range.key === "1Y") ? "1Y" : "6M"}
                notice={
                  // The zones are hidden for this reader: one small line by the range buttons replaces the lock card.
                  showLock && market === "US" ? (
                    <ZonesNotice plan={data.gate.plan} ticker={stock.ticker} instrumentId={stock.instrument_id} tracked={data.isTracked} slotsLeft={data.gate.slotsLeft} />
                  ) : null
                }
              />
            ) : (
              <Missing className="border-t border-oa-border">We do not have enough price history for {stock.ticker} to draw a chart yet.</Missing>
            )}

          </Panel>
        </div>

        <PhoneSections sections={phoneSections} className="order-1" />

        {/* ── follow and alerts: in the page's one column, after the read. No side rail: a rail that ended halfway
            down the page left an empty column beside the rest (owner rule 4). Follow lives in the header on every
            width; Compare is the panel at the foot of the page, once (owner rule 1). ── */}
        {/* Signed out there are no alerts to set and the one step is the report under the call (judges, ship 50), so no
            second Follow here: the aside only carries the Ask hint and takes no room. */}
        <aside className="hidden">
          {/* No Ask link here (owner rule 1): the shell's Ask is the page's one Ask, and this tells it the stock. */}
          {askStock ? <AskPageHint context={formatAskContext(askStock)} /> : null}
        </aside>

        {/* ── the latest results, when there are any, then our brief ──── */}
        <div className="order-2 flex min-w-0 flex-col gap-4">
          {/* Each card carries its own phone section, so the alerts card can share the row below with the read. */}
          <div className="flex min-w-0 flex-col gap-4">
          {/* Results night: the latest report's figures, move and call for ten days after it (components/results). */}
          {market === "US" ? (
            <div data-phone-section="view" className="min-w-0 empty:hidden">
              <Suspense fallback={null}>
                <LatestResults ticker={stock.ticker} call={callWord} />
              </Suspense>
            </div>
          ) : null}
          {/* One card for what is going on (owner, Nov 30: the read and what changed said similar things twice): the
              facts our call rests on beside the weeks of what happened, the next report on top (below.tsx). The risk
              changes moved under the report's tabs; the email box is gone (Follow is the one ask). */}
          <div data-phone-section="view" className="min-w-0">
          <Panel
            id="read"
            label={`What's happening with ${stock.ticker}`}
            className="w-full scroll-mt-16 lg:scroll-mt-4"
          >
            {/* Stacked, never side by side: the reasons are short and the weeks run long, so columns left a hole. */}
            <div className="flex min-w-0 flex-col">
              <div className="min-w-0">
                {ready ? (
                  <p className="oa-caption px-3.5 pt-3 sm:px-4">
                    {callWord ? `Why we say ${callWord}` : "The news behind our call"}
                    {ready.writtenAt ? <span className="ml-1.5 font-normal normal-case tracking-normal text-oa-muted-fg">{`· ${fmtStamp(ready.writtenAt)}`}</span> : null}
                  </p>
                ) : null}
                {ready ? (
                  <div>
                    {ready.changed ? (
                      <div className="flex flex-col gap-2 border-b border-oa-border px-3.5 py-3 sm:px-4">
                        <p className="flex flex-wrap items-center gap-2">
                          <Tag tone="primary" className="!font-sans !text-[12.5px] !normal-case !tracking-normal">
                            {ready.changed.from && callWord
                              ? `We changed our call from ${CALL_PLAIN[ready.changed.from as keyof typeof CALL_PLAIN] ?? ready.changed.from} to ${callWord}`
                              : "We changed our call"}
                          </Tag>
                        </p>
                        {changeReason ? <p className="max-w-[66ch] text-pretty text-[14px] leading-5 text-oa-fg">{changeReason}</p> : null}
                      </div>
                    ) : null}
                    {/* No written "what would change our mind" list here, even without measured checks: what would change
                        the call is only ever the structured check cards (council, Nov 12: no prose fallback). */}
                    {newsFacts.length ? (
                      <div>
                        {/* One specific fact per row, at most 15 words (owner rule 8); the story behind it is the row's link
                            and its title, never a source line under it (rule 4). */}
                        <ul aria-label={`Why we made the call on ${stock.ticker}`} className="flex flex-col">
                            {newsFacts.map((fact, index) => (
                              <li key={index} className="border-b border-oa-border last:border-b-0">
                                {fact.source ? (
                                  <a
                                    href={fact.source.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title={fact.source.source ? `${fact.source.source}: ${fact.source.title}` : fact.source.title}
                                    className="block px-3.5 py-2.5 text-pretty text-[14.5px] leading-5 text-oa-fg outline-none transition-colors hover:bg-oa-accent focus-visible:bg-oa-accent sm:px-4"
                                  >
                                    {fact.text}
                                  </a>
                                ) : (
                                  <p className="px-3.5 py-2.5 text-pretty text-[14.5px] leading-5 text-oa-fg sm:px-4">{fact.text}</p>
                                )}
                              </li>
                            ))}
                          </ul>
                      </div>
                    ) : null}
                    {/* Zero-size marker: `read_viewed` once the end of the brief is on screen. */}
                    <TrackView event="read_viewed" properties={{ ticker: stock.ticker, full_read: data.gate.levels, call: ready.call ?? null }} />
                  </div>
                ) : readState === "locked" ? (
                  <ProLock ticker={stock.ticker} market={market} what={`The written brief on ${stock.ticker}, with the reasons behind the call and what would change it, is part of Pro.`} />
                ) : readState === "held" ? (
                  <Missing>
                    We are holding back the last brief on {stock.ticker}. The article it was written from never loaded properly, so what it says is not about the company. A fresh brief is being prepared and will appear here.
                  </Missing>
                ) : readState === "stale" ? (
                  <Missing>
                    The last brief was written before a large price change, so we are not showing it. A fresh brief is being prepared and will appear here.
                  </Missing>
                ) : (
                  <div className="px-3.5 py-3.5 sm:px-4">{data.briefFallback ?? <p className="text-[14px] leading-5 text-oa-muted-fg">We have not written a brief on {stock.ticker} yet.</p>}</div>
                )}
              </div>
              {changed ? (
                <div id="changed" className="min-w-0 scroll-mt-16 border-t border-oa-border lg:scroll-mt-4">
                  {changed}
                </div>
              ) : null}
            </div>
          </Panel>
          </div>
          {anon ? null : (
                <div data-phone-section="alerts" className="min-w-0">
                  <Panel label={`Alerts on ${stock.ticker} by email`}>
                    <AlertControls
                      ticker={stock.ticker}
                      instrumentId={stock.instrument_id}
                      currency={currency}
                      currentPrice={stock.price}
                      suggested={suggested}
                      earnings={nextEarnings && earningsLabel && earningsIn != null && earningsIn >= 0 ? { eventDate: nextEarnings.event_date, label: earningsLabel, shortLabel: fmtDate(nextEarnings.event_date, false) } : null}
                    />
                  </Panel>
                </div>
              )}
          </div>

        </div>

        {/* ── what changed, then the sections: streamed in under the rest (below.tsx) ── */}
        {/* What changed (order-1, below.tsx), then the key facts as one-line rows (order-2), then the report's tabs
            (order-3): the facts sit under the news on every screen, not as a grid of small labels over big numbers
            between the chart and the read (owner rule 6). No legal line here: the site footer carries it. */}
        <div className="order-4 flex min-w-0 flex-col gap-4">
          {below}

          {stats ? (
            <div data-phone-section="facts" className="order-2 min-w-0">
              <Panel label="Key facts">{stats}</Panel>
            </div>
          ) : null}

          {/* The long report, with what it holds; signed out it asks to sign in first (gate.tsx ReportUpsell). */}
          {market === "US" ? (
            <div className="order-4 min-w-0">
              <ReportUpsell
                plan={data.gate.plan}
                ticker={stock.ticker}
                href={`/stock/${encodeURIComponent(stock.ticker)}/research`}
                freePerMonth={limitFor("deep_research", "free")}
                proPerMonth={limitFor("deep_research", "pro")}
              />
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
