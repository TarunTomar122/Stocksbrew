"use client";

import * as React from "react";
import { useRef } from "react";

import { FADE_BOTTOM, useMoreBelow } from "@/components/follow/use-more-below";

import { AppLink } from "@/components/oa/app-link";
import type { StockTimelineItem } from "@/lib/stock-timeline";

import { shortFact } from "./format";
import { Missing, Tag, TONE_COLOR, ToneGlyph } from "./primitives";
import { dayWord, KIND_WORD, type TimelineWeek } from "./timeline-weeks";

function EventCard({ item }: { item: StockTimelineItem }) {
  const tone = item.tone && item.tone !== "flat" ? item.tone : undefined;
  const href = item.href ?? item.sourceUrl ?? null;
  const kind = KIND_WORD[item.kind];
  const cover = "absolute inset-0 z-[1] rounded-lg outline-none focus-visible:ring-1 focus-visible:ring-oa-border";
  const label = item.kind === "news" && item.source ? `${item.title} (${item.source})` : item.title;
  // A long line is said by its main clause when it has a whole one (the Zacks summary's "…, reflecting growing
  // optimism…" goes); otherwise it stays whole. Never cut mid-sentence.
  const said = item.title.split(/\s+/).length > 15 ? shortFact(item.title) || item.title : item.title;
  return (
    <li
      className={`relative rounded-lg border px-2.5 py-2 ${tone ? "" : "border-oa-border bg-oa-bg"} ${href ? "transition-colors hover:brightness-[0.97]" : ""}`}
      // Good and bad read at a glance (owner, Nov 30: "doesn't get info if positive or negative"): a faint tint of the tone.
      style={
        tone
          ? {
              borderColor: `color-mix(in srgb, ${TONE_COLOR[tone]} 35%, var(--oa-border))`,
              background: `color-mix(in srgb, ${TONE_COLOR[tone]} 6%, var(--oa-bg))`,
            }
          : undefined
      }
    >
      {href ? (
        item.href ? (
          <AppLink href={item.href} aria-label={label} className={cover} />
        ) : (
          <a href={href} target="_blank" rel="noopener noreferrer" aria-label={label} title={item.source ? `From ${item.source}` : undefined} className={cover} />
        )
      ) : null}
      <p className="oa-mono text-[11px] leading-4 text-oa-muted-fg">
        {dayWord(item)}
        {kind ? <span style={item.kind === "call" ? { color: "var(--oa-primary)" } : undefined}>{` · ${kind}`}</span> : null}
      </p>
      <p className="mt-0.5 text-pretty text-[13.5px] font-medium leading-5 text-oa-fg">
        {/* Every row says which way it reads (owner, Nov 30): ▲ good, ▼ bad, a grey dot for neither. */}
        {tone ? (
          <ToneGlyph tone={tone} className="mr-1 -translate-y-px align-middle" />
        ) : (
          <span aria-label="Neutral" className="mr-1.5 inline-block size-1.5 -translate-y-0.5 rounded-full bg-oa-muted-fg/60 align-middle" />
        )}
        {said}
        {item.locked ? (
          <span className="ml-1.5 inline-flex -translate-y-px align-middle">
            <Tag tone="primary">Pro</Tag>
          </span>
        ) : null}
      </p>
    </li>
  );
}

/**
 * "What changed" as a vertical weekly timeline beside the read and the risk changes (owner, Nov 30: "timeline could be
 * vertical and share the row … fixed with vertical scroll", "hate text cutting off"): this week on top, one line down
 * the left with a dot per week, each week's few most important events as cards in full (our call, the report and the
 * move before the news), newest first, with the rest counted. On a wide screen it stops at a fixed height and scrolls inside, the
 * bottom edge fading while more sits below; on a phone it runs with the page.
 */
export function ChangedTimeline({ weeks, ticker }: { weeks: TimelineWeek[]; ticker: string }) {
  const list = useRef<HTMLOListElement>(null);
  // The bottom edge fades while more weeks sit below: the inner scroll has no bar to say so.
  const more = useMoreBelow(list, weeks.length);
  if (!weeks.length) return <Missing>Nothing new on {ticker} yet.</Missing>;
  return (
    <ol
      ref={list}
      style={more ? FADE_BOTTOM : undefined}
      aria-label={`What changed on ${ticker}, week by week, newest first`}
      tabIndex={0}
      className="overflow-y-auto px-3.5 py-3 lg:max-h-[28rem] outline-none [scrollbar-width:thin] focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-oa-border sm:px-4"
    >
      {weeks.map((week, index) => (
        <li key={week.monday} className="relative pb-4 pl-6 last:pb-0">
          {/* The line down the weeks, with a dot where each week starts; the newest is filled. */}
          {index < weeks.length - 1 ? <span aria-hidden="true" className="absolute bottom-0 left-[5px] top-3 w-px bg-oa-border" /> : null}
          <span
            aria-hidden="true"
            className={`absolute left-0 top-1 size-3 rounded-full border-2 ${index === 0 ? "border-oa-primary bg-oa-primary" : "border-oa-border bg-oa-card"}`}
          />
          <h4 className="text-[12.5px] font-medium leading-5 text-oa-fg">
            {week.label}
            {week.more > 0 ? <span className="font-normal text-oa-muted-fg">{` · ${week.more} more`}</span> : null}
          </h4>
          <ul className="mt-1.5 flex flex-col gap-2">
            {week.items.map((item) => (
              <EventCard key={item.id} item={item} />
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}
