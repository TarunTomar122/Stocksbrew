import { cleanHeadline, fitHeadline } from "@/lib/headline-short";
import { CardGrid, NUM, Panel, fmtDay } from "@/components/oa/kit";
import { StockLogo } from "@/components/stock-logo";
import { sectorSlug } from "@/lib/screener-shared";
import { insiderHref, moveHref, pairHref, sectorHref } from "@/lib/seo/families";
import { getMovesDay, getRecentMoves, getStockFamily, type FamilyFigures } from "@/lib/seo/family-data";
import { getViewer } from "@/lib/entitlements-server";
import { UnlockCard } from "@/components/oa/gate";
import { AppLink } from "@/components/oa/app-link";
import { capitalize, dayWords } from "@/lib/day-words";
import { caseWireHeadlines } from "@/lib/wire-casing";
import { sessionDayOf } from "@/lib/session-label";

/** `vs`: a comparison row; the label is this stock's ticker and the rival is shown with its logo. */
type Item = { href: string; label: string; meta?: string; vs?: string };

/**
 * A rival with its logo. The panel's title already says "Compare AMD with", so the row names only the rival, never
 * "AMD vs" again on every row (owner rule 1), and no ticker sits there without its logo (rule 4).
 */
function PairLabel({ vs, size }: { vs: string; size: number }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <StockLogo ticker={vs} size={size} />
      {vs}
    </span>
  );
}

function Links({ items }: { items: Item[] }) {
  return (
    <ul className="flex flex-col">
      {items.map((item) => (
        <li key={item.href} className="border-b border-oa-border last:border-b-0">
          <AppLink href={item.href} className="flex items-start justify-between gap-3 px-4 py-2.5 text-[14px] leading-5 text-oa-fg outline-none hover:bg-oa-accent focus-visible:bg-oa-accent">
            {item.vs ? (
              <PairLabel vs={item.vs} size={18} />
            ) : (
              // Whole, never cut with an ellipsis (judge 91): the headline is already within ten words or kept whole.
              <span className="min-w-0 text-pretty">{item.label}</span>
            )}
            {item.meta ? <span className={`${NUM} shrink-0 text-[12.5px] text-oa-muted-fg`}>{item.meta}</span> : null}
          </AppLink>
        </li>
      ))}
    </ul>
  );
}

/** "+33%", "−4.1%". */
function pct(value: number | null | undefined): string | null {
  if (value == null || !Number.isFinite(value)) return null;
  return `${value >= 0 ? "+" : "−"}${Math.abs(value).toFixed(Math.abs(value) >= 10 ? 0 : 1)}%`;
}

function money(value: number | null | undefined): string | null {
  if (value == null || !Number.isFinite(value) || value <= 0) return null;
  if (value >= 1e12) return `$${(value / 1e12).toFixed(1)}T`;
  if (value >= 1e9) return `$${(value / 1e9).toFixed(value >= 1e11 ? 0 : 1)}B`;
  return `$${(value / 1e6).toFixed(0)}M`;
}

/** One line on who did better over the year: "GS beat MS this year", "MS beat GS this year", "About level this year". */
function yearVerdict(us: string, them: string, ours: number | null | undefined, theirs: number | null | undefined): string | null {
  if (ours == null || theirs == null || !Number.isFinite(ours) || !Number.isFinite(theirs)) return null;
  if (Math.abs(ours - theirs) < 3) return "About level over the past year";
  return ours > theirs ? `${us} beat ${them} over the past year` : `${them} beat ${us} over the past year`;
}

/**
 * A rival as a card worth opening (owner, Nov 30: "richer … so this is like oh yes i should click"): its logo and
 * name, who did better over the year in words, and three figures side by side, this stock's and the rival's, the
 * better one in bold (a higher return, a lower price / earnings; company value just says the size).
 */
function CompareCard({ us, ours, them, theirs, href }: { us: string; ours: FamilyFigures; them: string; theirs: FamilyFigures | undefined; href: string }) {
  const verdict = yearVerdict(us, them, ours.ret_1y, theirs?.ret_1y);
  type CompareRow = { label: string; a: string | null; b: string | null; better: "a" | "b" | null };
  const all: CompareRow[] = [
    {
      label: "Past year",
      a: pct(ours.ret_1y),
      b: pct(theirs?.ret_1y),
      better: ours.ret_1y != null && theirs?.ret_1y != null ? (ours.ret_1y > theirs.ret_1y ? "a" : ours.ret_1y < theirs.ret_1y ? "b" : null) : null,
    },
    {
      label: "Price / earnings",
      a: ours.pe && ours.pe > 0 ? `${ours.pe.toFixed(1)}×` : null,
      b: theirs?.pe && theirs.pe > 0 ? `${theirs.pe.toFixed(1)}×` : null,
      better: ours.pe && theirs?.pe && ours.pe > 0 && theirs.pe > 0 ? (ours.pe < theirs.pe ? "a" : ours.pe > theirs.pe ? "b" : null) : null,
    },
    { label: "Company value", a: money(ours.market_cap), b: money(theirs?.market_cap), better: null },
  ];
  const rows = all.filter((row) => row.a || row.b);
  return (
    <AppLink
      href={href}
      className="group flex h-full min-w-0 flex-col gap-2.5 rounded-lg border border-oa-border bg-oa-card p-3.5 outline-none transition-colors hover:border-oa-fg/30 focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--oa-ring)_60%,transparent)]"
    >
      <span className="flex min-w-0 items-center gap-2">
        <StockLogo ticker={them} size={28} />
        <span className="min-w-0">
          <span className="block text-[15px] font-semibold leading-5 text-oa-fg">{`${us} vs ${them}`}</span>
          {theirs?.name ? <span className="block truncate text-[12.5px] leading-4 text-oa-muted-fg">{theirs.name}</span> : null}
        </span>
      </span>
      {verdict ? <span className="text-[13.5px] font-medium leading-5 text-oa-fg">{verdict}</span> : null}
      {rows.length ? (
        <span className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-x-4 gap-y-1 text-[13px] leading-5">
          <span />
          <span className="oa-mono text-right text-[11.5px] text-oa-muted-fg">{us}</span>
          <span className="oa-mono text-right text-[11.5px] text-oa-muted-fg">{them}</span>
          {rows.map((row) => (
            <span key={row.label} className="contents">
              <span className="text-oa-muted-fg">{row.label}</span>
              <span className={`${NUM} text-right ${row.better === "a" ? "font-semibold text-oa-fg" : "text-oa-fg/80"}`}>{row.a ?? "–"}</span>
              <span className={`${NUM} text-right ${row.better === "b" ? "font-semibold text-oa-fg" : "text-oa-fg/80"}`}>{row.b ?? "–"}</span>
            </span>
          ))}
        </span>
      ) : null}
      <span className="mt-auto text-[13px] font-medium text-oa-primary group-hover:underline">{`Compare side by side →`}</span>
    </AppLink>
  );
}

type ExplainedRow = { key: string; href: string; pct: number; when: string; title: string; why: string | null; sources: number };

/**
 * The stock's recent explained moves with their reasons, newest first, a reason told on two days in a row said once
 * ("Nov 18–19", both moves). The reason's sentence and its source count come from that day's move doc.
 */
async function explainMoves(ticker: string, moves: Array<{ day: string; pct: number; title: string; priceAsOf: string | null }>): Promise<ExplainedRow[]> {
  const days = await Promise.all(moves.map((move) => getMovesDay(move.day).catch(() => [])));
  const rows: Array<ExplainedRow & { days: string[]; pcts: number[] }> = [];
  moves.forEach((move, index) => {
    const detail = days[index]?.find((item) => item.ticker === ticker) ?? null;
    // The session the move was priced in: the feed's day is a UTC day and runs a day ahead after 7 PM New York time.
    const sessionDay = sessionDayOf(move.priceAsOf) ?? move.day;
    const title = fitHeadline(cleanHeadline(move.title));
    const last = rows[rows.length - 1];
    if (last && last.title === title) {
      last.days.push(sessionDay);
      last.pcts.push(move.pct);
      return;
    }
    const why = detail?.why && detail.why.trim() !== move.title.trim() ? detail.why.trim().split(/(?<=[.!?])\s+/)[0] ?? null : null;
    rows.push({ key: move.day, href: moveHref(ticker, move.day), pct: move.pct, when: "", title, why, sources: detail?.sources.length ?? 0, days: [sessionDay], pcts: [move.pct] });
  });
  return rows.map(({ days: list, pcts, ...row }) => {
    const sorted = [...list].sort();
    const first = sorted[0]!;
    const lastDay = sorted[sorted.length - 1]!;
    const total = pcts.reduce((acc, value) => acc * (1 + value / 100), 1) * 100 - 100;
    return {
      ...row,
      pct: list.length > 1 ? total : row.pct,
      when:
        list.length > 1
          ? `${fmtDay(first)}–${first.slice(0, 7) === lastDay.slice(0, 7) ? fmtDay(lastDay).replace(/^[A-Za-z]+ /, "") : fmtDay(lastDay)}`
          : capitalize(dayWords(first)) || fmtDay(first),
    };
  });
}

/**
 * The bottom of a stock page: its rivals side by side and its explained
 * moves. Only links to pages that exist; renders nothing for a stock we do
 * not cover or have nothing to link for.
 */
export async function StockFamilyLinks({ ticker }: { ticker: string }) {
  const upper = ticker.toUpperCase();
  // This stock's row and pairs only (cached per stock), not the whole coverage. Unreadable (a partial
  // snapshot, an outage): the page goes without these links rather than failing.
  const family = await getStockFamily(upper).catch(() => null);
  const row = family?.row;
  if (!family || !row) return null;
  const moves = await getRecentMoves();
  const pairs = family.pairs.slice(0, 3);
  // Headlines in sentence case through the wire's shared casing (owner rule 8: no scraped Title Case).
  const recent = caseWireHeadlines(
    moves
      .filter((move) => move.ticker === upper)
      .slice(0, 5)
      .map((move) => ({ ...move, title: move.headline, tickers: [upper] })),
    { [upper]: family.names[upper] ?? null },
  );

  const panels: Array<{ label: string; items: Item[] }> = [];
  // The rivals as compare cards, a row of their own above the explained moves.
  const ours: FamilyFigures = { symbol: upper, name: row.name, day_pct: row.day_pct, ret_1y: row.ret_1y, pe: row.pe, market_cap: row.market_cap };
  const compare = pairs.map((pair) => {
    const other = pair.a === upper ? pair.b : pair.a;
    return { other, href: pairHref(pair.a, pair.b) };
  });
  // Sector, insider trades and earnings are the "Related" row at the top of the page (StockRelatedRow); listing
  // them again here was the same link twice (owner rule 1). Nothing to compare and no explained moves: no section.
  // Moves explained (owner, Nov 30): each move with its reason, repeats said once; the newest open to everyone, the
  // rest for Pro (signed out: sign in first). Held-back moves never reach the page: only their count does.
  const viewer = await getViewer().catch(() => null);
  const plan = viewer?.plan ?? "anon";
  const explained = await explainMoves(upper, recent);
  const openCount = plan === "pro" ? explained.length : Math.min(1, explained.length);
  const open = explained.slice(0, openCount);
  const held = explained.length - openCount;
  if (!panels.length && !compare.length && !explained.length) return null;

  return (
    <section aria-label={`More on ${upper}`} className="mx-auto flex w-full max-w-[84rem] flex-col gap-4 px-2 pb-10 sm:px-6 lg:pb-8">
      {compare.length ? (
        <div className="min-w-0">
          <h2 className="mb-2 px-1 text-[15px] font-semibold leading-5 text-oa-fg">{`Compare ${upper} with`}</h2>
          {/* A row of cards on a wide screen; a sideways row on a phone. */}
          <ul className="flex snap-x gap-3 overflow-x-auto [scrollbar-width:none] md:grid md:grid-cols-3 md:overflow-visible">
            {compare.map((item) => (
              <li key={item.other} className="w-[80%] shrink-0 snap-start md:w-auto">
                <CompareCard us={upper} ours={ours} them={item.other} theirs={family.figures?.[item.other]} href={item.href} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {/* As many columns as panels, so a lone panel fills the row and two never leave a third empty (owner rule 4). */}
      {explained.length ? (
        <Panel flush label="Moves explained">
          <ul className="flex flex-col">
            {open.map((move) => (
              <li key={move.key} className="border-b border-oa-border last:border-b-0">
                <AppLink href={move.href} className="grid grid-cols-1 gap-x-4 gap-y-1 px-4 py-4 outline-none hover:bg-oa-accent focus-visible:bg-oa-accent sm:grid-cols-[7rem_minmax(0,1fr)]">
                  {/* Phone: the move and its day on one line over the headline; wider: a column of their own. */}
                  <span className="flex items-baseline gap-2 sm:block">
                    <span className={`${NUM} block text-[20px] font-semibold leading-7 sm:text-[22px]`} style={{ color: move.pct >= 0 ? "var(--signal-bullish)" : "var(--signal-bearish)" }}>
                      {`${move.pct >= 0 ? "+" : "−"}${Math.abs(move.pct).toFixed(1)}%`}
                    </span>
                    <span className="block text-[12.5px] leading-4 text-oa-muted-fg">{move.when}</span>
                  </span>
                  <span className="min-w-0">
                    <span className="block text-pretty text-[15px] font-semibold leading-5 text-oa-fg">{move.title}</span>
                    {move.why ? <span className="mt-1 block text-pretty text-[13.5px] leading-5 text-oa-muted-fg">{move.why}</span> : null}
                    {move.sources ? <span className="mt-1.5 block text-[12px] leading-4 text-oa-muted-fg">{`${move.sources} ${move.sources === 1 ? "source" : "sources"}`}</span> : null}
                  </span>
                </AppLink>
              </li>
            ))}
          </ul>
          {held > 0 ? (
            <div className="border-t border-oa-border p-3">
              <UnlockCard plan={plan} ticker={upper} rows={Math.min(3, held)} title={`Why ${upper} made ${held === 1 ? "its other big move" : `its other ${held} big moves`}`} />
            </div>
          ) : null}
        </Panel>
      ) : null}
      {!panels.length ? null : panels.length > 1 ? (
        <CardGrid cols={2}>
          {panels.map((panel) => (
            <Panel key={panel.label} flush fill label={panel.label}>
              <Links items={panel.items} />
            </Panel>
          ))}
        </CardGrid>
      ) : (
        <Panel flush label={panels[0]!.label}>
          <Links items={panels[0]!.items} />
        </Panel>
      )}
    </section>
  );
}

/**
 * The stock's other pages as a short row near the top of the stock page, so
 * the way to its sector, insiders, earnings and a backtest is visible before
 * the reader scrolls. Rivals and explained moves are at the foot of the page
 * (StockFamilyLinks), once each. Only links to pages that exist.
 */
export async function StockRelatedRow({ ticker }: { ticker: string }) {
  const upper = ticker.toUpperCase();
  const family = await getStockFamily(upper).catch(() => null);
  const row = family?.row;
  if (!family || !row) return null;
  const links: Item[] = [];
  if (row.sector) links.push({ href: sectorHref(sectorSlug(row.sector)), label: `${row.sector} stocks` });
  links.push({ href: insiderHref(upper), label: "Insider trades" });
  links.push({ href: `/calendar/earnings/${encodeURIComponent(upper)}`, label: "Earnings history" });
  // Was a link in the side rail; the rail is gone and this row is where the stock's other pages live.
  links.push({ href: `/backtest?t=${encodeURIComponent(upper)}`, label: `Backtest ${upper}` });
  return (
    <nav aria-label={`Related to ${upper}`} className="flex flex-wrap items-center gap-x-1.5 gap-y-1.5 border-t border-oa-border px-3.5 py-2.5 sm:px-4">
      <span className="mr-1 text-[13px] leading-5 text-oa-muted-fg">Related</span>
      {links.map((item) => (
        <AppLink
          key={item.href}
          href={item.href}
          className="inline-flex h-8 items-center rounded-full border border-oa-border bg-oa-card px-3 text-[13px] font-medium leading-5 text-oa-fg outline-none transition-colors hover:bg-oa-accent focus-visible:bg-oa-accent"
        >
          {item.vs ? <PairLabel vs={item.vs} size={16} /> : item.label}
        </AppLink>
      ))}
    </nav>
  );
}
