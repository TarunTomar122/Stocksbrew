import { addDays, weekdayIndex } from "@/lib/calendar-shared";
import { etDay } from "@/lib/insight-format";
import type { StockTimelineItem, StockTimelineKind } from "@/lib/stock-timeline";

import { fmtDate } from "./format";

/**
 * "What changed" grouped by week, worked out on the server (below.tsx) from every timeline row, so a busy news stretch
 * never pushes an older week's call change out before the grouping runs, and the browser gets only the kept cards.
 * Pure; shared by the server panel and the client list.
 */

/** Weeks the timeline shows at most: this week and the two before it (owner, Nov 30: "only last 3 weeks"). */
const WEEKS = 3;
/** How far back a week may start: two weeks before this week's Monday, so three weeks in all. */
const SPAN_DAYS = 14;
/** Events a week shows at most: the most important ones (KIND_RANK), so a busy news week never buries a call change. */
const PER_WEEK = 4;

/** What matters first inside one week: our own call, the report, the move, then everything else. */
const KIND_RANK: Record<StockTimelineKind, number> = { call: 0, earnings: 1, move: 2, analyst: 3, filing: 4, dividend: 5, congress: 6, news: 7, discussion: 8 };

/** A non-news event's kind, said once on its card: a news card is its headline. */
export const KIND_WORD: Partial<Record<StockTimelineKind, string>> = {
  call: "Our call",
  earnings: "Earnings",
  move: "Move",
  analyst: "Analysts",
  dividend: "Dividend",
  congress: "Congress",
  filing: "Filing",
};

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** The Monday of a day's week. */
function mondayOf(day: string): string {
  return addDays(day, -weekdayIndex(day));
}

/**
 * The New York day an event happened on, YYYY-MM-DD. A month-long entry (analyst ratings, stamped the 1st) goes in
 * the month's first full week, so November's shift never sits in a week of late October.
 */
export function dayOf(item: Pick<StockTimelineItem, "at" | "precision">): string | null {
  if (item.precision === "time") return etDay(item.at);
  if (!/^\d{4}-\d{2}-\d{2}/.test(item.at)) return null;
  const day = item.at.slice(0, 10);
  if (item.precision !== "month") return day;
  const first = `${day.slice(0, 7)}-01`;
  const index = weekdayIndex(first);
  return index === 0 ? first : addDays(first, 7 - index);
}

/** The card's day: "Fri" within the week, "Nov" for a month-long entry. */
export function dayWord(item: Pick<StockTimelineItem, "at" | "precision">): string {
  if (item.precision === "month") return fmtDate(`${item.at.slice(0, 7)}-01`, false).replace(/\s+\d+$/, "");
  const day = dayOf(item);
  return day ? WEEKDAYS[weekdayIndex(day)] ?? "" : "";
}

export type TimelineWeek = { monday: string; label: string; items: StockTimelineItem[]; more: number };

/** "This week", "Last week", else the week's Monday ("Week of Nov 10"). */
function weekLabel(monday: string, thisMonday: string): string {
  if (monday === thisMonday) return "This week";
  if (monday === addDays(thisMonday, -7)) return "Last week";
  return `Week of ${fmtDate(monday, monday.slice(0, 4) !== thisMonday.slice(0, 4))}`;
}

/** The events by week, newest week first, each week's most important few, newest first, and how many were left out. */
export function weeksOf(items: readonly StockTimelineItem[], today: string): TimelineWeek[] {
  const thisMonday = mondayOf(today);
  const floor = addDays(thisMonday, -SPAN_DAYS);
  const byWeek = new Map<string, StockTimelineItem[]>();
  for (const item of items) {
    const day = dayOf(item);
    if (!day) continue;
    const monday = mondayOf(day);
    if (monday < floor) continue;
    byWeek.set(monday, [...(byWeek.get(monday) ?? []), item]);
  }
  return [...byWeek.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .slice(0, WEEKS)
    .map(([monday, all]) => {
      const kept = all
        .map((item, index) => ({ item, index }))
        .sort((a, b) => KIND_RANK[a.item.kind] - KIND_RANK[b.item.kind] || a.index - b.index)
        .slice(0, PER_WEEK)
        // Inside the week, newest first.
        .sort((a, b) => (dayOf(b.item) ?? "").localeCompare(dayOf(a.item) ?? "") || a.index - b.index)
        .map(({ item }) => item);
      return { monday, label: weekLabel(monday, thisMonday), items: kept, more: all.length - kept.length };
    });
}
