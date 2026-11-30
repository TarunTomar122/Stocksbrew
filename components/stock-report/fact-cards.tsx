import { Fragment, type CSSProperties } from "react";
import type { EvidenceBar, EvidenceLine } from "@/lib/call-evidence";
import { TONE_COLOR } from "./primitives";

/**
 * What the call rests on, as fact cards in a row (owner, Nov 12, on the bullets above the checks: "It looks completely
 * fucked up. It's a very big issue for me"). Each card is one big figure, a label of a few words, at most one line, and
 * the number it is set against written under it (the S&P 500, the forecast, the high). The cards
 * come from the evidence's structured fields (lib/call-evidence.ts `EvidenceCard`), never from its sentences; the
 * source sits in the card's hover title, not under it (owner rule 4).
 *
 * Equal columns that fill the row (one per card, at most three), equal heights; on a phone, one card per row.
 */

/** Columns at the row's own width: one per card up to three, all on one line once the row has room. */
function rowStyle(count: number): CSSProperties {
  return { ["--n" as string]: Math.min(Math.max(count, 1), 3) };
}
// Cards in one row are the same height (the grid stretches them); the row itself keeps its natural height, so a card
// is never padded out to a taller neighbouring column (council, Nov 12).
// On a narrow column (a phone) the cards sit in one row that scrolls sideways, not a tall stack (owner, Nov 30).
const ROW =
  "flex snap-x gap-3 overflow-x-auto [scrollbar-width:none] [@container(min-width:30rem)]:grid [@container(min-width:30rem)]:grid-cols-[repeat(var(--n),minmax(0,1fr))] [@container(min-width:30rem)]:overflow-visible";
const CARD = "min-w-0 rounded-lg border border-oa-border bg-oa-bg px-3 py-2.5 [container-type:inline-size]";

/**
 * The number the figure is set against, written out on one quiet line (owner, Nov 30: "sliders is a bad choice here"):
 * "Forecast $3.90", "Last close $238.10 · High $376.35". A value that is the card's big figure is not said again
 * (council, Nov 12: "+83%" twice).
 */
function Versus({ pair, figure }: { pair: readonly [EvidenceBar, EvidenceBar]; figure: string }) {
  const said = pair.filter((bar) => bar.display !== figure);
  if (!said.length) return null;
  return (
    <p className="text-[13px] leading-[18px] text-oa-muted-fg">
      {said.map((bar, index) => (
        <Fragment key={bar.label}>
          {index ? <span aria-hidden="true">{" · "}</span> : null}
          {`${bar.label} `}
          <span className="oa-mono font-medium text-oa-fg">{bar.display}</span>
        </Fragment>
      ))}
    </p>
  );
}

export function FactCards({ lines, label }: { lines: ReadonlyArray<EvidenceLine>; label: string }) {
  // Every line built by lib/call-evidence.ts has its card; anything without one is left out, never shown as a sentence.
  const cards = lines.filter((line) => Boolean(line.card));
  if (!cards.length) return null;
  return (
    <div className="[container-type:inline-size]">
      {/* Three cards share the row; one or two size to what they say, never one card stretched across the page
          (owner, Nov 30: "why this card stretching"). */}
      <ul role="list" aria-label={label} className={cards.length >= 3 ? ROW : "flex flex-wrap gap-3"} style={cards.length >= 3 ? rowStyle(cards.length) : undefined}>
        {cards.map((line) => {
          const card = line.card;
          const color = card.tone ? TONE_COLOR[card.tone] : "var(--oa-fg)";
          return (
            // The full sentence stays readable to a screen reader; the source is the hover title.
            <li key={line.id} className={`${CARD} ${cards.length >= 3 ? "w-[72%] shrink-0 snap-start [@container(min-width:30rem)]:w-auto" : "w-full sm:w-auto sm:min-w-[15rem]"}`} title={line.source} aria-label={line.text}>
              <div aria-hidden="true" className="min-w-0">
                <p className="oa-mono text-[24px] font-semibold leading-7 tracking-[-0.01em]" style={{ color }}>
                  {card.figure}
                </p>
                <p className="text-[13px] leading-[18px] text-oa-muted-fg">{card.label}</p>
                {card.line ? <p className="mt-1.5 text-pretty text-[13.5px] leading-5 text-oa-fg">{card.line}</p> : null}
                {card.compare ? <div className="mt-1.5"><Versus pair={card.compare} figure={card.figure} /></div> : null}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
