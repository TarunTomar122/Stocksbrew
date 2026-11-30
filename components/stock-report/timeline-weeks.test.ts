import { describe, expect, it } from "vitest";

import type { StockTimelineItem } from "@/lib/stock-timeline";

import { weeksOf } from "./timeline-weeks";

const item = (id: string, at: string, kind: StockTimelineItem["kind"] = "news", precision: StockTimelineItem["precision"] = "day"): StockTimelineItem => ({
  id,
  kind,
  at,
  precision,
  title: id,
  source: "x",
});

describe("weeksOf", () => {
  // Monday Nov 30 2026.
  const today = "2026-11-30";

  it("groups by week, newest first, labels this and last week, and keeps only the last three weeks", () => {
    const weeks = weeksOf([item("a", "2026-11-30"), item("b", "2026-11-27"), item("c", "2026-11-18"), item("old", "2026-08-18")], today);
    expect(weeks.map((week) => week.label)).toEqual(["This week", "Last week", "Week of Nov 16"]);
  });

  it("keeps a week's most important events first, in the order they happened, and counts the rest", () => {
    const weeks = weeksOf(
      [
        item("n1", "2026-11-27"),
        item("n2", "2026-11-26"),
        item("n3", "2026-11-25"),
        item("call", "2026-11-24", "call"),
        item("n4", "2026-11-23"),
        item("earn", "2026-11-23", "earnings"),
      ],
      today,
    );
    expect(weeks).toHaveLength(1);
    // The call and the report before the news; the two newest headlines fill the rest, then all four newest first.
    expect(weeks[0]!.items.map((entry) => entry.id)).toEqual(["n1", "n2", "call", "earn"]);
    expect(weeks[0]!.more).toBe(2);
  });

  it("puts a month's analyst shift in that month's first full week", () => {
    // Dec 1 2026 is a Tuesday: the shift goes in the week of Dec 7, the month's first full week.
    const weeks = weeksOf([item("analyst", "2026-12-01", "analyst", "month")], "2026-12-09");
    expect(weeks.map((week) => week.monday)).toEqual(["2026-12-07"]);
  });
});
