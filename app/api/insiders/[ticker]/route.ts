import { NextResponse } from "next/server";

import { todayET } from "@/lib/calendar-shared";
import { can } from "@/lib/entitlements";
import { getViewer } from "@/lib/entitlements-server";
import { getInsiderTradesForSymbol } from "@/lib/follow";
import { cleanTicker, insiderWindow } from "@/lib/seo/families";

export const dynamic = "force-dynamic";

/**
 * Every insider trade on one stock in the page's window, for a Pro reader of /insiders/[ticker] (the shared, cached
 * page sends only the newest few; components/follow/insider-table-gated.tsx asks here for the rest). Signed out: 401;
 * signed in without Pro: 403. Never cached.
 */
export async function GET(_request: Request, { params }: { params: { ticker: string } }) {
  const ticker = cleanTicker(params.ticker);
  if (!ticker) return NextResponse.json({ error: "bad_ticker" }, { status: 400 });
  const viewer = await getViewer();
  if (!viewer.uid) return NextResponse.json({ error: "unauthenticated" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  if (!can("ownership_detail", viewer.plan)) return NextResponse.json({ error: "pro_only" }, { status: 403, headers: { "Cache-Control": "no-store" } });
  const all = await getInsiderTradesForSymbol(ticker).catch(() => null);
  if (!all) return NextResponse.json({ error: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  const trades = insiderWindow(all, todayET()).sort((a, b) => (a.filed_at < b.filed_at ? 1 : a.filed_at > b.filed_at ? -1 : 0));
  return NextResponse.json({ trades }, { headers: { "Cache-Control": "private, no-store" } });
}
