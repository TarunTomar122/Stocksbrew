import { unstable_cache } from "next/cache";

import { resolveSector } from "@/lib/gics-sector";
import { sectorSlug } from "@/lib/screener-shared";
import { allSectorMedians, type AllSectorMedians, type SectorMedians } from "@/lib/sector-medians-shared";
import { getCoverage } from "@/lib/seo/family-data";

async function readAllSectorMedians(): Promise<AllSectorMedians> {
  const coverage = await getCoverage();
  return allSectorMedians(coverage.rows);
}

// Every sector in one small entry (a dozen sectors, a dozen figures each, plus each stock's sector): one coverage read
// an hour serves every stock page.
const getAllSectorMediansCached = unstable_cache(readAllSectorMedians, ["sector-medians-v1"], { revalidate: 3600 });

/**
 * The covered stocks' middle figures for a stock's sector (growth, margins, returns, debt, yields; at least five stocks
 * with a figure), for the stock page's Key figures. The sector is the one the screener files the stock in; a stock
 * outside the coverage falls back to its industry or sector label (`resolveSector`, the screener's own mapping). Null
 * when neither finds a sector or the coverage cannot be read.
 */
export async function getSectorMedians(stock: { ticker: string; sector?: string | null; industry?: string | null }): Promise<SectorMedians | null> {
  const all = await getAllSectorMediansCached().catch(() => null);
  if (!all) return null;
  const slug = all.symbolSector[stock.ticker.toUpperCase()] ?? sectorSlug(resolveSector({ sector: stock.sector, industry: stock.industry }) ?? stock.sector);
  return (slug && all.bySector[slug]) || null;
}
