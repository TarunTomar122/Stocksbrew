import { todayET } from "@/lib/calendar-shared";
import type { StockTimelineItem } from "@/lib/stock-timeline";

import { caseWireHeadlines } from "@/lib/wire-casing";

import { topicOptions } from "@/lib/filing-changes/lines";
import type { FilingChangesView } from "@/lib/filing-changes/store";
import { topicChips } from "@/lib/filing-changes/topics";

import { ChangedTimeline } from "./changed-timeline";
import { weeksOf } from "./timeline-weeks";
import { daysBetween, fmtDate, relativeDays } from "./format";
import { SECTION_LABELS, type SectionId } from "./primitives";
import { ReportSections } from "./report-sections";
import { NO_EXTRAS, toSectionData } from "./section-data";
import { sectionAvailability } from "./sections";
import type { ReportData, ReportExtras } from "./types";
import type { StockSignals } from "@/lib/stock-signals";

/**
 * The lower half of the stock report: what changed, then the deeper report
 * as tabs. It streams in under the call, the price and the read, once the
 * reads only it needs (news, rivals, ownership, technicals) are in.
 */
export function StockReportBelow({ data, extras, signals = null }: { data: ReportData; extras: ReportExtras; signals?: StockSignals | null }) {
  const sectionData = toSectionData(data, extras);
  const available = sectionAvailability(sectionData);
  // The same test report.tsx uses for the phone's "Report" chip. Without the chip, the tabs join the "Our view" part.
  const reportChip = Object.values(sectionAvailability(toSectionData(data, NO_EXTRAS))).some(Boolean);
  const railSections = (Object.keys(SECTION_LABELS) as SectionId[])
    .filter((id) => available[id])
    .map((id) => ({
      id,
      label: SECTION_LABELS[id],
      count: id === "news" ? sectionData.news.length : id === "peers" ? sectionData.peers.length : null,
      // One quiet dot per tab from the shared signals (lib/stock-signals.ts); Overview has none of its own.
      tone: id !== "overview" && signals ? signals.tabs[id] : null,
      // Who owns it: its names and amounts are Pro (sections.tsx strips them on the server for everyone else).
      locked: id === "ownership" && data.gate.plan !== "pro" && !data.gate.example,
    }));
  // Only what the tabs draw goes to the browser: each signal by id and the per-tab counts, not the tally's inputs.
  const tabSignals = signals ? { byId: signals.byId, tabs: signals.tabs } : null;

  return (
    <>
      {/* The deeper report as tabs, in the order of SECTION_LABELS. */}
      {railSections.length ? (
        <div data-phone-section={reportChip ? "report" : "view"} className="order-3 min-w-0">
          <ReportSections sections={railSections} data={sectionData} signals={tabSignals} />
        </div>
      ) : null}
    </>
  );
}

/**
 * What happened, week by week, for the right half of "What's happening" (report.tsx, owner, Nov 30: one card, the
 * next report on top, good and bad marked). The newest annual or quarterly report's risk changes are one row on the
 * day it was filed ("Annual report added 7 new risks: AI, Calpine deal, supply chain"); the full breakdown sits under
 * the report's tabs. Null when there is nothing to show.
 */
export function StockChangedPanel({ data, extras, filing = null }: { data: ReportData; extras: ReportExtras; filing?: FilingChangesView | null }) {
  const { stock, nowIso } = data;
  const today = todayET(Number.isFinite(Date.parse(nowIso)) ? Date.parse(nowIso) : Date.now());
  // Headlines and move titles in sentence case, through the wire's shared casing (owner rule 8: no Scraped Title Case).
  // Every row goes into the weeks (./timeline-weeks.ts), so an older week's call change is never cut before the
  // grouping; only the kept cards, without the detail no card shows, go to the browser.
  const filingRow = filingItem(filing);
  const timelineItems = caseTimeline(
    [...extras.timeline.items.map(({ detail: _detail, ...item }) => item), ...(filingRow ? [filingRow] : [])],
    stock.ticker,
    stock.name,
  );
  const weeks = weeksOf(timelineItems, today);
  const next = extras.timeline.upcoming[0] ?? null;
  if (!weeks.length && !next) return null;
  const days = next ? daysBetween(today, next.date) : null;
  return (
    <div className="flex min-w-0 flex-col">
      {/* The next report in one line (owner, Nov 30: no "IN 43 DAYS" block). */}
      {next ? (
        <p className="text-pretty border-b border-oa-border px-3.5 py-2.5 text-[13.5px] leading-5 text-oa-fg sm:px-4">
          <span className="font-semibold">Next: </span>
          {[next.title.replace(new RegExp(`^${stock.ticker}\\s+`), "").replace(/^reports earnings/i, "Earnings"), fmtDate(next.date, false), days != null && days >= 0 ? relativeDays(days) : null, next.detail?.replace(/\.$/, "")]
            .filter(Boolean)
            .join(" · ")}
        </p>
      ) : null}
      <ChangedTimeline weeks={weeks} ticker={stock.ticker} />
    </div>
  );
}

/** The newest filing's risk changes as one timeline row, when it added or dropped any. */
function filingItem(view: FilingChangesView | null): StockTimelineItem | null {
  if (!view) return null;
  const shown = view.shown;
  const added = shown.added.length + (shown.repeated?.length ?? 0);
  const dropped = shown.dropped.length;
  if (!added && !dropped) return null;
  const options = topicOptions(view.company);
  const topics = topicChips([...shown.added, ...(shown.repeated ?? [])], options);
  const serious = topics.some((chip) => chip.serious);
  const report = /^10-K/i.test(shown.filing.form) ? "Annual report" : /^10-Q/i.test(shown.filing.form) ? "Quarterly report" : `${shown.filing.form} filing`;
  const names = topics.slice(0, 3).map((chip) => chip.label).join(", ");
  const title = added
    ? `${report} added ${added} new ${added === 1 ? "risk" : "risks"}${names ? `: ${names}` : ""}`
    : `${report} dropped ${dropped} ${dropped === 1 ? "risk" : "risks"}`;
  return {
    id: `filing-${shown.filing.filed}`,
    kind: "filing",
    at: shown.filing.filed.slice(0, 10),
    precision: "day",
    title,
    source: "SEC EDGAR",
    sourceUrl: shown.filing.url,
    tone: serious ? "down" : "flat",
  };
}

/** News and move rows in sentence case (lib/wire-casing.ts), the stock's own name kept as written. */
function caseTimeline(items: StockTimelineItem[], ticker: string, name: string | null | undefined): StockTimelineItem[] {
  const cased = caseWireHeadlines(
    items.map((item) => ({ ...item, tickers: [ticker] })),
    { [ticker]: name },
    { shown: (item) => item.kind === "news" || item.kind === "move" },
  );
  return cased.map(({ tickers: _tickers, ...item }) => item);
}
