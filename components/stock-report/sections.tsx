import type { ReactNode } from "react";
import { todayET } from "@/lib/calendar-shared";
import { dayWords, daysFromToday } from "@/lib/day-words";

import { StockLogo } from "@/components/stock-logo";
import { multiplePercentile } from "@/lib/stock-chart";
import { parseMonthPeriod } from "@/lib/stock-timeline";
import { isBalanceSheetFinancial } from "@/lib/financial-company";
import {
  balanceReading,
  cashFlowReading,
  chronologicalHistory,
  growthReading,
  overviewReadings,
  valuationRows,
  type Reading,
} from "@/lib/stock-readings";
import { moodWord, scoreVerdict, type ToneWord } from "@/lib/tone";
import { emptyCounts, rowTone } from "@/lib/wire-read";

import { CompareBars, MiniBars, MiniLines, RangeTrack, RatingColumns, ShareRows, Spark, type RangeMarker } from "./charts";
import {
  clipText,
  compactMoney,
  compactNumber,
  daysBetween,
  fin,
  fmtDate,
  fmtTimeET,
  levelFormatter,
  moneyFormatter,
  multiple,
  perShare,
  plainPct,
  relativeDays,
  shortPeriod,
  signedPct,
  wholeGap,
} from "./format";
import { Details, Missing, MoreLink, MUTED, NUM, Panel, PROSE, ReportSection, StatGrid, Tag, TONE_COLOR, ToneGlyph, Verdict, type SectionId, type Tone } from "./primitives";
import type { SectionData } from "./types";
import { SignalFigure, type SignalsProp } from "./signal-ui";
import { moveWords, realGuidance, repeatsFigure, surpriseWords, writtenMove } from "./earnings-history";
import {
  biggestCongress,
  biggestFunds,
  biggestInsiders,
  CONGRESS_LIST_MIN,
  congressSummary,
  congressWord,
  fundWho,
  fundWord,
  insiderSummary,
  insiderWord,
  congressTeaser,
  fundTeaser,
  insiderTeaser,
  ownershipVerdict,
  pairOwnerGroups,
  shortRole,
} from "./owner-summary";
import { LockedRows, TabLock } from "./tab-lock";
import { momentumOf, trendVerdict } from "./price-trend";
import { EpsChart, OutletMark, PriceTrendChart, RankedBars, ReturnCard, TopRows, ordinal, rankItems, type RankedItem } from "./tab-parts";
import { keyFigureColumns, keyFigures, type KeyFigure } from "./key-figures";
import { pillarRows, type PillarRow } from "./pillar-rows";
import { UnlockCard } from "@/components/oa/gate";
import { compareWord, gapPct, median, MULTIPLE_NAMES, valuationVerdict, type MultipleKey } from "./valuation-compare";
import type { SignalId, StockSignal } from "@/lib/stock-signals";
import Link from "next/link";
import { AppLink } from "@/components/oa/app-link";

/**
 * `signals`: the page's good and watch signals by id (lib/stock-signals.ts), worked out once on the server. Every
 * judged figure in the tabs comes from them, coloured with a ▲ or ▼ (./signal-ui.tsx); the tabs never judge a figure
 * of their own, so a tab's dot and the tally by the call always agree with what the tab shows.
 */
type SectionProps = { data: SectionData; signals?: SignalsProp };

/** A panel header's judged figure and the period it covers: "▲ +14.1% FY25 vs FY24". */
function SignalMeta({ signal, prefix }: { signal: StockSignal; prefix?: string }) {
  const period = signal.period?.replace(/FY20(\d\d)/g, "FY$1") ?? null;
  return (
    <span className="inline-flex flex-wrap items-center justify-end gap-x-1.5 font-sans">
      {prefix ? <span>{prefix}</span> : null}
      <SignalFigure signal={signal} className="text-[13px]" />
      {period ? <span>{period}</span> : null}
    </span>
  );
}

/** One signal by id, or nothing. */
function signalOf(signals: SignalsProp | undefined, id: SignalId): StockSignal | null {
  return signals?.byId[id] ?? null;
}

/** A verdict chip from a lib/tone word, or nothing. */
function VerdictOf({ word, className = "" }: { word: ToneWord | null; className?: string }) {
  return word ? (
    <Verdict tone={word.tone} className={className}>
      {word.word}
    </Verdict>
  ) : null;
}

function Readings({ items }: { items: Array<Reading | null> }) {
  const rows = items.filter((item): item is Reading => Boolean(item));
  if (!rows.length) return null;
  return (
    <ul className="flex flex-col">
      {rows.map((row) => (
        <li key={row.statement} className="border-b border-oa-border px-3.5 py-2.5 text-[14px] leading-5 text-oa-fg last:border-b-0 sm:px-4">
          {/* The statement only: good and watch come from the page's signals (lib/stock-signals.ts), not from a second
              set of thresholds here, so the tabs never disagree with the tally by the call. */}
          <span className="min-w-0 text-pretty">{row.statement}</span>
        </li>
      ))}
    </ul>
  );
}

/** The instruments job writes "X tracked in the US core universe." when it has no profile. That is not a description. */
function realDescription(text: string | null | undefined): boolean {
  const clean = String(text ?? "").trim();
  return clean.length >= 60 && !/tracked in the .* universe/i.test(clean);
}

/** Banks, insurers and lenders: free cash flow, net cash, debt and cash-flow multiples mislead for them. */
function balanceSheetBusiness(data: SectionData): boolean {
  return isBalanceSheetFinancial({ sector: data.stock.sector, industry: data.stock.industry, ticker: data.stock.ticker });
}

/** The multiples a reader can compare. Price to free cash flow and EV / EBITDA mean nothing for a bank. */
function multipleRows(data: SectionData) {
  const { facts, fundamentals } = data;
  const balanceSheet = balanceSheetBusiness(data);
  return valuationRows({
    pe: fundamentals?.pe_ttm ?? facts?.quick_stats?.pe_ttm,
    forwardPe: facts?.valuation?.forward_pe,
    priceToSales: facts?.valuation?.price_to_sales,
    priceToFcf: balanceSheet ? null : facts?.valuation?.price_to_fcf,
    evToEbitda: balanceSheet ? null : facts?.valuation?.ev_to_ebitda,
    sectorMetrics: data.intelPro?.pillars?.valuation?.metrics,
  });
}

function hasHistory(data: SectionData): boolean {
  return chronologicalHistory(data.facts?.financial_history).filter((row) => fin(row.revenue) || fin(row.eps_diluted)).length >= 2;
}

function scoredPillars(data: SectionData) {
  const pillars = data.intelPro?.pillars;
  if (!pillars) return [];
  return (["growth", "quality", "valuation", "momentum"] as const)
    .map((key) => ({ key, pillar: pillars[key] }))
    .filter(({ pillar }) => pillar && fin(pillar.score) && pillar.confidence !== "insufficient" && pillar.verdict !== "insufficient data");
}

/** Which sections have real content. Empty ones are dropped from the page and the rail. */
export function sectionAvailability(data: SectionData): Record<SectionId, boolean> {
  const { facts, technicals } = data;
  const hasValuation =
    multipleRows(data).length > 0 ||
    Boolean(data.multiple) ||
    fin(facts?.analyst?.target_price);
  const hasTechnicals =
    fin(technicals?.rsi_14?.value) ||
    fin(technicals?.moving_averages?.sma_50) ||
    fin(technicals?.moving_averages?.sma_200) ||
    fin(facts?.returns?.one_year_pct) ||
    fin(facts?.returns?.one_month_pct) ||
    fin(facts?.returns?.three_month_pct) ||
    Boolean(data.trend?.length);
  return {
    overview:
      realDescription(data.stock.description) ||
      Boolean(facts?.financials?.revenue) ||
      Boolean(facts?.business_segments?.items?.length) ||
      scoredPillars(data).length > 0,
    financials: hasHistory(data) || (!balanceSheetBusiness(data) && fin(facts?.balance?.cash_and_investments) && fin(facts?.balance?.total_debt)),
    valuation: hasValuation,
    earnings: Boolean(data.earnings.next || data.earnings.past.length || data.earnings.intel || data.earnings.pre),
    // US stocks always get the section: it says what we hold and what we do not.
    ownership: data.market === "US" || Boolean(facts?.institutions?.top_holders?.length),
    // Removed (owner, Nov 30: "just remove the news part, I don't want it"); toSectionData sends no headlines.
    news: false,
    technicals: hasTechnicals,
    peers: data.peers.length > 0,
  };
}

// ─── Overview ────────────────────────────────────────────────────────────────

export function OverviewSection({ data }: SectionProps) {
  const { stock, facts, currency } = data;
  // The header's yield (annual dividend over today's price); the stored one was worked out at an older price.
  const yieldPct = data.fundamentals?.dividend_yield_pct ?? facts?.dividends?.yield_pct;
  const description = realDescription(stock.description) ? clipText(stock.description!, 460) : null;
  const fin0 = facts?.financials;
  const history = chronologicalHistory(facts?.financial_history);
  const latest = history[history.length - 1];
  const pillars = scoredPillars(data);
  const overall = data.intelPro?.overall;
  const segments = facts?.business_segments?.items ?? [];
  const regions = facts?.geographic_mix?.items ?? [];
  const balanceSheet = balanceSheetBusiness(data);
  const readings = overviewReadings(facts, currency, balanceSheet);

  // Each figure against its sector's middle figure, with one word for how it compares (owner, Nov 30: "these things
  // don't mean anything unless I have comparison from rivals or sector"). Revenue carries its growth, net income its margin.
  const stats = keyFigures({ facts, latest, yieldPct, balanceSheet, currency, medians: data.sectorMedians });

  return (
    // No sentence under the title: it restated the readings right below (owner rule 8).
    <ReportSection id="overview">
      {/* The Overview's lead (owner, Nov 30: "Expand and highlight this"): the overall score as a gauge, then the pillars. */}
      {pillars.length ? (
        <ScoreHero
          overall={overall && fin(overall.score) && overall.confidence !== "insufficient" ? overall : null}
          pillars={pillars}
          rows={pillarRows(
            pillars.map(({ key }) => key),
            data,
            balanceSheet,
          )}
          sector={data.intelPro?.sector_label?.trim() || stock.sector?.trim() || null}
        />
      ) : data.scoreLocked ? (
        <Panel label="Fundamentals score">
          <div className="p-3.5 sm:p-4">
            <UnlockCard plan={data.plan} ticker={stock.ticker} title={`How ${stock.ticker} scores against its sector, out of 100`} rows={2} />
          </div>
        </Panel>
      ) : null}

      {description ? (
        <Panel label="What it does" meta={[stock.exchange, stock.country].filter(Boolean).join(" · ") || undefined}>
          <p className={`px-3.5 py-3 sm:px-4 ${PROSE}`}>{description}</p>
          <div className="border-t border-oa-border">
            <Readings items={readings} />
          </div>
        </Panel>
      ) : stats.length ? null : (
        // Key figures right under it say the same numbers (owner rule 8): the plain sentences only stand in for them.
        <Panel label="In plain numbers">
          <Readings items={readings} />
        </Panel>
      )}

      {stats.length ? (
        <Panel label="Key figures" meta={data.sectorMedians && stats.some((figure) => figure.sector != null) ? `vs ${data.sectorMedians.sector}` : undefined}>
          <KeyFigureTiles figures={stats} />
        </Panel>
      ) : null}

      {segments.length || regions.length ? (
        <div className={`grid gap-3 ${segments.length && regions.length ? "md:grid-cols-2" : ""}`}>
          {segments.length ? (
            <Panel label="Revenue by business" meta={facts?.business_segments?.period ? `period ending ${facts.business_segments.period}` : undefined}>
              <ShareRows
                items={segments.slice(0, 6).map((item) => ({ name: item.name, sharePct: item.share_pct, value: item.value }))}
                formatValue={(value) => compactMoney(value, currency)}
              />
            </Panel>
          ) : null}
          {regions.length ? (
            <Panel label="Revenue by region" meta={facts?.geographic_mix?.period ? `period ending ${facts.geographic_mix.period}` : undefined}>
              <ShareRows
                items={regions.slice(0, 6).map((item) => ({ name: item.name, sharePct: item.share_pct, value: item.value }))}
                formatValue={(value) => compactMoney(value, currency)}
              />
            </Panel>
          ) : null}
        </div>
      ) : null}

    </ReportSection>
  );
}

type ScoredPillar = ReturnType<typeof scoredPillars>[number];

/** The score's tone colour: a strong or solid score green, weak red, mixed muted. */
function scoreColor(verdict: string | null | undefined): string {
  return TONE_COLOR[scoreVerdict(verdict) ?? "flat"];
}

/** The overall score inside a ring that fills to it (0 to 100), in the verdict's colour. */
function ScoreRing({ score, verdict }: { score: number; verdict: string }) {
  const radius = 52;
  const length = 2 * Math.PI * radius;
  const share = Math.max(0, Math.min(100, score)) / 100;
  const color = scoreColor(verdict);
  return (
    <div className="relative size-[148px] shrink-0">
      <svg viewBox="0 0 124 124" className="size-full -rotate-90" aria-hidden="true">
        <circle cx="62" cy="62" r={radius} fill="none" stroke="var(--oa-border)" strokeWidth="9" />
        <circle cx="62" cy="62" r={radius} fill="none" stroke={color} strokeWidth="9" strokeLinecap="round" strokeDasharray={`${share * length} ${length}`} />
      </svg>
      <span aria-hidden="true" className={`${NUM} absolute inset-0 flex items-center justify-center text-[42px] font-semibold leading-none tracking-tight`} style={{ color }}>
        {Math.round(score)}
      </span>
    </div>
  );
}

/**
 * The fundamentals score as the Overview's lead: the overall score big in a ring with its word, then growth, quality,
 * valuation and momentum as four tiles (two by two on a phone), each with its score, its word and the two or three
 * measures behind it, each against its sector or the market (pillar-rows.ts).
 */
function ScoreHero({
  overall,
  pillars,
  rows,
  sector,
}: {
  overall: { score: number; verdict: string } | null;
  pillars: ScoredPillar[];
  rows: Record<ScoredPillar["key"], PillarRow[]>;
  sector: string | null;
}) {
  const color = overall ? scoreColor(overall.verdict) : null;
  return (
    <Panel label="Fundamentals score" meta={sector ? `vs ${sector} peers` : "vs sector peers"}>
      <div className={`grid ${overall ? "md:grid-cols-[14.5rem_minmax(0,1fr)]" : ""}`}>
        {overall ? (
          <div
            className="flex items-center gap-5 border-b border-oa-border px-5 py-5 md:flex-col md:justify-center md:gap-4 md:border-b-0 md:border-r"
            style={{ background: `color-mix(in srgb, ${color} 7%, transparent)` }}
          >
            <span className="sr-only">Overall score {Math.round(overall.score)} out of 100</span>
            <ScoreRing score={overall.score} verdict={overall.verdict} />
            <div className="flex flex-col gap-1.5 md:items-center">
              <p className="text-[13px] leading-5 text-oa-muted-fg">Overall, out of 100</p>
              <ScoreWord verdict={overall.verdict} className="self-start md:self-center" />
            </div>
          </div>
        ) : null}
        <div className="overflow-hidden">
          <dl className="-mb-px -mr-px grid h-[calc(100%+1px)] grid-cols-2 lg:grid-cols-4">
            {pillars.map(({ key, pillar }) => (
              <div key={key} className="flex min-w-0 flex-col border-b border-r border-oa-border px-4 py-5 sm:px-5">
                <dt className="text-[13px] font-medium capitalize leading-5 text-oa-fg">{key}</dt>
                <dd className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className={`${NUM} text-[30px] font-medium leading-9 text-oa-fg`}>{Math.round(pillar.score)}</span>
                  <ScoreWord verdict={pillar.verdict} />
                </dd>
                {rows[key]?.length ? (
                  <dd>
                    <ul className="mt-4 flex flex-col gap-3 border-t border-oa-border pt-3.5">
                      {rows[key].map((row) => (
                        <li key={row.label} className="min-w-0">
                          <p className="truncate text-[12px] leading-4 text-oa-muted-fg">{row.label}</p>
                          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[13px] leading-[18px]">
                            <span className={`${NUM} text-oa-fg`}>{row.value}</span>
                            {row.against ? <span className="text-oa-muted-fg">{row.against}</span> : null}
                            {/* Only better and worse get a mark: a neutral one beside a number reads as a minus sign. */}
                            {row.verdict === "better" || row.verdict === "worse" ? <ToneGlyph tone={VERDICT_TONE[row.verdict]} /> : null}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </dd>
                ) : null}
              </div>
            ))}
          </dl>
        </div>
      </div>
    </Panel>
  );
}

/**
 * The key figures as tiles: label, the figure big with its verdict word, and the sector's figure under it. Hairlines
 * between tiles; a short last row leaves card background, not grey slots. Rows end level (grid stretch).
 */
function KeyFigureTiles({ figures }: { figures: KeyFigure[] }) {
  const columns = keyFigureColumns(figures.length);
  const grid = columns === 4 ? "md:grid-cols-4" : columns === 3 ? "md:grid-cols-3" : "";
  return (
    <div className="overflow-hidden">
      <dl className={`-mb-px -mr-px grid grid-cols-2 ${grid}`}>
        {figures.map((figure) => (
          <div key={figure.key} className="flex min-w-0 flex-col border-b border-r border-oa-border px-3.5 py-3 sm:px-4">
            <dt className="truncate text-[12.5px] leading-4 text-oa-muted-fg">{figure.label}</dt>
            <dd className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className={`${NUM} text-[19px] font-medium leading-6 text-oa-fg`}>{figure.value}</span>
              {figure.verdict && figure.word ? <Verdict tone={VERDICT_TONE[figure.verdict]}>{figure.word}</Verdict> : null}
            </dd>
            {figure.compare ? <dd className="mt-1 text-[12.5px] leading-4 text-oa-muted-fg">{figure.compare}</dd> : null}
          </div>
        ))}
      </dl>
    </div>
  );
}

const VERDICT_TONE = { better: "up", same: "flat", worse: "down" } as const;

/** The scoring model's own word (strong, solid, mixed, weak) as a chip in its tone. */
function ScoreWord({ verdict, className = "" }: { verdict: string | null | undefined; className?: string }) {
  const tone = scoreVerdict(verdict);
  const word = String(verdict ?? "").trim();
  if (!word) return null;
  if (!tone) return <span className={`text-[12px] capitalize text-oa-muted-fg ${className}`}>{word}</span>;
  return (
    <Verdict tone={tone} className={`capitalize ${className}`}>
      {word}
    </Verdict>
  );
}

// ─── Financials ──────────────────────────────────────────────────────────────

export function FinancialsSection({ data, signals }: SectionProps) {
  const { facts, currency } = data;
  const rows = chronologicalHistory(facts?.financial_history).slice(-8);
  const label = (period: string) => shortPeriod(period);
  const money = (value: number) => compactMoney(value, "");
  // For a bank or insurer, free cash flow and cash against debt are not what they look like (lib/financial-company.ts).
  const balanceSheet = balanceSheetBusiness(data);
  const growth = growthReading(facts, currency);
  const cash = balanceSheet ? null : cashFlowReading(facts, currency);
  const lede = [growth?.statement, cash?.statement].filter(Boolean).join(" ") || null;

  // Each chart's judged figure is its signal (lib/stock-signals.ts): the latest fiscal year against the one before.
  const bars: Array<{ key: string; title: string; values: Array<number | null | undefined>; format: (value: number) => string; unit: string; signal: StockSignal | null }> = [
    { key: "revenue", title: "Revenue", values: rows.map((row) => row.revenue), format: money, unit: currency, signal: signalOf(signals, "fin.revenue") },
    { key: "net", title: "Net income", values: rows.map((row) => row.net_income), format: money, unit: currency, signal: signalOf(signals, "fin.net_income") },
    {
      key: "eps",
      title: "EPS (diluted)",
      values: rows.map((row) => row.eps_diluted),
      format: (value: number) => value.toFixed(2),
      unit: `${currency} per share`,
      signal: signalOf(signals, "fin.eps"),
    },
    { key: "fcf", title: "Free cash flow", values: rows.map((row) => (balanceSheet ? null : row.free_cash_flow)), format: money, unit: currency, signal: null },
  ].filter((chart) => chart.values.filter(fin).length >= 2);
  const marginSignal = signalOf(signals, "fin.net_margin");

  const hasMargins = rows.filter((row) => fin(row.gross_margin_pct) || fin(row.operating_margin_pct) || fin(row.profit_margin_pct)).length >= 2;
  const cashNow = balanceSheet ? null : facts?.balance?.cash_and_investments;
  const debtNow = balanceSheet ? null : facts?.balance?.total_debt;
  const balance = balanceSheet ? null : balanceReading(facts, currency);

  return (
    <ReportSection id="financials" lede={lede}>
      <div className="grid gap-3 sm:grid-cols-2">
        {bars.map((chart) => {
          const latest = [...chart.values].reverse().find(fin);
          return (
            <Panel
              key={chart.key}
              label={chart.title}
              // The judged figure first when there is one, then the unit and the latest value as always (council,
              // Nov 12: the currency and per-share units stay).
              meta={
                <span className="inline-flex flex-wrap items-center justify-end gap-x-1.5">
                  {chart.signal?.eligible && chart.signal.display ? (
                    <>
                      <SignalMeta signal={chart.signal} />
                      <span aria-hidden="true">·</span>
                    </>
                  ) : null}
                  <span>{latest != null ? `${chart.unit} · latest ${chart.format(latest)}` : chart.unit}</span>
                </span>
              }
            >
              <div className="px-3 pb-3 pt-3 sm:px-4">
                <MiniBars rows={rows.map((row, index) => ({ label: label(row.period), value: chart.values[index] }))} format={chart.format} />
              </div>
            </Panel>
          );
        })}
        {hasMargins ? (
          <Panel
            label="Margins"
            meta={
              marginSignal?.eligible && marginSignal.display ? (
                <span className="inline-flex flex-wrap items-center justify-end gap-x-1.5">
                  <SignalMeta signal={marginSignal} prefix="Net" />
                  <span aria-hidden="true">·</span>
                  <span>% of revenue</span>
                </span>
              ) : (
                "% of revenue"
              )
            }
          >
            <div className="px-3 pb-3 pt-3 sm:px-4">
              <MiniLines
                periods={rows.map((row) => label(row.period))}
                format={(value) => `${value.toFixed(0)}%`}
                series={[
                  { key: "gross", label: "Gross", color: "var(--oa-muted-fg)", values: rows.map((row) => row.gross_margin_pct) },
                  { key: "operating", label: "Operating", color: "var(--oa-primary)", values: rows.map((row) => row.operating_margin_pct) },
                  { key: "net", label: "Net", color: "var(--oa-fg)", values: rows.map((row) => row.profit_margin_pct) },
                ].filter((series) => series.values.filter(fin).length >= 2)}
              />
            </div>
          </Panel>
        ) : null}
        {fin(cashNow) && fin(debtNow) ? (
          <Panel label="Cash and debt" meta="latest balance sheet">
            <div className="px-3.5 py-3 sm:px-4">
              <CompareBars
                rows={[
                  { label: "Cash and investments", value: cashNow, color: "var(--oa-primary)" },
                  { label: "Total debt", value: debtNow, color: "var(--oa-muted-fg)" },
                ]}
                format={(value) => compactMoney(value, currency)}
              />
              {balance ? <p className="mt-3 text-pretty text-[13px] leading-5 text-oa-muted-fg">{balance.statement}</p> : null}
            </div>
          </Panel>
        ) : null}
      </div>
    </ReportSection>
  );
}

// ─── Valuation ───────────────────────────────────────────────────────────────

export function ValuationSection({ data, signals }: SectionProps) {
  const { stock, facts, fundamentals, currency, multiple: history } = data;
  const peHistory = signalOf(signals, "val.pe_history");
  const targetSignal = signalOf(signals, "val.target");
  const ratingsSignal = signalOf(signals, "val.ratings");
  const level = levelFormatter(currency);
  const target = facts?.analyst_trend?.target;
  const analyst = facts?.analyst;
  const targetLow = target?.low ?? analyst?.target_low;
  const targetHigh = target?.high ?? analyst?.target_high;
  const targetMid = target?.median ?? analyst?.target_price ?? target?.average;
  // Each multiple beside the median of the rivals the Rivals tab lists (valuation-compare.ts).
  const compared = rivalRows(data);
  const anyRivals = compared.some((row) => row.rivals != null);
  const lede = valuationVerdict({
    gaps: compared.filter((row) => row.rivals != null).map((row) => ({ key: row.key, gap: gapPct(row.value, row.rivals!) })),
    price: stock.price,
    target: targetMid,
  });
  const peLive = fundamentals?.pe_ttm;
  const peNow = fin(peLive) && peLive > 0 ? peLive : null;
  const pePercentile = history && peNow != null ? multiplePercentile(history, peNow) : null;
  const historyGapDays = history ? daysBetween(history.lastDate, data.nowIso.slice(0, 10)) : null;
  const trend = (facts?.analyst_trend?.recommendation_trend ?? [])
    .map((row) => ({
      at: parseMonthPeriod(row.period) ?? "",
      label: row.period.replace(/\s*'?\d{2,4}$/, ""),
      buy: (row.strong_buy ?? 0) + (row.buy ?? 0),
      hold: row.hold ?? 0,
      sell: (row.sell ?? 0) + (row.strong_sell ?? 0),
    }))
    .filter((row) => row.at)
    .sort((a, b) => a.at.localeCompare(b.at));

  const targetMarkers: RangeMarker[] = [];
  if (fin(targetMid)) targetMarkers.push({ key: "mid", value: targetMid, color: "var(--oa-primary)", shape: "tick", label: "Middle target" });
  targetMarkers.push({ key: "price", value: stock.price, color: "var(--oa-fg)", shape: "dot", label: "Price now" });
  const trackLow = fin(targetLow) ? Math.min(targetLow, stock.price) : null;
  const trackHigh = fin(targetHigh) ? Math.max(targetHigh, stock.price) : null;
  const cols = "grid-cols-[minmax(0,1fr)_3.75rem_3.75rem] sm:grid-cols-[minmax(0,1fr)_3.75rem_3.75rem_6.5rem]";

  // The multiples sit beside the analysts' targets (or their ratings), each half the width, so the table's columns stay close.
  const multiplesPanel = compared.length ? (
    anyRivals ? (
      <Panel label="Multiples" className="h-full">
        <div className={`grid ${cols} items-end gap-x-3 border-b border-oa-border px-3.5 py-1.5 text-[12px] leading-4 text-oa-muted-fg sm:px-4`}>
          <span />
          <span className="oa-mono text-right">{stock.ticker}</span>
          <span className="text-right">Rivals</span>
          <span className="hidden sm:block" />
        </div>
        {compared.map((row) => {
          const word = row.rivals != null ? compareWord(row.value, row.rivals) : null;
          // Cheaper in green, pricier in red, about the same plain (owner, Nov 30).
          const color = word === "cheaper" ? TONE_COLOR.up : word === "pricier" ? TONE_COLOR.down : TONE_COLOR.flat;
          return (
            <div
              key={row.key}
              title={MULTIPLE_NAMES[row.key].technical}
              className={`grid ${cols} min-h-10 items-center gap-x-3 border-b border-oa-border px-3.5 py-1.5 text-[14px] leading-5 last:border-b-0 sm:px-4`}
            >
              <span className="min-w-0 text-pretty text-oa-fg">
                {MULTIPLE_NAMES[row.key].plain}
                {/* On a phone the word sits under the name, where the word column would not fit. */}
                {word ? (
                  <span className="block text-[12px] leading-4 sm:hidden" style={{ color }}>
                    {word}
                  </span>
                ) : null}
              </span>
              <span className={`${NUM} text-right font-medium text-oa-fg`}>{multiple(row.value)}</span>
              <span className={`${NUM} text-right text-oa-muted-fg`} title={row.rivalsTitle ?? undefined}>
                {row.rivals != null ? multiple(row.rivals) : ""}
              </span>
              <span className="hidden text-[13px] font-medium sm:block" style={{ color }}>
                {word ?? ""}
              </span>
            </div>
          );
        })}
      </Panel>
    ) : (
      // No rival figures: the multiples as plain facts.
      <Panel label="Multiples" className="h-full">
        <StatGrid items={compared.map((row) => ({ label: MULTIPLE_NAMES[row.key].plain, value: multiple(row.value), title: MULTIPLE_NAMES[row.key].technical }))} />
      </Panel>
    )
  ) : null;
  const targetsPanel = fin(targetMid) ? (
            <Panel className="flex h-full flex-col" bodyClassName="flex flex-1 flex-col justify-center" label="Analyst price targets" meta={targetSignal?.eligible && targetSignal.verdict !== "neutral" ? <SignalMeta signal={{ ...targetSignal, period: "to the median target" }} /> : undefined}>
              <div className="px-3.5 py-3 sm:px-4">
                {trackLow != null && trackHigh != null && trackHigh > trackLow ? (
                  <RangeTrack low={trackLow} high={trackHigh} markers={targetMarkers} format={level} />
                ) : null}
                <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[13px] leading-5 text-oa-muted-fg">
                  <span>
                    <span aria-hidden="true" className="mr-1.5 inline-block size-2 rounded-full bg-oa-fg" />
                    Price <span className={`${NUM} text-oa-fg`}>{level(stock.price)}</span>
                  </span>
                  <span>
                    <span aria-hidden="true" className="mr-1.5 inline-block h-3 w-[3px] translate-y-0.5 rounded-full bg-oa-primary" />
                    Middle target <span className={`${NUM} text-oa-fg`}>{level(targetMid)}</span>{" "}
                    <span className={`${NUM} text-oa-muted-fg`}>({wholeGap(((targetMid - stock.price) / stock.price) * 100)})</span>
                  </span>
                </div>
                {fin(analyst?.analyst_count) && analyst.analyst_count > 0 ? (
                  <p className="mt-2 text-[13px] leading-5 text-oa-muted-fg">
                    {analyst.analyst_count} analysts{analyst.label ? `, consensus ${analyst.label.toLowerCase()}` : ""}.
                  </p>
                ) : null}
              </div>
            </Panel>
  ) : null;
  const ratingsPanel =
    trend.length >= 2 ? (
            <Panel
              className="h-full"
              label="Analyst ratings by month"
              meta={ratingsSignal?.eligible && ratingsSignal.verdict !== "neutral" ? <SignalMeta signal={{ ...ratingsSignal, period: "buy share, 3 months" }} /> : "buy · hold · sell"}
            >
              <div className="px-3 pb-3 pt-3 sm:px-4">
                <RatingColumns months={trend.slice(-6)} />
              </div>
            </Panel>
    ) : null;
  const beside = targetsPanel ?? ratingsPanel;
  const after = targetsPanel ? ratingsPanel : null;
  const pair = [multiplesPanel, beside].filter(Boolean);

  return (
    <ReportSection id="valuation" lede={lede}>
      {pair.length ? <div className={`grid items-stretch gap-3 ${pair.length > 1 ? "md:grid-cols-2" : ""}`}>{pair}</div> : null}

      {history ? (
        <Panel
          label="P/E against its own history"
          meta={`${fmtDate(history.firstDate)} to ${fmtDate(history.lastDate)}`}
        >
          <div className="grid gap-x-6 gap-y-3 px-3.5 py-3 sm:grid-cols-[minmax(0,1fr)_13rem] sm:px-4">
            <div className="min-w-0">
              <Spark
                values={history.points.map((point) => point.value)}
                reference={history.median}
                label={`Trailing P/E from ${fmtDate(history.firstDate)} to ${fmtDate(history.lastDate)}: low ${history.low.toFixed(1)}, high ${history.high.toFixed(1)}, median ${history.median.toFixed(1)}`}
              />
              <div className="mt-2 flex flex-col items-start gap-1.5 sm:flex-row sm:justify-between sm:gap-4">
              <p className="min-w-0 text-pretty text-[13px] leading-5 text-oa-muted-fg">
                {peNow != null ? (
                  <>
                    At {multiple(peNow)} earnings today, {stock.ticker} is{" "}
                    {pePercentile! >= 99.5
                      ? "above every day"
                      : pePercentile! <= 0.5
                        ? "below every day"
                        : `higher than on ${Math.round(pePercentile!)}% of the days`}{" "}
                    in this window.{" "}
                  </>
                ) : null}
                {historyGapDays != null && historyGapDays > 7 ? `Last reading ${fmtDate(history.lastDate)}.` : ""}
              </p>
              {/* Judged only over at least a year of current daily readings (lib/stock-signals.ts); otherwise nothing. */}
              <SignalFigure signal={peHistory?.verdict === "neutral" ? null : peHistory} className="shrink-0 text-[13px] sm:mt-px" />
              </div>
            </div>
            <dl className="grid grid-cols-4 gap-x-3 sm:grid-cols-2 sm:gap-y-2">
              {[
                ...(peNow != null ? [["Today", peNow] as const] : []),
                ["Median", history.median] as const,
                ["Low", history.low] as const,
                ["High", history.high] as const,
              ].map(([name, value]) => (
                <div key={name}>
                  <dt className="text-[12px] leading-4 text-oa-muted-fg">{name}</dt>
                  <dd className={`${NUM} text-[15px] font-medium leading-6 text-oa-fg`}>{multiple(value)}</dd>
                </div>
              ))}
            </dl>
          </div>
        </Panel>
      ) : null}

      {after}
    </ReportSection>
  );
}

/** The rivals the Valuation tab compares with: the peers the Rivals tab lists, not the stock itself. */
function rivalPeers(data: SectionData) {
  return data.peers.filter((peer) => peer.ticker !== data.stock.ticker).slice(0, 8);
}

const PEER_FIELD: Record<MultipleKey, "pe_ttm" | "forward_pe" | "price_to_sales" | "price_to_fcf" | "ev_to_ebitda"> = {
  pe: "pe_ttm",
  fpe: "forward_pe",
  ps: "price_to_sales",
  pfcf: "price_to_fcf",
  ev: "ev_to_ebitda",
};

/**
 * The stock's multiples, each with its rivals' median (at least two rivals with a positive figure) or, failing that,
 * the sector's average from the scorecard when one is stored. A bank gets no cash-flow multiples (multipleRows).
 */
function rivalRows(data: SectionData): Array<{ key: MultipleKey; value: number; rivals: number | null; rivalsTitle: string | null }> {
  const peers = rivalPeers(data);
  return multipleRows(data)
    .filter((row): row is typeof row & { key: MultipleKey } => row.key in MULTIPLE_NAMES)
    .map((row) => {
      const values = peers.map((peer) => peer[PEER_FIELD[row.key]]);
      const mid = median(values);
      const count = values.filter((value) => fin(value) && value > 0).length;
      if (mid != null) return { key: row.key, value: row.value, rivals: mid, rivalsTitle: `Median of ${count} rivals` };
      if (row.sector != null) return { key: row.key, value: row.value, rivals: row.sector, rivalsTitle: "Sector average" };
      return { key: row.key, value: row.value, rivals: null, rivalsTitle: null };
    });
}

// ─── Earnings ────────────────────────────────────────────────────────────────

const OUTLOOK_WORDS: Record<string, string> = { beat: "a beat", inline: "in line", miss: "a miss" };
const MOVE_WORDS: Record<string, string> = { rally: "a rally", fade: "a selloff", chop: "a choppy reaction" };

export function EarningsSection({ data }: SectionProps) {
  const { stock, earnings, currency } = data;
  const today = todayET(Number.isFinite(Date.parse(data.nowIso)) ? Date.parse(data.nowIso) : Date.now());
  const next = earnings.next;
  const nextIn = next ? daysBetween(today, next.event_date) : null;
  const upcoming = next && nextIn != null && nextIn >= 0 ? next : null;
  const report = earnings.intel?.report;
  const pre = earnings.pre?.report;
  // The latest report that has happened, from the calendar's figures (earnings-history.ts), or our write-up's day.
  const last = data.reports[0] ?? null;
  const intelDay = earnings.intel && earnings.intel.event_date.slice(0, 10) <= today ? earnings.intel.event_date.slice(0, 10) : null;
  const lastDay = [last?.date, intelDay].filter((day): day is string => Boolean(day)).sort().pop() ?? null;
  const lastRow = last && last.date === lastDay ? last : null;
  // Our write-up belongs to this report only when it is about the same day.
  const writeUp = earnings.intel && intelDay === lastDay ? earnings.intel : null;
  // The day's move from the closes; when the chart does not reach back to it, the move our write-up states.
  const lastMove = lastRow?.movePct ?? (writeUp && !earnings.intelLocked ? writtenMove(report?.facts?.price_reaction) : null);
  const headline = [surpriseWords(lastRow?.surprisePct ?? null), moveWords(lastMove, lastRow?.time ?? null)].filter(Boolean).join(" · ");
  const guidance = writeUp && !earnings.intelLocked ? realGuidance(report?.facts?.guidance_signal) : null;
  // Earlier reports only: the latest one is said above, once (owner rule 1).
  // Earlier reports with their result in: a row that only has the estimate says nothing (owner, Nov 30).
  const earlier = data.reports.filter((row) => row.date !== lastDay && row.actual != null && row.surprisePct != null);
  const when = (time: string | null | undefined) => (time === "bmo" ? "before the open" : time === "amc" ? "after the close" : "during market hours");
  // The write-up inline (owner, Nov 30: "put the entire earnings info there"), without what the figures above already
  // say: its EPS line only when we have no figures, its price line only when we have no move (owner rule 1).
  const open = writeUp && !earnings.intelLocked ? writeUp.report : null;
  // Figures the card already says: a write-up line that repeats one is left out.
  const shown = [lastRow?.actual, lastRow?.estimate, lastRow?.surprisePct, lastMove];
  const plain = (text: string | null | undefined) => {
    const clean = String(text ?? "").trim();
    return clean && !repeatsFigure(clean, shown) ? clipText(clean, 220) : null;
  };
  const summary = open?.summary
    ? // Sentences end at a stop followed by a space and a capital, so "$1.49" stays whole.
      open.summary
        .split(/(?<=[.!?])\s+(?=[A-Z"“'(])/)
        .map((sentence) => sentence.trim())
        .filter((sentence) => sentence && !repeatsFigure(sentence, shown))
        .join(" ")
    : "";
  const happened = open
    ? [
        lastRow?.actual == null ? plain(open.facts?.reported_vs_expected) : null,
        lastRow?.movePct == null && lastMove == null ? plain(open.facts?.price_reaction) : null,
        plain(open.facts?.post_earnings_narrative),
        plain(open.interpretation?.what_changed),
        plain(open.interpretation?.what_market_is_pricing),
        plain(open.interpretation?.fundamental_implication),
      ].filter((line): line is string => Boolean(line)).slice(0, 4)
    : [];
  const watch = open ? (open.decision_guide?.key_monitor_list ?? []).map(plain).filter((line): line is string => Boolean(line)).slice(0, 5) : [];
  // The write-up's three cases for the next one to three months, bull to bear, each with its odds.
  const CASE_ORDER = { bull: 0, base: 1, bear: 2 } as const;
  const scenarios = open
    ? (open.scenarios_30_90d ?? [])
        .filter((item) => item && item.case in CASE_ORDER && fin(item.probability_pct) && String(item.thesis ?? "").trim())
        .sort((a, b) => CASE_ORDER[a.case] - CASE_ORDER[b.case])
        .slice(0, 3)
    : [];
  const guide = open
    ? [
        { label: "If you own it", text: plain(open.decision_guide?.for_holders) },
        { label: "If you're watching", text: plain(open.decision_guide?.for_watchers) },
      ].filter((line): line is { label: string; text: string } => Boolean(line.text))
    : [];
  // EPS by fiscal year, the last six with a figure (the stored history, not the calendar).
  const epsYears = chronologicalHistory(data.facts?.financial_history)
    .filter((row) => fin(row.eps_diluted))
    .slice(-6);
  // EPS reported against expected, oldest first, for the chart: every report that has both figures.
  const epsRows = data.reports
    .filter((row): row is typeof row & { actual: number; estimate: number } => row.actual != null && row.estimate != null)
    .slice(0, 8)
    .reverse();

  if (!upcoming && !lastDay && !pre) {
    return (
      <ReportSection id="earnings">
        <Panel>
          <Missing>No report dates for {stock.ticker} yet.</Missing>
        </Panel>
      </ReportSection>
    );
  }

  return (
    <ReportSection id="earnings">
      <Panel>
        {upcoming ? (
          <p className="px-3.5 py-3 text-[15px] font-medium leading-6 text-oa-fg sm:px-4">
            Next: {fmtDate(upcoming.event_date, false)}
            <span className="font-normal text-oa-muted-fg">
              {" · "}
              {relativeDays(nextIn!)}
              {" · "}
              {when(upcoming.time)}
              {fin(upcoming.eps_estimate) ? ` · expect ${perShare(upcoming.eps_estimate, currency)} a share` : ""}
            </span>
          </p>
        ) : null}

        {lastDay ? (
          <div className={`px-3.5 py-3 sm:px-4 ${upcoming ? "border-t border-oa-border" : ""}`}>
            <p className="text-[12.5px] leading-4 text-oa-muted-fg">Last report · {fmtDate(lastDay, false)}</p>
            {headline ? (
              <p className="mt-1 flex items-center gap-2 text-[16px] font-medium leading-6 text-oa-fg">
                {lastRow?.surprisePct != null && Math.round(lastRow.surprisePct) !== 0 ? <ToneGlyph tone={lastRow.surprisePct > 0 ? "up" : "down"} /> : null}
                <span>{headline}</span>
              </p>
            ) : null}
            {lastRow?.actual != null && lastRow.estimate != null ? (
              <p className={`mt-0.5 ${MUTED}`}>
                {perShare(lastRow.actual, currency)} vs {perShare(lastRow.estimate, currency)} expected
              </p>
            ) : null}
            {guidance ? <p className={`mt-0.5 ${MUTED}`}>Guidance: {clipText(guidance, 160)}</p> : null}
            {summary ? <p className={`mt-2.5 max-w-[72ch] ${PROSE}`}>{clipText(summary, 480)}</p> : null}
            {happened.length ? (
              <ul className="mt-2 flex max-w-[80ch] list-disc flex-col gap-1 pl-4 text-[14px] leading-5 text-oa-fg marker:text-oa-muted-fg">
                {happened.slice(0, 3).map((line) => (
                  <li key={line} className="text-pretty">
                    {line}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}

        {epsRows.length >= 2 ? (
          <div className="border-t border-oa-border">
            <p className="px-3.5 pt-3 text-[14px] font-medium leading-5 text-oa-fg sm:px-4">EPS against expected</p>
            <EpsChart rows={epsRows} format={(value) => perShare(value, currency)} />
          </div>
        ) : null}

        {earlier.length >= 2 ? (
          <div className="border-t border-oa-border">
            <div className="grid grid-cols-[5.5rem_minmax(0,1fr)_minmax(0,1fr)] gap-x-3 border-b border-oa-border px-3.5 py-1.5 text-[12px] leading-4 text-oa-muted-fg sm:px-4">
              <span>Past reports</span>
              <span className="text-right">EPS vs expected</span>
              <span className="text-right">Stock that day</span>
            </div>
            {earlier.map((row) => (
              <div
                key={row.date}
                title={row.actual != null && row.estimate != null ? `${perShare(row.actual, currency)} vs ${perShare(row.estimate, currency)} expected` : row.estimate != null ? `${perShare(row.estimate, currency)} expected` : undefined}
                className="grid min-h-9 grid-cols-[5.5rem_minmax(0,1fr)_minmax(0,1fr)] items-center gap-x-3 border-b border-oa-border px-3.5 py-1.5 text-[14px] leading-5 last:border-b-0 sm:px-4"
              >
                <span className={`${NUM} text-oa-fg`}>{fmtDate(row.date, row.date.slice(0, 4) !== today.slice(0, 4))}</span>
                <span className="text-right">
                  {row.surprisePct != null ? <MovePct value={row.surprisePct} words={["beat", "missed"]} /> : null}
                </span>
                <span className="text-right">{row.movePct != null ? <MovePct value={row.movePct} /> : null}</span>
              </div>
            ))}
          </div>
        ) : null}

        {data.preLocked && data.plan !== "pro" ? (
          <div className="border-t border-oa-border px-1.5 py-2.5 sm:px-4">
            <TabLock
              feature="pre_earnings_read"
              plan={data.plan}
              ticker={stock.ticker}
              label={data.plan === "anon" ? "Sign in to read what this report has to show" : "Read what this report has to show with Pro"}
            />
          </div>
        ) : null}

        {writeUp ? (
          <p className="border-t border-oa-border px-3.5 py-2.5 sm:px-4">
            {earnings.intelLocked ? (
              <MoreLink href="/pricing">Our write-up is part of Pro</MoreLink>
            ) : (
              <MoreLink href={`/calendar/earnings/${encodeURIComponent(stock.ticker)}`}>Read our write-up</MoreLink>
            )}
          </p>
        ) : null}
      </Panel>

      {scenarios.length ? (
        <div className={`grid items-stretch gap-3 ${scenarios.length === 3 ? "md:grid-cols-3" : scenarios.length === 2 ? "md:grid-cols-2" : ""}`}>
          {scenarios.map((item) => (
            <Panel key={item.case} label={item.case === "bull" ? "Bull case" : item.case === "bear" ? "Bear case" : "Base case"} className="flex h-full flex-col" bodyClassName="flex flex-1 flex-col px-3.5 py-3 sm:px-4">
              <p className={`${NUM} text-[24px] font-medium leading-8`} style={{ color: item.case === "bull" ? TONE_COLOR.up : item.case === "bear" ? TONE_COLOR.down : "var(--oa-fg)" }}>
                {Math.round(item.probability_pct)}%
              </p>
              <p className="mt-1 text-pretty text-[14px] leading-5 text-oa-fg">{clipText(item.thesis, 170)}</p>
              {item.invalidators?.length ? (
                <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-2.5">
                  <span className="text-[12px] leading-4 text-oa-muted-fg">Breaks if</span>
                  {item.invalidators.slice(0, 3).map((chip) => (
                    <span key={chip} title={chip} className="max-w-full truncate rounded-full border border-oa-border px-2 py-0.5 text-[12px] leading-4 text-oa-muted-fg">
                      {clipText(chip, 48)}
                    </span>
                  ))}
                </div>
              ) : null}
            </Panel>
          ))}
        </div>
      ) : null}

      {watch.length || guide.length || epsYears.length >= 2 ? (
        <div className={`grid items-stretch gap-3 ${(watch.length || guide.length) && epsYears.length >= 2 ? "md:grid-cols-2" : ""}`}>
          {watch.length || guide.length ? (
            <Panel label="What to watch next report" className="flex h-full flex-col" bodyClassName="flex flex-1 flex-col">
              {watch.length ? (
                <div className="flex flex-wrap gap-1.5 px-3.5 py-3 sm:px-4">
                  {watch.map((chip) => (
                    <span key={chip} className="rounded-lg border border-oa-border bg-oa-bg px-2.5 py-1 text-[13px] leading-5 text-oa-fg">
                      {chip}
                    </span>
                  ))}
                </div>
              ) : null}
              {guide.length ? (
                <div className={`mt-auto ${watch.length ? "border-t border-oa-border" : ""}`}>
                  {guide.map((line) => (
                    <p key={line.label} className="border-b border-oa-border px-3.5 py-2 text-[14px] leading-5 text-oa-fg last:border-b-0 sm:px-4">
                      <span className="font-medium">{line.label}: </span>
                      <span className="text-pretty">{line.text}</span>
                    </p>
                  ))}
                </div>
              ) : null}
            </Panel>
          ) : null}
          {epsYears.length >= 2 ? (
            <Panel label="EPS by year" meta={`${currency} per share`} className="flex h-full flex-col" bodyClassName="flex flex-1 flex-col justify-end">
              <div className="px-3 pb-3 pt-3 sm:px-4">
                <MiniBars rows={epsYears.map((row) => ({ label: shortPeriod(row.period), value: row.eps_diluted }))} format={(value) => value.toFixed(2)} />
              </div>
            </Panel>
          ) : null}
        </div>
      ) : null}

      {pre ? (
        <Panel label="Going in">
          <div className="px-3.5 py-3 sm:px-4">
            <h3 className="text-[16px] font-medium leading-6 text-oa-fg">{pre.headline}</h3>
            <p className={`mt-1 ${PROSE}`}>{pre.summary}</p>
            {pre.call?.eps_outlook && OUTLOOK_WORDS[pre.call.eps_outlook] ? (
              <p className="mt-2 text-[14px] leading-5 text-oa-muted-fg">
                Our lean: {OUTLOOK_WORDS[pre.call.eps_outlook]} on EPS
                {pre.call.post_print_move && MOVE_WORDS[pre.call.post_print_move] ? `, then ${MOVE_WORDS[pre.call.post_print_move]}` : ""}. It can be wrong.
              </p>
            ) : null}
          </div>
          {pre.setup?.key_bull_case?.length || pre.setup?.key_bear_case?.length ? (
            <div className="grid border-t border-oa-border md:grid-cols-2">
              {pre.setup?.key_bull_case?.length ? (
                <div className="border-b border-oa-border px-3.5 py-3 sm:px-4 md:border-b-0 md:border-r">
                  <h4 className="oa-label">What could go right</h4>
                  <ul className="mt-1.5 flex list-disc flex-col gap-1 pl-4 text-[14px] leading-5 text-oa-fg marker:text-oa-muted-fg">
                    {pre.setup.key_bull_case.slice(0, 3).map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {pre.setup?.key_bear_case?.length ? (
                <div className="px-3.5 py-3 sm:px-4">
                  <h4 className="oa-label">What could go wrong</h4>
                  <ul className="mt-1.5 flex list-disc flex-col gap-1 pl-4 text-[14px] leading-5 text-oa-fg marker:text-oa-muted-fg">
                    {pre.setup.key_bear_case.slice(0, 3).map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : null}
        </Panel>
      ) : null}
    </ReportSection>
  );
}

/** "▲ 5%" in green or "▼ 1.8%" in red, with the word for screen readers ("beat", "missed"; "up", "down" by default). */
function MovePct({ value, words = ["up", "down"] }: { value: number; words?: [string, string] }) {
  const up = value >= 0;
  const size = Math.abs(value);
  return (
    <span className={`${NUM} inline-flex items-center justify-end gap-1`} style={{ color: size < 0.05 ? TONE_COLOR.flat : up ? TONE_COLOR.up : TONE_COLOR.down }}>
      {size >= 0.05 ? <ToneGlyph tone={up ? "up" : "down"} decorative /> : null}
      <span className="sr-only">{up ? words[0] : words[1]} </span>
      {size.toFixed(size >= 10 ? 0 : 1)}%
    </span>
  );
}

// ─── Ownership ───────────────────────────────────────────────────────────────

const FUND_ACTION: Record<string, { label: string; tone: Tone | "primary" }> = {
  new: { label: "New", tone: "primary" },
  added: { label: "Added", tone: "up" },
  trimmed: { label: "Cut", tone: "down" },
  held: { label: "Held", tone: "flat" },
};

/** One-line row for the ownership lists: name with a short note, the action chip, the amount and the day. */
const OWNER_ROW = "grid min-h-10 grid-cols-[minmax(0,1fr)_auto_4.5rem] items-center gap-x-3 border-b border-oa-border px-3.5 py-1.5 text-[14px] leading-5 last:border-b-0 sm:grid-cols-[minmax(0,1fr)_auto_4.75rem_4.5rem] sm:px-4";
const OWNER_LINK = "outline-none transition-colors hover:bg-oa-accent focus-visible:bg-oa-accent";

function OwnerRowBody({ name, note, chip, amount, day }: { name: string; note?: string | null; chip: ReactNode; amount: string; day: string }) {
  return (
    <>
      <span className="min-w-0 truncate">
        <span className="font-medium text-oa-fg">{name}</span>
        {note ? <span className="text-oa-muted-fg"> · {note}</span> : null}
      </span>
      {chip}
      <span className={`${NUM} text-right text-oa-fg`}>{amount}</span>
      <span className="hidden text-right text-[13px] text-oa-muted-fg sm:block">{day}</span>
    </>
  );
}

/**
 * The top of a group's card: one big figure and one short line. The footnote (where the figures come from) is the
 * block's title, never a line under it.
 */
function OwnerSummary({ figure, line, title, tone }: { figure: string; line?: ReactNode; title?: string; tone?: Tone | null }) {
  return (
    <div title={title} className="px-3.5 py-3 sm:px-4">
      <p className={`${NUM} flex items-center gap-1.5 text-[20px] font-medium leading-7 text-oa-fg`}>
        {tone && tone !== "flat" ? <ToneGlyph tone={tone} /> : null}
        {figure}
      </p>
      {line ? <p className="mt-0.5 text-pretty text-[13px] leading-5 text-oa-muted-fg">{line}</p> : null}
      {title ? <span className="sr-only">{title}</span> : null}
    </div>
  );
}

type OwnerGroupKey = "insiders" | "funds" | "congress";

function congressRange(low: number | null, high: number | null): string {
  if (low != null && high != null) return low === high ? compactMoney(low, "$") : `${compactMoney(low, "$")}–${compactMoney(high, "$")}`;
  if (low != null) return `${compactMoney(low, "$")}+`;
  return "Not disclosed";
}

export function OwnershipSection({ data }: SectionProps) {
  const { stock, facts, ownership, congress, currency } = data;
  const today = todayET(Number.isFinite(Date.parse(data.nowIso)) ? Date.parse(data.nowIso) : Date.now());
  const funds = ownership.funds;
  const insiders = ownership.insiders;
  const institutions = facts?.institutions;
  const holders = (institutions?.top_holders ?? []).filter((row) => row.name);
  const recentCongress = (congress ?? []).filter((trade) => {
    const days = daysBetween(trade.transaction_date, today);
    return days != null && days <= 365;
  });
  const us = data.market === "US";

  // The totals come from the server over every row, open to everyone; the rows only travel when the viewer may see
  // them (section-data.ts, lib/entitlements.ts `ownership_detail`), so a locked tab gets empty lists here.
  const insiderRows = insiders ? biggestInsiders(insiders.rows) : [];
  const insiderSum = ownership.insiderTotals ?? insiderSummary([]);
  const fundMoves = funds ? biggestFunds(funds.rows, funds.exits) : [];
  const congressSum = ownership.congressTotals ?? congressSummary([]);
  const congressRows = congressSum.small ? [] : biggestCongress(recentCongress).filter((trade) => (trade.amount_high ?? trade.amount_low ?? 0) >= CONGRESS_LIST_MIN);

  const lede = ownershipVerdict([
    insiderWord(insiderSum),
    funds ? fundWord(funds.added, funds.cut) : null,
    congressWord(congressSum),
  ]);
  const day = (iso: string | null | undefined) => (iso ? dayWords(iso, today) : "");

  const summaries: Partial<Record<OwnerGroupKey, ReactNode>> = {};
  if (us && insiders && insiderSum.trades > 0) {
    const selling = insiderSum.sold >= insiderSum.bought;
    summaries.insiders = (
      <OwnerSummary
        figure={selling ? `${compactMoney(insiderSum.sold, "$")} sold` : `${compactMoney(insiderSum.bought, "$")} bought`}
        tone={insiderSum.sold > 2 * insiderSum.bought ? "down" : insiderSum.bought > 2 * insiderSum.sold ? "up" : null}
        line={[
          selling
            ? `${insiderSum.sellers} ${insiderSum.sellers === 1 ? "seller" : "sellers"}`
            : `${insiderSum.buyers} ${insiderSum.buyers === 1 ? "buyer" : "buyers"}`,
          selling
            ? insiderSum.bought > 0
              ? `${compactMoney(insiderSum.bought, "$")} bought`
              : "none bought"
            : insiderSum.sold > 0
              ? `${compactMoney(insiderSum.sold, "$")} sold`
              : "none sold",
        ].join(" · ")}
        title={`Open-market trades${insiders.since ? ` since ${fmtDate(insiders.since)}` : ""}, from SEC Form 4 filings.`}
      />
    );
  }
  if (us && funds && (funds.holderCount > 0 || funds.added > 0 || funds.cut > 0)) {
    summaries.funds = (
      <OwnerSummary
        figure={`${funds.added} added · ${funds.cut} cut`}
        tone={funds.added > funds.cut ? "up" : funds.cut > funds.added ? "down" : null}
        line={ownership.fundNote ?? `${funds.holderCount} ${funds.holderCount === 1 ? "fund holds" : "funds hold"} it`}
        title="Long positions at quarter end, from 13F filings made up to 45 days later."
      />
    );
  }
  if (congress != null && congressSum.trades > 0) {
    summaries.congress = (
      <OwnerSummary
        figure={`${congressSum.buys} ${congressSum.buys === 1 ? "buy" : "buys"} · ${congressSum.sales} ${congressSum.sales === 1 ? "sale" : "sales"}`}
        line={`${congressRange(congressSum.low, congressSum.high)}${congressSum.small ? ", small" : ""}`}
        title="Last 12 months. Amounts are disclosed as ranges, up to 45 days after the trade."
      />
    );
  }

  const rowsBy: Partial<Record<OwnerGroupKey, ReactNode[]>> = {};
  if (us && insiderRows.length) {
    rowsBy.insiders = insiderRows.map((row) => {
              const buy = row.action === "buy";
              const title = [
                row.role,
                row.shares != null ? `${compactNumber(row.shares)} shares` : null,
                row.price != null ? `at ${currency}${row.price.toFixed(2)}` : null,
                `traded ${fmtDate(row.transactionDate)}`,
                row.filedDate ? `filed ${fmtDate(row.filedDate)}` : null,
                row.planned ? "under a 10b5-1 plan" : null,
              ]
                .filter(Boolean)
                .join(" · ");
              const body = (
                <OwnerRowBody
                  name={row.insider}
                  note={shortRole(row.role)}
                  chip={<Tag tone={buy ? "up" : "down"}>{buy ? "Bought" : "Sold"}</Tag>}
                  amount={row.valueUsd != null ? compactMoney(row.valueUsd, currency) : row.shares != null ? `${compactNumber(row.shares)} sh` : ""}
                  day={day(row.transactionDate)}
                />
              );
              return row.sourceUrl ? (
                <a key={row.id} href={row.sourceUrl} target="_blank" rel="noopener noreferrer" title={title} className={`${OWNER_ROW} ${OWNER_LINK}`}>
                  {body}
                </a>
              ) : (
                <div key={row.id} title={title} className={OWNER_ROW}>
                  {body}
                </div>
              );
            });
  }
  if (us && fundMoves.length) {
    rowsBy.funds = fundMoves.map((move) => {
              const row = move.row;
              if (move.kind === "exit") {
                const exit = move.row;
                return (
                  <AppLink
                    key={`exit-${exit.slug}`}
                    href={exit.href}
                    title={[exit.manager, exit.quarter || fmtDate(exit.reportDate), exit.prevPortfolioPct != null ? `was ${exit.prevPortfolioPct.toFixed(1)}% of the fund` : null, exit.filedDate ? `filed ${fmtDate(exit.filedDate)}` : null].filter(Boolean).join(" · ")}
                    className={`${OWNER_ROW} ${OWNER_LINK}`}
                  >
                    <OwnerRowBody name={exit.fund} note={fundWho("", exit.manager) || null} chip={<Tag tone="down">Sold out</Tag>} amount="" day={exit.quarter} />
                  </AppLink>
                );
              }
              const position = move.row;
              const action = position.action ? FUND_ACTION[position.action] : null;
              return (
                <AppLink
                  key={position.slug}
                  href={position.href}
                  title={[
                    position.manager,
                    position.quarter || fmtDate(position.reportDate),
                    position.portfolioPct != null ? `${position.portfolioPct.toFixed(1)}% of the fund` : null,
                    position.changePct != null && position.action !== "new" ? `${signedPct(position.changePct, 0)} shares` : null,
                    position.filedDate ? `filed ${fmtDate(position.filedDate)}` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  className={`${OWNER_ROW} ${OWNER_LINK}`}
                >
                  <OwnerRowBody
                    name={row.fund}
                    note={fundWho("", position.manager) || null}
                    chip={action ? <Tag tone={action.tone}>{action.label}</Tag> : <span />}
                    amount={position.valueUsd != null ? compactMoney(position.valueUsd, currency) : position.portfolioPct != null ? `${position.portfolioPct.toFixed(1)}%` : ""}
                    day={position.quarter}
                  />
                </AppLink>
              );
            });
  }
  if (congressRows.length) {
    rowsBy.congress = congressRows.map((trade) => {
              const buy = trade.tx_type === "buy";
              const sell = trade.tx_type === "sell";
              return (
                <Link
                  prefetch={false}
                  key={trade.trade_id}
                  href={data.followSlugs.includes(trade.person_id) ? `/follow/${trade.person_id}` : "/follow?tab=congress"}
                  title={[
                    trade.chamber ? trade.chamber.charAt(0).toUpperCase() + trade.chamber.slice(1) : null,
                    `traded ${fmtDate(trade.transaction_date)}`,
                    trade.disclosure_date ? `disclosed ${fmtDate(trade.disclosure_date)}` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  className={`${OWNER_ROW} ${OWNER_LINK}`}
                >
                  <OwnerRowBody
                    name={trade.person_name}
                    note={[trade.party, trade.state].filter(Boolean).join("-") || null}
                    chip={<Tag tone={buy ? "up" : sell ? "down" : "flat"}>{buy ? "Bought" : sell ? "Sold" : "Traded"}</Tag>}
                    amount={congressRange(trade.amount_low, trade.amount_high)}
                    day={day(trade.transaction_date)}
                  />
                </Link>
              );
            });
  }

  // One card per group: its figure on top, its rows under it, the link to all of them in the header.
  const groups = (
    [
      { key: "insiders", label: "Insiders", link: <MoreLink href="/follow?tab=insiders">All insider trades</MoreLink> },
      { key: "funds", label: "Funds we follow", link: <MoreLink href="/follow">All funds</MoreLink> },
      { key: "congress", label: "Congress", link: <MoreLink href="/follow?tab=congress">All congressional trades</MoreLink> },
    ] as Array<{ key: OwnerGroupKey; label: string; link: ReactNode }>
  )
    .filter((group) => summaries[group.key])
    .map((group) => {
      const rows = rowsBy[group.key] ?? [];
      // Locked: where the rows would be, a teaser in counts (owner-summary.ts) over placeholder rows; a group with
      // nothing a Pro reader would see either (all small congressional trades) gets no lock.
      const lockTitle = !ownership.detailLocked
        ? null
        : group.key === "insiders"
          ? insiderSum.trades > 0
            ? insiderTeaser(insiderSum, (value) => compactMoney(value, "$"))
            : null
          : group.key === "funds"
            ? funds && (funds.holderCount > 0 || funds.added > 0 || funds.cut > 0)
              ? fundTeaser(funds.added, funds.cut, funds.holderCount)
              : null
            : ownership.congressListed > 0
              ? congressTeaser(ownership.congressListed)
              : null;
      return { ...group, summary: summaries[group.key]!, rows, lockTitle, size: lockTitle ? 3 : rows.length };
    });
  const card = (group: (typeof groups)[number]) => (
    <Panel key={group.key} label={group.label} meta={group.link} className="flex h-full flex-col" bodyClassName="flex flex-1 flex-col">
      {group.summary}
      {group.lockTitle && ownership.plan !== "pro" ? (
        <LockedRows feature="ownership_detail" plan={ownership.plan} ticker={stock.ticker} title={group.lockTitle} />
      ) : group.rows.length ? (
        <div className="border-t border-oa-border">
          <TopRows track={{ section: "ownership", ticker: stock.ticker }} rows={group.rows} />
        </div>
      ) : null}
    </Panel>
  );

  const nothing = !groups.length && !holders.length;
  return (
    <ReportSection id="ownership" lede={lede}>
      {/* Side by side when two groups show about as many rows, else full width (owner-summary.ts pairOwnerGroups). */}
      {pairOwnerGroups(groups).map((pair) =>
        pair.length > 1 ? (
          <div key={pair.map((group) => group.key).join("-")} className="grid items-stretch gap-3 md:grid-cols-2">
            {pair.map(card)}
          </div>
        ) : (
          card(pair[0]!)
        ),
      )}

      {nothing ? (
        <Panel>
          <Missing>
            No insider, fund or congressional trades in {stock.ticker} lately.{" "}
            <MoreLink href="/follow">See who we follow</MoreLink>
          </Missing>
        </Panel>
      ) : null}

      {holders.length ? (
        <Panel label="Largest institutional holders">
          <div className="grid grid-cols-[minmax(0,1fr)_5.5rem_4.5rem] gap-x-3 border-b border-oa-border px-3.5 py-1.5 text-[11px] uppercase leading-4 tracking-[0.06em] text-oa-muted-fg sm:grid-cols-[minmax(0,1fr)_6.5rem_5rem_6rem] sm:px-4">
            <span>Holder</span>
            <span className="text-right">Shares</span>
            <span className="text-right">Change</span>
            <span className="hidden text-right sm:block">Reported</span>
          </div>
          {holders.slice(0, 5).map((row) => {
            const change = Number(String(row.change_pct ?? "").replace(/[%,\s]/g, ""));
            return (
              <div
                key={row.name}
                className="grid min-h-9 grid-cols-[minmax(0,1fr)_5.5rem_4.5rem] items-center gap-x-3 border-b border-oa-border px-3.5 py-1.5 text-[14px] leading-5 last:border-b-0 sm:grid-cols-[minmax(0,1fr)_6.5rem_5rem_6rem] sm:px-4"
              >
                <span className="min-w-0 truncate text-oa-fg">{row.name}</span>
                <span className={`${NUM} text-right text-oa-fg`}>
                  {row.shares && Number.isFinite(Number(row.shares.replace(/,/g, ""))) ? compactNumber(Number(row.shares.replace(/,/g, ""))) : row.shares ?? ""}
                </span>
                <span className={`${NUM} text-right`} style={{ color: Number.isFinite(change) && change !== 0 ? (change > 0 ? TONE_COLOR.up : TONE_COLOR.down) : undefined }}>
                  {Number.isFinite(change) && row.change_pct ? signedPct(change, 1) : ""}
                </span>
                <span className={`${NUM} hidden text-right text-[12px] text-oa-muted-fg sm:block`}>{row.date ?? ""}</span>
              </div>
            );
          })}
          {fin(institutions?.ownership_pct) ? (
            <p className="border-t border-oa-border px-3.5 py-2 text-[12px] leading-4 text-oa-muted-fg sm:px-4">
              Institutions hold {institutions.ownership_pct.toFixed(1)}% of the shares
              {institutions.total_holders ? ` across ${Number(institutions.total_holders.replace(/,/g, "")).toLocaleString("en-US")} holders` : ""}.
            </p>
          ) : null}
        </Panel>
      ) : null}
    </ReportSection>
  );
}

// ─── News ────────────────────────────────────────────────────────────────────

/**
 * How the stock's headlines lean, in the one figure or word /news uses for a stock ("65% negative", "Leans positive",
 * "Mixed", "60% neutral"; lib/wire-read.ts), over every headline listed, read or not, in the rows' colours. Nothing
 * when too few have a tone to say.
 */
function NewsLean({ news }: { news: SectionData["news"] }) {
  const counts = emptyCounts();
  for (const article of news) if (article.tone) counts[article.tone] += 1;
  const said = rowTone(counts, news.length);
  if (said.side === "unsaid" && said.text !== "Mixed") return null;
  const color = said.side === "positive" ? TONE_COLOR.up : said.side === "negative" ? TONE_COLOR.down : TONE_COLOR.flat;
  const title = `${counts.positive} positive, ${counts.neutral} neutral, ${counts.negative} negative of ${news.length} headlines`;
  return (
    <span className="oa-mono text-[12px] font-medium" style={{ color }} title={title}>
      {said.text}
      <span className="sr-only">: {title}</span>
    </span>
  );
}

export function NewsSection({ data }: SectionProps) {
  const { stock, news, reddit, nowIso } = data;
  const today = todayET(Number.isFinite(Date.parse(nowIso)) ? Date.parse(nowIso) : Date.now());
  return (
    <ReportSection id="news">
      {news.length ? (
        <Panel label={`Latest on ${stock.ticker}`} meta={<NewsLean news={news} />}>
          {news.slice(0, 8).map((article) => (
            <NewsRow key={article.id || article.url} article={article} today={today} />
          ))}
          {news.length > 8 ? (
            <Details summary={`${news.length - 8} more`} track={{ section: "news", ticker: stock.ticker }}>
              {news.slice(8).map((article) => (
                <NewsRow key={article.id || article.url} article={article} today={today} />
              ))}
            </Details>
          ) : null}
        </Panel>
      ) : (
        <Panel label={`Latest on ${stock.ticker}`}>
          <Missing>Nothing important on {stock.ticker} in the last 14 days.</Missing>
        </Panel>
      )}
      {reddit ? (
        <Panel label="On Reddit" meta={<VerdictOf word={moodWord(reddit.sentiment)} className="font-sans" />}>
          <p className="px-3.5 py-3 text-[14px] leading-5 text-oa-fg sm:px-4">
            {reddit.postCount} {reddit.postCount === 1 ? "post" : "posts"} mentioned {stock.ticker} recently.
            {reddit.summary ? <span className="text-oa-muted-fg"> {reddit.summary}</span> : null}{" "}
            <MoreLink href="/signals#reddit">What Reddit is talking about</MoreLink>
          </p>
        </Panel>
      ) : null}
    </ReportSection>
  );
}

/** "today 1:11 PM", "yesterday", "Monday", "Nov 3": the hour only for today's headlines. A stamp ahead of today is "today". */
function newsWhen(iso: string, today: string): string {
  const gap = daysFromToday(iso, today);
  if (gap !== null && gap > 0) return "today";
  const words = dayWords(iso, today);
  if (words !== "today") return words;
  const time = fmtTimeET(iso).replace(/ ET$/, "");
  return time ? `today ${time}` : words;
}

/**
 * A headline with the round mark of the outlet that wrote it, and at the end the outlet's name and the day, with ▲ or ▼
 * when /news reads it as good or bad news (the model's label, else the headline's own words; news-tone.ts). Neutral or
 * unread has no mark, never a guess.
 */
function NewsRow({ article, today }: { article: SectionData["news"][number]; today: string }) {
  const tone = article.tone === "positive" ? "up" : article.tone === "negative" ? "down" : null;
  return (
    <a
      href={article.url}
      target="_blank"
      rel="noopener noreferrer"
      className="flex items-start gap-2.5 border-b border-oa-border px-3.5 py-2 outline-none transition-colors last:border-b-0 hover:bg-oa-accent focus-visible:bg-oa-accent sm:px-4"
    >
      <span className="mt-px">
        <OutletMark outlet={article.outlet} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-x-4 gap-y-0.5 sm:flex-row sm:items-baseline sm:justify-between">
        <span className="min-w-0 text-pretty text-[14px] font-medium leading-5 text-oa-fg">
          {tone ? <ToneGlyph tone={tone} className="mr-1.5 -translate-y-px" /> : null}
          {article.title}
        </span>
        <span className="shrink-0 whitespace-nowrap text-[12px] leading-4 text-oa-muted-fg sm:text-right">
          {article.outlet.name} · {newsWhen(article.published_at, today)}
        </span>
      </span>
    </a>
  );
}

// ─── Technicals ──────────────────────────────────────────────────────────────

export function TechnicalsSection({ data, signals }: SectionProps) {
  const { stock, technicals, facts, fundamentals, currency } = data;
  const money = moneyFormatter(currency);
  const averages = technicals?.moving_averages;
  const sma20 = averages?.sma_20;
  const sma50 = averages?.sma_50 ?? fundamentals?.fifty_day_average;
  const sma200 = averages?.sma_200 ?? fundamentals?.two_hundred_day_average;
  const lede = trendVerdict(stock.price, { sma20, sma50, sma200 });
  const momentum = momentumOf(technicals?.rsi_14?.value);
  const vsMarket = signalOf(signals, "price.vs_sp500");
  const pair = vsMarket?.eligible ? (vsMarket.pair ?? null) : null;
  // The one benchmark figure the page has is the year against the S&P 500, dividends in, from adjusted closes
  // (lib/stock-signals.ts `price.vs_sp500`): the month and three months have no S&P figure on the page yet.
  const returns: Array<{ label: string; value: number; market?: number; title?: string }> = [];
  if (fin(facts?.returns?.one_month_pct)) returns.push({ label: "1 month", value: facts.returns.one_month_pct, market: data.sp500?.m1 ?? undefined });
  if (fin(facts?.returns?.three_month_pct)) returns.push({ label: "3 months", value: facts.returns.three_month_pct, market: data.sp500?.m3 ?? undefined });
  // The year the S&P 500 figure uses when it has one, so the two never disagree.
  if (pair) returns.push({ label: "1 year", value: pair.value, market: pair.versus, title: "Dividends included, for both" });
  else if (fin(facts?.returns?.one_year_pct)) returns.push({ label: "1 year", value: facts.returns.one_year_pct });
  const levels = technicals?.levels;
  const chart = data.trend && data.trend.length >= 20 ? data.trend : null;
  const momentumText = momentum ? (
    <span className="font-sans text-[12.5px]" style={momentum.tone ? { color: TONE_COLOR[momentum.tone] } : undefined} title="RSI over 14 days: 70 and over is overbought, 30 and under oversold">
      Momentum: {momentum.word} (RSI {Math.round(momentum.rsi)})
    </span>
  ) : undefined;

  return (
    <ReportSection id="technicals" lede={lede}>
      {chart ? (
        <Panel label="Last 6 months" meta={momentumText}>
          <PriceTrendChart points={chart} averages={{ sma20, sma50, sma200 }} levels={{ support: levels?.support, resistance: levels?.resistance }} format={money} />
        </Panel>
      ) : momentum ? (
        <Panel label="Momentum">
          <p className="px-3.5 py-3 text-[15px] leading-6 sm:px-4" style={momentum.tone ? { color: TONE_COLOR[momentum.tone] } : undefined}>
            Momentum: {momentum.word} (RSI {Math.round(momentum.rsi)})
          </p>
        </Panel>
      ) : null}

      {returns.length ? (
        // Three across on every width, compact on a phone; fewer periods share the row equally.
        <div className="grid gap-2 sm:gap-3" style={{ gridTemplateColumns: `repeat(${returns.length}, minmax(0, 1fr))` }}>
          {returns.map((row) => (
            <ReturnCard key={row.label} label={row.label} value={row.value} market={row.market} title={row.title} />
          ))}
        </div>
      ) : null}
    </ReportSection>
  );
}

// ─── Peers ───────────────────────────────────────────────────────────────────

export function PeersSection({ data, signals }: SectionProps) {
  const { stock, peers, facts, fundamentals, currency, market } = data;
  const self = {
    instrument_id: stock.instrument_id,
    ticker: stock.ticker,
    name: stock.name,
    price: stock.price,
    day_change_pct: stock.day_change_pct,
    market_cap: facts?.quick_stats?.market_cap ?? fundamentals?.market_cap,
    pe_ttm: fundamentals?.pe_ttm ?? facts?.quick_stats?.pe_ttm,
    revenue_growth_yoy_pct: facts?.financials?.revenue_growth_yoy_pct ?? undefined,
    isSelf: true,
  };
  const rows = [self, ...peers.filter((peer) => peer.ticker !== stock.ticker).slice(0, 8).map((peer) => ({ ...peer, isSelf: false }))];
  const cols = "grid-cols-[minmax(0,1fr)_4.75rem_4.25rem] md:grid-cols-[minmax(0,1.5fr)_5rem_4.5rem_5.5rem_5.5rem_5rem]";
  // Two rankings, best first, each a bar per company with the stock in the primary colour (tab-parts.tsx).
  const ranks = [
    {
      id: "peers.revenue_growth" as const,
      label: "Sales growth",
      lowerIsBetter: false,
      pick: (row: (typeof rows)[number]) => row.revenue_growth_yoy_pct,
      // Whole percents, and a rounded zero without a sign ("0%", not "−0%").
      format: (value: number) => (Math.round(value) === 0 ? "0%" : signedPct(value, 0)),
    },
    {
      id: "peers.pe" as const,
      label: "Price / earnings",
      lowerIsBetter: true,
      pick: (row: (typeof rows)[number]) => row.pe_ttm,
      format: (value: number) => `${value.toFixed(1)}×`,
    },
  ]
    .map((metric) => {
      const values = rows
        .map((row) => ({ ticker: row.ticker, isSelf: row.isSelf, value: metric.pick(row) }))
        .filter((item): item is RankedItem => fin(item.value) && (metric.id !== "peers.pe" || item.value > 0));
      const ranked = rankItems(values, metric.lowerIsBetter);
      const place = ranked.findIndex((item) => item.isSelf);
      return { ...metric, ranked, place, signal: signalOf(signals, metric.id) };
    })
    // The stock itself must be ranked, among at least three.
    .filter((metric) => metric.place >= 0 && metric.ranked.length >= 3);
  return (
    <ReportSection id="peers" lede={`${stock.ticker} beside ${rows.length - 1} ${stock.industry || stock.sector || "sector"} ${rows.length - 1 === 1 ? "peer" : "peers"}.`}>
      {ranks.length ? (
        <div className={`grid items-start gap-3 ${ranks.length > 1 ? "md:grid-cols-2" : ""}`}>
          {ranks.map((metric) => {
            const tone = metric.signal?.eligible && metric.signal.verdict !== "neutral" ? metric.signal.verdict : null;
            return (
              <Panel
                key={metric.id}
                // The rank once, in the title, marked good or watch by its signal (lib/stock-signals.ts).
                label={
                  <span className="inline-flex items-center gap-1.5">
                    {metric.label} · {stock.ticker} {ordinal(metric.place + 1)} of {metric.ranked.length}
                    {tone ? <ToneGlyph tone={tone === "good" ? "up" : "down"} /> : null}
                  </span>
                }
                meta={metric.lowerIsBetter ? "lower ranks higher" : undefined}
              >
                <RankedBars items={metric.ranked} format={metric.format} market={market} />
              </Panel>
            );
          })}
        </div>
      ) : null}
      <Panel label="Comparison">
        <div className={`grid ${cols} items-end gap-x-3 border-b border-oa-border px-3.5 py-1.5 text-[12px] leading-4 text-oa-muted-fg sm:px-4`}>
          <span>Company</span>
          <span className="text-right">Price</span>
          <span className="text-right">Today</span>
          <span className="hidden text-right md:block">Company value</span>
          <span className="hidden text-right md:block">Price / earnings</span>
          <span className="hidden text-right md:block">Sales growth</span>
        </div>
        {rows.map((row) => {
          const cells = (
            <>
              <span className="flex min-w-0 items-center gap-2">
                <StockLogo ticker={row.ticker} market={market} size={20} />
                <span className="oa-mono shrink-0 text-[13px] font-medium text-oa-fg">{row.ticker}</span>
                <span className="min-w-0 truncate text-[13px] text-oa-muted-fg">{row.name}</span>
              </span>
              <span className={`${NUM} text-right text-oa-fg`}>{fin(row.price) ? `${currency}${row.price.toFixed(2)}` : ""}</span>
              <span className={`${NUM} text-right`} style={{ color: fin(row.day_change_pct) ? (row.day_change_pct >= 0 ? TONE_COLOR.up : TONE_COLOR.down) : undefined }}>
                {fin(row.day_change_pct) ? signedPct(row.day_change_pct, 2) : ""}
              </span>
              <span className={`${NUM} hidden text-right text-oa-fg md:block`}>{fin(row.market_cap) && row.market_cap > 0 ? compactMoney(row.market_cap, currency) : ""}</span>
              {/* No mark on every row (owner rule 1): where the stock ranks is judged once, in the rankings above. */}
              <span className={`${NUM} hidden text-right text-oa-fg md:block`}>{fin(row.pe_ttm) && row.pe_ttm > 0 ? row.pe_ttm.toFixed(1) : ""}</span>
              <span className={`${NUM} hidden text-right text-oa-fg md:block`}>{fin(row.revenue_growth_yoy_pct) ? signedPct(row.revenue_growth_yoy_pct, 0) : ""}</span>
            </>
          );
          const base = `grid ${cols} min-h-10 items-center gap-x-3 border-b border-oa-border px-3.5 py-1.5 text-[14px] leading-5 last:border-b-0 sm:px-4`;
          return row.isSelf ? (
            <div key={row.ticker} className={`${base} bg-oa-bg`}>
              {cells}
            </div>
          ) : (
            <Link prefetch={false} key={row.ticker} href={`/stock/${row.ticker}`} className={`${base} outline-none transition-colors hover:bg-oa-accent focus-visible:bg-oa-accent`}>
              {cells}
            </Link>
          );
        })}
        <p className="border-t border-oa-border px-3.5 py-2 text-[12px] leading-4 text-oa-muted-fg sm:px-4">
          <MoreLink href={`/compare?symbols=${encodeURIComponent(stock.ticker)}`}>Compare any two stocks side by side</MoreLink>
        </p>
      </Panel>
    </ReportSection>
  );
}
