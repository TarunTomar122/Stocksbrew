"use client";

import Link from "next/link";
import * as React from "react";

import { StockLogo } from "@/components/stock-logo";
import { OTHER_TINT, sectorTint, squarify } from "@/lib/portfolio-analysis/money-map";
import type { ConcentrationTile } from "@/lib/portfolio-analysis/types";

/**
 * The money as a treemap (owner, Dec 3: "more visual, easy to follow"): one tile per company (funds opened) or line,
 * its area its share of the money, tinted by sector, the logo, ticker and share inside when the tile has room for
 * them. The rest is one grey "Other" tile. Laid out squarified (tiles as close to square as the weights allow) in the
 * box's measured pixels, so a narrow phone and a wide desktop both get readable tiles.
 */

type Tile = ConcentrationTile & { other?: number };

function pctWord(value: number): string {
  return `${value >= 9.95 ? Math.round(value) : value.toFixed(1)}%`;
}

export function MoneyMap({ tiles, className = "" }: { tiles: ConcentrationTile[]; className?: string }) {
  const box = React.useRef<HTMLDivElement>(null);
  // A first guess for the server render; the real size replaces it on the client before anyone reads the tiles.
  const [size, setSize] = React.useState({ w: 640, h: 320 });
  React.useEffect(() => {
    const node = box.current;
    if (!node) return;
    const measure = () => setSize({ w: node.clientWidth, h: node.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const placed = tiles.reduce((sum, tile) => sum + tile.weight, 0);
  const rest = Math.max(0, 100 - placed);
  const all: Tile[] = [...tiles];
  // The rest as one tile once it is big enough to see.
  if (rest >= 1) all.push({ ticker: "", name: "Everything else", weight: rest, sector: "", other: rest });
  // Biggest first, and "everything else" always last (bottom right), however big it is: it is not a holding.
  const sorted = [...all].sort((a, b) => (a.other !== undefined ? 1 : b.other !== undefined ? -1 : b.weight - a.weight));
  const rects = squarify(
    sorted.map((tile) => tile.weight),
    { x: 0, y: 0, w: size.w, h: size.h },
  );

  return (
    <div ref={box} className={`relative min-h-[240px] w-full overflow-hidden rounded-[10px] ${className}`} aria-label="The money by holding">
      {sorted.map((tile, index) => {
        const rect = rects[index]!;
        const roomy = rect.w >= 80 && rect.h >= 46;
        const big = rect.w >= 120 && rect.h >= 92;
        const logoOnly = !roomy && rect.w >= 30 && rect.h >= 28;
        const tint = tile.other !== undefined ? OTHER_TINT : sectorTint(tile.sector);
        const style: React.CSSProperties = {
          left: rect.x,
          top: rect.y,
          width: rect.w,
          height: rect.h,
          background: `color-mix(in srgb, ${tint} ${tile.other !== undefined ? 14 : big ? 30 : 24}%, var(--oa-card))`,
        };
        const label = tile.other !== undefined ? `Everything else, ${pctWord(tile.weight)}` : `${tile.ticker}, ${pctWord(tile.weight)}${tile.sector ? `, ${tile.sector}` : ""}`;
        const body =
          tile.other !== undefined ? (
            roomy ? (
              <span className="flex flex-col gap-0.5">
                <span className="text-[12.5px] leading-4 text-oa-muted-fg">Everything else</span>
                <span className="oa-mono text-[13px] font-medium tabular-nums text-oa-fg">{pctWord(tile.weight)}</span>
              </span>
            ) : null
          ) : roomy ? (
            <span className="flex min-w-0 flex-col gap-1">
              <span className="flex min-w-0 items-center gap-1.5">
                <StockLogo ticker={tile.ticker} size={big ? 22 : 18} circle atOnce />
                <span className="oa-mono truncate text-[13px] font-semibold text-oa-fg">{tile.ticker}</span>
              </span>
              <span className={`oa-mono font-medium tabular-nums text-oa-fg ${big ? "text-[24px] leading-7" : "text-[14px] leading-5"}`}>{pctWord(tile.weight)}</span>
            </span>
          ) : logoOnly ? (
            <span className="flex h-full w-full items-center justify-center">
              <StockLogo ticker={tile.ticker} size={Math.min(20, Math.floor(Math.min(rect.w, rect.h) - 10))} circle atOnce />
            </span>
          ) : null;
        const tileClass = `absolute flex rounded-[8px] border-[1.5px] border-oa-card transition-[filter] duration-150 ${logoOnly ? "p-0" : "p-2.5"}`;
        // The rest, and a company we have no stock page for (one inside a fund, often), are not links.
        return tile.other !== undefined || !tile.ticker || tile.page === false ? (
          <div key={tile.ticker || "other"} aria-label={label} title={label} className={tileClass} style={style}>
            {body}
          </div>
        ) : (
          <Link
            key={tile.ticker}
            href={`/stock/${encodeURIComponent(tile.ticker)}`}
            prefetch={false}
            aria-label={label}
            title={`${tile.name || tile.ticker}: ${pctWord(tile.weight)} of the money`}
            className={`${tileClass} outline-none hover:brightness-[0.96] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-oa-fg/30 dark:hover:brightness-110`}
            style={style}
          >
            {body}
          </Link>
        );
      })}
    </div>
  );
}
