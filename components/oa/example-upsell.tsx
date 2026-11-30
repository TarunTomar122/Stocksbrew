"use client";

import * as React from "react";
import Link from "next/link";

import { OaButton } from "@/components/oa/button";
import { useUser } from "@/lib/auth-context";
import { FREE_COVERED_WORD } from "@/lib/paywall-flag";
import { US_PRO_MONTHLY } from "@/lib/pricing";
import { trackPaywallShown, trackPaywallUnlockClicked } from "@/lib/product-analytics";
import { signInWithGoogle } from "@/lib/sign-in";

/**
 * The end of an example page for someone signed out (owner, Nov 30: "lonely and empty, no upselling"): what the
 * same page does for their own stocks, side by side as Free and Pro, each with one button. Short lines, no paragraph.
 * Hidden once the browser knows someone is signed in.
 */
export function ExampleUpsell({ surface, what }: { surface: string; what: string }) {
  const { user, loading } = useUser();
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => {
    if (!loading && !user) trackPaywallShown({ surface: "entitlement", feature: "tracked_stocks", signedIn: false, step: "sign_in" });
  }, [loading, user]);
  if (loading || user) return null;

  async function start() {
    trackPaywallUnlockClicked({ surface: "entitlement", feature: "tracked_stocks", signedIn: false, step: "sign_in" });
    setBusy(true);
    try {
      await signInWithGoogle({ surface: "paywall" });
      window.location.reload();
    } catch {
      // The sign-in sheet reports its own errors.
    } finally {
      setBusy(false);
    }
  }

  const tick = (text: string) => (
    <li key={text} className="flex items-start gap-2 text-[14px] leading-5 text-oa-fg">
      <span aria-hidden="true" className="mt-0.5 text-oa-primary">✓</span>
      {text}
    </li>
  );
  return (
    <section aria-label={`Get ${what} for your stocks`} className="oa-surface overflow-hidden border border-oa-border bg-oa-card" data-surface={surface}>
      <div className="border-b border-oa-border px-4 py-3.5 sm:px-5">
        <h2 className="text-[18px] font-semibold leading-6 text-oa-fg">{`Get ${what} for your own stocks`}</h2>
      </div>
      <div className="grid gap-px bg-oa-border md:grid-cols-2">
        <div className="flex flex-col gap-3 bg-oa-card px-4 py-4 sm:px-5">
          <p className="text-[13px] font-semibold uppercase tracking-[0.06em] text-oa-muted-fg">Free</p>
          <ul className="flex flex-col gap-1.5">
            {[`Your briefing every morning`, `Buy and sell zones on ${FREE_COVERED_WORD} stocks`, "Alerts when they move"].map(tick)}
          </ul>
          <OaButton size="sm" loading={busy} onClick={start} className="mt-auto self-start max-sm:min-h-11">
            Start free
          </OaButton>
        </div>
        <div className="flex flex-col gap-3 bg-[color-mix(in_srgb,var(--oa-primary)_5%,var(--oa-card))] px-4 py-4 sm:px-5">
          <p className="text-[13px] font-semibold uppercase tracking-[0.06em] text-oa-primary">{`Pro · $${US_PRO_MONTHLY} a month`}</p>
          <ul className="flex flex-col gap-1.5">
            {["Zones and the full report on every stock", "Who is buying and selling", "Agents that watch news and filings"].map(tick)}
          </ul>
          <Link prefetch={false} href="/pricing" className="mt-auto self-start text-[14px] font-medium text-oa-primary hover:underline">
            See Pro →
          </Link>
        </div>
      </div>
    </section>
  );
}
