"use client";

// A client component only so its markup is not sent twice: as a server component every stock page carried
// this whole skeleton again in its React data, even when it never showed. It has no state.

/**
 * Loading state for the stock report. It mirrors the real layout box for box
 * (price and call, the chart, the follow column, the read, the section tabs) so nothing
 * jumps when the data arrives.
 */

function Bone({ className = "" }: { className?: string }) {
  return <span className={`block animate-pulse rounded-md bg-oa-secondary ${className}`} />;
}

function PanelBone({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`oa-surface min-w-0 overflow-hidden border border-oa-border bg-oa-card ${className}`}>{children}</div>;
}

export function StockReportSkeleton() {
  return (
    <div className="mx-auto w-full max-w-[84rem] px-2 pb-24 pt-3 sm:px-6 sm:pt-6 lg:pb-10" aria-busy="true" aria-label="Loading stock">
      <div className="grid grid-cols-1 gap-4">
        <div className="order-1 min-w-0">
          <PanelBone>
            <div className="px-3.5 pt-3.5 sm:px-4 sm:pt-4">
              {/* The call word and the name on one line, as the header draws them. */}
              <div className="flex items-center gap-3">
                <Bone className="size-10 shrink-0" />
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <Bone className="h-10 w-40" />
                  <Bone className="h-6 w-48" />
                </div>
              </div>
              <div className="mt-2 grid gap-x-6 gap-y-3 md:grid-cols-[auto_minmax(0,1fr)]">
                <div className="flex flex-col gap-1.5">
                  <Bone className="h-6 w-56" />
                  <Bone className="h-3 w-36" />
                  <Bone className="h-6 w-48 rounded-full" />
                </div>
                <div className="rounded-xl bg-oa-bg px-3.5 py-3">
                  <Bone className="h-3 w-20" />
                  <Bone className="mt-2 h-7 w-40" />
                  <Bone className="mt-2 h-3.5 w-full" />
                  <Bone className="mt-3 h-10 w-3/4" />
                </div>
              </div>
            </div>
            <div className="flex items-center justify-between px-3.5 pb-2 pt-3 sm:px-4">
              <Bone className="h-9 w-52 sm:h-8" />
              <Bone className="h-4 w-24" />
            </div>
            <div className="px-3.5 pb-3 sm:px-4">
              <Bone className="h-[240px] w-full sm:h-[300px]" />
            </div>
          </PanelBone>
        </div>

        <div className="order-2 flex min-w-0 flex-col gap-4">
          <PanelBone>
            <div className="border-b border-oa-border px-3.5 py-2.5 sm:px-4">
              <Bone className="h-3 w-20" />
            </div>
            <div className="px-3.5 py-3.5 sm:px-4">
              <Bone className="h-7 w-4/5" />
              <Bone className="mt-3 h-4 w-full" />
              <Bone className="mt-2 h-4 w-11/12" />
              <Bone className="mt-2 h-4 w-3/5" />
            </div>
            <div className="grid border-t border-oa-border md:grid-cols-2">
              {Array.from({ length: 2 }).map((_, column) => (
                <div key={column} className="flex flex-col gap-2.5 px-3.5 py-3 sm:px-4">
                  <Bone className="h-3 w-28" />
                  <Bone className="h-4 w-full" />
                  <Bone className="h-4 w-5/6" />
                  <Bone className="h-4 w-2/3" />
                </div>
              ))}
            </div>
          </PanelBone>
          <BelowBones />
        </div>
      </div>
    </div>
  );
}

/** What changed while its reads finish: a panel of week cards, in its place beside the read (report.tsx). */
export function StockChangedSkeleton() {
  return (
    <div className="flex h-full min-w-0 flex-col" aria-busy="true" aria-label="Loading what changed">
      <PanelBone>
        <div className="border-b border-oa-border px-3.5 py-2.5 sm:px-4">
          <Bone className="h-3 w-28" />
        </div>
        <div className="flex flex-col gap-2 px-3.5 py-3 sm:px-4">
          <Bone className="h-3 w-20" />
          {Array.from({ length: 4 }).map((_, index) => (
            <Bone key={index} className="ml-6 h-12" />
          ))}
        </div>
      </PanelBone>
    </div>
  );
}

function BelowBones() {
  return (
    <div className="flex gap-4 border-b border-oa-border pb-3 pt-1">
      {Array.from({ length: 6 }).map((_, index) => (
        <Bone key={index} className="h-4 w-16 shrink-0" />
      ))}
    </div>
  );
}

/** The lower half while its reads finish: the section tabs (below.tsx); what changed has its own (StockChangedSkeleton). */
export function StockBelowSkeleton() {
  return (
    <div data-phone-section="view" className="flex min-w-0 flex-col gap-4" aria-busy="true" aria-label="Loading the report">
      <BelowBones />
    </div>
  );
}
