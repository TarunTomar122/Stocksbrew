import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * withoutMissingMovePages keeps an announced "why it moved" page only when the store says the page is live, with
 * the same rule the page uses (isConfirmedMove). Stand-in store; no network.
 */

const store = vi.hoisted(() => ({ docs: new Map<string, unknown>(), reads: [] as string[], fail: false }));

vi.mock("@/lib/firebase-admin", () => ({
  adminFirestore: {
    collection: () => ({
      doc: (id: string) => ({
        get: async () => {
          store.reads.push(id);
          if (store.fail) throw new Error("store down");
          const data = store.docs.get(id);
          return { id, exists: data !== undefined, data: () => data };
        },
      }),
    }),
  },
}));

import { withoutMissingMovePages } from "@/lib/seo/family-data";

const SOURCE = { title: "Report", url: "https://example.com/a" };

function row(ticker: string, name: string, headline: string) {
  return {
    ticker,
    name,
    day_change_pct: 9.5,
    narrative_status: "verified",
    move_explanation: { headline, confidence: "high", cause_type: "contract win", external_source: "mover_research", evidence: [SOURCE] },
  };
}

beforeEach(() => {
  store.docs.clear();
  store.reads = [];
  store.fail = false;
  store.docs.set("US__2026-12-29", {
    date: "2026-12-29",
    anomalies: [
      row("RDW", "Redwire Corporation", "Redwire Wins ESA In-Orbit Servicing Computer Contract"),
      row("TER", "Teradyne, Inc.", "Teradyne slips as semiconductor rebound remains selective"),
    ],
  });
});

describe("withoutMissingMovePages", () => {
  it("drops a move page the site refuses and keeps live ones and every other address", async () => {
    const out = await withoutMissingMovePages([
      "/movers/2026-12-29",
      "/stock/RDW/moves/2026-12-29",
      "/stock/TER/moves/2026-12-29",
      "/stock/ZZZ/moves/2026-12-29",
      "/stock/RDW",
      "https://www.stocksbrew.online/stock/TER/moves/2026-12-29",
      "/stock/%E0%A4%A/moves/2026-12-29",
    ]);
    expect(out.paths).toEqual(["/movers/2026-12-29", "/stock/RDW/moves/2026-12-29", "/stock/RDW"]);
    expect(out.dropped).toEqual([
      "/stock/TER/moves/2026-12-29",
      "/stock/ZZZ/moves/2026-12-29",
      "https://www.stocksbrew.online/stock/TER/moves/2026-12-29",
      "/stock/%E0%A4%A/moves/2026-12-29",
    ]);
  });

  it("reads each day once", async () => {
    await withoutMissingMovePages(["/stock/RDW/moves/2026-12-29", "/stock/TER/moves/2026-12-29"]);
    expect(store.reads.filter((id) => id === "US__2026-12-29")).toHaveLength(1);
  });

  it("keeps the move pages of a day it cannot read: announcing is best effort", async () => {
    store.fail = true;
    const out = await withoutMissingMovePages(["/stock/TER/moves/2026-12-29"]);
    expect(out).toEqual({ paths: ["/stock/TER/moves/2026-12-29"], dropped: [] });
  });
});
