import type { CrashDriver, CrashModule } from "@/lib/portfolio-analysis/types";

import { fallVerdict, riseVerdict } from "@/lib/portfolio-analysis/verdicts";

import { CARD, ChartCard, DOWN, Module, NUM, SPAN, Tick, UP, VsLine, signedPct, signedPts } from "./parts";

/**
 * Past crashes: each shock as a tile (today's mix and the S&P 500 through it), then every holding in the worst one
 * across the page. What today's mix would have done, not what anyone earned.
 */
export function Crashes({ module }: { module: CrashModule }) {
  const worst = module.worst ? module.episodes.find((episode) => episode.id === module.worst!.id) : null;
  const drivers = worst && module.worst ? module.worst.drivers : null;
  return (
    <Module id="crashes" title="Today's mix through past shocks">
      <Episodes module={module} />
      {worst && drivers ? <Drivers name={worst.name} drivers={drivers} /> : null}
    </Module>
  );
}

const HEAD = "border-b border-oa-border px-4 py-1.5 text-[12px] leading-4 text-oa-muted-fg";

/**
 * Each shock as a tile (owner, Dec 3: no bars): its name and year, today's mix's move through it, big and coloured,
 * and the S&P 500's beside a verdict word. Two to a row on a phone, four across the page.
 */
function Episodes({ module }: { module: CrashModule }) {
  return (
    <ul aria-label="Each shock" className={`${SPAN[12]} grid grid-cols-2 gap-3 sm:grid-cols-4 lg:gap-4`}>
      {module.episodes.map((episode) => {
        const verdict = episode.kind === "fall" ? fallVerdict(episode.book, episode.sp) : riseVerdict(episode.book, episode.sp);
        return (
          <li key={episode.id} className={`${CARD} gap-1 px-4 py-3`}>
            <p className="flex items-baseline justify-between gap-2 text-[12.5px] leading-4 text-oa-muted-fg">
              <span className="truncate text-oa-fg" title={episode.name}>
                {episode.name.replace(/^\d{4}\s+/, "").replace(/^./, (c) => c.toUpperCase())}
              </span>
              {/* The year once: "Late-2018 sell-off" already says it. */}
              {episode.name.includes(episode.start.slice(0, 4)) && !/^\d{4}\s/.test(episode.name) ? null : <span className={NUM}>{episode.start.slice(0, 4)}</span>}
            </p>
            <p className={`${NUM} text-[26px] font-medium leading-8`} style={{ color: episode.book < 0 ? DOWN : UP }}>
              {signedPct(episode.book, 0)}
            </p>
            {episode.sp !== null ? <VsLine text={`S&P ${signedPct(episode.sp, 0)}`} verdict={verdict} /> : null}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Every holding in the worst fall, the most damage first: its own move, and the points it took off (or added to) the
 * mix. On a phone a capped table of about eight rows that scrolls inside; wider, the rows run in columns, whole (a
 * height cap would push CSS columns sideways), with no head row.
 */
function Drivers({ name, drivers }: { name: string; drivers: CrashDriver[] }) {
  const grid = "grid grid-cols-[minmax(0,1fr)_3.25rem_4.5rem] items-center gap-2";
  return (
    <ChartCard title={`Each holding in the ${name}`} flush className={SPAN[12]}>
      <div className={`${grid} ${HEAD} sm:hidden`}>
        <span>Holding</span>
        <span className="text-right">Move</span>
        <span className="text-right">On you</span>
      </div>
      <ul className="px-4 py-1 max-sm:max-h-[16.5rem] max-sm:overflow-y-auto max-sm:[scrollbar-width:none] sm:columns-2 sm:gap-x-10 lg:columns-3 [&::-webkit-scrollbar]:hidden">
        {drivers.map((driver) => (
          <li key={driver.ticker} className={`${grid} h-8 break-inside-avoid`}>
            <Tick ticker={driver.ticker} />
            <span className={`${NUM} text-right text-[12.5px] text-oa-muted-fg`}>{signedPct(driver.pct, 0)}</span>
            <span className={`${NUM} text-right text-[13px]`} style={{ color: driver.contribution < 0 ? DOWN : driver.contribution > 0 ? UP : undefined }}>
              {signedPts(driver.contribution)}
            </span>
          </li>
        ))}
      </ul>
    </ChartCard>
  );
}
