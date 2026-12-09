import { loadRollups, resetDashboardCacheForTests } from "@/lib/analytics/dashboard";
import { setAnalyticsDbForTests, type AnalyticsDb } from "@/lib/analytics/db";
import { emptyRollup, type DayRollup, type EventChunk, type StoredEvent } from "@/lib/analytics/rollup";

const emptyRollupFor = (day: string) => emptyRollup(day, true, 0);
import { pruneRawChunks } from "@/lib/analytics/retention";

const NOW = Date.parse("2026-11-13T12:00:00Z");
const ev = (iso: string, p = "/"): StoredEvent => ({ t: Date.parse(iso), n: "pageview", sid: "s1", vid: "v1", p, r: p });
const chunk = (events: StoredEvent[]): EventChunk => ({
  days: Array.from(new Set(events.map((e) => new Date(e.t).toISOString().slice(0, 10)))),
  first_ts: Math.min(...events.map((e) => e.t)),
  last_ts: Math.max(...events.map((e) => e.t)),
  count: events.length,
  events,
  created_at: "",
});

function fake() {
  const chunks = new Map<string, EventChunk>([
    ["old1", chunk([ev("2026-11-02T10:00:00Z"), ev("2026-11-02T10:01:00Z", "/x")])],
    ["old2", chunk([ev("2026-11-06T23:59:59Z")])],
    ["recent", chunk([ev("2026-11-11T09:00:00Z")])],
    ["today", chunk([ev("2026-11-13T09:00:00Z")])],
  ]);
  const rollups = new Map<string, DayRollup>();
  const db: AnalyticsDb = {
    writeChunk: async () => undefined,
    salts: () => ({ read: async () => null, create: async () => true, removeBefore: async () => undefined }),
    chunksForDay: async (_ns, day) => [...chunks.values()].filter((c) => c.days.includes(day)),
    chunksSince: async () => [],
    oldChunks: async (_ns, before) => [...chunks].filter(([, c]) => c.last_ts < before).map(([id, c]) => ({ id, days: c.days })),
    deleteChunks: async (_ns, ids) => {
      for (const id of ids) chunks.delete(id);
    },
    readRollups: async (_ns, days) => new Map(days.filter((d) => rollups.has(d)).map((d) => [d, rollups.get(d)!])),
    writeRollups: async (_ns, list) => {
      for (const r of list) rollups.set(r.day, r);
    },
    realFacts: async () => ({ users: [], agents: [], lifecycle: [] }),
  };
  return { db, chunks, rollups };
}

afterEach(() => {
  setAnalyticsDbForTests();
  resetDashboardCacheForTests();
});

describe("raw event retention", () => {
  it("deletes raw chunks five days after their day, only once that day's final rollup is stored", async () => {
    const { db, chunks, rollups } = fake();
    setAnalyticsDbForTests(db);
    const { deleted } = await pruneRawChunks("tm_analytics_dev", NOW);
    expect(deleted).toBe(2);
    expect([...chunks.keys()]).toEqual(["recent", "today"]);
    // the counts survive in the rollup
    expect(rollups.get("2026-11-02")).toMatchObject({ pv: 2, complete: true });
    expect(rollups.get("2026-11-06")).toMatchObject({ pv: 1, complete: true });
  });

  it("keeps everything when the rollup can't be stored", async () => {
    const { db, chunks } = fake();
    setAnalyticsDbForTests({ ...db, writeRollups: async () => Promise.reject(new Error("down")) });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    await pruneRawChunks("tm_analytics_dev", NOW);
    expect(chunks.size).toBe(4);
    warn.mockRestore();
  });
});

describe("folding a final rollup again after ROLLUP_VERSION changes", () => {
  const scriptedChunk = (day: string): EventChunk =>
    chunk([
      { t: Date.parse(`${day}T12:00:00Z`), n: "pageview", sid: "b1", vid: "bot1", p: "/backtest", r: "/backtest", dev: "desktop", br: "Chrome", os: "Linux", cc: "US" },
      { t: Date.parse(`${day}T12:01:00Z`), n: "pageview", sid: "h1", vid: "human", p: "/", r: "/", ref: "google.com", dev: "desktop", br: "Chrome", os: "Linux", cc: "US" },
    ]);
  const oldRollup = (day: string, pv: number): DayRollup => ({ ...emptyRollupFor(day), pv, v: pv, ver: undefined, complete: true });

  function setup(today: string) {
    const { db, chunks, rollups } = fake();
    chunks.clear();
    setAnalyticsDbForTests(db);
    return { chunks, rollups, now: Date.parse(`${today}T12:00:00Z`) };
  }

  it("folds an older rollup again while its raw events are kept, leaving scripted visits out", async () => {
    // Dec 8 is final from Dec 11 00:30 (FINAL_AFTER_MS) and its raw events are kept until Dec 13
    const { chunks, rollups, now } = setup("2026-12-11");
    chunks.set("d8", scriptedChunk("2026-12-08"));
    rollups.set("2026-12-08", oldRollup("2026-12-08", 2));
    const [day] = await loadRollups("tm_analytics_dev", ["2026-12-08"], now);
    expect(day).toMatchObject({ pv: 1, v: 1, scripted: 1, complete: true, ver: 2 });
    expect(rollups.get("2026-12-08")).toMatchObject({ pv: 1, ver: 2 });
  });

  it("keeps an older rollup once its day is past the raw window", async () => {
    const { chunks, rollups, now } = setup("2026-12-20");
    chunks.set("d8", scriptedChunk("2026-12-08"));
    rollups.set("2026-12-08", oldRollup("2026-12-08", 2));
    const [day] = await loadRollups("tm_analytics_dev", ["2026-12-08"], now);
    expect(day).toMatchObject({ pv: 2, complete: true });
    expect(day!.ver).toBeUndefined();
  });

  it("never replaces a stored final rollup with a fold from no raw events", async () => {
    const { rollups, now } = setup("2026-12-09");
    rollups.set("2026-12-07", oldRollup("2026-12-07", 40));
    const [day] = await loadRollups("tm_analytics_dev", ["2026-12-07"], now);
    expect(day).toMatchObject({ pv: 40, complete: true });
    expect(rollups.get("2026-12-07")).toMatchObject({ pv: 40 });
  });
});
