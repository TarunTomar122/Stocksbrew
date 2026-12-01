import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  noteDegradedRender: vi.fn(),
  loadExamplePortfolio: vi.fn(),
  loadExampleAgentsSource: vi.fn(),
  getFilingChangesFor: vi.fn(),
  conditionInputsFor: vi.fn(),
  fromTheme: vi.fn(),
  replayDraft: vi.fn(),
}));

vi.mock("@/lib/next-render", () => ({ noteDegradedRender: mocks.noteDegradedRender }));
vi.mock("@/lib/portfolio-data", () => ({ EXAMPLE_STOCK_TICKERS: ["AAPL"], loadExamplePortfolio: mocks.loadExamplePortfolio }));
vi.mock("@/lib/portfolio-home/example-check-server", () => ({ loadExampleAgentsSource: mocks.loadExampleAgentsSource }));
vi.mock("@/lib/filing-changes/server", () => ({ getFilingChangesFor: mocks.getFilingChangesFor }));
vi.mock("@/lib/thesis-watch/condition-data", () => ({ conditionInputsFor: mocks.conditionInputsFor }));
vi.mock("@/lib/thesis-watch/conditions", () => ({ judgeConditions: () => [] }));
vi.mock("@/lib/thesis-monitor/check", () => ({ risksOf: () => [], rollUp: () => ({ status: "holds", counts: { lines: 0, holds: 0, broke: 0 } }) }));
vi.mock("@/lib/basket-agent/start", () => ({ fromTheme: mocks.fromTheme }));
vi.mock("@/lib/basket-agent/data", () => ({ replayDraft: mocks.replayDraft }));

import { EXAMPLE_LINES } from "@/lib/landing-agent-watch";
import { loadAgentWatch } from "@/lib/landing-agent-watch-server";

const never = () => new Promise<never>(() => {});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.loadExamplePortfolio.mockResolvedValue(null);
  mocks.loadExampleAgentsSource.mockResolvedValue(null);
  mocks.getFilingChangesFor.mockResolvedValue([]);
  mocks.conditionInputsFor.mockResolvedValue(new Map(EXAMPLE_LINES.map(({ ticker }) => [`US_${ticker}`, {}])));
  mocks.fromTheme.mockReturnValue(null);
});

describe("loadAgentWatch", () => {
  it("leaves out a card that runs long and marks the render degraded", async () => {
    mocks.conditionInputsFor.mockImplementation(never);
    const watch = await loadAgentWatch(new Date("2026-11-30T15:00:00Z"), 5);
    expect(watch.line).toBeNull();
    expect(watch.thesis).toBeNull();
    expect(mocks.noteDegradedRender).toHaveBeenCalledTimes(1);
  });

  it("marks the render degraded when a card's read fails", async () => {
    mocks.loadExampleAgentsSource.mockRejectedValue(new Error("LocalDB read failed (500)"));
    const watch = await loadAgentWatch(new Date("2026-11-30T15:00:00Z"), 1000);
    expect(watch.move).toBeNull();
    expect(mocks.noteDegradedRender).toHaveBeenCalledTimes(1);
  });

  it("does not mark a render whose cards all came back, even empty", async () => {
    const watch = await loadAgentWatch(new Date("2026-11-30T15:00:00Z"), 1000);
    expect(watch.thesis).not.toBeNull();
    expect(mocks.noteDegradedRender).not.toHaveBeenCalled();
  });
});
