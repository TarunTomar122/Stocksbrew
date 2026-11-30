import type { ResultCardFacts } from "@/lib/results/types";

/**
 * The inbox: one list of what happened for a person while they were away,
 * merged from the stores that already record it (agent runs, call changes,
 * fired price alerts, reason checks, filings by investors they follow, insider
 * buys in their stocks, strategy rebalances, the weekly memo). Nothing here is
 * stored as an inbox item: every item is derived from a real record on each
 * read, so its id is built from that record and stays the same between reads.
 *
 * Pure types and constants, no server imports: the bell, the page and the
 * route all read this file.
 */

export const INBOX_KINDS = ["agent", "call", "results", "alert", "reason", "follow", "insider", "filing", "strategy", "memo"] as const;
export type InboxKind = (typeof INBOX_KINDS)[number];

export type InboxTone = "up" | "down" | "flat";

export type InboxItem = {
  /** Stable: built from the record it came from ("call:NVDA:2026-11-09"), so read state and React keys hold between reads. */
  id: string;
  kind: InboxKind;
  /** When it happened, ISO. A record that only has a day gets that day's US close (4 PM ET). */
  at: string;
  /**
   * When it reached the inbox, when that is later than `at`: an agent run that reported an earlier session's close
   * files it under that session (`at`) but it is new since the run, so read state goes by this time.
   */
  arrivedAt?: string;
  /** The New York day of `at`, YYYY-MM-DD, for grouping. */
  day: string;
  /** `at` is a real time of day. False when the record only had a day, so no clock time is shown for it. */
  exact: boolean;
  /** The stocks it is about, first one leads (its logo shows). */
  tickers: string[];
  /** One full sentence: what happened and why it matters to this person. */
  text: string;
  /** An optional second line: the reason given with the record, in its own words. */
  detail: string | null;
  /** Where the evidence is: the stock page, the agent's run log, the filing. */
  href: string;
  /** `href` leaves the site (an SEC filing). */
  external: boolean;
  /** Who reported it, short: "Your agent", "Our call", "SEC Form 4". */
  source: string;
  tone: InboxTone;
  /** A check that found nothing: listed, but never counted as unread. */
  quiet: boolean;
  /** Pro-only detail was left out (a rebalance's names on Free): the row shows the plan's lock mark beside it. */
  locked: boolean;
  /**
   * Two items with the same key within DEDUPE_WINDOW_MS are one event reported twice (a call change in the call's
   * history and in the call-change event log): only the one with the higher `weight` is kept.
   */
  dedupeKey: string;
  weight: number;
  /** Items on the same thread (one stock's call) keep only the newest: an older change was replaced by a newer one. */
  thread: string | null;
  /**
   * A day's price move the item reports (an agent's move or level finding): the signed percent, the day it closed
   * on, and what a normal day is for that stock (its average absolute daily move), when known. The read counts
   * moves against that baseline.
   */
  move?: InboxMove | null;
  /**
   * A move outside the regular session (lib/inbox/extended.ts): the percent from the regular close, after hours ("post")
   * or pre-market ("pre"), the print's price and time. Never a session's move, so it is not `move`.
   */
  extended?: { pct: number; session: "post" | "pre"; price: number; at: string; holding: boolean } | null;
  /** A results row's words for the read above the list (lib/inbox/words.ts resultsItem); absent on every other item. */
  result?: InboxResult | null;
  /**
   * A call change's own record (lib/inbox/words.ts callItem), so the changes of one day to the same call can be said
   * as one row (foldCallChanges). `from` is null where this person may not see the call's history.
   */
  callChange?: { from: "Buy more" | "Keep" | "Sell some" | null; to: "Buy more" | "Keep" | "Sell some" } | null;
  /**
   * The read above the list already says all of it (lib/inbox/read.ts rowsAfterRead): the page draws no row for it,
   * but it still counts as shown, so opening the page reads it.
   */
  told?: boolean;
};

/**
 * What the read needs from a results row (lib/results): its short headline, the row's sentence without the move (for
 * when the headline says the move), the signed move for ranking, the move in a few words, and where our call stands.
 */
export type InboxResult = {
  headline: string;
  figures: string;
  movePct: number | null;
  /** The move is an after-hours or pre-market print before the reaction session (lib/results pickMove), not a session's. */
  moveSession?: "after_hours" | "pre_market" | null;
  moveWords: string | null;
  call: { status: "changed" | "held"; call: string } | null;
  /** The price the move ended at (the print's for an after-hours or pre-market move), when the read knows it. */
  movePrice?: number | null;
  /** What a "Biggest things" card says about the report (lib/results/words.ts resultCardFacts); absent on older items. */
  card?: ResultCardFacts | null;
};

/** `close`: the price the move ended at, when the finding said it, so the read can end on it (judges, ship 50). */
export type InboxMove = { pct: number; day: string; normalPct: number | null; close?: number | null };

/** A report coming up as the list draws it: the finished sentence, and a second line when there is one. */
export type UpcomingLine = { ticker: string; date: string; text: string; note: string | null };

/** A report coming up on one of the person's stocks, from the earnings calendar: earnings prep, not an event yet. */
export type UpcomingReport = {
  ticker: string;
  /** The report day, YYYY-MM-DD (New York). */
  date: string;
  session: "bmo" | "amc" | "unknown";
  /** "has moved 5.9% on a typical report", from its own past reports; null without a measured history. */
  history: string | null;
  /** The usual size of its move on a report, percent, unsigned; null without history. */
  usualPct: number | null;
  /** The usual report move against a normal day ("about three times a normal day"), when both are known. */
  vsDay: string | null;
};

/** What the bell and the popover need: the unread count and the newest few, without the evidence detail. */
export type InboxSummary = {
  signedIn: boolean;
  /** Signed out: the example portfolio's inbox. */
  example: boolean;
  /** Unread rows (each stock once a day), not items. */
  unread: number;
  seenAt: string | null;
  /** The popover's rows' items, newest first. */
  items: InboxItem[];
  /** Marking the popover's items read clears only them: nothing unread outside them sits at or before the newest shown. */
  clearable: boolean;
  /** False when a source could not be read, so an empty list is not presented as "nothing happened". */
  complete: boolean;
  /** Agent proposals waiting for an answer (lib/proposals.ts): counted on the bell beside the unread rows. */
  proposals?: number;
};

/** Sent on window when "Mark all read" saved, so the bell clears its count at once. */
export const INBOX_SEEN_EVENT = "stocksbrew:inbox-seen";

/** How far back the inbox reaches. */
export const INBOX_DAYS = 14;
/** Most items kept after merging. */
export const MAX_ITEMS = 240;
/** How many rows the bell's popover shows (each stock once a day, as on the page). */
export const POPOVER_ROWS = 6;
/** How far ahead the inbox looks for reports on the person's stocks. */
export const UPCOMING_DAYS = 7;
/**
 * Two reports of one event can be days apart: the call is written one evening and the change event logged at the
 * next watchlist rebuild, which after a Friday change is Monday.
 */
export const DEDUPE_WINDOW_MS = 96 * 3600 * 1000;
/** Someone who has never opened the inbox starts with the last three days unread, not two weeks of it. */
export const FIRST_SEEN_DAYS = 3;

export const KIND_LABEL: Record<InboxKind, string> = {
  agent: "Agents",
  call: "Calls",
  results: "Earnings",
  alert: "Price alerts",
  reason: "Reasons",
  follow: "Investors",
  insider: "Insiders",
  filing: "Filings",
  strategy: "Strategies",
  memo: "Memo",
};
