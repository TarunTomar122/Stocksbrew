import Link from "next/link";

import { FOCUS, NUM, fmtMoney } from "@/components/oa/kit";
import { StockLogo } from "@/components/stock-logo";
import type { BuiltList, RankedStock } from "@/lib/best-stocks";
import { CALL_PLAIN } from "@/lib/plain-copy";

/**
 * The ranked rows of a list. Each row is one link to the stock page: rank, logo, name and ticker, the reason it is on
 * the list in one line, the price, the number that ranks it, and our call as one coloured word (owner, Nov 30: no
 * bars, "useless sliders"; "We'd keep it, not buy more" said in two words). Server-rendered from the slim RankedStock
 * rows, so no price zone ever reaches the page.
 */

const CALL_COLOR = { Add: "var(--signal-bullish)", Hold: "var(--oa-muted-fg)", Trim: "var(--signal-bearish)" } as const;

function CallWord({ call }: { call: RankedStock["call"] }) {
  if (!call) return <span className="text-oa-muted-fg">–</span>;
  const color = CALL_COLOR[call];
  return (
    <span
      className="inline-flex h-6 items-center whitespace-nowrap rounded-full border px-2 text-[12.5px] font-semibold"
      style={{ color, borderColor: `color-mix(in srgb, ${color} 40%, transparent)`, background: `color-mix(in srgb, ${color} 9%, transparent)` }}
    >
      {CALL_PLAIN[call]}
    </span>
  );
}

export function RankedList({ built }: { built: BuiltList }) {
  const { shown, list } = built;
  const cols = "grid-cols-[1.25rem_minmax(0,1fr)_auto] md:grid-cols-[2rem_minmax(0,1fr)_5.5rem_6rem_6.5rem]";
  return (
    <div>
      <div aria-hidden="true" className={`hidden ${cols} gap-x-4 border-b border-oa-border bg-oa-bg px-4 py-1.5 text-[12.5px] leading-4 text-oa-muted-fg md:grid`}>
        <span>#</span>
        <span>Stock</span>
        <span className="text-right">Price</span>
        <span className="text-right">{list.metric.label}</span>
        <span className="text-right">Our call</span>
      </div>
      <ol>
        {shown.map((row) => (
          <li key={row.symbol} className="border-b border-oa-border last:border-b-0">
            <Link
              href={`/stock/${encodeURIComponent(row.symbol)}`}
              prefetch={false}
              className={`grid ${cols} items-center gap-x-3 px-4 py-2.5 hover:bg-oa-accent md:gap-x-4 ${FOCUS}`}
            >
              <span className={`${NUM} text-[13px] text-oa-muted-fg`}>{row.rank}</span>

              <span className="min-w-0">
                <span className="flex min-w-0 items-center gap-2">
                  <StockLogo ticker={row.symbol} size={20} />
                  <span className={`${NUM} shrink-0 text-[14px] font-semibold text-oa-fg`}>{row.symbol}</span>
                  {row.name !== row.symbol ? <span className="min-w-0 truncate text-[14px] text-oa-muted-fg">{row.name}</span> : null}
                </span>
                {row.why ? <span className="mt-0.5 block truncate text-[13px] leading-5 text-oa-muted-fg" title={row.why}>{row.why}</span> : null}
              </span>

              <span className={`${NUM} hidden text-right text-[14px] text-oa-fg md:block`}>{fmtMoney(row.price)}</span>

              {/* Phones: the ranking number and the call stack at the right edge. */}
              <span className="flex flex-col items-end gap-1 md:contents">
                <span className={`${NUM} text-right text-[14px] font-semibold leading-5 text-oa-fg`}>{list.metric.format(row.value)}</span>
                <span className="text-right md:block">
                  <CallWord call={row.call} />
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
}
