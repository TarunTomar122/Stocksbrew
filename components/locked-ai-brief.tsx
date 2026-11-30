"use client";

import type { ReactNode } from "react";
import { useEffect, useState } from "react";

import { useUser } from "@/lib/auth-context";
import { TrackButton } from "@/components/track-button";
import { AnimatedIcon } from "@/components/animated-icon";
import { briefReadyAlertKey, createStockAlert, deleteStockAlert, fetchStockAlerts } from "@/lib/create-alert";

type Props = {
  ticker: string;
  instrumentId: string;
  currentPrice?: number;
  currency?: string;
  isSubscribed: boolean;
  isTracked?: boolean;
  onDemandStatus?: string;
};

export function LockedAiBrief({
  ticker,
  instrumentId,
  isSubscribed,
  isTracked = false,
  onDemandStatus = "",
}: Props) {
  const { user, loading } = useUser();

  if (loading) return null;
  if (user) {
    return (
      <ProBriefPreparingState
        ticker={ticker}
        instrumentId={instrumentId}
        isSubscribed={isSubscribed}
        isTracked={isTracked}
        onDemandStatus={onDemandStatus}
      />
    );
  }

  // Signed out: one quiet line, not a big invitation card (owner, Nov 30: "wtf is this old style").
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-3.5 py-3 sm:px-4">
      <p className="text-[14px] leading-5 text-oa-muted-fg">{`No brief on ${ticker} yet.`}</p>
      <div className="oa-track-outline [&_button]:h-8 [&_button]:px-3 [&_button]:text-[13px]">
        <TrackButton
          ticker={ticker}
          instrumentId={instrumentId}
          tier="free"
          isSubscribed={false}
          isTracked={false}
          untrackedLabel={`Follow ${ticker} to get one`}
          signedOutLabel="Sign in to get one"
        />
      </div>
    </div>
  );
}

function ProBriefPreparingState({
  ticker,
  instrumentId,
  isSubscribed,
  isTracked,
  onDemandStatus,
}: {
  ticker: string;
  instrumentId: string;
  isSubscribed: boolean;
  isTracked: boolean;
  onDemandStatus: string;
}) {
  const normalizedStatus = String(onDemandStatus || "").toLowerCase();
  const isTerminalNoNews = normalizedStatus === "no_articles" || normalizedStatus === "no_brief";
  const isFailed = normalizedStatus === "failed";
  const isComplete = normalizedStatus === "complete";
  const isRunningLike =
    normalizedStatus === "queued" || normalizedStatus === "running" || normalizedStatus === "retry";

  if (!isTracked) {
    if (isRunningLike) return <BriefGeneratingCard ticker={ticker} instrumentId={instrumentId} />;
    return (
      <RadarBriefInvitation
        ticker={ticker}
        action={
          <TrackButton
            ticker={ticker}
            instrumentId={instrumentId}
            tier="free"
            isSubscribed={isSubscribed}
            isTracked={false}
            untrackedLabel={`Track ${ticker} to generate`}
            accent
          />
        }
      />
    );
  }

  if (isTerminalNoNews) {
    return <CoveragePausedBrief ticker={ticker} status={normalizedStatus} />;
  }

  if (isFailed) {
    return (
      <BriefPreparingPanel
        tone="failed"
        badge="Retry queued"
        title={`${ticker} brief hit a snag`}
        body="The last synthesis pass did not finish cleanly. stocksbrew will retry automatically and publish the brief here."
        steps={[
          { done: true, label: "In your Watchlist" },
          { done: true, label: "Sources fetched" },
          { done: false, label: "Retry scheduled" },
        ]}
        footnote="Overview and scorecard data are still available while we retry."
      />
    );
  }

  if (isComplete) {
    return (
      <BriefPreparingPanel
        tone="ready"
        badge="Brief ready"
        title={`${ticker} brief is ready`}
        body="Synthesis finished. The brief will appear here automatically in a moment."
        steps={[
          { done: true, label: "In your Watchlist" },
          { done: true, label: "Sources analyzed" },
          { done: true, label: "AI brief ready" },
        ]}
      />
    );
  }

  return (
    <BriefPreparingPanel
      tone="working"
      badge={isRunningLike ? "AI research in progress" : "Research queued"}
      title={`Researching ${ticker}`}
      body="We are reading the latest sources and will publish the AI brief here automatically."
      steps={[
        { done: true, label: "Tracked" },
        { done: false, label: "Researching" },
        { done: false, label: "AI brief" },
      ]}
      footnote={
        normalizedStatus === "running"
          ? "Usually ready in 10–15 minutes."
          : normalizedStatus === "retry"
          ? "The first source pass was thin, so we widened the search."
          : "Queued behind the names already on the research desk."
      }
    />
  );
}

function BriefGeneratingCard({ ticker, instrumentId }: { ticker: string; instrumentId: string }) {
  return (
    <section className="relative overflow-hidden rounded-2xl border border-outline-variant bg-surface px-5 py-6 sm:px-7 sm:py-7 lg:px-9">
      <div className="brief-research-scan" aria-hidden />
      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-[13px] font-medium text-primary">
            <span className="brief-research-pulse" aria-hidden />
            Research in progress
          </div>
          <h3 className="mt-2 text-[22px] font-medium tracking-tight text-on-surface sm:text-[24px]">
            Researching {ticker}
          </h3>
          <p className="mt-2 max-w-[52ch] text-[13.5px] leading-relaxed text-on-surface-variant">
            We're reading the latest filings, earnings and news, then building the brief here. Usually ready in 10-15 minutes, and this page will refresh automatically.
          </p>
        </div>
        <div className="shrink-0">
          <BriefReadyAlertButton ticker={ticker} instrumentId={instrumentId} />
        </div>
      </div>
    </section>
  );
}

function BriefReadyAlertButton({ ticker, instrumentId }: { ticker: string; instrumentId: string }) {
  const { user } = useUser();
  const [state, setState] = useState<"idle" | "loading" | "on" | "error">("idle");

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    fetchStockAlerts(instrumentId).then((rows) => {
      if (!cancelled && rows.some((row) => row.kind === briefReadyAlertKey() && row.active !== false)) {
        setState("on");
      }
    });
    return () => {
      cancelled = true;
    };
  }, [user, instrumentId]);

  if (!user) return null;

  async function toggle() {
    try {
      if (state === "on") {
        setState("loading");
        const rows = await fetchStockAlerts(instrumentId);
        const row = rows.find((r) => r.kind === briefReadyAlertKey());
        if (row?.id) await deleteStockAlert(row.id);
        setState("idle");
        return;
      }
      setState("loading");
      const result = await createStockAlert({ instrument_id: instrumentId, ticker, kind: "brief_ready" });
      setState(result.ok ? "on" : "error");
    } catch {
      setState("error");
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={state === "loading"}
      className={`inline-flex items-center gap-2 rounded-full border px-4 py-2.5 text-[13px] font-medium transition-colors disabled:cursor-default disabled:opacity-60 ${
        state === "error" ? "t-shake" : ""
      }`}
      style={
        state === "on"
          ? {
              color: "var(--primary)",
              borderColor: "color-mix(in srgb, var(--primary) 45%, var(--outline-variant))",
              background: "color-mix(in srgb, var(--primary) 12%, var(--surface))",
            }
          : {
              color: "var(--on-surface-variant)",
              borderColor: "var(--outline-variant)",
              background: "var(--surface-container-low)",
            }
      }
    >
      {state === "on" ? (
        <span className="t-success-check t-success-check--mini" data-state="in" aria-hidden>
          <svg width={14} height={14} viewBox="0 0 20 20" fill="none">
            <circle cx="10" cy="10" r="8.25" stroke="currentColor" strokeWidth="1.5" />
            <path
              d="M6.5 10.5 9 13l4.5-5.5"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      ) : (
        <AnimatedIcon name="bell" size={14} aria-hidden />
      )}
      {state === "on" ? "We'll email you" : state === "error" ? "Could not set alert" : "Email me when ready"}
    </button>
  );
}

function RadarBriefInvitation({
  ticker,
  action,
}: {
  ticker: string;
  action: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-outline-variant bg-surface px-5 py-6 sm:px-7 sm:py-7 lg:px-9">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-[22px] font-medium tracking-tight text-on-surface sm:text-[24px]">
            Generate the AI brief for {ticker}
          </h3>
          <p className="mt-2 max-w-[50ch] text-[13.5px] leading-relaxed text-on-surface-variant">
            Add it to your Watchlist. We’ll read the latest filings, earnings and news, then build the brief here.
          </p>
        </div>
        <div className="shrink-0">
          {action}
          <p className="mt-2 text-center text-[12px] text-on-surface-variant">Usually 10-15 min</p>
        </div>
      </div>
    </section>
  );
}

function CoveragePausedBrief({
  ticker,
  status,
}: {
  ticker: string;
  status: string;
}) {
  const usedFallbackSources = status === "no_brief";

  return (
    <BriefPreparingPanel
      tone="paused"
      badge="Expanding coverage"
      title={`${ticker} is in your Watchlist. The brief is underway.`}
      body={
        usedFallbackSources
          ? "Not enough solid material for a full brief yet. It will show up here when there is."
          : "Not enough fresh news on this stock yet. The brief will show up here when there is."
      }
      steps={[
        { done: true, label: "In your Watchlist" },
        { done: true, label: "Initial sources checked" },
        { done: false, label: "Brief publishes when ready" },
      ]}
      footnote="Price, scorecard, and technicals are still live on Overview while we fill this in."
    />
  );
}

type BriefPanelTone = "paused" | "working" | "ready" | "failed";

function BriefPreparingPanel({
  tone,
  badge,
  title,
  body,
  steps,
  action,
  footnote,
}: {
  tone: BriefPanelTone;
  badge: string;
  title: string;
  body: string;
  steps: Array<{ done: boolean; label: string }>;
  action?: ReactNode;
  footnote?: string;
}) {
  const styles: Record<
    BriefPanelTone,
    { accent: string; badge: string; footnote: string }
  > = {
    paused: {
      accent: "var(--signal-neutral)",
      badge: "text-on-surface-variant",
      footnote: "text-on-surface-variant",
    },
    working: {
      accent: "var(--primary)",
      badge: "text-primary",
      footnote: "text-on-surface-variant",
    },
    ready: {
      accent: "var(--signal-bullish)",
      badge: "text-[var(--signal-bullish)]",
      footnote: "text-on-surface-variant",
    },
    failed: {
      accent: "var(--signal-bearish)",
      badge: "text-[var(--signal-bearish)]",
      footnote: "text-on-surface-variant",
    },
  };
  const palette = styles[tone];
  const isWorking = tone === "working";

  return (
    <section
      className="relative overflow-hidden border-y border-outline-variant bg-surface"
      aria-live={isWorking ? "polite" : undefined}
    >
      {isWorking ? <div className="brief-research-scan" aria-hidden /> : null}
      <div className="relative px-5 py-7 sm:px-7 sm:py-8 lg:px-9">
        <div className="flex flex-col gap-5 md:flex-row md:items-start md:justify-between">
          <div className="max-w-[680px]">
            <div className={`flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-[0.15em] ${palette.badge}`}>
              {isWorking ? <span className="brief-research-pulse" aria-hidden /> : <span className="h-2 w-2 rounded-full" style={{ background: palette.accent }} aria-hidden />}
              {badge}
            </div>
            <h3 className="mt-3 text-[24px] font-semibold leading-tight tracking-[-0.035em] text-on-surface sm:text-[28px]">
              {title}
            </h3>
            <p className="mt-3 max-w-[620px] text-[13px] leading-6 text-on-surface-variant">
              {body}
            </p>
          </div>
          {footnote ? (
            <p className={`max-w-[280px] border-l-2 pl-3 font-mono text-[10px] leading-5 uppercase tracking-[0.06em] ${palette.footnote}`} style={{ borderColor: palette.accent }}>
              {footnote}
            </p>
          ) : null}
        </div>

        <div className="mt-7 grid border-y border-outline-variant sm:grid-cols-3">
          {steps.map((step, index) => (
            <BriefStatusStep
              key={step.label}
              done={step.done}
              label={step.label}
              index={index}
              active={isWorking && !step.done && (index === 1 || steps[index - 1]?.done)}
              accent={palette.accent}
            />
          ))}
        </div>

        {action ? <div className="mt-6 w-fit">{action}</div> : null}
      </div>
    </section>
  );
}

function BriefStatusStep({
  done,
  label,
  index,
  active,
  accent,
}: {
  done: boolean;
  label: string;
  index: number;
  active: boolean;
  accent: string;
}) {
  return (
    <div className="flex min-h-[76px] items-center gap-3 border-outline-variant px-1 py-4 sm:border-r sm:px-4 sm:last:border-r-0">
      <span className="font-mono text-[10px] font-semibold tabular-nums text-on-surface-variant" aria-hidden>
        0{index + 1}
      </span>
      <div className="min-w-0">
        <p className="text-[12px] font-semibold text-on-surface">{label}</p>
        <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.08em]" style={{ color: done || active ? accent : "var(--on-surface-variant)" }}>
          {done ? "complete" : active ? "working now" : "up next"}
        </p>
      </div>
    </div>
  );
}
