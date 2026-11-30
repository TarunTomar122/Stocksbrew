"use client";

import * as React from "react";

import { useUser } from "@/lib/auth-context";
import type { FeatureId, Plan } from "@/lib/entitlements";
import { trackPaywallShown, trackPaywallUnlockClicked } from "@/lib/product-analytics";
import { signInWithGoogle } from "@/lib/sign-in";
import { useProCheckout } from "@/lib/use-pro-checkout";

/**
 * A report tab's one lock line (owner, Nov 30), in place of what the server left out: Who owns it's names, amounts and
 * dates (lib/entitlements.ts `ownership_detail`), the pre-earnings read (`pre_earnings_read`). Signed out it signs in
 * and reloads, so a Pro account sees it and a Free one sees the Pro line; signed in it opens checkout. One small line,
 * not a card.
 */
export function TabLock({ plan, ticker, label, feature }: { plan: Plan; ticker: string; label: string; feature: FeatureId }) {
  const { user } = useUser();
  const { openCheckout, busy: checkingOut } = useProCheckout("paywall");
  const [busy, setBusy] = React.useState(false);
  const step = plan === "anon" ? "sign_in" : "upgrade";

  React.useEffect(() => {
    trackPaywallShown({ surface: "entitlement", feature, ticker, signedIn: plan !== "anon", step });
  }, [feature, plan, ticker, step]);

  async function unlock() {
    trackPaywallUnlockClicked({ surface: "entitlement", feature, ticker, signedIn: Boolean(user), step });
    if (step === "upgrade" || user) {
      await openCheckout({ feature });
      return;
    }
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

  return (
    <button
      type="button"
      onClick={unlock}
      disabled={busy || checkingOut}
      className="inline-flex min-w-0 items-center gap-1.5 self-start rounded px-2 text-[13px] font-medium leading-5 text-oa-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--oa-ring)_60%,transparent)] disabled:opacity-60 sm:px-0"
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-3.5 shrink-0">
        <rect x="5" y="10.5" width="14" height="9.5" rx="2" />
        <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
      </svg>
      <span className="text-pretty text-left">{busy || checkingOut ? "Opening…" : label}</span>
      <span aria-hidden="true">→</span>
    </button>
  );
}

/** Fixed placeholder shapes for the hidden rows: no real name, amount or date is ever in the page. */
const PLACEHOLDER_ROWS = [
  [44, 12, 16],
  [36, 12, 14],
  [50, 12, 18],
];

/**
 * Where a group's rows would be when they are part of Pro (owner, Nov 30): a lock, a teaser in counts the page may
 * show ("See the 4 insiders who sold $12.1M"), three placeholder rows of fixed grey shapes, and one button that says
 * one thing: "Sign in" signed out, "Go Pro" on Free. The rows themselves never reach the browser (section-data.ts).
 */
export function LockedRows({ plan, ticker, feature, title }: { plan: Plan; ticker: string; feature: FeatureId; title: string }) {
  const { user } = useUser();
  const { openCheckout, busy: checkingOut } = useProCheckout("paywall");
  const [busy, setBusy] = React.useState(false);
  const step = plan === "anon" ? "sign_in" : "upgrade";

  React.useEffect(() => {
    trackPaywallShown({ surface: "entitlement", feature, ticker, signedIn: plan !== "anon", step });
  }, [feature, plan, ticker, step]);

  async function unlock() {
    trackPaywallUnlockClicked({ surface: "entitlement", feature, ticker, signedIn: Boolean(user), step });
    if (step === "upgrade" || user) {
      await openCheckout({ feature });
      return;
    }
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

  return (
    <div className="flex flex-1 flex-col border-t border-oa-border">
      <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 sm:px-4">
        <p className="flex min-w-0 items-center gap-1.5 text-[13.5px] font-medium leading-5 text-oa-fg">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-3.5 shrink-0 text-oa-muted-fg">
            <rect x="5" y="10.5" width="14" height="9.5" rx="2" />
            <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
          </svg>
          <span className="text-pretty">{title}</span>
        </p>
        <button
          type="button"
          onClick={unlock}
          disabled={busy || checkingOut}
          className="inline-flex h-7 shrink-0 items-center rounded-full bg-oa-primary px-3 text-[12.5px] font-medium text-oa-primary-fg outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--oa-ring)_60%,transparent)] disabled:opacity-60"
        >
          {busy || checkingOut ? "Opening…" : plan === "anon" ? "Sign in" : "Go Pro"}
        </button>
      </div>
      <div aria-hidden="true">
        {PLACEHOLDER_ROWS.map(([name, chip, amount], index) => (
          <div key={index} className="flex h-9 items-center gap-3 border-t border-oa-border px-3.5 sm:px-4">
            <span className="h-2.5 rounded-full bg-oa-muted-fg/15" style={{ width: `${name}%` }} />
            <span className="ml-auto h-2.5 rounded-full bg-oa-muted-fg/15" style={{ width: `${chip}%` }} />
            <span className="h-2.5 rounded-full bg-oa-muted-fg/20" style={{ width: `${amount}%` }} />
          </div>
        ))}
      </div>
    </div>
  );
}
