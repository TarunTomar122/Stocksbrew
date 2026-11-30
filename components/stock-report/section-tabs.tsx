"use client";

import * as React from "react";

/** `mark`: a quiet mark after the label, such as the tab's signal dot (./signal-ui.tsx `TabDot`). */
type Tab = { id: string; label: string; count?: number | null; mark?: React.ReactNode };

/**
 * The report's deeper sections as tabs: one section on screen at a time, so
 * the page is the call, the chart and the read, then whichever part the
 * reader picks. A link to a section's hash opens its tab.
 *
 * Only the first tab is in the page as sent. The rest are drawn here, from
 * data the page already holds: the one picked at once, and the others one
 * by one while the browser is idle, so each is in the page (hidden) soon
 * after load and a tap shows it with no wait. Sending all eight as markup
 * was most of every stock page's weight.
 */
export function SectionTabs({ sections, renderPanel }: { sections: Tab[]; renderPanel: (id: string) => React.ReactNode }) {
  const ids = sections.map((section) => section.id);
  const [active, setActive] = React.useState(ids[0] ?? "");
  const [drawn, setDrawn] = React.useState<ReadonlySet<string>>(() => new Set(ids.slice(0, 1)));
  const strip = React.useRef<HTMLDivElement>(null);
  const root = React.useRef<HTMLDivElement>(null);
  const key = ids.join(",");

  // The chosen tab is drawn on the render that shows it (below), then kept.
  React.useEffect(() => {
    setDrawn((current) => (current.has(active) ? current : new Set(current).add(active)));
  }, [active]);

  // The others, one per idle moment, so drawing them never holds up a tap or a scroll.
  const missing = ids.some((id) => !drawn.has(id));
  React.useEffect(() => {
    if (!missing) return;
    const known = key.split(",");
    const drawOne = () =>
      setDrawn((current) => {
        const id = known.find((candidate) => !current.has(candidate));
        return id ? new Set(current).add(id) : current;
      });
    if (typeof window.requestIdleCallback === "function") {
      const handle = window.requestIdleCallback(drawOne, { timeout: 4000 });
      return () => window.cancelIdleCallback(handle);
    }
    const handle = window.setTimeout(drawOne, 400);
    return () => window.clearTimeout(handle);
  }, [drawn, missing, key]);

  React.useEffect(() => {
    const known = key.split(",");
    const fromHash = () => {
      const hash = decodeURIComponent(window.location.hash.slice(1));
      if (!known.includes(hash)) return;
      setActive(hash);
      window.requestAnimationFrame(() => root.current?.scrollIntoView({ block: "start" }));
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, [key]);

  // Keep the chosen tab in view inside the strip without moving the page.
  React.useEffect(() => {
    const container = strip.current;
    const chip = container?.querySelector<HTMLElement>(`[data-tab="${active}"]`);
    if (!container || !chip) return;
    const left = chip.offsetLeft - 12;
    const right = chip.offsetLeft + chip.offsetWidth + 12;
    if (left < container.scrollLeft) container.scrollTo({ left, behavior: "smooth" });
    else if (right > container.scrollLeft + container.clientWidth) container.scrollTo({ left: right - container.clientWidth, behavior: "smooth" });
  }, [active]);

  const choose = (id: string) => {
    setActive(id);
    // Keep the router's history state: a null state here makes Back from the next page a no-op in the app router.
    window.history.replaceState(window.history.state, "", `#${id}`);
    const top = root.current?.getBoundingClientRect().top ?? 0;
    // Only scroll back up when the tabs have scrolled away; a tap near the strip keeps the page still.
    if (top < 0) root.current?.scrollIntoView({ block: "start" });
  };

  return (
    <div ref={root} className="scroll-mt-[101px] md:scroll-mt-14 lg:scroll-mt-2">
      <nav
        aria-label="Report sections"
        className="sticky top-[101px] z-20 -mx-2 md:top-[52px] md:z-30 border-b border-oa-border bg-[color-mix(in_srgb,var(--oa-page)_92%,transparent)] backdrop-blur-xl sm:-mx-6 lg:top-0 lg:mx-0"
      >
        {/* Pills in a tray with an icon each, the way the chart's range buttons read (owner, Nov 30: "easy to miss"). */}
        <div ref={strip} role="tablist" className="oa-scroll-fade flex gap-1 overflow-x-auto px-2 py-2 [scrollbar-width:none] sm:px-6 lg:px-0 [&::-webkit-scrollbar]:hidden">
          {sections.map((section) => {
            const current = section.id === active;
            return (
              <a
                key={section.id}
                href={`#${section.id}`}
                role="tab"
                aria-selected={current}
                aria-controls={`tab-${section.id}`}
                data-tab={section.id}
                onClick={(event) => {
                  event.preventDefault();
                  choose(section.id);
                }}
                className={`relative flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-[14px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--oa-ring)_60%,transparent)] ${
                  current
                    ? "border-oa-fg bg-oa-fg text-oa-bg"
                    : "border-oa-border bg-oa-card text-oa-fg hover:border-oa-fg/40"
                }`}
              >
                <TabIcon id={section.id} />
                {section.label}
                {section.count ? <span className="oa-mono text-[11px] opacity-70">{section.count}</span> : null}
                {section.mark ?? null}
              </a>
            );
          })}
        </div>
      </nav>
      {ids.map((id) => (
        <div key={id} id={`tab-${id}`} role="tabpanel" hidden={id !== active} className="pt-4">
          {drawn.has(id) || id === active ? renderPanel(id) : null}
        </div>
      ))}
    </div>
  );
}

/** A small icon per report tab, so the bar reads as a set of places at a glance. */
const TAB_ICON_PATHS: Record<string, string[]> = {
  overview: ["M4 13h6V4H4zM14 20h6v-9h-6zM14 4h6v4h-6zM4 20h6v-4H4z"],
  technicals: ["M3 17l5-5 4 4 8-8", "M15 8h5v5"],
  financials: ["M4 20V10M10 20V4M16 20v-7M22 20H2"],
  valuation: ["M12 3v18", "M7 21h10", "M4 7h16", "m6 7-3 7a3 3 0 0 0 6 0L6 7Z", "m18 7-3 7a3 3 0 0 0 6 0l-3-7Z"],
  earnings: ["M4 5h16v15H4z", "M4 9h16", "M8 3v4M16 3v4"],
  ownership: ["M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z", "M2.5 20a6.5 6.5 0 0 1 13 0", "M16 4.5a3.5 3.5 0 0 1 0 6.5", "M18 14a6.5 6.5 0 0 1 3.5 6"],
  news: ["M5 4h11a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2V4Z", "M9 8h5M9 12h5M9 16h3"],
  peers: ["M8 7h12M8 7l3-3M8 7l3 3", "M16 17H4m12 0-3-3m3 3-3 3"],
};

function TabIcon({ id }: { id: string }) {
  const paths = TAB_ICON_PATHS[id];
  if (!paths) return null;
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-4 shrink-0">
      {paths.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
