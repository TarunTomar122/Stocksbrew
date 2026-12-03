/**
 * The share cards, drawn with Satori (`next/server` ImageResponse) at
 * 1200x630 in the brew style: cream paper, espresso ink, one copper accent,
 * Instrument Sans for words and Geist Mono for numbers, tickers and labels.
 * Green and red only ever mean a gain or a loss. No coloured edges or strips:
 * the owner does not want them on any card. Stocks show their logos.
 *
 * Every card is a pure function of an `OgCard` spec built in `lib/og/data.ts`
 * from real data. A field the data cannot fill is null, and the card leaves
 * that part out instead of drawing a placeholder.
 *
 * Satori notes: every element with more than one child needs `display: flex`,
 * there are no CSS variables, and text is not clamped for us, so long text is
 * cut in `fit()` before it gets here.
 */

import type * as React from "react";

import type {
  OgListRow,
  OgCard,
  OgCheckupCard,
  OgMapTile,
  OgVerdict,
  OgCompareCard,
  OgHoldingsCard,
  OgLandingCard,
  OgLine,
  OgListCard,
  OgQuote,
  OgQuoteCard,
  OgReadCard,
  OgRecordCard,
  OgStat,
  OgStatBar,
  OgTextCard,
  OgTone,
} from "@/lib/og/types";
import { squarify } from "@/lib/portfolio-analysis/money-map";
import { CALL_PLAIN } from "@/lib/plain-copy";
import { C, LineChart, LogoTile, Mark, MoverChip } from "@/lib/og/pieces";
import { OG_HEIGHT, OG_WIDTH } from "@/lib/og/url";

export { C, Mark };

const SANS = "Instrument Sans";
const MONO = "Geist Mono";
const PAD_X = 64;

/* ── text helpers ───────────────────────────────────────────────────────── */

/**
 * Cut text to `max` characters, preferring a whole sentence or clause so a
 * card never ends mid-thought: "A. B." keeps "A." when both do not fit, and
 * "A; B" keeps "A." Only when even the first clause is too long does it cut on
 * a word with an ellipsis.
 */
export function fit(text: string | null | undefined, max: number): string {
  const clean = (text ?? "").replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const head = clean.slice(0, max + 1);
  // The last sentence end (". ", "! ", "? ") or clause break ("; ") inside the limit.
  let best = -1;
  for (const match of head.matchAll(/[.!?](?=\s)|;(?=\s)/g)) {
    if (match.index !== undefined && match.index >= max * 0.45 && match.index < max) best = match.index;
  }
  if (best > 0) return `${clean.slice(0, best).replace(/[\s,;:]+$/, "")}.`;
  const cut = clean.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:.–-]+$/, "")}…`;
}

/** A headline size that keeps long text inside the card. */
export function headlineSize(text: string, steps: Array<[number, number]>, smallest: number): number {
  for (const [maxChars, size] of steps) if (text.length <= maxChars) return size;
  return smallest;
}

function toneColor(tone: OgTone | undefined): string {
  return tone === "up" ? C.up : tone === "down" ? C.down : C.ink;
}

/* ── pieces ─────────────────────────────────────────────────────────────── */

function ToneGlyph({ tone, size = 22 }: { tone: OgTone; size?: number }) {
  if (tone === "flat") {
    return (
      <div style={{ display: "flex", width: size, height: size, alignItems: "center", justifyContent: "center" }}>
        <div style={{ display: "flex", width: size * 0.5, height: size * 0.5, borderRadius: 999, background: C.copper }} />
      </div>
    );
  }
  const d = tone === "up" ? "M12 4 L21 19 L3 19 Z" : "M3 5 L21 5 L12 20 Z";
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" style={{ display: "flex", flexShrink: 0 }}>
      <path d={d} fill={toneColor(tone)} />
    </svg>
  );
}

function Label({ children, color = C.copper, size = 20 }: { children: React.ReactNode; color?: string; size?: number }) {
  return (
    <span style={{ fontFamily: MONO, fontSize: size, letterSpacing: "0.08em", textTransform: "uppercase", color, fontWeight: 500 }}>
      {children}
    </span>
  );
}

function Chip({ children, tone }: { children: React.ReactNode; tone?: OgTone }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        fontFamily: MONO,
        fontSize: 22,
        color: tone ? toneColor(tone) : C.ink,
        background: C.card,
        border: `1.5px solid ${C.border}`,
        borderRadius: 8,
        padding: "4px 12px",
      }}
    >
      {children}
    </div>
  );
}

const CALL_STYLE: Record<string, { bg: string; fg: string }> = {
  Add: { bg: C.upTint, fg: C.up },
  Trim: { bg: C.downTint, fg: C.down },
  Hold: { bg: C.copperTint, fg: C.copper },
};

/** Our call in the words people read (Buy more / Keep / Sell some), in its tone. */
export function CallPill({ call, size = 26, prefix = "Our call" }: { call: string; size?: number; prefix?: string | null }) {
  const style = CALL_STYLE[call] ?? CALL_STYLE.Hold;
  const words = (CALL_PLAIN as Record<string, string>)[call] ?? call;
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        background: style.bg,
        color: style.fg,
        borderRadius: 999,
        padding: `${Math.round(size * 0.3)}px ${Math.round(size * 0.75)}px`,
        fontFamily: SANS,
        fontWeight: 700,
        fontSize: size,
        flexShrink: 0,
      }}
    >
      {prefix ? <span style={{ fontWeight: 600, opacity: 0.8 }}>{prefix}</span> : null}
      <span>{words}</span>
    </div>
  );
}

function Logo({ ticker, logo, size }: { ticker: string; logo: string | null; size: number }) {
  return <LogoTile ticker={ticker} src={logo} size={size} />;
}

/** A plain line chart of closes, green when the window ended higher, red when lower. */
export function Spark({ values, width, height, tone, benchmark }: { values: number[]; width: number; height: number; tone: OgTone; benchmark?: number[] | null }) {
  const all = benchmark && benchmark.length > 1 ? [...values, ...benchmark] : values;
  const min = Math.min(...all);
  const max = Math.max(...all);
  const span = max - min || 1;
  const pad = 6;
  const toPath = (series: number[]) =>
    series
      .map((value, index) => {
        const x = pad + (index / Math.max(1, series.length - 1)) * (width - pad * 2);
        const y = pad + (1 - (value - min) / span) * (height - pad * 2);
        return `${index === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  const line = toPath(values);
  const area = `${line} L${(width - pad).toFixed(1)},${height} L${pad},${height} Z`;
  const color = tone === "down" ? C.down : tone === "up" ? C.up : C.ink;
  const tint = tone === "down" ? C.downTint : tone === "up" ? C.upTint : C.well;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ display: "flex" }}>
      <path d={area} fill={tint} />
      {benchmark && benchmark.length > 1 ? <path d={toPath(benchmark)} stroke={C.faint} strokeWidth={3} fill="none" strokeDasharray="8 7" /> : null}
      <path d={line} stroke={color} strokeWidth={4.5} fill="none" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

/* ── the frame every card shares ────────────────────────────────────────── */

function Frame({ eyebrow, path, footnote, children }: { eyebrow: string | null; path: string; footnote: string | null; children: React.ReactNode }) {
  return (
    <div
      style={{
        width: OG_WIDTH,
        height: OG_HEIGHT,
        display: "flex",
        flexDirection: "column",
        background: C.page,
        color: C.ink,
        fontFamily: SANS,
        position: "relative",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: `34px ${PAD_X}px 0` }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <Mark size={34} />
          <span style={{ fontSize: 29, fontWeight: 600, letterSpacing: "-0.02em" }}>stocksbrew</span>
        </div>
        {eyebrow ? <span style={{ fontSize: 23, color: C.muted }}>{fit(eyebrow, 40)}</span> : null}
      </div>
      <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, padding: `0 ${PAD_X}px` }}>{children}</div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          margin: `0 ${PAD_X}px`,
          padding: "18px 0 34px",
          borderTop: `1.5px solid ${C.border}`,
          gap: 24,
        }}
      >
        <span style={{ fontFamily: MONO, fontSize: 20, color: C.ink, flexShrink: 0 }}>{`stocksbrew.online${path === "/" ? "" : path}`}</span>
        {footnote ? (
          <span style={{ fontFamily: MONO, fontSize: 18, color: C.muted, textAlign: "right" }}>
            {fit(footnote, Math.max(24, Math.floor((OG_WIDTH - PAD_X * 2 - 24 - (17 + path.length) * 12.1) / 10.9)))}
          </span>
        ) : null}
      </div>
    </div>
  );
}

function Lines({ lines, size = 28, max = 2, chars = 95 }: { lines: OgLine[]; size?: number; max?: number; chars?: number }) {
  if (lines.length === 0) return null;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {lines.slice(0, max).map((line, index) => (
        <div key={index} style={{ display: "flex", alignItems: "flex-start", gap: 14 }}>
          <div style={{ display: "flex", marginTop: Math.round(size * 0.22) }}>
            <ToneGlyph tone={line.tone} size={Math.round(size * 0.8)} />
          </div>
          <span style={{ fontSize: size, lineHeight: 1.3, color: C.ink, flexShrink: 1 }}>{fit(line.text, chars)}</span>
        </div>
      ))}
    </div>
  );
}

function StatRow({ stats }: { stats: OgStat[] }) {
  if (stats.length === 0) return null;
  return (
    <div style={{ display: "flex", gap: 14 }}>
      {stats.slice(0, 4).map((stat, index) => (
        <div
          key={index}
          style={{
            display: "flex",
            flexDirection: "column",
            flex: 1,
            background: C.card,
            border: `1.5px solid ${C.border}`,
            borderRadius: 14,
            padding: "14px 18px",
            gap: 4,
          }}
        >
          <Label size={17} color={C.muted}>
            {stat.label}
          </Label>
          <span style={{ fontFamily: MONO, fontSize: 34, color: toneColor(stat.tone), letterSpacing: "-0.02em" }}>{stat.value}</span>
          {stat.sub ? <span style={{ fontFamily: MONO, fontSize: 19, color: stat.subTone ? toneColor(stat.subTone) : C.muted }}>{stat.sub}</span> : null}
        </div>
      ))}
    </div>
  );
}

/* ── cards ──────────────────────────────────────────────────────────────── */

/** "S&P 500" never breaks across lines. */
function keep(text: string): string {
  return text.replace(/S&P 500/g, "S&P\u00a0500");
}

/**
 * A read with a big number: the number, its label and the headline on the left; the curve (or the read's first
 * line) on the right; the stocks as logo chips underneath. Same layout as the portfolio share cards.
 */
function PosterRead({ card }: { card: OgReadCard }) {
  const figure = card.figure!;
  const chips = (card.chips ?? []).slice(0, 6);
  const curve = card.curve && card.curve.mine.length > 1 ? card.curve : null;
  const leftW = curve ? 440 : OG_WIDTH - PAD_X * 2;
  const panelW = OG_WIDTH - PAD_X * 2 - leftW - 40;
  const bodyH = chips.length > 0 ? 318 : 400;
  const valueSize = figure.value.length > 7 ? 92 : figure.value.length > 5 ? 108 : 124;
  const headline = keep(fit(card.headline, curve ? 130 : 150));
  const size = curve ? headlineSize(headline, [[44, 38], [64, 33], [90, 29], [110, 26]], 24) : headlineSize(headline, [[60, 46], [100, 40]], 34);
  return (
    <Frame eyebrow={card.eyebrow} path={card.path} footnote={card.footnote}>
      <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, justifyContent: "center", gap: 22 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 40, height: bodyH }}>
          <div style={{ display: "flex", flexDirection: "column", width: leftW, gap: 14 }}>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span style={{ fontSize: valueSize, fontWeight: 700, lineHeight: 1, letterSpacing: "-0.045em", color: toneColor(figure.tone) }}>{figure.value}</span>
              <span style={{ fontSize: 24, color: C.muted, lineHeight: 1.25, marginTop: 10 }}>{keep(fit(figure.label, 110))}</span>
            </div>
            <span style={{ fontSize: size, fontWeight: 600, lineHeight: 1.18, letterSpacing: "-0.015em" }}>{headline}</span>
            {!curve && card.lines[0] && chips.length === 0 ? <Lines lines={card.lines} max={1} size={24} chars={110} /> : null}
          </div>
          {curve ? (
            <div style={{ display: "flex", flexDirection: "column", width: panelW, height: bodyH, background: C.card, border: `1.5px solid ${C.border}`, borderRadius: 24, padding: "22px 26px 14px", gap: 12 }}>
              <span style={{ fontSize: 21, color: C.muted }}>{fit(curve.title, 48)}</span>
              <LineChart mine={curve.mine} market={curve.market} labels={curve.labels} width={panelW - 52} height={bodyH - 22 - 14 - 21 - 12 - 4} mineLabel={curve.mineLabel} />
            </div>
          ) : null}
        </div>
        {chips.length > 0 ? (
          <div style={{ display: "flex", gap: 12 }}>
            {chips.map((chip, index) => (
              <MoverChip key={index} ticker={chip.ticker} label={chip.ticker} display={chip.display} tone={chip.tone} logo={chip.logo} size={chips.length > 5 ? 19 : 21} />
            ))}
          </div>
        ) : null}
      </div>
    </Frame>
  );
}

function ReadCard({ card }: { card: OgReadCard }) {
  if (card.figure) return <PosterRead card={card} />;
  // 140 characters still fit at the smallest size with two lines under them (lib/og/tool-cards.ts OG_HEADLINE_MAX).
  const headline = fit(card.headline, 140);
  const size = headlineSize(headline, [[48, 70], [80, 62], [100, 56], [120, 50]], 46);
  const lineCount = card.stats && card.stats.length > 0 ? 1 : 2;
  return (
    <Frame eyebrow={card.eyebrow} path={card.path} footnote={card.footnote}>
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", flexGrow: 1, gap: 30, paddingBottom: 8 }}>
        <span style={{ fontSize: size, fontWeight: 700, lineHeight: 1.06, letterSpacing: "-0.03em" }}>{headline}</span>
        <Lines lines={card.lines} max={lineCount} size={29} chars={130} />
        {card.stats && card.stats.length > 0 ? <StatRow stats={card.stats} /> : null}
      </div>
    </Frame>
  );
}

function QuotePanel({ quote, width }: { quote: OgQuote; width: number }) {
  const tone: OgTone = quote.dayPct == null ? "flat" : quote.dayPct > 0 ? "up" : quote.dayPct < 0 ? "down" : "flat";
  const sparkTone: OgTone = quote.sparkPct == null ? "flat" : quote.sparkPct >= 0 ? "up" : "down";
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width,
        background: C.card,
        border: `1.5px solid ${C.border}`,
        borderRadius: 20,
        padding: "24px 26px 20px",
        gap: 6,
      }}
    >
      {quote.level ? (
        <span style={{ fontFamily: MONO, fontSize: quote.level.length > 9 ? 48 : 58, letterSpacing: "-0.03em", lineHeight: 1.05 }}>{quote.level}</span>
      ) : null}
      {quote.change ? (
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <ToneGlyph tone={tone} size={24} />
          <span style={{ fontFamily: MONO, fontSize: 32, color: toneColor(tone) }}>{quote.change}</span>
          {quote.changeLabel ? <span style={{ fontSize: 24, color: C.muted }}>{quote.changeLabel}</span> : null}
        </div>
      ) : null}
      {quote.spark && quote.spark.length > 1 ? (
        <div style={{ display: "flex", flexDirection: "column", marginTop: 14, gap: 8 }}>
          <Spark values={quote.spark} width={width - 52} height={quote.level ? 128 : 190} tone={sparkTone} />
          {quote.sparkLabel ? (
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <Label size={16} color={C.muted}>
                {quote.sparkLabel}
              </Label>
              {quote.sparkPct != null ? (
                <span style={{ fontFamily: MONO, fontSize: 18, color: toneColor(sparkTone) }}>{signed(quote.sparkPct)}</span>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function signed(value: number, digits = 1): string {
  const abs = Math.abs(value).toFixed(digits);
  return `${value > 0 ? "+" : value < 0 ? "−" : ""}${abs}%`;
}

function QuoteCard({ card }: { card: OgQuoteCard }) {
  const headline = card.headline ? fit(card.headline, 105) : null;
  const size = headline ? headlineSize(headline, [[50, 52], [80, 46]], 42) : 0;
  const hasPanel = Boolean(card.quote.level || (card.quote.spark && card.quote.spark.length > 1));
  return (
    <Frame eyebrow={card.eyebrow} path={card.path} footnote={card.footnote}>
      <div style={{ display: "flex", flexGrow: 1, alignItems: "center", gap: 44, paddingBottom: 6 }}>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, gap: 22 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
            {card.showLogo ? <Logo ticker={card.symbol} logo={card.logo} size={80} /> : null}
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span style={{ fontSize: card.symbol.length > 6 ? 54 : 66, fontWeight: 700, letterSpacing: "-0.03em", lineHeight: 1 }}>{card.symbol}</span>
              {card.name ? <span style={{ fontSize: 27, color: C.muted, marginTop: 6 }}>{fit(card.name, 34)}</span> : null}
            </div>
          </div>
          {headline ? <span style={{ fontSize: size, fontWeight: 600, lineHeight: 1.12, letterSpacing: "-0.02em" }}>{headline}</span> : null}
          {card.call || card.note ? (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 12 }}>
              {card.call ? <CallPill call={card.call} size={30} /> : null}
              {card.note ? <span style={{ fontSize: 24, color: C.muted, lineHeight: 1.3 }}>{fit(card.note, 100)}</span> : null}
            </div>
          ) : null}
        </div>
        {hasPanel ? <QuotePanel quote={card.quote} width={400} /> : null}
      </div>
    </Frame>
  );
}

function LandingCard({ card }: { card: OgLandingCard }) {
  const row = card.row;
  const tone: OgTone = row?.dayPct == null ? "flat" : row.dayPct > 0 ? "up" : row.dayPct < 0 ? "down" : "flat";
  return (
    <Frame eyebrow={card.eyebrow} path="/" footnote={card.footnote}>
      <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, justifyContent: "center", gap: 30, paddingBottom: 6 }}>
        <span style={{ fontSize: row ? 68 : 80, fontWeight: 700, lineHeight: 1.02, letterSpacing: "-0.035em", maxWidth: 1000 }}>{card.headline}</span>
        {row ? (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 22,
              background: C.card,
              border: `1.5px solid ${C.border}`,
              borderRadius: 20,
              padding: "20px 24px",
            }}
          >
            <Logo ticker={row.ticker} logo={row.logo} size={64} />
            <div style={{ display: "flex", flexDirection: "column", width: 200, flexShrink: 0 }}>
              <span style={{ fontFamily: MONO, fontSize: 34, lineHeight: 1.1 }}>{row.ticker}</span>
              {row.price ? (
                <div style={{ display: "flex", gap: 10, alignItems: "baseline" }}>
                  <span style={{ fontFamily: MONO, fontSize: 22, color: C.muted }}>{row.price}</span>
                  {row.dayPct != null ? <span style={{ fontFamily: MONO, fontSize: 22, color: toneColor(tone) }}>{signed(row.dayPct)}</span> : null}
                </div>
              ) : null}
            </div>
            <span style={{ fontSize: 24, lineHeight: 1.28, color: C.ink, flex: 1 }}>{fit(row.reason, 140)}</span>
            {row.call ? <CallPill call={row.call} size={24} prefix={null} /> : null}
          </div>
        ) : (
          <span style={{ fontSize: 32, color: C.muted, lineHeight: 1.3, maxWidth: 980 }}>{card.sub}</span>
        )}
      </div>
    </Frame>
  );
}

/**
 * One stock's bar for a figure, on the scale it shares with the other stocks on the card: green or red by sign for
 * returns and growth (from the zero line, drawn when losses and gains share the track), copper for P/E. The better
 * value is drawn solid, the rest faded.
 */
function StatBar({ bar }: { bar: OgStatBar }) {
  const negative = bar.signed && bar.start < bar.zero;
  const color = bar.signed ? (negative ? C.down : C.up) : C.copper;
  const width = Math.max(0, bar.end - bar.start);
  return (
    <div style={{ display: "flex", position: "relative", width: "100%", height: 8, borderRadius: 4, background: C.well }}>
      <div
        style={{
          display: "flex",
          position: "absolute",
          top: 0,
          left: `${(bar.start * 100).toFixed(2)}%`,
          width: `${(width * 100).toFixed(2)}%`,
          height: 8,
          borderRadius: 4,
          background: color,
          opacity: bar.best ? 1 : 0.4,
        }}
      />
      {bar.signed && bar.zero > 0 && bar.zero < 1 ? (
        <div style={{ display: "flex", position: "absolute", top: -3, left: `${(bar.zero * 100).toFixed(2)}%`, width: 2, height: 14, background: C.muted }} />
      ) : null}
    </div>
  );
}

/** Shorter figure names for three or four columns, so a name and its value share one line. */
const NARROW_LABELS: Record<string, string> = { "Forward P/E": "Fwd P/E", "Revenue growth": "Sales growth" };

function CompareCard({ card }: { card: OgCompareCard }) {
  const cols = card.columns.slice(0, 4);
  const headline = card.headline ? fit(card.headline, 95) : cols.map((col) => col.ticker).join(" vs ");
  const size = headlineSize(headline, [[30, 60], [60, 48]], 40);
  const narrow = cols.length > 2;
  return (
    <Frame eyebrow={card.eyebrow} path={card.path} footnote={card.footnote}>
      <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, justifyContent: "center", gap: 26, paddingBottom: 6 }}>
        <span style={{ fontSize: size, fontWeight: 700, lineHeight: 1.08, letterSpacing: "-0.03em" }}>{headline}</span>
        <div style={{ display: "flex", gap: 18 }}>
          {cols.map((col) => {
            const tone: OgTone = col.dayPct == null ? "flat" : col.dayPct > 0 ? "up" : col.dayPct < 0 ? "down" : "flat";
            return (
              <div
                key={col.ticker}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  flex: 1,
                  flexBasis: 0,
                  minWidth: 0,
                  background: C.card,
                  border: `1.5px solid ${C.border}`,
                  borderRadius: 18,
                  padding: narrow ? "18px 20px" : "20px 22px",
                  gap: narrow ? 10 : 12,
                }}
              >
                {narrow ? (
                  // Three or four columns are too narrow for the name beside the call: the call sits under the ticker.
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <Logo ticker={col.ticker} logo={col.logo} size={48} />
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 4 }}>
                      <span style={{ fontFamily: MONO, fontSize: 28, lineHeight: 1.05 }}>{col.ticker}</span>
                      {col.call ? <CallPill call={col.call} size={16} prefix={null} /> : null}
                    </div>
                  </div>
                ) : (
                  <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                    <Logo ticker={col.ticker} logo={col.logo} size={58} />
                    <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
                      <span style={{ fontFamily: MONO, fontSize: 36, lineHeight: 1.05 }}>{col.ticker}</span>
                      {col.name ? <span style={{ fontSize: 19, color: C.muted }}>{fit(col.name, 28)}</span> : null}
                    </div>
                    {col.call ? <CallPill call={col.call} size={21} prefix={null} /> : null}
                  </div>
                )}
                <div style={{ display: "flex", alignItems: "baseline", flexWrap: "wrap", columnGap: 12 }}>
                  {col.price ? <span style={{ fontFamily: MONO, fontSize: narrow ? 30 : 36 }}>{col.price}</span> : null}
                  {col.dayPct != null ? <span style={{ fontFamily: MONO, fontSize: narrow ? 20 : 24, color: toneColor(tone) }}>{signed(col.dayPct)}</span> : null}
                  {col.priceDay ? <span style={{ fontSize: narrow ? 17 : 20, color: C.muted }}>{col.priceDay}</span> : null}
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {col.stats.slice(0, 3).map((stat) => (
                    <div key={stat.label} style={{ display: "flex", flexDirection: "column", gap: 5, borderTop: `1px solid ${C.border}`, paddingTop: 6 }}>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span style={{ fontSize: narrow ? 17 : 19, color: C.muted }}>{narrow ? (NARROW_LABELS[stat.label] ?? stat.label) : stat.label}</span>
                        <span style={{ fontFamily: MONO, fontSize: narrow ? 18 : 20, fontWeight: stat.bar?.best ? 700 : 400, color: toneColor(stat.tone) }}>{stat.value}</span>
                      </div>
                      {stat.bar ? <StatBar bar={stat.bar} /> : null}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </Frame>
  );
}

/**
 * Stocks side by side as equal cards: logo and ticker (with the price when there is one), the move as the big
 * number, then the reason under it, or the row's figures in its place.
 */
function StockCards({ rows }: { rows: OgListRow[] }) {
  const list = rows.slice(0, 3);
  // Tiles with figures and a headline under them are a little taller, for the headline's one line.
  const withStory = list.some((row) => row.facts && row.facts.length > 0 && row.note);
  return (
    <div style={{ display: "flex", gap: 18 }}>
      {list.map((row, index) => (
        <div
          key={`${row.label}-${index}`}
          style={{ display: "flex", flexDirection: "column", flex: 1, background: C.card, border: `1.5px solid ${C.border}`, borderRadius: 20, padding: "20px 22px", gap: 10, height: withStory ? 264 : 236 }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <LogoTile ticker={row.ticker ?? row.label} src={row.logo} size={46} />
            <span style={{ fontFamily: MONO, fontSize: 28 }}>{row.label}</span>
            {row.price ? <span style={{ fontFamily: MONO, fontSize: 22, color: C.muted, marginLeft: "auto" }}>{row.price}</span> : null}
          </div>
          {row.value ? (
            <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
              <span style={{ fontSize: 54, fontWeight: 700, letterSpacing: "-0.04em", lineHeight: 1, color: toneColor(row.tone) }}>{row.value}</span>
              {row.valueLabel ? <span style={{ fontSize: 21, color: C.muted }}>{row.valueLabel}</span> : null}
            </div>
          ) : null}
          {row.facts && row.facts.length > 0 ? (
            <div style={{ display: "flex", gap: 22, marginTop: withStory ? 4 : "auto" }}>
              {row.facts.slice(0, 2).map((fact) => (
                <div key={fact.label} style={{ display: "flex", flexDirection: "column" }}>
                  <span style={{ fontFamily: MONO, fontSize: 30, lineHeight: 1.1, color: toneColor(fact.tone) }}>{fact.value}</span>
                  <span style={{ fontSize: 19, color: C.muted }}>{fact.label}</span>
                </div>
              ))}
            </div>
          ) : null}
          {row.facts && row.facts.length > 0 && row.note ? (
            // Chosen to fit whole in one line, measured with this font and size (lib/og/rules.ts TILE_HEADLINE); never cut.
            <span style={{ fontSize: 19, color: C.ink, lineHeight: 1.25, marginTop: "auto" }}>{row.note}</span>
          ) : null}
          {(!row.facts || row.facts.length === 0) && row.note ? (
            <span style={{ fontSize: 21, color: C.ink, lineHeight: 1.28 }}>{fit(row.note, 78)}</span>
          ) : null}
        </div>
      ))}
    </div>
  );
}

function ListCard({ card }: { card: OgListCard }) {
  if (card.rows.some((row) => row.ticker)) {
    const headline = keep(fit(card.headline, 110));
    const size = headlineSize(headline, [[50, 50], [80, 44]], 40);
    return (
      <Frame eyebrow={card.eyebrow} path={card.path} footnote={card.footnote}>
        <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, justifyContent: "center", gap: 26, paddingBottom: 6 }}>
          <span style={{ fontSize: size, fontWeight: 700, lineHeight: 1.08, letterSpacing: "-0.03em" }}>{headline}</span>
          <StockCards rows={card.rows} />
        </div>
      </Frame>
    );
  }
  const headline = fit(card.headline, 100);
  const size = headlineSize(headline, [[45, 60], [75, 52]], 46);
  return (
    <Frame eyebrow={card.eyebrow} path={card.path} footnote={card.footnote}>
      <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, justifyContent: "center", gap: 24, paddingBottom: 6 }}>
        <span style={{ fontSize: size, fontWeight: 700, lineHeight: 1.06, letterSpacing: "-0.03em" }}>{headline}</span>
        <div style={{ display: "flex", flexDirection: "column", background: C.card, border: `1.5px solid ${C.border}`, borderRadius: 18, padding: "6px 22px" }}>
          {card.rows.slice(0, 3).map((row, index) => (
            <div
              key={`${row.label}-${index}`}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 18,
                padding: "13px 0",
                borderTop: index === 0 ? "none" : `1px solid ${C.border}`,
              }}
            >
              <span style={{ fontFamily: MONO, fontSize: 27, width: 118, flexShrink: 0 }}>{row.label}</span>
              {row.value ? (
                <span style={{ fontFamily: MONO, fontSize: 27, width: 128, flexShrink: 0, color: toneColor(row.tone), textAlign: "right", justifyContent: "flex-end" }}>
                  {row.value}
                </span>
              ) : null}
              <span style={{ fontSize: 24, color: C.ink, flex: 1, lineHeight: 1.25 }}>{fit(row.note, 70)}</span>
            </div>
          ))}
        </div>
      </div>
    </Frame>
  );
}

function RecordCard({ card }: { card: OgRecordCard }) {
  const title = fit(card.title, 60);
  const titleSize = headlineSize(title, [[22, 64], [36, 54]], 46);
  const record = card.record;
  return (
    <Frame eyebrow={card.eyebrow} path={card.path} footnote={card.footnote}>
      <div style={{ display: "flex", flexGrow: 1, alignItems: "center", gap: 40, paddingBottom: 6 }}>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, gap: 18 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={{ fontSize: titleSize, fontWeight: 700, lineHeight: 1.04, letterSpacing: "-0.03em" }}>{title}</span>
            {card.subtitle ? <span style={{ fontSize: 26, color: C.muted }}>{fit(card.subtitle, 60)}</span> : null}
          </div>
          {card.headline ? <span style={{ fontSize: 30, lineHeight: 1.25, fontWeight: 600 }}>{fit(card.headline, 120)}</span> : null}
          {card.chips.length > 0 ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {card.chipsLabel ? (
                <Label size={17} color={C.muted}>
                  {card.chipsLabel}
                </Label>
              ) : null}
              <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                {card.chips.slice(0, 6).map((chip) => (
                  <Chip key={chip} tone={undefined}>
                    {chip}
                  </Chip>
                ))}
              </div>
            </div>
          ) : null}
        </div>
        {record ? (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              width: 390,
              background: C.card,
              border: `1.5px solid ${C.border}`,
              borderRadius: 20,
              padding: "22px 24px",
              gap: 14,
            }}
          >
            <Label size={17}>{record.title}</Label>
            {record.rows.map((row) => (
              <div key={row.label} style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                <span style={{ fontSize: 22, color: C.muted }}>{row.label}</span>
                <span style={{ fontFamily: MONO, fontSize: row.big ? 42 : 30, color: toneColor(row.tone), letterSpacing: "-0.02em" }}>{row.value}</span>
              </div>
            ))}
            {record.spark && record.spark.length > 1 ? (
              <Spark values={record.spark} benchmark={record.benchmark} width={342} height={110} tone={record.sparkTone} />
            ) : null}
            {record.period ? <span style={{ fontFamily: MONO, fontSize: 16, color: C.muted, lineHeight: 1.35 }}>{fit(record.period, 80)}</span> : null}
          </div>
        ) : null}
      </div>
    </Frame>
  );
}

/** A portfolio's holdings: the title and total value on the left, the biggest positions as rows on the right. */
function HoldingsCard({ card }: { card: OgHoldingsCard }) {
  const rows = card.rows.slice(0, 6);
  const total = card.total;
  const totalTone: OgTone = total?.dayPct == null ? "flat" : total.dayPct > 0 ? "up" : total.dayPct < 0 ? "down" : "flat";
  const rowPad = rows.length > 5 ? 9 : 12;
  return (
    <Frame eyebrow={card.eyebrow} path={card.path} footnote={card.footnote}>
      <div style={{ display: "flex", flexGrow: 1, alignItems: "center", gap: 40, paddingBottom: 6 }}>
        <div style={{ display: "flex", flexDirection: "column", width: 400, gap: 30 }}>
          <span style={{ fontSize: 54, fontWeight: 700, lineHeight: 1.04, letterSpacing: "-0.035em" }}>{fit(card.title, 40)}</span>
          {total ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <span style={{ fontFamily: MONO, fontSize: total.value.length > 9 ? 54 : 62, letterSpacing: "-0.03em", lineHeight: 1 }}>{total.value}</span>
              {total.change ? (
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <ToneGlyph tone={totalTone} size={22} />
                  <span style={{ fontFamily: MONO, fontSize: 26, color: toneColor(totalTone) }}>{total.change}</span>
                  {total.label ? <span style={{ fontSize: 23, color: C.muted }}>{total.label}</span> : null}
                </div>
              ) : null}
            </div>
          ) : card.coverage ? (
            <span style={{ fontSize: 26, color: C.muted }}>{fit(card.coverage, 40)}</span>
          ) : null}
        </div>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, background: C.card, border: `1.5px solid ${C.border}`, borderRadius: 20, padding: "4px 24px" }}>
          {rows.map((row, index) => {
            const tone: OgTone = row.dayPct == null ? "flat" : row.dayPct > 0 ? "up" : row.dayPct < 0 ? "down" : "flat";
            return (
              <div
                key={row.ticker}
                style={{ display: "flex", alignItems: "center", gap: 16, padding: `${rowPad}px 0`, borderTop: index === 0 ? "none" : `1px solid ${C.border}` }}
              >
                <LogoTile ticker={row.ticker} src={row.logo} size={40} />
                <span style={{ fontFamily: MONO, fontSize: 26, width: 92, flexShrink: 0 }}>{row.ticker}</span>
                <div style={{ display: "flex", alignItems: "baseline", gap: 8, flex: 1 }}>
                  <span style={{ fontFamily: MONO, fontSize: 23, color: C.muted }}>{row.price ?? ""}</span>
                  {row.day ? <span style={{ fontSize: 17, color: C.muted }}>{row.day}</span> : null}
                </div>
                <span style={{ fontFamily: MONO, fontSize: 24, color: toneColor(tone), width: 104, flexShrink: 0, justifyContent: "flex-end", textAlign: "right" }}>
                  {row.dayPct != null ? signed(row.dayPct) : ""}
                </span>
                <div style={{ display: "flex", width: 132, flexShrink: 0, justifyContent: "flex-end" }}>{row.call ? <CallPill call={row.call} size={18} prefix={null} /> : null}</div>
              </div>
            );
          })}
        </div>
      </div>
    </Frame>
  );
}

function TextCard({ card }: { card: OgTextCard }) {
  const title = fit(card.title, 90);
  const size = headlineSize(title, [[30, 76], [55, 66], [75, 58]], 52);
  return (
    <Frame eyebrow={card.eyebrow} path={card.path} footnote={card.footnote}>
      <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, justifyContent: "center", gap: 26, paddingBottom: 6, maxWidth: 1000 }}>
        <span style={{ fontSize: size, fontWeight: 700, lineHeight: 1.04, letterSpacing: "-0.035em" }}>{title}</span>
        {card.sub ? <span style={{ fontSize: 31, color: C.muted, lineHeight: 1.3 }}>{fit(card.sub, 150)}</span> : null}
        {card.chips && card.chips.length > 0 ? (
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            {card.chips.slice(0, 5).map((chip) => (
              <Chip key={chip}>{chip}</Chip>
            ))}
          </div>
        ) : null}
        {card.stats && card.stats.length > 0 ? <StatRow stats={card.stats} /> : null}
      </div>
    </Frame>
  );
}

/* ── checkup (Analysis) ─────────────────────────────────────────────────── */

function mapPct(value: number): string {
  return `${value >= 9.95 ? Math.round(value) : value.toFixed(1)}%`;
}

/** The money map: squarified tiles (the page's own layout), each with its logo, ticker and share when it has room. */
function MapTiles({ tiles, width, height }: { tiles: OgMapTile[]; width: number; height: number }) {
  const ordered = [...tiles].sort((a, b) => (a.ticker === null ? 1 : b.ticker === null ? -1 : b.weight - a.weight));
  const rects = squarify(
    ordered.map((tile) => tile.weight),
    { x: 0, y: 0, w: width, h: height },
  );
  return (
    <div style={{ display: "flex", position: "relative", width, height }}>
      {ordered.map((tile, index) => {
        const rect = rects[index]!;
        const roomy = rect.w >= 96 && rect.h >= 70;
        const big = rect.w >= 170 && rect.h >= 130;
        const logoOnly = !roomy && rect.w >= 42 && rect.h >= 40;
        return (
          <div
            key={tile.ticker ?? "rest"}
            style={{
              position: "absolute",
              left: rect.x + 2,
              top: rect.y + 2,
              width: Math.max(0, rect.w - 4),
              height: Math.max(0, rect.h - 4),
              background: tile.tint,
              borderRadius: 12,
              display: "flex",
              flexDirection: "column",
              alignItems: logoOnly ? "center" : "flex-start",
              justifyContent: logoOnly ? "center" : "flex-start",
              padding: logoOnly ? 0 : 14,
              gap: 6,
            }}
          >
            {tile.ticker === null ? (
              roomy ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  <span style={{ fontSize: 20, color: C.muted }}>Everything else</span>
                  <span style={{ fontFamily: MONO, fontSize: 22, color: C.ink }}>{mapPct(tile.weight)}</span>
                </div>
              ) : null
            ) : roomy ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <Logo ticker={tile.ticker} logo={tile.logo} size={big ? 34 : 26} />
                  <span style={{ fontFamily: MONO, fontSize: big ? 24 : 20, fontWeight: 500, color: C.ink }}>{tile.ticker}</span>
                </div>
                <span style={{ fontFamily: MONO, fontSize: big ? 40 : 24, fontWeight: 500, color: C.ink, letterSpacing: "-0.02em" }}>{mapPct(tile.weight)}</span>
              </div>
            ) : logoOnly ? (
              <Logo ticker={tile.ticker} logo={tile.logo} size={Math.min(30, Math.floor(Math.min(rect.w, rect.h) - 14))} />
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

const TILE_FILL: Record<OgVerdict["tone"], string> = { bad: "#f6e1dd", good: "#e2eee5", flat: C.card };

function CheckupCard({ card }: { card: OgCheckupCard }) {
  const rows = card.rows.slice(0, 4);
  const spread = card.spread;
  return (
    <Frame eyebrow={card.eyebrow} path={card.path} footnote={card.footnote}>
      <div style={{ display: "flex", gap: 22, paddingTop: 24, paddingBottom: 22, flexGrow: 1 }}>
        <MapTiles tiles={card.tiles} width={540} height={420} />
        <div style={{ display: "flex", flexDirection: "column", gap: 14, width: 510, flexShrink: 0 }}>
          <div style={{ display: "flex", flexDirection: "column", background: C.ink, color: C.page, borderRadius: 18, padding: "16px 22px" }}>
            <span style={{ fontSize: 21, opacity: 0.72 }}>
              {card.unit === "stocks" ? `${card.holdings} ${card.holdings === 1 ? "holding that behaves" : "holdings that behave"} like` : `${card.holdings} ${card.holdings === 1 ? "holding" : "holdings"}, spread like`}
            </span>
            <div style={{ display: "flex", alignItems: "flex-end", gap: 12 }}>
              <span style={{ fontFamily: MONO, fontSize: 72, fontWeight: 500, letterSpacing: "-0.04em", lineHeight: 1.02 }}>{card.bets}</span>
              <span style={{ fontSize: 28, opacity: 0.75, paddingBottom: 8 }}>{card.unit}</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 6 }}>
              {spread ? (
                <div style={{ display: "flex", fontSize: 19, fontWeight: 600, color: "#ffffff", background: spread.tone === "bad" ? C.down : spread.tone === "good" ? C.up : C.muted, borderRadius: 999, padding: "2px 12px" }}>
                  {spread.word}
                </div>
              ) : null}
              {card.spBets ? <span style={{ fontFamily: MONO, fontSize: 18, opacity: 0.72 }}>{`S&P ${card.spBets}`}</span> : null}
              {card.lean ? <div style={{ display: "flex", fontSize: 19, fontWeight: 600, border: "1.5px solid #6f675a", borderRadius: 999, padding: "1px 12px" }}>{card.lean}</div> : null}
            </div>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 14 }}>
            {rows.map((row, index) => {
              const tone = row.verdict?.tone ?? "flat";
              const wide = rows.length % 2 === 1 && index === rows.length - 1;
              return (
                <div
                  key={row.label}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    width: wide ? 510 : 248,
                    height: 112,
                    background: TILE_FILL[tone],
                    border: `1.5px solid ${C.border}`,
                    borderRadius: 18,
                    padding: "10px 16px",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <span style={{ fontSize: 18, color: C.muted }}>{row.label}</span>
                    <div style={{ display: "flex", gap: 4 }}>
                      {row.logos.map((item) => (
                        <Logo key={item.ticker} ticker={item.ticker} logo={item.logo} size={22} />
                      ))}
                    </div>
                  </div>
                  <span style={{ fontFamily: MONO, fontSize: 38, fontWeight: 500, letterSpacing: "-0.03em", lineHeight: 1.1 }}>{row.figure}</span>
                  {row.verdict ? (
                    <span style={{ fontSize: 18, fontWeight: 600, color: tone === "bad" ? C.down : tone === "good" ? C.up : C.ink }}>{row.verdict.word.replace(/×/g, "x")}</span>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </Frame>
  );
}

export function OgCardView({ card }: { card: OgCard }) {
  switch (card.kind) {
    case "read":
      return <ReadCard card={card} />;
    case "quote":
      return <QuoteCard card={card} />;
    case "landing":
      return <LandingCard card={card} />;
    case "compare":
      return <CompareCard card={card} />;
    case "list":
      return <ListCard card={card} />;
    case "record":
      return <RecordCard card={card} />;
    case "text":
      return <TextCard card={card} />;
    case "holdings":
      return <HoldingsCard card={card} />;
    case "checkup":
      return <CheckupCard card={card} />;
  }
}
