"use client";

import * as React from "react";

import { InsiderTable } from "@/components/follow/insider-table";
import { UnlockCard } from "@/components/oa/gate";
import { useUser } from "@/lib/auth-context";
import type { InsiderTradeRow } from "@/lib/follow-shared";

/**
 * A stock's insider trades with the newest few open to everyone and the rest for Pro (owner, Nov 30: "lock and
 * upsell"). The shared page carries only the open rows; a signed-in reader's browser asks /api/insiders/[ticker],
 * which answers with every row for Pro and 403 for anyone else, who gets "Go Pro". Signed out: "Sign in".
 */
export function InsiderTableGated({ ticker, open, held, today }: { ticker: string; open: InsiderTradeRow[]; held: number; today: string }) {
  const { user, loading } = useUser();
  const [all, setAll] = React.useState<InsiderTradeRow[] | null>(null);
  const [plan, setPlan] = React.useState<"anon" | "free" | "pro">("anon");

  React.useEffect(() => {
    if (loading) return;
    if (!user) {
      setPlan("anon");
      return;
    }
    if (held <= 0) return;
    let live = true;
    fetch(`/api/insiders/${encodeURIComponent(ticker)}`, { cache: "no-store" })
      .then(async (res) => {
        if (!live) return;
        if (res.status === 403) setPlan("free");
        else if (res.ok) {
          const data = (await res.json()) as { trades?: InsiderTradeRow[] };
          setPlan("pro");
          if (data.trades) setAll(data.trades);
        } else setPlan("free");
      })
      .catch(() => live && setPlan("free"));
    return () => {
      live = false;
    };
  }, [user, loading, ticker, held]);

  return (
    <div className="flex flex-col gap-3">
      <InsiderTable trades={all ?? open} initialSide="all" group={false} today={today} />
      {held > 0 && !all && !loading ? (
        <UnlockCard plan={plan} ticker={ticker} rows={3} title={`See the other ${held} ${held === 1 ? "trade" : "trades"} and who made them`} />
      ) : null}
    </div>
  );
}
