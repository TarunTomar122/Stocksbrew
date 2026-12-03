import { describe, expect, it } from "vitest";

import {
  fallVerdict,
  leanLabel,
  leanVerdict,
  overlapVerdict,
  returnVerdict,
  riseVerdict,
  sensitivityVerdict,
  spreadVerdict,
  swingVerdict,
  weightVerdict,
} from "./verdicts";

describe("verdicts", () => {
  it("says a holding's weight against the S&P's as a ratio once it steers the mix", () => {
    expect(weightVerdict(18, 8.4)).toEqual({ word: "2.1× the S&P", tone: "bad" });
    expect(weightVerdict(9, 8.4)).toEqual({ word: "Like the S&P", tone: "flat" });
    expect(weightVerdict(4, 8.4)).toEqual({ word: "More spread", tone: "good" });
    expect(weightVerdict(90, 8)).toEqual({ word: "11× the S&P", tone: "bad" });
    expect(weightVerdict(18, null)).toBeNull();
  });

  it("reads the spread against the S&P's", () => {
    expect(spreadVerdict(11, 41)).toEqual({ word: "Concentrated", tone: "bad" });
    expect(spreadVerdict(30, 41)).toEqual({ word: "Tighter", tone: "flat" });
    expect(spreadVerdict(40, 41)).toEqual({ word: "Well spread", tone: "good" });
    expect(spreadVerdict(11, 0)).toBeNull();
  });

  it("reads swings and sensitivity with a 15% band", () => {
    expect(sensitivityVerdict(0.9)).toEqual({ word: "Moves with it", tone: "flat" });
    expect(sensitivityVerdict(1.3).word).toBe("Moves more");
    expect(swingVerdict(15, 15)!.word).toBe("Like the S&P");
    expect(swingVerdict(20, 15)!.word).toBe("Wilder");
    expect(swingVerdict(11, 15)!.word).toBe("Calmer");
    expect(swingVerdict(11, 0)).toBeNull();
  });

  it("treats two points either way as the same fall or rise", () => {
    expect(fallVerdict(-32, -34)).toEqual({ word: "Like the S&P", tone: "flat" });
    expect(fallVerdict(-25, -19)).toEqual({ word: "Fell more", tone: "bad" });
    expect(fallVerdict(-10, -20)).toEqual({ word: "Fell less", tone: "good" });
    expect(riseVerdict(66, 53)).toEqual({ word: "Rose more", tone: "good" });
    expect(riseVerdict(40, 53)!.tone).toBe("bad");
    expect(fallVerdict(-10, null)).toBeNull();
  });

  it("says a return's gap in points", () => {
    expect(returnVerdict(11.8, 9.2)).toEqual({ word: "Beat by 2.6 pts", tone: "good" });
    expect(returnVerdict(-4.2, -1.8)).toEqual({ word: "Behind by 2.4 pts", tone: "bad" });
    expect(returnVerdict(1.1, 0.9)).toEqual({ word: "Even", tone: "flat" });
    expect(returnVerdict(30, 10)!.word).toBe("Beat by 20 pts");
  });

  it("bands fund overlap like the overlap tools do", () => {
    expect(overlapVerdict(10).word).toBe("Low");
    expect(overlapVerdict(35).word).toBe("Moderate");
    expect(overlapVerdict(53).word).toBe("High");
    expect(overlapVerdict(85).word).toBe("Very high");
  });

  it("keeps price and size as facts, growth and margins as good or bad", () => {
    expect(leanVerdict("pe", 23, 22)).toEqual({ word: "Like the S&P", tone: "flat" });
    expect(leanVerdict("pe", 30, 22)).toEqual({ word: "Pricier", tone: "flat" });
    expect(leanVerdict("growth", 28.1, 21.6)).toEqual({ word: "Faster growth", tone: "good" });
    expect(leanVerdict("margin", 20, 30.6)).toEqual({ word: "Thinner margins", tone: "bad" });
    expect(leanVerdict("yield", 1.03, 1.13)).toEqual({ word: "Like the S&P", tone: "flat" });
    expect(leanVerdict("giants", 88, 65)!.word).toBe("More giants");
    expect(leanVerdict("pe", 23, null)).toBeNull();
  });

  it("labels a mix by the sector it leans on", () => {
    expect(leanLabel([{ sector: "Technology", pct: 56, spPct: 32 }, { sector: "Energy", pct: 9, spPct: 3 }])).toBe("Tech-heavy");
    expect(leanLabel([{ sector: "Technology", pct: 35, spPct: 32 }])).toBeNull();
    expect(leanLabel([{ sector: "Funds", pct: 60, spPct: null }])).toBeNull();
    expect(leanLabel([{ sector: "Funds", pct: 60, spPct: null }, { sector: "Energy", pct: 41, spPct: null }])).toBe("Energy-heavy");
    expect(leanLabel([])).toBeNull();
  });
});

describe("check-up tiles", async () => {
  const { pickTiles } = await import("./checkup");
  const row = (key: "largest" | "top5" | "swings" | "overlap" | "shock") => ({ key, label: key, tickers: [], figure: "1%", caption: "", verdict: null, href: "#", title: null });
  const base = { holdings: 9, unit: "stocks" as const, bets: 11, spBets: 41, spread: null, lean: null };
  it("leads with the four checks and keeps the top five only when there is room", () => {
    const full = pickTiles({ ...base, rows: ["largest", "top5", "swings", "overlap", "shock"].map((k) => row(k as never)), locked: [] });
    expect(full.rows.map((r) => r.key)).toEqual(["largest", "swings", "overlap", "shock"]);
    const free = pickTiles({ ...base, rows: [row("largest"), row("top5")], locked: [{ key: "swings", label: "Swings" }, { key: "shock", label: "Worst shock" }] });
    expect(free.rows.map((r) => r.key)).toEqual(["largest", "top5"]);
    expect(free.locked.map((r) => r.key)).toEqual(["swings", "shock"]);
    const few = pickTiles({ ...base, rows: [row("largest"), row("top5"), row("swings")], locked: [] });
    expect(few.rows.map((r) => r.key)).toEqual(["largest", "top5", "swings"]);
  });
});
