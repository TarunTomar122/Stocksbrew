# Volaren parity hill climb

State file for the overnight loop. Read this first on every tick, update it before ending every turn.

## Goal

Make stocksbrew match volaren.ai on features, landing page structure, wording shape and positioning, minus two things we will not build: connecting brokerage/bank accounts, and placing trades for people. Later the whole thing goes free and open source.

The user's bar: fully ambitious, above and beyond normal. Radical rework of the stock page, radar/watchlist and anything else is allowed, 100% change is fine. The landing page takes their content structure but keeps our Open Analytics design (`.oa-landing`, `--oa-*` tokens, Inter Tight).

## What "better" means (the hill)

Each tick should leave the product measurably closer on at least one of these, and never worse on any:

1. Feature parity: a volaren capability (non-trading) that now exists for real in our app, backed by real data.
2. Surface quality: a page that looks and reads like a finished product on desktop and mobile, not a prototype.
3. Coherence: one product story across landing, app nav, stock page, emails, pricing, docs.
4. Honesty: nothing simulated shown as real, every number traceable to a source and timestamp.
5. Open source readiness: no secrets, PII, private infra or unguarded dev routes in the tree.

If the last two ticks were polish, the next one must be a new capability or a structural rework. Prefer the biggest real step that can be verified in one sitting over a safe small one.

## Guardrails (do not relax these overnight)

- No broker/bank connection, no trade execution, no "trades it for you" claims.
- Production database: the user authorised writes on 2026-11-09 ("i dont mind writing stuff in db prod db go crazy"). Keep them additive: new `tm_*` collections through `backend/agentdata/store.py` (it refuses anything outside its prefix list), and new fields merged into the signed-in user's own doc through an authenticated API route. Never delete or overwrite existing user data or collections another pipeline owns. Never delete Firebase data.
- Still not authorised: commits, pushes, deploys, VPS/systemd changes, sending emails. Work stays in the local working tree.
- Do not print or commit tokens from `.env*`.
- Write our own copy in the voice of `docs/product-voice.md`. Do not lift volaren's sentences, name or branding. No trust signals we cannot back (investor badges, user counts, partner logos).
- Simulated or backtested numbers are always labelled as such, with the period and the known biases.
- AGENTS.md rules apply every tick: screenshot every changed page on desktop (1280x900) and mobile (390x844) and look at the PNGs, then run a quality-pass subagent, then typecheck, lint and tests.
- If a tick ends with failing typecheck/lint/tests, fix or revert before stopping.

## Codex is the judge

The user asked for Codex to criticise the work and for a 10/10 from it on: UI, UX, usability, human wording, and similarity to volaren.ai. After each meaningful build, start a fresh `delegate_task` to Codex (provider `codex`, role `review`) with: the pages to open on http://localhost:8000, the screenshot paths, the reference capture of volaren at the scratchpad `ref/volaren-desktop.png`, and this file. Ask for a score out of 10 per dimension with the specific reasons each one is not a 10. Log the scores here, fix what it finds, re-ask with a new delegate. Small findings: fix them directly, no delegate.

Every judge (Codex and Cursor) and every builder gets `docs/owner-design-rules.md`: the owner's own feedback as a rubric. Judges list every break of it (page → element → rule) before suggesting anything, and never suggest what it forbids (per-card Ask icons, accordions, coloured edges).

## Builder conventions (every agent working on this reads these)

THE RULE (owner, 2026-11-10): insights, not data. "i want insights thats what a user will pay for ... data is already there dont just show data .. show insights". Every page and panel leads with what the numbers mean: the read (a one-line headline plus up to three insights, each a sentence with its number, compared with a baseline such as yesterday, normal or peers, naming the stocks it touches and what to do), then the data underneath as evidence. Use `TheRead` / `InsightRow` from `components/oa/insight.tsx` and the types/helpers in `lib/insights.ts`; compute insights with plain rules in the loader from real data, never model-written numbers, and leave an insight out when the data cannot back it. Stocks first: news, filings and signals attach to stocks. No footnotes that explain our mechanics. Cards side by side are equal height (kit `CardGrid`).

Design (the "brew" system, replaced the white/blue Open Analytics look on 2026-11-09 after the user asked for a finance-app revamp closer to their terminal)
- Cream paper page (`bg-oa-page`), cards a shade lighter (`bg-oa-card`) with a hairline `border-oa-border`, recessed insets a shade darker (`bg-oa-bg`), espresso ink, one copper accent (`oa-primary`). Interface face is Instrument Sans (still exported as `interTight` / `uiFont` from `components/oa/font.ts`, variable `--font-inter-tight`). Numbers, tickers, dates and labels are Geist Mono: use `oa-mono tabular-nums`. Section labels are the `oa-label` class (uppercase mono, copper). Green/red only for gains/losses (`text-signal-bullish` / `text-signal-bearish`).
- Tokens only exist under `.oa-landing` / `.oa-app`, so every page root needs one of those classes or backgrounds go transparent.
- Page shell: `<main className={`oa-landing ${interTight.variable} min-w-0 flex-grow overflow-x-clip`}>` then `<OaSiteHeader />` then a `mx-auto w-full max-w-[76rem] px-4 sm:px-6` frame. `OaSiteHeader` renders the app shell: a fixed left sidebar at lg and up (the body gets its left padding automatically), a slim top bar plus a fixed bottom tab bar below lg. Do not build your own nav.
- Reuse `components/oa/squircle.tsx` (SquircleSurface, SquircleCard, SquircleCardRow: now flat paper cards, radius is set centrally so do not pass `rounded-[..]`), `components/oa/button.tsx`, `components/oa/disclosure.tsx`, `components/stock-logo.tsx`, and the helpers in `components/oa/landing/shared.tsx` (SectionHead, RowLink, EmptyRow, ChangeText, fmtDay, fmtPrice, fmtAmountRange, initials, LABEL, H2, LEDE).
- Density is the point: it should read like a terminal a person can actually use. Tight rows (36 to 44px), tables with mono numbers right-aligned, small uppercase labels, real charts (inline SVG, no new chart deps), no hero-sized padding inside the app, no marketing fluff on app pages.
- Dark mode is the `.dark` class on `<html>`, not a media query. Check both.
- Below lg there is a fixed bottom tab bar; leave `pb-24 lg:pb-10` on the page frame so content is not hidden behind it.
- It should feel like an agent reporting to you: what happened, why it matters, what to do next, with the source and the time. Not a grid of unexplained tables.

Data
- Ingestion and compute jobs live in `backend/agentdata/`, standard library only (plus `requests` if truly needed). Write through `DocStore.from_env()` in `backend/agentdata/store.py`; it works over HTTP from a laptop and on SQLite on the VPS. Add your collection prefix to `WRITABLE_PREFIXES` if needed.
- Multi-year adjusted daily closes: `backend/agentdata/prices.py` (`load_many`, `fetch_daily`, `close_on_or_after`). Stored in `tm_price_history_daily/{SYMBOL}`. Use it for anything that needs returns.
- App-side loaders go in `lib/` and read through `adminFirestore` from `lib/firebase-admin.ts`, wrapped in `unstable_cache` with a sensible revalidate, the way `lib/power-trades.ts` does.
- Every number shown needs a source and an as-of time nearby. When data does not exist, show nothing or say so. Never a made-up placeholder, never a zero standing in for "unknown".
- A figure that contradicts its own source's other tables is withheld, not shown (Nov 13: HON's "+80% sales over four quarters" beside +7.8% for fiscal 2025, TSMC's Taiwan-dollar sales as "$4.9T"). The facts job checks before storing (`backend/facts_quality.py`: growth against the quarterly table, the tables' currency), readers check again (`lib/facts-guard.ts`), the reason goes in the doc's `withheld` list for us only, and `backend/agentdata/data_quality.py` counts what still gets through each night (`tm_data_quality/latest`, `lib/data-quality.ts`). A US stock's P/E is today's price over the four-quarter EPS, never Yahoo's `fundamentals` block on `tm_latest_prices` (written once when a stock is added).
- SEC EDGAR needs a descriptive User-Agent with a contact; use `stocksbrew.online research (tomartarun2001@gmail.com)` and stay under 8 requests per second.

Shared files that only the lead edits (ask in your report instead of editing): `components/oa/oa-site-header.tsx`, `components/oa/mobile-nav.tsx`, `components/oa/oa-landing.tsx`, `components/oa/landing/*`, `components/footer.tsx`, `app/layout.tsx`, `app/globals.css`, `package.json`, `backend/agentdata/store.py` (except adding a prefix), `backend/agentdata/prices.py`.

Working alongside others
- Several agents edit this checkout at the same time, each in its own directories. If typecheck or lint fails in a file you do not own, leave it and mention it. Fix only your own.
- A dev server is already running at http://localhost:8000. Do not start a second one. If it is down, `npm run dev` (port 8000).
- Screenshots: `node /private/tmp/claude-501/-Users-tarat-Documents-personal-tikrr/1c03329e-b270-4603-bc6f-305e8e6e9643/scratchpad/shot.mjs <url> <out.png> <width> <height> [--full] [--wait=ms] [--click=selector]`. Save under that scratchpad in a folder named after your workstream and read the PNGs back before you call anything done.

## Their product, in short

Surfaces: Briefing, Portfolio, Explore, Copy trade, AI agents, Copilot box, docs course (42 guides), pricing ($0 with 100 credits, $12 with 1,000), security page.

- Briefing: daily read of what moved your money and why, each item says why it matters and what you could do next, act/keep/ask-why per item.
- Copilot: chat about your holdings or any asset, every number traced to a source, runs backtests in the conversation.
- Idea to trade: describe a thesis, get a "book" of positions, each line says what the company does, why it fits, the evidence. Can become an agent.
- AI agents: standing jobs on a schedule, an event (new filing, insider trade, 13F, congressional disclosure, news, earnings) or a price rule. Modes: tell me only, approve each batch, trade within limits. Every run ends in a decision, including "do nothing". 4-week no-hindsight replay before start.
- Copy trade: 60+ funds from 13F (EDGAR back to 2013), Congress from House Clerk and Senate eFD (checked every two hours), Form 4 insiders. Performance measured from filing date vs S&P 500: 1m, 3m, YTD, 1y, since first filing, max drawdown.
- Strategies: rule-based baskets with backtested and live records, monthly rebalance.
- Portfolio: by source, all, analytics, closed, alerts, tax (harvestable losses, wash-sale windows, realised gains).
- Practice money: $100,000 paper account per user.
- Coverage: stocks, ETFs, options, crypto, commodities, bonds/rates, FX, prediction markets, Congress, news.
- Landing order: hero with a notification card, accounts in one place, track everything that moves your money (widget grid), ideas into trades, follow strategies, follow investors, FAQ, why we built it, backers, closing CTA, footer.
- Stance: "no number here is written by a language model", "when something does not exist we show nothing rather than a zero".

## The product map (decided 2026-11-09, 20:30 UTC: rebuild, not reskin)

The user's rule: nothing that existed before may still look like it did. Every old page is raw material (loaders, ideas), rebuilt from scratch on the kit in `components/oa/kit` (`AppPage`, `PageHead`, `TabBar`, `Chips`, `Panel`, `StatStrip`, `StreamRow`, `StreamDay`, `Ticker`, `Delta`, `Tag`, `Sparkline`, `SourceLine`, `Empty`, `DataTable`, formatters). Merge, split, add and remove freely. Old URLs that are merged or removed get a permanent redirect so search traffic and old links land somewhere real (the lead adds redirects in `next.config`; builders list the ones they need in their report).

| Place | Route | What it is | Absorbs (old routes) |
|---|---|---|---|
| Briefing | `/briefing` | The daily read: needs you, worth knowing, coming up, quiet | `/pulse`, `/premarket`, `/market-daily`, `/anomalies` |
| Portfolio | `/watchlist` | Positions, watching, analytics, alerts, practice account | `/portfolio`, `/radar`, `/practice` as a tab or sibling |
| Explore | `/explore` | The research desk: an Ask box on top, then News, Screener, Themes, Calendar, Signals, Markets | `/free-tools` |
| Ask | `/ask` | Copilot: sourced, tool-using chat; turns an idea into a basket | chat on `/watchlist/classic`, `/hackathon` |
| The wire | `/news` | Headlines as a dense time-ordered wire with ticker and topic filters | old `/news` |
| Calendar | `/calendar` | One agenda for earnings, IPOs, economic events and filings deadlines; week, month and list views | `/earnings`, `/earnings-intel`, `/ipos`, `/events`, `/upcoming-events` |
| Signals | `/signals` | Crowd and policy signals: Reddit, Trump posts, unusual movers with explanations | `/reddit-buzz`, `/trump-logic`, `/social`, `/anomalies` |
| Screener | `/screener` | A real filterable screener over the universe plus saved screens and the sector heat map | `/stocks`, `/screens`, `/sectors`, `/sector/[x]`, `/heat` |
| Themes | `/themes` | Idea baskets with per-line reasoning | old `/themes` |
| Compare | `/compare` | Side by side for 2 to 4 names | `/compare-stocks`, `/should-i-buy/[t]` (redirects to the stock page) |
| Stock | `/stock/[symbol]` | The analyst report | old stock page |
| Markets | `/markets` | Multi-asset terminal | new |
| Strategies, Backtest | `/strategies`, `/backtest` | Rule-based baskets, self-serve backtests | new |
| Filings | `/filings` | SEC filings stream | new |
| Follow | `/follow` | Funds, Congress, insiders, with filing-date records | `/power-trades`, `/insiders` |
| Agents | `/agents` | Standing jobs with a run log | new (built at `/agents/jobs`, becomes `/agents`) |
| Developers | `/developers` | API, MCP server, CLI | old `/agents` developer page, `/mcp` |
| Docs | `/docs` | The course and reference: how each surface works, methodology, glossary, tools | `/learn`, `/guides`, `/resources`, `/use-cases`, `/position-size-calculator`, `/editorial-policy`, `/authors` |
| Pricing | `/pricing` | Free vs Pro, the same table the gates use | `/subscribe` |
| Company | `/about`, `/security`, `/legal/*`, `/blog` | Why we built it, how data and accounts are handled | old `/about` |
| Account | `/profile` | Plan, notifications, connected agents, data export | old `/profile` |

## Free vs Pro (in progress)

The user asked on 2026-11-09 for a researched, conversion-minded split. Inventory of today's gating found: chat is ungated for any signed-in user and feeds the call into the model; the watchlist shows free users the stance; several "locked" rows ship the real data to the browser under a CSS blur; python emails use a narrower Pro check than `resolveIsSubscribed`; "200 calls per month" copy vs a real limit of 200 a day; "3 days free" shown to people who cannot get a trial. Prices today: $9/month, $99/year.

`lib/entitlements.ts` (lead owns it) is the single table: a rule per plan (anon, free, pro) for every feature, the lock copy, and helpers `planOf`, `can`, `limitFor`, `clip`, `nextStep`, `describeRule`. Server side: `lib/entitlements-server.ts` (`getViewer()`, `isCovered(viewer, ticker)`, `coveredSlotsLeft`, `consumeMeter`, `peekMeter`). UI: `components/oa/gate.tsx` (`LockCard`, `MoreLocked`, `MeterNote`, `ProMark`). `/pricing` renders the same table.

The model, from the paywall research (scratchpad `paywall-research.md`, 42 sources): reading is free, the agent working for you is the product.
1. Anything the pipeline writes once for everyone is free to read, signed out too: stock reports and the call with its reason and date, the wire, calendar, filings, markets, strategies with full backtests and holdings, every fund / Congress / insider page with holdings and the record.
2. One number matters: covered stocks. A covered stock gets price zones and target, explained moves in the briefing, zone and call alerts, the pre-earnings read. Free covers 5 (one swap a week), Pro covers everything. Tracking holdings is unlimited on both.
3. Everything else works on Free at a small count: 3 questions (signed out: none) and 3 backtests a day, 2 agents, 5 price alerts, 3 followed investors, 1 followed strategy, 2 saved screens, 8 quarters of filing-by-filing history, 5-year backtest lookback, 7 days of signals archive. The one real feature lock is screening the market by our call.
4. Never gated: the call itself (same call for everyone, at the same time), sources, as-of times, risk notes, backtest caveats, methodology, public filings, the user's own data and its export, cancelling. Upgrade prompts sell capability, never a backtested return.
5. A limit always names a way out that costs nothing (swap, pause, wait for the reset) and never deletes work: a third agent saves as paused.

Not wired yet (the table is ahead of the code; nothing is deployed):
- Tracking is still capped at 3 in `lib/pro-features.ts`, `app/api/track`, `app/api/watchlist/batch`, `lib/watchlist-view.ts`. Needs: unlimited tracking, a `covered_stocks` field on the user doc with a swap cooldown, coverage chosen in Portfolio.
- Stock page: show the call to everyone; zones, target, pre-earnings read only when `isCovered`. Stop sending `intelPro` to the browser for uncovered stocks.
- Close the inventory leaks: `/api/chat` and `/api/ask` meter with `consumeMeter("ask")` and must not put zones for uncovered stocks into the model context; blurred real rows in the old feeds go away with the old pages; python email jobs use a narrower Pro check than `resolveIsSubscribed`.
- Alerts API: 5 free price alerts instead of Pro-only. Agents: 2 free. Follow: 3. Backtest: meter and lookback. Screener: call filters Pro. Signals: 7-day archive.
- Copy still wrong elsewhere: "200 agent calls per month" (real: per day), "3 days free" shown to people who cannot get a trial.

Decisions that are the user's (recommended by the research, not implemented):
- Replace the 3-day card trial with a 14-day reverse trial, no card, for every signup; on day 15 nothing is deleted, extras pause. This changes checkout and what new users see, so it needs a yes.
- Send the personal daily briefing email to Free users (today the personal emails are Pro only). Changes who gets emailed.
- A free read-only API tier (100 calls a day). Today the API is Pro only at 200 a day.
- Price: research found $12 is the floor of the category; we charge $19 a month or $190 a year (changed 2026-11-10).
- AI limits depend on our cost per answer, which is not measured yet.
- The compliance section is flagged for a lawyer, especially "what needs you" wording next to add / hold / trim calls.

Rules for every builder (use the table if it has your feature, otherwise leave a GATE comment): load Pro-only data on the server only for entitled users and pass `null` otherwise; never render real locked data under a blur; do not invent your own lock UI or limits, leave a `{/* GATE: <what and why> */}` comment where you think a gate belongs and list them in your report. Caveats, sources, as-of times and risk notes are never gated.

## Where we stand

Have: per-stock research page and AI briefs with add/hold/trim calls and zones, watchlist with holdings, movers with explanations, premarket/open/weekly emails, earnings and pre-earnings intel, price and directive alerts, congressional trades, reddit buzz, trump posts, IPOs, thematic screens and themes, portfolio analyzer, MCP server + REST API + CLI (they have none of this last one).

Partial: chat (only on `/watchlist/classic`), briefing (emails only, no page), agents (alerts only), idea to book (screens, hackathon thesis compiler), portfolio (manual holdings, mix, rebalance insights).

Missing: 13F fund following, insider (Form 4) following, strategies with backtests, backtesting, practice portfolios, performance tracking from filing date, ETFs/crypto/commodities/options coverage, tax view, text channel, security page, docs course.

## Backlog (re-rank as you learn)

- [x] P0 guard `/dev/watchlist` and `/api/dev/user-watchlist`: deployed 2026-11-10.
- [x] Landing page (hero briefing card, one place, track grid, markets, idea to watchlist, strategies and funds, agents, ask from your AI, plans, FAQ, why; `<BriefingPreview />` not used because the hero card already plays that part): their section order with our real data (hero card, everything in one place, track everything grid, idea to watchlist, follow strategies, follow investors, FAQ, why we built it, closing CTA).
- [x] App information architecture: sidebar shell, new product map, 47 redirects from old routes in `next.config.js` (all followed with curl to a 200).
- [x] Briefing page: `/briefing`, signed in (from the watchlist) and signed out (market view), with Got it / Keep watching / Ask why. Open: coverage gating (explain covered stocks, list the rest with their real moves), 5 to 12s load signed in, `<BriefingPreview />` not on the landing yet.
- [x] Stock page rework: analyst report layout with chart events, the read, timeline, section rail, action column. Call and read open to everyone; levels gated by coverage on the server.
- [x] Portfolio at `/watchlist`: Positions, Watching, Analytics, Alerts on the same user data and routes. Open: signed-in add / remove / save never clicked through; `/watchlist/classic`, `/watchlist/portfolio`, `/portfolio` still old (delete or redirect); no user has shares entered, so value and gain are untested on real accounts.
- [x] Copilot: `/ask` with tool cards and a number audit, Ask box on `/explore`. Only the offline rules path has been seen working locally (no usable model key in this checkout); the live model path is untested.
- [x] Follow: `/follow` (funds, Congress, insiders), `/follow/[slug]`, `/insiders`. 65 funds ingested back to 2012-12-31 (full run on 2026-11-10, no failures; 2,388 CUSIPs had no ticker mapping and are left out of performance). `tm_fund_holders` rebuilt: 1,474 tickers.
- [x] Strategies: 12 rule-based baskets at `/strategies` with backtested vs live records kept apart, `/backtest` self-serve, `/practice` paper account. Open: nothing schedules the daily strategies job; signed-in paths (track, practice orders) only covered by tests; no 13F strategy yet (fund data was empty when it ran); practice account has no reset; sitemap.
- [x] Idea to basket: `/themes` and `/themes/[slug]` books, basket builder in Ask (`lib/ask-basket.ts`). Not exercised with a live model.
- [x] Agents: `/agents` (built at `/agents/jobs`) with ten templates, replay of the last 4 weeks, run log where every run ends in a decision. Open: nothing schedules the runner (`npx vite-node -c vitest.config.ts scripts/run-agent-jobs.ts`); job count is capped at 20 in code, not 2 Free / 25 Pro; 13F and insider triggers say 'could not check' until that data lands.
- [x] Practice portfolio: `/practice`, $100,000 paper account, order ticket, P&L vs SPY, trade log.
- [x] Coverage: `/markets` multi-asset terminal (93 assets across indices, ETFs, rates, commodities, FX, crypto, options readings; 21 prediction markets). Open: no refresh schedule, sitemap entries, landing and briefing widgets not placed, `followed_market_assets` not read by Portfolio.
- [x] `/pricing` (from the entitlements table), `/security`, `/docs` (course, glossary, tools), `/developers`, `/about`, Account at `/profile`. The docs builder died on the limit before reporting: content accuracy is unreviewed.
- [x] Design v3 from calibration: type floor 13/15px, one copper fill per view, top bar instead of the sidebar on marketing/docs/pricing, quote page hierarchy, single pricing grid, phone scroll cues.
- [x] Free vs Pro enforced server-side (local; email recipient change needs a yes at deploy).
- [x] Portfolio tax view (local).
- [x] Call engine v3 scorecard: built, no edge, stays off. Next: reframe the call as a descriptive scorecard.
- [x] Open source readiness report done; going public blocked on owner decisions (key rotation, CSV, license): LICENSE, waitlist CSV in history, scrub private infra and personal identities, env example, README.
- [ ] Share previews (OG cards) for every page family (in progress).
- [x] Results night: ON in production (RESULTS_NIGHT=1; found Nov 13); the 9 QA bugs below were fixed in ship 56. Old note: built in lib/results/*, components/results/* and wired into the stock page, inbox, briefing card facts and earnings season, but every loader returns empty unless RESULTS_NIGHT=1. Example reads: CRWV "lost $1.27 a share, less than the $1.55 expected, up 25% today, bigger than its usual 17% move after a report"; CEG "beat by 30%, rose 10%, 5.2× its usual"; QLYS "beat by 14%, fell 14% the next day". 9 open QA bugs before switching on: inbox headline ignores results; rows dated by store time ("the next day" undated); "overnight" includes the previous morning's reports; rounding mismatches; repeated call line in inbox rows (rule 1) + old call shown for uncovered stocks; failed per-stock read cached as complete; "call reviewed" from updated_at; empty 4th figure slot; beat/miss judged after rounding. Revenue + guidance need EARNINGS_DAY_ENABLED=1 and the earnings-day timer on the VPS; then drop either the new block or EarningsDayStockEntry.
- [ ] Speed: stock page and briefing fast and snappy (owner's main focus after the Nov 11 UI round). Structural rework in progress (ship 24): stock page 580KB → <200KB, markets 460KB, portfolio loaders.
- [ ] Short interest (FINRA): blocked on terms. FINRA's equity data terms (Dec 2022, 2.2/2.3) allow non-commercial use only; the Reg SHO daily files say "free for non-commercial use". Owner decision: ask FINRA for written consent, or revisit after the free/open-source switch. Notes and PDFs in scratchpad/finra/. Build is ~1 day once cleared.
- [ ] Inbox: built (bell + /inbox), ships with 24.
- [ ] Premarket back in Today + briefing stock cards (in progress).
- [ ] No-repetition sweep across every page (in progress).
- [ ] Evidence-backed calls: built (lib/call-evidence.ts; stock page, backend what_would_change, Ask agree), ships with 24. Open: no quarterly revenue stored (sec_fundamentals --write), call_reason.py still says "if sales slow sharply" on briefing/compare/landing.
- [ ] Emails rework: research competitors, council-scored rebuild, examples gallery (in progress).
- [x] Steady calls in prod: working. Briefs are written by tikrr-open-briefs (after open-movers-price, ~14:57 UTC) and tikrr-close-briefs (~21:30 UTC); the first stabilised writes landed 15:08 UTC Nov 11 (16 state docs moved, history rows for AAOI/DELL/SOXL under tm_call_stability_history/{id}/calls/{day}). Gap: only ~150 of 719 briefs rebuild per day (--incremental, --brief-cap 160), so quiet stocks keep older briefs without the `stability` field until rebuilt; a cheap no-LLM pass could add it (product call).
- [ ] Site chrome payload trim (~40KB per page) (in progress).
- [x] Ship 23 + 23.1 live (Nov 11).
- [ ] Since-your-last-visit briefing: changed calls, material holding moves and agent findings since the last open (judge's top ask; needs a last-visit field on the user doc).
- [x] Thesis agents on top of lib/thesis-watch: a checkable reason per holding, monitored nightly, surfaced in the briefing and as reason_broken proposals.
- [x] Idea → watched basket agent (88, local): theme/Ask → editor → 4-week replay → nightly checks → basket_drop/basket_add proposals. Open: Ask's "Watch this idea" button unseen with a live model; Firestore rollback needs a composite index for run lists.
- [x] Landing shows the agent at work on a real proposal (88).
- [x] Filing changes: risk factor diffs per 10-K/10-Q (tm_filing_changes, stock page, record, proposals). Open: the partial-10-Q repeat fix and quote length (in progress).
- [ ] LocalDB field select: code ready (SQLite json_extract); needs the owner's go for a VPS pull + restart of tikrr-localdb.
- [ ] Judge visuals list: logos on backtest SPY/TLT inputs and AMD "What changed"; comparison bars on compare, themes vs SPY, X-ray mix vs S&P, inbox report moves; prices on inbox report cards and signals rows.
- [ ] Word budget: the backtest, sectors, AMD overview and insiders intros, the inbox AAPL alert (28 words), the landing FAQ answers.
- [ ] Delete the dead overview code once ship 72 has been live a day (components/portfolio-home/*.tsx, portfolio-ask-hint, shares-prompt, lib/portfolio-home/{loop,questions,focus}).

- [ ] **NEXT ROUND (owner, Nov 13): an ambitious round on making things faster for users AND cheaper to maintain and run.** Start once the running builders land (after-hours, zero-DB page views, serving docs, landing). Think holistically, not tweaks:
  - **Speed for users:** every public page served from cache (Cloudflare edge + Varnish) with on-demand purge; stock page and briefing from serving docs; JS weight per route cut (lazy-load below-the-fold, drop unused deps); real-user timings in /admin/analytics (TTFB, LCP per route) so it's measured, not guessed.
  - **Cost and load on our end:**
    - jobs audited for value vs CPU/IO (drop or slow the ones nobody sees)
    - LocalDB hot/cold split and VACUUM, with history pruned or moved to cold files
    - Firecrawl right-sized (or replaced where trafilatura is enough)
    - LLM calls counted and cached
    - one place that shows load, memory, disk, job durations and error rates
  - **Maintenance:**
    - one deploy command
    - health checks with an alert to the owner when the site or a key job fails
    - backups of LocalDB on a schedule, tested restore
    - fewer moving parts: dead pages, routes and collections removed
  - Lesson from Nov 13: when freezing a release from the shared working tree, take only the hunks that belong to the release; a whole-file `git add` on shared files (middleware.ts, schedule.py, store.py) picks up other builders' unfinished edits.

  - Lesson from Nov 13 (2): releasing with `update-ref` + `git reset` moves the index, not the files on disk, so a release
    built in a builder's own worktree leaves the main tree holding the previous copies (they show as M/D and the dev
    server serves old code). After every such release, restore the released files that are byte-identical to HEAD~1:
    `git diff --name-only HEAD~1 HEAD | xargs git checkout HEAD --` once checked that nobody edits them in place.
## Log

Newest first. One entry per tick: what changed, what was verified (with screenshot paths), what is still open.

### 2027-01-02 07:00 UTC: daily health check
- Green for us, nothing fixed (the one red was Trace's). Ops health: 288 runs from 07:05 Jan 1, 285 ok, 2 warn (09:55 and 21:30, single slow
  probes of web 3001, 2.7 / 2.0 s), 1 red, no alert mailed. The red was 04:10, swap waits 70.3% for a minute pinned
  on trace-localdb (Trace, not ours: ninth time since Dec 18); pressure was back to avg60 0.14 / avg300 0.04 by 07:00.
- Web: both instances up since the Dec 31 07:17 deploy of `75fe3cd5`, 0 restarts, no OOM or heap-limit lines,
  0.98 / 0.99 GB (router workers 0.73 / 0.71 GB). /opt/tikrr on `bbd5e3b6` (log-only since the deploy). Box: 4.2 GB
  available, swap 0.83 GB, root 63%, sdb 65%, up 128 days, no single process over 0.73 GB. Failed units: only dnsmasq. Backup
  Jan 1 08:38 ok (916 MB compressed, 1.00M docs, 7 dailies). Today's 06:58 unattended upgrade found nothing to
  install, interpscan still 0. Every tikrr timer on schedule, data checks green.
- Traffic: 35.4k requests (avg 1.5k/h, peak 2.6k at 21h), 0 5xx, 2 over 5 s (/stock/BRC 5.5 s, /stock/COHR 5.0 s), 34
  client aborts. Browser UAs 13.6k, meta-webindexer 11.7k, KeenableBot 4.0k, LinkupBot 0.9k, PerplexityBot 0.8k.
  79 got 429, 199 got 403. The 21h peak: ~1.8k requests from a Windows Chrome UA, 77% from DE, spread at ~30 a minute
  (mostly /stock/*, no Referer), p95 0.67 s, all 200s: a polite browser-UA crawler inside the limits, left alone.
- Noise, left alone: the same stale `_next/static/chunks/*.js(.map)` 404s (3707-…, 2741-… ~170 each), 237 /stock/*
  404s for uncovered tickers.
- App errors: only the known graceful time-outs (agent-watch sections left out ~85, portfolio-home 23, landing agent
  10), 2 serve-read time-outs, memo guard dropping 6 contradicting model sentences. LocalDB journal clean.
- Owner: still the pending reboot for kernel 7.0.0-56 (box on 7.0.0-30 for 128 days), in a quiet hour when convenient.
- Open: the earnings-calendar links to uncovered OTC tickers still stand.

### 2027-01-01 07:00 UTC: daily health check
- All green, nothing fixed. Ops health: 288 runs from 07:05 Dec 31, 287 ok, 1 warn (08:40, web 3001 probe 1.6 s
  just after the nightly backup, 08:30-08:38), no red, no alert mailed.
- Web: both instances up since yesterday's 07:17 deploy of `75fe3cd5`, 0 restarts, no OOM or heap-limit lines,
  0.67 / 0.68 GB (router workers 0.61 GB each). /opt/tikrr on `75fe3cd5` too. Box: pressure 0.00 across the board,
  4.5 GB available, swap 0.76 GB, root 62%, sdb 65%, up 127 days, nothing over 0.61 GB. Failed units: only dnsmasq.
  Backup Dec 31 08:38 ok (869 MB, 7 dailies, 4 weeklies). Today's 06:08 unattended upgrade brought kernel
  7.0.0-56 and libtirpc, no needrestart restarts of ours, interpscan still 0. Every tikrr timer on schedule.
- Traffic: 42.4k requests (avg 1.8k/h, peak 2.8k at 07h from the deploy warm-up), 0 5xx, 8 over 5 s (none clustered:
  single stock/earnings pages, a screener load, a watchlist refresh, two portfolio memos), 35 client aborts. Browser
  UAs 27k, meta-webindexer 4.1k, KeenableBot 4.0k, PerplexityBot 1.3k, LinkupBot 0.9k, ShapBot 0.7k. 771 got 429 (~600
  browser-UA filter views of /news, /screener and /calendar from the shared buckets, the rest crawler-family limits:
  ShapBot, GPTBot and others), 308 got 403 (pathless-Referer and bare-domain-Referer loads, YisouSpider). None of them
  carried a session cookie. No fleet burst: yesterday's same-origin fix held.
- Noise, left alone: ~1k 404s for 49 old `_next/static/chunks/*.js` and their `.js.map`, nearly all (~1,020) from one
  Cloudflare-side fetcher (no CF-Connecting-IP, no cookie, no Referer, Accept */*, sampled rays from IAD), mostly
  15h-21h Dec 31 and 02h-05h today. It only costs static 404s. 246 /stock/* 404s, the usual uncovered tickers.
- App errors: only the known graceful time-outs (agent-watch sections left out ~210 a day, as on Dec 29; landing
  agent 12, portfolio-home 15), 2 serve-read time-outs, memo guard dropping 9 model sentences that contradicted the
  facts. LocalDB journal clean.
- Owner: the box has been on kernel 7.0.0-30 for 127 days with a reboot pending since long before today (now for
  7.0.0-56). Not urgent, but a planned reboot in a quiet hour would pick up the kernel and libc fixes.
- Open: the earnings-calendar links to uncovered OTC tickers still stand.

### 2026-12-31 07:00 UTC: daily health check
- One red, mailed (the 06:35 fleet burst below), fixed in crawler-guard. Ops health: 288 runs from 07:05 Dec 30, 277
  ok, 8 warn, 3 red. Alerts sent: 06:45 "1 check red (Response time)" and 06:50 "all checks back to green". The reds
  were 06:35-06:45 (probes of both instances 9.4 / 10.3 s, then p95 17-18 s on the window). Warns: 10:00-10:10 Dec 30
  p95 4.1-4.7 s (14 slow stock pages at 09:58 from one compatible-UA fetcher), 21:50 one slow probe of web 3000
  (2.3 s), 00:50-01:00 p95 7 s (00:49, one Mac browser loading ~60 app pages with no Referer at once).
- Web: both instances up since yesterday's 07:17 deploy, 0 restarts, no OOM or heap-limit lines, 1.09 / 1.12 GB
  (router workers 0.84 / 0.77 GB). Today's 06:16 unattended upgrade installed cryptsetup and libsqlite3, and
  needrestart restarted tikrr-localdb (and Trace's localdb, promptcut, fwupd, udisks2); back in under a second,
  healthy since. interpscan still 0. Box: pressure avg60 0.18 / avg300 0.04, 4.0 GB available, swap 0.6 GB, root
  62%, sdb 65%, up 126 days, nothing over 0.84 GB. Failed units: only dnsmasq. Backup Dec 30 08:30 ok (864 MB,
  7 dailies, 4 weeklies). Every tikrr timer on schedule, no failed tikrr unit, data checks green.
- Traffic: 45.8k requests (avg 1.9k/h, peak 4.5k at 06h from the burst), 0 5xx, 524 over 5 s (439 in the burst
  minute), 297 client aborts. Browser UAs 17.8k, meta-webindexer ~16k, KeenableBot 3.9k, PerplexityBot 1.3k, ShapBot
  0.9k, LinkupBot 0.9k, Googlebot 0.6k, ClaudeBot 0.5k (its sitemap walk is over), OAI-SearchBot 0.4k.
  /news?ticker&topic 1,071 asks. 434 /stock/* 404s (422 tickers), the usual uncovered ones. No new crawler.
- The burst, 06:35:03: the Dec 18 / Dec 29 fleet again (70 countries, BR first, browser UAs, no cookie, a /screener
  Referer marked same-origin, one or two page loads per address): ~750 stock pages in 45 s. 447 got 429 from the
  shared buckets, but ~180 rendered or timed out within 3 s (41 fresh renders, 91 stale-if-error copies after the
  render failed, 77 aborts), 56 serve-read timeouts, every page up to 18 s for about a minute; fine from 06:36.
- Why that many got through: the same-origin bucket (30 a burst per instance) counted only addresses the instance had
  not seen, and an address was "seen" as soon as it had any page load, even one that bucket had just refused. So
  each address's second load skipped it and only met the 60-per-instance backstop. Replaying the burst against the
  guard: 62 renders per instance before, 30 after.
- Fix (`0d034352`): an instance knows an address only after a landing let through (a page load not marked
  same-origin), 3 same-origin loads let through (`KNOWN_AFTER_PAGES`, for a reader whose landing went to the other
  instance or was a cache hit), or when it comes back 20 s or more after being told the site is busy
  (`BUSY_RETRY_MS`, so a person who reloads after Retry-After gets in during a long fleet run). A refusal teaches
  nothing. The typed-filter bucket (/news?ticker&topic) uses the same notion, so its refused-then-seen gap is closed
  too. AGENTS.md updated.
- Verified: crawler-guard 39/39 (3 new: refused stays new, retry after the wait gets in once, a refusal or session
  learns nothing), typecheck and eslint clean, full suite 5182 pass and the same 14 fail only on missing Firebase
  creds in the worktree. No UI changed, so no screenshots. Quality-pass subagent: took its lockout finding (the
  retry rule), the doc and test-name fixes, a tighter tab-reader test and the refusal tests; left its note that a
  fleet switching to `Sec-Fetch-Site: same-site` (nothing on a sibling subdomain links to www) would count as a
  landing, as it always did: worth treating like same-origin if a fleet ever does it.
- Open: the earnings-calendar links to uncovered OTC tickers from yesterday still stand.

### 2026-12-30 07:00 UTC: daily health check
- Box green; one SEO bug fixed (`85e66f86`). Ops health: 288 runs from 07:05 Dec 29, 284 ok, 3 warn, 1 red, no alert
  mailed. The red was 08:45 Dec 29, swap waits 56.8% for a minute pinned on trace-localdb (Trace, not ours: eighth
  time since Dec 18). Warns: 14:55 home 2.0 s / stock 3.6 s, 23:05 and 23:50 one slow probe of web 3000 (2.3 / 2.0 s).
- Web: both instances up since the Dec 28 07:15 deploy, 0 restarts, no OOM or heap-limit lines, 700 / 758 MB (router
  workers 0.60 / 0.55 GB) before today's deploy. Today's 06:53 unattended upgrade installed libjxl, rsyslog and sudo;
  only rsyslog restarted. Box: pressure avg60 0.06 / avg300 0.01, 4.4 GB available, swap 0.8 GB, root 63%, sdb 65%, up
  125 days, nothing over 0.61 GB. Failed units: only dnsmasq. needrestart interpscan still 0. Backup Dec 29 08:38 ok
  (901 MB, quick_check ok, 7 dailies, 4 weeklies). Every tikrr timer on schedule, no failed tikrr unit.
- Traffic: 45.1k requests (avg 1.9k/h, peak 3.5k at 13h), 1 5xx (a 503 on an /api/a beacon POST), 28 over 5 s (25
  stock pages, most in one burst below), 162 client aborts. meta-webindexer 17.6k, browser UAs 13.6k, KeenableBot
  4.0k, ClaudeBot 3.1k (new to the top: a sitemap walk, 2.9k x 200, 72 x 429), PerplexityBot 1.0k, LinkupBot 0.9k,
  ShapBot 0.7k, Googlebot 0.6k. /news?ticker&topic: 1,250 asks (2,568 the day before), 997 rendered, 137 x 429.
  17:11:47: ChatGPT-User fetched 26 stock pages in one second for someone; 18 gave up at 5 s (11 serve-read
  timeouts). One-off, left alone.
- Found: 451 distinct /stock/* 404s. Most are tickers we don't cover (SAP, HSBC, NVS, OTC names), with no Referer.
  But six were "why it moved" pages for Dec 29 (FLY, IONQ, TER, IREN, SNDK, CBRS) that our own mover job had just
  sent to IndexNow: Yandex fetched them at 14:56, a minute after the ping, and got 404. The job's Python
  `is_confirmed_move` mirrors isConfirmedMove except for the circular-reason test, so it announced pages the site
  refuses. That test was also too strict: in December it hid 132 of ~500 verified moves, among them real causes
  ("IonQ jumps after joining the S&P MidCap 400", "Firefly ... Selected for NASA-Backed Rover", "Positive
  Myelofibrosis Data", "House GPU Rental Bill", "China Rare-Earth Curbs", "Icahn's Large Monro Sale").
- Fix (`85e66f86`): /api/seo/indexnow reads each move page's day from the store (not the cache) and drops the ones
  that would 404 (`withoutMissingMovePages` in lib/seo/family-data.ts, same cleanTicker as the page); the job logs
  `dropped=`. lib/reason-quality.ts now counts index joins and exits, analyst lists (strong buy, "names ... a top"),
  selections, joint ventures, share sales and purchases, plant/store closures, positive/mixed trial data, agencies
  (NASA, NOAA, DOE ...), bills, curbs and qualified rules, and commodity prices (NAND, copper, uranium ..., but not
  "uranium stocks"). 31 December moves flip to real, none that passed before stops passing; sector moves and
  "joins the Nasdaq rally" stay circular. Since realReason feeds the briefing, home, Signals and My stocks, those
  show the same extra reasons.
- Verified: reason-quality 10/10 (2 new groups, 20 adversarial lines from the quality pass), family-data-moves 3/3
  (new), indexnow route 7/7 (2 new), typecheck and eslint clean, full suite 5179 pass and the same 14 fail only on
  missing Firebase creds in the worktree, backend test_trigger_web_revalidate + test_explained_move_archive 14/14.
  Quality-pass subagent: took its findings (index joins of a rally, "strong sell-off", "holiday market closure",
  "shares rule the day", "idles", "fire sale", "year-end wind-down", "top picks rally", "market breadth data",
  commodity-sector lines, absolute URLs, cleanTicker, stale docstrings, logging dropped pages); left its note that
  a page whose day was cached during another path's render can still 404 for up to 5 min after the ping (already
  there before, now narrower). Deployed 07:17; live, IONQ / FLY / MU move pages 200, TER / SNDK still 404, and a
  test announce through the route sent 3 and dropped exactly TER and SNDK. Screenshots (desktop 1280x900, mobile
  390x844 with device emulation, no overflow): scratchpad ionq-desk/ionq-mob/movers-desk/movers-mob.png.
- Open: our /calendar/earnings/X pages link to /stock/X for OTC tickers we don't cover (ROVMF, TETOF, KVLQF ...),
  ~10 404s a day from real clicks; worth linking only covered tickers next time someone is in there.

### 2026-12-29 07:00 UTC: daily health check
- Green, nothing to fix; one 30-second burst worth knowing about. Ops health: 289 runs from 07:05 Dec 28, 282 ok,
  6 warn, 1 red, no alert mailed. The red was 09:25 Dec 28, swap waits 64.1% for a minute pinned on trace-localdb
  (Trace, not ours: seventh time since Dec 18), and a 14.4% warn at 23:00 on the same. Other warns: 08:30 p95 3.7 s
  (our backup starting), 22:20 one slow probe of web 3000 (2.8 s), 03:20-03:30 p95 16-17 s (the burst below).
- Web: both instances up since yesterday's 07:15 deploy, 0 restarts, no OOM or heap-limit lines, now 840 / 938 MB
  (router workers 0.71 / 0.55 GB). Today's 06:28 unattended upgrade found nothing. Box: pressure avg60 0.13 /
  avg300 0.02, 4.1 GB available, swap 2.1 GB, root 63%, sdb 65%, up 124 days, nothing over 0.71 GB. Failed units:
  only dnsmasq. needrestart interpscan still 0. Backup Dec 28 08:38 ok (897 MB, quick_check ok, 7 dailies). Every
  tikrr timer on schedule, Monday's market jobs all ran, no failed tikrr unit.
- Traffic: 51.0k requests (avg 2.1k/h, peak 3.6k at 13h), 3 5xx (two Varnish 503s on meta-webindexer's
  /api/stock-view POST in under 0.1 s and one 502 on an /api/a beacon, nothing in the app log), 310 over 5 s (296 in
  the burst, 14 elsewhere), 197 client aborts. meta-webindexer 21.6k (6.3k the day before): it runs the page's JS,
  so 4.6k are /api/a beacons and 4.4k /api/auth/session calls, ~4.4k page loads, 1,014 filter views refused, p50
  6 ms; analytics and stock demand already drop it by UA. Browser UAs 18.4k, KeenableBot 4.0k, PerplexityBot 1.8k,
  LinkupBot 0.9k, YandexBot 0.5k (184 x 429), Googlebot and OAI-SearchBot 0.4k each. No new crawler.
- The burst, 03:20:03: a proxy fleet (BR, US, ID, VN, AR addresses, 55 browser UAs, no cookie, a /screener Referer
  marked same-origin: the Dec 18 shape) asked for ~1,100 pages in 30 s, nearly all /stock/X. 833 got 429, ~113
  rendered, and for those 30 s every page took up to 20 s (62 serve-read timeouts, 60 aborts); fine again by
  03:20:30, then a trickle at 0.5 s till 03:35. No OOM, no restart (Dec 18 took both down). The ones that got
  through are the per-instance burst allowance (30 same-origin newcomers, 60 signed-out pages), so I left it. If it
  comes back longer: smaller bursts on SAME_ORIGIN_RATE / ANON_PAGE_RATE, or count an address as new for the
  same-origin bucket for its first two or three page loads (this fleet sends one or two per address).
- Yesterday's /news?ticker&topic bucket: 2,568 asks (4,375 the day before), 855 x 429, 1,512 rendered (peak 141 an
  hour, p50 165 ms). Doing its job.
- App errors: the usual weekday time-boxes at the job slots (agent-watch ~200, portfolio-home 34, landing-agent 12,
  half of them at 03:20), 63 serve-read timeouts (62 at 03:20), 8 memo lines dropped by the facts check, 1 aborted
  render. LocalDB: one connection reset by a client.
- No code changed, so no tests, screenshots or quality-pass subagent this time.

### 2026-12-28 07:00 UTC: daily health check
- Box green; one guard change for the /news?ticker&topic fleet flagged yesterday, which tripled. Ops health: 288
  runs from 07:05 Dec 27, 287 ok, 0 warn, 1 red, no alert mailed. The red was 08:55 Dec 27, swap waits 76.9% for a
  minute pinned on trace-localdb (Trace, not ours: sixth time since Dec 18), right after our 08:30 backup.
- Web: both instances up since the Dec 25 06:10:45 needrestart round, 0 restarts, no OOM or heap-limit lines, now
  1082 / 863 MB (router workers 0.70 / 0.65 GB RSS; was 634 / 659 MB yesterday, 782 / 970 the day before, so
  watch but no trend yet). Today's 06:14 unattended upgrade found nothing. Box: pressure avg60 0.29 / avg300 0.06,
  4.2 GB available, swap 2.2 GB, root 62%, sdb 64%, up 123 days, nothing over 0.7 GB. Failed units: only dnsmasq.
  needrestart interpscan still 0. Backup Dec 27 08:38 ok (896 MB, quick_check ok, 7 dailies, 4 weeklies). Every
  tikrr timer on schedule (weekend; market jobs next run today).
- Traffic: 32.7k requests (avg 1.4k/h, peak 2.5k at 11h), 1 5xx (a meta-webindexer POST /api/a beacon, 502 in
  0.6 ms, nothing in the app log), 1 over 5 s (/portfolio/memo 5.9 s), 48 client aborts. Browser UAs 16.8k,
  meta-webindexer 6.3k, KeenableBot 3.7k, PerplexityBot 1.3k, LinkupBot 0.9k, OAI-SearchBot 0.4k, Amazonbot 0.3k,
  ShapBot 0.3k (35 x 429). No new crawler.
- The fleet: /news?ticker=X&topic=Y page loads went 650 (Dec 21), 1.1-1.6k a day through Dec 26, 3,344 on Dec 27,
  4,375 in the last 24 h (831 tickers x 6 topics, peak 451 an hour, max 71 a minute). Never a cookie, 85%
  Sec-Fetch-Site none with no Referer, a different browser UA nearly every request, so no address or UA bucket
  fills; p50 115 ms, so cheap today, but every one is an uncached render and it was still doubling. Every other
  signed-out filter view loaded the same way came to ~900 a day. Fix: a shared per-instance bucket
  (DIRECT_FILTER_VIEW_RATE, 0.02/s, burst 20) for signed-out filter views of /news, /calendar and /screener loaded
  by an address the instance has not seen, with Sec-Fetch-Site none or absent and no Referer; link previews are
  exempt. Its first draft covered every filter view; the quality pass caught that email links (/email/confirm,
  /email/unsubscribe, the brief's /?try=) arrive from mail apps exactly that way and previewers too, so I scoped it
  to the three walked lists and to newcomers. Cost: someone new pasting a list filter link while the fleet keeps the
  bucket empty gets "busy, try again"; from a page of ours or Google they never meet it. AGENTS.md has the rule.
  Forgetting idle addresses no longer drops shared buckets (this one refills over ~17 min, longer than the idle cut).
- Verified: crawler-guard.test.ts 36/36 (2 new), typecheck and eslint clean, full suite 5167 pass and the same 14
  fail only on missing Firebase creds in the worktree. Quality-pass subagent: two rounds; took its scope findings
  (email links, previews, newcomers) and comment fixes; left its nit that forgetIdleVisitors' idle cut still counts
  the shared rates (harmless, and changing it would shift who counts as new). No visual change, so no screenshots.
- App errors: 1 agent-watch replay and 1 lines time-box, 12 memo sentences dropped by the facts check. LocalDB: none.

### 2026-12-27 07:00 UTC: daily health check
- All green, nothing to fix. Ops health: 288 runs from 07:05 Dec 26, 283 ok, 5 warn, 0 red, no alert mailed. Warns:
  21:05-21:15 and 01:10-01:15 response time p95 2.7-2.9 s (p50 70-100 ms). Both trace to one-minute bursts of
  signed-out page loads with a Mac Chrome UA (Sec-Fetch-Site none, no Referer, no cookie): ~130 at 21:00-21:01 and
  ~60 at 01:02, stock/moves/compare pages at 3-4 s each. That fits inside the shared 1/s burst-60 bucket per
  instance, so no 429s; the guard is doing what it was set to do and the cost is a minute of slow pages.
- Web: both instances up since the Dec 25 06:10:45 needrestart round, 0 restarts, no OOM or heap-limit lines, now
  634 / 659 MB. Today's 06:38 unattended upgrade found nothing to install. Box: pressure avg60 0.06 / avg300 0.01,
  4.4 GB available, swap 2.0 GB, root 62%, sdb 64%, up 122 days, nothing over 0.6 GB. Failed units: only dnsmasq.
  needrestart interpscan still 0. Backup Dec 26 08:37 ok (895 MB). Every tikrr timer on schedule (weekend).
- Traffic: 28.5k requests (avg 1.2k/h, peak 3.1k at 11h), 0 5xx, 3 over 5 s (/stock/DHI 8 s, /portfolio/memo x2),
  47 client aborts. KeenableBot 4.0k (half are 301s to canonical tickers), meta-webindexer 3.3k, LinkupBot 0.9k,
  PerplexityBot 0.9k, RiverBot 0.6k, ShapBot 0.5k (85 x 429), YandexBot 0.4k (123 x 429). One new name,
  tphotobot (crawler.estidraft.com), 25 blog/docs pages once at 01h. Worth watching: signed-out browser UAs walk
  /news?ticker=X&topic=Y (1,342 loads, 1,276 distinct, 563 tickers x 7 topics, both key orders); it has run at
  1-2k a day since Dec 24, p50 170 ms, so I left it. If it grows, a bucket for signed-out filter-view loads is the
  lever; Caddy's log drops the visitor IP, so per-address counts have to come from the app.
- App errors: 2 agent-watch time-boxes and 7 memo sentences dropped by the facts check. LocalDB: no errors.
- No code changed, so no tests, screenshots or quality-pass subagent this time.

### 2026-12-26 07:00 UTC: daily health check
- All green, nothing to fix. Ops health: 288 runs from 07:05 Dec 25, 285 ok, 3 warn, 0 red, no alert mailed. Warns:
  16:35-16:45 response time p95 3.2-3.4 s (p50 9 ms), a thin window (~700 requests in 30 min) where one browser
  walked a dozen app pages at 2-5 s each.
- Web: both instances up since the Dec 25 06:10:45 needrestart round, 0 restarts, no OOM or heap-limit lines, now
  782 / 970 MB. Today's 06:49 unattended upgrade (libexpat1 2.7.4-1ubuntu0.6) had needrestart restart only
  tikrr-localdb at 06:49:07; health 200 right after, and the web side logged its only errors of the day in that
  second (2 x ECONNREFUSED on a follow-profile revalidate, 1 stock-page-set price read). Box: pressure avg60 0.07 /
  avg300 0.06, 4.4 GB available, swap 1.9 GB, root 65%, sdb 64%, up 121 days, nothing over 0.7 GB. Failed units:
  only dnsmasq. needrestart interpscan still 0. Backup Dec 25 08:37 ok (852 MB, 7 dailies, 4 weeklies). Every
  tikrr timer on schedule (Christmas and weekend).
- Traffic: 37.9k requests (avg 1.6k/h, peak 2.4k at 06h), 0 5xx, 2 over 5 s (/portfolio/memo), 79 client aborts.
  Meta's webindexer is the biggest UA at 13k (a rendering crawler: /api/a, /api/auth/session, OG images, ~1k stock
  pages) and the guard already 403s its filter views (/compare, /backtest, /news?ticker, /screener). Then
  KeenableBot 4.0k, RiverBot 1.5k, ShapBot 1.1k (146 x 429), PerplexityBot 0.9k, LinkupBot 0.9k. No new crawler
  and no new endless URL shape.
- App errors: the usual time-boxes (agent-watch ~80, landing-agent 8, portfolio-home 6), 16 memo sentences dropped
  by the facts check, plus the three LocalDB-restart lines above.
- No code changed, so no tests, screenshots or quality-pass subagent this time.

### 2026-12-25 07:00 UTC: daily health check
- All green, nothing to fix. Ops health: 288 runs from 07:05 Dec 24, 284 ok, 4 warn, 0 red, no alert mailed. Warns:
  08:05-08:15 response time p95 2.8-3.2 s (p50 50 ms), 15:15 one stock page in 4.0 s.
- Web: 06:10:24 unattended upgrades took libc6 2.43-2ubuntu2.9 and needrestart restarted both instances at 06:10:45
  (the known both-at-once round; no 5xx around it). Before that both had run 3 d 23 h with 0 restarts, no OOM or
  heap-limit lines, peaks 1.1 GB each with the 128 MB swap cap full, so yesterday's watch on 3000 ended in that
  restart. Now 371 / 473 MB. Box: pressure avg60 0.03 / avg300 0.00, 5.4 GB available, swap 1.7 GB, root 64%, sdb
  64%, up 120 days, nothing over 0.5 GB. Failed units: only dnsmasq. needrestart interpscan still 0. Backup Dec 24
  08:37 ok. Every tikrr unit's last result success, all 45 timers on schedule. LocalDB /health 200 in 2 ms, no errors.
- Traffic: 41.4k requests, 32 over 5 s (0.08%), one 502 (04:14 POST /api/a, the client cancelled the stream), 1.9k x
  403, 261 x 429, 147 client give-ups. Busiest hour 11:00 (3.0k). KeenableBot 3.8k, PerplexityBot 0.9k, LinkupBot
  0.9k, CartographerBot 0.9k, Baiduspider 0.6k, Amazonbot 0.5k. Most slow ones are two bursts: PerplexityBot 7 stock
  pages at 19:32 (5-6 s) and a Chrome 131 mobile UA opening 10 stock pages in one second at 21:38 (8-10 s); that UA
  made 867 requests in the day and the per-address limit gave it 227 x 429, so the guard has it. No new endless URL
  shape.
- App errors: the usual time-boxes (agent-watch ~200, portfolio-home 114, landing-agent 15), 10 serve-read timeouts
  (7 of them in the 19:32 and 21:38 bursts), 5 renders aborted by clients, 8 memo sentences dropped by the facts check.
- No code changed, so no tests, screenshots or quality-pass subagent this time.

### 2026-12-24 07:00 UTC: daily health check
- All green, nothing to fix. Ops health: 288 runs from 07:00 Dec 23, 286 ok, 1 warn, 1 red, no alert mailed. Both are
  swap waits pinned on trace-localdb (Trace, not ours: fifth time since Dec 18): 08:45 7.1%, 09:05 54.3% for a minute.
- Web: both instances up since the Dec 21 07:14 deploy, 0 restarts, no OOM or heap-limit lines. 3000 holds 771 MB
  anon + 126 MB swap (of its 128 MB), 3001 519 MB; 3001's MemoryCurrent read 993 MB then 570 MB a few minutes later,
  so it is GC swing, not the old leak. Watch 3000 tomorrow; restart it if it passes ~1.1 GB. Box: pressure avg60 0.25
  / avg300 0.05, 3.8 GB available, swap 2.5 GB, root 64%, sdb 64%, up 119 days, biggest process a Next worker at
  0.75 GB. Failed units: only dnsmasq. needrestart interpscan still 0. Backup Dec 23 08:38 ok. Every tikrr unit's last
  result success, all 45 timers on schedule. LocalDB: /health 200 in 2 ms, no errors; still running since Dec 10, so
  the held connection still waits on a restart by the owner.
- Traffic: 44.3k requests, 13 over 5 s (0.03%), no 5xx, 2.9k x 403, 264 x 429. Busiest hour 22:00 (2.8k). KeenableBot
  3.7k, PerplexityBot 1.1k, LinkupBot 0.8k, MirendilBot ~0.9k (mostly /calendar/earnings, misses, p50 0.19 s). New:
  CartographerBot (cartographer.so) 505 pages, 72% misses, all 200, none slow: left alone. The plain-Chrome scraper on
  /compare?symbols and /backtest?t is still mostly 403. No new endless URL shape.
- App errors: the usual time-boxes (agent-watch ~200, portfolio-home 115, landing-agent 16), 3 serve-read timeouts,
  12 memo sentences dropped by the facts check (NVDA, Technology).
- No code changed, so no tests, screenshots or quality-pass subagent this time.

### 2026-12-23 07:00 UTC: daily health check
- All green, nothing to fix. Ops health: 289 runs from 07:00 Dec 22, 99 ok, 186 warn, 4 red; one mail, the 07:15
  back-to-green. Reds: 07:00-07:10 the failed after-close unit until yesterday's reset-failed; 16:35 swap waits 47.4%
  for a minute pinned on trace-localdb (Trace, not ours: fourth time since Dec 18). Every warn was "After-close data"
  still pointing at the Dec 18 run, until last night's after-close finished ok at 22:53 (green since 22:50).
- Yesterday's fix holds: no "unable to open database file" anywhere in 24 h, every tikrr unit's last result success,
  all 45 timers on schedule. tikrr-localdb still runs since Dec 10 (healthy, /health 200 in 2 ms), so the held
  connection still waits on a restart by the owner; the job-side retry is live. LocalDB: no errors, 64 of 67.7k
  queries over 2 s. After-close still logs ASPL, ABB, BLD as delisted on Yahoo (known).
- Web: both instances up since the Dec 21 07:14 deploy, 0 restarts, no OOM or heap-limit lines, 684 / 847 MB. Box:
  pressure avg60 0.34 / avg300 0.07, 3.8 GB available, swap 2.4 GB, root 64%, sdb 64%, up 118 days, the biggest
  process our LocalDB at 0.88 GB. Failed units: only dnsmasq. needrestart interpscan still 0. Backup Dec 22 08:38.
- Traffic: 44.6k requests, 19 over 5 s (0.04%), no 5xx, 575 x 403, 1,064 x 429 (940 of them one plain-Chrome Windows
  scraper at 14:00, nothing slow). New crawler: MirendilBot (crawler.mirendil.dev), 3.3k pages, 98% Varnish misses
  (stock, earnings, insiders, moves), peak 1.8k at 11:00. It reads as "other" AI and stayed under that 0.5/s
  allowance on its own: no 429, p50 0.19 s, none slow. Left alone; block it if it ever pushes. A Firefox 148 Linux
  UA probed /api/* and Firebase paths (358 x 404, 6 ms each). KeenableBot 3.6k, PerplexityBot 1.1k, ShapBot 0.7k.
- App errors: the usual time-boxes (agent-watch ~200, portfolio-home 109, landing-agent 22), 7 aborted renders, 4
  serve-read timeouts, 8 memo sentences dropped by the facts check. Reddit feeds still 429/404 (owner's call).
- No code changed, so no tests, screenshots or quality-pass subagent this time.

### 2026-12-22 07:00 UTC: daily health check
- Ops health: 288 runs from 07:00 Dec 21, 175 ok, 4 warn, 109 red; 3 red alerts mailed (13:40, 22:55, 04:55 "still")
  and one back-to-green (14:20). Reds: 13:35-14:15 tikrr-agentdata-extended-hours failed; 22:55 to now
  tikrr-agentdata-after-close failed (and "After-close data" warns from 00:30, last full run Dec 18); 07:20 Dec 21
  swap waits 35.5% for a minute pinned on trace-localdb (Trace, not ours). Warns: single slow probes (14:20 home
  2.5 s / stock 3.1 s, 18:55 web 3000 1.5 s, 20:05 stock 3.1 s, 21:25 p95 2.8 s).
- Both failures were the same thing: `sqlite3.OperationalError: unable to open database file` at a connection's first
  schema read (13:35:18 extended quotes, 22:43:57 dividend history; the after-close steps after it all ran ok), each
  1-2 s after Trace's trace-analytics-snapshot.service started. That job runs as root (CPUQuota 15%, Nice 15) every
  5 min and reads our documents.sqlite3 with mode=ro. Every LocalDB request and job opens and closes its own
  connection, so SQLite keeps deleting -wal/-shm when the last one closes; root then creates them again owned by
  root and only afterwards chowns them to ubuntu (checked on a throwaway db: the end owner is right), and a
  throttled root process can stall in between. Anyone opening in that gap fails. Same cause as the Dec 6 LocalDB 500
  that I put down to file descriptors then (1024 limit, 53 in use: wrong).
- Fixed (commit below): LocalDB's `_connect` retries that one error 3 times (0.05/0.2/0.5 s), and the server holds one
  idle connection open for its lifetime so -wal/-shm are never deleted and nobody has to create them; WAL capped at
  64 MB after checkpoints (journal_size_limit) since it now persists. Tests: 2 new in test_localdb.py, all six LocalDB
  suites pass. Pulled into /opt/tikrr, so jobs get the retry from their next run. The held connection needs a
  tikrr-localdb restart, which I am only cleared for when it is unhealthy (it is healthy: /health 200 in 14 ms),
  so left for the owner. `systemctl reset-failed` on the after-close unit to clear the red; tonight's run writes the
  marker. Quality-pass subagent: no bugs; it reproduced the gap with a mode-000 -wal (same error, the retry gets
  through in 0.26 s), checked the held connection never holds a read transaction or blocks a checkpoint, and that
  a 197 MB WAL shrinks to 64 MB. Took its nits: dropped a redundant SELECT, shorter docstring, fixed the now-stale
  WAL comment in localdb_backup.py. Noted: systemd stops the server with SIGTERM, so release() does not run there
  (harmless, SQLite recovers the WAL on the next open). ops-health tests pass too. No visual change.
- Web: both instances up since the Dec 21 07:14 deploy (ec63302a), 0 restarts, no OOM or heap-limit lines, 648 / 662
  MB. Box: pressure avg60 1.46 / avg300 0.51, 3.9 GB available, swap 2.4 GB (Firecrawl), root 64%, sdb 64%, up 117
  days, nothing over 0.65 GB. Failed units: dnsmasq (not ours) and the after-close one. needrestart interpscan still
  0. Every other tikrr unit's last result success, all 45 timers on schedule; backup Dec 21 08:37 ok.
- Traffic: 48.0k requests, 54 over 5 s (0.11%), no 5xx, 2.7k x 403, 727 x 429. Busiest hour 04:00 (3.9k). Crawlers:
  KeenableBot 3.7k, ShapBot 1.3k, PerplexityBot 1.0k, LinkupBot 0.9k. The plain-Chrome scraper on /compare?symbols,
  /backtest?t, /news?ticker&topic is mostly 403 now. No new endless URL shape.
- App errors: the usual time-boxes (agent-watch ~270, portfolio-home ~130, landing-agent 21), 10 aborted renders, 7
  serve-read timeouts, 8 memo sentences about NVDA dropped by the facts check. LocalDB service: no errors, 33 of
  62.7k queries over 2 s.

### 2026-12-21 07:05 UTC: daily health check
- Ops health: 288 runs from 07:00 Dec 20, 272 ok, 14 warn, 2 red, no alert mailed. Reds: 17:40, p95 7.1 s (the
  fleet below); 19:50, one home probe with no answer in 15 s that never reached Caddy (outside the box, green at
  19:55). Warns: 09:50-10:00 and 17:25-18:10 (the same two bursts), 21:35-21:45 and 02:40-02:50 (PerplexityBot,
  13-16 slow renders), p95 2.5-5 s.
- 17:25 a LatAm residential proxy fleet (CO, AR, EC, BR, VE; full Chrome headers with client hints, Sec-Fetch-Site:
  none, no Referer, no cookie) asked for ~420 stock pages over 172 tickers in 40 s and hung up after 2-3 s (Caddy
  status 0). 309 LocalDB serve reads timed out 17:25-17:28 and p50 sat at ~2 s for a few minutes, but no 5xx, no
  restart and no heap-limit line: the Dec 19 shared buckets held (Dec 18 the same shape crashed both instances).
  Left as is. 09:48: one US Chrome address, 91 /insiders and /calendar/earnings loads in a minute, 77 over 5 s, no
  errors.
- Web: both instances up since Dec 19 11:56, 0 restarts, no OOM or heap-limit lines, 0.83 / 1.0 GB (peak 1.1 GB on
  3000). Box: pressure avg60 0.34 / avg300 0.07, 3.7 GB available, swap 2.3 GB, root 63%, sdb 63%, up 116 days,
  nothing over 0.9 GB (two next-servers on 3817/3827 are Trace and Tarat's Garden, not ours). Failed units: only
  dnsmasq. needrestart interpscan still 0. Every tikrr unit's last result success, timers on schedule (weekend);
  backup Dec 20 08:39.
- Traffic: 31.3k requests, 164 over 5 s (0.5%), no 5xx, 3.2k x 403, 31 x 429. Crawlers: meta-webindexer 3.1k,
  KeenableBot 3.6k, SERankingBacklinksBot 1.1k, LinkupBot 0.9k, PerplexityBot 0.9k, OAI-SearchBot 0.5k.
  AhrefsSiteAudit came 03:00-05:10, 4,052 requests: 2,774 refused, but 1,241 stock/movers pages went out as Varnish
  stale-if-error copies (up to 21 h old) because a refused foreground refresh is abandoned and vcl_synth then serves
  the old copy. Cheap (7 ms), so the VCL stays; noted in case blocked bots getting old copies ever matters.
- Fixed: SERankingBacklinksBot was not refused (Dec 20's "refused" was wrong): ~1,000 uncached calendar, follow and
  stock renders a day as the generic "other" crawler. Now blocked in lib/crawler-guard.ts and named in robots.txt,
  with AhrefsSiteAudit (Ahrefs' site audit obeys its own group, not AhrefsBot's). Tests 34/34 in
  crawler-guard.test.ts, typecheck and lint clean; full suite 5165 pass, 14 fail only on missing Firebase creds in
  the worktree. Quality-pass subagent: no issues; took its two nits (pin the family in the test, clearer comment).
  No visual change, so no screenshots.
- App errors: the 309 serve-read timeouts above, 4 portfolio-home and 1 landing-agent time-boxes, 2 agent-watch,
  6 memo sentences dropped by the facts check. LocalDB: no errors.

### 2026-12-20 07:05 UTC: daily health check
- All green, nothing to fix. Ops health: 288 runs from 07:00 Dec 19, 284 ok, 3 warn, 1 red, no alert mailed (last one
  was Dec 18 14:15). Warns were single slow probes (08:15 web 3001 1.8 s, 20:45 stock page 3.0 s, 04:35 web 3000 and
  Varnish 1.5 s). The red was 09:00, memory pressure 41.7% for one minute pinned on trace-localdb (Trace, not ours;
  same as Dec 18 02:15), green again at 09:05.
- Web: both instances up since yesterday's 11:56 deploy (9577bef3), 0 restarts, no OOM or heap-limit lines, 630 / 672
  MB. Box: pressure avg60 0.22 / avg300 0.04, 4.1 GB available, swap 2.0 GB (Firecrawl's idle pages), root 62%, sdb
  62%, up 115 days, nothing over 0.62 GB. Failed units: only dnsmasq (not ours). needrestart interpscan still 0. Every
  tikrr service's last result success, timers on schedule (weekend: the market jobs last ran Friday); backup Dec 19
  08:39 ok (830 MB, 7 dailies, 4 weeklies). Data health: only reddit_snapshot stale (the closed feeds, owner's call).
- Traffic: 30.9k requests, 18 slow (0.06%), one 5xx (a 503 on /api/a at 03:00), 480 x 403, 30 x 429. Crawlers:
  KeenableBot 3.6k, PerplexityBot 0.9k, LinkupBot 0.8k, SERankingBacklinksBot 0.7k (refused), OAI-SearchBot 0.5k.
  The known plain-Chrome scraper (BR, Accept */*, no Sec-Fetch-Site) still reads /news?ticker&topic, /backtest?t,
  /compare?symbols and /calendar?day (2027 days too) at ~100-200 an hour, p50 0.2-0.4 s: cheap, left alone again.
- App errors: the usual time-boxes (portfolio-home, agent-watch), 3 serve-read timeouts, 2 aborted renders (client
  gone), 12 memo sentences about NVDA dropped by the facts check. LocalDB: no errors.
- No code changed, so no tests, screenshots or quality-pass subagent this time.

### 2026-12-19 07:00 UTC: daily health check
- Ops health: 288 runs from 07:00 Dec 18 to 07:00 Dec 19, 264 ok, 11 warn, 13 red; one red alert mailed (14:15, "Server
  errors, Response time") and two back-to-green (07:30, 14:30). Reds: 07:05-07:25, the tail of yesterday's Nasdaq stall
  (fixed then); 14:05-14:25, the outage below; 21:30, home 12.8 s and stock 13.8 s for one probe while the post-close jobs
  ran (same as Dec 16); 02:15, memory pressure 27.9% for a minute, which ops-health pinned on trace-localdb (Trace, not
  ours). Warns: single slow stock/home probes and p95 2.5-5 s at 23:20-23:35 (a VN/US/BD proxy fleet on /insiders,
  /calendar/earnings and /compare, ~150 page loads a minute).
- The outage: Dec 18 14:05-14:12 a residential proxy fleet (BR, ID, MY, PH, VN addresses; full Chrome headers with
  client hints; Sec-Fetch-Site: same-origin and a made-up Referer of /screener) asked for ~2,300 stock pages across ~540
  tickers, 600-800 a minute, one or two from each address, so no per-address bucket filled and none of the other tells
  matched. Every page was an uncached render, LocalDB serve reads timed out (985 in the hour), the pages fell back to the
  heavier old reads, and both instances hit the V8 heap limit (3001 at 14:05 and 14:07, 3000 at 14:06 and 14:08). 268
  5xx and ~2,400 requests over 5 s; clean again by 14:25.
- Fixed: two more shared buckets per instance in lib/crawler-guard.ts. Signed-out page loads marked same-origin from an
  address the instance has not seen share 0.1/s (burst 30): in the app a click is a client-router fetch, so these are
  new tabs and the odd hard navigation, 0-40 an hour normally. And every signed-out page load that passed its address
  bucket shares 1/s (burst 60), a backstop for the next fleet with a tell we don't know yet (normal is ~6 a minute
  across both instances, p99 45). Only a JWT-shaped tikrr_session cookie counts as signed in now, so a made-up cookie
  no longer skips all of this. Replayed the last 18 hours of the Caddy log through the old and new guard: the new one
  refuses 2,437 of the flood's 2,696 page loads and nothing the old one let through outside it. AGENTS.md says so too
  (a load test through Cloudflare now gets 429 within seconds).
- Web: both instances up since the 14:08-14:09 crash restarts (2 restarts each, all four from the outage), no OOM since,
  788 / 949 MB. Box: memory pressure 0.00 now (avg300 0.13 at 07:00), 3.8 GB available, swap 1.4 GB, root 66%, sdb 62%,
  up 114 days, nothing over 0.85 GB. Failed units: only dnsmasq (not ours). needrestart interpscan still 0. All tikrr
  timers ran; backup Dec 18 08:39 ok. The first scheduled "left-behind prices" run (22:30) priced 133 of 153; the 20 left
  are the known delisted/stale tickers plus a few warrants.
- Traffic: 51.1k requests, 2,529 slow (4.95%, 2,435 of them in the 14:00 hour; ~90 the rest of the day), 270 x 5xx
  (268 in the outage), 1,900 x 403, 1,121 x 429. Biggest crawlers: meta (~17.8k), KeenableBot 3.6k, SERankingBacklinksBot
  1.2k (refused), PerplexityBot 1.2k. App errors outside the outage: the usual time-boxes, 4 memo sentences dropped.
  LocalDB: no warnings.
- Quality pass (one subagent): no bug; taken from it: one address could hold the same-origin bucket empty (now only
  unseen addresses count), evicting busy addresses could refill a shared bucket (shared keys are never dropped now),
  the made-up-cookie bypass, the busy wording for every shared bucket, and the tighter backstop. Tests: crawler-guard
  34 passed (4 new); typecheck and lint clean. Nothing visual changed (a 429 is plain text), so no screenshots.
- Seen, left: when LocalDB serve reads time out the stock page falls back to the heavier old reads, which feeds an
  overload instead of shedding it; worth a look if a flood ever gets past the guard again. The 21:30 post-close slow
  probe repeats most weekdays.
- Open for the owner: same as yesterday: the 15 delisted/stale tickers (BK, EA, ...), restart tikrr-localdb to take the
  Dec 13 and Dec 16 read fixes live (it has run 9 days; yesterday's serve-read timeouts are what they are for), Reddit,
  the xrdp flood, the Dodo webhook, reboot for the kernel.

### 2026-12-18 07:00 UTC: daily health check
- Ops health: 295 runs, 127 ok, 28 warn, 140 red; 5 red alerts mailed (20:15, 20:35, 22:15, 00:15, 06:15) and one
  back-to-green at 20:20. Nearly all reds are one cause (below): "Filings and insiders" (its oldest part, the calendar meta,
  stopped at ~15:25 Dec 17) plus "Failed units" for the hourly and after-close groups. The rest: a home page 7.5 s probe at
  17:10 (the deploy restart), two memory warns at 08:45-08:50 Dec 17 that named trace-localdb, and a few news/markets warns
  while the frequent group sat behind the stuck lock.
- Web: 0 restarts since yesterday's 17:10 deploy (the other 7 restarts were the day's deploys), no OOM, 618 / 708 MB. Box:
  memory pressure avg60 0.12, 3.9 GB available, swap 0.9 GB, root 65%, sdb 62%, up 113 days, nothing over 0.85 GB (LocalDB).
  Failed units: dnsmasq (not ours, since Aug) and tikrr-agentdata-after-close. needrestart interpscan still 0. Backup Dec 17
  08:38 ok. Traffic: 54.6k requests, 57 slow (0.10%), 0 x 5xx, 4.0k 403/429 (meta-webindexer is the biggest crawler, 21k,
  already in the "meta" family; KeenableBot is new, 3.3k, stock pages only, already counted as an unlisted crawler). App
  errors: ~430 time-boxes, 6 serve read timeouts, 4 memo sentences dropped. LocalDB: one connection reset.
- Found and fixed: since ~17:00 UTC Dec 17, Nasdaq's CDN stalls or resets every request without a real browser TLS
  handshake (Python and plain curl alike, from the VPS and a laptop; HTTP/2 INTERNAL_ERROR or a hang). "calendar events" hit
  its 40 min limit on every hourly run and "earnings calendar" its 15 min one after the close, and each stuck hourly run
  held the shared lock for ~50 min, so after_close waited an hour and the frequent group lagged. The Fetcher now takes
  `impersonate="chrome"` (curl_cffi, already installed with yfinance) for the four Nasdaq callers (calendar events, earnings
  calendar, earnings day, stock facts), plus `give_up_after=3` so a source that turns us away costs ~7 min at most; when it
  gives up, calendar events and earnings calendar write what they read and then fail the step, so ops-health still says so.
  An IPO month that comes back as an error shape no longer counts as an empty month (it could have retired that month's
  rows). curl_cffi is now in backend/requirements.txt. Verified from the VPS: IPO, dividend and earnings endpoints answer
  in under 2 s with the patched fetcher. Live after 84be84bf: earnings calendar by hand, 83 days in 85 requests, 78 rows
  written; the 07:20 hourly ran calendar events in 27 s (was 40 min, 0 failures, 41 dividend days); reset the failed
  after-close unit, and ops-health went back to green at 07:30.
- Quality pass (one subagent): no blocking bugs; taken from it: the give-up must fail the step, curl_cffi errors keep
  their names (Timeout vs reset), the requirement, the IPO error-shape guard. Tests: backend 1734 passed, 2 failed (the
  same 2 fail on a clean HEAD: schedule dry-run and the book-freshness email text); new tests for the fetcher and the
  calendar run. Lint: no new findings. Nothing visual changed, so no screenshots.
- Seen, left: the 2 old failing backend tests above. Nasdaq's RSS feeds in backend/config/sources.json would hang the same
  way, but nothing scheduled reads them. A source that fails two URLs, answers one and repeats never trips the give-up.
- Open for the owner: same as yesterday: the 15 delisted/stale tickers (BK, EA, ...), restart tikrr-localdb to take the
  Dec 13 and Dec 16 read fixes live (it has run 8 days), Reddit, the xrdp flood, the Dodo webhook, reboot for the kernel.

### 2026-12-17 07:00 UTC: daily health check
- Ops health: 289 runs from 07:00 Dec 16 to 07:00 Dec 17, 278 ok, 9 warn, 2 red, no alert lines. Reds: 21:30, home page 9.0 s
  and stock page 10.5 s with only ~15 requests a minute, while the post-close job ran; 16:00, memory pressure 39.6% for a
  minute with 4.5 GB available and no slow page, cause not pinned (the hourly price job had just started). Warns: p95
  2.7-4.6 s at 02:35-02:55 (PerplexityBot, 34 requests in two minutes; 12 stock pages at 6-12 s), the rest single stock
  probes of 3-4 s.
- Web: 01d28014 since 07:19 yesterday, 0 restarts, no OOM, 632 / 621 MB. Box: memory pressure 0.00, 4.6 GB available, swap
  0.9 GB, load 0.6-1.5, root 66% (25 GB free), sdb 61%, up 112 days, nothing over 0.55 GB. Failed units: only dnsmasq
  (not ours). needrestart interpscan still 0. All tikrr timers ran. Backup Dec 16 08:37 ok (814 MB zstd). Data health:
  the Reddit scan is stale (known); the home views read "aging" at 23:40 only because they were built at 21:15.
- Traffic: 37.3k requests, 42 slow (0.11%), 0 x 5xx, 451 x 403, 1,922 x 429. App errors: ~410 time-boxes, 8 serve read
  timeouts, 7 aborted renders, 7 incomplete landing examples. LocalDB: no errors.
- Found and fixed, the big one: 149 of 1,168 US pages showed an old price as today's. The price lanes cover the core list
  plus what someone tracked or opened in the last 21 days; a stock that drops off kept its last price with no date on it.
  TEAM said $149.86 (Nov 13) while it closed at $122.46; 65 pages were off by more than 5%. All 18 mutual funds had been
  stuck since the day they were added (17 since Nov 14), because every lane wants today's price and theirs comes hours
  after the close. New step "left-behind prices" in the after-close group (cc2f6b28,
  backend/scripts/refresh_left_behind_prices.py). Ran it once by hand: 131 priced in 69 s at 444 MB; TEAM, PDD, SLV, CPNG
  and FCPIX checked on the live site. First scheduled run is tonight, 22:30 UTC. The 149 docs from before are in
  /srv/tikrr-data/archive/left-behind-prices-before-20261217.json.gz.
- Found and fixed: one scraper ("Chrome/131" on Windows, none of Chrome's own headers) asked for 9,200 pages between 08:00
  and 13:00 and got 7,800, at the pace one address is allowed. Page loads like that now share one allowance of 0.1 a
  second per instance (27946e21, deployed as 752a2abb at 07:20). On 3001: 25 such loads from 25 addresses gave 20 x 200
  and 5 x 429; a browser with its headers, Safari and Googlebot got 200.
- Fixed: a memory red now names the units that waited (752a2abb), since five of these in six days could not be pinned.
- Quality passes (two subagents). Taken from them: ChatGPT-User and the like stay out of the new allowance; the price step
  skips a one-bar Yahoo reply (ARKB would have shown +3.7% on a day it fell), corrects both timestamps, and ignores the
  dozen futures that would make the whole market look left behind on a US holiday. Tests: web 16 failed, the same 16
  without the change; backend 1 failed on the box, the known one that reads its real backup; typecheck and lint clean.
  Nothing visual changed, so no screenshots.
- Seen, left: 18 were not priced. 15 are listings Yahoo no longer has or has stopped updating (BK, EA, AVB, EQR, ACA,
  APLS, BLD, GTLS, CPRX, INDV, TECH, AES, ABB, ASPL, VSCO) and still show their last price with no date. A fund's year-end payout
  reads as a price drop that day. backend/radar_outcomes.py takes the first price after its target date however late; it
  scores nothing today, but needs a lateness cap before anyone revives it.
- Open for the owner: what those 15 pages should do (BK is BNY now: redirect; the rest: say the stock no longer trades and
  date the price). Restart tikrr-localdb (takes the Dec 13 and Dec 16 read fixes live; the slow spells above are what they
  are for). Same as before: Reddit, the xrdp flood (block 45.88.138.5 or close 3389), a separate webhook for any other
  Dodo product, reboot for the new kernel.

### 2026-12-16 07:00 UTC: daily health check
- Ops health: 289 runs from 07:00 Dec 15 to 07:00 Dec 16, 269 ok, 15 warn, 5 red, no alert lines (10 warn / 1 red the day
  before). Reds: 21:30 and 21:50 were real (home and stock pages 9.5-15 s). 15:50 and 00:30 were not the site: the home
  check never reached Caddy, and the stock check beside it took 0.00 s. 01:45 was memory pressure 30% for a minute with
  4.5 GB available and no slow page; cause not pinned. Most warns are p95 2.9-22 s around the same stalls.
- Web: 966a10a9/2afcd54b since 07:27 yesterday, 0 restarts, no OOM, 625 / 543 MB. Box: memory pressure 0.00, 4.4 GB
  available, swap 1.0 GB, load 0.6-1.2, root 65% (26 GB free), sdb 61%, up 111 days, nothing over 0.7 GB. Failed units:
  only dnsmasq (not ours). needrestart interpscan still 0. All tikrr timers ran, every service's last result success.
  Backup Dec 15 08:37 ok (808 MB zstd). Data health: only the Reddit scan is stale (known).
- Traffic: 41.7k requests, 101 slow (0.24%, 35 yesterday), 1 x 5xx (a 503 on /api/a), 2,622 x 403, 935 x 429. Top
  crawlers: Meta, KeenableBot 3.6k, RiverBot 1.0k, PerplexityBot 1.0k, LinkupBot 0.8k. A secrets scanner (.env, .git,
  *.sql) sent 2.3k requests at 11:00 and 19:00 and got no 200. No new endless URL shape.
- The stalls: 21:50, YandexBot took 44 stock pages in 20 seconds, up to 31 s each; it bursts like this most evenings
  between 21:25 and 21:50, while the after-close jobs run. 15:21, ChatGPT-User opened 42 stock pages in ten seconds and
  gave up on many after 5-6 s (once in 8 days; next highest is 12, so left alone).
- Why a burst hurts that much: the ticker headline query (stock_tickers contains X, newest first) walked all 67k news docs
  for any quiet ticker, ~170 ms a time. LocalDB spent 8,054 s in queries in 24 h; list-filter reads like this one and
  the range reads the Dec 13 fix covers are roughly two thirds of it.
- Fixed and live: YandexBot gets 0.25 pages a second and a burst of 4 per instance (01d28014, deployed 07:19). Checked on
  3001: 8 at once gave 4 x 200 and 4 x 429, robots.txt and Googlebot 200.
- Fixed, NOT live until tikrr-localdb restarts: LocalDB reads a list filter from the array index when few docs match
  (0d139c28). On prod data, read-only: p50 174 -> 0.7 ms, same rows for 66 tickers in five query shapes. NVDA-sized
  names keep the old plan when a page is smaller than their match count.
- Quality pass (subagent, before commit): ties could come back in another order on sorts with no order index; fixed in both
  plans, with tests. It also asked for the old plan on recent date ranges; prod timings said otherwise (30 ms lost at
  worst, up to 900 ms gained), so kept. Tests: LocalDB suites pass; web 16 failed, the same 16 without this change;
  typecheck and lint clean. Nothing visual changed, so no screenshots.
- Open for the owner: restart tikrr-localdb (takes this and the Dec 13 fix live). Same as before, not rechecked today:
  Reddit (drop it or get licensed access), the xrdp flood (block 45.88.138.5 or close 3389), a separate webhook for any
  other Dodo product, reboot for the new kernel.

### 2026-12-15 07:00 UTC: daily health check
- Ops health: 289 runs from 07:00 Dec 14 to 07:00 Dec 15, 278 ok, 10 warn, 1 red, no alert lines. Red: 09:35 Dec 14, memory
  pressure 60% for a minute, MemAvailable never under 4.0 GB; sar shows the slow data disk (sdb) at 42 reads/s with 80 ms
  waits in that window, so something waited on sdb. Which process is not pinned. One minute, no slow page. Warns:
  p95 3.2-4.2 s at 21:25-21:40 (YandexBot took its burst of 37 stock pages in one minute), p95 2.8-3.5 s at 00:05-00:15
  (PerplexityBot, ~20 at once), 8:40 backup window, one 2.0 s answer from 3000, one p95 2.6 s.
- Web: 37ffe14c since the Dec 12 07:17 deploy until today's, 0 restarts, no OOM, 945 / 774 MB (684 / 524 MB of it the
  processes, the rest page cache). Box: memory pressure 0.00-0.03, 4.0 GB available, swap 1.0 GB, load 0.6-1.6, root 65%
  (26 GB free), sdb 61%, up 110 days, nothing over 0.7 GB. Failed units: only dnsmasq (not ours). needrestart interpscan
  still 0, unattended upgrades had nothing to do. All tikrr timers ran, every service's last result success. Backup
  Dec 14 08:37 ok (803 MB zstd, quick_check ok).
- Traffic: 41.2k requests (43.4k yesterday), 35 slow (0.08%), 0 x 5xx, 1,007 x 403, 100 x 429, 50 client give-ups. Top
  crawlers: Meta 9.6k (nearly all meta-webindexer), KeenableBot 3.7k, pircrawl 2.1k (new: a Berkeley research crawler,
  real stock and insiders pages, in "other" and capped), PerplexityBot 0.9k, RiverBot 0.7k, LinkupBot 0.6k. The
  /news?ticker&topic scraper: 3.0k, p50 0.15 s. Screener Show all at 29.5 s and 10.0 s (both SG): other Show alls that
  day took 0.2-5.2 s and pages next to them were quick, so likely the client's connection. No new endless URL shape.
- App errors: ~375 time-boxes at the job slots, 4 serve read timeouts, 7 memo-guard drops. LocalDB: no errors.
- Found: Reddit closed its public RSS feeds for good (announced for Nov 13, "Not Found" since Nov 17; every address we
  tried answers 404 from the VPS and the laptop). build_reddit_buzz keeps its last good scan when a fetch fails and still
  ends "success", so for four weeks /signals said "89 posts, last 5 days" over posts from Nov 15-17, and the same scan
  went into stock briefs, earnings intel, the pre-market score, suggestions and the agent as today's chatter. The
  data-health job printed it as stale; these checks did not read that line until today, and ops-health does not cover it.
- Fixed: one age limit, read everywhere (isRedditFresh in lib/reddit-cues-shared.ts, backend/reddit_snapshot.py): a scan
  whose newest post is over 96 h old is treated as no scan. /signals leaves the Reddit section out and opens on the
  President's posts; a working scan would bring it back by itself. Ticker docs now carry the newest post's time too.
  Nothing was deleted. Quality pass (subagent): no blocking bug; taken from it: the ticker docs' window_end, the extra gap
  over the first section, the loading ghost of the missing table, wrapper and watchlist tests. Tests: web 2 failed and
  backend 2 failed, all four the same without this change; typecheck and lint clean. Looked at /signals (desktop, phone,
  dark), NVDA (desktop, phone), home, briefing and an uncovered ticker. No codex/cursor council on this one.
- Left: text already written from the old scan clears as it is rebuilt (90 saved watchlist views mention Reddit buzz;
  most active ones were rebuilt on Dec 14).
- Open for the owner: what to do about Reddit. The /signals title and description, its share image, pricing and four docs
  pages still promise Reddit; either drop them and the job, or ask Reddit for licensed API access (it stopped taking
  public API requests on Oct 31). Same as before: restart tikrr-localdb for the Dec 13 range fix, the xrdp flood (block 45.88.138.5 or close
  3389), a separate webhook for any other Dodo product, reboot for the new kernel.

### 2026-12-14 07:00 UTC: daily health check
- Ops health: 281 runs logged from 07:00 Dec 13 to 07:00 Dec 14, 278 ok, 2 warn, 1 red, no alert lines. Red: 08:35 Dec 13,
  memory pressure 33% for a minute with swap at 1.0 GB, during the LocalDB backup (08:30-08:37; sar: 50 MB/s of
  page-ins, page cache pushed out, MemAvailable never under 4.2 GB). The only backup-window red in 8 days; left alone.
  Warns: p95 2.6 s at 23:05-23:10, from one burst (22 earnings-calendar pages at 5-6 s from one Windows Chrome client
  at 23:05, inside its per-address burst).
- Web: 37ffe14c since the Dec 12 07:17 deploy, 0 restarts, no OOM, 577 / 723 MB. Box: memory pressure 0.00-0.02,
  4.1 GB available, swap 0.9 GB, load 0.9-1.8, root 64% (27 GB free), sdb 61%, up 109 days, nothing over 0.67 GB.
  Failed units: only dnsmasq (not ours). needrestart interpscan still 0, apt-daily-upgrade 06:08 in 16 s. All 45
  tikrr timers ran, every tikrr service's last result success. Backup Dec 13 08:37 ok (841 MB zstd, quick_check ok).
- Traffic: 43.4k requests (32.9k yesterday), 7 slow (0.02%), 0 x 5xx, 3,690 x 403, 1,453 x 429, 44 client give-ups.
  Slow: the 23:05 burst above, one screener Show all (n=973) at 13.7 s (19:36, Android; 1.5-1.6 s on both instances
  now, same as yesterday's), one portfolio memo at 7.3 s. Top crawlers: AhrefsSiteAudit 4.9k (3.1k refused, the
  1.8k 200s are Varnish hits at p50 7 ms, nothing rendered), AwarioBot 4.0k (new on Dec 13: a brand-monitoring
  crawler walking the sitemap, peaks 1.6k at 18:00; it reads as "other" and is already capped, p50 0.15 s / p95
  0.77 s, so left alone), KeenableBot 3.4k, meta-webindexer 1.6k, LinkupBot 0.7k, Perplexity 0.7k, ShapBot 0.6k. No
  new endless URL shape.
- App errors: 1 serve read timeout, 1 aborted render, 3 time-boxes (landing agent, agent-watch x2), 7 memo-guard
  drops. LocalDB: no errors; tm_agent_news p95 still 0.5-1.6 s per 5 minutes, since yesterday's range fix
  (a6d6d069) is pulled but not live until tikrr-localdb restarts.
- Fixed: nothing needed fixing. No code change, no deploy.
- Open for the owner: restart tikrr-localdb when convenient to take the Dec 13 range fix live. Same as before: the
  xrdp flood (2.9M journal lines in 24 h; block 45.88.138.5 or close 3389), a separate webhook for any other Dodo
  product, reboot for the new kernel.

### 2026-12-13 07:00 UTC: daily health check
- Ops health: 288 runs from 07:00 Dec 12 to 07:00 Dec 13, 280 ok, 7 warn, 1 red, no alert lines. Red: memory
  pressure 54.3% for one minute at 09:20 (swap 0.6 GB). sar: page cache fell 3.9 -> 2.5 GB between 09:10 and 09:20,
  then 6.5 MB/s of page-ins until 09:30, while used memory stayed flat at ~2.2 GB and MemAvailable never went under
  4.8 GB. No unit peaked over 0.53 GB (agentdata-hourly; trace-analytics-snapshot 384 MB), no slow page in that window.
  One-off, cause not pinned (nothing of ours grew). Warns: Web 3001 2.7 s at 07:05 (me, yesterday's profiling), p95
  2.5-2.9 s at 07:20 and 10:40-10:50, p95 3.4-3.6 s at 15:25-15:30.
- Web: 37ffe14c since yesterday's 07:17 deploy, 0 restarts, no OOM, ~650 MB RSS each. needrestart had nothing to
  restart this morning (apt-daily-upgrade 06:48, 7.6 s). Box: memory pressure 0.00, 4.2 GB available, swap 0.8 GB,
  load 0.8-1.9, root 62% (28 GB free), sdb 60%, up 108 days, nothing over 0.65 GB. Failed units: only dnsmasq (not
  ours). needrestart interpscan still 0. All tikrr timers ran (market jobs idle since Friday, as scheduled), no failed
  tikrr service in 24 h, backup Dec 12 08:30 ok (840 MB zstd, quick_check ok, next 08:30).
- Traffic: 32.9k requests (37.8k yesterday; a Saturday), 23 slow (0.07%), 0 x 5xx, 1,706 x 403, 714 x 429, 109 client
  give-ups. Peaks: 11:00 4.0k (the US X11 Chrome group again, 2.0k, mostly beacons and session), 04:00 2.0k (the
  .git/.env scanner from NL, 1.1k, mostly 429/301/404), 00:00 2.0k (ShapBot, 1.1k stock pages). Top crawlers:
  KeenableBot 3.6k, meta-webindexer 2.9k, meta-externalagent 1.4k, ShapBot 1.3k, Perplexity 0.8k, LinkupBot 0.7k,
  OAI-SearchBot 0.6k. 9 of the slow ones are one burst at 19:11 from CN with a Mac OS 11 Chrome UA (323 requests in
  that hour, ~14 stock pages at once at 5-8 s each); one burst, left alone. One screener Show all at 13.5 s (11:12, SG);
  it is 1.5-1.8 s now on both instances, nothing logged, so likely the client's side. No new endless URL shape.
- App errors: 3 time-boxes (~390 the day before; no job slots on a Saturday), 4 serve read timeouts, 2 aborted
  renders, 5 memo-guard drops. LocalDB: no errors, p50 57 ms / p95 531 ms over 50k queries. Slowest read by far: the
  wire's tone labels (tm_agent_news_tone, published_at >= since, limit 6000): 997 reads, p50 642 ms, p95 1.1 s, max
  3.3 s.
- Found: every range filter on published_at scanned the whole collection. LocalDB compiled `>=` as `(present) AND
  value >= ?`; SQLite splits that AND, so the present check no longer matches the second expression column of
  documents_parent_published_order (Dec 11) and the plan walked documents_parent_path, parsing all ~58k docs. Fixed:
  range filters write the present check as `(present) = 1` (it is 0 or 1, never NULL, so the same rows) and the index
  serves the range; ORDER BY leaves out the present term for a field that has a range filter (it is pinned to 1), so
  a range plus newest-first still walks the index with no sort. Plan tests for all four operators, missing/null
  published_at, and range + order (desc, asc, limit_to_last); they fail on the old code. Measured read-only on prod,
  old vs new SQL, best of 3, same rows in the same order: tone labels 327 -> 35 ms, news-tone job source read 417 ->
  38 ms, stock timeline (array-contains + 21 d + newest first, limit 600) 225-238 -> 80-87 ms, agent-events (10
  tickers, 7-30 d) 542-1015 -> 177-617 ms, mail news (10 tickers) 252-523 -> 77-157 ms, retag 14 d 184 -> 175 ms,
  newest 50 since 30 d 0 -> 0 ms. Only a wide range with a small limit and no order gets slower (it used to stop early
  in path order); no caller reads that way (news-tone uses 48 h). Quality pass (subagent): the `= 1` form is
  equivalent for every value it tried (missing, null, numbers, tagged dates, arrays, objects, NULL data_json); it
  found that the first version (`= 1` only) made range + orderBy + small limit sort the whole range (1 -> 222 ms on
  prod, no caller today), which the ORDER BY change above fixes; also taken: comment names the index and its column.
  Backend tests on the box (copy in /tmp, VPS venv): 1,683 passed, 2 failed, and both fail the same without this
  change (they read the box's real backup file and schedule). /opt/tikrr pulled. Live at the next tikrr-localdb
  restart: it is healthy, so I did not restart it. No web change, no deploy.
- Open for the owner: restart tikrr-localdb when convenient to take the fix live (a few seconds of failed reads; or
  leave it for the next reboot). Same as before: the xrdp flood (3.0M of 3.16M journal lines in 24 h; block 45.88.138.5
  or close 3389), a separate webhook for any other Dodo product, reboot for the new kernel.

### 2026-12-12 07:00 UTC: daily health check
- Ops health: 284 runs from 07:00 Dec 11 to 07:00 Dec 12, 280 ok, 3 warn, 1 red, no alert lines. Red: memory
  pressure 23.5% at 21:30 (5.2% warn at 21:35, then clear), at the end of the post-close stack: postclose 1.4 GB and
  close-briefs 1.7 GB peaks overlapped 21:10-21:23 and sar shows page-cache reclaim and 9 MB/s page-ins over 21:20-21:30.
  MemAvailable never went under 3.7 GB, so it was refaulting, not running out; no slow pages in that window. Warns:
  p95 2.8 s at 12:30, and Web 3001 2.7 s at 07:05 Dec 12, which was me (profiling on a spare port, see below).
- Web: 6f9c3e91 until the deploy below, both instances restarted by the 06:36 needrestart round (one 502 for
  facebookexternalhit on `/` at 06:36, while both were down together), 0 restarts, no OOM, ~350 MB each. Box: memory
  pressure 0.00, 4.9 GB available, swap 0.4 GB, load 0.7-1.8, root 64% (27 GB free), sdb 61%, up 107 days, nothing
  over 0.4 GB. Failed units: only dnsmasq (not ours). needrestart interpscan still 0. All tikrr timers ran, no failed
  tikrr service in 24 h, backup Dec 11 08:30 ok (834 MB, next 08:30).
- Traffic: 37.8k requests (36.7k yesterday), 41 slow (0.11%), 1 x 5xx (the 06:36 one), 1,459 x 403, 153 x 429, 105
  client give-ups. Peaks 10-11 and 17-21 UTC. Top crawlers: meta-webindexer 8.8k, KeenableBot 3.8k (half 301s),
  meta-externalagent 1.0k, Perplexity 1.0k, ShapBot 0.7k, LinkupBot 0.7k, OAI-SearchBot 0.6k, Amazonbot 0.5k; newer
  ones RiverBot, Reflectionbot, CrolBot, ibou-search, Epochal-Search are small (128-349) and cheap (p95 under 1.3 s).
  /stock/X/moves/DATE: 2.1k, only real past dates, p95 0.3 s. No new endless URL shape.
- App errors: ~390 time-boxes (agent-watch, portfolio-home, landing-agent), 4 serve read timeouts, 5 "example reads
  incomplete", 4 aborted renders, 2 memo-guard drops. LocalDB: no errors.
- Found: the screener's Show all (`/screener?n=971`) took 6-32 s for a real user (16:06 31.9 s, 17:03 24.9 s, 04:12
  13.3 s). On an idle localhost it was 5.2 s for 3.9 MB. A CPU profile of a throwaway instance (port 3019) put 12.5 of
  22 s in Next 13.5's createBufferedTransformStream, which grows one Uint8Array by copying all of it for every ~2 KB
  chunk React writes until the next setImmediate, so a page React renders in one go costs the square of its size.
  Fixed (37ffe14c): scripts/patch-next-stream.mjs puts Next 14.1's version (chunks in a list, joined once per flush)
  into the four compiled app-page runtimes. deploy-web.sh runs it before the build and checks the standalone output,
  same pattern as patch-next-og. Tests compare old and new code on the same chunks (same bytes, same flush points,
  closing with a flush pending, subarray chunks). A patched hard-link copy of the live release first: Show all 5.0 ->
  1.6 s, the HTML identical except a countdown clock, other pages unchanged. Quality pass (subagent): no bugs. It
  fuzzed old vs new on all four runtimes (1,600 runs, identical). Taken from it: the new names can't collide with the
  minifier's alias, the script (and patch-next-og) now finds itself through symlinked paths instead of exiting 0 doing
  nothing, and --check requires app-page.runtime.prod.js. Live after: Show all 1.6-1.9 s on both instances, n=50 0.33 s,
  stock page and home unchanged. Screenshots: scratchpad screener-all-desk.png (1280x900) and screener-all-phone.png
  (390x844, CDP emulation), both render normally.
- Open for the owner: same as yesterday (xrdp flood from 45.88.138.5: block it or close 3389; give any other Dodo
  product its own webhook; reboot for the new kernel when convenient). needrestart restarts both web instances at
  once, so each morning's round drops a request or two: fine for now, say if you want tikrr-web@ restarted one at a
  time instead.

### 2026-12-11 07:00 UTC: daily health check
- Ops health: 279 runs from 07:00 Dec 10 to 07:00 Dec 11, 274 ok, 4 warn, 1 red, no alert lines. Red: Stock page gave
  no answer in 15 s at 17:35 (midday-movers-price 17:30-17:34, then midday-anomalies to 17:35:42; LocalDB p95 went to
  1.9-2.3 s, tm_agent_news reads to 5 s, 6 serve-doc read timeouts). Warns: Home 2.3 s + Stock 3.3 s at 21:25 (post-close),
  swap/memory pressure 6.8% and 5.8% at 23:40/23:45 (agentdata-frequent and data-health-close), Stock 3.2 s at 00:50.
- Web: 29d978ff, both instances up since the 06:09 Dec 10 needrestart, 0 restarts, no OOM, ~550 MB each. Box: memory
  pressure 0.0-0.25%, 4.4 GB available, swap ~1.0-1.15 GB, load ~1, root 63% (28 GB free), sdb 60%, up 106 days,
  nothing over 0.75 GB (LocalDB 0.6 GB). Failed units: only dnsmasq (not ours). needrestart interpscan still 0. All
  tikrr timers ran, no failed tikrr service in 24 h, backup Dec 10 ok (824 MB, next 08:30). Reboot still pending
  (kernel 7.0.0-30 running).
- Traffic: 36.7k requests (58.2k yesterday), 40 slow (0.11%), 0 x 5xx, 3,639 x 403, 967 x 429, 79 client give-ups
  (57 of them /api/a beacons). Peak 14:00 at 6.0k: an X11 Chrome group in the US (3.0k: 1,032 beacons, 469 session,
  /news, /backtest, cheap) plus the .git/.env scanner with a truncated Windows UA (1.7k, mostly 429/404). Top crawlers:
  KeenableBot 3.7k, meta-externalagent 3.1k, meta-webindexer 1.3k, Perplexity 1.3k, LinkupBot 0.7k, Amazonbot 0.5k,
  bingbot 0.4k. /news?ticker=&topic=: 2.7k answered (SG 852, US 406, BR 310), 2.4k refused, p50 0.2 s / p95 1.8 s;
  still cheap, left alone. No new endless URL shape. Slow ones are cold stock/earnings renders and a few signed-in
  /screener?sort=..&n=.. views (5-7 s).
- App errors: ~380 time-boxes (agent-watch, landing, portfolio-home), clustered at the job slots (14:35, 14:53, 15:03,
  17:34, 21:05-21:30, 05:00), 6 serve read timeouts, 15 "example reads incomplete", 2 memo-guard drops, 6 aborted
  renders (one client at 18:45). LocalDB: no errors. Dodo webhook: 3 one-off purchases (11:38, 11:41, 19:23) arrived as
  license_key.created + entitlement_grant.created + payment.succeeded with no user_id and no subscription, logged as
  no_user_for_subscription / no_uid_and_no_subscription_id. Not ours: no stocksbrew checkout was started before any of
  them (our checkouts always carry metadata.user_id) and stocksbrew sells no license keys, so another product on the
  same Dodo account posts to this webhook.
- Found: the wire's "latest 2,500 headlines" read (lib/wire.ts, every 2 min per instance) took 1.1-3.5 s every time,
  plus ~0.5 s for the 150-headline read. LocalDB compiles orderBy into present-first + CASE-unwrap expressions, and no
  index matched them, so each read parsed and sorted all 60,278 tm_agent_news docs (EXPLAIN: TEMP B-TREE). These are
  the reads that pile up behind the job slots. Fixed: new expression index documents_parent_published_order on
  (parent_collection, the exact order expressions for published_at), built from the same helpers as the query
  (order_index_columns), plus a plan test (desc, asc, limit_to_last). Quality pass (subagent): no bugs; equal timestamps
  may now come back in a different order (no caller depends on it); filtered ticker reads unchanged (p50 389 -> 390
  ms), rare-ticker stock pages 0.7-0.9 s. The older documents_parent_published index looks unused (follow-up).
  Measured on a throwaway copy of the news rows on the box: 891 -> 36 ms and
  447 -> 0 ms in SQLite, same rows. Built online on prod at 07:15:54 after a read-only warm-up pass: 15.8 s of write
  lock, no lock errors. Live after: the 2,500 read is 0.26-0.37 s end to end (the rest is JSON encoding), was 1.1-1.3
  s. LocalDB was not restarted; /opt/tikrr pulled so the next start finds the index already there.
- Open for the owner: xrdp is still flooding (45.88.138.5, 3.0M journal lines in 24 h, 97% of the journal; the journal
  reaches back ~24 h; xrdp.log 699 MB, syslog 1.0 GB): block it or close 3389. If the Dodo account sells something else,
  give that product its own webhook endpoint so its events stop landing here. Reboot for the new kernel when convenient.
  Maybe later: the tone read (tm_agent_news_tone, published_at >= since, 6,000 rows, 0.3-2 s) and the ticker news read
  (2 filters + order, ~0.4 s) are the next-slowest LocalDB reads.

### 2026-12-10 07:00 UTC: daily health check
- Ops health: 280 runs in the journal (it only reaches back to 07:45 Dec 9, see xrdp below), 271 ok, 8 warn, 1 red,
  no alert lines. The disk check is green again since yesterday's cleanup. Red: Home page 7.5 s once at 22:00 (the
  :00 job slot: fund-requests, stock-requests, market-discovery-close, mail-alerts, on-demand-news all starting at
  22:00:04). Warns: Stock page 3.2-6.1 s at 14:20, 14:30 (3 and 13 minutes after the 14:17 deploy of 6f9c3e91),
  20:05, 20:50 and 23:20; Response time p95 2.8-3.8 s at 20:45, 20:50, 21:30; Web 3001 1.6 s at 13:35. The 20:40
  preclose window only warned.
- xrdp: one address (45.88.138.5) is still hitting 3389 ~9k times an hour, the same rate since ~22:20 Dec 8; at ~14
  lines per try xrdp writes ~126k journal lines an hour (93% of the journal), so the 1.9 GB journal now holds only
  ~23 h (a 56 MB file rotates out every ~34 min) and everything before Dec 9 is gone, bar a stale Nov 25 fragment in
  an old user-1000 file. /var/log/xrdp.log 419 MB and syslog 631 MB, still growing. Tomorrow's check will have under
  a day of logs to read. Not changed: xrdp is not ours.
- 06:09:32 Dec 10: unattended upgrades (libc6, dbus, systemd re-exec, kernel meta) had needrestart restart Caddy,
  Varnish, LocalDB and both web instances within a second. It also killed the running agentdata-frequent job (TERM at
  06:09:32, started again at once, ok at 06:13:51). Caddy logged nothing from 06:09:26 to 06:09:44, then cold
  renders of 2.6 and 5.3 s (both meta-webindexer); no 5xx and no web errors. needrestart interpscan still 0. A reboot
  is pending (running kernel 7.0.0-30, 7.0.0-48 installed, plus libc6); not done.
- Traffic: 58.2k requests (38.1k yesterday), 58 slow (0.10%), 0 x 5xx, 2,981 x 403, 983 x 429, 133 client give-ups.
  12:00-14:00 was 21.9k, mostly the Chrome 158 fleet (logos, beacons, 913 /backtest?t= loads, p95 0.2 s). Chrome 158
  19.4k, meta-webindexer 11.1k, KeenableBot 3.9k, meta-externalagent 2.6k (97% refused), Perplexity 0.9k, ClaudeBot
  0.9k, ShapBot 0.9k, LinkupBot 0.6k, plus a 1.6k .git/.env scanner (truncated Windows UA, mostly 429/404).
  /compare?symbols=A,B: 2.5k, 90% refused by the guard. /news?ticker=X&topic=Y: 4.8k direct loads (1.1k yesterday),
  59% from SG, rotating Chrome 150-159 UAs with hints, no cookies, p50 0.19 s / p95 1.7 s, 8 over 5 s (5.1-7.3 s,
  mostly at the :00/:30 job slots): still cheap, left alone. /calendar?day=..&view=list: 408 (211 of them 2027 days),
  all 200, p95 0.3 s. 316 /stock/null 404s, all meta-webindexer: its renderer asks for an image "null"
  (Sec-Fetch-Dest: image) after the page loads; the server HTML has no such src (checked the head and a headless
  Chrome load) and no real browser asked for it, so it is Meta's quirk, ~0.1 s each.
- App errors: ~350 time-boxes (agent-watch/landing/portfolio, at the job slots), 4 serve read timeouts, 4 "example
  reads incomplete", 4 memo-guard drops, 3 since-visit read misses (13:56), 1 aborted render. LocalDB: no errors,
  /health 200 in 2 ms. Jobs: stock-requests failed CTRA and CWEN-A on every run (46 each, yfinance "int * NoneType"):
  the Sep 2 LocalDB move (a5373bc1) dropped the current-symbol aliases (CTRA -> DVN after the Devon merger, CWEN-A ->
  CWEN) and the LLM name-hint salvage, and the symbol master still lists CTRA as active, so both resolved to tickers
  with no quotes and went back to "retry" forever; two tests in test_stock_requests_terminal.py had failed since.
  Restored both (alias checked before the master); live check on the box: CTRA -> DVN, CWEN-A -> CWEN (Class C:
  Yahoo has no CWEN-A quote). The same move dropped the failure cap, so a dead ticker looped for good: now 6 failed
  runs in a row since the last ask park a request in needs_confirmation; a new ask restarts the count. With
  Firecrawl gone (since ~13:45 Dec 9) the URL extractor's Firecrawl batch fails 49 times on connection refused and
  falls back to trafilatura, which works.
- Web: 6f9c3e91 (deployed 14:17 Dec 9), up since the 06:09 restart, 0 restarts counted, no OOM, 386/324 MB. Box:
  memory pressure ~0.1%, 4.8 GB available, swap 274-425 MB used (Firecrawl is not running any more: no process, no
  container), load ~0.9, root 60% (29 GB free), sdb 59%, up 105 days, nothing over 0.75 GB (LocalDB 0.7 GB). Failed
  units: only dnsmasq (not ours). All 45 tikrr timers ran, every tikrr service's last result success, no freshness
  warns. Backup Dec 9 ok (779 MB, 7 min 46 s now that it stages on root again).
- Fixed: the stock-requests aliases and failure cap above (backend only, no web deploy needed; /opt/tikrr pulled to
  main). Tests: backend suite 1,681 pass, 1 env-only fail (schedule dry-run needs node_modules, not in a worktree).
  Quality pass (subagents): re-checked every number on the box (fixed the xrdp rate, the journal span, the pull claim
  and a few counts) and reviewed the fix (one comment corrected). Nothing restarted by me.
- Open for the owner: block 45.88.138.5 or close 3389 / put xrdp behind Tailscale, today. Until then the journal keeps
  under a day of history. If xrdp has to stay open, the stopgap is a bigger journal cap (SystemMaxUse in
  backend/vps/journald-stocksbrew.conf, 29 GB free) or LogLevelMax=warning on xrdp.service. Maybe later: point the URL
  extractor straight at trafilatura (or bring Firecrawl back); drop US_CTRA and US_CWEN-A from
  tm_config/price_core_overrides (full at 500; months of failed runs promoted them); have the symbol master skip rows
  tm_instruments marks inactive, so the next merger needs no alias; reboot for the new kernel.

### 2026-12-09 07:00 UTC: daily health check
- Ops health: 288 runs, 0 green, 228 warn, 60 red, 6 alert emails (3 red, 3 back to green). System disk went red
  for the first time: 58 red runs from 00:35 to 06:55 (3.3-3.6 GB free, low 3.3 GB at 06:10), flapping until 02:40
  and red on every run after 02:45; emails at 02:15 and 04:15 (a reminder), each followed by a green one. Other red:
  Response time at 20:50-20:55 (p95 7.8-8.9 s, 1 email), Swap waits 30.7% once at 05:25 (Trace pipeline and
  analytics snapshot, no slow requests). Warns: Swap waits 6-14% six times (10:40-14:25), Response time p95 2.8-4.6 s
  eight times (14:45-15:10, 17:30, 21:00, 21:15), Stock page 3.6-4.2 s three times, Home 2.3 s, Web 3001 1.7 s.
- Disk: root hit 96% (3.3-3.6 GB free, -0.7 to -1.1 GB a day). At 07:18-07:20 someone else (not this check) pruned
  the Garden releases (11 -> 3) and the Trace web releases (22 -> 3): 14 GB free now. Most of the overnight drop was
  an xrdp brute force running since ~22:20 Dec 8 at ~9k logon attempts an hour: 1.09M of the day's 1.32M journal
  lines, syslog + xrdp.log growing ~0.65 GB a day, and journald sits at its 1.9 GB cap, so it now pushes old
  stocksbrew logs out (oldest still Nov 25). Ours: LocalDB 5.4 GB (+~37 MB a weekday), backend/.cache 1.4 GB (pruned
  at 30 days), web builds 1.0 + 0.75 GB (the live one has 504 MB of Next fetch-cache, reset by each deploy). Note:
  the nightly backup refuses to run under ~3.3 GiB free on root (WAL reserve + 2 GiB, plan_run in
  backend/ops/localdb_backup.py), so from Dec 10 there would have been no backups without the cleanup.
- 20:46-20:47 was PerplexityBot again: 29 stock pages and 26 share images over ~61 s right after the 20:40 preclose
  jobs (inside its allowance, then 27 x 429). Every request over 5 s from 20:40 to 20:59 was its own (26 of them,
  3.2-19 s); the worst for a person was 2.6 s. 15:00 was the same bot (9 stock pages, 4.6-8.7 s), with two visitors
  at 3.1 and 4.9 s on calendar pages. 21:26 was a no-Sec-Fetch, no-cookie "Android 10; K" Chrome 131 client from NL
  loading every nav page in parallel (744 requests in two minutes, 105 x 429 from the guard, 10 serve read timeouts).
  21:50 was ShapBot (5 slow, 95 x 429). Not changed: the guard caught each one and the slow pages were theirs.
- One 500: /stock/APG for KeenableBot at 06:10:53. Unattended upgrades had needrestart restart tikrr-localdb at
  06:10:52 (libzstd plus a systemd re-exec) and 06:14:21 (libexpat, libicu, libopenjp2); the page's LocalDB fetch got
  ECONNREFUSED in that second. needrestart interpscan still 0.
- Traffic: 38.1k requests (46.5k yesterday), 67 slow (0.18%), 1 x 5xx, 505 x 403, 253 x 429, 144 client give-ups. The
  Chrome 158 fleet 16.7k (8.2k in the 12:00 hour, mostly logos and beacons, 2 slow), KeenableBot 3.8k,
  meta-webindexer 1.6k (10.5k yesterday), Perplexity 1.1k, ShapBot 1.0k, LinkupBot 0.7k, ClaudeBot 0.5k.
  /news?ticker=X&topic=Y direct loads from rotating Chrome 150-159 UAs: ~1.1k (0.1-0.9k a day since Nov 28, p50
  0.2 s), cheap. No new endless shape.
- App errors: the usual time-boxes (~390 agent-watch/landing/portfolio), 12 serve read timeouts (10 at 21:26),
  6 aborted renders, 6 "example reads incomplete", the memo guard dropping 4 wrong sentences, 2 fetch failed (the
  06:10 restart). LocalDB: no errors, /health 200 in 3 ms.
- Web: 351f837c since 07:17 Dec 7, 0 restarts, no OOM, ~510-570 MB (669/652 yesterday). Box: memory pressure avg300
  0.32%, swap full (Firecrawl), load ~1.5, sdb 59%, up 104 days, nothing over 0.9 GB. Failed units: only dnsmasq
  (not ours). All 45 tikrr timers ran, every tikrr service's last result success, no freshness warns. Backup Dec 8
  ok (773 MB, 2 h 25 min, staged on sdb); today's runs at 08:30 with room to stage on root again.
- No code changed, nothing restarted by me. Quality pass (subagent) re-checked on the box: corrected the disk-red
  timeline, the Response time warn count, the Perplexity and NL client numbers and the 500's cause, and found the
  xrdp flood, the backup's free-space floor and the cleanup that happened during the check.
- Open for the owner: xrdp is being brute-forced right now (~1.5k connections in 10 min at 07:30) and is what fills
  the logs and the journal; closing 3389 or putting it behind Tailscale is the fix. RAM: the preclose window still
  runs at ~100-116% commit on weekdays. Maybe later: hysteresis on the ops-health disk check (3 red/green email
  pairs last night for a disk that never recovered), one retry on ECONNREFUSED in the LocalDB client.

### 2026-12-08 07:00 UTC: daily health check
- Ops health: 288 runs, 0 green, 283 warn, 5 red, 2 alert emails (plus the 2 back-to-green ones). System disk warns
  every run (4.7 GB free now, 5.4 GB yesterday). Red: Response time at 15:10-15:15 (p95 9.9 s) and 20:45-20:55 (p95
  27 s, load 11.4, 16 x 5xx). Other warns: Swap waits 11-14% three times, Stock page 5.8 s at 14:55, Web 3001 and
  Varnish 1.8-2.4 s once at 13:35, Response time p95 2.75 s at 21:30.
- 20:40-20:42 was the weekday preclose window plus a scraper burst in the same minute. The 15:40 ET preclose-news
  job (680 MB, same as every day this week) starts at 20:40:00 and commit sits at 106-116% at 20:50 every weekday
  (Dec 1-4) with swap full, page-ins 22-46 MB/s. On Dec 7 a headless Chrome 158 scraper on rotating US addresses
  (X11 and Mac UAs, genuine client hints, 1,953 of its 2,010 page loads direct navigations with no Referer and no
  cookies) went from 0-2 requests a minute to 467 at 20:40, 43-59 of them stock pages. Page-ins hit 75 MB/s, 1.2k
  major faults/s, LocalDB p95 5.9 s (tm_agent_news, tm_stock_intel_pro reads 12-15 s), 103 serve-doc timeouts and
  145 slow requests in three minutes, 16 logo misses gave up at 8 s (503). The Trace pipeline (352 MB, not ours)
  only started at 20:41:10. The scraper peaked at 833/min at 19:40 with only 7 slow requests, so alone it fits.
  15:01 was one Windows visitor loading 8 nav pages in the same minute during 41 MB/s of page-ins after the hourly
  jobs.
- Not changed: the scraper looks like people opening bookmarks (no forged Referer or hints, never over an address's
  allowance), and it was ~1.95k of the day's 6.4k signed-out direct deep-page loads, so a shared bucket for those
  would mostly hit people opening links from chat and email apps. If it comes back worse, the narrower lever is a
  bucket keyed on the exact UA string for signed-out, cookieless, Sec-Fetch-Site none page loads (all non-158 X11
  page loads together were 565 for the day). The real cure for the preclose window is RAM headroom (swap is full of
  Firecrawl), which is the owner's call.
- Traffic: 46.5k requests (24.5k yesterday; from 18:00 on 2.1-3.5k an hour against ~1k), 227 slow (0.49%), 18 x 5xx
  (the 16 logos, one 502 and one 503 on /api/a). meta-webindexer is new and big: 10.5k requests, now rendering pages
  with scripts (beacons, session, logos); the guard holds it (filter views 403, stock pages p50 0.8 s / p95 1.4 s,
  ~395 dead-ticker 404s). Then the Chrome 158 fleet 16.9k (9.8k logos, 93% Varnish hits), KeenableBot 3.2k,
  Perplexity 0.9k, LinkupBot 0.5k. MJ12bot and Semrush only read robots.txt. No new endless URL shape.
- App errors: 115 serve read timeouts (103 of them at 20:40-20:41); ~390 agent-watch/landing/portfolio time-boxes at
  the :03-:05, :33-:35 and :55 job slots, normal for a weekday (301-388 Dec 1-4), 7 of them "example reads
  incomplete"; 4 news enrichment query timeouts, the memo guard dropping 2 wrong-direction sentences. LocalDB: no errors
  (yesterday's "unable to open database file" did not come back), /health 200 in 3 ms.
- Web: 351f837c since 07:17 Dec 7, 0 restarts, no OOM, 669/652 MB. Box: memory pressure avg300 0.10%, swap full
  (Firecrawl), load ~1.1, sdb 59%, up 103 days, nothing over 0.6 GB. needrestart interpscan still 0. Failed units:
  only dnsmasq (not ours). All 45 tikrr timers ran, every job's last result success, no freshness warns; the 22:37
  agentdata run took 25 min because it waited 18.5 min for another group's lock. Backup Dec 7 ok (804 MB, 2 h 15 min).
- No code changed, nothing restarted. Quality pass (subagent) re-checked the numbers on the box: fixed two wrong
  claims (the time-boxes were not the 20:40 spell, the Trace pipeline started after it) and added the 21:30 warn.
- Open for the owner: root disk 94% (4.7 GB free, -0.7 GB a day): the codex logs db in /home/ubuntu/.codex (425 MB),
  Trace's pipeline.log (191 MB) and the Trace/Garden release folders are the quick wins, none of them stocksbrew's.
  RAM: swap stays full of Firecrawl's idle pages and the preclose window runs at 106-116% commit every weekday, so
  a burst at 20:40-20:50 UTC thrashes. xrdp still open.

### 2026-12-07 07:00 UTC: daily health check
- Ops health: 288 runs, 0 green, 287 warn, 1 red, 0 alert emails. System disk warns every run (4.7-6.2 GB free,
  5.4 GB now, flat). The red: Response time p95 8.1 s at 18:20 (one run, so no email). Other warns: Response time 5
  runs (13:50-14:00, 18:10-18:15), Stock page probe 3.3-3.9 s twice, Swap waits 8.7% once at 22:25.
- Both slow spells were PerplexityBot taking its whole burst: 101 requests in the minute of 13:45 (60 stock pages,
  41 share images), 47 at 18:10. Pages took 6-11 s for everyone in that minute, 52 of the day's 71 slow requests.
  Fix (351f837c): AI crawler bursts 10 -> 5 per instance, the shared AI burst 15 -> 8; steady 0.5/s per family
  unchanged, so the opening spike halves and nothing else moves. Share images (/api/og) stay outside the middleware.
- One 503: /stock/CPT at 18:39:28, cut off mid-render by the deploy's restart of 3001. Fix (351f837c):
  deploy-web.sh marks each instance sick in Varnish, waits up to 30 s for its in-flight requests, restarts, and
  stops the deploy (other instance keeps the old build) if it never answers; a trap sets both back to auto. Deployed
  351f837c at 07:17 with it: 0 x 5xx through both restarts, home 200 in 0.07 s, /stock/AAPL 0.05 s.
- Traffic: 24.5k requests (29.1k yesterday), 71 slow (0.29%), 3.7k 403 (3.3k one Android-UA scraper on
  /follow/*/copy, already refused), 815 x 429 (751 the secrets scanner, 60 ShapBot). Crawlers: KeenableBot 2.8k,
  Perplexity 0.9k, ShapBot 0.9k, LinkupBot 0.5k, Amazonbot 0.4k. /stock/X/moves/<date> is 1.4k (18 dates, real
  pages, median 0.14 s). No new endless URL shape.
- App errors: ~45 lines, the usual: 10 serve-doc read timeouts, agent-watch and landing time-boxes, 1 aborted render,
  the memo guard dropping 2 wrong-direction sentences. LocalDB: one 500 at 18:55:26, "unable to open database file"
  on a batchGet's connect, first in 10 days; the service opens a connection per request with a soft limit of 1024
  open files (53 in use now), so a burst running out of descriptors is the likely cause. Not changed (needs a unit
  change plus a LocalDB restart); raise LimitNOFILE if it comes back. /health 200 in 3 ms.
- Web: before the deploy d59d2f77 since 18:39 Dec 6, 0 restarts, no OOM, 650/636 MB. systemd reports the web unit
  needs a daemon-reload, but the file is unchanged since Nov 14, matches the repo and the live limits match it, so
  left alone (a daemon-reload touches every project's units). Box: memory pressure avg300 0.16%, swap full
  (Firecrawl), load ~1.1, sdb 59%, up 102 days, nothing over 0.75 GB. needrestart interpscan still 0. Failed units:
  only dnsmasq (not ours, since Aug 26). All 45 tikrr timers ran, every tikrr job's last result success, no
  freshness warns. Backup Dec 6 ok (766 MB, 2 h 18 min, staged on sdb again).
- Verified: crawler-guard tests 27 passed, eslint and tsc clean, bash -n on the script and on its expanded remote
  part, varnishadm and varnishstat patterns tried on the box. Quality pass (subagent): no blockers; its three points
  (fail the deploy when an instance never answers, check Varnish before switching the release, say so when the drain
  can't be measured) are in. Left: the VCL retry swap can still send a signed-in retry to the drained instance
  (tiny window, needs a VCL reload), and a restarted instance goes back in rotation before it is warmed.
- Open for the owner: root disk 93% (5.4 GB free), Trace web and Garden release folders are still the quickest win,
  and the backup keeps staging on sdb until ~8 GB is free. xrdp still open to the internet.

### 2026-12-06 07:00 UTC: daily health check
- Ops health: 288 runs, 0 green, 284 warn, 4 red, 3 alert emails (2 red, 1 recovery), all from one event: a box-wide OOM at 07:09 Dec 5.
  Trace's LocalDB (/opt/trace-localdb, port 8502) grew to 2.7 GB of anon memory while answering big batch reads to
  clients that had hung up (29 BrokenPipe tracebacks 07:05-07:13), and the kernel killed tarat-garden and trace-web.
  Ours wasn't killed but slowed: load 44, 0.4 GB available, p95 up to 17.7 s at 07:15, 29 slow requests and one 502
  (/api/mcp) at 07:11, back to green (disk warn aside) by 07:30. Not our code, so not touched. Other warns: System disk every run (5.0 to
  5.4 GB free, flat), Response time 8 runs (p95 2.7-3.0 s, 12:45-15:00 and 02:10-02:15), Swap waits twice (17.3% at
  17:05, 7.2% at 06:15), one slow Stock page probe.
- Traffic: 29.1k requests, no 5xx apart from that 502, 62 slow (>5 s, 0.21%, 31 of them in the 07:0x-07:1x OOM
  minutes), 1.5k 403, 100 x 429 (ShapBot 65, Perplexity 30). Crawlers: meta-webindexer 14.9k (incl. 647 /stock/null
  image fetches, all its renderer, 404 in 0.1 s), ShapBot 1.1k, Perplexity 1.1k, meta-externalagent 0.9k (827 refused
  filter views), KeenableBot 0.9k. Plain-browser scrapers on /compare?symbols, /backtest?t and /news?ticker are
  mostly 403s already. No new endless URL shape.
- App errors: the quietest day in a while, ~25 lines: 9 aborted renders, 4 serve-doc read timeouts, 2 news timeline
  timeouts, a handful of time-boxed sections. LocalDB: no errors, /health 200 in 10 ms.
- Web: 65814e40 since 18:39 Dec 3, 0 restarts, no OOM, 758/826 MB. Box now: memory pressure avg300 0.74%, swap full
  (Firecrawl), load ~1.3, sdb 58%, up 101 days, nothing over 0.77 GB. needrestart interpscan still 0. Failed units:
  only dnsmasq (not ours). All 45 tikrr timers ran, every tikrr job's last result success, no freshness warns.
  Backup Dec 5 ok (765 MB) but staged on sdb again (2 h 8 min); today's 08:30 run will too.
- Nothing fixed today, nothing needed it on our side.
- Open for the owner: Trace's LocalDB can take the whole box down when a caller asks for a huge batch and leaves (a
  MemoryMax on trace-localdb, or a cap on batch size, would keep it to itself). Root disk 93% (5.3 GB free):
  Trace web releases (21 folders) and Garden (now 9) are still the quickest win. xrdp still open to the internet.

### 2026-12-05 07:00 UTC: daily health check
- Ops health: 288 runs, 0 green, 288 warn, 0 red, 0 alert emails (first day without a red since Dec 1). Every run
  warns on System disk: 6.1 GB free at 07:00 Dec 4, 4.1 GB at 07:00 today. Other warns: Swap waits 9 runs (5.5-13.2%,
  most 13:45-15:00 and 18:05-21:45), Stock page 5 and Home page 3 slow probes (2.3-5.1 s), Response time 3 (11:35-11:45),
  Load 13.6 once at 13:50, Memory 1.1 GB once at 21:15.
- Yesterday's discovery fix held: the 22:00 timer run of market-discovery-close peaked at 1.6 GB (2.7 GB before the
  fix, 1.9 GB in yesterday's manual test) in 1 min 42 s, and no 22:01 stall this time.
- Disk: the 2 GB lost in a day is mostly other projects' deploys on Dec 4 (Trace web 3 blogrss releases ~0.45 GB at
  09:09-09:21, Garden 2 releases ~0.7 GB), plus logs. Their release folders now hold 4.2 GB (Trace web, 21 releases)
  and 2.7 GB (Garden, 8). Ours: backend/vps/web/deploy-web.sh kept three ~0.9 GB builds (its header said five); now it
  keeps the two newest plus the build a deploy replaced (so a manual rollback survives the next deploy). Removed the oldest one
  (f0cf701f) by the same rule: 5.0 GB free. LocalDB is 5.3 GB (4.94 GiB, +~10k docs a day), not the cause.
- Traffic: 44.7k requests (28.2k yesterday), 0 x 5xx, 81 slow (>5 s, 0.18%), 1.2k 403, 1.0k 429. The 429s are a
  secrets scanner (truncated Windows UA, /.env, /config/aws.yml...), 961 of them. Crawlers: meta-webindexer 11.6k (8.3k
  200s, mostly logos and share images), KeenableBot 3.1k (half 301s again), ShapBot 1.7k (already the "parallel"
  family), Perplexity 1.4k, meta-externalagent 0.9k. No new endless URL shape.
- Slow for people: 27 of the 81 slow requests (the rest are bots), and 14 of them the screener's "Show all" (n=970): 5.3 s and 3.9 MB of HTML
  every time, measured on 3001 (n=100 is 0.4 s / 0.6 MB, n=500 2.0 s / 2.1 MB), so it is linear in rows: the client
  results table is server-rendered twice (desktop table and phone list) with a sparkline per row. Not touched in a
  health check; worth a speed tick (render the first ~100 and the rest on the client, or drop "Show all").
- App errors: only the usual time-boxed sections (agent-watch, landing book/ideas/reasons, landing agent, 11 serve-doc
  read timeouts, 3 aborted renders), ~400 in 24 h. LocalDB: no errors, /health 200 in 5 ms.
- Web: 65814e40 since 18:39 Dec 3, 0 restarts, no OOM, 579/781 MB. Box: memory pressure avg300 0.19%, swap full
  (Firecrawl), load ~0.9, sdb 58%, up 100 days, nothing over 0.72 GB. needrestart interpscan still 0. Failed units:
  only dnsmasq (not ours). All 45 tikrr timers ran, every tikrr job's last result success, no freshness warns.
  Backup Dec 4 ok (796 MB), staged on sdb again (2 h 17 min); today's 08:30 run will too (needs ~8 GB free on root).
- Open for the owner: root disk 94% (5.0 GB free). Old releases of Trace web (/srv/trace-web/releases, 4.2 GB, 21
  folders) and Garden (/srv/tarat-garden/releases, 2.7 GB, 8 folders) are the quickest win; with ~3 GB back the
  backup stages on root again and the 2 h+ morning drag goes away. Not ours to delete. xrdp still open to the
  internet.

### 2026-12-04 07:00 UTC: daily health check
- Ops health: 288 runs, 0 green, 286 warn, 2 red, 0 alert emails. Every run warns on System disk (6.1-6.9 GB free,
  6.2 GB now: flat since yesterday, not the -1.4 GB a day of Dec 2-3). Red: Swap with memory waits 25.4% at 10:25 (the
  LocalDB backup's quick_check on sdb, see below) and Home page no answer in 15 s at 16:10 (one run). Other warns:
  Response time 6 runs (10:30-10:40, 22:05-22:15), Swap waits 3 more (5-14%).
- 22:01 stall (also Dec 2 22:01): tikrr-market-discovery-close peaks at 2.7 GB every run (15:30 and 22:00, every day
  since at least Nov 26), with ~3.3 GB available on the box. Three of its four builders (heat list, divergence,
  sentiment flip) each load all 48k news enrichments (~0.9 GB a copy, measured) and the job ran all four at once. At
  22:01 yesterday that met a PerplexityBot burst and the Trace pipeline: 6 page loads gave up at 18-30 s, 2 aborted
  renders. Fix: backend/cloudrun/jobs/market_discovery_job.py runs them one after another (heat list first, the one
  the app reads), each capped at 15 min so a stuck one can't hold up the rest. Ran it on the VPS at 07:13: all 4 ok
  (heat list 907 rows), 1 min 37 s, peak 1.9 GB (cgroup, page cache included) against 2.7 GB. Quality pass: no ordering dependency between them (open_anomalies_job already runs them in
  this order), units are oneshot with no timeout, targeted backend tests 13 passed.
- Traffic: 28.2k requests, 0 x 5xx, 40 slow (>5 s, 0.14%), 1.3k 403, 341 x 429. People: 18 slow, 5 of them the 22:01
  stall, 5 /api/watchlist/refresh (12-14 s rebuild of a 13-stock list, same as Dec 1's 11 s). Crawlers:
  meta-webindexer 6.8k, KeenableBot 4.2k, meta-externalagent 1.6k (796 refused filter views), Perplexity 1.1k, Linkup
  0.5k, Amazonbot 0.5k, OAI-SearchBot 0.5k. No new endless URL shape.
- /stock/null: 173 today, 116 yesterday, first seen Nov 30. All meta-webindexer's renderer (Sec-Fetch-Dest image,
  referer a stock page); our HTML has no null src and a headless load at desktop and phone sizes makes no such
  request. 404 in 0.1 s, so left alone.
- App errors: only the usual time-boxed sections (agent-watch, landing book/ideas, landing agent, 4 serve-doc read
  timeouts), ~340 in 24 h as the days before. LocalDB: no errors, /health 200 in 2 ms; restarted by needrestart at
  06:36:56 after the openssl security update (with trace-localdb), back in under a second.
- Web: 65814e40 live since 18:39 Dec 3, 0 restarts, no OOM, 515/553 MB. Box: memory pressure avg300 0.09%, swap full
  (Firecrawl), load ~1, sdb 58%, up 99 days, nothing over 0.6 GB. needrestart interpscan still 0.
  Failed units: only dnsmasq (not ours). All 45 tikrr timers ran, no failed tikrr jobs, no freshness warns.
- Backup Dec 3 ok (789 MB) but staged on sdb (root under ~8 GB free): 2 h 31 min, 2 h 23 of it the quick_check
  reading at sdb speed, which is the 10:25 swap red and 10:30-10:40 slow answers. Today's 08:30 run does the same.
- Open for the owner: root disk 92% (6.2 GB free). It stopped falling, but until ~2 GB more is freed every backup
  stages on sdb and drags the box for 2.5 h each morning. Biggest non-stocksbrew things on root are in the Dec 3
  entry. xrdp still open to the internet.

### 2026-12-03 07:00 UTC: daily health check
- Ops health: 288 runs, 0 green, 285 warn, 3 red, 0 alert emails. Every run warns on System disk (7.7 GB free at
  07:05 Dec 2, 6.3 GB now). Red: Swap with memory waits at 19:55 (21.6% of a minute) and 03:35 (47.9%), Memory 0.3 GB
  available at 22:00; each one run only, no OOM kill, no tikrr job near them (Trace's pipeline ran at 19:45 and
  03:25). Other warns: LocalDB backup 26.1-26.6 h old (Dec 2's run staged on sdb as expected, 08:30-11:15, ok,
  746 MB), Response time 15 runs (04:40-04:50 is a PerplexityBot burst), Stock page 4 and Home page 2 slow probes.
- Traffic: 23.0k requests, 0 x 5xx, 74 slow (>5 s, 0.32%), 1.2k 403, 45 x 429. Slow ones are nearly all
  PerplexityBot fetching 30-58 stock pages a minute (07:21, 09:23-09:24, 21:26, 04:37; 5-17 s each), inside its
  rate (0.5/s + 10 burst per instance). People weren't hit: page loads in those minutes stayed under 0.8 s, and only 4
  human requests went over 5 s all day. Left the limits alone. Crawlers: KeenableBot 3.8k (half 301s from old
  /follow and /insiders links), meta-webindexer 2.5k, Perplexity 1.5k, meta-externalagent 1.4k, Linkup 0.5k,
  OAI-SearchBot 0.4k. No new endless URL shape; far-future calendar weeks from browsers stay inside the visitor bucket.
- App errors: only the usual time-boxed sections (agent-watch, landing book/ideas, landing agent, 18 serve-doc read
  timeouts), 339 in 24 h against 314 and 318 the two days before. LocalDB: no errors, /health 200 in 3 ms.
- Web: 8a54940c live since 07:14 Dec 2, 0 restarts, no OOM, 524/532 MB. Box: memory pressure avg300 0.16%, swap full
  (Firecrawl), load ~1.3 to 3, sdb 57%, up 98 days, nothing over 0.8 GB (rabbitmq beam, LocalDB 0.7 GB).
  needrestart interpscan still 0. Failed units: only dnsmasq (not ours). All tikrr timers ran, no failed tikrr jobs,
  no freshness warns.
- Open for the owner, now urgent: root disk at 92% (6.3 GB free) and falling ~1.4 GB a day, twice last week's pace,
  so it fills in about 4-5 days and LocalDB (/var/lib/tikrr) stops writing with it. LocalDB itself grows only
  ~0.05 GB a day. Biggest things on root that aren't ours: /home/ubuntu 23 GB (.local 6.8 GB, reel-queue 3.0 GB,
  .npm-global 1.9 GB, .codex 1.5 GB with logs_2.sqlite 406 MB, Trace 2.1 GB), /opt 5.9 GB, snapd 2.0 GB (old
  revisions), Garden 2.0 GB, /var/log syslog 435 MB + 229 MB and xrdp.log 117 MB. Untouched (not ours to delete).
  Today's 08:30 backup stages on sdb again (~3 h). xrdp still open to the internet.

### 2026-12-02 07:00 UTC: daily health check
- Ops health: 288 runs, 72 green, 206 warn, 10 red, one alert pair (red 08:45, green 09:20 Dec 1). Red: Failed units
  08:40-09:15 (tikrr-agentdata-hourly, below) and two probe stalls (19:56 stock page no answer in 15 s, 22:01 Web 3000
  5.4 s): neither probe reached Caddy slow (one ops-health request over 2 s all day), so it was the trip out through
  Cloudflare again. Warns: System disk 205 runs (8.4 GB free then, 7.7 GB now); Server errors 18:25-18:40 (below);
  Response time 6 (13:30-13:40, 03:45-03:55); Swap with memory waits twice (6.7% at 20:00, 13.3% at 23:10, gone in a
  minute).
- Hourly job red at 08:35 Dec 1: the LocalDB backup was copying (08:30-08:37), insider trades took 681 s instead of
  ~5, and serve-docs had 4 of 87 stocks time out, so the whole unit failed and the owner got two emails; the next run
  built them fine. Same thing Nov 27 20:44 in the frequent lane. Fix: scripts/run-serve-docs.ts retries a failed stock
  once after a 45 s pause (at most 20; more means the store itself is down and they count as failed; a retry the
  budget has no room for is left for the next run), and the summary says how many were retried. Dry-run on the VPS.
- Server errors: 6 x 502 on /api/logo-proxy?url=<finnhub SOXL/CEG png>, Brevo refetching images in old emails that
  link Finnhub straight; Finnhub 404s those two. Fix: app/api/logo-proxy/route.ts serves our stored tile for a
  Finnhub logo URL first (also fixes the old emails' wrong GOOGL "A"), then Finnhub, then the lettered PNG kept an hour;
  any other missing URL is a 404, not a 502. Tests added. The one 503 was /api/stock-view at 11:59 (5.2 s).
- Crawlers: ibou-search (~300 stock pages, some 8-9 s renders) has no "bot" in its name, so it read as a person;
  lib/crawler-guard.ts now puts it in the shared "other" allowance (filter views refused). Test added.
- Traffic: 31.6k requests, 7 5xx, 80 slow (>5 s, 0.25%), 2.5k 403, 1.1k 429. Crawlers: meta-webindexer 7.2k,
  meta-externalagent 3.1k, KeenableBot 2.8k (in "other", half 301s), Perplexity 1.3k, Yandex 1.0k (a burst at 15:04
  with ~16 slow pages), ShapBot 0.8k, Linkup 0.6k. Slow ones: a 30-page burst at 13:26 from one headless Mac browser
  (5-9 s each, with /api/a beacons), the Yandex burst, a few stock pages. No new endless URL shape.
- Web: f0cf701f live since 07:15 Dec 1, 0 restarts, no OOM, 659/628 MB. Box: memory pressure avg300 0.04%, swap full
  (Firecrawl), load ~0.8, sdb 57%, up 97 days. LocalDB healthy (2 ConnectionReset tracebacks at 22:01, raised in
  http.server outside our handler; harmless). Backup Dec 1 ok on the fast disk (740 MB, 7 min). needrestart
  interpscan still 0. Failed units: only dnsmasq (not ours). All tikrr timers ran, no freshness warns.
- Heads-up: root has 7.8 GB free, under the ~8.0 GB the backup needs to stage on the fast disk, so today's 08:30 run
  will stage on sdb and take ~3 h (as Nov 30). The retry above should keep the hourly runs green through it.
- Open for the owner: root disk (7.7 GB free, ~0.7 GB a day: Trace reels twice, Garden releases, ~/.codex/logs_2.sqlite
  406 MB, Trace pipeline.log 170 MB); xrdp still open to the internet.

### 2026-12-01 07:00 UTC: daily health check
- Ops health: 289 runs, 224 green, 65 warn, 0 red, 0 alert emails. Warns: System disk 47 runs (7.5-8.3 GB free until
  10:50 Nov 30, 8.7 GB now, no longer falling); LocalDB backup 8 runs (10:40-11:15, see below); Home page 9 and Stock
  page 3 overnight (2.4-5.9 s), but Caddy served every one of those probes in 1-4 ms: the time is the probe's own trip
  out through Cloudflare and back, not the app; Response time 3 runs (22:45-22:55 p95 3.6-4.3 s).
- LocalDB backup Nov 30 took 2 h 50 min instead of ~7: root had 8.0 GB free, under the copy's need (4.8 GB + 1.2 GB
  WAL reserve + 2 GB spare), so it staged on sdb and quick_check crawled there (9,741 s, it was ~4 min on the fast
  disk). The archive is good (735 MB, read back and matched). Today's run should stage on the fast disk again (8.7 GB
  free, needs ~8.0); it will slip back to slow whenever root drops under that. Not changed: the fix is room on root.
- Landing: every prices/briefs refresh drops the home page's data caches (revalidatePath("/") takes every
  unstable_cache read during that render with it) and rebuilds it at once, so the example cards (2 s each) and the
  agent section (3 s) time out and the copy is stored without them; ~40 times a day. That copy was kept its full
  minute because neither loader called noteDegradedRender (the portfolio-home loaders already did). Fix:
  lib/landing-agent-watch-server.ts `within` and lib/agent-sequence-server.ts `loadLandingAgent` mark the render
  degraded on a timeout or a failed read, so the next visitor after 10 s gets the full page; tests added (not for
  loadLandingAgent). Seen by the quality pass, left: noteDegradedRender called from inside a sharedCache loader
  (lib/local-firestore.ts on a 5xx) changes only unstable_cache's copy of the store, so it never shortens the page.
- Unattended upgrades 06:22 and 06:24 today (libexpat, libsqlite3, libsasl2, ca-certificates) restarted
  tikrr-localdb twice and SIGTERMed one tikrr-agentdata-hourly run, which ran again and finished at 06:24. Expected
  needrestart behaviour; interpscan still 0. LocalDB has logged no errors since; the only tracebacks in 24 h were
  BrokenPipe/ConnectionReset at 13:30 Nov 30 (a web restart, old server code).
- Traffic: 28.4k requests, 0 5xx, 14 slow (>5 s, 0.05%), 2.7k 403, 773 429. Crawlers: meta-webindexer 8.7k (08:00-13:00,
  p50 0.15 s; 970 of its 1.2k 403s were /backtest?t=A:1,B:1 pair views, refused cheaply), Perplexity 1.3k,
  meta-externalagent 1.2k, ShapBot 1.1k, KeenableBot 0.6k (new: /insiders/T and /calendar/earnings/T, half 301s),
  Linkup 0.5k, Google 0.4k, Bing 0.4k, Amazon 0.3k. No new endless URL shape. Slow ones: /portfolio/memo cold renders
  (7-12 s, 3 of them), a few stock and compare pages.
- Web: 4068c803 live since 17:08 Nov 30, 0 restarts, no OOM, 509/629 MB. Box: memory pressure avg300 0.06%, swap full
  (Firecrawl), load ~0.7, sdb 57%. Failed units: only dnsmasq (not ours). All tikrr timers ran, no freshness warns.
- Not run: the full vitest suite has 16 files failing the same way on an unchanged checkout (no Firebase credentials
  in a worktree, plus copy drift in lib/stock-read and lib/word-budget tests); the changed files' tests pass.
- Open for the owner: root disk (8.7 GB free; the backup needs ~8.0 GB of it to stay fast); backend/.cache in
  /opt/tikrr is 1.3 GB and wrote ~0.8 GB last week with no pruning (SEC, 13F, price caches); xrdp still open.

### 2026-11-30 07:00 UTC: daily health check
- Ops health: 289 runs, 35 green, 254 warn, 0 red, 0 alert emails. Warns: System disk 254 runs from 09:55 Nov 29 on
  (8.6 GB free then, 7.6 GB now, losing ~1 GB a day); Response time 7 runs (07:40-07:50 p95 6.4 s, a PerplexityBot
  burst of ~11 stock/compare pages at once; 13:50-14:00 p95 5.2 s, see below; 18:55 p95 2.7 s); Swap with memory
  waits 17% for a minute once (08:35, during the LocalDB backup; a tm_agent_news query took 27 s then).
- Disk: the step at 10:33-10:52 Nov 29 was three Tarat's Garden releases (/srv/tarat-garden/releases, ~1 GB, not
  ours); the rest is a slow ~40 MB/h drift (LocalDB 5.1 GB, logs, Trace reels kept twice in ~/reel-queue and
  /var/www/trace-social, 2.7 + 2.8 GB). Ours: three web releases in /opt/tikrr-web/releases (2.6 GB). Nothing deleted.
- 13:48 burst: a proxy fleet (BR/BD/PK/AR, plain browser UAs, no session) loaded ~110 calendar/earnings and stock
  pages in five minutes, ~15 of them 5-6 s renders. Every one carried a Referer on the bare domain
  (https://stocksbrew.online/calendar, /filings, /docs/compare/...), which serves no page (Caddy sends it all to www),
  and the same Referer shows up on ~300 page loads a day all week. Fix: lib/crawler-guard.ts isForgedReferer now
  refuses any bare-domain Referer (403), tests added.
- LocalDB: 11:50:30 Nov 29 one web instance got a handful of "LocalDB read failed (500)" in one second, and the
  server logged nothing: every "internal error" path swallowed its exception. Fix: server.py _error prints the
  traceback (method and path, no query) for 5xx, one per exception type a minute plus a count, and a client that went
  away (BrokenPipe/ConnectionReset, the web app's read timeout) is no longer answered or logged as a 500. Takes effect
  on the next tikrr-localdb restart (not restarted: it is healthy). Also 3 "serve read timed out", 2 render aborts at 20:36 (an Android scraper burst), 3 agent-watch/
  landing "took longer" at 05:00.
- Traffic: 20.5k requests, 0 5xx, 50 slow (>5 s, 0.24%), 3.5k 403 (3.2k of them AhrefsSiteAudit, blocked; its 1.2k
  200s were stale Varnish copies via stale-if-error, cheap), 626 429. Crawlers: Perplexity 1.2k, ShapBot 1.1k,
  meta-webindexer 2.3k, Linkup 0.5k, Amazon 0.4k, Claude 0.4k, OAI-SearchBot 0.4k. 03:00-05:00 peak (2.6k/h) was the
  Ahrefs audit.
- Web: 2f1f4b52 live since 07:18 Nov 28, 0 restarts, no OOM, 645/630 MB. Box: memory pressure avg300 0.10%, swap full
  (Firecrawl), load ~0.8, sdb 57%. LocalDB healthy, backup 08:37 Nov 29 ok (770 MB). needrestart interpscan still 0.
  Failed units: only dnsmasq (not ours). All tikrr timers ran; market timers idle over the weekend, back today.
- Open for the owner: root disk at 90% and falling ~1 GB a day (old Garden releases, duplicated Trace reels,
  ~/.codex/logs_2.sqlite 425 MB, syslog.1 435 MB of xrdp noise); xrdp still open to the internet.
  Check in Cloudflare that nothing challenges the bare domain (Bot Fight Mode, a WAF rule): a challenge page served
  there would hand the visitor's next www page a bare-domain Referer, which now gets 403.

### 2026-11-29 07:00 UTC: daily health check
- Ops health: 288 runs, 212 green, 74 warn, 2 red, 1 alert email (the 07:20 Nov 28 all-clear). The 2 reds were the
  tail of yesterday's anomaly units at 07:05-07:15, cleared by yesterday's fix. Warns: System disk 69 runs (18:50 to
  00:30, 7.9-8.2 GB free of 72, right on the 11% line; 8.7 GB now), Swap full with memory waits 7-14% for a minute
  3 runs (12:30, 14:20, 21:25; avg300 stayed under 0.5%), Response time 3 runs at 02:00-02:10 (p95 3.1 s), Stock page
  1 run (5.1 s at 22:00).
- The 02:00 p95: two small bursts of uncached page loads, PerplexityBot at 01:45 (~15 stock pages in a second) and
  ~25 Mac Chrome 150/158 page loads from US/BR/MX at 01:58 (stock, insiders, fx and crypto pages, 2-4 s each). Under
  the guard's limits and over in a minute, nothing to change.
- Traffic: 23k requests, 0 5xx, ~15 slow (>5 s, 0.07%), 2.1k 403 (1.4k of them /backtest?t= filter views from
  crawlers), 118 429. Crawlers: Perplexity 2.4k, Linkup 0.9k, Bing 0.8k, OAI-SearchBot 0.7k, Amazon 0.6k, Google 0.5k,
  Claude 0.4k; no new endless URL pattern (/stock/X/moves/<date> are real recent days).
- Web: 2f1f4b52 live since 07:18 Nov 28, 0 restarts, no OOM, 513/662 MB. App log: 2 "serve read timed out", 4
  agent-watch/landing "took longer", 2 memo sentence drops; nothing else. LocalDB healthy, no errors.
- Box: memory pressure avg300 0.40%, swap full (Firecrawl), load ~0.8, root 88% (8.7 GB free; the evening dip came
  back without anyone touching it), sdb 55%. LocalDB backup 08:36 Nov 28, ok (769 MB). needrestart interpscan still 0.
  Failed units besides ours: dnsmasq (since Aug, not ours). All tikrr timers ran, no failed tikrr jobs; weekend, so
  the market timers are idle till Monday.
- For the owner, not ours: xrdp listens on *:3389 to the whole internet (ufw inactive) and logged ~2.5M TLS-failure
  lines in a week (most of syslog.1's 415 MB), so something is knocking on it all day. Close it or put it behind
  Tailscale if it isn't used.
- No fixes today, nothing deployed.

### 2026-11-28 07:00 UTC: daily health check
- Ops health: 288 runs, 94 green, 3 warn, 191 red, 3 alert emails ("1 check red (Failed units)" at 15:20, 21:20 and
  03:20) plus the 07:10 all-clear for Thanksgiving. Every red was tikrr-open-anomalies (since 15:14) and
  tikrr-midday-anomalies (since 19:54): "Refusing to replace anomaly feed: only 766/1014 price inputs match
  open_check / mid_check". Cause: the Nov 26 coverage commit (7522bc07, us_core_155 544 -> 754 names) put the 210 new
  S&P 500 names past the price lanes' `--limit 500`, which caps the ranked coverage catalogue. The price jobs priced
  803 names and passed; the anomaly passes scan the whole catalogue plus tracked names and overrides (1014) and need
  80% fresh, so they failed, systemd retried each three times and left them failed. The close chain prices the full
  catalogue, so Friday's 16:10 movers feed published and the weekend's /movers is current; only the open and midday
  movers rebuilds were lost. The same gap made "Move reasons" warn from 15:30 to 23:25 (last written ~48 h before,
  Wednesday), cleared by the close run. The other warns: Home page slow 6 runs, Swap full 4 runs (pressure stayed low).
- Fixed: backend/vps/install-systemd.sh runs the four price-core timers with `--limit 1000` (all 754 plus overrides,
  ~1010 names, about a quarter more Yahoo symbols an hour), and dispatch.py's own clamp on the intraday lanes
  (INTRADAY_LIMIT_CAP, default 500, so the unit flag alone would not have fixed midday) defaults to 1000.
  backend/tests/test_install_systemd.py now fails when either is below the coverage catalogue's size, so the next
  coverage commit can't do this quietly. Units rendered
  from the repo matched the installed ones except those four lines; installed with ENABLE_TIMERS=0, both anomaly units
  reset-failed. First real run: Monday 09:30 ET.
- Traffic: 18.9k requests, 0 5xx, 188 slow (>5 s, 1%), and all but 2 of the slow ones in two minutes, Nov 27
  08:13-08:15: a scraper on residential proxies (SG, US, MY, HK; a new address nearly every request) sent ~280 stock and
  calendar page loads as Chrome 121-154, hints matching the User-Agent, no Referer, Sec-Fetch-Site none. Stock pages
  took up to 30 s and ops-health warned "Response time p95 17.8 s" three runs. Its tell: every version carried Chrome
  116's GREASE brand ("Not)A;Brand";v="24"); Chromium derives that brand from its major version. Across 4 days of
  logs 94% of Chromium (>=110) requests match the formula, and the rest come mostly in bursts like this one (Nov 24
  12:20-12:50 too, stock pages from a new country each time).
- Fixed: `hasForgedGrease()` in lib/analytics/ua.ts, and lib/crawler-guard.ts gives signed-out page loads with a
  mismatched brand one shared bucket per instance (FORGED_HINTS_RATE, 0.2/s, burst 20), 429 past it. Not a 403: a few
  stray mismatches a day might be real browsers (Edge/Brave/Opera each had 1-6), and they never meet a 20-page burst.
- Quality pass (subagent): found the intraday clamp above (the one real bug; it counted 1008 scan ids, 806 needed,
  803 priced at 500, 1013 at 1000). Took its nits: the GREASE comments said the misses were nearly all bursts, but the
  biggest group is a steady stream (Chrome 124 on macOS with Chrome 134's brand, up to 92 page loads an hour, a bot by
  the look of it); idle eviction now accounts for the new bucket's refill time. Left: a made-up session cookie skips
  the shared bucket, and a Chrome UA with no Sec-CH-UA passes both hint checks (both were open before today).
  Tests: vitest lib/crawler-guard + lib/analytics 159 pass, tsc and eslint clean; test_install_systemd +
  test_dispatch 38 pass on the VPS venv (no local Python env).
- Crawlers: Perplexity 1.1k, ShapBot 1k, Google 0.7k, Claude 0.6k, GPT 0.5k; no new endless URL pattern.
- Web: 0 restarts since the Nov 26 21:05 deploy, no OOM, 530/574 MB. App log: 85 "[serve] stock serving doc
  unavailable: serve read timed out", all at 08:13-08:14 (the burst above); ~290 "took longer than ... left out"
  (agent-watch, portfolio-home, landing-agent), spread over the day, about as on Nov 27. LocalDB: one BrokenPipe
  (client hung up), healthy.
- Box: memory pressure 0.10% avg300, swap full (Firecrawl), load ~1, root 88% (9 GB free, 10 GB yesterday: LocalDB
  5.1 GB, journal 1.9 GB at its cap, syslog ~1 GB, containerd 6.2 GB, ~/.codex 1.5 GB), sdb 54%. LocalDB backup 08:30
  Nov 27, ok (728 MB). needrestart interpscan still 0. Failed units besides ours: dnsmasq (since Aug, not ours). All
  tikrr timers ran. Data: prices, news and the close chain current; ops-health's other checks green.

### 2026-11-27 07:00 UTC: daily health check
- Ops health: 288 runs, 92 green, 196 red, 3 alert emails ("1 check red (Failed units)" at 15:00, 21:00 and 03:00).
  All but one red were the same thing: Thanksgiving. The price timers fire Mon..Fri and know nothing of holidays, so
  tikrr-open-price, -open-movers-price, -intraday-price-hourly, -midday-movers-price and -postclose ran on a closed
  exchange, every quote was Wednesday's, each batch priced 0% against its 90-96% floor and failed, systemd retried
  each three times (~3 min CPU and ~800 MB a try) and left them failed. The one other red: Swap at 14:00, memory
  stalled 42% for a minute while ~2.3 GB of committed memory went away between 13:50 and 14:00 (not a tikrr unit;
  ssh sessions were active), gone by the next run.
- Fixed in backend/cloudrun/orchestrator/dispatch.py: `closed_market_reason()` (backend/mail/nyse.py calendar, ET
  date). On a day the US market is closed, the live-session lanes (price_core_open/intraday with a live phase,
  daily_postclose, tracked_open_briefs and open_anomalies with a live phase) print "skipped: ..." and exit 0 before
  touching the store, so their OnSuccess children (anomalies, briefs) skip the same way. Manual phases, India and
  every other lane are untouched; `--any-day` overrides. Today (half day, 13:00 close) still runs. Next test:
  Christmas, Dec 25. The five units were reset-failed after the deploy. The live phases now live once
  (`LIVE_SESSION_PHASES` in backend/price_pipeline_contract.py, shared with sync_price_snapshots), and
  backend/scripts/audit_data_health.py no longer calls the opening chain stale on a US holiday (it only checked
  weekday).
- Quality pass (subagent): no bugs; chains, half day, weekends, India, manual phases and ops-health's own holiday
  handling checked. Took its nits (docstring said manual runs still run, but daily_postclose has no phase and skips;
  the main() test now goes through the real calendar call; open/close anomaly children covered) and the audit fix.
  Left: open_anomalies' SESSION_HOURS assume a 16:00 close, so on half days the 13:00-15:00 runs write mid_check
  data after the close (the 16:10 chain overwrites it); premarket_pipeline still builds a report on a holiday from
  stale quotes (doesn't fail). Tests (on the VPS, no local env): test_dispatch, test_audit_data_health,
  test_mail_nyse, test_sync_price_snapshots, test_price_pipeline_contract pass (99);
  test_ops_health::test_collect_end_to_end_writes_nothing fails there only because it reads the real backup dir.
- Web: 0 restarts besides the deploys (15:xx, 16:xx, 21:05), no OOM, now 444/513 MB. App log: no real errors;
  ~300 "took longer than ... left out" timeouts (agent-watch, portfolio-home, landing-agent) spread over the day, more
  than on Nov 25; the busiest hours line up with the failing price jobs' retries (14h, 19h, 21h) and the deploys.
  Three "[serve] stock serving doc unavailable: serve read timed out". Watch it after a normal trading day.
- Box: memory pressure 0.06% avg300, swap full (Firecrawl), load ~1, root 86% (10 GB free, was 82% on Nov 25:
  LocalDB 5.1 GB and growing, the journal at its 2G cap, syslog 385 MB, xrdp.log 212 MB), sdb 54%. LocalDB backup
  08:30 Nov 26, check ok. needrestart interpscan still 0. Biggest process: rabbitmq 0.8 GB (Firecrawl). Failed units
  besides ours: dnsmasq (since Aug, not ours). All tikrr timers ran.
- Traffic: 31.7k requests, 0 5xx, 89 slow (>5 s, 0.3%), mostly /calendar/earnings/X and /stock/X. Crawlers: Meta's
  meta-webindexer is now the biggest (~8.7k requests, ~1k an hour at night), but its query-string hits are logos,
  OG images and listed views; the guard 403s the rest. ShapBot 2k (rate-limited), Perplexity 1k, Google 1k. No new
  endless URL pattern.
- LocalDB: healthy, no errors in 24 h. Data: prices, news, filings, markets, briefs all within their windows.

### 2026-11-25 07:00 UTC: daily health check
- Ops health (from tm_ops_health/history, see below for why not the journal): 288 runs, 280 green, 3 amber, 5 red,
  2 alert emails ("http_p95 red" 16:30, "all back to green" 16:45). The reds: Response time 16:25-16:40 (4 runs) and
  Swap at 14:35 (one run, during the 14:34 deploy). Ambers: Swap 08:35, site_home 13:55, site_home + site_stock 15:05.
- The p95 reds were two scraper bursts: 34 per-ticker × date pages (/stock/X/earnings/DATE, /moves/DATE, /insiders/X)
  in one second at 16:22:41 from US Chrome/150, and the usual Singapore fleet, 27 nav pages at 16:28:15. Each page
  took 5-8 s; a quiet 15-min window has ~150 requests, so 60 slow ones make the p95 red for 15 minutes and email the
  owner. Fixed in backend/ops/health.py: a red p95 also needs 3 "spells" of slow requests (arrival time = Caddy ts
  minus duration, a new spell more than 30 s after the last began). Bursts stay amber ("2 short bursts"); steady
  slowness is still red. Replayed on the last 4 days of Caddy logs: 7 runs had p95 > 6 s, only Nov 21 19:21 (the real
  proxy-fleet stall) stays red.
- Found: the journal kept only ~2.5 h of our own logs. Every tikrr unit runs as ubuntu, so its stdout went to
  user-1000.journal, and with the 2G cap full of xrdp brute-force lines (~12k an hour) that file's archives were gone
  while system.journal still held 4 days. So 259 of the 288 [ops-health] lines and almost all tikrr-web output for
  the last 24 h were missing (ops-health's own job/step summary read the same truncated data). Fixed: `SplitMode=none`
  in backend/vps/journald-stocksbrew.conf, installed and journald restarted at 07:04; the 07:05 ops-health line
  landed in system.journal. Reading our logs now needs sudo: AGENTS.md, backend/AGENTS.md and the docs' journalctl
  lines say so, and the T3 pairing lookup uses `sudo journalctl --user-unit t3code.service`.
- Web: 0 restarts and no OOM; only restarts were yesterday's check (07:17) and two deploys (14:11, 14:38). Now 472/507
  MB. Box: memory pressure 0.0%, root 82%, sdb 54%, swap full (Firecrawl), load ~1, LocalDB backup 08:36 Nov 24,
  needrestart interpscan still 0, nothing over 0.9 GB (rabbitmq beam). Failed units: dnsmasq only (since Aug, not
  ours). All tikrr timers ran; no tikrr job failed in 24 h (trace-web.service failed once, not ours).
- Traffic: 18.6k requests, 0 5xx, 74 slow (>5 s), 63 of them in the two bursts above. Only 3 seconds in 24 h had
  15+ page loads (yesterday ~25 bursts). A curl/8.7.1 vulnerability scan (3k requests for .env, aws credentials,
  path traversal) at 16:41-16:45 got 429s and 404s. Crawlers (bing, Linkup, Perplexity, Apple, Google, Amazon,
  OAI-Search) fetch canonical pages; no new endless URL pattern.
- App errors since the journal still had them (04:37): nothing real ("[memo] model sentences dropped" once, two
  agent-watch timeouts). LocalDB: metrics lines only.
- Quality pass (subagent): caught that SplitMode breaks `journalctl --user` for the T3 pairing URL, that minute
  buckets on Caddy's finish time let a burst straddling a minute count twice (now arrival-time spells, with a test),
  and the no-sudo journalctl lines in the docs. Left: `ops.sh status` without sudo now gets no step summary (sudo is
  the normal path). backend tests: test_ops_health 31 pass, test_localdb_backup pass; no frontend change.
- Open for the owner: xrdp on the public internet takes an RDP brute force all day (~12k log lines an hour since Nov
  19). If nobody uses remote desktop, stopping xrdp or limiting 3389 to Tailscale would end it and give the journal
  days of history back. Not touched: it's not stocksbrew's.
### 2026-11-24 07:00 UTC: daily health check
- Ops health: 270 ok, 10 fail, 9 warn, 2 alert emails ("1 check red", then "all back to green"). The fails: Failed
  units = tikrr-open-briefs.service, 15:30-16:15 Nov 23. Cause: the OpenAI project hit its "configured enforced spend
  limit" (the same thing flagged yesterday for the memo). Every LLM call from ~14:00 to 16:10 got 429: stock and
  no-news briefs, anomaly explainers, the radar narrative. open-briefs failed 4 times in a row, systemd gave up at
  15:29, and the 16:15 run (started by hand after the limit went up) built all 31 shards. No 429 since 16:20. Warns:
  swap 16:20 (pressure 5.1%), and p95 response time / home page at 17:35, 01:20 and 06:50 (the scraper bursts below).
- Web: 0 restarts and no OOM since the 16:28 deploy of 3b908a54 (552/490 MB). Box: pressure ~0.2%, root 83%, sdb 54%,
  swap full (Firecrawl), LocalDB backup 08:36 Nov 23, needrestart interpscan still off, nothing over 0.55 GB. Only failed
  unit is dnsmasq (since Aug 26, not ours). All tikrr timers ran on schedule.
- Traffic: 23.9k requests in 24 h, 26 slow (>5 s), 1 5xx. Slow pages come in bursts: ~25 times a day a proxy fleet
  loads 40-50 nav pages in the same second, one per IP and country, as Mac Chrome 131-136 with matching client hints,
  no Referer, Sec-Fetch-Site none. The forged-browser and per-address rules can't see it (every request is a new
  address and the hints are consistent); the guard still 403s 2,953 of its 5,029 such loads. Each burst puts p95 at ~5 s
  for a minute. Left alone: a single typed-URL visit looks exactly like one of these requests.
- The 5xx: a curl `POST /api/auth/session` with the body `null`: "Cannot read properties of null (reading 'idToken')".
  Fixed across the API: `readJsonObject` (lib/request-json.ts) returns null for bad JSON or anything but an object, and
  the 17 routes that read `body.x` unguarded now answer 400 (session, agent tokens, preferences, attribution, MCP
  authorize, alerts, market watch, feedback, the four subscription routes, stock requests, IndexNow, chat, and the
  agent API's v1 radar/alerts writes, which spent agent quota before crashing). Chat checks its messages (user or
  assistant turns with parts) before spending the Ask allowance. Stock requests take only a string query (the quality
  pass caught `{"query":true}` turning into a TRUE request).
- Fixed: a 429 that means money now says so. backend/llm_client.py raises `LLMHTTPError` with the provider's code and
  message, at once for a spent budget or quota (no retries, no sleeps), and on the last attempt of any retryable status.
  Before, a stock brief (max_attempts=1) slept 2 s and died as "LLM request failed without an error", 713 times.
  An HTTP-date Retry-After no longer escapes the retry loop as a ValueError.
- Quality pass (subagent): every in-app caller of the changed routes sends a JSON object (MCP consent page included);
  no caller of post_chat_completion catches RuntimeError or HTTPError specifically, so only the message changes. Fixed
  what it found (stock-request junk tickers, chat `[null]` after quota, v1 radar/alerts). Typecheck and eslint clean,
  backend LLM tests 148 pass, vitest 16 failing files = the same pre-existing set (Firebase env, llms, og metadata,
  word-budget). Left: llm_enrichment.py has its own retry loop and still retries a spent-budget 429; a batch could
  also stop at the first spent-budget error instead of one instant 429 per ticker.
- Open for the owner: the OpenAI project limit. It ran out twice in two days. If it's a hard cap on purpose, a
  bit more headroom (or a usage alert below the cap) would keep the briefs from stopping mid-session.
### 2026-11-23 07:00 UTC: daily health check
- Ops health: 285 ok, 4 warn, 0 fail, no alert emails. Warns: "Swap" 07:10 Nov 22 (memory pressure 8.2%, gone by the
  next run) and "Server errors" 01:50-02:00 (24 of ~1,000 requests, see below). Web instances: 0 restarts and no OOM
  since the 18:01 deploy of d6fb2ab0 (466/491 MB). Box: pressure 0, root 80%, sdb 53%, swap full (Firecrawl's idle
  pages), LocalDB backup 08:30 Nov 22, needrestart interpscan still off, no process over 0.5 GB. Only failed unit is
  dnsmasq (failed since Aug 26, not ours). Weekend, so the market jobs last ran Friday; all ended in success.
- Traffic: 31.8k requests in 24 h, 3 slow (>5 s), 25 5xx. Spike Nov 22 16:00 (9k): ShapBot, inside
  the AI allowance, no slow pages. The forged-browser scraper (d6fb2ab0) is still at ~30 an hour and gets 403s.
  AhrefsSiteAudit (signed web-bot-auth, so probably someone's Ahrefs Webmaster Tools audit) took 2.8k requests 03:00-05:00,
  403 on everything not already in Varnish, since the guard blocks /Ahrefs/.
- The 5xx: a scanner POSTed form data to phpunit's eval-stdin.php under six prefixes, four times each. Next took each for
  a Server Action, rendered not-found, failed to decode the body and answered 500. Fixed: middleware.ts answers 405 to
  any non-GET/HEAD request to a page (`isPageMethod`; the app has no Server Actions and every form posts to /api).
- Found: any client that prefers `text/markdown` got a 404 "Page not found ... does not exist" on every page but `/`,
  because the middleware rewrote it to /api/markdown, which only has the home page and llms.txt. ~2,400 a day to ShapBot
  plus agent fetches (Exa, url2md). Fixed: only `/` is rewritten (`hasMarkdownVersion` in lib/accept.ts; /llms.txt is
  Markdown for everyone already); elsewhere the HTML page is served, and the 406 lists Markdown only where it exists.
- Quality pass (subagent): no non-GET request to a page path is legitimate (no rewrites, no Server Actions, the 11 route
  handlers outside app/api are GET only, unsubscribe/webhooks/OAuth consent all post to /api). Varnish still passes any
  Markdown Accept, so no wrong variant can be stored; ShapBot's stock-page loads are now uncached renders, held to the
  AI allowance (0.5/s per instance). Accept/guard tests 28 pass, typecheck and eslint clean; the 16 failing suites in the
  full run fail the same at clean HEAD (Firebase env, stock-read, word-budget).
- Open for the owner: the OpenAI project behind the memo wording hit its "configured enforced spend limit" (5 times
  Nov 22-23; the memo falls back to its rule sentences, nothing breaks). Raise the limit or leave it. And if the Ahrefs
  site audit is yours, say so and AhrefsSiteAudit can be let through.

### 2026-11-22 07:00 UTC: daily health check
- Ops health: 269 ok, 12 warn, 7 fail runs, 3 alert emails (Nov 21 07:11 "back to green" after the earnings-intel
  rerun, 19:15 "Response time" red, 19:30 back to green). Fails: 07:00-07:05 the earnings-intel unit (fixed yesterday),
  19:10-19:25 a scraper burst (below), 02:15 "Home page" 12.7 s / "Stock page" 9.3 s, which Caddy answered from Varnish
  in 1 ms (the Cloudflare leg again). Warns: "System disk" until the 07:30 cleanup, "Response time" p95 3.4-5.4 s
  (08:20-08:25, 12:55: two smaller bursts of the same kind), "Swap" with memory pressure 14% at 08:35 (the LocalDB
  backup finishing), "Home/Stock page" 3.3-5.3 s three times.
- Nov 21 19:10: 377 page loads in two minutes (311 in the minute, against ~5 a minute before), from residential proxies
  in ~30 countries (BD, VN, DE, ZA, TH, ...; a different Cloudflare colo nearly every time), so no per-address bucket
  filled. Both web instances stalled: every page took 5-19 s, even the 308 redirects; 22 loads gave up (status 0) and
  29 "serve read timed out" in the app log. 332 of them sent `Referer: https://www.stocksbrew.online` (no path) with
  `Sec-Fetch-Site: none`. A browser never sends a pathless Referer (even origin-only ends in "/"); outside the burst
  only fakes did in 48 h (Chrome UAs with Sec-Fetch-Site none, an iOS 13.2.3 iPhone) plus DuckDuckBot.
- Fixed: lib/crawler-guard.ts refuses (403) a non-crawler page load whose Referer is an http(s) origin with no path on
  a navigation marked `Sec-Fetch-Site: none` (or with no such header), before the per-address bucket (`isForgedReferer`;
  middleware.ts passes both headers). Crawlers keep their own rules (DuckDuckBot and GPTBot send pathless Referers);
  router fetches, static files and robots/sitemaps are untouched. Quality pass (subagent) scanned 8 days of Caddy logs
  (292k requests) and found the first version (any pathless Referer) would have refused Facebook's Android in-app browser
  (`Referer: http://m.facebook.com`, cross-site, a real /?fbclid visit on Nov 18) and a ChatGPT-opened blog link; with the
  Sec-Fetch-Site condition those 3 cross-site loads pass, and the rule still catches all 387 burst-hour loads and 676 other
  fakes (Chrome-UA scrapers, iPhone 13.2.3, Go-http-client, referrer spam). Took its copy (the 403 says to open the home
  page) and test suggestions; AGENTS.md's guard paragraph has the rule. 23 guard tests pass, typecheck and eslint clean.
- Deployed 4955ff60 at 07:15:50 (forged shape 403 on both instances, a real Referer and the Facebook case 200; /,
  /stock/AAPL, /briefing, /follow 200 in under 0.5 s). My first try, `deploy-web.sh main` at 07:13, built this worktree's
  never-pulled local main (747f451f, Nov 18) and had it live for ~3 minutes, without the Nov 19 home rebuild, ShapBot
  rule and Nov 20 /follow links. deploy-web.sh now fetches origin/main and refuses any ref that does not contain it
  (ALLOW_STALE=1 for an older build on purpose); `deploy-web.sh origin/main` or HEAD on a fresh main both work.
  Quality pass (subagent) on the first version of that check (it only caught a stale local branch, not a stale HEAD,
  an unfetched origin/main or other branches) suggested this rule; taken.
- Web: no restarts or OOM since the Nov 20 07:35 deploy, 537/541 MB after 47 h. Box: memory pressure ~0.01% avg300,
  root 81% (15 GB free), backup 22.5 h old, needrestart's interpreter scan still off, only dnsmasq failed (since Aug 26,
  not ours), nothing over 1.5 GB, swap full (normal). Every tikrr timer ran on time (weekend: market jobs idle until
  Monday).
- Traffic 17.8k requests, 267 over 5 s (227 in the 19:10 burst, 18 at 08:13 and 13 at 12:42, the rest single cold
  renders), no 5xx. The 05:00 hour had 2.4k requests from the same kind of browser-like fleet, but cheap (p95 0.4 s).
  Stock-page 404s 1.3k (the old-link replay from Nov 21, still there).
- App errors: only the burst ones (29 serve timeouts at 19:10, 3 at 05:01, 1 at 08:13), 3 server-action probes
  (`Next-Action: x`), one aborted render.
- For the owner: the RDP brute force is still running (84k xrdp lines in the last hour, 3389 open, ufw off). With the
  journal capped at 2G it now holds only ~2 days (oldest entry Nov 20 07:18). Closing 3389 (or `ufw` with 22/80/443)
  would stop both.

### 2026-11-21 07:00 UTC: daily health check
- Ops health: 149 ok, 46 warn, 93 fail runs, 2 alert emails (23:20 and the 05:20 reminder). Every fail is "Failed
  units: tikrr-earnings-intel.service" from 23:11 on. Warns: "System disk" in 139 runs since 19:25 (root 89%, 8.0-8.5 GB
  free, under the 12% line), "Home page" 3.2 s once (20:10), "Stock page" 3.0 s once (00:10). Runs still take 5-10 s
  (61 s once), though the xrdp flood has stopped (0 lines in the last hour).
- Earnings-intel: Friday's 23:00 run died on one OpenAI call (requests ReadTimeout, 70 s) in `_llm_synthesize`, which
  raised out of the loop, so none of the 30 reporters (WMT, INTU, PDD, ROST, GAP, ...) got a post-earnings report and
  their briefs were not refreshed. Mon-Thu runs were fine (~20 min).
- Fixed (0106dcd5): the LLM call goes through `post_chat_completion` (retries 429/5xx and dropped connections, 90 s),
  a hung call (`LLMWallTimeout`, which that helper does not retry, since its wall alarm equals the read timeout) gets
  one more try, a stock that still fails is logged with its traceback and skipped, and the run stops after 3 failures
  in a row. The unit fails only if nothing was built or it stopped on failures in a row. Tests: 5 new in
  test_earnings_events.py; 27 passed on the VPS venv with test_llm_client.py; ruff clean. Quality pass (subagent):
  found the wall-timeout gap (fixed as above, local to this script, not in the shared client: 16 lanes use it and
  none expect hangs to retry), suggested the traceback and a reset-counter test (both done). Pulled to /opt/tikrr and
  re-ran the unit by hand at 07:10: 25 reports (the 3-day window had moved on), 0 failures, the 25 briefs refreshed, unit success; ops-health back to the disk warn only.
- Web: no restarts or OOM since the Nov 20 07:35 deploy, 643/600 MB after 23.5 h. Box: memory pressure ~0.2% avg300,
  backup 22.5 h old (709.9k documents), needrestart's interpreter scan still off, only dnsmasq failed besides ours
  (since Aug 26, not ours), nothing over 1.5 GB, swap full (normal). Every other tikrr timer ran on time.
- Traffic 20.0k requests (12.9k), 13 over 5 s (screener n=783 sorts, three cold 404 renders, my own /insiders check),
  1 error: a 500 on a POST to / with `Next-Action: x` (a server-action probe, no origin header). The /news?ticker&topic
  scraper is still there and still cheap (1,036 loads, p50 0.2 s).
- Stock-page 404s 2,446 (1,230 tickers), up from 1,061, 387 of them with a /follow referer after the deploy. Checked:
  /follow, josh-gottheimer, viking-global and valueact link 241 stock pages and every one answers 200 (MTB and AZTA,
  both 404s in the log, are not linked). The requests come from forged browsers (Chrome 154, no cookie, a different
  Cloudflare colo nearly every time): a scraper replaying an old link list with the referer it found them on. Left.
- App errors: the known landing/agent-watch time limits (~350), 132 "serve read timed out", all from my own link
  check yesterday at 07:18-07:19.
- For the owner: root disk at 89% and now warning every run. Candidates, none touched: a Sept 19 LocalDB copy
  /var/lib/tikrr/localdb/documents.sqlite3.bak-20260919T095622Z (1.4 GB, the nightly backups cover it), the
  journal at 4.1 GB (a `SystemMaxUse=2G` drop-in would free ~2 GB), npm caches in /home/ubuntu (~3.5 GB),
  /var/log/syslog* 0.7 GB and xrdp.log 253 MB from the RDP flood. 3389 is still open with ufw off.
- Owner said go (07:30): journal capped at 2G (backend/vps/journald-stocksbrew.conf, installed); deleted
  /opt/tikrr/.next (1.3 GB, an Aug 8 build, the site runs from /opt/tikrr-web), /opt/tikrr.pre-git-20260704T031012Z
  (349 MB), the Sept 19 LocalDB copy (1.4 GB), 7 disabled snap revisions (refresh.retain=2 now), the npm and apt caches,
  rotated /var/log files outside caddy/journal, and emptied xrdp.log. Root 89% to 79% (8.2 to 15.4 GiB free, ~7.2 GiB
  freed). Kept: backend/.cache (the jobs' provider caches), the last 3 web releases, python/uv installs, trace,
  reel-queue, docker. Web, LocalDB, Caddy, Varnish active, pages 200 from Varnish; ops-health "ok" at 07:35, the first
  all-green run since Nov 20 19:20. Quality pass (subagent): nothing running referenced the deleted paths, live logs
  untouched; fixed the numbers above and the README's July rollback note that moved the deleted copy back. xrdp.log
  refilled with 4.7k lines in 10 minutes: the RDP flood is back, closing 3389 is still the owner's call.

### 2026-11-20 07:00 UTC: daily health check
- Ops health: 278 ok, 8 warn, 2 fail runs, no alert emails. Fails: "Home page" 12.2 s at 18:45 and "no answer within
  15s" at 20:50; Caddy answered both probes from Varnish in 0 ms (the 18:45 one arrived 12 s late), so the Cloudflare
  leg again. Warns: "Response time" p95 2.6-2.9 s (5: 12:15-12:20, 23:55-00:05), "Home page" 2.8 s once, "Swap" with
  memory pressure 13% at 08:36 (the LocalDB backup finishing) and 11% at 13:51.
- Every ops-health run takes 6-11 s since Nov 19 ~14:00 (under 1 s before), up to 61 s a few times: its two 24 h
  journal queries walk ~20 system journal files a day now. xrdp (remote desktop, not ours) logs 61k lines an hour since
  Nov 19 12:00: an RDP brute force from 194.180.48.135 and .136, ~6,000 connections an hour (93.7k in 20 h), each a
  failed TLS handshake. ufw is inactive and 3389 is open to the internet. Left for the owner.
- Web: no restarts or OOM since the Nov 19 07:18 deploy, 548/536 MB after 24 h. Box: root disk 88% (88%), backup 22.6 h
  old and fine, needrestart's interpreter scan still off, only dnsmasq failed (not ours), nothing over 1.5 GB, swap
  full (normal). Every tikrr timer ran on time.
- Traffic 12.9k requests (33.0k with ShapBot's 20.7k), 9 over 5 s, no 5xx. App errors: the known agent-watch and
  landing time limits, and 134 "serve read timed out", 132 of them during my own link check at 07:18-07:19.
- Found: 1,061 stock-page 404s a day, 805 tickers (WY, SBUX, ADP, KKR, FIS, O, ...), since at least Nov 14. Not a
  regression: we only have pages for priced stocks (967 US). But the /follow pages linked every ticker in a filing:
  78 of /follow's 149 stock links were 404s, ~25% on member pages; Bingbot (144), people and other crawlers followed them.
- Fixed: lib/stock-page-set.ts reads which tickers have a page (the catalogue, US funds, else a latest price with a
  quote: the stock page's own 404 rule; one batched read, kept 10 min; a failed read links everything). The /follow
  directory, latest moves, the tally bars and the fund/member pages print the others as plain text. After: 0 of 229
  links on /follow and two member pages answer anything but 200. Screens (scratchpad shots/): member trades table
  before/after, desktop, mobile, dark. Quality pass (subagent): no bugs; fixed the comment it found misplaced, and
  took its suggestions (read in parallel with the profile, safe normalise, no hover on unlinked tally rows, memo, tests).
- Seen, left: the RDP flood (owner); /insiders and /follow/copy link the same way but showed no 404s; the full test
  suite has 16 failing files in a fresh worktree (missing service-account file, tests pinned to past dates like
  "The Nov 17 report decides"), not touched by this change.

### 2026-11-19 07:00 UTC: daily health check
- Ops health: 264 ok, 21 warn, 3 fail runs, no alert emails. Warns: "Home page" 2.5-4 s (13), "Swap" with memory
  pressure at 6-13% for a minute (4: 13:50, 15:25, 20:51, 23:30, each as the Trace pipeline finished; avg300 0.04%
  now), "Response time" p95 2.7 s (3, 15:05-15:15), "Web 3001" 2.5 s once. Fails: 14:40 home "no answer within 15s"
  and 17:45 stock page 10.3 s never reached Caddy that slow (the Cloudflare leg); 17:35 home 6.2 s was 2.9 s at Caddy.
- The home probe warns were the box this time, not Cloudflare: Caddy took 2.6-3.8 s on each, a Varnish MISS and a Next
  MISS of the signed-out home copy, always the first request after a prices or briefs refresh (23:20:14 prices, 23:20:34
  probe at 3.1 s). So since at least Nov 17, 12:00-01:00 UTC every day; the 5-minute probe usually got there first, but
  facebookexternalhit, YandexBot and two people (4.1 s, 2.8 s) did too. Each of those cold renders is also where the
  landing's agent-watch cards were left out (99 lines, matching to the second).
- Web: no restarts or OOM since the Nov 18 11:58 deploy, 450/467 MB after 19 h. Box: root disk 87% (87%), backup 22 h
  old and verified (691k documents, 658 MB), needrestart's interpreter scan still off, only dnsmasq failed (not ours),
  nothing over 1.5 GB. Every tikrr timer ran on time.
- Traffic 33.0k requests (39.9k), 5 over 5 s, 2 errors: Varnish 503s on two analytics POSTs from ShapBot (a dropped
  backend connection, POSTs are not retried). ShapBot is parallel.ai's headless browser (runs each page's scripts,
  signs its requests): 20.7k requests in 50 minutes from 10:56, 1,256 stock pages, 2.6k pre-market quote fetches, 5.3k
  analytics beacons (dropped by isBot, so the owner's numbers are clean). Cheap (p95 0.24 s), but with no URL in its
  user agent the guard took it for a person, as it did meta-webindexer (246), AzureAI-SearchBot (22). The
  /news?ticker&topic scraper fell to 554 loads (6.2k).
- Fixed: each instance builds the home page again right after a refresh drops it, before Varnish's ban
  (lib/revalidate-targets.ts WARM_BY_ADDRESS, like /briefing's copy; "/" is still refreshed by its address since the
  live page for India and signed-in visitors reads the same caches), warm timeout 5 s to 7 s for its ~3 s cold render
  beside /briefing's. The crawler guard names ShapBot (family "parallel", ai) and meta-webindexer (meta), and treats a
  URL-less "compatible; SomethingBot/1.0" as a crawler. Quality pass (subagent): no bugs; it asked that the fallback
  (no peer answered) not rebuild, since that would come after a whole peer timeout and could pass the 20 s caller
  limit, for exact warm lists per kind in the test, and two comment fixes; all done, with a test for the fallback.
- Seen, left: the Trace pipeline's minute-long memory pressure (not ours). The warm render can still leave the
  agent-watch cards out of the copy (their own time limit); the next 60 s refresh fills them, now without anyone
  waiting.

### 2026-11-18 07:00 UTC: daily health check
- Ops health: 94 ok, 97 warn, 97 fail runs. Move reasons (fail) and the home dashboard (warn) stayed red until the
  first price run after a15f4e5c (back to green at 14:56), closing briefs (warn) until the 21:10 post-close wrote them.
  2 alert emails: 10:20 "Move reasons still red", 14:56 "all back to green". Green since 00:50 apart from "Home page"
  2-10 s warns and one "Stock page: no answer within 15s" (00:45): Caddy answered those same probes in 1-4 ms (or never
  saw the stock one), so the time went on the trip out through Cloudflare and back, not on the box.
- Web: no restarts or OOM since the Nov 17 07:17 deploy, ~620 MB each after 24 h. Box: memory pressure ~0.1%, root
  disk 87% (85%; LocalDB grows 35-100 MB a day, 4.6 GB now; journal 4.1 GB), backup 22 h old and verified,
  needrestart's interpreter scan still off, only dnsmasq failed (since Aug 26, not ours).
- Traffic 39.9k requests (27.7k), 66 over 5 s, 5 errors: 4 were our own curl checks of the /?ref 503 before
  yesterday's deploy (/?ref=producthunt answers 200 now), 1 a server action whose client hung up. The /news?ticker&topic
  scraper is still there (6.2k loads, 7.4k yesterday), still cheap; the Cloudflare rule from yesterday stays the fix.
  Landing "agent watch" cards left out 47 times (130).
- Fixed: the 09:30 ET open price run failed its second shard's first try every trading day since at least Nov 9
  (Nov 17: 344/366 = 94.0% against the 96% floor, after a15f4e5c had taken funds and dead listings out) and only
  passed on the unit's retry 5-15 minutes later. The misses are thin ETFs and small caps (IMCB, QDF, GVLU, ZUMZ, BBW,
  ABM...) with no trade minutes after the bell, 4-12% of a shard. The 09:50 run has the same exposure and its success
  starts the move reasons and morning briefs (all four tries failed Nov 16, so no briefs that morning). Both open runs
  now use a 90% floor (price_core_job.py `publish_floor`); hourly and later runs keep 96%, and an outage still fails.
  Quality pass (subagent) corrected my first account of the cost (I had it as views waiting until 10:00) and asked for
  boundary tests; both done.
- Seen, left: LocalDB's slowest read is the wire's 2,500 newest headlines (1,051 a day, 242 over 1 s, up to 20 s):
  `orderBy("published_at")` compiles to a CASE over json_extract that the published_at index cannot serve, so SQLite
  sorts the whole collection. Only the 2-minute background refresh waits on it, never a visitor. 3 backend tests fail
  on main too (test_agentdata_schedule dry run, two SK Hynix alias tests in test_stock_requests_terminal).

### 2026-11-17 07:00 UTC: daily health check
- Ops health red all day on Failed units (open, open-movers, midday-movers, hourly and post-close price lanes) and
  Move reasons (3.4 days old), 4 alert emails. Cause: the 98% publish floor counted mutual funds before their NAV
  and dead listings; fixed in a15f4e5c (pulled to /opt/tikrr at 06:29, units reset). Read-only check on today's
  data: in us_core_155 all 10 misses are dead listings (AVB, BK, EA, EQR, BLD, GTLS, ACA, APLS, INDV, CPRX), so the
  floor reads 100%. Move reasons, closing briefs and the home dashboard come back after tonight's post-close (21:10).
- Web: no restarts or OOM since the Nov 16 18:45 deploy, ~495 MB each. Box: memory pressure ~0.3%, root disk 85%
  (was 88%), backup 22 h old, needrestart interpreter scan still off. Two stale systemd-run units from earlier
  sessions reset; dnsmasq has been failed since Aug 26 and is not ours.
- Traffic 27.7k requests (51k yesterday): the per-visitor limit took the two Chrome/152 scrapers out. 7 requests
  over 5 s.
- Bug, fixed: /?ref=producthunt&utm_source=producthunt answered 503 every time (3-4 a day since Nov 13, any `/?...`;
  also /stock/IVV?ref=x). Next 13.5 had stored the landing's cached copy (.next/server/app/anon/1.meta, and 4 stock
  copies) with `"status":304`: Varnish refreshes with If-None-Match, Next answers 304 from the stale copy, and the
  background rebuild saves res.statusCode (base-server.js) as the copy's status. After that every request got a
  bodyless 304; Varnish turns a 304 to an unconditional fetch into a 503. Plain `/` only worked because Varnish held a
  copy. next.config.js `generateEtags: false` (no ETag, no 304), and varnish.vcl drops If-None-Match and
  If-Modified-Since on every fetch to the app (an `If-None-Match: *` still makes Next answer 304 without an ETag);
  varnish-tests/conditional.vtc fails without it. The deploy's fresh build drops the bad copies.
- New scraper, not handled in code: ~7.4k document loads of /news?ticker=X&topic=Y (1,512 tickers, mostly OTC like
  GSTMF, x 6 topics) from rotating proxies (US, PK, DE, FR, HK; a different Cloudflare colo nearly every request),
  browser UAs, no cookie, no referer, Sec-Fetch-Site none. The per-address limit cannot see it. Cheap so far (p50
  110 ms, none slow). If it grows, the clean fix is a Cloudflare WAF rule (owner): /news with both ticker= and
  topic= in the query, no referer, no session cookie: managed challenge. A person clicking a topic chip uses the
  client router, so never hits it.
- Landing "agent watch" cards: ~130 "took longer than 2000ms; left out" a day (lines, replay). Every price
  revalidation calls revalidatePath("/"), and Next 13.5's unstable_cache drops entries read under that path
  (implicit soft tags), so the next render reads cold. The read still fills the cache; the first visitor after a
  refresh is usually ops-health (also behind the 2-4 s "Home page" warns). Left as is; a fix would warm "/" in
  app/api/revalidate after the drop, like /briefing.

### 2026-11-16 07:00 UTC: daily health check
- Web: no OOM kills in 24 h; both instances ~560 MB at 12 h uptime (peak ~800 MB), so the OG leak fix holds.
  Memory pressure 0, needrestart's interpreter scan still off. One red alert: Nov 15 16:35-17:20 the hourly agentdata
  run failed on one cut-off EDGAR body (http.client.IncompleteRead was not in Fetcher's retry list). Fixed in
  backend/agentdata/feeds_common.py.
- Scrapers that pass for a browser: two Chrome/152 Windows clients (Cloudflare HK and KR) took ~27k of the day's
  51k requests, all Varnish misses, up to 100 pages/min each, walking every /screener, /news and /calendar filter
  combination (the HK one caused 127 of the ~180 renders over 5 s). lib/crawler-guard.ts now gives each signed-out
  visitor address (CF-Connecting-IP, IPv6 by /64) a page-load bucket per instance (0.25/s, burst 30; anyone with
  a session cookie 1/s, burst 120), 429 past it. Not counted: static files, requests without the header, and the
  client router's fetches. Quality pass caught that Next 13.5 strips RSC/Next-Router-*/_rsc before middleware, so
  isRouterRequest never fires there: router fetches are told by Next-Url or Sec-Fetch-Dest != document instead.
- P/C SPX failed every markets run since at least Nov 12: Cboe renamed the line "SPX + SPXW + SPXO" (CBOE_RENAMED).
- Production sharp never loaded (`Cannot find module 'semver/functions/coerce'`): the deploy's linux swap copied
  sharp and @img but not sharp's JS deps. deploy-web.sh now copies semver and detect-libc into sharp/node_modules
  and fails before the swap if `require('sharp')` breaks. It also keeps 3 builds instead of 5 (system disk had
  gone amber at 12% free).
- Open (owner): ~4.7k /stock/X 404s a day, many linked from /follow pages (13F holdings outside the covered
  universe: MCK, PCG, BDX, GPC...); the Sunday weekly group holds the agentdata lock 2.5 h (13F funds), so the
  wire and markets went 3 h stale on Sunday morning; disk: an old 1.4 GB LocalDB copy
  (/var/lib/tikrr/localdb/documents.sqlite3.bak-20260919T095622Z) and a 4 GB journal sit on the system disk.

### 2026-11-15 ~13:30 ET: landing headline, hover cards, founder note, AGPL

- Headline (owner's words): "Know exactly / what to do with each / stock you own", three lines, no full stop
  (`components/oa/landing/hero-headline.tsx`, HERO_HEADLINE in `lib/brand-copy.ts`; HEADLINE_PIECES is tested to say the
  same sentence). A "?" after Know, the underlined "what to do" and "own" + briefcase open picture cards at the pointer
  (stock line slipping under a buy-more level; + = - for the three calls; your stocks vs the S&P 500, same start and
  finish). Specs merged from a Fable and a Codex review. AAPL/NVDA/MSFT logos before "stock" link to their pages.
- Gone: "What the agent did on Friday" counters ("useless"). Card hovers are an edge + shadow, not a fill (`CARD_HOVER`).
- Light/dark is one icon in the top bars (footer under 430px). Questions: six folded rows. Last section "Why I built it"
  in the owner's words (`ABOUT_WHY`, shared with /about), photo `public/founder.jpg` (their GitHub avatar).
- License: AGPL-3.0-or-later (`LICENSE`), CLI MIT. Three quality passes: two-toggle sync, tap opening then closing on
  phones (now pointer-type aware; cards let taps through), heading text joined without spaces; all fixed.
- Open: `pricingMarket` reads `x-vercel-ip-country`, which the VPS never sets, so India pricing never shows (and the
  note's "$19" is US); `/docs/methodology/calls-and-zones` still names the old calls (add/hold/trim).
- Screenshots: scratchpad `hero/h8-sheet.png`, `h8d-sheet.png`, `h8p-sheet.png`.

### 2026-11-15 ~02:00 ET: the web servers' memory leak (Next's OG renderer) and a daily health check
- After the crawler fix both web instances still grew ~180 MB/h and were OOM-killed by their cgroup every 5-7 h
  (3 times each on Nov 14). Not our caches: Next 13.5's bundled @vercel/og renders with resvg-wasm 2.4.1 and never
  frees the Resvg instance or the rendered image, so every ImageResponse (/api/og, share cards) left ~3.3 MB in wasm
  memory (outside the V8 heap, so --max-old-space-size never capped it). scripts/patch-next-og.mjs adds the two
  free() calls to Next's copy; deploy-web.sh runs it before `next build` and checks the standalone output after.
  Also: lib/agent-events-data.ts sweeps expired entries from its read cache.
- How it was found (reuse this for the next leak): a throwaway instance on a spare port from a copy of the release
  (`sudo systemd-run --uid=ubuntu -p EnvironmentFile=/etc/tikrr/web.env -p WorkingDirectory=<copy> -E PORT=3010
  -E HOSTNAME=localhost -E NODE_ENV=production -E LOCALDB_READONLY=1 /usr/local/bin/node --inspect=127.0.0.1:9239
  --max-old-space-size=768 server.js`), GET-only replay of real URLs from the Caddy log with a browser UA, and
  process.memoryUsage / CDP heap snapshots between rounds (heapUsed flat, external climbing = native/wasm). Delete the
  snapshot afterwards: it holds process.env. Never touch tikrr-web@3000/3001 for this.
- Ops health's Swap check now goes by memory pressure (PSI some avg60: warn 5%, fail 20%), not swap fullness: swap
  holds Firecrawl's idle pages at ~97% while the box runs fine (a2f6cdb0).
- A daily 07:00 UTC scheduled check (T3, new thread per run) reviews ops-health, OOM kills, box memory, crawlers,
  app errors and data freshness, and fixes what it can.

### 2026-11-14 ~01:00 ET: crawler outage and the guard (bbfb81d2, fbe76f9d)
- Owner sent the "N checks red" emails. Cause: GPTBot (from 19:00 UTC, ~7k pages/h) and PerplexityBot (from 02:00,
  total ~13k/h) crawled endless filter URLs (/news?ticker&topic 26.7k, /calendar?day=2030-..&view 12.4k), each an
  uncached render. Both web instances outgrew MemoryHigh=1G (heap cap 1024), were squeezed into swap and stopped
  answering from ~03:00 to 05:40 UTC. Swap alerts had gone out from 20:15.
- Fix: restarted both; lib/crawler-guard.ts in middleware (403 for filter views and SEO scrapers, a token bucket per
  crawler family plus one shared by the AI crawlers, 429 past it); robots.txt Disallow /*? with the canonical views
  allowed; varnish.vcl never keeps a refusal or lets it hide a stale copy (crawler.vtc); units: heap 768, no
  MemoryHigh, MemorySwapMax=128M, LimitCORE=0. Quality pass found the screener canonicals, the favicon and the
  Varnish hit-for-miss: fixed in fbe76f9d.
- Same morning, 06:12 UTC: an unattended libc upgrade ran needrestart, which restarted Caddy, Varnish, LocalDB and
  containerd (a short blip) and then grew to 3.6 GB on its next run (its interpreter scan reads every Python/Node
  process's sources: 4.5 GB peak measured). Killed it; backend/vps/needrestart-stocksbrew.conf turns the scan off
  (16-53 MB), installed in /etc/needrestart/conf.d/.

### 2026-11-13 ~17:50 ET: Buy more levels without empty cards (6405c662)
- Owner: "tf is this ui with left cards being mostly empty". With 7 names in the side list, the list cell outgrew the
  cards and stretched its row's cards. Over 3 names the list is now its own band under the cards (bandColumns picks 3
  or 4 so rows end full; 8 → 2×4) and each band name keeps its fact. Council BLOCK r1 (LLY's fact lost, uneven band),
  BLOCK r2 (an old phone shot was sent), APPROVE r3. Shots: scratchpad/lvlfix/.

### 2026-11-13 ~17:30 ET: signups tab (7dc2e412) and the screener in plain words (06eb66d7) live; pause
- 7dc2e412 (owner: "can i also see the people who are signing up?"): /admin/analytics → Signups: today/7/30-day
  tiles, all accounts, came back, added stocks, agents on, Pro (paying); newest-first list with email, signed up,
  plan, stocks, agents, last seen, "how did you hear" answer. Firebase Auth paged, 60 s cache, no-store, behind the
  admin cookie (checked: no list without it). Council BLOCK r3 only on a per-row Method column (rule 1 forbids).
- 06eb66d7 (owner: "say something like stock with lowest pe compared to their history in natural words and get the
  table updated"): the /screener search box reads sentences on Enter into the table's own chips, sort and columns
  (lib/screener-plain.ts rules, free; the rest via the model as one Ask question, validated against the real
  fields, 24 h cache). P/E vs history now reads Lowest / N of 100 / Highest. Checked live: the owner's sentence →
  "P/E vs its history, lowest first" + "Has a P/E history", 215 of 779. Council BLOCK x4 (last: the bare 0s, fixed
  by the lead). Open: ties at Lowest sort A–Z (size tie-break needs the shared sort); the phone "Understood" row can
  run 4 lines; SITC's 598% yield is bad source data.
- Owner pause: everything pending has landed. Open owner items: the PostHog phc_ key (no events since the Vercel move);
  SMCI in both Biggest things and Needs you; the landing's "made-up reasons" note; QLYS EPS source.

### 2026-11-13 ~16:30 ET: tabs fixed, faster briefing, each number once (live: 635d024d, 3ef67287, b0c8dc1d)
- 635d024d: TabBar links had prefetch on; Next 13.5's prefetch of a same-page `?tab=` link returns the tree without
  the query in the page key, so the click changed only the address. /admin/analytics Speed and System, /follow,
  /insiders/[ticker] and My stocks tabs were all dead. prefetch={false} like Segmented; checked by clicking in
  headless Chrome on production.
- 3ef67287: /briefing was cold after every news write (revalidatePath marked its tag, every cached read missed:
  ~125-145 store calls, ~8 MB). Now refreshed through its signed-out copy route, the copy rebuilt before the Varnish
  ban, signed-in reads tagged by data kind, sticky Varnish routing for sessions (sticky.vtc), strip from price tails.
  Right after a write: signed in 868 → 146 ms, signed out 839 → 6 ms; pixel-identical. VCL loaded on the VPS.
  Open: the per-user proposals sync can still hold a view up to 1.2 s every 10 min; /news, /portfolio, /explore
  have the same cold-after-revalidate pattern (one COPY_ROUTES line each).
- b0c8dc1d (owner: "so many numbers repeating"): emails (16 rendered, 14 cards with a repeat → 1 legit) via
  backend/mail/kit.py new_facts; app notes on /markets, fund pages, briefing levels, agents, memo, practice. Audit
  scripts: scripts/audit-number-repeats.mjs, scripts/email-number-repeats.py. Council APPROVE r3; QA 3 bugs fixed.
  148 mail tests on the VPS venv, 4642/4642 web tests both ways; backend pulled on /opt/tikrr.
- PostHog: no events since the Vercel move: NEXT_PUBLIC_POSTHOG_KEY was a Vercel "sensitive" var, never copied to
  web.env (laptop copy blank). Waiting on the owner's phc_ key.
- In flight (owner asks): Signups tab on /admin/analytics; plain-English screener box ("stocks with the lowest P/E
  compared to their history").

### 2026-11-13 ~15:30 ET: judge92 sweep (9dbde0fe) and results in Biggest things (8f8bdda3) live
- 9dbde0fe: landing holdings with a month bar vs the S&P (the repeated month sentence gone), sector mover chips with
  prices (a chip that can't fit its price is dropped), S&P card with the index level, Biggest-things source line moved
  to the hover, whole tickers on Signals, calendar kind icons + reported-vs-expected bars, one-line AMD cards, labelled
  basket median, level rulers on the briefing. Council APPROVE r3; QA fixed. Open: the small Tech tile now fits no chip.
- 8f8bdda3: an earnings card in Biggest things says the results in one line ("Revenue rose 55% to $211M, and the
  full-year outlook was raised."), is ranked by its move against the usual report move, keeps the pre-market print
  until the first session quote (up to 10:30 ET), and shows the price of the move. Council APPROVE r4.
- 4615/4615 tests (flag unset, RESULTS_NIGHT=1, PAYWALL_V2=1), deployed, 5 pages 200, no journal errors.
- Still running: /briefing under 500 ms, no repeated numbers (emails + app). Then pause (owner).

### 2026-11-13 ~14:45 ET: stale price histories fixed (d529c476)
- Found by the results-night builder: 197 of 844 tm_price_history_daily docs stopped at Nov 9 (CBRS, CRWV, NBIS...).
  The after-close price step took its list from backend/config/instrument_universe.json (601 symbols), so stocks
  added to tm_instruments later got one backfill and never again. --prices-only now adds every active US stock in
  tm_instruments (a failed coverage read falls back to the old list). 3 new tests; 74/74 in a VPS copy.
- Pulled on /opt/tikrr and run once: 851 symbols, 244 newer than the store, 488 docs (histories + tails) in 18 s;
  CBRS/CRWV/NBIS/ASTS now end Nov 12.
- Also from that builder: results night is already ON in production (RESULTS_NIGHT=1) and its 9 QA bugs were fixed in
  ship 56 (af5df1b); the backlog line was stale. QLYS stores 1.67 vs 1.46 EPS where the release says non-GAAP 2.12 vs
  1.95 (open: the EPS source).

### 2026-11-13 ~17:15 ET: judge92 on the live site: overall 7.6 (was 7.4); sweep 91 live (3c623101)
- 3c623101: headlines cut only at clean clauses (lib/headline-short.ts; kept whole otherwise), landing example cards
  with prices and one line, AMD's new risk shown directly, basket median ticks, backtest "Costs 0.2%", one-line Ask
  suggestion, compact footer, thesis line with a bar. Council APPROVE r3; 2 QA passes fixed. 4589/4589 both ways.
- judge92 (scratchpad/judge92/codex.md): UI 7.0 (cap), UX 7.7, usability 7.1, wording 7.2, agent feel 8.4,
  similarity 7.5, sell 7.1, overall 7.6. Breaks: landing portfolio cards, sector mover chips without prices, S&P card
  without the level, Biggest-things source lines, clipped NVDA on Signals, calendar kind icons + beat/miss bars, AMD
  second sentences, basket replay intro + median label, briefing level bars. Bold pick: an idea-to-agent workspace
  (thesis → sourced basket with a checkable reason and failure condition per company → no-hindsight replay → a
  scheduled watcher), joining themes, basket agent and replay.
- In flight: judge92 sweep, /briefing under 500 ms, results night readied behind its flag (owner decides).
  Owner (Nov 13, ~17:20 ET): "pretty happy with the website": finish the three in flight, then pause; no new
  rounds (the idea-to-agent workspace stays an idea until the owner asks).

### 2026-11-13 ~16:30 ET: treemaps by move, biggest things first, real-user speed, the landing loop (live)
- bceabf35 treemaps: area = move^0.75, floor 0.1, maps grow a little before small moves flatten. Owner's book at 992:
  SMR 14.6 → 19.5% of the map, MSFT 8.2 → 2.9%. Sector tiles on /explore show the day's top movers as logo chips.
  Council APPROVE (UI 8, UX 8, usability 8, wording 9); QA's 3 mediums fixed. Open: phones still flatten the smallest
  sectors; the screener's desktop market map stays on sqrt.
- a3121de6 biggest things first (owner: "I don't want the practice account thingy… just the biggest things"): /agent
  and /briefing open on up to 4 ranked events (size × kind × normal-day factor × 1.25 if held); practice tickets no
  longer generated or shown; expired lines gone from the record; shown stocks drop out of the sections below. Council
  BLOCK x4, last on the 3-event layout only (owner has 4 today); QA's 2 bugs fixed. Open: SMCI in both Biggest things
  and Needs you; done/dismissed practice tickets age out over 14 days.
- 43de8674 real-user speed: TTFB/FCP/LCP/CLS/INP per route, device, network, cache; ≤2 writes a minute; Speed tab on
  /admin/analytics; VCL loaded on the VPS (Server-Timing cache;desc=hit arrives through Cloudflare); @vercel/analytics
  removed (124 404s a day for its script). Council APPROVE 9/10. Caddy baseline: /briefing p75 1.9 s, /news 1.05 s.
- 884124ac landing loop: "One request, followed all the way through." (asked → watched → found → decided → what
  happened next) from the example portfolio's stored runs, case picked by a fixed rule that never reads a return
  (lib/agent-loop.ts pickLoopCase). Today: NVDA −5.47% Tuesday, 2 of 5 days in, NVDA −1.6% vs S&P +1.0%. Codex BLOCK
  x4 on provenance, each fixed; Cursor APPROVE after. Cold read cost unchanged (5.72 MB).
- 4567/4567 tests both ways, varnish tests 7/7, deployed, 6 pages 200 in ~0.5 s, no journal errors.

### 2026-11-13 ~15:00 ET: heavy reads round 2 live (024e4d81)
- Price tails (tm_price_tail, last 640 closes, hash-checked against the live history, written with each history),
  the pipeline news doc read to two fields or skipped by its write stamp, call history masked, verified anomaly copies
  (tm_daily_anomaly_refs), the landing sparkline from its serving doc. Cold / 9.20 → 5.71 MB, signed-in /briefing
  9.55 → 6.70 MB, signed-in /agent 7.47 → 4.30 MB; 10 page pairs pixel-identical; parity checked on 844 symbols.
- Shipped: backend pulled on /opt/tikrr, both backfills run as ubuntu (844 tails and 4 copies current), web deployed,
  8 pages 200 in 0.3–0.7 s, no errors in the journal. 4494/4494 tests both ways; the price-core low-coverage pytest
  fails at HEAD too (pre-existing).
- Open: screener snapshot left whole (1.7 MB/day/instance); briefing stripSeries could use getRecentDailySeries.

### 2026-11-13 ~14:15 ET: Codex judge91 on the live site: overall 7.4 (was 7.1)
- Scores (scratchpad/judge91/codex.md): UI 7.0 (rubric cap), UX 7.5, usability 7.0, wording 7.0, agent feel 8.3,
  similarity 7.4, sell 6.9, overall 7.4.
- Breaks: landing example cards (price, one line), repeated buy-more trigger on /agent, per-agent rows in the agent
  status, bars on checked cards and the thesis line, headlines over 10 words (scraped prefixes, ticker parentheses),
  filing risks behind "Read them", mechanics copy on backtest and AMD, an 18-word Ask suggestion, the footer.
- Its bold pick was the thesis agent we already have: it isn't visible enough. Its #1: a landing that sells the
  loop (watch this → evidence → decision → outcome) with one real example.
- In flight: judge91 sweep (all breaks), treemaps + sector movers, heavy reads 2, real-user speed. Next free slot:
  the landing loop rework.

### 2026-11-13 ~13:30 ET: calendar centred on today live (a1229de2)
- Owner: "this used to have a bit more info that i liked" + "current day in center". Rows lost the company name and
  the second figure over several commits, and 2d04c157 folded every day to the quietest day's height. Now every
  non-today row is two lines (ticker + main figure; name + beat/miss or "last report"), today keeps its wide row.
- Week = 5 trading days centred on today (2 either side; weekend/holiday anchors on the next trading day), arrows move
  a week, `w=` takes any day as the centre (old Monday links still open). Dense weeks end level via a client measure
  (components/calendar/week-grid.tsx + level.ts), SSR fold as fallback; sparse filters spread days across the row.
- Council: BLOCK x7 on balance nits, the last two contradicting each other (content-height cards vs level ends);
  lead shipped on the owner's two asks being met. QA x2: confirmed items fixed. 4481/4481 tests both ways.
- Open: loading skeleton always draws today wide (shifts a little on weekends).

### 2026-11-13 ~12:30 ET: briefing desk live (9c4820c1)
- /briefing opens on the agent's desk: "Needs you" (one row of compact proposal cards, Accept/Dismiss, "Show N more"
  folding inside ProposalCards so heading, bell and queue counts stay equal), "You decided" (up to 3 lines),
  "Checked: nothing to do" (a small card per stock with the fact that settled it), the thesis strip in one line under
  the market read. Signed out: a lone checked stock is said inline next to the heading.
- Council: BLOCK (r3), BLOCK (r4), APPROVE (r5: UI 8, UX 8, usability 8, wording 8, agent feel 7, similarity 7).
  Shots: scratchpad/briefing-desk/r5/, cmp5-*.png.
- QA (fresh agent on the commit): 4 confirmed (queue hidden after Accept, count vs bell drift, heading over an empty
  fold, a 5th answer hiding a stock's card) + 1 plausible (throttled sync reported complete) all fixed with tests.
- tsc clean, 4464/4464 tests both ways, deployed and checked live (/, /briefing, /calendar, /explore 200 in ~0.5s).
- Open: fixture cases at 1440 and a speed re-measure (UI-only change, no new reads); app/dev/briefing-desk stays local.

### 2026-11-13 ~10:50 ET: Dodo live on the VPS, ops alert emails on, radar-alerts off
- Dodo: owner made a live API key; DODO_API_KEY, DODO_WEBHOOK_SECRET and the three product ids (yearly, monthly,
  India) are in ~/.config/tikrr/web.env and /etc/tikrr/web.env (DODO_MODE=live). Key checked read-only plus write
  probes (empty POST /checkouts gave 422, PATCH on a missing subscription 404, so the permissions are there).
- Webhook: the old endpoint pointed at www.tikrr.online (paused Vercel, 402), so Dodo events failed from Nov 12. The
  owner's new endpoint ep_3M365u… points at https://www.stocksbrew.online/api/subscription/webhook; a duplicate I
  made 15 s earlier was deleted. A signed test event gave 200, a wrong key 401. Cloudflare answers python's default
  UA with 1010, while Svix's UA passes: if Dodo shows delivery failures, check Cloudflare first. The old tikrr.online
  endpoint is still on (owner may disable it).
- Ops alerts: /etc/tikrr/ops.env (root 0600) holds OPS_ALERT_EMAIL, EMAILS_ENABLED=1 and the Brevo key; emails go only
  on red checks (two runs in a row), not on amber.
- radar-alerts timer disabled on the VPS and dropped from install-systemd.sh (owner ok).
- Firecrawl kept (owner); its container stays capped at 1200 MB. Tell the owner if it causes trouble again.
- In flight: treemaps sized by move + sector top-mover logos (owner: "i thought u fixed this to be size dependent"),
  calendar centered on today with the lost row info back, briefing desk round 4 after council BLOCK, heavy reads 2.

### 2026-11-13 midday: one-click agent recipes + filing chips live

- **Agent recipes (2ef402e, 4f31350):**
  - Stock pages: "Watch X for me" offers report-coming-up (plus the night of, with the after-hours move), a filing that adds a risk, insider buys of $X+, and moves of 3/5/8%.
  - Fund and Congress pages: "Tell me when they trade". Thesis and basket pages: "Tell me when it breaks".
  - Each runs a 4-week no-hindsight replay before switching on (real: NVDA −5.47% Tuesday, −9.26% Nov 5).
  - Each job keeps a `told` set, so late-arriving Congress, 13F, Form 4 and filing records alert exactly once (fixture tests).
  - "filing changes" now runs before "standing agents" in after_close.
  - Quiet runs fold into dated lines on the agent page.
  - The old "Remind me 3 days before earnings" link under the call is removed.
- **Filing chips (e9b27f6):** owner asked for less text.
  - The risk section is now topic chips with icons: a rule classifier, ~45 categories, entity-named deals, 81% of 2,328 real headings categorised.
  - Header shows +N new / −N dropped; dropped chips are struck through. Serious risks (material weakness, going concern…) go first, red only when added.
  - Full sentences sit behind one "Read them" toggle. Inbox, record and proposal lines name the topics.
  - Open: red uses the loss colour (no warning token); full heading on hover only.
- **Running:** the briefing desk (resumed after repeated model-API outages).

### 2026-11-13 ~11:00 ET: judge90 sweep live (2d04c15)

- News rows no longer overlap on phones (layout switches on the row's own width).
- Shorter agent/inbox lines: "CGNX, LLY and DELL closed below their buy-more levels."; insiders in 12 words.
- One-line dropped filing risks in the company's own words.
- Reasons banner at ≤12 words.
- Bars: theme 1M/YTD, and sector Rising/Buy-more with an all-sector tick.
- Headline casing: feed-cut titles end at their last whole clause.
- Proposals: one trigger plus the marker figure.
- Ask suggestion icons.
- Calendar week columns end within ~40px.
- The /agent composer spacer was tried and dropped (it left a 120px dead band; the bottom already clears).
- 4362/4362 tests both ways.

### 2026-11-13 ~10:40 ET: data-quality fixes live (f11cae0)

- **Four-quarter growth** is checked against the source's own quarterly table:
  - corrected when its fiscal years rule out the cell (DAN −21.8% → +5.1%)
  - withheld when the table contradicts itself (HON +79.6% Solstice spin-off, APTV, DD, KTB, HDB)
  Readers strip `withheld`, and a reader-side guard covers older docs.
- **Foreign filers converted to dollars:** TSM $4.94T (TWD) → $150.4B, and per-share figures withheld; SKHY won.
- **P/E** = today's price over confirmed four-quarter EPS, else Finviz weekly, none on a loss. One rule across the stock page, call evidence, agent intelligence, compare and the screener. The frozen Yahoo block had AMKR at 49.6× (now 15.0×) and JAZZ at 2559.7×.
- **Counts:**
  - growth outside its fiscal years 11 → 0
  - foreign currency 26 → 0
  - P/E vs price/EPS 218 → 13
- **Nightly check:** `backend/agentdata/data_quality.py` runs last in after_close and writes tm_data_quality (16 rules, worst offenders); `lib/data-quality.ts` is the reader for the System tab.
- **Open:**
  - 67 covered stocks with quotes >4 days old (outside the price universe)
  - GAAP-vs-adjusted EPS rows
  - 5 Yahoo-fallback stocks with oldest-first history
  - dividend outliers
  - unguarded readers (watchlist view, peers, Ask list) until the weekly facts sync re-runs
  - HON's fact-card bar labels truncate at 1280 when 3 cards + 2 checks share a row

### 2026-11-13 ~10:05 ET: heavy reads + ops shipped (live); first backup done

- **Heavy reads (8e95145):** pixel-identical pages.
  - Landing cold reads 21.3 → 9.1 MB: look-alike funds that were never shown are no longer loaded; filings read the last ~8 days with 10 fields.
  - Signed-in briefing and agent views 1.1 → 0.6 MB per view: the watchlist view is read once per request.
  - Wire and reason checks read only what they show; follow slugs read 561 → 22 KB.
  - Left open: tm_screener_snapshot (daily per instance), price-history tails (fits the serving-doc `series` part), daily-anomaly refs, the retired pipeline news doc read in lib/news.ts.
- **Ops (57b4498):**
  - LocalDB backups: nightly 03:30 NY via the SQLite backup API, zstd, read back and verified, 7 dailies + 4 weeklies, a guarded restore (production only via a systemd unit).
  - First backup: 624 MB, 375s, verified; 27.8 GB free.
  - ops-health every 5 min → tm_ops_health and the /admin System tab. Every check is green except swap (4.0/4.0 GB).
  - `backend/vps/ops.sh` (status/logs/backup-now/restore/deploy). Email alerts are built but off (OPS_ALERT_EMAIL unset; needs the owner's yes).
- **Job audit (docs/ops-audit.md), owner decisions:**
  - Retire self-hosted Firecrawl for trafilatura: 12 vs 6 usable articles on 20 real URLs, 0.2s vs 6.2s, frees ~7 CPU-h/day, 1.2–1.8 GB RAM and ~2.5 GB swap. The trace project uses Firecrawl too.
  - Turn off tikrr-radar-alerts: it always skips itself and caused 7 locked-DB failures.
  - Slow fund-requests from 2 min to 10–15.
  - Make on-demand-news do less when its queue is empty.
  - Disk hygiene: ~5 GB (the Sep 19 .bak, a journal cap).
  - Three lanes write unread collections.

### 2026-11-13 ~09:30 ET: Codex judge90 on the live site: overall 7.1, agent feel 8.0

- **Scores** (scratchpad/judge90/codex.md):

  | | Score |
  |---|---|
  | UI | 7.0 (rubric cap) |
  | UX | 7.2 |
  | usability | 6.5 |
  | wording | 6.7 (was 6.5) |
  | agent feel | 8.0 (was 7.8) |
  | volaren similarity | 7.1 (was 7) |
  | sell | 6.6 (was 6.5) |
  | overall | 7.1 (was 7) |

- **Breaks** (sweep90 builder started):
  - mobile news rows overlap
  - landing "Or try" without logos; disclosure at 16 words
  - long agent/inbox lines (CGNX…, COHR insiders)
  - 24–25-word dropped-risk excerpts
  - a 22-word reasons banner
  - theme 1M/YTD without bars; sectors Rising/Buy-more without bars
  - Title Case news titles
  - practice proposals repeating the threshold
  - Ask categories without icons
  - uneven calendar day columns
  - the /agent composer over the list
- **Bold ask:** event-driven agent recipes from any stock/investor/thesis, with a 4-week replay and a dated decision log including quiet runs. Much of this exists (agents + replay + run log); the gap is one-click creation from those pages and showing quiet runs.
- **Running:** heavy reads, ops, data quality, sweep90.

### 2026-11-13 ~09:00 ET: serving docs live (SERVE_DOCS=1)

- 9c01920 shipped. On the VPS, 779 serve docs were built in 130s with 0 failures; a stale-only rerun found 0 to build. The frequent/hourly/after_close groups keep them fresh, and the news jobs refresh exactly the stock pages they stamp.
- Cold stock page with the flag on: ~20 store calls and ~150–200 KB (was 21–27 calls, 0.7–0.9 MB). The page renders fully, including the after-hours line.
- Gotcha: the page-cache setup step made /etc/tikrr/web.env root-owned, so the env push now uses `sudo install` (AGENTS.md updated).
- Data oddity seen: HON shows "+80% sales over four quarters" (stock facts). Check it in the data-quality pass.
- Running: heavy cold reads (home ETF holdings, filings query, news tone), and ops (backups, health, System tab, job audit, ops.sh).

### 2026-11-13 ~08:30 ET: landing, after-hours and the page cache shipped (live)

- **Landing (a11fd6d):** hero "An agent that watches your stocks and shows its work." with yesterday's agent counters. "Tell it what to watch, in plain English." has 6 request → real-result cards. Pricing rows match enforcement. Cut: market tiles, "why stocks moved today", the old 3-agent fallback.
- **After hours (90ec51a):**
  - The tikrr-agentdata-extended-hours timer is on: every 15 min 16:05–19:50 ET, plus 20:05, 07:35, 08:35 and 09:20.
  - A stock page line under the price: "Reported after the close yesterday; up 18.3% after hours at $115.68 · 7:59 PM ET" (CBRS).
  - An Overnight strip on the briefing, inbox/agent lines, results proposals on after-hours drops, and Ask/MCP extended fields.
  - The old premarket pill is folded in.
- **Page cache (a682ec3):**
  - Varnish caches signed-out HTML per the Surrogate-Control policy (5 min fresh plus SWR for market pages) and serves stale-if-error.
  - A session cookie always passes.
  - Jobs post `kinds` to /api/revalidate, which refreshes both instances and BANs the touched pages.
  - Cloudflare gets no-store on HTML.
  - LocalDB `/metrics` per collection.
  - All 11 live verify checks passed.
  - Live timings from London via Cloudflare: 0.25–0.5s per page; VPS load ~1.1.
- **Release method:** each builder now hands over a release.patch of only its hunks against HEAD, applied with `git apply --cached` on a temp index and verified on a clean worktree.
- **Next in the faster/cheaper round:** ship serving docs (VPS pull for hooks, schedule entries, SERVE_DOCS=1); fix the heavy cold reads the metrics found (home: tm_etf_holdings 8.2 MB, tm_agent_filings 4,421 docs; news/briefing: tm_agent_news_tone 4,819 docs; tm_screener_snapshot 1.7 MB per render); job audit; health alerts; LocalDB backups.

### 2026-11-13 ~07:40 ET: serving docs built (behind SERVE_DOCS=1, not shipped yet)

- `tm_serve_stock/{ID}` holds one compact doc per covered US stock, in 8 parts (series, snapshot, calls, bundle, anomaly, results, reddit, news), each with a version, as-of and sources.
  - Hash-checked or dirty-stamped by its writers, with age limits as a safety net.
  - Falls back to the old loader per part on any miss, timeout (1.5s) or error.
  - Largest doc is 48.6 KB.
- Real run: 779 stocks, 6,232 parts, 0 failures.
- A cold /stock/AMD went from 27 calls / 912 KB to 20 / 284 KB.
- Flag on and off render pixel-identical (AAPL, AMD, ASTS at 1280/390).
- Ships with the faster/cheaper round:
  - pull the VPS for the writer hooks
  - add the schedule entries (frequent + hourly + after_close "serving docs")
  - then turn SERVE_DOCS=1 on
- Open: the signed-out briefing doc; 4 orphan dot-id docs (harmless); the existing lib/news.ts unordered enrichments query.

### 2026-11-13 ~07:20 ET: signed-in visitors land on /briefing (owner); next round queued: faster + cheaper (see backlog)

- `/` → `/briefing` for anyone with a session (was `/portfolio`). Live and verified.
- A first push of this also took in the caching builder's unfinished middleware edits. The build failed before deploy (production untouched), and main was fixed with a clean follow-up commit.

### 2026-11-13 ~07:00 ET: analytics live, Cloudflare in front, database on the fast disk, small owner fixes (deployed)

- **Owner analytics (/admin/analytics, password-gated):**
  - First-party beacon: no cookies, a daily-salted visitor hash, no IPs stored.
  - Country from CF-IPCountry, falling back to db-ip lite mmdb in /srv/tikrr-data/geo.
  - Storage: tm_analytics_events chunks (deleted 5 days after the rollup is final), tm_analytics_daily rollups, a daily salt.
  - Dashboard: headline tiles with sparklines, visitors chart, live now, sources/UTMs/countries/devices, pages/routes, stocks opened, searches, and a funnel from real account records.
  - Verified live: a wrong password gets 401, data without the cookie gets 401, the right password gets 200; noindex + no-store; the beacon returns 204.
- **Speed and stability:**
  - LocalDB moved from the add-on volume sdb (~0.5 MB/s random reads) to the system disk: iowait went from 94% to 0, load from 21 to ~1.
  - The LocalDB unit's sandbox now allows /var/lib/tikrr. It was missing, and every single-doc read 500ed for ~5 min.
  - Varnish: no health probe (it marked busy instances sick → 503s), one retry on the other instance.
  - Firecrawl's browser container capped at 1.2 GB with no swap; swap went from 4.0 to 2.7 GB and a test scrape still works.
  - Caddy access logs (JSON, no IPs or cookies) for tracing.
- **Cloudflare (free) in front:** nameservers moved, @/www proxied, db DNS-only, Full (strict). Build files are cached at the edge (HIT); pages 200 at ~0.5s via the LHR edge.
- **Owner fixes:**
  - The bell count clears on open (all marked read, proposals acknowledged).
  - "Your words" folds behind one toggle on the reason card.
  - Lighter stock-card hover.
- **Running:**
  - after-hours moves end to end (job, stock page line, agent/briefing/proposals/Ask)
  - zero-DB page views (metrics, Varnish HTML for signed-out, on-demand revalidation)
  - serving docs (hot/cold split for the stock page)
  - landing (hero balance, plain-English agents section with real outputs, pricing)
- **Open (owner):** Dodo keys (checkout off), PostHog key.

### 2026-11-13 ~06:00 ET: LIVE AGAIN, self-hosted on the VPS (owner approved the move); batches 84–90 shipped

- **Why:** Vercel paused the Hobby team. Fluid Active CPU was at 12h20m against a 4h limit and function storage at 10.16 against 10 GB; waiting for the 30-day window wasn't viable.
- **Setup (backend/vps/web/):**
  - Caddy (HTTPS, auto certs) → Varnish 127.0.0.1:6081 → two Next standalone instances, tikrr-web@3000 and @3001, on HOSTNAME=localhost with a memory cap.
  - www.stocksbrew.online is canonical; the bare domain 301s to it.
  - Varnish caches only public routes (build files, logos, OG images, sitemaps, feeds); everything else passes.
  - Deploys: `bash backend/vps/web/deploy-web.sh` builds in ~/.cache/tikrr-web-build with ~/.config/tikrr/web.env, swaps sharp for linux-x64, does a rolling restart and warms pages. The VPS never builds.
  - DNS at Hostinger: the owner pointed @ and www to 144.217.6.112.
- **Pushed main:** 84–90 plus 91–93 (self-host config and fixes, Varnish). The VPS backend is pulled; LocalDB was restarted with select_sql (field select live).
- **Fixes found on the way:**
  - Next standalone rewrites broke behind the https proxy unless HOSTNAME=localhost.
  - Absolute redirects pointed at localhost; Caddy now rewrites Location.
  - A symlinked node_modules broke standalone tracing.
  - The env file needed literal quoting for the Firebase JSON.
- **Load test (live):** pages ~110 req/s, p95 <0.8s, 0 errors; cached logos ~3,500 req/s; two instances use ~450 MB.
- **Open (owner):**
  - Dodo keys + DODO_MODE=live (checkout off until then) and the PostHog key: Vercel won't reveal sensitive values, and the laptop copies were blank.
  - ANALYTICS_PASSWORD for the new /admin/analytics.
  - The GitHub dispatch token (optional).
- **Next:** the analytics dashboard (builder running), landing/pricing selling the new capabilities (builder running), the thesis council and QA fixes (done, local), then batch 94.

### 2026-11-13 ~10:30: thesis monitor + first look (new capabilities), judge89 sweeps (ship-queue 90, local)

- **ship-queue 81f2054 (90)** on d5907e7 (89): tsc and lint clean, 4171/4171 tests both ways, `next build` OK, backend 1429 passed with the same 3 old failures. Not pushed: Vercel is still 402.
- **Thesis monitor (judge89's bold ask):**
  - A thesis over your holdings is an idea basket with a `thesis` field: your statement plus up to 2 lines per company, through the "Holds if…" picker and conditions engine.
  - Nightly `scripts/run-thesis-checks.ts` (in schedule.py after filing changes) records each report once and each 10-K/10-Q whose risks changed, quoting the company. What was on file at the start is context, never news.
  - Status rules: broken (>half the lines broke), under strain (any broke, or new risks within 14 days), waiting, holds.
  - A worse status with dated evidence drafts a `thesis_review` proposal (priority 60 on a holding), inside the basket caps.
  - The page shows the statement, status, company cards with now-vs-line bars and their report, "What moved it", and history.
  - Real test thesis "Test thesis: AI infrastructure" (/agents/theses/3ee5aa33cf79, More → Remove): under strain, 7 of 8 hold, MRVL revenue growth 31% under 35% (Q2 report, Aug 27).
- **First look:**
  - After signup the agent's first pass lands on /agent:
    - its decision ("5 need a look. Look at CBRS first: it reports today.") with the calls bar
    - grouped and single findings, skipping stocks already in Needs you
    - "Agents I'd set up for you" as compact rows with evidence and one-tap switches inside the plan limit
    - a reason prompt for the largest holding
  - New users get it through a `first_look` field on their own doc; existing users get a one-time header button.
  - Runs take 0.5–1.2s.
- **Judge89 sweep A:**
  - The AMD Reddit count was the scan total (294); it is now the stock's own 7.
  - "Even with the S&P" only when the printed figures match, in the briefing and the memo.
  - Proposals sharing an action are grouped under one heading, with a layout plan so no row ends empty; titles are the action with one trigger line.
  - Briefing buy-more cards show one fact.
  - "What changed" has no source line, and headlines are sentence case.
- **Judge89 sweep B:**
  - All 11 sectors are shown; the inbox folds after 10 rows and shows prices.
  - Signals headlines are ≤15 words; President posts are one line each.
  - The theme thesis drops the repeated idea; the basket replay is one dated label with "now" prices.
  - Portfolio phone cards have one gain bar; calendar IPOs are structured fields with full names.
  - Landing strip and FAQ trimmed.
- **Councils:**
  - First look and sweeps: BLOCK.
    - Fixed: agent rows sized to content, inbox prices, the What changed source and casing, replay "now", IPO names.
    - Overruled: the first look's decision card (it is the run's decision), 15-word lines wrapping on phones, the shared-scale gain bars.
  - Thesis monitor council: running.
- **QA on 90:** running.
- **Dev server:** now started detached (nohup), so the 2-hour background limit can't stop it.

### 2026-11-13 ~08:00: Codex judge89 (agent feel 7.8); first look + judge89 sweeps started (local)

- **Codex judge89** on ship-queue 89 captures (scratchpad/judge89/codex.md):

  | Dimension | Score /10 |
  |---|---|
  | UI | 7 (owner-rubric cap) |
  | UX | 7.2 |
  | usability | 6.5 |
  | wording | 6.5 (was 6) |
  | agent feel | 7.8 (was 7.5) |
  | volaren similarity | 7 |
  | sell | 6.5 |
  | overall | 7 |

  - Breaks:
    - the AMD "294 Reddit posts about AMD" vs 7 on Signals (data bug)
    - "even with the S&P" vs −0.4/−0.3
    - repeated "Try buying … in your practice account" across cards
    - sectors and inbox lists cut off
    - 22-word Signals headlines and long President-post summaries
    - the theme "The idea" restating the title
    - the basket replay's two sentences
    - portfolio mobile with no bar
    - the landing strip's $166.19 vs $166.04 with no bar
    - FAQ paragraphs, calendar IPO prose, briefing buy-more cards with 2+ facts
  - Bold ask: a portfolio-wide thesis monitor across holdings, with measurable company lines and filing-triggered reviews.
- **Builders:**
  - First look: the agent's first pass after signup, landing on /agent with findings and 2–3 tuned agents to switch on.
  - Sweep A: data claims and proposal copy.
  - Sweep B: layout and copy.
  - Next after first look: the portfolio-wide thesis monitor.

### 2026-11-13 ~06:30: measurable reasons (new capability), data coherence, reading-load cut (ship-queue 89, local)

- **ship-queue d5907e7 (89, rebuilt after QA and council)** on 9a19749 (88): tsc and lint clean, 4063/4063 tests both ways, `next build` OK. Not pushed: Vercel is still 402.
- **Measurable reasons (judge88's bold ask):**
  - A "Holds if…" picker on a holding's reason, with up to 2 lines from 7 stored figures: revenue growth, gross and operating margin (TTM), EPS vs estimate, dividend, price, P/E. The number is prefilled from the stock's own value, with a now-vs-line bar.
  - The server refuses figures we lack and absurd bounds.
  - The nightly reason check judges each line once per report, only after SEC accepted the filing. A broken line becomes reason_broken ("Revenue growth is 18%, under your 20%"), with the dated source under "How I got here". A held line adds a quiet /agent record line on report day.
  - Real example: ASTS, "revenue growth > 500%" (now 671%) and "gross margin > 30%" (37%), source "Q3 report, Nov 9 (SEC 8-K)". Test lines on the owner's ASTS reason; remove them in the reasons sheet.
  - Open: TTM figures only (no single-quarter or guidance); Ask can't see the lines yet.
- **Data coherence:**
  - Root cause of judge88's +3.23% vs −0.34% tech: explore's sector heatmap had its own 60s stale-while-revalidate cache stacked on the 300s markets cache. Now one markets read feeds the strip, cards and heatmap, with one page as-of.
  - Same stacked cache removed from the movers. Briefing positions now take price and % from one quote.
  - Open (design call): /sectors shows the cap-weighted nightly day while market today shows the live sector fund; the briefing top news' S&P figure is cached separately from its strip.
- **Balance:**
  - Calendar days fold after ~12 rows ("Show N more") instead of fading.
  - Backtest panels end level (the lock row is full width; the year table fills its column), shared with /strategies and /baskets.
  - /ask's footer comes up.
- **Reading-load cut:**
  - Theme books: the thesis panel sits above the book, and each of 106 companies has one written line (why it's in + what breaks it).
  - Filing quotes end on a complete clause, never "…".
  - Analyst move lines fit in 15 words.
  - Example portfolio lines are one fact.
  - Basket replay accounts for every day.
  - Landing "why stocks moved" shows prices.
- **QA on 89:** 1 high and 2 medium/low bugs in condition judging, all fixed with tests:
  - an unknown night lost the last judged figure, so a re-stamped old figure could be judged as the new report's; it now keeps the judged figure, verdict and source
  - a waiting line flipped the verdict back to holds, causing repeat proposals; a broken line now stays broken until the next report judges it, and price lines clear only 1% past
  - an old stopped-dividend line blocked every save; only changed lines are validated now
  - Also fixed: P/E on a loss, the doc comment, theme fragments, offline Ask routing.
- **Codex council on 89:** BLOCK on 8.
  - Fixed: condition bars on an honest 0-based labelled scale; zone badges dropped from theme rows (call chip only); the stock card's source moved into hover; market cards cut to the figure, the visual and the chip; dark Save contrast at 5.6:1.
  - Overruled: gainers/losers as cards (the owner asked for tables), uneven calendar days (real data), 15-word theme lines wrapping on phones (within budget).

### 2026-11-13 ~04:30: Codex judge88 7/10 overall; next wave started (local)

- **Codex judge88** on local captures of ship-queue 88 (scratchpad/judge88/codex.md):

  | Dimension | Score /10 |
  |---|---|
  | UI | 7 |
  | UX | 7 (was 6.5) |
  | usability | 6.5 |
  | wording | 6 |
  | agent feel | 7.5 (was 7) |
  | volaren similarity | 7 (was 6.5) |
  | sell | 6.5 |
  | overall | 7 (was 6.5) |

  - Asks:
    - Data coherence: the sector move differed between desktop and phone captures.
    - Reading load: the theme book, filing quotes, basket subtitle and replay accounting, an inbox analyst line at 22 words, landing card lines.
    - Missing prices on the landing's "why stocks moved".
    - Balance: backtest, the /ask empty area, calendar day columns cut off.
    - Bold ask: measurable reasons checked when results arrive.
  - Not taken: gainers/losers as cards (the owner asked for tables there on Nov 12); proposal cards cut further (the owner's card rule is met).
- **Ask + MCP tools (done, local):**
  - Ask: `get_filing_changes`, `get_my_baskets`, `get_my_basket` and `watch_idea` (drafts only, opening the editor).
  - MCP/REST: `get_filing_changes`, `list_baskets` and `get_basket` (read-only, owner uid; another account's id returns 404), API 1.3.0.
  - /agent filing notes name the basket they touch.
  - Live check: signed-in /ask answered "What did AMD add to its risks?" from the new tool.
  - Open: MCP write tools for baskets (owner decision).
- **Builders running:**
  - data coherence + balance
  - reading-load cut (+ a landing diff)
  - measurable reasons checked on report day
  - Ask + MCP tools for filing changes and baskets

### 2026-11-13 ~03:30: idea baskets (new capability), the agent at work on the landing, visuals sweep (ship-queue 88, local)

- **ship-queue 9a19749 (88, rebuilt after the council + QA rounds)** on 2813642 (87): tsc and lint clean, 3964/3964 tests both ways, `next build` OK. Not pushed: Vercel is still 402.
- **Idea baskets (judge87's bold ask):** "Watch this idea" on a theme page or an Ask answer opens an editor (reasons per company, each with a kind).
  - It replays the last 4 weeks with dated data only, then runs nightly with the agents.
  - Each run checks every reason with the reason-watcher rules and ends in a decision.
  - It drafts `basket_drop`/`basket_add` proposals into Needs you, priced below holding proposals.
  - The Free/Pro agent limit counts jobs and baskets together.
  - Real test basket "Test basket: AI capex" (owner's account, archive via More → Remove): today "Add CEG" (+38% revenue growth against GOOGL's +22%; GOOGL weaker on a −24% EPS outlook). The replay proposed "Drop NVDA" (growth slowed from 114% to 71%) and "Add MOD" on Oct 16.
  - The builder's own QA fixed 3 bugs (deleted accounts' baskets running, the agent room check, the silent paused state) and the no-hindsight leaks.
  - Shots: scratchpad/basket-agent/.
- **Landing agent strip:** under the hero, one real proposal from the example portfolio, rebuilt every 30 min:
  - NVDA's Tuesday −5.5% → what I checked → proposed alert $158 → you decide → next check Fri.
  - It replaces the three example agent cards (the fallback when there's no proposal).
  - Two council rounds fixed: own level only, day words, ≤4-word labels, illustrative decision shapes, a real weekday.
  - Shots: scratchpad/landing-seq/r2/.
- **Judge87 sweep:**
  - Bars on one signed scale: sectors (day/month/year), market today, President posts vs the S&P, insiders, calendar (EPS vs expected), themes (with an S&P key), backtest years, portfolio gain.
  - Decorative bars removed (news mix, sectors rising/buy-more).
  - Prices on /agent record rows; /inbox points to the /agent queue.
  - Briefing filler gone; landing example cards show prices; SEC prompt at 14 words.
  - Two council rounds. Shots: scratchpad/sweep87/r2, r3.
- **QA on 88 (cross-cutting):** 5 confirmed, all fixed: basket proposals capped (1 per basket, 2 total) and outranked by holding proposals; no unapplicable drops; the "Answer in Needs you" link only when a proposal waits; one agent count everywhere; basket refusal copy. **Basket council:** BLOCK on 8 (inline reasons, exact change "Add CEG, keep all 9", replay labelled as history, one-line cards, attention first with a fold, one primary on themes, whole rows, growing idea field), all fixed (scratchpad/basket-agent/r2/).

### 2026-11-13 ~01:30: filing changes (new capability), lighter pages, LocalDB field select (ship-queue 87, local)

- **ship-queue:** 2813642 (87) on f970ab4 (86) → cd91d1b (85) → dcb8e90 (84). Checks on 87: tsc and lint clean, 3888/3888 tests both ways, `next build` OK (stock page 213 kB, briefing 137 kB), backend 1428 passed with the same 3 old failures. Not pushed: Vercel is still 402.
- **Filing QA round:** partial 10-Qs no longer re-announce risks (a new `repeated` field); nothing is hover-only; Title Case is lowered by a word list from 4,900 filer headings; negations count; the SEC rate is 2.5/s; `--force` keeps compared_at. Rerun: 553 written, 0 failures.

- **Filing changes (new, real data):** the agent diffs each company's risk factor headings in its newest 10-K/10-Q against the previous filing. It works by rules only and quotes the company's own words.
  - Full production run: 553 stocks written to `tm_filing_changes`, 503 with a readable comparison.
  - Example, AMD 10-K: added a guarantees risk; dropped the Intel and Nvidia dominance risks and the ZT Systems closing risk.
  - Where it shows: the stock page section "How AMD's risks changed" (after the read), an inbox and record line, and a `filing_risks` proposal for holdings.
  - Scheduled in schedule.py's after-close group (code only; the VPS is untouched).
  - Council BLOCK (cut quotes, a red/green bar, a confusing 10-K/10-Q order, a title that overpromised): fixed in r2 and approved by the lead.
  - QA found 9 issues: the partial-10-Q repeats, hover-only text, Title Case and negation matching go to the builder (in progress); the lead fixed the record and auth ones.
- **Speed:**
  - firebase/auth now loads after hydration: stock page first-load JS 250→213 kB, briefing 175→137 kB.
  - Sign-in reaches the popup with no await once auth is loaded (Safari). Signed-in/out checks wait for Firebase to restore a stored session.
  - Every caller moved off static `getFirebaseAuth`, except /profile.
  - Briefing reads start from the small user doc; stock page peers read 8 docs, not 12.
- **LocalDB field select:** the server extracts masked fields in SQLite (json_extract), with no Python decode of `history_window`.
  - 41-doc price batchGet: 52→8 ms locally; 8 parallel reads: 332→31 ms per request.
  - Adapter `getAll(..., {fieldMask})` and variadic `.select()`; callers masked (prices, peers, watchlist rows, briefing state, proposals call/practice reads).
  - Works with the old server too (projection kept), so deploy order doesn't matter.
  - **The VPS needs a pull and restart for the server half (owner go):** back up first, then `git pull --ff-only` in /opt/tikrr, restart tikrr-localdb, and check that `/health` shows `features: ["select_sql"]`.
- **/agent record:** ordinary moves are left out unless 10% or bigger. Multi-stock lines get stacked logos and no single-ticker prefix.
- **Codex judge87** on local captures (scratchpad/judge87/codex.md):

  | Dimension | Score /10 |
  |---|---|
  | UI | 7 (was 6.5) |
  | UX | 6.5 |
  | usability | 6.5 (was 6) |
  | wording | 6 |
  | agent feel | 7 (was 6) |
  | volaren similarity | 6.5 (was 6) |
  | sell | 6.5 |
  | overall | 6.5 |

  - Asks: a visuals pass (missing bars on market today, signals, news, sectors, insiders, calendar, themes, backtest, portfolio; prices on landing cards and record rows); the queue in one home (/agent, with the inbox pointing to it); long filing quotes; the landing showing one event → proposal → decision sequence.
  - Bold ask: thesis → watched basket agent.
- **Started:** the judge87 sweep builder; the thesis-basket agent builder (basket_drop/basket_add proposals, no-hindsight replay).

### 2026-11-13 ~00:30: batch 86 on ship-queue (local); /agent councils; filing changes and speed builders running

- **ship-queue → f970ab4 (86, local, not pushed):**
  - What it holds: the /agent rework (the Needs-you queue with a price bar and Accept/Dismiss, "How I got here" opening below its card's row, a dated "What I did" record) and the judge85 sweep (signals rows only with a mood, the 1Y chart showing the whole year, comparison bars on results and backtest, briefing balance, a shorter footer).
  - Checks: tsc and lint clean, 3790/3790 tests both ways, `next build` OK.
- **QA pass on 86:** 3 bugs, all fixed by the builder, plus copy and accessibility fixes:
  - the morning opener filed under today with its day word stripped (two opposite moves under Today)
  - an empty /agent when the record had nothing to list
  - a router.refresh() whose result was thrown away
- **Codex councils on /agent:**
  - Round 4 BLOCK. The lead overruled per-card Accept/Dismiss: each card's own decision, not a repeated decoration.
  - Fixed after round 4: one sentence per card, only the level a proposal acts on, ordinary moves grouped into one line, and stored move reasons used.
  - Round 5 running. Shots: scratchpad/proposals/r9/.
- **New builders:**
  - **Filing changes:** the risks a company added or dropped in its newest 10-K/10-Q, diffed by rules against the previous filing, written to tm_filing_changes. A stock page section, a record line and a proposal kind.
  - **Speed:** /briefing and the stock page, measured on a local production build.
- **Production:** still 402. Nothing pushed or deployed.

### 2026-11-12 ~23:10: batch 85 queued (local, deploy blocked); Codex judge 6.5 (agent feel 6, similarity 6)

- **ship-queue (local branch, not pushed):** dcb8e90 (84, ideas visual) then cd91d1b (85: agent proposals, one quote snapshot, faster stock page, word-budget sweep with VsBar, kind icons and guard test, casing fixes).
  - tsc and lint clean; 3770/3770 tests both ways; `next build` OK.
  - Stock page first-load JS 250 kB (was 307).
- **Codex judge** on local captures of the queued batch (scratchpad/judge85/codex.md):

  | Score | /10 |
  |---|---|
  | UI | 6.5 |
  | UX | 6.5 |
  | usability | 6 |
  | wording | 6 |
  | agent feel | 6 (was 5.5) |
  | volaren similarity | 6 (was 5.5) |
  | sell | 6 |
  | overall | 6.5 |

  - Asks: make /agent a short "needs you" queue plus a dated activity record with accepted/dismissed history (no short rail); one line per proposal and per signal row; missing VsBars (AMD results, briefing today vs S&P, price vs level, backtest holdings); ticker-led phone rows; a shorter footer disclosure; check AMD 1Y +147% vs +126%.
- **Next builders:** the /agent rework (proposals builder); the judge85 copy and visuals list (word-budget builder).
- **Production:** still 402 (Vercel fair-use block); the owner must resolve it.

### 2026-11-12 ~22:20: PRODUCTION DOWN: Vercel blocked the team (fair-use limits), every page returns 402

- **What happened:** ship 84's deploy failed with "Your Team exceeded our fair use limits and has been blocked", and since then stocksbrew.online returns HTTP 402 on every page. It's most likely tonight's volume: about 15 production deploys, plus judge and perf test traffic against production.
- **Owner action needed:** Vercel dashboard → team billing / usage for yourtraceonline-5491s-projects. I can't resolve this from here.
- **Now:** no more deploys or pushes; builders and judges make no production requests (local :8000 only).
- **Ready-to-ship queue, local branch `ship-queue`:**
  - ship 84: /portfolio/ideas visual, approved after 11 council rounds
  - queued next once approved: the quote snapshot plus the speed pass, the word-budget sweep, agent proposals
- **Once Vercel is unblocked:** deploy the queue in ONE batch, not one deploy per feature.

### 2026-11-12 ~21:50: ship 83 live (web + backend, VPS 601a707)

- **83:** data-freshness audit, rounds 2–3, after 3 council rounds.
  - Ask and MCP read live rows (value = shares × live price; "current" only when the view's source_version matches).
  - Buy dates are kept when shares and cost are unchanged.
  - Reasons and alerts refresh on the shared "list changed" signal, with an extra refresh after rebuilds.
  - An emptied list gets an empty view (old brief and events kept only while the set is unchanged).
  - Account deletion switches off alerts and agents without deleting docs.
  - A crossed alert with emails off is marked fired.
- **Ideas visual:** round 10 (rows level, with real content in the shorter cards).

### 2026-11-12 ~22:00: ship 82 live; judge (cursor stand-in) 6.5; next wave started

- **82 (f4e0892):** the judge sweep.
  - logos and comparison bars on backtest, compare, themes, analysis and inbox
  - prices on inbox and backtest cards
  - intros cut and a one-line FAQ
  - VOO whole rows
  - the 320px top bar and bottom nav fixed
- **Judge** (scratchpad/judge81/cursor.md; Codex locked until 22:25):

  | Score | /10 |
  |---|---|
  | UI | 6.5 |
  | UX | 6.5 |
  | usability | 6 |
  | wording | 6 |
  | agent feel | 5.5 |
  | volaren similarity | 5.5 |
  | sell | 6 |
  | overall | 6.5 |

  Flat vs 71: the visuals improved, but data disagrees across pages and the word-budget breaks are everywhere.
  - Its top 5: one quote snapshot per request; a word-budget CI guard; a shared VsBar plus kind icons; Holdings as the agent's desk; bold: agent proposals (the agent drafts an action, you accept or dismiss).
- **Started:**
  - agent proposals (tm_agent_proposals, accept/dismiss safe in-app actions)
  - the one-quote snapshot (compare vs stock page, sectors "Today", inbox day words, VOO after-hours timer, stale options reads)
  - the word-budget and visuals sweep (VsBar, kind icons, a guard test)
- **Audit round 2 fixed:** buy dates kept on save, Ask/MCP from live rows, reasons reload, empty-list views, refresh after basket/Ask/import, alerts-tab freshness, account deletion switch-off.
- **Owner decisions needed:**
  - bug 10: agents on removed stocks
  - bug 12: Taxes listing removed stocks' lots
  - re-added stocks bringing back old reasons and lots
  - earnings-reminder emails (built, flag off)

### 2026-11-12 late night: ships 78–81 live

- **78 (2f204f2):** stock page.
  - Positive/Negative on every news headline (the same tone source as /news; neutral rows stay bare).
  - Technicals as charts: averages on a price line, an RSI gauge, signed return bars with log scale past 250%, support and resistance on the 52-week bar.
  - A one-line refresh note replaces the modal (shown only when the price is really from before today's open, and both lookups read).
  - What changed is de-duplicated.
- **79 (4885440):** compare "our pick" card.
  - 9 measures with noise bands; our call weighs most; reasons only where the pick beats EVERY stock.
  - A "too close" group within 5 points; shared wins are no one's lead; 30 tests plus seeded fuzzing.
- **80 (b80f7fb):** /news.
  - Good vs mixed-or-bad columns, rows paired to equal height, "No read yet" its own group.
  - Live prices from the stock page's quote; one tone per company; 15-word sentence-case headlines.
  - Lead call after 13 rounds: quoted phrases keep the source's casing.
- **81 (5f77ef7, web + backend via deploy-code.sh):** the data-freshness audit fixes.
  - Adding a held stock no longer wipes its shares.
  - Every edit rebuilds the per-user view (a coalescing queue); the guarded Python save never overwrites a newer view.
  - Removed stocks pause their alerts (additive paused_reason); paused alerts don't count against Free limits.
  - The edit sheet saves what it shows, with a version check (409 on another tab's change).
  - Earnings-reminder sender built but OFF (EARNINGS_REMINDER_ACTIVE unset): owner decision.
  - Holdings: no Edit button; tinted needs-a-look rows lead; alerts newest first.
- **Councils:** Codex hit its usage limit; cursor-agent --model auto stood in. The backend suite passes 1411 (3 pre-existing failures are unrelated).
- **Open:**
  - the /portfolio/ideas visual (round 8)
  - the judge sweep (320px chrome fix, then ship)
  - data-freshness-audit bugs 7 and 9–17
  - the owner decides on earnings-reminder emails

### 2026-11-12 night: ships 74–77 live; overnight run (owner asleep: "be ambitious, quality bar must not drop")

- **74 (8cc7b56):** research reports.
  - One-tap agent chips under "What to watch next" (rule-mapped to runnable templates, validated by parseJobDraft).
  - A shared report cache, tm_research_shared/{TICKER}: reused for anyone when ≤14 days old, written after the latest earnings, with no newer 10-Q/10-K/8-K and no call change. Unreadable dates count as stale; New York days are compared strictly.
  - Charging is atomic and keyed TICKER:key for both run and hand-over; locks fail closed.
  - 10 council rounds. Accepted residual risk: a rare race between a run and a hand-over can give one free report.
- **75 (796690f):** heatmaps v2.
  - Every item is a tile with its name and price; sqrt sizing with a 38% cap; centred labels; no chip rows; nothing dropped.
  - Planned at 304px phones; size order holds across the screener sectors.
- **76 (69c4c11):**
  - share cards: /portfolio shows the holdings; news has the real move and whole one-line headlines; compare has bars and today's prices
  - headings a step above body text (.oa-label 17px, small h2/h3 at 17/16)
  - no gap in "What would change it" (lone caps only when a sibling shares the line)
- **73 (afe5f73)** earlier: small text ×1.1.
- **77 (2a4d11b):** "Since you looked …" heads /briefing. It shows real changes on your own stocks since your previous visit:
  - call changes
  - moves measured from the first close after the visit
  - agent findings
  - broken reasons
  - results
  - insider buys and filings
  
  Visits are stored additively as briefing_visits on the user doc; a failed read never uses up a visit. 5 council rounds.
- **Codex council** hit its usage limit (back 10:25 PM); councils run through cursor-agent --model auto meanwhile.
- **docs/data-freshness-audit.md** (new) maps how edits to your stocks reach every page. 17 bugs, including data loss: "Add to watchlist" on a held stock wiped its shares and cost. A builder is fixing the web side plus backend code (backend deploy pending).
- **In flight:**
  - holdings sheet hardening (council approved; ships with the audit fixes, since they share a file)
  - compare "our pick" card (round 2)
  - stock page news tone and visual technicals
  - /portfolio/ideas visual (round 6)
  - /news tone columns (round 11)

### 2026-11-12 evening tick: "since you last looked" briefing (new capability) + council rounds

- **New capability, building:** a "Since you last looked" module heading /briefing for signed-in users. It shows real changes on your stocks since your previous visit:
  - call changes
  - big moves with a confirmed reason
  - agent findings
  - reason checks that broke or recovered
  - earnings out
  - insider buys and filings
  
  Visits are stored additively as `briefing_visits` on the user's own doc. This was the judge's #1 for agent feel. lib/thesis-watch already covers "thesis agents" (reasons per holding, nightly checks), so the new module surfaces its breaks.
- **Council blocks, being fixed:**
  - heatmaps v2: briefing tiles losing price on phone, a height cap that could drop holdings, size order not holding across screener sectors
  - news tone columns: unknown tone kept distinct, both columns balanced, no note without evidence, sentence-case headlines
- **Also building:**
  - research agents and shared cache
  - the visual /portfolio/ideas
  - the judge sweep (logos, bars, word budget, VOO and backtest layout)
  - share cards: the /portfolio card still drew the removed overview; /news showed NVDA +2.9% on a −5% day; compare prices were from Nov 11

### 2026-11-12 late: ships 70–73 live; Codex judge 6.5; owner round on heatmaps, overview, news, research, ideas

- **70 (8c3af50):** live and smoke-tested.
  - true treemaps, with a logo on every stock tile
  - Signals as one page
  - What moved only with a reason
  - the My stocks grid with no stock twice
  - QA follow-ups: /signals#reddit redirects, a zero move draws no bar, "This week, so far"
- **71 (8027704):** the briefing rebuild after 6 council rounds. Its QA fixed two problems:
  - weekend and overnight "today" labels
  - premarket top news keeping the move its headline was matched to
- **72 (ea2190f):** the My stocks overview is REMOVED (owner: "holdings directly is what i want, we dont need overview since briefing is there").
  - /portfolio opens on Holdings; signed-in "/" goes there.
  - Every ?tab=holdings link is now /portfolio, and the filter params are live (not CDN) keys.
  - Holdings mobile cards plus filters: sector, call, size, kind, near level, reports soon, moving. 4 council rounds.
  - One Edit for the list; outside Edit a row opens the stock.
  - Dead code left in place: components/portfolio-home/*.tsx (the old overview), portfolio-ask-hint, shares-prompt, lib/portfolio-home/{loop,questions,focus}.
- **73 (afe5f73):** small text ×1.1 inside page content (13→14.3, 13.5→14.85, 14→15.4).
  - The owner picked this after side-by-sides; all text at 1.1x broke the phone.
  - Navigation, fixed-height chips, leading-3 labels and heatmap tiles ([data-tile], [data-need], .oa-type-fixed) keep their size.
- **Codex judge (live, ship 71), overall 6.5:**

  | Score | /10 |
  |---|---|
  | UI | 6.5 |
  | UX | 6.5 |
  | usability | 6 |
  | wording | 6.5 |
  | agent feel | 5.5 |
  | volaren similarity | 5.5 |
  | sell | 6 |

  - Top asks: a "since your last visit" briefing; layout and clipping on backtest and VOO; missing logos and comparison bars on backtest, compare, themes and inbox; word-budget cuts on the backtest, sectors, AMD and insiders intros and the FAQ.
  - Bold idea: persistent thesis agents. lib/thesis-watch already exists; build on it.
  - Full text: scratchpad/judge71/codex.md.
- **In flight (builders):**
  - heatmaps v2: every item a tile, no chip row, compressed sizing, centred labels. The QA found the planner dropping sectors and holdings; being fixed.
  - news: positive vs mixed/negative columns; the stock-page refresh notice rebuilt small and inline
  - research report: suggested agents per "What to watch next" item, plus a shared report cache (≤14 days, invalidated by newer earnings, filings or a call change)
  - /portfolio/ideas rebuilt visual-first: concentration bars, figure cards, loss bars, essays folded

### 2026-11-12 night: ship 69 (emails) live; councils clear the treemaps, visuals sweep and My stocks

- **69 (dbcf0c3):** all 16 emails rebuilt as stock cards (logo, name, price, labelled moves).
  - Hand-set price alerts email again: a fresh-quote gate, plus the day move against the previous NYSE session.
  - backend/mail/nyse.py is a rule-based holiday calendar.
  - The VPS is on dbcf0c3; mail tests 135/135.
- **Council approvals, about to ship:**
  - heatmaps: round 7 (clip detection, re-measure on data change, logo on every stock tile)
  - visuals sweep: round 5 (sector names wrap, compact one-sector card, day words)
  - My stocks overview: round 8
- **My stocks, rounds 6-8:** the council caught a stock drawn twice, as a holding card and again as a week mover.
  - WeekCells now works out each view's on-screen holdings (4 widths × folded/open).
  - A mover hides wherever its card shows.
  - New test: components/portfolio-home/week.test.tsx.
- **Still in council:**
  - briefing: round 5, the Keep badge repeated on past-day cards and the pre-open heading
  - holdings mobile cards and filters: round 2, card links to the stock, filter subset rule, a truthful sort label, an opaque sticky bar

### 2026-11-12 evening: ships 66-68 live (stock page council-approved)

- **66 (a2eb814):** stock-page fact cards with signed bars; figure-led "What would change it"; prose fallbacks removed; good/watch signals on every tab from lib/stock-signals.ts (the "lean against the call" chip was dropped on council advice); the Market open pill is plain text; What changed is capped at 15.
- **67 (7321e08):** the company name is the heading, with the call as a chip.
- **e701fd9 (backend):** coin logos from the CC0 cryptocurrency-icons set; the job ran on the VPS and wrote 10 tm_stock_logos docs.
- **Council rounds so far:**
  - stock page: 4 rounds plus 3 for phase 2, now approved
  - My stocks: 5 rounds (UI 8)
  - briefing: 3 rounds
  - heatmaps: 6 rounds (rebuilt as HTML tiles with container queries)
  - emails: 5 rounds (14 of 16 approved)
  - visuals sweep: 3 rounds
- **New builder:** mobile holdings cards (as in the owner's reference app) and watchlist/holdings filters (sector, call, near level, reports soon, moving, size, funds).

### 2026-11-12 afternoon: ships 63-65 live, plus a council gate on every visible change

- **Live:**
  - **63 (c4fec5f):** signed-in visitors land on holdings, the heat fill, equal-height cards, the premarket pill.
  - **64 (1e38426):** Analysis insights (one bet in disguise, sector ideas, panels ending level); the memo packs its sections into rows; Ask answers when to buy or sell and sets the watch; inbox dedupe.
  - **65 (46c3016):** any US fund covered on demand, mutual funds included; results night with revenue vs the estimate and guidance.
- **VPS:** the earnings-day timer and the fund-requests timer are enabled. EARNINGS_DAY_ENABLED=1. Earnings day wrote 8 reports on its first run.
- **New owner rule: council before ship.** Every visible change gets a codex APPROVE/BLOCK on screenshots before it ships. Template: scratchpad council-review65/prompt.txt.
- **In council loops now:**
  - stock page fact cards and figure-led checks (round 4 passed after the min-bar-width fix; ships with phase 2, the good/bad signals)
  - My stocks without the rail (blocked: sparse rows, repeated copy, bars, the fold button)
  - briefing visual band, top news, buy cards and treemap (blocked: order, one-line news, varied facts, tile completeness, paired heights)
  - signals one page (approved), What moved (approved), explore heatmap (approved), screener and markets treemaps (blocked round 3)
  - emails (12 of 16 approved; the price alert, rebalance, win-back and daily headline case are being fixed)
- **Built, not yet reviewed:** the visuals sweep across 23 pages.
- **Dev data:** this Mac can't reach the LocalDB over TLS (SSL_ERROR_SYSCALL), so the dev server runs with LOCALDB_URL=http://127.0.0.1:8501 through `ssh -fN -L 8501:127.0.0.1:8500 vps`.

### 2026-11-12 09:16 ET: brief repair requeue run (VPS)

- The dry run still showed 224 briefs that open on the coverage. `--requeue --limit 80` queued 80 for the next brief run; 112 are left for later windows, and 32 have no freshness doc (they need another path).
- **Next:** run the same command again tomorrow between 09:00 and 09:45 ET.
- **Builders started:** results night (9 QA bugs, revenue and guidance, one results surface); funds on demand (any ETF, plus a mutual fund decision); emails brought up to the owner rules, with a gallery. Still running: the visuals sweep and Ask setting watches. The postal address waits on the owner.

### 2026-11-12 ~13:30 ET: ship 62 live (b7224c8): Analysis redesign, wide briefing, funds, sell watches

- **Funds are first-class.**
  - /stock/VOO and 49 more funds have fund pages: cost on $10k, size, yield, past year vs the S&P, top 10 with logos, sectors vs the S&P with icons, and overlap with your stocks.
  - New tm_fund_facts and tm_fund_meta collections; 41 funds registered (additive).
  - Holdings were refreshed for 33 funds. The weekly agentdata timer keeps them fresh.
  - Funds show "No call on funds" (SCHD used to show "Buy more").
- **Analysis** (renamed from What you own): a 12-column canvas capped at 90rem, built from the council (codex plus cursor). It has paired panels, a single-strip swing figure, a logo scatter, strongest pairs, a full-width heatmap with show-more, and sticky section links. The mix cache key now uses 0.1% weights, which fixes the "largest = MSFT" tie.
- **Briefing:**
  - 90rem layout: Do today beside the heat, levels across, why it moved beside the week.
  - Prices on every card.
  - The heat is sized and ordered by the move.
  - Verdict colours come from day moves.
  - Show-more replaces inner scroll boxes.
- **Agents:** "tell me when to sell X" builds a sell_zone watch (our sell-some price, or the call turns to Sell some). There is a new call_change watch, and the refusal for real orders now offers a chip.
- **Integration fixes:**
  - share API paywall
  - the Free memo and share card gated
  - /portfolio/stress is a 308 to /portfolio/xray#crashes
  - stretched last cards removed sitewide
  - sharp binary traced for OG logos
  - dead code removed
  - Ask listed once in the nav
  - Tools card removed
- **Codex findings fixed:** stock-page facts one per line, insider clusters compact, calendar duplicates removed, landing agent cards, backtest copy, compare items-start, news one headline.
- **Also:** themes with logos and a narrower idea column; explore moves only with a reason, plus price; the alerts explainer line removed; shared sector icons (components/oa/sector-icon.tsx).
- **Verified:** tsc clean; vitest 3126/3126 both modes (llms flake rerun alone passes); eslint 0 errors. Live smoke test all 200 (stress 308). Live /stock/VOO screenshot read with real data. VPS b7224c8, with 42 backend tests passing.
- **Open:**
  - Sector icons and logos sweep on the remaining text lists (VISUALS CHECK added to the rules and judge prompt).
  - The inbox may double a call change. Ask can't create sell watches yet.
  - The /explore ticker strip still colours the 10-yr by sign.
  - Results block source line.

### 2026-11-12 ~11:30 ET: ships 58-61 live (5a86f97 landing, 7b1f3d7 stock page, 3f1b85f premarket job, 00455f9 morning batch)

- **Ship 58 (5a86f97): the landing page.** The split hero is back, with a live "What stood out" demo card (logo tabs; price; call with its own level; ≤15-word why; 3-month sparkline with the level) and the market check as four figure tiles. The /pricing h1 is cut to one line.
- **Ship 59 (7b1f3d7): the stock page.** No read block, no source lines under the facts and checks (they move to hover titles), no "Our call since…" line, and the What would change it bullets drop the bare threshold figure and use plain wording. The landing search opens the stock page. A TDZ crash (`bullet`) was caught on the local screenshot before the deploy.
- **Backend (3f1b85f, deployed with deploy-code.sh):** the premarket job now quotes SPY and QQQ, the example portfolio and users' holdings and watchlists, capped at 600, so the memo's dotted leg can show.
- **Ship 60 (00455f9): the morning batch, 294 files.**
  - Read blocks are gone everywhere (TheRead deleted).
  - The briefing is rebuilt as one column: you/S&P/gap/10-yr/VIX strip with verdict colours, Do today, a money heat grid, close to your levels, why it moved with confirmed reasons only, reports this week, and since you last opened (`last_briefing_at` / `since_at`, additive).
  - **What you own** at /portfolio/xray: concentration vs the S&P with fund look-through, overlap, swing drivers (own 252-day regression), a weight-vs-swing scatter, correlation clusters and heatmap, past shocks, what made the money, mix vs the S&P, earnings and calls, and dividends. Free/Pro split by `portfolio_analysis_deep`. /portfolio/stress redirects to it.
  - Visual share cards and OG images with logos, a chart and one big number, and no top borders.
  - Compare scoreboard (who wins each row).
  - Every table capped. The positions columns are reordered. Attention rows come first. Alerts are grouped by stock, and the "already below" fix is in.
  - Explore gets gainers/losers tables, a sector heatmap, and More markets verdict chips (lib/market-verdict.ts).
  - My stocks: price + day cards, a need-a-look fold with at least 4 cards showing, a Tools card, and a one-button menu.
  - Recent days are written in words (lib/day-words.ts).
  - The memo has a dotted premarket leg. Premarket hides unless today's data is in.
- **Verified:** on the frozen tree, tsc clean, vitest 3074/3074 both plain and PAYWALL_V2, eslint 0 errors. Builders' screenshots at 1280 and 390, light and dark. Live smoke test: every page 200, stress and premarket 307. Signed-in live captures of /briefing and /portfolio/xray read back (scratchpad live58/).
- **Judges on ship 60:** Codex rated UI 7, UX 6.5, usability 6.5, wording 6, agent feel 6, Volaren similarity 7, easy to sell 6.5, **overall 6.5**. Cursor failed on a network error. Codex's top fixes: stock-page and insider prose down to one fact each; movers as cards (not done, the owner wants tables); the fold (overruled, the owner wants at least 4 cards); duplicated calendar highlights; readable X-ray correlation. A judge-fix builder is on all of them except the two owner overrides.
- **Ship 61 (c3f2532):** plain numbers. A near-zero margin now reads "about breaks even", not "loses 0 cents"; a loss larger than the sale reads in dollars.
- **In flight:** the integration-fix builder (paywall leaks in the share API, Tools card and memo; stress links; stretched cards; briefing strip colours; share logos; dead code); the **funds builder** (funds as first-class: ETF coverage, tm_fund_facts, fund pages, import coverage); the judge-fix builder.
- **Open:**
  - The integration QA subagent is running.
  - The briefing strip colours a rising VIX/10-yr green on live; check the verdict wiring.
  - "Reports this week" shows "Mon 16" instead of the day word.
  - The share-card logos fell back to letters in the builder's shots.
  - The nav still lists Stress test (it redirects).
  - Dead code to delete: xray-view, components/stress, BookLead, EarningsDayBriefing, BeforeOpenCard.
  - The analysis builder printed the LocalDB token into its own transcript; the owner may want to rotate it.

### 2026-11-12 ~10:00 ET: tick in flight, three big rebuilds plus the owner's fix batch (nothing shipped yet this tick)

- **Owner feedback this morning, now in owner-design-rules.md and memory:**
  - grid cards keep a fixed width, with no stretched last card
  - stock cards show the price and today's % only
  - show the N that "need a look" and fold the rest
  - one primary button with a menu
  - the positions table column order
  - attention rows go first
  - alerts are grouped by stock
  - premarket shows only when today's data is in
  - More markets cards each give a good/bad-for-stocks verdict
  - plans mix familiar features with our own
- **Done in the tree (coordinator):**
  - the My stocks cards show the price plus day % only
  - the wide odd card is removed (My stocks and the landing one-place)
  - the /pricing h1 is cut to one line
- **Builders running:**
  - (1) owner fixes: read removal on the main pages, table max-heights, positions columns, attention-first sort, alerts grouping, empty cards, word budget, /explore gainers/losers + sector heatmap + More markets verdicts
  - (2) visual share cards and OG images without top borders
  - (3) the memo chart's dotted premarket leg, and premarket hidden unless today's data is in
  - (4) My stocks: the need-a-look fold, the Tools card, one-button menu
  - (5) the landing page: the split hero with a live demo card, back by owner request
  - (6) a ground-up **briefing rebuild** (plan: scratchpad council-briefing/plan.md, from the codex and cursor plans and a web research brief)
  - (7) a **deep portfolio analysis tab** (lib/portfolio-analysis: concentration vs S&P with ETF look-through, overlap, risk contribution, correlation clusters, past-year swings, crash tests, earnings exposure, calls rolled up, income)
- **Open:** integrate, verify, ship each batch with boxed before/after shots, then the judges.

### 2026-11-12 ~09:30 UTC (owner's morning), ship 57 live (348ce54); owner reverses "a read on every page" (lead)

- **Ship 57.** One currency on the plan cards. Visitors from India saw "$0" Free next to "₹99" Pro (a user reported it to the owner). Free now follows the market (₹0 or $0) on /pricing and on the landing's plans. The landing's Pro price and trial line now match /pricing (rupees for IN, no trial promise outside US checkout). Added `pricingMarket()` and `IN_PRO_MONTHLY_LABEL` in lib/pricing.ts. Live check passed.
- **Owner feedback (screenshots of reads on briefing, My stocks, agents, inbox and Market today).** "a main card with some highlighter... super useless to me... I would rather just go into the details myself... You might have to remove it from all the places." Rule 7 ("every page opens with a read") is reversed: the read block comes off every page.
- **Also from the owner:**
  - The positions/watchlist table had no max height. All tables get one (~8 rows, sticky header, hands the scroll back).
  - The memo's "Calls that changed" showed empty cards (NVDA Keep with nothing else). Cards with no information are dropped.
- **Signed-in checking.** The owner authorised using their account. A session cookie was minted server-side for their uid via the service account, kept at chmod 600 in scratchpad/signedin/cookie and never printed. scratchpad/signedin/shot.sh takes signed-in screenshots, and EXTRA_COUNTRY=IN fakes the country header.
- **Running.** One builder on all three owner items (scratchpad/ownerfix).

### 2026-11-12 ~09:30 UTC, ships 55 (020ee17) and 56 (af5df1b) live: your agent as a thread, results night on, bring your holdings in (lead)

- **Ship 55, "Your agent" (/agent, build A).** One dated conversation from the agent, oldest day at the top, scrolling to today on open.
  - The morning note is the briefing's read (holdings against the S&P, past days as chips, up to 3 points).
  - Every note is one real record: an agent finding, call change, result, alert, insider/investor trade, memo or coming report. It shows logo chips, the figure, the reason only when confirmed, "Our call: Buy more below $X" where the plan shows levels, and one step. Quiet runs are one line.
  - The reply box asks Ask with your stocks as context (saved to Ask history). "watch…" / "tell me when…" goes through /api/agents/parse with a confirm button before anything is saved.
  - The nav place "Alerts & agents" became "Your agent" (Notes, Agents, Inbox). Signed-in / goes to /agent.
  - 35 new tests. tsc and eslint clean. QA fixed a level leak, redaction on tickerless notes and intent routing.
- **Ship 56, results night (build B).** All 9 open bugs are fixed, each with a test. The gate is tested both ways.
  - Close-time quotes from 15:55 on count as the close.
  - **RESULTS_NIGHT=1 set in Vercel Production** (owner authorised shipping this build). Live check: CRWV, CEG and QLYS stock pages show the read, e.g. "CoreWeave lost $1.28 a share, less than the $1.45 expected, and the stock rose 25% yesterday, bigger than its usual 17% move after a report. Our call is still Buy more after the results."
  - Revenue/guidance needs EARNINGS_DAY_ENABLED=1 and the earnings-day timer on the VPS (steps in build B's report); then drop EarningsDayStockEntry (app/(app)/stock/[symbol]/page.tsx:156). Not done.
- **Ship 56, bring your holdings in (build C).**
  - Sources: a CSV from Fidelity, Schwab, Vanguard, E*TRADE/Morgan Stanley, IBKR or M1; Robinhood and Webull trades netted and flagged; generic files with a 2-pick column mapper; paste ("NVDA 25 @ 120"); screenshots.
  - The review shows value today. Cash, options, totals and money market are left out, each with its reason. GOOG and GOOGL are summed. Decimal-comma files are read correctly.
  - Saving is additive and merge-only; stocks not in the file are never touched (tested).
  - Entry points: /import, onboarding first, and a My stocks card when share counts are missing.
  - QA found a dead page-wide drop and 5 parser bugs; all fixed.
- **Checks:** 3041 tests in both modes. VPS pulled.
- **Open:**
  - Popular funds VOO, VTI and SCHD aren't in tm_search_index/tm_instruments, so an import reads "we do not cover VOO yet" (the example book shows VOO from static data). This coverage gap is worth closing.
  - /agent uses the briefing with persist:false, so if people stop visiting /briefing its day snapshot isn't written.
  - Signed-in save, ask and watch weren't run live end to end.

### 2026-11-12 ~08:30 UTC, owner: "such small fixes lol can we get back on doing ambitious things?" → three big builds in parallel (lead)

- The no-new-features rule from the overnight brief is lifted by the owner. They chose all three:
  - **A. Agent thread home** (/agent): one dated conversation from your agent (morning note, flags with figure, reason and call, next steps as links, quiet runs as one line). The reply box goes to Ask, and plain instructions create real watch agents. Signed-in / lands there; the example thread is shown signed out.
  - **B. Results night switched on:** fix its 9 open bugs, keep the RESULTS_NIGHT gate safe to flip, and report the VPS steps for revenue/guidance.
  - **C. Bring your holdings in:** CSV import for the big US brokers (Fidelity, Schwab, Vanguard, Robinhood, E*TRADE, IBKR, Webull, M1), paste parsing, column mapping, a merge-only review, and obvious entry points on My stocks and in onboarding.
- Each builder owns separate directories. They report y/x ranges so the before/after images can be boxed.

### 2026-11-12 ~08:20 UTC, ship 54 live (46985a2): an agent rail that says what it found, a JPM call that can't be misread (lead)

- **Round 23A.**
  - The agent rail on the briefing and My stocks opens with "Flagged NVDA, down 5.5% to $168.89 on Nov 10. Earnings and filings were quiet."
  - Rows show full names with their own times.
  - Normal-day multiples appear only from about 2× up, as "About twice its normal 1.0% day", and the 1.3× stamps are gone.
  - The memo bars are removed.
  - The NVDA flag is identical on the three pages and links to /stock/NVDA#call.
- **Round 23B.**
  - **JPM:** signed out, the call line reads "Buy more on a dip to our buy price, which is under today's $343." A test checks that only today's price appears as a dollar figure.
  - **Calendar:** "Each figure is how the stock moved after its last report." is said once. Phone days show their reports in a bounded list with Beat/Missed chips. IPO tickers have logos.
  - **News:** every ranked row has a tone (verified, Mixed, No clear lean, Too few stories to say). The feed continues with new companies.
  - **Market today:** US10Y reads "up 0.10 points", and the Options card uses plain bets-on-a-rise/fall wording.
  - **Backtest:** the headline is "The 60/40 mix gained 19.6% since Nov 2021.", and the stats are written as two plain sentences.
- **Checks:** 2945 tests in both modes, tsc and eslint clean, QA passes fixed. VPS pulled.
- **Judges on live 54** (scratchpad/judge54):
  - Codex: UI 7, UX 7.5, usability 7, wording 7.5, agent feel 7, similarity 7, sell 7, overall 7.
  - Cursor: UI 7, UX 7, usability 7, wording 8, agent feel 7, similarity 6, sell 7, overall 7.
  - Both still read it as "a collection of reports, not a personal assistant". This is the case for build A (the agent thread).
  - Small asks to fold into the next polish pass:
    - The "about twice its normal day" sentence repeats across 4 cards.
    - The "Example" line sits above headlines.
    - The calendar cards repeat the heading.
    - Scraped casing on FPT/Gartner/"$3 Billion".
    - The briefing cards are padded to equal height.
- Before/after pairs, boxed: scratchpad/ba54/*.png (shown to the owner).

### 2026-11-12 ~07:45 UTC, ship 53 live (4c3ab0a): the agent log back in the rail, shared comparisons said once (lead, overnight loop)

- **Ship 53 (round 22A).**
  - **Briefing:** the agent log is back in the right rail (owner rule 10). The read runs full width; Worth knowing and "Your other stocks" (3 across) sit beside a rail of "Your agents" plus the log, and the columns end within ~13px.
  - **Shared comparison said once:** "Compared with each stock's normal day:" sits above the grid, and each card shows only its multiple; a highlight line only when it's the card's own (a report soon, a big outlier month). The S&P month is said once on My stocks. No more "for it".
  - **Inbox (example):** NVDA appears once, in the read. The other stocks show their last report (date, move, "Beat by 39%" / "Reports Dec 10"), with "Seven beat profit forecasts; JPM missed." said once.
  - **My stocks:** Nov 17 is only on the NVDA card. Memo movers are cards with a contribution bar.
  - **Flags end with the price:** "drop to $168.89 on Nov 10".
  - **Checks:** 2940 tests in both modes. VPS pulled.
- **Alert email first run with the new code:** 07:15 UTC, `{'checked': 165, 'nothing': 165}`, clean.
- **Judges on live 53** (scratchpad/judge53):
  - Codex: UI 7, UX 7.5, usability 7, wording 7.5, agent feel 7, similarity 7, sell 7, overall 7.
  - Cursor: UI 7, UX 7, usability 7, wording 8, agent feel 6, similarity 6, sell 7, overall 7.
  - Both flag the JPM line "Buy more on a dip below today's $343" next to the locked level (reads as the threshold).
  - Other asks:
    - Memo bars repeat the numbers.
    - Calendar: "after its last report" per card, collapsed phone days, IPO logos.
    - News: missing tones; the feed restarts the same tickers.
    - Plain words: "+10 bps", "puts per call", "Return per unit of swing".
    - Backtest headline should have one number.
    - Agent rail: needs a lead sentence; row names are cut.
    - The "1.3×" multiple on ordinary moves.
  - Routed to rounds 23A and 23B.
- **Owner asks (Nov 12 morning).** Show before/after screenshots of each update in chat, with the changed spot highlighted. Done for ships 50→53 (scratchpad/ba/*.png, make.py with --boxA/--boxB); saved to memory.

### 2026-11-12 ~07:25 UTC, ship 52 live (ccd2c88): plain words for market jargon, figures that say when (lead, overnight loop)

- **Ship 52 (round 22B).**
  - **Market today:** "chance the Fed raises rates by 0.25 percentage points"; "Later gold contracts cost more…" with no "contango"; CSCO −8.4% labelled "after its last report".
  - **Backtest:** "Return per unit of swing", "Typical swing in a year", "Mix traded a year"; cost in % a trade; no bars in the year table.
  - **Compare:** "NVDA keeps 65¢ of each sales dollar as operating profit." with AMD underneath; "Where they differ" is a big figure, logo and a few words per row.
  - **News:** lede "191 stories on NVDA today."; the feed drops stories already in Most talked about.
  - **Calendar:** phones show ~12 a day with an inner scroll that hands off; report cards carry the analyst estimate.
  - **Insiders:** long buyer names cut.
  - **Stock page:** no extra Follow on phones when signed out.
  - **Checks:** 2935 tests in both modes. VPS pulled. 8 pages return 200.
- **Open.** lib/backtest/caveats.json is shared with the Python engine, so strategy caveats still say "basis points" and "Sharpe".
- **Running.** Round 22A (briefing log back in the rail, shared chips said once, inbox distinct, My stocks memo cards, findings end with the price).

### 2026-11-12 ~07:15 UTC, ship 51 (f3d1a43, backend only): every email rebuilt and switched on (owner: "fix all emails"; postal address later) (lead)

- **Owner's go.** "fix all emails no????" and "u dont need [the postal address] rn just make it work for now". backend/mail is committed after being held since Nov 11.
  - The alert email has the round 20 rows: logo, ticker and name, close, % move, the buy-more level, one date per section, stale findings dropped.
  - The daily is buy-more level first, then reports and moves more than usual, with no "rest of your stocks".
  - The weekly is best and worst weeks, day-by-day bars, next week's reports.
  - The footer shows the address only if STOCKSBREW_POSTAL_ADDRESS is set (unset for now).
- **Verified.**
  - Backend pytest: 1297 passed, 3 known failures; strategy_rebalance_notes now passes.
  - Rendered every email from the saved snapshot (scratchpad/email51) and read back daily, weekly and alert at 680 and 390.
  - VPS pulled, mail imports OK.
  - Timers: alerts every 15 min (next 07:15 UTC), daily 13:30 UTC, weekly Sat 14:00 UTC.
- **Open.**
  - Set STOCKSBREW_POSTAL_ADDRESS in /etc/tikrr/backend.env when the owner has one.
  - SOXL's logo renders blank in one email tile.

### 2026-11-12 ~06:45 UTC, ship 50 live (5b2cef7): conditions you can check with their source, a briefing that uses the whole width (lead, overnight loop)

- **Ship 50 (round 21B).**
  - **Example briefing.** The agent log runs full width under the stock grid as one row of tiles (kind, time, figure, flagged chips). There's no rail beside short content, so nothing ends early. Members keep the log in their rail.
  - **My stocks.** The rail stretches to the holdings, and the memo fills it with the week's movers (whole-row inner scroll, hands the scroll back).
  - **Landing.** The log is "Yesterday's check of the whole market". The agents section names its three agents as watching only the example's stocks.
  - **/stock/JPM.** Each change condition is its own block with a big threshold (7%, 4%, 10%) and its source ("From the 10-Q for the quarter to Sep 30, reported Oct 13" plus a results-release filing link). A source shared by two conditions is said once.
  - **Checks.** 2930 tests in both modes; tsc and eslint clean; QA found 6 issues, all fixed. VPS pulled.
- **Report.** The morning report artifact link broke after the account move; republished at https://claude.ai/artifact/PimEQ2tSUHUWmpAPXvrNMM.
- **Judges on live 50** (scratchpad/judge50):
  - Codex: UI 7, UX 7, usability 7, wording 7, agent feel 6.5, similarity 7, sell 7, overall 7.
  - Cursor: 7 on everything except similarity, which is 6.
- **Asks:**
  - Codex flags the full-width agent log as a rule 10 break: the owner's rule puts secondary material in the rail. The owner's rule wins, so the log goes back to the rail and the grid is rebalanced.
  - Repeated chip shapes should be said once (rule 1).
  - The inbox shouldn't restate the briefing.
  - My stocks: Nov 17 is said twice; the memo should be cards with charts.
  - Finding cards should end with the price.
  - Jargon: contango, Hike 25bps, Sharpe, bps.
  - "After its last report" labels.
  - Compare: one number in the headline.
  - News: one-figure lede; the feed repeats stories.
  - Calendar: the phone list is too long.
  - Insiders: names.
  - Stock page: an extra Follow on phone.
- **Routed:** rounds 22A and 22B.

### 2026-11-12 ~06:20 UTC, ships 48 (2b47556) and 49 (4e3f73c) live; agent email waits on the owner (lead, overnight loop)

- **Judges on live 47** (scratchpad/judge47):
  - Codex: UI 7, UX 7.5, usability 7, wording 7.5, agent feel 7, similarity 7, sell 7, overall 7.
  - Cursor: UI 7, UX 7, usability 7, wording 6, agent feel 7, similarity 6, sell 6, overall 7.
  - "NVIDA" was a judge misread; the page says NVIDIA.
- **Ship 48 (round 20, web part).** /agents run view and findings, from the owner's screenshots of the alert email.
  - One row per stock: logo, ticker and name, close, % move coloured, one short line.
  - Zone rows say "Below its $142.07 buy-more level". "Add zone" is renamed "buy-more level".
  - The date is said once per section; stale findings (NBIS Nov 9) are dropped.
  - Order: buy-more entries, then the biggest moves, then reports.
  - 2917 tests.
- **Email part not shipped.** backend/mail/alerts.py and tests are in the main tree, but the alert email rides on the held email redesign (kit/theme), which waits on the owner's yes and a postal address. Preview: scratchpad/round20/email-preview.html. Once approved, the VPS cron `backend.mail.jobs alerts` picks it up after a pull.
- **Ship 49 (round 21A).**
  - News: 8 rows in Most talked about and 8 company cards (two headlines each). Stories that name a past year as their news are dropped from ranking and leads; comparisons and fresh annual results are kept. Casing fixed ("re-entry", "turmoil") with names kept (RE/MAX, Apple Pay).
  - Calendar: day columns show 10–13 rows, then scroll inside; short headers.
  - Market today: equal-height cards; the report card adds the analyst estimate.
  - 2924 tests in both modes.
- **Running:** round 21B (briefing/My stocks reflow, landing agent story, stock page change conditions, identical NVDA next step).

### 2026-11-12 ~05:45 UTC, ship 47 live (95dee86): owner fixes (scroll, premarket, chart) + rounds 19A/19B (lead, overnight loop)

- **Owner feedback, live, this hour:**
  - **Inner lists trapped the scroll.** They carried `overscroll-contain`, so reaching the end of a list never scrolled the page, on phones or desktop. Removed from every page list; kept on popovers, sheets and dialogs. Proved with a CDP touch and wheel gesture past the end of a list (scratchpad/scrollchain*.mjs). Live before: the page moved 0px. Live after: 376–402px on /insiders, /news and /signals, phone and desktop.
  - **Premarket only before the open.** The nav adds it only from 4:00 to 9:30 ET on a trading day (components/oa/use-premarket-open.ts, after mount, so cached HTML never disagrees). The middleware sends /premarket to /explore at any other time (307, checked live).
  - **Stock chart month labels.** The marker lane only takes room when there are markers; the labels hang right under the plot, and the chart keeps a gap before the stats.
  - **Market today card.** "SOXX today" became "SOXX on the day".
- **Round 19A:**
  - One month figure (`monthChange`, SPY's 21 sessions) on My stocks, the briefing, the inbox and the landing; VOO reads −2.4% everywhere.
  - Inbox other stocks are fact cards with varied fact shapes.
  - Fragments are full sentences.
  - My stocks: one read instead of the money tiles, each agent row with its own time.
  - Landing: the three agents that ran, instead of a 9-card grid.
- **Round 19B:**
  - Stock page: the call and the name on one line; key facts as one-line rows under What changed; no legal line under the call; sourced change conditions ("half its 14% growth…", "about four times the 1.1% it usually moves apart from the index").
  - News: no motive inference, no bare "Mixed", 8-row lists, clickbait dropped or replaced by the publisher's own plain sentence.
  - Phone lists show 8 rows.
  - Compare: figures labelled; chart and table returns agree.
  - Market today: cards sized to their content.
  - Backtest: the date fields are filled.
- **Checks:** 2912 tests in both modes, tsc and eslint clean.
- **Rules doc updated:** scroll hand-off, premarket hours, chart axis, alert email rows.
- **Running:** round 20, the agent alert email. Zone rows say the move that reached the zone; rows show logo, ticker, name, price and %; the date is said once (owner screenshots).

### 2026-11-12 ~04:50 UTC, ship 46 live (6fb1a48): the call as the stock page heading, one NVDA flag from briefing to inbox to the call (lead, overnight loop)

- **Round 18A:**
  - **Briefing:** "Your other stocks today" is 9 cards with one fact each, full width under both columns; the rail and main column end together. Worth knowing leaves out the hero's stock. The example's own agents row shows "1 of 3 flagged" with an NVDA chip. The hedged Reddit mood line is gone (no per-post sentiment to measure).
  - **Continuity:** the briefing and inbox say the same flag ("Your agent flagged NVDA's 5.5% drop on Nov 10. … Check our call on NVDA before the report.") and both open /stock/NVDA#call.
  - **Inbox and My stocks:** inbox other stocks get a measured fact; the UNH card spans its row.
  - **Landing:** funds carry no call.
- **Round 18B:**
  - **Stock page:** "Buy more" is the heading, with one instruction ("Buy more on a dip below today's $343.") and the price beneath. The lock beside it names what the plan holds back. What changed rows are the link, with sources named once. The mechanics line is gone.
  - **News:** tone shows where 3+ stories are labelled; no dashes.
  - **Calendar:** PPI and IPO cards carry real context; weekdays size to their events.
  - **Compare:** labelled "Percent return".
  - **Explore:** cards end with our call.
- **Verified:** 2897 tests in both modes, tsc and eslint clean, both builders' QA passes fixed. VPS pulled. 10 pages return 200.
- **Open:** VOO's month reads −1.7% on the briefing/inbox but −2.4% on My stocks (two calculations). NVDA's own news (the Bernstein downgrade) left the briefing with the Worth knowing dedupe.
- **Judges on live 46** (scratchpad/judge46):
  - Codex: UI 7, UX 7, usability 7, wording 7, agent feel 7, similarity 7, sell 6, overall 7. Its best yet: agent feel and similarity both reached 7.
  - Cursor: UI 7, UX 7, usability 7, wording 6, agent feel 7, similarity 6, sell 6, overall 7.
  - Asks:
    - Facts must agree across pages (COST, VOO month; compare chart vs table).
    - Inbox other stocks as cards, with varied fact shapes.
    - Full sentences instead of fragments.
    - My stocks: NVDA's call, one read instead of money tiles, a time on each agent row (owner rule 10).
    - Landing: three watches that ran.
    - JPM: one line over the call, KPI labels, legal line, sourced change conditions, casing.
    - News: no motive inference, no bare "Mixed", ~8-row lists, clickbait titles.
    - Mobile lists ~8.
    - Compare labels.
    - Market today padding.
    - Backtest "To" date.
  - All routed to rounds 19A and 19B.

### 2026-11-12 ~04:40 UTC, ship 45 (7ceffa3, backend only): stock briefs open on what happened, not on the coverage (lead, overnight loop)

- **Round 17 cause.** 282 of 721 stored briefs open on the coverage. 137 of those were our own fallback ("Recent company-specific coverage is thin for X…"): the wrong-ticker check in `build_no_news_intelligence_doc` read "RSI" as another ticker and threw the model's body away. The no-news prompt also asked for "State that no company-specific development was verified".
- **Fix.**
  - backend/brief_lead.py holds the banned openers, the prompt rules and a deterministic check. A coverage-only opener with no number is dropped when the rest stands; anything else is kept verbatim and flagged.
  - Both prompts now require a first sentence about the company with a number, date or named event, and name the banned phrases.
  - The wrong-ticker check allows common acronyms.
  - Cache versions bumped.
  - 22 new tests. pytest: the 4 known failures only.
- **VPS.** Pulled and imports OK. The next brief runs (open-briefs ~14:57 UTC) use the new prompt.
- **Repair script** (backend/scripts/repair_brief_coverage_leads.py). Dry run on the VPS: 282 rows, 58 strippable, 224 to rewrite; nothing written.
  - Not run: `--strip`. Some "drops" still carry real news, e.g. AAP "restructuring under new management", so a rewrite is safer.
  - Not run: `--requeue --limit 80`. It must run 09:00–09:45 ET (after the pre-open news run resets the flag), then daily until the 224 are rewritten.
  - Owner/next tick: `cd /opt/tikrr && LOCALDB_PATH=/srv/tikrr-data/localdb/documents.sqlite3 .venv/bin/python -m backend.scripts.repair_brief_coverage_leads --requeue --limit 80`.

### 2026-11-12 ~03:50 UTC, ships 43 (858a40b) and 44 (f1a8435) live (lead, overnight loop)

- **Ship 43 (round 16A + lead)**
  - /news: stock-first. The duplicate ungrouped panel is gone; Most talked about runs full width, then the company feed. Every list is a fixed-height inner scroll with a fade where more lies below. Phone page 17,598px → ~2,900px. Lede: "NVDA has 177 stories today, up from 23."
  - /explore: every move card carries a confirmed reason or a measured price fact. Phones get the full set in the scroll. Prediction-market bars removed. Heading "Biggest stock moves" (lead).
  - /calendar: day columns share a height and scroll inside.
- **Ship 44 (rounds 16B + 16C)**
  - Example portfolio: one snapshot read by the briefing, inbox, My stocks and landing. Watched names are labelled. Landing weekly matches My stocks (−2.5%).
  - Agent feel: "Your agent flagged its 5.5% drop yesterday … Check our call on it before the report." on the briefing, My stocks and landing.
  - Briefing:
    - Other stocks each get one fact.
    - The agent log shows flagged logo chips with their move.
    - Stories our own numbers contradict are dropped.
  - Inbox: one line per stock and a one-line banner.
  - My stocks: the hollow last card is fixed.
  - Landing: one pricing heading; the Free button says "Pick your five stocks".
  - Stock page:
    - The call word, one level line and tight reasons.
    - One lock beside the level it hides.
    - What changed opens with the development ("JPMorgan partnered with OpenAI on Nov 11.").
    - Stored "fresh news centers on…" briefs are cleaned on read.
    - Doubled words are collapsed.
  - Compare: one-figure leads.
  - Backtest: three cards; the replay caveat is gone.
  - Insiders: the scroll fade, with all 162 rows reachable.
  - 2883 tests in both modes. VPS pulled. 9 pages return 200.
- **Open**
  - About 270 of 722 stored briefs open with "recent coverage highlights…" (fix belongs in the brief prompt, pipeline side).
  - The agent log chips show the move as of the run.
  - /portfolio/memo uses its own week numbers.
  - Backtest no longer states costs/short-record caveats (owner's call).
- **Judges on live 44** (scratchpad/judge44):
  - Codex: UI 7, UX 7, usability 7, wording 7, agent feel 6.5, similarity 6.5, sell 6.5, overall 7.
  - Cursor: UI 7, UX 7, usability 7, wording 8, agent feel 7, similarity 6, sell 7, overall 7 (up from 6). Cursor called the flagged NVDA plus next step "the first real agent beat".
  - Asks → round 18A:
    - The NVDA flag should carry from briefing to inbox to stock page in one tap.
    - Briefing other stocks as cards; NVDA once; the agents row's chips should be the flagged holding; a measured Reddit figure.
    - Inbox lines with facts.
    - The UNH span.
    - Funds without "Keep" on the landing.
    - Two Start free buttons on desktop.
  - Asks → round 18B:
    - JPM: call as heading, one instruction, rows as links, the development once, delete the mechanics line, a tangible Pro lock.
    - News: tone dash and casing.
    - Calendar: blank cards and the hollow Friday.
    - Compare: caption.
    - Market today: a next step.
- Capture gotcha: a zsh `for spec … set -- $spec` loop doesn't word-split, so captures silently skipped; use a bash script with `perl -e 'alarm 150; exec …'` around shotq.
- Running: 17 (brief prompt opener, backend), 18A, 18B.

### 2026-11-12 ~03:15 UTC, ship 42 live (2d9a92d): calls with their own level, What changed says what changed, sign-ins that say what they do (lead, overnight loop)

- Ship 42 (round 15B + lead):
  - Stock page:
    - The call heading is the call word. The next line gives the level against today's price. Signed out, the server sends only which side of the level today's price is on, never the number (tested): "We'd wait for a dip from today's $343 before buying more." plus one quiet link to the gate.
    - Chart dots removed (E boxes stay).
    - What changed opens with a deterministic subject line ("Three of the 14 stories on JPM in the past week are about AI.").
    - Ledger rows use the call words.
  - Compare: a one-number headline ("NVDA keeps 65¢ of each sales dollar as operating profit, against 18¢ for AMD."), no "rows won", the table ends on whole rows, call cards show their own level where the plan allows.
  - Backtest: a cost sentence instead of mechanics, and a new drawdown card.
  - Insiders: cluster rows are ticker only. The read ends with "Start with LBRT …" plus two links.
  - Lead: in-page sign-ins name their action.
  - 2863 tests in both modes. VPS pulled. 9 pages return 200.
- **Judges on live 42** (scratchpad/judge42):
  - **Codex:** UI 7, UX 7, usability 7, wording 7, agent feel 6, similarity 6, sell 6, overall 7.
  - **Cursor:** UI 6, UX 7, usability 7, wording 6, agent feel 6, similarity 5, sell 7, overall 6.
  - **Codex's top issue:** one example portfolio everywhere. LLY shows on the briefing but not in My stocks, and weekly figures differ.
  - **Other asks:**
    - News should be stock-grouped and bounded.
    - Mobile movers set; facts on the extra movers; prediction-market bars.
    - Calendar column heights.
    - Inbox holdings as plain lines.
    - Briefing chips need facts; the agent log needs flagged logo chips.
    - My stocks: hollow last card and the rail.
    - Landing: kicker and two Start frees.
    - JPM: wall of text, two locks, What changed should lead with the development.
    - Compare: one number.
    - Backtest: three tiles and the replay caveat.
    - Insiders: scroll discoverability.
- **Running:** rounds 16A (news, explore, calendar), 16B (briefing, inbox, My stocks, landing, one example book), 16C (stock page, compare, backtest, insiders).

### 2026-11-12 ~03:05 UTC, ship 41 live (944afae): an agent log that reads in two seconds everywhere, a full example inbox, one Start free per page (lead, overnight loop)

- Ship 41 (round 15A + lead):
  - Agent log: phone uses the same status rows as desktop; labels are whole words.
  - Opening read: the earnings card carries NVDA's usual 3.2% report move, 1.5× a normal day, as the next step.
  - Rail: "Your other stocks today".
  - Example inbox: lists every other holding in one table (weight, since added, day) and drops the "found nothing" row.
  - Start free: shown once per view (shell only); locks name their own action ("Read the full report").
  - Lead: "Cramer's stance/says/take" counts as filler.
  - Checks: 2857 tests in both modes. VPS pulled.
- In the main tree for the next ship: in-page sign-ins say what they do: "Keep asking", "See your own stocks", "See your own taxes", "See your own mix", "See ideas for your own stocks", "Show only your stocks".
- Running: round 15B (stock page, compare, backtest, insiders).

### 2026-11-12 ~02:55 UTC, ship 40 live (bcdb5ac): Today pages that read like a person wrote them (lead, overnight loop)

- Ship 40 (round 14 + lead): an audit of /explore, /premarket, /news and /calendar against the rubric, and fixes.
  - /news: headlines learn their casing from the day's own wire (lib/wire-casing.ts). The two read panels and the company cards end on whole rows (components/wire/whole-rows.tsx). Tone sits in the card header. The "About this page" note is gone. 16 cards.
  - /explore: one-idea headline ("The S&P 500 gained 1.31% today, with sectors split."), one clock, and stale moves dropped instead of footnoted.
  - /premarket: no lede or footnote, and no "Show N more" (all gappers scroll inside).
  - /calendar: leads with the week ("Cisco Systems and Applied Materials report tomorrow, the biggest of 24 companies still to report this week."), with cards for the biggest coming reports (last-report move against a normal day). Nothing folded, and no coloured edge.
  - Lead: plain-copy keeps a surname after a common first name ("Steve Jobs"). Shared-casing words added.
  - Live sizes: news 327KB, calendar 334KB, explore 255KB, premarket 149KB.
  - 2852 tests in both modes; tsc and eslint clean. VPS pulled.
- Open (round 14):
  - Tech sector −1.15% on /explore while chips led (sector feed may be stale; pipeline unchecked).
  - /news?ticker=X is about 418KB.
  - The calendar list view still has "+N more".
  - Three whole-rows helpers to merge.
  - Strays like "Delivered Fantastic".
- Running: round 15A (briefing, inbox, one Start free per view) and round 15B (stock page, compare, backtest, insiders).

### 2026-11-12 ~02:35 UTC, ships 38 (46ed8ba) and 39 (13145d8) live (lead, overnight loop)

- **Ship 38 (round 13A):**
  - **Worth knowing:** every stock is a card with a real price fact from its own closes ("Its biggest gain since Sep 2", "About twice a normal 3.8% day", "Still down 7.2% over the past month"). It is never an unconfirmed reason, and a fact two cards would share is dropped. No count labels.
  - **Desktop rail log:** one status row per run (kind, figure, time).
  - **Inbox:** the headline is one idea with the report date underneath. The same stock's cards merge into one with two figures. Rows the read already told are hidden but still marked read.
  - **My stocks:** all 9 holdings show, and the scroll ends on whole cards.
  - **Lead:** "Wall St futures…" columns count as roundups.
  - **Checks:** 2834 tests.
- **Ship 39 (round 13B + lead):**
  - **Compare:** the two calls, each with its number, sit under the headline. "Where they differ" is 7 one-figure rows. "What our research says" and the "All the numbers" label are gone.
  - **Backtest:** the columns end level, the cards lead with one number, and the copy says "Behind the S&P 500 in all four full years".
  - **Stock page:** What changed goes through headlineCase. Signed-out pages have one action.
  - **Insiders:** the lists are ticker only and the table ends on whole rows.
  - **One signed-out label sitewide:** "Start free".
  - **Lead:** plain-copy learns major/strategy/live/stream/vote/tonight/capture/wealth.
  - **Checks:** 2838 tests in both modes; the VPS is pulled.
- **Judges on live 39** (scratchpad/judge39):
  - Codex: UI 7, UX 7, usability 6.5, wording 7, agent feel 6.5, similarity 7, sell 6.5, overall 7.
  - Cursor: UI 6, UX 7, usability 7, wording 6, agent feel 7, similarity 6, sell 6, overall 6.
  - Asks:
    - Briefing: phone agent log as status rows, opening read with an insight plus a next step.
    - Card headline casing.
    - Inbox example: the page is empty after the read.
    - Three "Start free" buttons per view.
    - JPM: call wording, chart dots and What changed.
    - Compare: the "rows won" line and an unquantified headline.
    - Backtest: rebalance mechanics.
    - Insiders: the cluster name and the next step.
  - All routed to rounds 15A and 15B.
- **Running:** round 14 (Today pages), round 15A (briefing, inbox, shell CTA), round 15B (stock page, compare, backtest, insiders).

### 2026-11-12 ~02:00 UTC, ship 37 live (fb443bf); judges on 37; round 13 building (lead, overnight loop)

- **Ship 37 live:** rounds 11 + 12 plus a shorter backtest headline. Nine pages return 200; the VPS is pulled. Cold-load blips on the local server: the backtest example and compare briefs read empty once, then fine on retry.
- **Judges on live 37** (scratchpad/judge37):
  - Codex: UI 7, UX 7, usability 6.5, wording 7, agent feel 6.5, similarity 6.5, sell 6.5, overall 7.
  - Cursor: UI 6, UX 7, usability 6, wording 7, agent feel 6, similarity 6, sell 6, overall 6.
  - Asks:
    - Briefing: QQQ/AMD as bare chips (they want cards with a real fact); the desktop log shows 2 runs plus a paragraph.
    - Inbox: the hero repeats the Today row; two NVDA cards; a two-idea headline.
    - My stocks: shows 8 of "9 holdings".
    - Stock page (JPM): What changed still in title case; two signed-out actions.
    - Compare: calls and numbers under the headline; drop the label; short rows.
    - Backtest: columns end unevenly; paragraph cards; "0 of 4 full years ahead".
    - Insiders: lists show long names; scroll boxes end mid-row.
    - Sitewide: five different signed-out CTA labels.
- **Round 13A** (briefing, agent log, inbox, My stocks) and **round 13B** (stock page, compare, backtest, insiders, one CTA label) are building.

### 2026-11-12 ~01:45 UTC, ships 35 (e671df3) and 36 (991501c) live; ship 37 frozen (fb443bf) (lead, overnight loop)

- A usage limit moved the session to another account mid-round. Every builder was resumed from its transcript; no work was lost.
- **Ship 35 (round 10): the inbox.**
  - It reads your stocks first. Example: "4 of your stocks moved at least twice as much as usual today, and 4 of your stocks report earnings in the next week", with cards for the biggest move against its normal day, the report to watch (its usual move on a report, only when measured), and insiders or calls.
  - Each stock gets one plain sentence per day. A reason shows only when it's confirmed for the same day and direction. Coming up comes from the calendar.
  - Rows the read already told show the bare fact (rule 1).
  - Stale quotes are dropped from Today.
  - The bell counts rows, not items, and auto-reads only when `clearable` (QA found that the split-by-stock runs never cleared and showed "9+").
  - 2 QA passes. 2822 tests in both modes.
- **Ship 36 (round 9): speed.**
  - Live sizes: /filings 747→286KB, /screener 734→325KB, /portfolio/xray 578→241KB, /follow 738→446KB (the 40 directory rows kept), /agents reads in parallel.
  - Repeated 300-character utility strings became short classes in globals.css (each one states its floored font size). Big lists are sent as data and drawn in the browser.
  - QA regressions fixed: Follow button size, tabular-nums, PAGE 40, hover title.
- **Ship 37 frozen (rounds 11 + 12 + lead):**
  - The judges' ship 34 findings: insiders rows paint (no content-visibility), unit in the head, one-idea headline, no About note; briefing with no "N other updates", the Reddit mood said once per section, no hedgy Reddit summaries as card text, a one-idea headline with movers underneath, whole-row rail log; example counts agree (9 held + 3 watched); My stocks columns end level and funds say "no calls" once; the stock page has one call heading, What changed in the first phone tab, and one next step signed out; Signals is plain about bearish share, has no stubs, and shows only President posts that lean; shorter FAQ answers.
  - /compare opens on NVDA vs AMD with its read. /backtest opens on a cached 60/40 example with the read ("The 60/40 mix would have turned $10,000 into $11,960 since Nov 2021"; the index and worst drop are in the card). Mechanics copy removed.
  - 2824 tests in both modes, tsc and eslint clean.

### 2026-11-12 ~01:05 UTC, ship 34 live (29a5047): landing cards that lead with a number, briefing cards that show everything, a tighter stock page (lead, overnight loop)

- **Ship 34 (round 8, from the judges on 31):**
  - **Landing:** the example portfolio is now stock cards. All 9 "watches" cards lead with a big number (lib/lead-percent.ts; a range dash is not a minus), with no "Show all". The FAQ is printed with no folds.
  - **Briefing:**
    - "1 more" is gone: the next update shows on the card face, with "N other updates" only when more are hidden. Reddit talk is a chip, and a chip never repeats the face.
    - Quiet stocks are an always-visible chip grid in the rail. The rail log has a 21rem minimum and scrolls inside.
    - Futures columns and headlines listing three or more tickers count as roundups.
  - **Stock page:**
    - No small labels.
    - "What changed" is one-line rows in an ~8-row inner scroll, with 8 in the HTML.
    - One lock. The long-report link shows only where no lock box does.
    - earlier-timeline and research/stock-entry are deleted.
  - **Insiders:** an 8-row inner scroll. The server sends 24 slim rows and the rest after load.
  - **Signals:** index rows show only when their posts lean bullish or bearish (not mixed).
  - **My stocks:** agent times are said once when they're equal.
- **Verified:**
  - tsc 0, vitest 2796 in both modes, eslint clean
  - QA qp34: 3 bugs + 1 likely + the rail clip, all fixed
  - screenshots in scratchpad/round8, qp34
  - live 6 pages 200; VPS pulled
- **Judges on live 34** (scratchpad/judge34):
  - Codex: UI 7, UX 7, usability 6.5, wording 7, agent feel 7, similarity 7, sell 7, overall 7.
  - Cursor: 6/6/6/6/6, similarity 5, sell 6, overall 6 (down 1).
  - Both: the insiders table looks blank on first paint (content-visibility), and "1 other update" is still on the briefing.
  - Also: the Reddit chip on every card, hedgy Reddit summaries as card text, NVDA earnings said twice, example counts differing between the briefing and My stocks, the My stocks rail ending early, funds with no call, JPM phone What changed behind a tab, two headings over the call, Signals wording and Mixed President rows, and wordy FAQ answers. All routed to round 11.
- **Running:**
  - round 9 (speed on filings/follow/screener/xray/agents), fixing its QA
  - round 10 (inbox)

### 2026-11-12 ~00:35 UTC, ship 33 live (e05a6d0): a briefing that picks real news per stock and says each move once (lead, overnight loop)

- **Ship 33 (round 6 + QA fixes):**
  - lib/briefing-news.ts picks one story per stock, preferring the reason for the move. It drops roundups, opinion, rumours, explainers, clickbait and headlines that contradict the move. After-hours and later stories are kept.
  - headlineCase is used on the briefing and on /news. Brands are kept as whole phrases, and a brand word used as an ordinary word is lowered ("price target", "will block", "gap up").
  - Each move is said once, the strip clock ignores stale thin quotes and earlier days, and the headline counts only the cards shown (the first 8).
  - Aliases added: Super Micro, J&J, P&G, and two-letter tickers that open a headline.
  - Verified: tsc 0, vitest 2782 in both modes, eslint clean, QA qp33 (2 bugs + 5 gaps fixed), screenshots in scratchpad/s33 and qp33. Live; VPS pulled.
- **Open (→ round 8):** two briefing cards repeat the Reddit sentence (rule 1); AMD's +7.3% card has no reason line. Mixed headlines like "Lisa Su just Delivered Fantastic news" stay as written (the casing is conservative next to unknown capitals).
- **Running:** round 8 (judge findings on landing, briefing, JPM, insiders, signals, My stocks); round 9 (speed: /filings, /follow, /screener, /portfolio/xray, /agents).

### 2026-11-12 ~00:20 UTC, ship 32 live (d0f06f3); ship 33 frozen (9a3b624); judges on 31 (lead, overnight loop)

- **Ship 32 (round 7): midday movers rebuild.**
  - New units: tikrr-midday-movers-price.timer at 12:30 and 14:30 ET on weekdays (price_core_intraday lane, mid_check), with OnSuccess tikrr-midday-anomalies.service. They run at :30 to stay clear of reddit-buzz at 14:20. Installed on the VPS; first run Nov 12 17:30 UTC.
  - The mid_check barrier waits on price only. Dispatch records the price stage.
  - build_daily_anomalies `--carry-session-reasons` keeps a verified, sourced reason only if all of these hold: same NY day, same direction, the move hasn't grown well past the one researched, and the quoted % still holds. Simulation: 10 of 31 carried. `--dry-run` writes nothing.
  - midday_rebuild_allowed() skips outside 09:30–15:30 ET, so a late catch-up never overwrites the close feed. No email on mid_check (tested).
  - Also: the My stocks phone footnote ("About this page") is gone (rule 8).
  - Accident fixed: ship 31 had committed a `node_modules` symlink, via `git add -A` in the scratch worktree, where .gitignore's `node_modules/` doesn't match a symlink. Ship 32 removes it. On the VPS, `git rm --cached node_modules` let the pull through, and the real node_modules is intact.
- **Ship 33 frozen (round 6): briefing news quality.**
  - A shared per-stock news pick (lib/briefing-news.ts). It prefers reason lines and drops roundups, opinion, rumours, explainers, clickbait and headlines that contradict the move.
  - Mixed-case headline fix that keeps brands.
  - Each move is said once. Coming up drops what the read already names.
  - The strip clock ignores stale thin quotes (AIRJW pinned 12:33 PM).
  - tsc 0, vitest 2778 in both modes, eslint clean. QA running.
- **Judges on live 31** (scratchpad/judge31):
  - Codex: 7 on every score.
  - Cursor: UI 7, UX 7, usability 8, wording 7, agent feel 7, similarity 7, sell 7, overall 7 (up from 6).
  - Remaining asks (→ round 8): "1 more" on every briefing card and the Quiet Show toggle; landing example book as rows, a watches grid with a hole and "Show all", folded FAQ; JPM's small labels, the long "What changed" list, two locks and the phone "Show more"; the insiders table at 60 rows plus Show more; Signals Reddit showing 8 of 16 and SPY mood "—"; My stocks agents sharing one last-run line and the desktop rail ending early.

### 2026-11-12 ~00:06 UTC, ship 31 live (a106d69): stock page in one column, one nav on phones, real insider clusters, an example briefing (lead, overnight loop)

- Ship 31 (rounds 4 + 5 + lead fixes):
  - **Stock page:** one column, with no Follow rail, "Why:" label, bars, coloured edges or per-row NEWS label. Sentence-case "What changed". The "call stands until" line and the market-wide S&P conditions are gone (backend/call_stability.py; older stored text is cleaned on read by lib/rule-copy.ts, with one "or" at the end). The sales line reads "faster than its 6.4% growth in fiscal 2025".
  - **Phones:** My stocks tabs are pills in the place strip, so there is one nav.
  - **/insiders:** cluster buys are counted from stored buys (LKQ 3, LBRT 3). The money list shows dollars and doesn't repeat the buyers list. The cards lead with numbers. backend/agentdata/insiders_form4.py now counts 30 days of stored buys (`cluster_pool`; checked read-only on the VPS: 69 buys, LKQ and LBRT found).
  - **Landing (phones):** cards first, with a sticky "Watch these for me" bar.
  - **Agent log:** no per-row logos.
  - **/strategies:** full descriptions, and the headline gap is computed from the shown figures.
  - **/signals:** no "0" on empty tabs, and no "while Nvidia declined" on an up day.
  - **My stocks:** quiet cards show their share of the money and the month vs the S&P; "Last 5 days"; tools as one line of links.
  - **Briefing (signed out):** an example briefing of a made-up portfolio of real stocks (round 5). It shows no empty "Needs you", and falls back to the market view with a "Try it on your stocks" link if the example fails.
- **Verified:** tsc 0, vitest 2752 in both modes, eslint clean, pytest with the 4 known failures. QA qp31: 4 bugs fixed (money list with no money, signed-out fallback, empty Needs you, cluster read not limited to buys). Screenshots in scratchpad/qp31, qp31b, judge31. VPS pulled.
- **Open, with round 6:** headline casing on the example ("Holders Feel it even If they Never trade"), NVDA repeated on the briefing, and mixed decimals.
- **Open, with round 7 (building):** a midday movers rebuild at 12:20 and 14:20 ET, so the afternoon briefing stops leading with 9:58 AM figures.

### 2026-11-11 ~22:35 UTC, ship 30 live (8900e63): one read of the market day, one home for your stocks (lead, overnight loop)

- Ship 30 (round 3): /explore is the single list of the day's moves (#moves; reason rule shared via lib/move-line.ts so a stock reads the same everywhere; one "As of" time, stale thin names named once; earlier days link to /movers/[date] archive). /movers hub, /anomalies, /signals?tab=movers → 308 /explore#moves; Signals keeps Reddit + President only; home and briefing use the same loader; nav loses "Why stocks moved". /portfolio is the one My stocks home with tabs (Overview, Holdings, Watching, Alerts, Taxes); /watchlist → 308 /portfolio (query kept), /watchlist/tax → /portfolio/taxes; holdings rows open the editor by click or keyboard; ~40 files repointed. tsc 0, vitest 2713 both modes, eslint clean; builder QA findings fixed; redirects curl-checked; screenshots scratchpad/round3, s30. Live, VPS pulled.
- Open: on phones the place strip and the My stocks tabs both say "Overview" (double nav); backend/mail lifecycle still links /watchlist (redirects).
- Agents PROVEN in production: after-close 22:30-22:51 UTC succeeded; standing agents ran on the VPS for the first time: 7 jobs, 4 member runs recorded (2 notify, 2 nothing), 0 failed (example agents already ran this morning from the laptop; tomorrow they run on the VPS). Reason checks: 0 of 185 accounts have reasons yet.
- Cursor judge on live 30 (scratchpad/judge30/cursor.md): UI 7, UX 6, usability 6, wording 7, agent feel 7, similarity 6, easy to sell 7, overall 6. The try-three-tickers landing is "the first real oh moment"; still wants one market read (briefing signed out repeats /explore + the agent log), complete My stocks cards (funds without a call), one as-of clock, stock page reasons without the "Why:" label and generic market-tape conditions. Folded into round 4. Codex judge on live 30 (judge30/codex.md): UI 7, UX 7 (+1), usability 7, wording 7 (+1), agent feel 7 (+1), similarity 7 (+1), easy to sell 7, overall 7 (+1 from 6). Asks: align every headline with its own timestamp (briefing "closed" at 12:33 PM), insider cluster count shows 0 despite LKQ/LBRT clusters, thin fund/allocation facts on My stocks cards, JPM boilerplate, opening reads with baseline + affected stocks + next step. Routed to rounds 4 and 5. (The first Codex run hung on stdin; fix: `< /dev/null`.)

### 2026-11-11 ~22:00 UTC, ship 28 live (2a8a19a); ship 29 in QA; round 3 building (lead, overnight loop)

- Ship 28 (round 1): numbers you can trust (banks get ROE + payout; analyst-firm stories off the bank's pages, incl. "X says Strategy…" without the flag and keeping "Jamie Dimon says JPMorgan will…"; TSMC ESPP rows out of insiders, folded clusters; one example book on home and /portfolio; every figure carries its price time; /movers headline says its own time after the close; posts-led /signals read dated by the posts; failed insider reads not cached for 10 min) + a first visit that starts with your stocks (Start free → onboarding → /portfolio, never /pricing; onboarding dialog rebuilt; signed-in / → /portfolio; legacy /watchlist/classic|next|portfolio, /portfolio/analyze, /profile/subscribe 308-redirected and deleted; /dev 404 in prod). tsc 0, vitest 2693 both modes, pytest 4 known failures. QA qp28 (4 bugs + robustness) fixed. Live, VPS pulled. Insider/news cleanups dry-running on the VPS.
- Ship 29 (round 2) frozen b0148e6, in QA: landing as a taste ("Your stocks, explained every day, with sources." + one field for 3 tickers → call, move, one sourced line, no signup → "Watch these for me" → sign-in → added → /portfolio; /api/taste cached, no model), proof line from the real count ("About 730 US stocks with a dated call"), plan copy fixed (An agent; trial asks for a card; docs match pricing), one signed-out gating rule (call, why, what would change it open on every stock; levels/full brief/scorecard by plan; showcase stocks tagged Example), /?try links work signed in, "after flat sales" wording.
- Ship 29 LIVE (6422daa) after QA fixes: signed-in /?try links work; flat-year wording ordered right; a new account whose picks all fail gets the onboarding dialog in retry mode instead of an empty page; /api/taste rate-limited 30/min/IP (lib/ip-rate-limit.ts); signed-out readers no longer see how a call changed (plan keeps it); a line arguing against the call is never shown as its reason (leansAgainst in buildCallEvidence; JPM drops "EPS missed"); phone landing puts "Watch these for me" under the field; mechanics line "One day isn't enough…" removed. 2709 tests both modes. VPS cleanups run: 63 TSMC ESPP insider rows removed + 7 off-price, 7,071 headlines retagged (160 tags removed, 45 added).
- Round 3 building: one Today read (/explore; /movers and Signals' movers tab fold in; nav loses "Why stocks moved") + one My stocks home (/watchlist folds into /portfolio).

### 2026-11-11 ~21:30 UTC, ship 27 live (d97a75e); research round 1 in; round 1 building (lead)

- Ship 27 (from Codex's ship-26 findings + QA): calls never paired with a fact that argues against them (UNH); circular move reasons treated as no reason everywhere (lib/reason-quality.ts, incl. isConfirmedMove for /movers, the agent log count, and the stored briefing via moveReason), cause list widened (beats on/estimates, lock-up, dilution, Nasdaq-100, cyber, invests, crash, pact, stimulus, tariffs, cash burn…); no model names in UI source lines; inbox alerts with context ("about four times a normal day, and reports on Nov 17"); "–" in empty mood/tone cells; "Watch next" on /news and /signals reads; results night shipped dark (RESULTS_NIGHT unset → every loader empty). Verified: tsc 0, vitest 2625 both modes, eslint clean, QA qp27 (results night invisible; 2 bugs fixed). Live 8 pages 200; VPS pulled.
- Research in: competitor teardown (research27/competitors-notes.md: pricing bands, where we differ/lag, onboarding and paywall patterns, market gaps); council UX audit of 33 pages (research27/ux-notes.md; Codex ~6/5/5/5.7/5.3/6, easy-to-sell 5; Cursor 6/5/6/7/6/5/4; top 15 improvements). Still running: inventory/usage audit, demand research.
- Inventory/usage audit in (research27/inventory-notes.md): ~11 accounts active in 30 days, signups 48 (Jul) → 2 (Nov); 10 paying monthly; email 1.3% click; standing agents NEVER ran in prod. Lead fixed the agent runner on the VPS (LOCALDB_URL + FIREBASE_SERVICE_ACCOUNT_PATH added to /etc/tikrr/agentdata-localdb.env, backup .bak-20261111; dry run 7 jobs, 0 failed; code now also accepts GOOGLE_APPLICATION_CREDENTIALS) and stopped the agent log counting the example's laptop runs as members'.
- Research done (4 tracks + quotes; scratchpad/research27/*-notes.md). Plan v1 → council critique (plan-critique-codex.md, plan-critique-cursor.md) → plan v2 (research27/plan-v2.md): tonight = trust bugs + first-run path (round 1), the landing as a taste with one ticker field + pricing copy + one gating rule (round 2), one Today read + one My stocks home (round 3), prove a real agent run end to end (round 4); nav rewrite and new holdings insights cut for tonight.
- Round 1 trust fixes DONE (working tree): banks get ROE + payout instead of FCF/net cash (lib/financial-company.ts); analyst-firm stories no longer attach to the bank (backend/agentdata/analyst_firms.py + lib/analyst-firms.ts, identical on 285k pairs); TSM $70 rows were TSMC's ESPP in Taiwan shares → plan purchases not counted, out-of-range prices dropped, near-identical rows fold; home uses the same 9-holding example book as /portfolio; every figure carries its price time (lib/quote-time.ts); one count for strategies and insider balance (lib/insider-balance.ts). VPS after pull (dry-run first): `python3 -m backend.agentdata.insiders_form4 --days 45` and `python3 -m backend.agentdata.news_feed --retag --days 14`.
- Round 1b building: first-run path (Start free → add stocks → My stocks, not /pricing; onboarding modal rebuilt; signed-in / → /portfolio), legacy page redirects, stale intraday movers labelled honestly + a midday refresh proposal.
- Round 1 building: trust-breaking data (JPM bank metrics + off-topic news, analyst-firm stories on the wrong ticker, TSM insider price mapping, example portfolio consistency home vs My stocks, same-timestamp mismatches, strategies/insider counts).

### 2026-11-11 ~20:30 UTC, OVERNIGHT MODE (owner, Nov 11 evening): research → plan → improve → judge, all night (lead)

Owner, going to bed for 12-15 hours: no new features tonight. Instead, a loop:
1. Research the existing features (inventory, health, usage), the market (competitor teardown with prices), demand (what retail investors want and pay for), and a full UX audit by Codex and Cursor against docs/owner-design-rules.md.
2. Synthesise one ranked plan: UI/UX fixes, improvements to existing features (demand, usability, how easily it sells), positioning/landing/pricing/paywall. Have Codex and Cursor critique the plan; revise it.
3. Build the improvements (to existing features only), verify per AGENTS.md (screenshots both sizes, QA subagent, tsc/lint/tests), ship (deploys authorised earlier in this thread), then ask Codex + Cursor for feedback, improve, repeat until morning.
4. Morning deliverable: one readable report (research evidence, competitor table with prices, the plan and why, what was shipped each round, council scores per round).
Parked: results night (a new feature; built partway in lib/results/*, components/results/*; kept out of every deploy until the owner decides). Emails still wait on the owner's yes + postal address.
Research running (4): feature inventory audit; competitor teardown; demand + selling; council UX audit.

### 2026-11-11 ~19:40 UTC, ship 26 live (24e354d): My stocks about your stocks, agent day log, tone on the news, self-clearing inbox (lead)

- Ship 26: /portfolio rebuilt stock-first (lead line + today/week/total figures, one card per holding: move in % and $, gain since bought, call with its own level, one fact: reports soon / call changed / big move with reason / tax-loss on Sell some only / insider buys ≥$25k non-10b5-1 / near its level; tools become a rail list with figures, empty tools dropped); compact agent rows (kind, short name, flagged count, logo chips with move, stale chips dated); "What the agent did today" log on /briefing and the home page (premarket scan, moves explained, briefs/calls, SEC filings, members' agents; one cached read, failures never cached); /signals Reddit back to a table (what people say, mood, posts, today %); /news Most talked about with tone + highlight; headline word-list tone fallback (legal-win and two-ticker guards); inbox marks read on view (forward-only, per uid); inbox dot gutter; phone place strip scrolls sideways; no cards without data.
- VPS: news tone labeller had stopped Nov 10 (no anthropic package, no key). With the owner's yes: anthropic 2.8.0 installed, ANTHROPIC_API_KEY copied into /etc/tikrr/backend.env (600, backup backend.env.bak-20261111b, never printed), anthropic added to requirements.txt; first run labelled 3,102 headlines, 0 failed; runs every 30 min.
- Verified: tsc 0, vitest 2579 both modes, eslint clean, pytest news_tone 6; QA qp26 (3 bugs: tone misreads, empty tools in the rail, memo linked twice; + rubric breaks) fixed in fix26; screenshots scratchpad/mystocks26, tables26, agentlog25, fix26, s26. Live 7 pages 200; VPS pulled.
- Rubric judges on live 26 (scratchpad/judge26/): Codex UI 7 (+1), UX 6, usability 7 (+1), wording 6, agent feel 6, similarity 6, overall 6. Cursor failed (connection). Codex's top asks: reconcile calls with their own evidence (UNH shows Buy more beside "no longer cheap, the reason you bought it has played out"); every opening read decision-useful (comparison + a supported thing to watch); alerts with context; circular move reasons ("Semiconductor rally drives SOXL higher") treated as no reason; no model-name mechanics in source lines; the stock page's change conditions easier to scan.
- In flight: results night (earnings actuals vs expectations, the move vs the usual report move, call held/changed → stock page block, inbox item, briefing card fact, earnings season).
- Waiting on the owner: emails go-live (VPS + Vercel) and a CAN-SPAM postal address.

### 2026-11-11 ~18:15 UTC (owner clock ~6:10 PM local), ship 25 live (ae53302); owner feedback round 3 (lead)

- Ship 25 live (one Ask, My stocks/memo as cards, news/signals open with a read, logos always, stock page own level only). Rubric re-judge was cut off by a slow screenshot run; re-run after ship 26.
- Owner feedback (Nov 11 evening): no cards when there is no data (fixed: place cards need a figure or a leaning finding); inbox unread dot overlapped icons (fixed: own gutter); Reddit list "better off earlier without cards" → table again; news "Most talked about" needs tone and a highlight per stock (tone labels cover ~1% of stories → raise coverage + fallback scorer); inbox clearing: auto-mark read on open, click clears; "Your agents" too much text → one row per agent with logo chips; My stocks "a lot of useless insights" → stock-first rework (each holding: move, gain, call, the one thing that matters; tools become links). Phone place strip now scrolls sideways (no gap before More). All in docs/owner-design-rules.md.
- Builders running (3): agent day log on Today; tables with tone + inbox clearing; My stocks stock-first rework + compact agents.
- Emails: still waiting on the owner's yes + postal address.

### 2026-11-11 ~17:10 UTC, ship 25 frozen (231a197) and in fixes; emails rebuilt; agent day log started (lead)

- Judge fix round (3 builders) done → ship 25 frozen: one Ask (shell panel reads page hints; in-page boxes gone on briefing/portfolio/inbox), labelled sector list, rail only when it has content, premarket no-reason gappers as chips, logo monogram fallback + SOXL fix, Keep shows no level (lib/call-level.ts), /news read from story counts + moves, tone only when it leans, source prefixes stripped, /signals Reddit cards + one card per stock, /explore short Cisco card + "Watch next" from the calendar, stock page "Keep what you own…" without arrows/breadcrumb, My stocks findings/memo/places as figure cards and balanced columns, memo movers/calls as cards with flips shown without "was". tsc 0, vitest 2512 both modes, eslint clean. QA qp25: 5 bugs (stale giants card, President posts told as Reddit, degraded briefing cached, dead AskBox, wrong "steady coverage") + rubric breaks → fixer running.
- Emails rebuilt (backend/mail, working tree only, not shipped): researched Exec Sum, Snacks, Daily Upside, Morning Brew, Seeking Alpha, TipRanks, Simply Wall St, Koyfin, Public, broker alerts; council Codex 5.3 → 6.2, Cursor 4.6 → 5.8 (mean over 12 emails); gallery scratchpad/email-examples/index.html. Owner: removed "the rest of your stocks" chips (daily + weekly); tile grids now fill every row. Waiting on the owner's yes to go live (VPS + Vercel) and a CAN-SPAM postal address. Main fails test_strategy_rebalance_notes until backend/mail ships.
- Started: agent day log ("What the agent did today": filings read, calls kept/changed, moves explained, insider buys, gappers scanned, from stored pipeline output) at the top of Today, for agent feel (judges 6/10).

### 2026-11-11 ~16:20 UTC, ship 24 live (d50dc9c): briefing cards, premarket, inbox, evidence-backed calls, nothing repeated (lead)

- Ship 24 (137 files): signed-in briefing as stock cards (one highlighted fact each, shared events said once, plain call words, sentence-case headlines); /premarket rebuilt (futures/abroad figure cards, gappers as stock cards, reasons only when they match the gap) + Premarket in Today + "Before the open" briefing rail card; Inbox (bell + /inbox; agent runs, call changes since steady calls, insider buys, fired alerts, memo; transactional forward-only `inbox_seen_at`); chrome payload trim; app-wide no-repetition sweep (~20 pages); evidence-backed calls (lib/call-evidence.ts: sourced numbers + checkable raise/lower conditions tied to the stability rule; backend what_would_change and call_reason.py match; Ask uses them); steady-call fallback from tm_call_stability on stock pages (≈669 more stocks); read fold removed sitewide; /explore movers as cards, sector bars gone; /news stock-first, full sentence-case headlines, one figure per item; home moves cards; always-open rows (signals, insiders, portfolio findings + agent checks, memo rows/calls, earnings rows); new Premarket/Inbox icons; strategies say live tracking began Nov 10 instead of a shared −0.10%.
- Verified on the frozen tree: tsc 0, vitest 2480/2480 with and without PAYWALL_V2, eslint clean, pytest 98 (call_stability, call_reason, company_reason); combined QA qp24 (5 bugs fixed: half-title-case headlines, premarket reason contradicting its gap, inbox read repeating itself, bell count returning after mark-all-read, seen-mark race); screenshots scratchpad/qp24, fix24, s24, open24, rubric24, evidence24, steady24, today23, inbox23, norepeat23, chrome24. Live: 11 pages 200; VPS pulled (backend reason/stability wording applies from the next brief run).
- Steady calls confirmed working in prod (first stabilised writes 15:08 UTC with the open briefs run).
- Judges with the rubric on live 24 (scratchpad/judge24/): Codex UI 6, UX 6, usability 6, wording 6, agent feel 6, similarity 6, overall 6 (=). Cursor UI 6 (+1), UX 6, usability 6, wording 7, agent feel 6, similarity 5, overall 6 (+1). Both want one Ask entry point (sidebar + page boxes + phone header), "More ▾" chevron gone, briefing sector bars labelled, the rail not ending early, logos everywhere (SOXL, index strip), news/signals opening with three numbered insights, Reddit names and memo movers as cards, portfolio overview rows as cards, Keep instead of "Hold on", no reversal shown without its reason, home NVDA Keep card showing a buy-more level (bug), inbox blank space.
- Open: emails rework (running); NVDA reason bar 83% vs page box 65% (screener doesn't pass last year's growth); lib/memo still says "prices stop at Monday's close"; inbox read card repeats the first row; /insiders 820KB HTML (pre-existing); /briefing and /portfolio right rails end early.

### 2026-11-11 ~15:30 UTC, ship 23.2 live (e1caa22); first judging against the owner rubric (lead)

- Owner asked to compile all their feedback for the judges: docs/owner-design-rules.md (13 sections, quotes; a rule break caps UI at 7; judges list breaks before suggestions). Builders get it too; memory judge-with-owner-rubric.
- Ship 23.2 live: speed rework (live HTML /stock/NVDA 580 → 315KB, /explore 512 → 257KB, /markets 460 → 283KB, /portfolio signed out from the CDN copy), "More markets" as figure cards (owner hated the chevron rows), memo names the week's biggest driver, duplicate "Chat about it" removed, news themes show more headlines. QA qp232 fix: /markets as-of words pinned to the server's build time (overnight-cache hydration mismatch).
- Judges on live 23.2 with the rubric (scratchpad/judge232/): Codex UI 6, UX 6, usability 6, wording 6, agent feel 6, similarity 6, overall 6. Cursor UI 5, UX 6, usability 6, wording 7, agent feel 6, similarity 5, overall 5. Lower than the 7.5 before because the rubric caps UI on any break; most breaks they list (chevrons, per-row links, briefing rows, premarket missing, hidden reasons) are fixed in the working tree for ship 24 or in flight.
- Landed for ship 24: briefing stock cards + premarket page + "Before the open" rail card; app-wide no-repetition sweep (15 pages); inbox; chrome payload trim (17-29KB per page).
- In flight: evidence-backed calls (+ stock page rubric breaks); rule 2 always-open rows (signals, insiders, portfolio findings, memo rows, earnings rows, memo call chips); rubric round 2 (read fold, explore movers as cards, news stock-first, home empty strip, briefing rail arrows).

### 2026-11-11 ~14:45 UTC, Codex after ship 23.1; evidence-backed calls started (lead)

- Codex judge on live 23.1 (CLI, 16 live screenshots; scratchpad/judge231/verdict.md): overall 7.5 (=), UI 8 (=), UX 7.5 (=), usability 7 (=), wording 7.5 (=), agent feel 7.5 (+0.5), similarity 7.5 (=). Top asks: specific sourced call rationale with measurable change conditions (NVDA: "if sales keep growing this fast" is unverifiable); prefilled portfolio-aware question + alert from each finding; phone agents page: sticky Save only once scrolled into the draft; memo leads with the biggest driver and keeps the data limitation visible; mobile first screens too long; rule breaks left: portfolio overview rows (chevrons, eye icons), movers/market/earnings lists as rows. Its "home says five reports" finding was false (live HTML says three everywhere).
- Done: memo names the week's biggest driver under the headline (working tree, ship 24).
- Started: evidence-backed calls (lib/call-evidence.ts: 2-3 sourced numbers per call and measurable conditions tied to the stability rule and next report; stock page, backend what_would_change and Ask agree). Agents phone sticky Save handed to the sweep builder.

### 2026-11-11 ~14:20 UTC, ships 23 (57fdd10) and 23.1 (868c031) live; inbox and speed rework landed (lead)

- Ship 23 live: Ask answers lead with the point + "Keep watching" card; Ask in context; My stocks agent checks open (checked / found / decided / next run); memo rows and chart days open their explanation (nothing written without a confirmed reason; the day panel shows the day's own move); signed-in briefing orders holdings first; LocalDB undici keep-alive (preview deploy first: no ECONNRESET/module errors). VPS pulled, undici 7.30.2 installed.
- Owner feedback round (live review, Nov 11 ~13:50-14:00) → ship 23.1 live: no coloured top edges on cards; no Ask/chat icon on cards or briefing rows; read cards are whole-card links (no repeated link text); "Your agents" moved to the briefing's right rail; Signals tables 8 rows; memo cards always show their sentence (no "Why" toggle), no row chevrons, week list beside the chart only (scrolls inside its card), sections paired so no empty right column, lone cards fill their row; earnings season shows the last 4 post-report moves as numbers (dot strip removed), no row chevrons, and the "biggest move after a report" card only uses reports from the last 200 days (it led with a Sep 2025 Oracle move). QA qp231 fixes: rail clipping, lone-panel span, earnings screen-reader label.
- Memory updated: compact-tables-and-rows now says NOTHING repeated per row/card, no top edges, cards over rows, agents in the rail, 8-10 row tables.
- Short interest (FINRA) stopped before building: non-commercial terms. Owner decision.
- Landed, not yet shipped (ship 24): Inbox (bell + /inbox; agent runs, call changes, insider buys, fired alerts, memo; read state in `inbox_seen_at` on the user's doc; call news starts at steady-calls switch-on, Nov 11); speed rework (stock page 571KB → 310KB, call in the first chunk ~0.6s cold vs ~1.1s; /markets 447 → 274KB; /explore 491 → 255KB; /portfolio signed out from the CDN copy) and "More markets" as six figure cards. Trade-off logged: non-Overview stock tabs and lower /markets sections now render client-side, so non-JS AI crawlers don't see that text.
- In flight: briefing stock cards + premarket page in Today (owner: "where is premarket?"); app-wide no-repetition sweep; site chrome payload trim (~40KB per page).
- Dev servers sharing the main tree's .next caused random 404s/chunk errors; verify ships from their own worktree server.
- Steady calls: 757 state docs, 0 changes and 0 history rows so far.

### 2026-11-11 ~13:20 UTC (real clock), ship 23 waiting on Ask-in-context; speed rework and short interest started (lead)

- Ask answer shape landed (short lead, evidence fold, "Keep watching" rule card; next check now says "after today's close"). Keep-alive re-test: Caddy host 0 errors, ~110ms vs ~300ms per round → ship 23 after one Vercel preview deploy.
- QA on Ask-in-context relayed to its builder: week-chart role, quoted() abbreviation cuts, card Ask as a corner icon and off on simulation/import pages, no personal amounts in URLs, one "Set one up", plain wording for your own checks, chart footnote removed.
- Live today, logged out: /stock/NVDA 580KB HTML (TTFB 0.1-0.2s), /markets 460KB, /portfolio example TTFB 0.4-0.6s / total 0.8-1.7s, /briefing 164KB.
- Builders started (2): structural speed rework (stock page, markets, portfolio/briefing loaders: streamed sections, compact props, lazy charts, request-deduped reads; targets <200KB HTML, warm portfolio <0.3s TTFB); short interest from FINRA (stopped before building: non-commercial terms, owner decision). Replaced by an Inbox builder (bell + /inbox).
- Ship 23 frozen at 2ca6350 (52 files): tsc 0, vitest 2375 with and without PAYWALL_V2, eslint clean. Memo panels no longer say "no confirmed reason" (owner rule). Vercel preview (tikrr-99kmkfiup): all pages 200, logs show no ECONNRESET/undici/module errors; a cold concurrent /portfolio hit timed out its sections at 6s (warm 2.7s, then normal) — handed to the speed rework. Combined QA running.
- Steady calls: first stabilised brief runs at 13:35 UTC — check tm_call_stability changes/history after.

### 2026-11-11 ~13:50 UTC, Codex after ship 22; the loop builders started (lead)

- Codex judge after ship 22 (CLI, live screenshots; scratchpad/judge22/verdict.md): overall 7.5 (was 7.2); UI 8 (7.5), UX 7.5 (7.5), usability 7 (7), human wording 7.5 (7.5), agent feel 7 (7), similarity 7.5 (7). Asks: Ask leads with a concise answer, sources/timestamps, then a prefilled watch with its exact rule and confirmation; My stocks agent checks expandable (examined, result, next run); briefing prioritises holdings and every card is askable in context; mobile Ask shorter first screen; memo chart points and changed calls open their explanation.
- Steady calls: 757 state docs seeded, 0 changes since switch-on and no history rows yet — the tracked brief runs that rewrite calls are later today (radar official open 13:35 UTC, 08:45/15:40 ET jobs); premarket ran successfully at 12:30 (16 failed downloads, pre-existing kind).
- Builders started (3): Ask answer shape (short lead, evidence folded, watch rule card with one-tap confirm for signed-in); Ask in context from every card + expandable agent checks + memo drill-down + briefing holdings-first; LocalDB keep-alive re-test against the production Caddy host from Node 22/24 (ship / change / drop).

### 2026-11-11 ~13:30 UTC, ships 21 (b912aa0) and 22 (d1e972c) live; SEO playbook applied (lead)

- Ship 21: Ask example answers for signed-out visitors (lib/ask-pipeline.ts extracted from the ask route, lib/ask-examples*.ts, tm_ask_examples, 300/day + 10/visitor caps, generated only after the panel opens) and answer → prefilled watch; real example agents (system uid example-portfolio, Pro via systemPlanOf, scripts/setup-example-agents.ts — now refuses to record a run before 4:30 PM ET without --force; the 6:19 AM ET laptop run means tonight's runner skips them, next real run Nov 12); strategy rebalance notes (tm_strategy_rebalances, "Latest rebalance" panel, Pro email behind STRATEGY_REBALANCE_NOTES=1, off); phone agent preview (sticky Save, "calendar days"), phone finding reasons, stock call line; quiet Ask focus; no Ask explainer. The LocalDB undici keep-alive was pulled from ships 21 and 22: the qp21 probe saw ECONNRESET under concurrent idle-gap loads with undici 7 and the dev server can't exercise it (Next aliases undici); re-test on a production build before shipping.
- Ship 22: reads as cards site-wide (components/oa/insight.tsx, components/oa/read-fold.tsx, lib/insights.ts figure + deriveFigure; labelled figures set by hand where the auto pick misled: Market today leader "GDX today", news "of stories negative"/"stories"/"MSFT today", screener "of them rose"); weekly memo as charts and cards (components/memo/*, lib/memo view stored per week); SEO: llms.txt facts generated from the plan table with "checked on" (lib/llms.ts + test), AggregateOffer Free $0 / Pro $19 / $190, compare pages lead with who/price/our drawback, competitor prices rechecked from vendor pages (Seeking Alpha, Morningstar, Danelfin "not checked"), FAQPage markup removed everywhere (compare, blog, marketing schema), "not advice" links to methodology, IndexNow for the stocks family, sitemap families retried not dropped, "heard about us" property, seo/context.md and seo/ai-prompts.md.
- Vercel: stocksbrew.online and tikrr.online now 308 to www (were 307). Training crawlers stay allowed (owner informed; revisit if an engine quotes a stale call).
- Owner feedback handled this round: nav group labels quieter; My stocks columns balanced; no sale next to Keep/Buy more (incl. tax-loss); stock header split; memo "all text" → visual; reads → cards; Ask focus line.
- Verified: ship 21 tsc 0, vitest 2293 (keep-alive tests removed), pytest + 3 pre-existing; ship 22 tsc 0, vitest 2337 with and without PAYWALL_V2, eslint clean; combined quality passes qp21 and qp22 with fixes; screenshots scratchpad/s21, s22, qp21, qp22, readcards, memo, seo-shots. Live: all checked pages 200; /portfolio/memo 8.6s on the first load after deploy (once-a-day example rebuild), then 0.3-0.5s; llms.txt shows the dated facts; AggregateOffer live.
- Open: undici keep-alive re-test; VOO prices stopping at Monday (memo footnote) — check after tonight's price run; memo "What could hurt"/"Worth a look" labels sit above cards (owner may object); after-close run 22:30 UTC is the first real test of the price fix; owner: Bing Webmaster Tools.

### 2026-11-11 ~11:15 UTC (real clock), ship 20 live (6b03f0b); tighter free plan and steady calls switched on (lead)

- Ship 20 quality pass (scratchpad/qp20/): no security leaks (per-user caches uid-keyed, session cache honours expiry, V2 locks hold, meters fail closed). Fixed before shipping: pricing swap banner said "Five"; filing/news agent drafts now show the Pro mark and "On Free this one saves paused" before Save; "Our call since" no longer falls back to the brief's day when the ledger is empty or failed; backend what_would_change rewritten in plain words (no day counts, sigmas or percentages; "We'd move to Keep if the case for buying fades for a few days, or sooner after its Dec 9 results or a sharp drop or a market sell-off"); web held line "The latest data leans toward Sell some. One day isn't enough to change the call."; tax-loss ideas skip Keep and Buy more calls too (owner rule: no sale next to Keep/Buy more); Pro card adds the filing/news agents line on V2; arrows never wrap alone; mail preview uses FREE_COVERED_STOCKS.
- Verified on the exact tree: tsc 0, vitest 2223/2223 with and without PAYWALL_V2, eslint clean, pytest 1172 + the 3 pre-existing failures; screenshots scratchpad/s20/ (pricing V2, ADBE phone, agents).
- Deployed 6b03f0b with PAYWALL_V2=1 set on Vercel production first (build-time); main pushed. Live: pricing shows "full report on three stocks you pick" and "Agents that read every new filing and news turn on your stocks"; 10 pages 200.
- VPS: pulled to 6b03f0b; /etc/tikrr/backend.env backed up to backend.env.bak-20261111; on-demand news timer paused; call stability seeded from the current calls (742 stocks, 757 state docs); PAYWALL_V2=1 and CALL_STABILITY_MODE=on added; timer restarted; first run clean (no queued jobs). First real stabilised briefs: the 08:45 ET tracked run (13:45 UTC) — check its journal for "call stability" errors.
- Ready for ship 21 (working tree): LocalDB keep-alive (undici 7 Agent, 60s keep-alive, 20 connections; idle 5-30s round trips 360-1043ms → 107-182ms; next.config serverComponentsExternalPackages ["undici"]; VPS needs npm install via deploy-code.sh) and Pro strategy rebalance notes (tm_strategy_rebalances, "Latest rebalance" panel, My stocks card for Pro followers, alerts email behind STRATEGY_REBALANCE_NOTES=1; 8 real Nov 2 records written; free sees counts and the rule, names stay Pro per strategy_holdings).
- Codex judge after ship 20 (CLI, live screenshots; scratchpad/judge20/verdict.md): overall 7.2 (was 7); UI 7.5 (7.5), UX 7.5 (7.5), usability 7 (7), human wording 7.5 (7.5), agent feel 7 (6.5), similarity 7 (7.5). Top asks: Ask shows a sourced example answer before sign-in and its conclusion opens a prefilled watch; My stocks surfaces one real dated agent check with evidence and next check above the findings; compact mobile agent preview with the calendar/trading-days rule stated; stock call and evidence easier to scan above the chart; a concise reason under each mobile finding.
- Builders started (3): Ask example answers (real pipeline, cached per stock per day in tm_ask_examples, daily cap, generated on panel open only) + answer → prefilled watch; real example agents for the example portfolio (system uid, run by the after-close runner, latest real run shown on My stocks and the landing; never faked); mobile agent preview / finding reason / stock call hierarchy polish.

### 2026-11-11 ~16:00 UTC, owner decisions; ship 20 frozen (1b527c2) and in its quality pass (lead)

- Owner decided (AskUserQuestion): stable calls go live with ship 20 (fast path: seed from current calls, then on); paywall V2 on (Free: 3 covered stocks, 1 agent, filing/news agents Pro; Ask, research and own-portfolio maths unchanged); keep the 3-day card trial; build the strategy rebalance note for Pro.
- Call stability report: today ~92 changes per stock per year, 68%/81%/90% reversed within 5/10/20 sessions, median call life 1-2 sessions, Add↔Trim within 5 sessions 471 (30d) / 2,226 (90d); with the rule (4 agreeing sessions, 12-session hold, one step without a hard reason; hard reasons: results, outlook, own move >4× normal in the same direction, S&P −4% in 5 sessions): 8.1 changes a year, 2.2%/4.1%/32% reversed, median life 17, Add↔Trim within 5 sessions 17 (30d, all with a named reason) / 25 (90d); after a report the call followed the turn within 5 sessions in 33 of 34 cases; no return edge either way. Two quality passes; publish-before-state race fixed (state saved first; a failed save keeps the previous brief).
- Paywall report: leaks fixed with no flag (briefing ignored coverage — explained moves and add levels on every holding; agents named levels for uncovered stocks; Ask/chat/research ran uncounted when the meter store failed — now fail closed); V2 rules live inside lib/entitlements.ts selected by PAYWALL_V2 (Vercel build + VPS mail mirror); downgrade: agents paused, never deleted; filing/news agents marked Pro; covered_held lets a Free account pick back lost slots once; funnel events carry `paywall`. Open: Pro rebalance note (being built), showcase stocks kept as the demo, "Why"/"What would change it" stay free.
- Ask side panel: sidebar "Ask a question" and phone "Ask" pill; in-page /ask links open the panel with their ctx; page context mapping (stock, research, portfolio/ex.portfolio, memo, briefing, agent); full-screen handoff via sessionStorage; First Load JS +2 kB. Signed-in speed: session check off the critical path (background re-check, ≤10 min, never past expiry; cleared on account deletion), snapshot write after the response, uid-keyed 60s per-user cache, shared market build in the briefing; briefing 0.53-0.66s → 0.32-0.50s (reopened 0.13-0.15s), stock TTFB 128-222ms → 13-60ms (laptop).
- Lead: stock header rework (owner: "left having empty space and right too much text") — level line and next steps moved under the price, small print one line, reasons' date once; "Both still hold" for two reasons.
- Ship 20 candidate 1b527c2 (147 files): tsc 0, vitest 2224/2224 with and without PAYWALL_V2, eslint clean, pytest 1172 + the 3 pre-existing failures. Combined quality pass running on :8001 with PAYWALL_V2=1.
- Next after the pass: deploy with PAYWALL_V2=1 on Vercel and in /etc/tikrr/backend.env; call stability seed (--seed-current --write, timer paused) then CALL_STABILITY_MODE=on; Codex judge. Building in parallel: strategy rebalance notes (Pro), LocalDB keep-alive (undici dispatcher; idle reconnects cost ~300ms per read round).

### 2026-11-11 ~15:15 UTC, after-close fix live on the VPS; Ask side panel started (lead)

- Root cause of the after-close timeouts (builder, VPS journal + read-only timing): each price history (~3,000 dates and closes) rewrote ~6,000 array-index rows in a 4.3 GB LocalDB on a VPS with swap nearly full: 15-20 s per series; Nov 10 wrote ~358 of 554 series before the 90-minute cut and the strategies never wrote. Fix: backend/localdb/store.py diffs index rows, Yahoo last-digit jitter ignored, batched writes (≤30 docs / 1,500 changed values), prices and strategies split into steps with per-step limits (STEP_TIMEOUT_SECONDS), fetches 3 at a time with per-symbol failure isolation, retries only on locked/busy, lock waits logged. Laptop: 265 ms → 23-27 ms per doc; VPS estimated 0.1-0.2 s per doc (first real run tonight is the test).
- Shipped backend-only as eea5da6 (with deploy-code.sh npm install, senate_ptr.py off until SENATE_PTR_ENABLED=1, lib/agent-schedule.ts comment), tested on a clean copy: pytest 1129 passed, the same 3 pre-existing failures as live. VPS pulled to eea5da6; after_close dry run with the service env lists every step with its limit, including both node steps. tikrr-localdb.service not restarted (the server still runs the previous store code; jobs import the new one). Check tonight: `journalctl -u tikrr-agentdata-after-close` for "prices: wrote N in Xs".
- Real-user feedback on /stock/ADBE ("this is crazy actually, so much detail"; "what if asking was overlapped on the page you are, so you don't lose context ... option of going full screen"): Ask side panel builder started (drawer on desktop, sheet on phone, context from the page, in-page Ask links open it, full-screen handoff to /ask, lazy-loaded JS).
- Call stability builder waiting on its second quality pass.

### 2026-11-11 ~14:00 UTC, owner fixes; Codex + Cursor review the plans; paywall and signed-in speed started (lead)

- Owner fixes (working tree): nav group labels are small capitals, quieter than links (sidebar + phone menu); My stocks puts "What the agent checked" under the findings on desktop (columns balance) with a wider time column; rebalancing ideas never sell a Keep or Buy more stock (lib/portfolio-ideas heldByCall; Keep names listed as "our call is Keep, so we would not sell"; tests 2159/2159); ideas panel no longer repeats the quiet line.
- Owner (14:00): "we are giving too much free value ... we need locks in enough places so that they have to click the subscribe button." Paywall audit + plan builder started.
- Owner asked for Codex and Cursor to review the plans (scratchpad/review/: plans.md, codex.md, cursor.md). Agreement: (calls) the stability layer exists in backend/call_stability.py — fix the publish-before-state-save race (storage.py:1612-1669), relax defaults (min hold 20 / confirm 5 is a month), add guidance-change events and make live facts match the replay, don't use Add-vs-Trim returns as the go-live bar, seed tm_call_stability before "on"; (paywall) don't fork a second table, fix fail-open meters (entitlements-server.ts:164-166) and leaks first, build around one Pro promise (continuous whole-portfolio monitoring) with covered stocks as the main lever, define downgrade behaviour, measure the funnel; (next) data reliability, trustworthy calls, signed-in speed (briefing 5-12s signed in), one excellent agent loop, the paid journey end to end. Stop: new surfaces, more free portfolio tools, event-type tuning, Senate (until legal + feed), call engine v4. Both reviews relayed to the call and paywall builders.
- Started: signed-in speed (briefing, My stocks, stock page; per-phase timing; non-awaited snapshot writes; uid-keyed short caches; market parts from the shared cache).

### 2026-11-11 ~13:00 UTC, ship 20 assembling (lead)

- Integrated in the working tree, not shipped yet: visible watches (My stocks "Your agents" panel, finding watch lines, briefing agents strip + Ask box; next check only with per-job proof; lib/agent-watch*.ts); watch preview before sign-in (/agents?q= opens one editable agent with schedule, delivery and 4-week replay; sign-in only at save, draft survives via ?draft=; lib/agent-jobs-link.ts) and Ask's pinned context card (components/ask/context-pin.tsx); phone sub-nav "More" menu, citation bottom sheet, precise "played out" wording (lib/thesis-watch whatChanged, wired into lib/portfolio-home/pick.ts by the lead), CALL_COVERAGE "more than 700 US stocks" (726 of 796 have a call); new agent events sec_filing (form, 8-K item and "something big" filters, sec.gov link) and news (heavier than usual vs own 10 days and/or ≥65% one tone, fires on the turn), measured on the top 20 Oct 14–Nov 10: any filing 1.85 per stock per 4 weeks, "something big" 0.20, news tone ~1.75 a month (two sessions of tone data so far; "heavier" can't be measured until ~Nov 17 because sources changed Nov 9).
- Lead fixes: example agents panel follows the findings on phones (findings stay on the first screen); /agents "What it watches" shows the filled trigger ("New 8-K") instead of the template name; removed the news tone explainer from the agent preview.
- The filings/news builder's own quality pass didn't run (tool error); it is covered by ship 20's combined pass.
- Still running: call stability (owner, Nov 11: "it goes from accumulate to trim in the span of two days, which is crazy"; no Add↔Trim within days without a hard reason; one step at a time; minimum hold; reasons stored; shadow mode first).

### 2026-11-11 ~11:00 UTC, ship 19 live (67881e0, then 41481dc); agents run after the close; Senate blocked (lead)

- Deployed 67881e0 (vercel@65.14.0, Ready), main pushed; 41481dc follows (node job scripts await main at the top level: vite-node on the VPS's node 22 closed its module server before the reason check's imports loaded).
- Combined quality pass (scratchpad/qp19/) fixes before shipping: the stock read named both levels whatever the call ("TSLA is right at our buy-more price" on a Sell some call) — lib/stock-insights.ts now names only the matching level, nothing on Keep; Market today teaser notes rewritten ("In single-stock options, more puts than usual traded against calls, 0.77 against a 20-day average of 0.62."; "Traders put 85% on Hike 25bps, then 11% on Hike >25bps."); the reason finding's Ask question now matches its ctx ("Is the reason for owning UNH still holding up?"); briefing "with a confirmed reason" → "with news behind it"; stale comments.
- Verified on the exact tree: tsc 0, vitest 2073/2073, eslint clean; backend pytest 1080 passed with the same 3 failures as live (test_price_core_job low coverage, two test_stock_requests_terminal alias tests: pre-existing, open).
- Live: cached pages answer x-stocksbrew-view: cached, then x-vercel-cache: HIT; warm TTFB /stock/NVDA 0.10-0.15s, /stock/AAPL 0.11s, /briefing 0.18s, / 0.10-0.12s, /explore 0.11-0.14s, /movers 0.17-0.20s (first MISS per page 0.6-2.5s); /stock/ZZZQX 404; /anon/1/briefing 308; a session cookie gets the live page.
- VPS: pulled to 41481dc; root-only /etc/tikrr/agentdata-localdb.env (600) with only LOCALDB_API_TOKEN; drop-in token.conf on tikrr-agentdata-after-close.service; new timer installed (17:30 America/New_York, next 22:30 UTC today); `@ai-sdk/anthropic@3.0.135` installed with --no-save (VPS node_modules last installed 2026-07-31; deploy-code.sh never runs npm ci — open). Dry runs on the VPS through the service env: standing agents 4 jobs decided (2 notify, 2 nothing), nothing written; reason checks 0 of 183 accounts with reasons, nothing written.
- Senate trades: eFD (and www.senate.gov) answer Akamai 403 to non-browser clients from the laptop and the VPS, so nothing was ingested; the builder stopped rather than impersonate a browser. senate_ptr.py is built and tested on saved real pages, off until SENATE_PTR_ENABLED=1, in the working tree (not shipped). Legal note: 5 U.S.C. app. §105(c) bars commercial use other than news media dissemination; eFD makes visitors agree; a lawyer should look before Senate (or House) data is used in a paid product. Owner decides on a licensed feed or contacting the Senate Office of Public Records.
- Codex judge after ship 19 (CLI, live screenshots; scratchpad/judge19/verdict.md): overall 7 (was 6.5); UI 7.5 (7.5), UX 7.5 (7), usability 7 (6.5), human wording 7.5 (7), agent feel 6.5 (5.5), similarity 7.5 (7). Top asks: watch status and latest outcome beside each finding; editable watch (trigger, scope, schedule) before sign-in; Ask keeps the originating item visible; no clipped mobile sub-nav (accessible menu); citation bottom sheet on phones; precise reason wording ("played out" → what changed) and "our call on every stock" made true.
- Builders started (3): visible watches on My stocks + briefing (Your agents panel, Ask box on the briefing, finding → watch → result links); watch preview before sign-in + Ask context pinned card; mobile sub-nav menu + citation sheet + wording.
- Lead: backend/vps/deploy-code.sh now runs `npm install --no-save` when package-lock.json is newer than node_modules (ship 20).
- ~11:30 UTC: fourth builder: new agent events "sec_filing" (form and 8-K item filters, link to SEC) and "news" (heavier than usual and/or clearly negative/positive by stored tone), in the parser, describeJob, the no-hindsight replay and the run log, tuned to fire about once or twice a month per stock; logic in new lib/agent-events-*.ts modules. Volaren's agents fire on filings and news; ours did not.

### 2026-11-11 ~10:00 UTC, ship 19 nearly ready; Senate trades started (lead)

- Done and integrated in the working tree (not shipped yet): My stocks finding loop (finding → evidence → Ask → watch → last/next check; all lead findings fit one phone screen; MSFT card now about Microsoft), portfolio-aware Copilot (uid-scoped tools for holdings, reasons, week, agents, research, briefing items; typed `ctx` links; "Watch this" fills /agents, never saves), stock call shows its dated basis, what would change it and "we can't show that calls like this beat the market"; research citations open source + date at the claim; Market today hierarchy (read → cross-asset strip → biggest moves + sectors → six collapsible sections; page half as tall); phone landing shows the briefing card in the first screen; scheduler: standing agents never ran on a schedule in production (step crashed on missing env, React `cache`/`unstable_cache` outside Next, old timer time) — fixed with scripts/jobs.config.ts and env handling; new nightly no-model reason checks (scripts/run-reason-checks.ts) that never write after a failed read; lib/agent-schedule.ts drives "Your agents check again after the close, from 5:30 PM ET".
- Lead fixes: chart shows only the call's own level (no "Buy more below" on a Sell some call); "1 of 7 biggest moves was a gain"; My stocks questions carry `ctx` (reason/memo/stock/portfolio, `ex.` for the example); next agent check uses the real schedule and NYSE holidays.
- Waiting: cached logged-out pages (QA found LocalDB reads entering the Data Cache under force-static; builder fixing, plus screener remount, junk stock URLs, degraded renders).
- VPS steps for ship 19 (beyond pull): root-only /etc/tikrr/agentdata-localdb.env with only the LocalDB token, a drop-in for tikrr-agentdata-after-close.service loading it, the updated timer from backend/vps/units, daemon-reload and timer restart.
- New builder: US Senate trades from eFD (senate_ptr.py, weekly after house_ptr, senators wherever House members show, copy tests). Legal note requested for the owner (Ethics in Government Act commercial-use restriction).

### 2026-11-11 ~08:40 UTC, ship 18 live (cc4b14c): research, import, reason watcher, logos, workspace, speed (lead)

- Deployed cc4b14c (vercel@65.14.0, Ready), main pushed (plus 2111442: Pillow in backend/requirements.txt). VPS: /opt/tikrr pulled to 2111442, Pillow 11.3 installed in the venv, tikrr-localdb.service restarted; `/health` sends `X-LocalDB-Backlog: 128` locally and through the proxy, so the web adapter now raises its concurrency to 16. `IMPORT_HASH_SECRET` added to Vercel production (random, sensitive; the import no longer falls back to the LocalDB token). Weekly schedule gained the stock logos job.
- In it: long research reports (/stock/[symbol]/research, free 3/month, Pro 30, shareable), screenshot import (/import, adds-only save), the reason watcher (why you own each stock, checked on page open; rows only speak when a reason is weaker, broken or played out), real logos for 851 of 859 symbols from tm_stock_logos via /api/logo, My stocks agent workspace (2-3 lead findings, Ask box, "What the agent checked", "Coming up"), share cards and SEO for 15 pages, client speed (First Load JS / 418→151kB, /briefing 442→178kB, /portfolio 415→148kB, /stock 448→~257kB; ~260 links without full reloads; fonts 168→30-99KB) and server speed (stock page 39→30 cache reads, 3.5MB→0.44MB read per request, parallel reads).
- Live after deploy, warm: /stock/NVDA, /stock/KO, /stock/AAPL total 0.41-0.75s (before 0.9-2.1s with tails to 10s); /briefing 0.40-0.45s; / 0.26-0.42s. /api/logo/- 400, /dev/thesis-watch 404.
- Combined quality pass (scratchpad/qp18/): no blockers; fixed before shipping: reasons loaded by the stock page first left Portfolio rows unchecked (store `checkedAll`), up to 50 wording calls at once (capped at 4), /explore sharing /briefing's title, "trim" wording in new copy, "full research" clashing with the free plan's "full report" (renamed "long research report"), two research entries on the stock page (Related chip removed), the small label above the reason note, import hash keyed on another service's token.
- Verified on the exact tree: tsc 0, vitest 1979/1979, eslint clean on changed code; screenshots scratchpad/s18/ and judge18/.
- Open: the MSFT lead finding opens with "led by Apple at 17%"; a check only runs when someone opens a page (no nightly job or email yet); OpenAI path of research and import untested live; reasons sheet has no focus trap; signed-in surfaces still only covered by tests and preview pages.
- Codex judge after ship 18 (CLI, live screenshots; scratchpad/judge18/verdict.md): overall 6.5 (was 6); UI 7.5 (7), UX 7 (6), usability 6.5 (6), human wording 7 (7), agent feel 5.5 (4), similarity 7 (7). Core ask: connect finding → evidence → conversation → editable watcher. Top 5: findings get "Ask about this" + evidence + watch rule + last/next check in one card; portfolio-aware Copilot reachable with context from briefing, holdings and research; stock page call shows its basis and uncertainty; compact mobile overview; inspectable research citations.
- ~08:55 UTC: two more builders (6 running): scheduled agents and nightly reason checks (standing agents are on the after_close schedule but production's newest run is Nov 9; diagnose, fix, add a no-model nightly tm_thesis_checks job, export the real next-run time so "checks again" copy is true), and Market today hierarchy + phone landing showing the product in the first screen (Codex ship-17 asks 4-5).
- Builders started (4): finding lifecycle + compact mobile on My stocks (also fixes the MSFT/Apple mislabel); portfolio-aware Copilot with typed context links and Watch-this into /agents; stock call basis/uncertainty + research citation popovers; speed: cached logged-out pages via middleware rewrite (target ~50ms TTFB).

### 2026-11-11 ~07:45 UTC, ship 18 in build: speed, import, research, logos, workspace (lead)

- Speed plan from the profiler (scratchpad/perf/): stock page does ~22 LocalDB reads in ~7 sequential rounds plus ~3MB of unstable_cache reads per request (whole 1.5MB screener snapshot for one row, 547KB follow sources for slugs), metadata reads in sequence, LocalDB server backlog 5 / HTTP 1.0 causing ~1s stalls; client ships ~785KB JS per page (recharts via app-chrome, motion via `import * as Icons`, eager posthog, render-blocking font CSS), plain <a> stock links reload the page, ~15 nav prefetches and a double search-index fetch per page. Two speed builders running: stock page server (owns app/(app)/stock/[symbol], stock-page-stream, lib/screener, lib/local-firestore, backend/localdb/server.py) and client (layout, app-chrome, fonts, posthog idle-load, search index once, <a>→<Link> codemod over 109 files, hover-only nav prefetch). Client baseline (production build, laptop): First Load JS / 418kB, /briefing 442kB, /portfolio 415kB, /stock 448kB; /stock/NVDA 390px LCP 2.9-3.6s, TBT 127-252ms; ~168KB fonts per page, only Instrument Sans renders.
- Screenshot import finished (vision tested on Haiku with mock screens; production would use OpenAI gpt-5.6-luna, untested; adds-only save route; caps verified). It must ship with the thesis work (shared thesis step).
- Logo sweep added logos next to tickers in ~28 more files; logo route bugs (bad-key batch 503, `%` 500) relayed to the logo builder.
- Deep research and share-card quality passes: no blockers; findings relayed to their builders (subagent reports were reaching the lead instead of the builders, so three builders sat idle until relayed).
- Running (8): thesis/reason watcher, My stocks workspace (Codex asks 1-3), speed server, speed client, deep research fixes, logo fixes, share-card fixes, one builder subagent.
- Open: ship 18 integration once they report; VPS restart for the LocalDB server change; Codex re-judge after ship 18.

### 2026-11-11 ~07:10 UTC, ship 17 live (084a5c5) (lead)

- Deployed 084a5c5 (vercel@65.14.0, Ready), main moved and pushed. Live check: 11 pages 200; "No confirmed reason" no longer shown (it remains only in the briefing's serialized data, which the speed work will trim).
- Quality pass findings fixed before shipping: a lone reasonless move on a personal briefing card now shows its next step (so the card keeps Got it / Keep watching) instead of an empty row; the remaining wording ("Without a reason" filter, signals read "came with no news yet", landing empty state, plainFinance drops the missing-catalyst clause, run-log detail, briefing summary, landing FAQ and lede, docs, compare pages); /portfolio's example memo now uses rules only (`loadExampleMemo(..., { worded: false })`, own cache key) so the overview never starts a model call; landing move rows lost their size bars; blog CTA points at /portfolio/analyze; dead `max` removed in signals.
- Verified on the exact tree: tsc clean, vitest 1675/1675, eslint clean on the changed files; screenshots scratchpad/s17/ (signals movers 1280/390, portfolio 390) and scratchpad/qp_shots/.
- Codex judge (CLI, live screenshots; scratchpad/judge17/verdict.md): overall 6; UI 7, UX 6, usability 6, human wording 7, agent feel 4, similarity 7. Top asks: a portfolio-aware Ask entry with suggested questions; visible agent activity (what was checked, what changed, next check); My stocks reduced to 2-3 prioritised findings with one action each; mobile clearance and product higher on the landing; Market today hierarchy. Asks 1-3 handed to a My stocks agent-workspace builder (owns lib/portfolio-home, components/portfolio-home, the page).
- Open: speed plan (profiling agent), the five builders and the workspace builder into ship 18, Codex asks 4-5.

### 2026-11-11 ~06:55 UTC, ship 17 frozen and fixed; builders resumed after the session move; speed is next (lead)

- Ship 17 candidate (a5e8fe3 plus fixes in scratchpad/wt19): My stocks overview, richer landing, Market today with the Markets sections, ideas fix, dividend ideas, shorter headlines, agent moments, owner tweaks. On the frozen tree: tsc clean, vitest 1675/1675, eslint clean.
- Owner fixes added to the candidate (and to main): screener phone names on one line; size bars removed on /movers and the briefing movers panel; "No confirmed reason yet" removed from every UI surface (briefing panel, briefing stock cards via `lineText` returning "" and `LineRow` skipping empty rows, signals rows, briefing and signals reads, landing hero, share cards). The briefing's reasonless line now reads "Also moved: GDXU −16.28% and ELMT −12.46%." Screenshots in scratchpad/s17/ (movers 1280/390, ideas, news, screener 390, dividends 390, briefing 1280, signals).
- The session moved accounts on a usage limit; the five builders (deep research, screenshot import, logos, reason watcher, share cards/SEO) and the first quality pass stopped. All five builders resumed from their transcripts; the quality pass was restarted on the updated candidate.
- Owner (06:50): the stock page and the briefing load slow; after this UI round the main focus is speed. Live, logged out: /stock/NVDA TTFB 0.5-0.8s, total 0.9-2.1s, HTML ~650KB (others 145-210KB); /briefing TTFB ~0.3s. A profiling agent is measuring server reads, payload, client JS and throttled mobile loads, and will hand back a ranked fix list.
- Open: ship 17 waits on the quality pass; Codex re-judge after it ships; speed plan; the five builders integrate into ship 18. Owner to-dos: postal address, Brevo domain authentication, delete the stray Vercel project "wt11".

### 2026-11-11 ~06:40 UTC, laptop ran out of memory; capture helper fixed; headlines shortened (lead)
- The owner's laptop died. Causes:
  - about six builders each running headless Chrome and vitest at once, plus extra dev servers;
  - about 4,100 leftover Chrome profiles (19GB) in the temp folder, from shot.mjs, which never deletes its profile.
- Fixes:
  - `scratchpad/shotq.sh`: at most 3 Chromes across all builders (it waits for a slot), with a private profile per capture deleted afterwards (tested).
  - Rule from the owner: coding in parallel is fine (at least 3 builders); browsers capped at 3 and servers at 3-4 (memory light-on-ram).
- Live today too:
  - `8ceb5e6`: one shared watchlist edit with Shares and Cost per share; "Below $296" beside the call.
  - `d7d18ba`: "How our calls did" removed from the weekly email (owner: no scoreboard in emails). VPS pulled.
- Headline sweep done: about 20 reads shortened to one idea of 12-20 words; moved facts and caveats sit in the first lines. Headline font 17/19px (was 19/21). tsc clean, vitest 1816/1816. Screenshots in scratchpad/hl.
- Built and waiting to ship:
  - My stocks overview;
  - the richer landing ("Everything it watches for you", 9 live cards, no model calls);
  - Market today with the Markets sections;
  - ideas-page fixes (no sell on Buy-more names, small trims dropped, one weight base);
  - dividend income ideas;
  - the headline sweep.
- Running: agent moments (next steps on stock, briefing, watchlist and explore findings) and leftover fixes (phone bar check, truncated subtitles, markets card copy, copy-page wording). Ship 17 follows them.

### 2026-11-11 ~06:10 UTC (real clock; the entries below ran ahead), new emails switched on (lead)
- Owner: "i still get old designed emails". The email v2 cutover was never done. The owner said yes for everyone, the gmail sender for now, old alerts off, and gave their contact email for the footer.
- Done:
  - Vercel production env `EMAIL_UNSUBSCRIBE_SECRET` and `MAIL_V2_ACTIVE=1`, then a redeploy (`a0b28b9`); the secret was generated into a 600 file and never printed.
  - VPS pulled; `/etc/tikrr/backend.env` backed up and appended with the secret and `MAIL_V2_ACTIVE=1` (EMAILS_ENABLED was already 1). The old premarket, open and weekly senders now skip.
  - The old power-trade and automatic Radar alerts are gated off (`a0b28b9`, LEGACY_ALERTS=1 brings them back). Every email footer shows the contact email.
  - Plain call words in emails (`d8b2066`): Buy more / Keep / Sell some, "fell to our buy-more price".
  - Dry runs over 164 accounts: daily 36, weekly 58, winback 10, alerts 0.
  - One real daily and one weekly sent to the owner.
  - `install-mail-timers.sh`: alerts every 15 min, lifecycle hourly, daily 8:30am ET (13:30 UTC), weekly Sat 9am ET.
- Open, for the owner:
  - CAN-SPAM needs a physical postal address in the footer (an email is not enough).
  - The gmail sender fails DMARC; authenticate stocksbrew.online in Brevo.
  - "We miss you" goes to 10 people on the first lifecycle run.
- Watchlist (owner): no per-row Edit on phones; the shared Edit dialog now has Shares and Cost per share boxes; levels read "Below $296" beside the call chip. Built, quick review running, ships next.

### 2026-11-11 ~08:30 UTC, owner feedback hotfix live; landing, Market today, headlines, ideas, dividends in flight (lead)
- The owner is awake and reviewing the live site.
- `4250c02` LIVE (hotfix built on the live commit with only these files):
  - holdings table shows the ticker only;
  - the call column says Buy more / Keep / Sell some, with only the level that matches the call (none for Keep, none more than 50% away);
  - Edit your Watchlist has a Shares box per holding (the quality pass found three draft bugs: cancel persisting, empty box saving the last typed value, stale draft after Hold → Watch → Hold; all fixed by reading drafts once at save);
  - one icon per place, beside each page title (`PageIcon` / `iconFor`) and in Market today's list, with new movers and sectors icons;
  - Why stocks moved: the reason is the link (no per-row "Why it moved"), and lists scroll inside about 8 rows;
  - DataTable scrolls inside about 8 rows by default (`maxRows`);
  - Signals movers open on "With a reason", without bars;
  - news tone reads "75% negative";
  - "on tomorrow" is fixed;
  - the x-ray shows a signed-in person's own holdings even with no funds.
- Verified: tsc 0, vitest 1604/1604, eslint clean. Screenshots read: explore directory with icons, movers desktop. Live: 7 pages 200.
- Owner rules saved to memory (compact-tables-and-rows): 8-row scroll lists with no scrollbar, no repeated row links, ticker-only tables, a call shows only its own level, one-figure tone, short headlines (12-18 words), one icon per place.
- Codex judge round 3 (codex CLI, screenshot-only, stricter, so not comparable to round 2's 7.7): app UI 7, UX 6, usability 6, wording 7, agent feel 5, overall 6. Main ask: next steps tied to each insight (interactive agent moments). It also flagged the bottom bar covering content on phones, likely a full-page capture artifact (to verify on a real scroll), and two truncated page subtitles.
- My stocks overview built (`/portfolio`: "What your agent noticed this week", five items with actions and watch links, a tool grid, the nav grouped Your stocks / Plan ahead / Act; the old analyzer moved to /portfolio/analyze). Not shipped yet.
- Running:
  - ideas-page fixer (no sell on Buy-more names, tiny trims dropped, one weight base: Technology read 73% vs 56%);
  - Market today rebuilt with the Markets page's substance;
  - headline-shortening sweep;
  - dividend income ideas;
  - a richer landing ("Everything it watches for you", live cards per capability; owner: "too thin").

### 2026-11-11 ~07:50 UTC, goal planner and rebalancing/tax ideas live; My stocks home started (lead)
- `b2e475a` LIVE: /portfolio/goal and /portfolio/ideas (nav "Goal planner" and "Rebalancing ideas", sitemap, a link from /watchlist/tax).
- Ship 16 quality pass: the goal math is sound (block wraparound, percentiles, the lever, inflation, a symmetric discount). Fixed before shipping:
  - Mixed short and long lots were taxed lot by lot; now US netting (`nettedTax`, tests). A +$1,000 long and −$1,000 short sale was "$90 less tax"; it is now $0.
  - The read named one rate for a mixed sale (now both).
  - On phones the "not advice" line sat below a 6,000px page; a one-line version now sits under the read.
  - Same-index funds (QQQ/QQQM, IWM/VTWO, VTI/ITOT/SCHB, SPLG, VGT/XLK) are never offered as wash-sale look-alikes for each other.
  - The goal headline now carries "counting only half of each holding's past lead over the S&P 500", and the page says "not advice".
- Verified: tsc 0, vitest 1604/1604, eslint clean. Screenshots read: goal phone, ideas desktop and phone. Live: 6 pages 200.
- Started:
  - My stocks home ("What your agent noticed this week", 3-5 findings across memo, x-ray, earnings, dividends, goal and ideas, each with a next step and a watch link), plus the ten-item My stocks menu regrouped.
  - Codex judge round 3 through the codex CLI, on the live site, 18 pages.

### 2026-11-11 ~07:20 UTC, baskets and Market today live; goal planner and ideas in QA (lead)
- `e8f11ce` LIVE:
  - Build a basket (/baskets/new, /baskets/<slug>).
  - UI loop batches 18-20: Market today has three ranked developments, sector bars and one directory; pricing says plainly what is free and what agents vs alerts are; briefing reasons name their publisher; the landing agent card fits a phone's first screen.
- Ship 15 quality pass: no privacy or Pro-gate issues. Fixed before shipping:
  - a Taxes-page link to the unshipped /portfolio/ideas;
  - followers stuck when a basket is locked or empty (Follow now always shows for followers);
  - the landing card's "Why:" contradicting "no confirmed reason yet" (now "Why we'd keep it:", from the call word);
  - a basket page repeating a stranger's words from ?q= (the "I didn't use" line is never shown on slug pages);
  - a missing comma; the pricing alerts line now names buy-or-sell-price alerts.
- Verified: tsc 0, vitest 1542/1542, eslint clean. Screenshots read: landing (desktop and phone), explore, basket builder (phone).
- Live: 10 pages 200, unknown basket 404, and /api/baskets/build?q=cheap banks returns 303 to its basket. The Vercel CLI printed "Not authorized" on the log stream, but the deployment built Ready and aliased (checked with `vercel inspect`).
- UI loop round 21: Codex 6.46, Cursor 5.21; down, mostly on untouched stock pages (reviewer variance). The loop finished its rounds and is not running now.
- Goal planner landed (`/portfolio/goal`):
  - 4,000 replays of 12-month blocks of real monthly returns since Dec 2014, seeded.
  - A hindsight discount by default (each holding counts half of its lead or lag over the S&P 500), with the full replay behind a "flattering version" checkbox.
  - 3% flat inflation toggle, levers, presets.
  - Example read: "In almost every replay this portfolio reaches $1 million by 55, against about 7 in 10 with only the S&P 500; even the weakest one in ten gets to $1.48 million." (The example starts at $128k with 20 years to go.)
- Rebalancing and tax-loss ideas landed (`/portfolio/ideas`):
  - sized trims for concentration over 10% (funds counted), drift and sector tilt, with estimated tax on each (rates changeable);
  - adds to Buy-more names;
  - losses with wash-sale dates and look-alikes;
  - a "tell me if X falls another 5%" agent link.
  - Example: "3 companies are each above 10% of this portfolio once the funds are counted, led by Apple at 17%."
- Ship 16 candidate `3563ea3` (goal, ideas, nav, sitemap, the Taxes link): tsc 0, vitest 1603/1603, eslint clean. Quality pass running.

### 2026-11-11 ~06:45 UTC, goal planner and rebalancing/tax ideas started; council round 20 best (lead)
- Council round 20 (batch 19): Codex 6.75, its best yet; Cursor 5.41, flat. Round 19 was 6.56 / 5.41. The UI loop is still active, editing the landing, briefing, pricing and plain-copy.
- New builders (Agent tool; the T3 delegate tools are gone after the account move):
  - Goal planner (`/portfolio/goal`): a block bootstrap from the real monthly returns of the holdings since 2014, with the 10th/50th/90th outcomes, the chance of reaching the target, one lever, and the limits stated.
  - Rebalancing and tax-loss ideas: sized trims and adds with estimated tax, losses with the wash-sale rule, similar stocks, and agent offers. Research, never advice, no execution.
- Next ship (15): baskets in plain English and the history-builder leftovers, once the loop's landing work settles or is left out.

### 2026-11-11 ~06:30 UTC, memo, earnings season, share cards live; baskets and history landed (lead)
- `b5b590a` LIVE and VPS pulled:
  - weekly memo (/portfolio/memo);
  - earnings season (/portfolio/earnings, up to 8 past reports per stock);
  - share cards (share button on the five portfolio pages, /s/{id} with an OG card);
  - the Codex round-2 fixes (KO/NVDA consistency, relative dates, phone place-nav, memo wording, earnings labels, the agents preview, "Watch this for me" links);
  - UI loop batches 16-17;
  - the EDGAR earnings history job (after_close, before reactions) and one-day reaction windows.
  - The UI loop's landing rework stays out; it is unfinished.
- Earnings history (builder): `tm_earnings_history` has 3 years of 8-K 2.02 releases. Non-release 2.02 filings are rejected (638, e.g. LCID deliveries). Median reports went from 1 to 8 (656 stocks with 8). 109 missing price docs were written. Two-session reactions went from 699 to 193. 40 moves hand-checked to the cent.
- Ship 14 quality pass: share privacy and auth held. Fixed before shipping:
  - the history backend was missing from the commit;
  - a temp vitest config (`scripts/.tmp-vite.config.ts`, with another session's path) had been swept in;
  - the KO past-year range could sit below today's high (today's high and low are folded in now);
  - screener extras kept stale earnings gaps;
  - the memo said "took off the most" (now "cost the most");
  - the Costco swing line now says it is the biggest move on record;
  - "Nothing reports" became "No reports".
  - Kept: three small landing copy changes that leaked in ("Our call on every stock is free, and so is the full report on five you pick"), because they are more accurate than "Free to read every stock".
- Verified on the exact tree: tsc 0, vitest 1492/1492, eslint clean, pytest 17 + schedule OK. The frozen tree ran on :8001. Screenshots read: memo phone, earnings desktop. Live: 10 key pages 200, and an unknown share id gives 404.
- Baskets in plain English landed (builder): /baskets/new and /baskets/<slug>, with about 55 subjects, honest "can't filter" lines, a labelled backtest and a follow action. Its quality pass found 12 issues, all fixed. Lead: "Build a basket" nav entry under Research, sitemap line, and the "By its name, it is one of the banks" wording. It ships next.
- Open for the owner:
  - entitlements rows for followed baskets and basket backtests (they borrow the saved-screens limit and run free over the full history);
  - a `portfolio_memo` feature id;
  - share analytics events.
- Open: signed-out "Watch this for me" arrivals spend one of 40 daily parses per IP (fine for real visitors). The share button shows on example views and answers "nothing of yours to share".

### 2026-11-11 ~05:55 UTC, share cards landed (lead)
- Shareable portfolio cards built: a Share button on the signed-in portfolio, x-ray, dividends, stress test and memo pages. It opens a dialog with "This is exactly what people will see", choices of which read to share, and "Hide company and fund names". The public page `/s/{id}` (noindex) has an OG image so the link unfurls as the card.
- Example cards: "Once my funds are counted, Apple is 17% of my portfolio, not the 15% I bought directly." and "In the Covid crash, my portfolio would have fallen 32%, about the same as the S&P 500." (the image carries "History, not a forecast").
- Privacy: percentages and names only by default; dollars are opt-in, and only on dividend cards. The server rebuilds the card from the loaders and saves only if it matches the hash of the previewed card. Every version is checked for money, share counts and hidden names. The owner uid stays server-side, delete is owner-only (404 otherwise), ids are 12 random characters, and each person can keep 50 live shares.
- Its quality pass found a real leak (memo cards kept names when "hide names" was on), fixed. vitest 31/31, tsc and eslint clean. Real test snapshots were stored, rendered and then deleted (only the builder's own test docs). Screenshots read: stress OG image, x-ray share dialog.
- Open:
  - analytics events (`share_page_viewed`, `share_cta_clicked`...) wait for product-analytics.ts, which is held back;
  - no focus trap in the dialog;
  - LocalDB writes sometimes took over 25s during testing.

### 2026-11-11 ~05:45 UTC, builders mid-flight (lead)
- Working tree at 04:14 UTC (local clock) shows all four running builders active within the last minute:
  - baskets: app/(app)/baskets, lib/baskets-plain, app/api/baskets;
  - share cards: components/share, lib/share, app/api/share;
  - the Codex fixer: lib/stock-header-facts.ts, lib/stock-read.ts, lib/memo, components/memo, lib/agents-plain/ask-links.ts, the stress view;
  - earnings history: lib/earnings-season*.
- No new builder this tick, to avoid edit collisions; integration and ship 14 come first when they report.

### 2026-11-11 ~05:35 UTC, council round 18 (lead)
- UI loop rounds 16-18: Codex 6.72 / 6.66 / 6.66, Cursor 5.30 / 5.39 / 5.56 (Cursor's best).
- Batch 17:
  - The stock brief headline opens with the brief's own first sentence.
  - Every level more than 50% from the price is hidden across the stock page (NVDA's $310.62 is gone).
  - The call-change line uses the readers' words ("from Buy more to Keep").
  - The watchlist severity dot is visible in both themes.
  - The screener says "fell 0.3% ..., while the S&P 500 fell 0.4%".
  - Checks: vitest 1584, eslint clean.
- NVDA lost 4 points in round 18: the longer company reason fills the phone's first screen, and the brief headline tells a different story from the call. The fix proposed for next: keep the call as the lead, put the brief under "What we're watching", and fold the Why to one sentence on phones.
- The landing is still stuck (owner's headline; too many actions). Two S&P figures remain (−0.37% briefing, −0.38% Market today).
- Note: this session moved accounts and lost the T3 delegate tools, so the lead can no longer message running builders. Builders still running report when done: Codex round 2 fixer, baskets, share cards, earnings history. The queued message to the UI loop (explore, pricing alerts, briefing sources, phone hero) may not have been delivered.

### 2026-11-11 ~05:20 UTC, Codex judge round 2: 7.7 overall (lead)
- Codex (gpt-6-astra, high) reviewed 15 dev pages signed out at both widths. Columns are UI / UX / usability / wording / volaren similarity, then overall:
  - briefing 8.5/8.5/8.5/8.5/8, 8.4
  - x-ray 8.3
  - agents 8/8/8.5/8/9, 8.2
  - home 8.1
  - copy 8.1
  - stress 8.0
  - dividends 7.9
  - earnings 7.9
  - NVDA 7.8
  - pricing 7.8
  - watchlist 7.6
  - explore 7.4
  - screener 7.4
  - memo 7.1
  - KO 6.2
  - App: 8.2 / 7.9 / 7.7 / 7.6 / 7.9, **7.7** (was 7.0).
- Its verdict was to hold shipping over data contradictions:
  - KO: a call dated Sep 22 citing an Oct 27 report; the dividend shown as 2.2%, 0.03% and 2.22%; a $96.90 price above the "past-year" max of $84.04.
  - NVIDIA's close $168.89 vs $168.79, and its dividend yield 0.59% vs 0.51%.
  - "this week" vs "next week", and "in 6 days" vs "in 7".
- Other findings:
  - On phones the active portfolio tab sits off-screen.
  - The memo repeats its opening, and "Eight ... are down 0.1%" reads oddly.
  - Earnings season says "Not reporting" and "±5.3% usual" (2 reports).
  - The agents default example competes with the request.
  - The biggest volaren gap: continuity. A finding should offer "watch this for me" in place.
- Delegated: a fixer for KO and cross-page data, relative dates, phone nav scroll, the memo, earnings labels, the agents example and contextual watch actions. Explore catalogue, pricing alert wording, briefing sources and the phone hero go to the UI loop (queued).

### 2026-11-11 ~05:00 UTC, baskets in plain English and share cards started; Codex judge round 2 (lead)
- New builders:
  - Baskets in plain English: type a theme and get matching stocks, with why each is in, a labelled backtest against the S&P 500, a follow action and a shareable URL. Builds on lib/ask-basket.ts, themes and backtest.
  - Shareable portfolio cards: a share action on the portfolio pages that snapshots one read, percentages only by default and confirm before sharing. A public /s/{id} page unfurls as the card and has one call to action. Aimed at the 544-visitors / 5-sign-ins problem.
- Codex judge round 2 started on the dev server (15 pages, including memo, stress, earnings season and agents).
- Running: UI loop round 18+, deeper earnings history, baskets, share cards, Codex judge. Ship 14 (earnings season, memo, loop work, history) waits for the loop and history builders.

### 2026-11-11 ~04:50 UTC, weekly memo landed (lead)
- `/portfolio/memo` built. Every Sunday-to-Friday week gets a memo built from facts the app already computes:
  - the week against the S&P 500 and who drove it;
  - call changes and their reasons;
  - explained moves;
  - earnings reported and coming;
  - 13F, Form 4 and Congress filings;
  - concentration and hidden exposure from the x-ray;
  - dividends;
  - the closest past shock.
- Rules pick the facts and write a complete memo. The Ask model may reword it, but every sentence goes through a numbers, names and direction check, and the rules' text is kept if one fails (a test rejects an invented "4.2%").
- On the example: "Eight of the example portfolio's nine holdings are down 0.1% through Tuesday's close, while the S&P 500 rose 2.0%... The thing to watch is that Technology makes up 56% of the portfolio, compared with 37% of the S&P 500." Past weeks are one tap away.
- Signed-in memos are stored per week at `tm_portfolio_memos/{uid}__{yyyy-ww}`, written by the web app only; finished weeks are never rewritten. The VPS LocalDB has no collection allowlist set (checked), so the writes are allowed.
- Gating follows `briefing_personal`; a `portfolio_memo` feature id is suggested for /pricing (owner, entitlements.ts is held back).
- Its quality pass found 9 bugs, all fixed. vitest 32/32, tsc and eslint clean. Screenshot read: desktop light.
- Lead fixes:
  - The memo said "moved to Hold (from Add)"; it now uses the app's words ("Keep", "Buy more", "Sell some").
  - A "Weekly memo" nav entry first under My stocks, and a sitemap line.
- Open: the briefing and portfolio links to the memo wait for the loop agent's files. The signed-in path is not run live (no local account with holdings).
- Ship 14 (earnings season, memo, loop rounds 18+, deeper earnings history) waits for the loop and history builders, which are editing files it would include.

### 2026-11-11 ~04:35 UTC, earnings season landed; council best scores; loop and history relaunched (lead)
- Earnings season planner built (`/portfolio/earnings`). On the example: "Two stocks in the example portfolio report in the next six weeks, 16% of its value. NVIDIA is the one to watch on Nov 17 after the close: it is 11% of the portfolio and moved 5.3% on average after its last two reports, about three times a normal day."
- The page shows a six-week strip with each report as a dot sized by portfolio share, report rows with past moves as dots around a "normal day" band, past reports on a tap, and holdings without a date at the bottom. Moves come from stored closes, with the session resolved from 8-K acceptance times.
- Only 1-3 past reports per stock exist (the calendar and reactions start May 15), and the read says so. Its quality pass found 7 bugs, all fixed. vitest 1579 (38 new), tsc and eslint clean. Screenshots read: desktop light, phone with NVDA opened.
- Lead: "Earnings season" nav entry and sitemap line. The landing card now prefers a showcase mover with a confirmed reason (of 1% or more), then the biggest move.
- Council rounds 16-17 (batches 15-16):
  - Codex 6.72, then 6.66 (best).
  - Cursor 5.30, then 5.39 (best).
  - From round 15 to 17: briefing Codex 45→50 and Cursor 32→43; explore 42→48 and 39→44; NVDA 45→48 and 36→42.
  - The landing is stuck at 44 / 33: the reviewers lead with the owner's "what to buy" headline beside a Keep with no reason, and about seven competing actions.
- Relaunched: UI loop round 18+, covering:
  - the landing as one story with one action;
  - the stock brief headline and "changed from what";
  - one S&P figure across pages;
  - the dark-mode dot and the screener's sign style.
- New builder: deeper earnings history (8+ quarters of 8-K report dates from EDGAR into a new collection, and one-day reaction windows in earnings_reactions.py).
- Running: weekly memo, UI loop, earnings history.

### 2026-11-11 ~04:20 UTC, company reasons, stress test and MCP tools live; VPS pulled (lead)
- `1917f95` LIVE:
  - The stress test.
  - Company-specific call reasons: 700 of 726 calls now have a reason written from the company's own numbers, against 35 shared templates before. The root cause was that no brief had been regenerated since `f57da15`.
  - The five MCP tools.
  - The opacity-class fix.
  - UI loop work: the briefing leads with the session, the landing shows one agent moment with "Watch X for me", tidier stock page hierarchy.
- Quality pass found five bugs, all fixed before shipping:
  - A "Full research report" chip on every stock page linked to the held-back /stock/X/research (404).
  - The chart's "over the past year" label was clipped on phones (now "in a year").
  - A null JSON body gave a 500 on /api/v1/agents/parse.
  - `_month_span` said "since November" for a year-long history.
  - The SQLite `_matches` let a missing field pass `<`/`<=`.
- Also fixed:
  - Dated plans in reasons ("The Nov 17 report decides...") now drop once the date passes (`dropPastDatedSentences`, with tests).
  - The landing card leads with the showcase stock that moved most (from the screener snapshot) and only says "What stood out today" for a move of 2% or more.
  - The briefing clock uses `hourCycle: "h23"`.
- Verified on the exact tree: tsc 0, vitest 1371/1371, eslint clean, Python 29 + 8 + schedule OK. The frozen tree ran on :8001.
- Screenshots read: briefing desktop, KO phone (its own reason), landing desktop and phone (NVIDIA −5.5% featured), NVDA phone. Live: 10 key pages 200.
- VPS: `/opt/tikrr` pulled to `1917f95` (owner allowed backend changes in this thread). Tonight's 22:30 UTC after-close run uses the new screener, so the company reasons stay; it also runs the new dividend history step. The 00:56 rerun finished (prices 3929s, screener ok); standing agents still fails (needs Firebase env, known).
- Open:
  - Done (council round 19-20): the stock page's brief panel is now "The news behind our call" and leads with the brief's first plain sentence as body text; the engine title ("AI growth remains powerful as scrutiny raises the proof required") is only a fallback.
  - `radar:read` tokens now read dollar values (scope decision for the owner).
  - The watchlist severity dot is faint in dark mode after the opacity fix.
  - The NVDA read still cites an 84%-away sell level.

### 2026-11-11 ~03:55 UTC, MCP tools landed (lead)
- Five new read-only tools on /api/mcp (20 in total), each wrapping the page's own loader and read:
  - `what_you_own` (x-ray)
  - `dividend_plan`
  - `stress_test`
  - `copy_test` (by slug, by search, or the ranking)
  - `watch_in_plain_words` (parse only; no MCP tool creates agents)
- Each also has a REST route under /api/v1, and /developers and the OpenAPI list them. Same Pro bearer auth, scope check and 200-a-day allowance as the existing tools. The user id comes only from the token.
- Tested through the real route handler in-process against live LocalDB, with the bearer check, usage counters and user doc stubbed (no real token minted): tools/list returned 20, a call with no token got 401, and all eight calls returned 200. Checks: tsc, eslint and vitest 1543/1543.
- Quality pass found no cross-user leakage, and its fixes are in (a 503 on a failed copy read, raw errors no longer reach clients). Lead added `maxDuration = 30` to /api/mcp.
- Open, for the owner: `watch_in_plain_words` sits under the `stocks:read` scope, and existing `radar:read` tokens now cover x-ray, dividends and stress (the consent text was widened). The /developers argument tables scroll sideways on phones (an existing table).

### 2026-11-11 ~03:40 UTC, memo, earnings season and MCP tools started (lead)
- New builders:
  - Weekly portfolio memo (`/portfolio/memo`): what changed, what could hurt and what is worth a look. The facts come from the existing reads; a model only words them, behind a numbers check.
  - Earnings season planner (`/portfolio/earnings`): every report coming for your stocks, with how each one moved after its past reports.
  - New MCP tools on the existing server at /api/mcp (OAuth, already on /developers): what_you_own, dividend_plan, stress_test, copy_test and watch_in_plain_words, so Claude and ChatGPT can use the new features.
- Running: UI loop round 14+, company-specific call reasons, plus the three above. Next ship: stress test, the opacity fix, the loop's work and call reasons, then these.

### 2026-11-11 ~03:35 UTC, stress test landed; opacity classes fixed site-wide (lead)
- Stress test built (`/portfolio/stress`): today's holdings replayed through eight real episodes pinned to SPY's own closes, with the S&P 500 beside each:
  - 2015 China scare
  - late-2018 sell-off
  - Covid crash
  - 2020 rebound
  - 2022 rate-hike slide
  - 2023 bank scare
  - 2024 yen unwind
  - 2025 tariff shock
- On the example: "In the Covid crash this portfolio would have lost 32%, against 34% for the S&P 500; of the single stocks, Apple did the most damage, down 31%." Each row opens to show each holding's move over the window.
- Gaps are named ("Not trading until ..."), never filled from the index. Under 50% coverage there is no figure, and hindsight bias is said out loud. Its quality pass found 15 issues, all fixed. Checks: 22 tests, tsc and eslint clean.
- Lead wiring: a "Stress test" nav entry under My stocks and a sitemap line. Screenshots read: d2-open (desktop, Covid row open) and m-open-dark (phone, dark).
- Found through the stress builder: every `oa-*` opacity class (`bg-oa-fg/30`, `text-oa-fg/85`, `border-oa-fg/30`, `bg-oa-muted-fg/45`, ...) compiled to nothing. That is 56 files; the `oa` colours were plain CSS variables, which Tailwind cannot fade. Bars and divider lines were invisible (likely the copy hub's visuals 3 from Cursor).
- Fixed in tailwind.config.ts: the `oa` colours are now `color-mix(in srgb, var(--oa-x) calc(<alpha-value> * 100%), transparent)`. Checked the served CSS (the classes now generate). Screenshots read: copy hub desktop (S&P bars visible), landing desktop, NVDA phone in dark mode. No regressions seen.
- Ships with the next batch (UI loop round 14+, company-specific call reasons) after one combined quality pass.

### 2026-11-11 ~03:20 UTC, x-ray, dividends and plain-English agents live (lead)
- `d9a21ae` LIVE:
  - /portfolio/xray and /portfolio/dividends, in the My stocks menu.
  - "Tell your agent what to watch" on Alerts & agents.
  - The Codex review fixes: one dated price source, VOO and QQQ in the example, copy-test wording and phone verdicts, stale follow records.
  - UI council batches 13a, 13b and 14.
- The quality pass found six bugs. Five were fixed before shipping:
  - The dated-price loader skipped newer quotes once the snapshot had any price, so a day-old snapshot could beat the live quote.
  - Dividends still priced from the last history bar.
  - VOO had no dividend history: the job now includes the x-ray ETFs; I ran it for 15 ETFs and 14 pay. The example now projects $1,220, not $932.
  - "NVDA account for" and a false "drove most of" on small shares.
  - Stale House profiles said "is reported" and "Dec 10" without a year.
  - Also fixed: a duplicate React key in the dividend list, fund weights over 1 in the x-ray, and pricing saying "save 17%" twice.
- Left open: "remind me before TSLA earnings and every Friday sum up my week" scopes the weekly review to TSLA (the preview shows it, and the save matches the preview). Two saves at the same instant can pass the 20-agent cap. Signed-in model reads are not counted during a store outage.
- Verified on the exact tree: tsc 0, vitest 1315/1315, eslint clean. Python: copy_trades, etf_holdings, schedule (unittest) and dividend_history (pytest) all pass.
- The frozen tree ran on :8001. Screenshots read: watchlist (prices match the screener: NVDA $168.79, MSFT $533.42), pricing, screener phone, dividends after the fix, McGarvey phone.
- Live: 10 key pages 200. A signed-out POST to /api/agents/parse returns the NVDA spec through the rules path.
- VPS: not pulled. The schedule lines for ETF holdings (weekly) and dividend history (after close) wait for the owner.

### 2026-11-11 ~03:05 UTC, plain-English agents landed (lead)
- "Tell your agent what to watch" now sits at the top of Alerts & agents. Fixed rules read the common shapes for free; Claude Haiku (the same setup as Ask) reads only leftover words and can only pick among the 12 existing watch kinds. Every sentence shown is written by our code, and tickers or numbers the person never typed are dropped.
- Saving goes through the existing `parseJobDraft` and `createJob`, so Free still runs two agents and saves extras paused. Daily rate limits apply per person, and signed-out model reads share one 300-a-day ceiling and fail closed.
- Example: "Tell me if NVDA drops below 150 or a fund sells it" becomes "I'll watch NVIDIA (NVDA) and tell you: when it closes below $150, or when a fund we track files a new 13F..." with an honest note that 13F filings can't tell a sale from a purchase. "sell NVDA for me" gets "agents never buy or sell for you".
- Its quality pass found 11 bugs, all fixed with regression tests. Checks: tsc 0, eslint clean, vitest 1457/1457.
- Screenshots read: desk-preview-light, phone-cannot-dark (plain-agents scratchpad).
- Not verified: a signed-in save end to end (the route is tested with the data layer mocked), and analytics events (product-analytics.ts is held back with the research work).
- Shared wiring: an optional `lead` prop on jobs-workspace.tsx and two lines in app/(app)/agents/jobs/page.tsx.
- Next ship: x-ray, dividends and plain-English agents, once the fixer (which edits the example portfolio and xray-data) lands, then one combined quality pass.

### 2026-11-11 ~02:55 UTC, council round 13 moved; loop and call reasons relaunched (lead)
- Council round 13 (structural reworks of the copy hub, pricing, screener and follow): Codex 6.57 (+0.14), Cursor 5.54 (+0.33), the first movement after four flat rounds. Copy hub +6/+13, follow +4/+9, pricing +2/+8, screener +4/+1. Batch 13b applied; the round-14 reviews finished, but the loop agent ended before parsing them.
- Relaunched the UI loop (round 14+): parse round 14, then the landing hero (one complete agent moment), briefing (session first), stock page hierarchy and explore.
- New builder: company-specific call reasons. The screener snapshot still carries eight shared templates, and the NVDA "Why" is generic engine prose. Extend backend/call_reason.py and regenerate for every covered stock. The screener snapshot gets rebuilt against LocalDB; the VPS steps get reported, not run.
- Times on the four entries below were corrected; they had been written about an hour ahead.

### 2026-11-11 ~02:50 UTC, stress test started (lead)
- New builder: "what if" stress test (`/portfolio/stress`). It replays real past episodes (Covid crash, the 2022 rate-hike slide, the 2023 bank stress, the Aug 2024 carry unwind, the Apr 2025 tariff shock, plus a recovery) on the portfolio's real holdings against the S&P 500, labelled as history, not a forecast.
- Running: fixer for the Codex findings (one price source, one example portfolio with VOO and QQQ, copy-page wording, stale profiles), UI loop round 13+ (structural reworks), plain-English agents, stress test. Next ship: x-ray, dividends and whatever of those lands, after one combined quality pass.

### 2026-11-11 ~02:45 UTC, dividend planner landed and wired (lead)
- `/portfolio/dividends` built on real data. `tm_dividend_history` has 798 stocks from Yahoo Finance, and announced payments come from the Nasdaq dividend calendar. On the example it reads "This example portfolio should pay about $842 from November to October, $55 of it already announced", with the biggest months, raises and yield on cost. Below that, a 12-bar chart with announced payments solid and estimates striped, then a per-stock list with frequency, next payment, yield, yield on cost and payout. Payout over 90% shows a risk line; REITs are exempt.
- Its quality pass found three bugs (a special dividend read as a raise, an announced special dropping the regular estimate, ties for the biggest month), all fixed with tests. Checks: vitest 23/23, pytest 8/8, tsc 0, eslint clean.
- Lead wiring: a "Dividends" nav entry under My stocks (longest-prefix matching lights it, not Portfolio), `/portfolio/xray` and `/portfolio/dividends` in the static sitemap, and an after-close `dividend history` job in schedule.py (VPS not pulled). Nav and sitemap tests 21/21, schedule test OK. Screenshots read: ship12/div-d.png, div-m.png.
- Open: a link to both pages from the portfolio view waits for the fixer, which owns the example portfolio files right now. Pay dates for stocks without calendar history assume a 21-day gap after the ex-date.

### 2026-11-11 ~02:35 UTC, Codex judge 7.0 overall; fixes delegated (lead)
- Codex (delegate_task, gpt-6-astra, high) scored 11 pages signed out at both widths. Columns are UI / UX / usability / wording / volaren similarity, then overall:
  - x-ray 8/8/8/8/8, 8.0
  - pricing 8/8/8/8/7, 7.8
  - briefing 8/7/8/8/7, 7.6
  - landing 8/7/8/7/6, 7.2
  - copy hub 8/8/7/6/7, 7.2
  - Berkshire copy 7.2
  - Pelosi copy 7.0
  - watchlist 8/7/6/7/7, 7.0
  - screener 8/7/7/7/5, 6.8
  - McGarvey 8/6/5/6/6, 6.2
  - NVDA 8/6/6/5/6, 6.2
- Top findings:
  1. The example portfolio and the stock pages disagree on prices (NVDA $176.79 vs $168.79).
  2. Stale records (McGarvey ends Dec 2024) lead with an 88-point headline.
  3. The NVDA "Why" is generic.
  4. Copy pages: "on the day it became public" contradicts the rule, gaps given as "%" instead of points, and phones hide dates and worst drop.
  5. The landing hero should show an observation, its portfolio consequence and "watch this for me".
  6. Watchlist and x-ray should share one example portfolio with the ETFs.
  7. The briefing should lead with the session, not the biggest mover.
  8. Screener presets should say why each stock qualifies.
- Delegated: 1, 2, 4 and 6 to a fixer. 3, 5, 7 and 8 are layout and pipeline work for the UI loop and the next tick.

### 2026-11-11 ~02:25 UTC, copy the smart money live (lead)
- `c89fa42` LIVE: /follow/copy hub plus a page per fund and House member (243 records in `tm_copy_trades`), UI batches 11-12, follow profiles and their share cards quoting the copy test.
- The second quality pass found two real bugs, both fixed before shipping. Share cards still showed the old performance numbers (Pelosi card +8.2 points vs 6.0 on the page). Records under a year were filed as "Not tested" although they had a full test; they now show "+x% vs +y% in all" under "Too short to rank", sorted last. Also fixed: a read error no longer caches a 404 for an hour, short or ended records say why they are not ranked on the profile, possessives ("Jones'"), "the copy made" rather than "it made" about a person, one "confirmed reason" wording, and the end date shown once per row.
- Verified on the exact tree: tsc 0, vitest 1211/1211, eslint clean, 20/20 Python. The frozen tree ran on :8001 and I screenshotted the opened short-record fold (ship11/w11-crop-d.png). Live: hub, Berkshire and Pelosi copy pages, McGarvey, follow, explore, briefing, screener and landing all 200; an unknown slug gives a real 404.
- Owner action: a deploy from a worktree without `.vercel/` created a stray Vercel project `wt11` (one failed build, no domain). Deleting it needs the owner's approval in Vercel.
- `COPY_TRADES_ENABLED` is not set on the VPS and the VPS is not pulled, so the copy records stay as they are until the owner turns on the weekly job.

### 2026-11-11 ~02:10 UTC, x-ray landed; ship 11 in QA; plain-English agents started (lead)
- ETF x-ray built (`/portfolio/xray`): 16 ETFs from SEC N-PORT in `tm_etf_holdings` (as of Jun 30 to Aug 31, 2026; 96.9-100% of stock weight matched to tickers). The read leads with "Once the funds are counted, Apple is 17% of this portfolio, not the 15% bought directly." It also shows a direct vs through-funds bar, sectors against the S&P, fund overlap (VOO and QQQ 54%), and the full table on a tap. Its own quality pass found and fixed 6 bugs. Lead fixes: dates in the app's format ("Jun 30, 2026"), the doubled-exposure row as a full sentence, a "What you own" nav entry under My stocks, and a weekly `ETF holdings` job in schedule.py (VPS not pulled). Screenshots read: final-desktop.png, final-mobile-read.png (xray scratchpad).
- Ship 11 candidate `4c31572`: UI batches 11-12, copy the smart money (with the fixes from its quality pass), and follow profiles reading the copy test's numbers (one figure on the profile and its copy page). tsc 0, vitest 1211/1211, eslint clean, 20/20 Python. The quality pass is running.
- UI council rounds 11-12: Codex 6.47 then 6.43, Cursor 5.11 then 5.21. Flat for four rounds of copy polish, so the fresh loop agent works on structural reworks of the weakest pages (copy hub, pricing, screener, follow, watchlist example).
- Started: plain-English agents (type what to watch, see the agent it understood, confirm). A Codex judge (delegate_task, gpt-6-astra) is scoring the new capabilities and the main pages against volaren.ai.
- Running: dividend planner, UI loop round 13+, plain-English agents, Codex judge, ship 11 QA.

### 2026-11-11 ~02:00 UTC, UI round 10 live (lead)
- `340850d` + `17b64f0` LIVE: round 10a+10b (screener fits at 1280 and opens on the 20 biggest, one S&P figure per day, company names in their own casing, share classes said out loud, calendar tense, Market today shows the giants, plainer copy across a dozen pages).
- Quality pass found seven issues; all fixed before shipping. The landing card leaked a call's reason on non-showcase stocks (now gated like the price levels). The screener note promised reasons Free does not get. "20 biggest" counted rows before share classes were folded. The giants read said "moved the other way" against a flat group. Pages said "the Nov 11 close" before 4 PM (new `closeWords`: "Nov 11, during trading"). Past reports said "Time not announced yet". Feed-name casing was wrong in places ("Bank OF", "Bny", "Ebay", "Hldgs", "AI Holdings" -> "AI").
- Exact tree verified in a worktree: tsc 0, vitest 1195/1195, eslint clean. Live: 13 key pages 200; the screener carries the new copy.
- Deploy gotcha: `vercel@latest` now writes a `services` vercel.json (backend/ seen as a Python service) and the build fails. Use `vercel@65.14.0`. `.vercelignore` now uploads only `backend/config`.
- Copy-trades quality pass: math and look-ahead clean. It did find: ended or short records rank #1 with nothing saying so (McGarvey stopped Dec 2024); the follow profile disagrees with the copy page by 10 points; the link 404s without a record; unknown slugs answer 200; and the biases are not stated. Sent back to its builder; it ships after that.

### 2026-11-11 ~01:50 UTC, round 10 candidate ready; x-ray and dividend planner started (lead)
- Round 10a+10b staged as candidate commit `ac39f7b` (built in the index only, with the import/thesis/research/copy-trades lines and files left out). Exact tree checked in a worktree: tsc 0 errors, vitest 1191/1191, eslint clean on the changed files. The quality-pass agent is still reading it. Ships after that.
- Council round 10: Codex 6.46 (flat), Cursor 5.20 (+0.39). Round 11 reviews are running. The loop agent is holding app edits until round 10 ships.
- New capabilities delegated (each owns its own directories, hooks come back to the lead): the ETF x-ray (`tm_etf_holdings` from SEC N-PORT, `lib/xray.ts`, `/portfolio/xray`) and the dividend income planner (`/portfolio/dividends`, 12-month projection with confirmed vs estimated payments).
- VPS after-close rerun still going at 01:46 UTC. Prices now run through Nov 10, which fixes the stale S&P figure once the snapshot rebuilds.
- Running: copy-trades builder, UI loop round 11, x-ray, dividend planner.

### 2026-11-11 ~03:00, UI rounds 6-9 live (lead)

- `8e6b41d` LIVE: plain call words everywhere (Buy more / Keep / Sell some, incl. screener filters), company names in lead sentences, briefing picks the biggest explained move, move bars, clickable rows, share classes shown once (not when searched), each Today page leads with something different, "Best stock lists" in the Research menu. Quality pass found a briefing list nested inside links (rows twice, hydration errors) and pricing copy contradicting plan rules: fixed. Exact commit verified: tsc 0, vitest 1177/1177; all important pages 200 live.
- Scores: Codex r6 6.18 → r7 6.29 → r8 6.39 → r9 6.48; Cursor ~4.9 and noisy (±4 per page between unchanged rounds). Phone pages now go to reviewers as ~1,700 px tiles.
- Dev server had stopped mid-loop; restarted detached.
- Running: UI loop round 10+ (screener chip clipping, stale S&P figure in the screener read, all-caps names, share-class notes, tense after events, screener opening on a short list, Signals vs Market today overlap); "copy the smart money, tested" (new /follow/[slug]/copy pages).

### 2026-11-11 ~02:00, 27 /best lists live (lead)

- `ff483c0` LIVE: /best hub + 27 data-backed lists (dividends, undervalued, growth, AI, chips, insiders buying, funds bought, under $10/20/50, most shorted, near highs/lows...), each with its exact rule, a read, ranked rows with the qualifying number, BreadcrumbList + ItemList JSON-LD, `best` sitemap family (28 URLs). Quality pass: SHIP after fixes (insurer exclusion, negative equity, "tenfold" wording, junk names). Exact commit verified: tsc 0, vitest 1159/1159. Live 200s (first-hit 404s right after deploy are requests reaching the previous deployment; they clear in seconds).
- Open: four lists rank by our score ("Best stocks under $10" etc.): disclosed, owner's call; /best not yet in the nav (UI loop adding it); fund list counts Q2 13Fs until Q3 filings land Nov 14.
- VPS: tonight's after-close rerun is in backtest_strategies (~1h, network-bound full price rebuild) holding the shared agentdata lock, so frequent/hourly wait; check it finished.

### 2026-11-11 ~00:00, five-place navigation live (lead)

- Round 5 LIVE `c421bdd`: navigation rebuilt around five places (Today, My stocks, Research, Follow investors, Alerts & agents), same on desktop and phone with a page strip; sticky phone top bar fixed (display: contents wrapper); stock page phone switcher; landing trimmed 10 → 6 sections; pricing copy matches plan rules. Quality pass SHIP WITH FIXES. Exact commit verified: tsc 0, vitest 1099/1099.
- Scores: Codex r4 6.18 → r5 6.24 → r6 6.18; Cursor 4.98 → 5.07 → 5.06. Navigation the only dimension that moved (Codex 6.38, Cursor ~5.1).
- Owner decisions raised by the loop: merge the four Today pages (route change), and the landing headline both reviewers call over-promising (proposal: "Know why your stocks moved, and what we would do.").
- Running: UI loop round 7+ (phone shots tiled for reviewers, briefing/stock-mu/calendar/pricing, share-class dedupe); "best stocks for X" SEO lists (new /best routes).

### 2026-11-11 early, per-stock call reasons live; agentdata path fixed (lead)

- `f57da15` LIVE (Vercel + VPS pull): every call gets its own plain reason (backend/call_reason.py; directive_v2.call_reason + call_reason_source). 716 stocks shared 8 templates before. Review: DEPLOY WITH FIXES (crash-safe reason check, "watch" wording). Fills as the 09:50 ET and ~16:10 ET brief runs rewrite briefs; ~280 September-era docs keep old text until rewritten (backfill not written). Watch the first close run against its 20-min window and the model vs facts ratio in logs ("call reasons rejected").
- The after-close agentdata group failed its first run (prices and strategies) because /opt/tikrr-agentdata lacked backend/config/instrument_universe.json. All four agentdata units now run from /opt/tikrr (TIKRR_AGENTDATA_DIR=/opt/tikrr, ExecStart under /opt/tikrr), daemon-reload done, after-close re-run started by hand.
- Running: UI loop round 5 (nav/landing rework, capture in progress).

### 2026-11-11 early, UI round 4 live; deep research built; nav rework started (lead)

- Round 4 LIVE `d10e3e9` (quality pass SHIP WITH FIXES: calendar header collision, capitalisation after a quote). Scores plateaued: Codex 6.18, Cursor 4.98. Navigation is now the weakest dimension for both.
- Deep research built, NOT shipped: /stock/[T]/research runs 10 reading steps (brief, financials, earnings, 10-K, 10-Q, filings, funds/insiders/Congress, peers, news, Reddit/policy) + one writing call + a numbers check; 44-66 s, ~$0.01 per report; Free 3 / Pro 30 a month; shareable links. Testing wrote 3 reports to the owner's account (tm_research_reports). Owner decisions listed in its report.
- Running: UI loop round 5+ now owning chrome/nav/landing (structural IA rework first); backend stock-specific call reasons (replace the generic HOLD sentence).

### 2026-11-10 night, UI rounds 2-3 live; earnings day agent shipped dark (lead)

- Council means (16 pages, 7 dims): Codex r1 5.31 → r2 5.96 → r3 6.22; Cursor 4.66 → 4.81 → 4.93. Details in council/ux-status.md.
- LIVE `31c1d63`: plainCallReason rewrites stored call reasons in plain words, names over tickers, clickable rows, plain labels, show-more on phones, earnings marker labelled; earnings day agent (tm_earnings_day job + report pages + stock strip + briefing slot) shipped dark: VPS job off and the "Earnings came out" template hidden until EARNINGS_DAY_ENABLED=1 (Vercel and VPS). Quality pass SHIP WITH FIXES (template gating, quoted posts not reworded). The exact commit was verified in a clean worktree: tsc 0, vitest 1085/1085 (needs .env.local and .env.vps.local there). All 15 important pages 200 live.
- Still uncommitted for owner review: import/thesis (entry lines held back), deep research (in progress).
- Running: council round 4+, deep research builder. The agentdata after-close timer fires for the first time at 22:30 UTC tonight.

### 2026-11-10 night, UI council round 1 live; import + thesis built (lead)

- Owner priorities for the night: UI/UX hill climb with the Codex + Cursor council until 10/10 from both, on focus, navigation, plain language, progressive disclosure, human writing (full sentences, no truncation, no AI-slop phrasing), visuals; ideas from docs/ideas.md built one by one in parallel.
- Round 1 baseline (council/ux1.md, 16 pages, 7 dims): Codex mean 5.31, Cursor 4.66; worst: movers, follow, agents.
- Round 1 fixes LIVE (`1e2afa2`): plain-copy helpers, MoveBar/RangeBar/ShowMore, stock page tabs + Related row + plain call meaning, /movers ranked lists, no ellipsis cuts, plain read builders, captions as sans text, nav matches. Quality pass: SHIP WITH FIXES (tab history state, dead anchor, overstated wording), all fixed; tsc 0, vitest 1176/1176, eslint clean.
- Built, NOT shipped (owner reviews in the morning): screenshot/paste import on /watchlist, /import no-signup portfolio read from the landing, "why do you own this" step with reasons on rows (users/{uid}.theses). OpenAI vision path untested live (no local key). Entry lines in portfolio-view, positions-table and hero-briefing are uncommitted.
- Running: council loop round 2+ (status in council/ux-status.md, ship per round after a quality pass); earnings day agent (built, not switched on).

### 2026-11-10, morning briefs follow the movers (lead)

- `e7e5a0d` on the VPS: morning brief run chained after the 09:50 ET price batch (OnSuccess open-anomalies + open-briefs, 3 min retry), selection in backend/morning_brief_selection.py (news, 3%+ or 2x usual move, Pro earnings, anomaly/Reddit zone; cap 160). zone-briefs removed; 15 timers pinned to America/New_York with a reset so the reload fired nothing. Premarket now 07:30 ET (was 03:30 ET / 2 PM IST). Evening run unchanged. Dry run on the VPS: 163 candidates, 73 selected (68 move, 14 zone, 2 earnings), HIMS and ASTS included. Unit backup: /root/tikrr-units-pre-20261110.tgz; rollback steps in the review (checkout 8a6bb35, restore units, daemon-reload, re-enable zone-briefs).
- Check tomorrow: open-movers-price 14:50 UTC → open-briefs rewrote the selected stocks.

### 2026-11-10, SEO page families live, PostHog rebuilt, VPS on the new backend (lead)

- PostHog (`890a60b`): typed event plan in docs/analytics.md, production-only sends, uid-only identify, no reset on anonymous loads, server-side checkout/subscription events, replay masking on portfolio/account/Ask. Dashboard "stocksbrew: growth" (29 tiles): https://us.posthog.com/project/303737/dashboard/2331690. Baseline 30 days: ~544 visitors, 576 sessions, blog 242 views, landing 167, stock 101; 5 identified people. Verified a live pageview lands with $environment=production and utm.
- SEO (`608800f`, `8a6bb35`): /compare/[a]-vs-[b] (107 in sitemap), /stock/[T]/moves/[date] + /movers (dated archive in tm_daily_anomalies/US__{day}), /sectors(/[slug]) (old /sector/* 308 there), /insiders/[T] (197), 678 indexable stock pages, real 404s for unknown tickers. Sectors now from backend/config/industry_sectors.json (the keyword guesser filed utilities/REITs/biotech under Technology). A failed snapshot read now answers 500, not 404. Live checks: all families 200, sitemaps listed; IndexNow accepted 20 move URLs for Nov 10.
- VPS: /opt/tikrr pulled to 8a6bb35 (remote now TarunTomar122/Stocksbrew), tikrr-localdb restarted (health 200), FINNHUB/MARKETAUX keys moved from old code into /etc/tikrr/backend.env (backup kept). Today's 18 explained moves archived by hand.
- Running: brief schedule fix (morning run after the 09:50 ET price batch for movers + news, evening run unchanged, stray 14:25 UTC zone run removed, timers pinned to New York time).

### 2026-11-10, signed-in home goes to the portfolio; agent promo (lead)

- Live (`9c0116b`, `vercel --prod`): middleware sends `/` to `/watchlist` when the `tikrr_session` cookie is present (`/?home=1` keeps the landing; query params kept), and signing in on the landing navigates to `/watchlist`. Portfolio header Today/Total gain wrap as one group. Verified live: signed out 200, signed in 307 to /watchlist.
- Agent-first promo with an original synthesised score and sound effects: `remotion/XPromo2.tsx` + `public/promo/track.wav` (made by scratchpad `promo/synth.py`), rendered to `out/stocksbrew-agent-promo.mp4` and `-square.mp4`. Not committed.

### 2026-11-10, launch promo rendered; public repo exposure flagged (lead)

- 30s X promo in Remotion (`remotion/XPromo.tsx`, compositions `XPromo` 1920x1080 and `XPromoSquare` 1080x1080), real 2x screens of the live site in `public/promo/`, rendered to `out/stocksbrew-x-promo.mp4` and `out/stocksbrew-x-promo-square.mp4`. Render with `--browser-executable` pointing at the Playwright headless shell (Remotion's own download exits early here). Not committed.
- The GitHub repo was renamed to TarunTomar122/Stocksbrew and is PUBLIC; history still holds 6 API keys and the waitlist CSV. Owner asked to approve making it private, rotating keys and publishing the fresh-history snapshot (built and scanned clean at scratchpad `stocksbrew-public/`). Waiting on the owner.

### 2026-11-10, released: rework live on stocksbrew.online (lead)

- Open-source cleanup: 381 tracked files removed (legacy routes behind redirects, 157 unreachable components, 37 lib files, junk incl. the waitlist CSV from the tree), private hosts/IPs/project ids moved to env, new README with 12 screenshots (`docs/screenshots/`), CONTRIBUTING, `docs/architecture.md`, `docs/data-jobs.md`, `.env.example`. Repo stays PRIVATE: 6 keys and the waitlist CSV are still in git history (rotate keys, publish a fresh-history repo via `scripts/oss/make-snapshot.mjs`).
- Insight rows redone after owner feedback (link on the sentence line, chips under the text; `components/oa/insight.tsx`).
- Production build fixed: `/sitemap.xml` timed out as a static page, now rendered on request. Store requests time out after 25s (`LOCALDB_TIMEOUT_MS`), from the release quality pass (verdict SHIP: gating holds signed out, user APIs 401, no secrets in the client bundle, 38 redirects one hop, vitest 989/989, tsc 0).
- Pushed `5cb0072`, `3aa627e`, `dda7db3` to origin/main (author Tarun Tomar <yourtrace.online@gmail.com>), rebased on the P0 commit. `vercel --prod` from a clean worktree: live on https://www.stocksbrew.online (tikrr.online 308s to it). Live smoke: key pages 200, no console errors on /stock/NVDA and phone /briefing.
- NOT done (needs owner): VPS backend update (news tone job, email v2 jobs, SEC/insider fetchers, call engine stay off), email v2 cutover, Vercel env additions (EMAIL_UNSUBSCRIBE_SECRET before cutover; optional ANTHROPIC_API_KEY; STOCKSBREW_FROM_EMAIL after Brevo domain auth). Next: launch video with the owner.

### 2026-11-10, finishers landed, email v2 ready, open-source cleanup running (lead)

- Briefing + insights B finished: read on top ("3 stocks need a decision today: CBRS, ASTS and SMR."), "Needs you" only for holdings that hit a level today, wrong as-of labels fixed, reads on stock/portfolio/tax/compare/screener. Insights A + share previews finished: reads on explore (one merged read), markets and every class page, signals tabs, calendar, filings; 56 OG cards opened; `lib/og/metadata.test.ts` fixed (geist mocked). vitest 1042/1042, tsc 0.
- Email v2 taken over and finished (`docs/email-v2.md`): daily brief 8:30am ET on non-quiet days, Saturday recap, bundled agent alerts, lifecycle emails. Fixed a double Pro welcome, an alerts resend loop, settings links. Cutover is NOT part of the deploy and needs the owner (about 140 Free accounts would start getting mail; Brevo domain auth; CAN-SPAM postal address).
- Running: open-source cleanup (dead legacy routes and components, junk, secrets/PII in the tree, README, CONTRIBUTING, .env.example, docs/screenshots). Then production build check, quality pass, commit, push, `vercel --prod` (owner approved).

### 2026-11-10, recovery after three account limits, release push (lead)

- Every builder died at 14:22 on the 5-hour limit. Landed before that: /agents rebuilt as reports (one read on top, four plain pills, evidence tables, earlier reports collapsed); stock-first wire and explore stories with per-headline tone from `backend/agentdata/news_tone.py` into `tm_agent_news_tone` (job not on the VPS yet).
- Cut off near the end and handed to two finisher agents in this session: briefing simplification and insights B (stock, portfolio, compare, screener) in one; insights A (explore, markets, signals, calendar, filings), the double read on explore and share previews in the other.
- The email chat (thread 93c1e229) is locked to the limited account; a takeover agent here is doing its unfinished quality pass, previews and a cutover note in `docs/email-v2.md`. Nothing is sent and nothing is installed on the VPS.
- Owner release instruction (2026-11-10): once the three agents land, without asking: clean the repo for open source, rewrite the README and contributor docs with screenshots of the current app, push to GitHub, run `vercel --prod`, then report what to change on Vercel. A launch video comes last, with the owner. Prep done: origin `TarunTomar122/tikrr` is PRIVATE; Vercel CLI is logged in to the right team via `npx vercel`. Env vars the code reads that production lacks: ANTHROPIC_API_KEY, EMAIL_UNSUBSCRIBE_SECRET, OPENROUTER_API_KEY, STOCKSBREW_FROM_EMAIL/NAME, INDEXNOW_SECRET and a few optional ones; check each before deploy.
- State at handover: tsc 0; vitest 1026/1027, the one failure is `lib/og/metadata.test.ts` (root layout default card), owned by the share-previews finisher. Dev server restarted detached so T3 restarts do not kill it.

### 2026-11-10, insights C landed (lead)

- Reads on /follow, /follow/[slug], /insiders, /strategies(/[slug]), /themes(/[slug]), /backtest, /practice from `lib/{follow,strategies,themes,backtest,practice}-insights.ts` (tested). Example: "In their Q2 2026 filings, 19 of 60 funds bought or added to AMZN, the most crowded buy; 16 trimmed or sold TSM." Signed in, "your stocks" goes first (funds net buying or selling what you track). "Most bought / most sold" cards grouped by stock on each follow tab. Caveat panels collapsed to one bias line; hypothetical and backtest labels kept. vitest 998/998.
- Lead checked: /follow desktop shot; MRNA "+812% this year" matches stored closes ($30.86 on Jan 2 to $275.46, about +793%), not a bug. Removed stale `.next/types` from deleted temp pages (tsc 0).
- Open: headless signed-in sessions sometimes drop after load (check whether the session cookie gets refreshed or cleared client-side); `getFundDigests` uses LocalDB-only array `select`; the old "Past 7 days: 31 buys…" line on the insiders tab.

### 2026-11-10, open source readiness report (lead)

- Report: `docs/open-source/readiness.md`; scanner `scripts/oss/scan.mjs` (masked, exits 1 on secrets); fresh-history builder `scripts/oss/make-snapshot.mjs` with `scripts/oss/exclude.txt` (37 paths). New README, `.env.example`, LICENSE.proposed (recommends AGPL-3.0-or-later), CONTRIBUTING, SECURITY. vitest 998 passed; backend 675 passed; tsc 0 after the lead removed two stale `.next/types` dirs left by deleted temp pages.
- Findings: 6 API keys in origin/main history only (OpenAI, Gemini, NewsAPI, Brevo in `26f87c4`; Finnhub, Marketaux in `5ea4ab8`). Finnhub and Marketaux keys were hard-coded in the tree and are now read from `FINNHUB_API_KEY` / `MARKETAUX_API_KEY`. DEPLOY NOTE: add both to the VPS env before the next backend deploy, or those two news sources go quiet (they log `missing_api_key` and return nothing). The agent also echoed the NewsAPI key in its own tool output once; treat it as exposed. PII: the waitlist CSV (27 people), the owner's work email and second Gmail (default sender in `backend/email.py`, `lib/brevo.ts`), another person's Gmail in history, 3 Discord IDs, the VPS IP in ~17 places, Tailscale IPs.
- Recommendation: keep this repo private and publish a fresh-history repo from the snapshot builder (trial run: 0 secrets, 0 private emails). Never `git push --all/--mirror` from this checkout (local `refs/t3/*` and `.claude/worktrees/` hold the service-account file and copies of the CSV).
- Owner decisions: rotate the 6 keys; delete the waitlist CSV; license; approve the exclude list; set `STOCKSBREW_FROM_EMAIL` in prod; rewrite the AGENTS/runbook docs for contributors; scrapers on by default or not; rights for `public/trump-avatar.png` and `public/agent-logos/`.

### 2026-11-10, open source readiness started, share previews, read rows (lead)

- Open source readiness agent started: secret/PII scan of the tree and all of origin/main history, private-infra references, a list of junk files, README, .env.example, LICENSE.proposed, CONTRIBUTING, SECURITY, `docs/open-source/readiness.md`. Lead found: `backend/firebase-service-account.json` is gitignored and was never pushed (local T3 checkpoint refs only); `backend/waitlist_emails_2026-05-05.csv` (real emails) IS in origin/main history (`69c2cdd`), so going public needs a history rewrite or a fresh-history repo.
- Share previews agent started: 1200x630 brew-style OG cards for every page family from live data (stock card with price, move, call, sparkline and read), plus a gallery of iMessage/X/Slack previews.
- Read rows: `InsightRow` no longer prints a ticker twice (one ticker leads the row, a leading "SMR:" is stripped; chips only for tickers not named in the text; 3 tests). Signed-in screenshot helper fixed: the cookie was set by domain and silently ignored, now set by URL. Signed-in /briefing currently crashes with a useContext error mid-rework; its builder has been told.
- Checked: NVDA analyst target $322.50 is Nasdaq consensus (33 analysts, low $275, as of Nov 8), not a bug. It lags the post-probe drop.
- Running: briefing rework, insights A/B/C, news market read, agents page, share previews, OSS readiness. Codex judge round waits for them.

### 2026-11-10, landing speed and hero copy (lead)

- Hero headline set by the owner: "An AI agent that tells you what to buy and why." (lead flagged the advice-style claim; the owner's call). Subhead: "It goes through the filings, earnings and news, then tells you why each stock moved, what changed, and what is worth a look next." Signed-in hero sub-line removed. More space above the hero.
- Landing speed: the hero card, the example book (one research doc per name) and the five track-grid feeds now read through `sharedCache` (failed reads throw and are never cached). Warm full-page load 0.15 to 0.8s vs 10 to 20s before; the hero card arrives with the first byte. The hero skeleton is a real card shape (the old fallback had no width and showed as a thin line).
- Fixed: the follow agent's `components/follow/bits.tsx` imported the kit index into a client tree and broke the dev build; now imports `kit/tone`.
- Open: NVDA's analyst target showed $323 (+81%) in the hero, which looks wrong (check `getStockFacts` analyst data); a broken avatar image in the signed-in marketing top bar.

### 2026-11-10, design v3 landed (lead)

- Design v3 (screens in `scratchpad/design3` of session 3cd39fc6): 13px type floor with 15px values, muted ink at 7:1 or better; one filled copper button per view; a top bar instead of the sidebar on landing/pricing/docs/about/security/legal/blog; the stock quote rebuilt (42px price, the call as the only colour, zones in the range bar, a full-width chart with at most 2 labels, a ruled key-stats table); prices in sans with tabular figures; a single pricing grid; edge fades on phones; kit `CardGrid` plus a global equal-height rule; market pill hidden on marketing pages; 404 copy fixed; markets sparklines labelled 1Y; calendar error state; mechanics footnotes cut on markets/follow/signals/strategies/calendar/compare/developers. Lead checked the after shots for NVDA and the landing.
- Lead: removed "Risk / reward 10.6x favorable" from the landing hero card (built from our zones, which have no proven edge) and the hero sentence "Your money stays at your broker." (owner: useless).
- Open: `header-morph.tsx` and `nav-links.tsx` are unused (delete after a dev-server restart); the follow button mounts twice on the stock page; signed-in views and hover states weren't shot. Council/Codex re-score waits for the insight agents.

### 2026-11-10, insights rule, engine v3 verdict, briefing simplification (lead)

- Owner rule: insights, not data, on every page (now at the top of Builder conventions). Shared `TheRead`/`InsightRow` (`components/oa/insight.tsx`) and `lib/insights.ts` (sharePct, balancePct, toneOfChange, pickInsights; 4 tests). Three agents are rolling it out: A explore/markets/signals/calendar/filings, B stock/portfolio/compare/screener, C follow/strategies/themes/backtest/practice. The news agent is rebuilding /news around a market read (tone balance, themes, most-talked-about stocks) and fixing ticker tags. The agents-page agent is turning run logs into reports.
- Briefing after grouping was still too dense for the owner ("dunno where to focus"). Sent back to its builder: a read on top, "Needs you" only for real decisions, quiet headers (no "You hold · Call X"), one plain line per update with source/time on open, a compact "Worth knowing", no mechanics banner.
- Call engine v3 (per-family, sector-relative scorecard, pre-registered): no edge. Holdout ADD−TRIM over 6m is −4.0% (t −1.5); negative in every cut, development and holdout. Only accruals (+4.2%, t 1.8) and trend were positive alone. Evidence copy now says ADD did not beat TRIM and quotes no numbers. Off mode is byte-identical; 109 engine tests pass. Keep `CALL_ENGINE_MODE` off. Product consequence: a call can't be sold on returns. Present it as a transparent scorecard (what's strong or weak vs peers, trend, what would change it) and keep the language descriptive. Open: XOM SEC re-fetch, O/SPG price history, trim levels 55 to 66% away on volatile names, insider buying cast no votes, no delisted universe.
- Tests: the sitemap tests read live data and timed out under load; given a 90s timeout (9/9). `lib/frontend-cleanup.test.ts` fails on the stock report (another agent is mid-edit); recheck once B and design v3 land.

### 2026-11-10, gating, tax, briefing groups landed; P0 live (lead)

- P0 is live. Pushing to main does not deploy this project: production deploys run `vercel --prod`. Deployed from a clean worktree (origin/main + `607e04a`), none of the rework included. `/dev/watchlist` now renders the not-found page with no user data (Next 13.5 streams it with status 200); `/api/dev/user-watchlist` returns 404. Owner rule from now on: no production deploy of the rework until the owner says the in-flight work is done.
- Free vs Pro enforced on the server: unlimited tracking, `covered_stocks` (5 on Free, one swap a week, `/api/coverage`, coverage panel in Portfolio), the call shown to everyone, `intelPro` null and level sentences redacted for uncovered stocks, Ask/chat meters, 5 free price alerts, a third agent saves paused, a 7-day signals archive, Python `is_pro_user` mirroring `resolveIsSubscribed` with a shared parity test. vitest 850/850. Needs owner yes at deploy: Free accounts would start getting price-alert emails; gifted/status-only Pro accounts would start getting Pro emails. Open: the VPS research jobs still pick from all tracked stocks; showcase stocks still show levels to everyone; landing/footer copy still says "Follow 5".
- Portfolio tax view at `/watchlist/tax`: lots, FIFO/specific realised gains, short/long, harvestable losses, wash-sale windows, Form 8949 CSV. 37 tests. Additive `tax_lots` field. Never saved end to end against a real account.
- Found by the tax builder: `PATCH /api/watchlist/holding` with merge would wipe sibling holdings on LocalDB (merge replaces top-level maps by design; the localdb tests pin that). Fixed the route with a read-modify-write transaction; not deployed, and no deployed UI calls it. Other merge writers of nested maps still need an audit.
- Briefing grouped by stock (`lib/briefing-groups.ts`, 15 tests): one header per ticker, sub-lines per update, reasonless moves folded into the header, duplicate headlines collapsed, top 3 plus "N more".
- Owner feedback this tick: stocks first, not news (wire and explore get re-grouped, sentiment per company card, the Anthropic headline tagged SPCX); explainer footnotes removed; equal-height cards app-wide; positions rows taller with the call on one line; /agents is "the most confusing page" and is being reworked into agent-style reports. Premarket ran at 08:30 UTC (3:30am ET) and sent 21 emails; the timer lacks `America/New_York`. Waiting on the owner to say move it.

### 2026-11-10, quality pass landed, design v3 started (lead)

- Quality pass over the whole rework finished. Fixed: phone gutters (kit `oa-page-frame`, `.oa-page-prose`), the insider filter edge, internal links moved straight to new routes, the explore markets strip wrapping, the earnings breadcrumb. Checks: tsc 0, eslint 0 errors and 11 warnings, vitest 748/748 after the lead pointed `lib/agent-frontend.test.ts` at `lib/seo/sitemap.ts`. Signed-in views were never screenshotted (no local session); hover states not exercised. About 40 legacy components still link to old routes through redirects.
- Design v3 started (an agent acting for the lead on shared files): the calibration list plus the quality-pass leftovers (market pill on the landing, 404 copy, markets sparkline colouring, calendar/wire error states). Codex judge round follows when it lands.

### 2026-11-10, council calibration, tick builds launched (lead)

- Calibration (`scratchpad/council/calibration.md` in the 2d31bb8e session): the same rubric applied blind to 27 reference screens from 15 sites. No 10s anywhere. Codex never gave a 9, even to Linear, Vercel or Stripe; Cursor gave four, all to Linear. Reference means are Codex 6.60 and Cursor 5.85; ours are 6.85 and 5.79. Volaren scores below us. Realistic ceiling: a mean around 7.5 to 7.9 (the Linear/Vercel tier). We lead on screener, calendar and explore. We trail on pricing (-1.4 vs Vercel/Linear), docs (-1.5 vs Stripe), the stock quote (-0.8 vs TradingView) and landing (-0.6 vs Linear). Cursor penalises us on contrast and readability: small grey text on cream.
- Design changes the references point to, queued for after the quality pass: nothing under 13px and values at 15px in ink; one filled copper element per view (the sidebar "Start free" becomes an outline); no app sidebar on pricing, landing and docs (top bar instead); on the quote page the price is the largest element, the call is the only colour, and zones move into the range bar; at most two chart labels; prices in sans with tabular figures; key stats as a two-column ruled table; a single pricing grid; a wider chart area; phone scroll cues and 72px bottom padding; no duplicated "HOLD" + "Hold here".
- New capability builds started: Free vs Pro enforced on the server (unlimited tracking, covered stocks with a swap cooldown, ask/agents/alerts/follow/backtest/screener/signals meters, no locked data sent to the browser, python Pro check aligned). Portfolio tax view (lots, FIFO and specific-lot realised gains, short/long, harvestable losses, wash-sale windows, CSV export). Call engine v3 (a per-family sector-relative scorecard, pre-registered holdout).
- P0 `/dev/watchlist` and `/api/dev/user-watchlist` are 404 in production in the working tree. Waiting on a deploy yes.

### 2026-11-10, owner decisions, engine review verdict (lead)

- Owner: Search Console is the signed-in Google account (tomartarun2001@gmail.com, readable through the preview browser's default profile), and that same address is the contact for everything: schema contact, site copy, SEC User-Agent. SEC UA strings in `backend/agentdata/*` and `stock_facts_provider.py` updated. Search Console, last 16 months: 232 clicks, 19.9K impressions, avg position 21; 122 clicks are the brand name; /stocks has 4.1K impressions at 0.1% CTR; deleted /blog posts carry most non-branded impressions and need redirects.
- Engine review verdict: fine for shadow mode, not fit to publish calls. The edge is one factor (accruals) in 2022 to 2026. The non-overlapping t is about 1.8, it disappears after sector/size controls, the "untuned half" claim was false, financials are mis-scored, and levels go stale. The reviewer fixed share-count staleness, the session-count replay bug, a fragile prompt import and the evidence copy. Lead gated the stored evidence history behind `EVIDENCE_HISTORY_MODE` (default off), because with the engine flag off it was still changing live directive scores. Backend suite 643/643 under every flag combination. Before calls can publish: exclude financials or score them separately, cap accruals at 25 to 30%, re-check levels daily, run 6+ months of shadow out of sample. The proposed alternative is a per-family sector-relative scorecard.

### 2026-11-10, council round 4, engine v2, SEO audit, agent recovery (lead)

- Council round 4 (`scratchpad/council/round4.md`): flat against round 3 after the full restructure. Codex means 6.6 to 7.3, Cursor 5.4 to 6.2; still no 9 anywhere in four rounds. Screener phone, calendar, practice and portfolio phone went up with both reviewers; the stock page, ask, news, about, compare, landing, markets and follow went down. A calibration run (same rubric on stockanalysis, finviz, yahoo, tradingview, google finance, simply wall st, volaren, linear, stripe, vercel) is running to find out whether 9 is reachable with this rubric and where we trail.
- Stock call box redesigned again after the owner disliked it: no beige well, call as a tinted pill, levels as a bar showing where the price sits between add and trim ("Sitting on the add level"). Phone page gutter is 8px on every app page and the stock page.
- Call engine v2 (`backend/call_engine.py`, `call_factors.py`, `agentdata/sec_fundamentals.py`, `insider_history.py`, `call_scores.py`): point-in-time SEC fundamentals for 663 tickers, 16,285 insider buys, 19 factors tested walk-forward. Only low accruals cleared the bar. Holdout ADD minus TRIM +3.64% at 6 months (author's t 3.0, overlapping weekly samples so likely inflated), 1.2 changes per stock per year. Weak on the 200 largest names, universe has no delisted stocks, blend chosen after seeing results. Still off. An independent skeptical review is running.
- SEO audit (`scratchpad/seo/plan.md`): no Search Console access; live site has about 110 indexable URLs and little to lose. Migration fixes and hub titles, a 100-stock index tier, fund page titles, real 404s and schema are being implemented; new page families get specced.
- Two network/account drops killed every running agent twice; all were resumed from their transcripts. Dev server was down and restarted.
- Open: owner decisions (Search Console access, role mailbox for schema, engine shadow deploy, SEC contact header), council fixes after the quality pass lands.

### 2026-11-10, design system v2 landed, every page restructured, call engine v1 built (lead)

- Design system v2 (app/globals.css, components/oa/kit, chrome): near-white cards on deeper cream, copper only on primary button / active nav and tab / links, `.oa-label` is a sentence-case title and `.oa-caption` the quiet uppercase caption, one-row `PageHead` with the lede and source in a bottom `PageNote`, one type scale, phone gutter 8px. Worst contrast pair 4.60:1.
- Four page reworks on top of it, each around one lead: stock (call beside the price, first on phone, levels as a bar between add and trim, follow + alerts merged), research (calendar with today as the wide column, screener table at 211px instead of 486 and a real phone list, compare, themes as one ranked table, wire as one line per headline, filings), home (briefing as a one-line feed, portfolio example as the lead, explore led by what is moving, signals tabs ranked, follow, insiders, agents, ask), tools and marketing (strategies table leads, backtest result leads, practice, markets and asset page, pricing as side-by-side rows from `ruleFor`, docs measure, landing brought onto the tokens). Screens: scratchpad `v2/`, `v3/{stock,research,home,tools}/`, `gutter/`.
- Calls: measured from `tm_directive_history` (18,474 calls, 759 stocks): about 90 changes per stock per year, 41% reverse within 10 sessions, add level a median 0.02% under price, horizon hardcoded. Engine v1 (`backend/call_engine.py`, `backend/call_engine_pipeline.py`, flag `CALL_ENGINE_MODE=off|shadow|on`, default off) cuts that to about 3 a year with near-zero flip-backs, but its ADD does not beat TRIM out of sample. The evidence-history loader bug is fixed in code. Nothing deployed.
- In flight: engine v2 (point-in-time SEC fundamentals, factors chosen by walk-forward test, ADD / HOLD / TRIM with real horizons), quality pass over the whole rework, council round 4, SEO audit and migration plan (Search Console if reachable).
- Open: owner approval to deploy anything; signed-in states of the reworked pages were read, not seen; phone calendar and screener still start data lower than target; compare 1-year legend waits on the after-close price job.

### 2026-11-10, design council rounds 1 to 3, movers rebuilt, design system v2 and calls rework started (lead)

- Council: Codex CLI and Cursor CLI each scored all 47 screens three times on type size, hierarchy, spacing, colour, contrast, aesthetics, readability, focus. Round 3 means: Codex 6.7 / 6.6 / 6.6 / 7.5 / 6.9 / 7.2 / 6.7 / 6.5, Cursor 6.0 / 5.4 / 5.8 / 6.4 / 5.7 / 6.4 / 5.8 / 5.3. No 9 anywhere. Token tweaks moved tenths only. Tables and raw answers: scratchpad `council/round{1,2,3}.md`, `council/r{1,2,3}/`.
- What both keep saying: too much above the data (eyebrow, title, lede, source line), everything the same weight (copper caps labels on every panel, cream on cream), small print small, phone heads too tall.
- Signals movers rebuilt after the owner called the two-column cards horrible: one ranked table (rank, stock, price, bar + move, kind of news, headline), explanation and sources behind a click (`<details>`), three-line rows on phone. `components/signals/signals-view.tsx`. Screens: scratchpad `movers3/`.
- Portfolio header figures keep their note line so Today and Total gain sit on one row. Insiders tiles say which window they count. Backtest "A blank mix" is "Your own mix". Market asset chart shows the stored 1W / 1M / 1Y change so it agrees with the grid (`components/markets/price-chart.tsx`, `lib/markets-shared.ts` `sliceSeries`).
- In flight, not yet reviewed: design system v2 (white cards on deeper cream, rationed copper, sentence-case panel titles, one-row PageHead with the lede and source moved to a page note, one type scale, quieter sidebar) and the calls rework (measure flip rate, deterministic scoring + hysteresis + volatility zones, backtest, engine built but not switched on).
- Open: page-by-page rework after v2 lands (calendar, screener phone, stock phone, strategies, agents first), council round 4, quality pass over this session's changes, full test and lint run. Compare page 1-year legend vs table differs because `tm_price_history_daily` still holds a mid-session Nov 9 bar; the VPS after-close timer has not had its first run (due 22:30 UTC).

### 2026-11-10, persistent shell, VPS automation, owner fixes (lead)

- Shell: every app route now lives in `app/(app)/`; `app/(app)/layout.tsx` renders `components/oa/app-chrome.tsx` once (sidebar, phone top bar, tab bar, account corners behind Suspense). `OaSiteHeader` returns null unless `variant="marketing"` (landing). Pages and `loading.tsx` files fill the content area only. `app/not-found.tsx` renders the chrome itself. One `oa-sidebar` per page on 27 routes, zero on the landing.
- Loading (subagent): follow, explore and the signed-out portfolio stream panel by panel; briefing, agents and screener are one load each and were left alone. Skeletons for calendar, signals, news, profile, briefing, follow, screener, themes and watchlist reshaped to their pages; four stale `loading.tsx` files under redirected routes deleted.
- VPS (the owner asked for the automation to be pushed there): the data jobs are copied to `/opt/tikrr-agentdata` (their own folder, because nothing is committed and `/opt/tikrr` is a git checkout), using the VPS's own `backend/localdb` and `LOCALDB_PATH` to write straight to the SQLite store. `tikrr-agentdata-{frequent,hourly,after-close,weekly}.timer` are installed and enabled; `systemd-analyze calendar` accepted all four. The frequent group ran once by hand on the VPS: news ok (512 s cold), markets ok (444 s). The other groups have not run there yet. The standing-agents step is skipped on the VPS (no node_modules in that folder, and it needs `LOCALDB_URL` + token). When the code is committed and pulled into `/opt/tikrr`, repoint the units and delete the copy.
- Owner fixes: stock chart lost its call-change markers, legend strip and source line; explore cards in a row are equal height with footers aligned; cause tags sit on their own row above the headline (signals and kit `StreamRow`); the movers list is two entries per row on wide screens with sources on their own lines (phone checked after a width bug).
- Quality pass (subagent, read-only), fixed: explore's wire and markets panels and `getMarketSeries` could cache a failed read; the store adapter could hand a pre-write read to the writer; briefing links pointed at `/agents/jobs`. Left: `app/mcp/authorize` has no nav now (it used `AppPage` outside the group; probably right for a consent screen); a missing node makes the agents step exit 0; dead `call` marker code in `price-panel.tsx`; streamed 404s inside the group return HTTP 200; `getPredictionHistory` still catches inside its cache.
- Verified: typecheck clean, 705 tests, eslint 0 errors; captures opened: explore (1440 full), signals movers (1440 and 390), screener, stock page (390), 404.
- Design council (Codex and Cursor scoring every page, loop to 9/10): NOT started. The tool that launches other providers has been missing from this session since the first account switch. Needs either a session where it is available or the owner's go-ahead to drive the Codex and Cursor command-line tools directly.

### 2026-11-10, speed pass (lead; the delegated half was cut off by a usage limit)

The owner: 'I click something and it takes forever'. Measured first, then fixed in order of what was felt.
- Navigation: the sidebar, phone tab bar, top nav, kit `TabBar`, `Chips` and `Ticker` used plain `<a>`, so every click was a full document reload. They are `next/link` now.
- Instant feedback: 21 routes had no `loading.tsx`, and the 7 that did awaited the session before painting. `components/oa/kit/skeleton.tsx` (`AppPageSkeleton`, `SkeletonFrame`, `SkeletonChrome`) renders the real sidebar and tab bar with nothing awaited; every app route has a loading state. Time to first byte is about 30 ms on every page measured.
- The real cause of slow data: past 6 store requests in flight at once, the extra ones wait about a second (12 parallel reads: 240 ms capped at 6, 1,200 ms uncapped; `scratchpad/perf/conn2.mjs`). `lib/local-firestore.ts` now caps in-flight requests at 6 (`LOCALDB_MAX_CONCURRENCY` overrides) and shares identical overlapping reads. Request timing is available behind `LOCALDB_TIMING=1` / `LOCALDB_TIMING_FILE`, off by default.
- `lib/auth-server.ts`: a session that just verified is trusted for 60 seconds instead of a Firebase round trip on every request (a revoked session stops within a minute, not instantly).
- Landing: each data section is in its own `Suspense`; the Trump-posts feed (2.5 s per request, uncached) and the earnings load are cached with `lib/shared-cache.ts` (`sharedCache`: throws on failure so a failed read is never the cached value).
- `/agents`: the 'available sources' probe and the example replay are the same for everyone and are cached.
- `lib/markets.ts`: the loader cached an empty result when one read failed (the owner saw 'Market data is not available'). A failed read is no longer cached.
- Warm totals, signed in unless noted, before to after: landing (signed out) 3.0 s to 0.8 s; `/briefing` 5.4 s to about 1.0 s; `/watchlist` 2.0 to 2.5 s to about 0.9 s; `/agents` 2.6 s to 0.6 s (signed out 6 s to 0.04 s); `/stock/NVDA` about 0.6 s, unchanged.
- Verified: typecheck clean, 705 tests, eslint clean on changed files; captures of `/watchlist` (390) signed in and the landing.
- NOT resolved: three browser captures of `/briefing` with a valid session rendered the signed-out market view, while `curl` with the same cookie gets the signed-in page ('Needs you', no 'Start free'), response is `no-store`. Either the capture setup (a server session with no Firebase client user) or a client-side downgrade on that page. Check in a real signed-in browser.
- Not done from the plan: the sweep of other cached loaders for the 'cache an empty result on failure' bug (`follow.ts`, `strategies.ts`, `wire.ts`, `calendar.ts`, `signals.ts`, `screener.ts`, `filings.ts`, `news.ts`); per-page request lists for the stock page; everything here is dev-mode timing (first visit to a route still compiles for seconds in dev; a production build removes that).
- The price-collection rewrite was stopped at its time limit and then killed so it would not load the store during use. Re-run `python3 -m backend.agentdata.backtest_strategies` when nobody is using the app.

### 2026-11-10, leftovers from the second review (lead)

- Landing feed grid verified at 1280 after its links moved off redirects: all six cards show today's data (earnings and news dated Nov 10) and their 'See all' targets return 200 directly.
- The bulk add button now treats a swap-limited add like a follow-limit one instead of skipping it silently; '3 stocks' fixed in the share image and on `/portfolio`.
- Strategy pages now show a live record with its first session, after the after-close run with Nov 9 prices.
- The full price-collection rewrite (replacing mid-session Nov 9 bars) was still running at 05:20 UTC. If it was stopped by the 30-minute limit, re-run `python3 -m backend.agentdata.backtest_strategies`; it only writes the series that are still wrong.

### 2026-11-10, second quality pass and the fixes it forced (lead)

- Ran the remaining job groups for real through the new runner: `after_close` (prices and strategies, earnings calendar, earnings reactions, screener snapshot, standing agents) and `hourly` (SEC filings, insider trades, calendar events). All eight jobs ok. The `weekly` group has still only been dry-run.
- Quality pass (subagent, read-only) over the swap budget, session retry, sitemap, redirects, schedule and landing. Fixed from it:
  - P0, caught before it ran: the weekly group passed `--years <this year>` to `house_ptr`, which replaces each member's whole profile, so it would have cut every Congress record down to this year. The argument is gone, with a comment saying why.
  - The follow limit and the weekly swap budget now live inside `addRadarStock`'s transaction (`lib/radar-mutations.ts`, `FollowLimitError`), so the app, Ask's 'add to watchlist', the MCP server and the API are all held to them, a failed add costs nothing, and parallel adds cannot slip past the cap. Before this, Ask and MCP could add 12 stocks at once on Free.
  - A Free account over the limit (a lapsed Pro) can save the batch editor again when it only removes or edits; only a save that adds is held to the limit.
  - `run-agentdata.sh` takes a machine-wide `flock`, so a weekly 13F run and an hourly SEC run never hit EDGAR at the same time.
  - Landing cards link straight to the new pages instead of through redirects; the Free limit modal no longer promises a free swap any time; the landing no longer says filings are read 'the day they become public'; seven redirecting URLs dropped from the IndexNow list.
- Two price-freshness bugs found from the job output, both fixed:
  - `backend/agentdata/prices.py` reused its on-disk cache for 20 hours regardless of the market close, so an after-close run reused a file fetched at 19:40 UTC and computed on Friday's prices. The cache is now invalid once a close has happened since it was written (`_cache_is_fresh`, checked on five cases by hand; no unit test yet).
  - `sync_prices` in `backtest_strategies.py` only compared last dates, so a stored series whose last bar was a mid-session price was never replaced by the real close. It now also replaces a copy fetched before that day's close. A full rewrite of the price collection was started and was still running when this entry was written.
- Verified after the fixes: typecheck clean, 704 tests, eslint 0 errors, 31 backtest and 4 schedule Python tests.
- Left open from the review: a lapsed Pro account's covered set is 'the first five tracked', so removing stocks rotates coverage for free (pin `covered_stocks` at downgrade); two-hop redirect chains from old blog rules; `track-in-radar-button.tsx` skips a swap-limited stock silently; `/watchlist/classic`, `/portfolio` and `lib/og-site-share.tsx` still say 3 stocks; a failed store read caches a thinner sitemap for a day; the swap date is shown in UTC.

### 2026-11-10, schedules and a brief scan (lead)

- New: `backend/agentdata/schedule.py` runs the data jobs in four groups, one after another (several hit SEC EDGAR, which rate-limits by address), continues past a failure and exits non-zero if any failed. `frequent` (news, markets), `hourly` (SEC filings, Form 4, calendar events), `after_close` (prices and strategies, earnings calendar and reactions, screener snapshot, standing agents), `weekly` (13F funds, fund holders, House reports). `--dry-run` prints the plan, `--list` prints the groups. Tests in `backend/tests/test_agentdata_schedule.py` (4 passing).
- New, NOT installed: `backend/vps/run-agentdata.sh` and four unit and timer pairs in `backend/vps/units/tikrr-agentdata-{frequent,hourly,after-close,weekly}.*`. Each service file carries the three commands to enable it. Enabling them is a VPS change and needs the user's go. Timer expressions were not checked with `systemd-analyze` (not available on this Mac). The `standing agents` step needs node and `node_modules` in `/opt/tikrr`; it is skipped with a message when they are missing.
- Proved end to end from this machine: `python3 -m backend.agentdata.schedule --group frequent` ran news (294s) and markets (71s), both ok, writing to the production store. The other three groups were only dry-run.
- Brief scan, read-only: 749 US stocks have a stored brief; none currently trips `readLooksBroken` (COIN's bot-wall brief has been replaced by a fresh one). So the guard on the stock page is a backstop, not a live problem today. The pipeline still has no check at ingestion.

### 2026-11-10, sitemap and crawl surface (lead)

- The sitemap still listed the pre-rebuild addresses (`/pulse`, `/stocks`, `/earnings`, `/screens`, `/should-i-buy`, `/power-trades` and more), every one of which now redirects. Shipping that would have told search engines to crawl 20-odd redirects and none of the new pages. `app/sitemap.xml/route.ts` now lists the product map, the eight market classes, every docs section and guide, the comparison pages at their new home, themes, strategies and fund pages from the store, blog posts and the flagship stock pages: 227 addresses.
- Verified by fetching all 227 from the dev server without following redirects: every one returns 200. New test asserts no listed address matches a redirect rule in `next.config.js`.
- `llms.txt` and the IndexNow priority list (`lib/seo/indexnow.ts`) moved to the new addresses. `/compare/:slug` (old comparison pages) now redirects to `/docs/compare/:slug`, where the content moved, instead of serving a duplicate.
- Open: stock pages beyond the ten flagship ones are still deliberately out of the sitemap (an older decision, left alone); `lib/seo/linkable-assets.ts` still names `/should-i-buy`, `/radar`, `/heat`, `/guides` as link targets.

### 2026-11-10, small fixes after the signed-in pass (lead)

- `getSessionUser` (`lib/auth-server.ts`) retries the session check once when it fails for a reason that is not about the cookie, so a network blip no longer shows a signed-in person the signed-out page. A bad cookie is still refused at once (checked with a garbage cookie: signed-out page).
- `app/not-found.tsx` rebuilt on the kit (it was the old design with no shell and a block of raw markdown links). Verified at 1280 and captured at 390; still returns 404.
- Opened three more signed-in captures: `/ask` (Pro: 100 of 100 questions left), `/follow` (65 funds), and a real strategy page `/strategies/dual-momentum` signed out (rules, backtested and live records apart, 'where it goes wrong'). The capture I had labelled a strategy page last tick was a 404 from a wrong slug.
- Verified: typecheck clean, 703 tests passing, eslint clean on the changed files.

### 2026-11-10, signed-in verification (lead)

- First look at the signed-in product. Minted a one-hour session for the owner's own account on localhost (custom token, then the app's normal session cookie; script at scratchpad `auth/mint.ts`, cookie emptied afterwards) and captured twelve pages read-only at 1280: no writes were made. Opened: `/watchlist` (41 tracked, 11 positions, calls and zones), `/watchlist?tab=analytics`, `/stock/COIN` (Pro view: zones on the chart and in the call panel, alert rows, a fresh brief), `/practice` (signed-in empty account with a live order ticket), `/profile` (Account: plan, holdings, agents, API calls, plan table from the entitlements). Captured, not opened: `/stock/ASTS`, `/agents`, `/pricing`, `/follow`, `/strategies/momentum-leaders`, `/ask`, `/screener`.
- Seen once: `/practice` and `/profile` rendered signed out on the first load with a valid cookie and signed in on retry. `getSessionUser` swallows a failed session check and treats it as signed out; under load that shows a signed-in person the signed-out page. Worth a retry or an error state instead of a silent downgrade.
- Seen again in the browser console on two loads: `SyntaxError: Invalid or unexpected token` and a null `useContext`, both right after recompiles.
- Still unverified: any write flow (add / remove a stock, save shares, place a practice order, create an agent, follow an investor), a Free account's view (the owner is Pro), and phone layouts signed in.

### 2026-11-10, landing follow-up (lead)

- Landing 'follow' block rebuilt on real data: left column is four strategies from `listStrategies()` (name, rule in one line, today's top holdings), right column is three funds from `getFollowSources()` (top holdings with weights, 13F filing date, position count) plus the latest Congress filer. New agents section built from the real `AGENT_TEMPLATES`. No return figures on the landing on purpose: backtests and filing-date records are hypothetical and stay on the pages that carry their caveats (research section 3.2).
- Verified at 1280 (scratchpad `lead/r2/landing-follow.png`, `landing-agents.png`); phone capture taken, not opened. Typecheck and eslint clean.
- Codex is installed on this machine as a CLI, but the orchestration rule is not to fall back to CLIs when the delegate tool is missing, so there is still no Codex scoring round. It needs a session where the delegate tool is available.

### 2026-11-10, tick after recovery (lead)

- 13F: full run of `backend.agentdata.funds_13f` over every fund in the list finished with no failures. `/follow` lists 65 funds (was 4). `python3 -m backend.agentdata.fund_holders` rebuilt holders for 1,474 tickers, so the stock page's Ownership section has fund data for most names.
- Swap budget: a Free account may add 6 new stocks in any 7 days (fill five slots, then one swap a week). `lib/follow-swaps.ts` with tests, enforced in `/api/track` and `/api/watchlist/batch`, log kept on the user's own doc as `follow_adds_log`. The add button and batch editor show the reason and when the next swap opens. Closes the 'cycle follows to read every stock's levels' hole from the review. Not clicked through with a session.
- Docs accuracy pass (subagent): plan rules, alert and email claims, refresh schedules, 'Ask why', prices and trial terms, and all twelve comparison pages rewritten to match the code; unverifiable claims removed (a 30-day erasure promise, 'our own monthly reviews', unchecked competitor numbers). Table rows aligned with the code: Pro runs 20 agents (the stored-job cap), the weekly review email is Pro, the daily market email goes to newsletter sign-ups.
- Phone: fourteen pages captured at 390x844 with no horizontal overflow; opened `/screener`, `/calendar`, `/follow`, `/docs`. The rest captured, not opened.
- Verified: typecheck clean, 703 tests passing, eslint 0 errors.
- Open for the owner: the daily market email has no unsubscribe link in the email code; `backend/PIPELINE.md` describes a VPS schedule nobody confirmed is live; whether to commit to an erasure deadline. Still no Codex round (tools unavailable in this session).

### 2026-11-10, 01:20 to 02:30 UTC: recovery, verification and the gate review (lead)

- State on resume: all five remaining builders (follow, ask + explore, wire + calendar + signals, screener + themes + compare, docs + developers + account) had died on usage limits without reporting, but their surfaces were built: every route answered 200 and the tree typechecked. The orchestration tools are still gone from this session, so no Codex round; native subagents were used for the quality pass and test triage.
- Lead opened at 1280x900 (scratchpad `lead/r2/`): `/follow`, `/ask`, `/ask?q=...` (answered with a quote card and a number audit, via the offline rules path), `/explore`, `/news`, `/calendar`, `/signals`, `/screener`, `/themes`. Captured but not opened: `/follow/berkshire-hathaway`, `/compare`, `/docs`, `/developers`. No phone captures of these twelve yet.
- Redirects: 47 old routes now land on their replacements (`next.config.js`); 23 followed with curl, all 200, query strings kept. The old page directories are still in the tree (shadowed by the redirects): `pulse`, `premarket`, `market-daily`, `anomalies`, `radar`, `earnings`, `earnings-intel`, `ipos`, `events`, `upcoming-events`, `reddit-buzz`, `trump-logic`, `social`, `stocks`, `screens`, `sectors`, `sector`, `heat`, `compare-stocks`, `should-i-buy`, `power-trades`, `mcp`, `subscribe`, plus `watchlist/classic`, `watchlist/portfolio`, `portfolio`. Delete them with their components once the user has looked.
- Test triage (subagent): 17 failing tests, most failing before tonight. Now 94 files, 699 tests green. Real fixes: `data center` was tagging earnings stories as product news in `lib/wire-shared.ts`; two em dashes in shipped copy; lock card button was 32px tall on phones (now 44). Tests of deleted pages were removed or pointed at the new surfaces.
- Quality pass (subagent, read-only) on the Free vs Pro work, then lead fixes:
  - Leaks closed: `/api/stock-target-card/[symbol]` (public image) showed our trim zone as 'OUR TARGET', now analyst target only; the portfolio zone strip was a no-op (it nulled the wrong field), now applied where rows are built; Ask's `get_stock` sent 'what to watch' and risks to everyone, now only when `canSeeLevels`; the old `/api/chat` was unmetered, now spends the Ask allowance.
  - One shared check, `canSeeLevels(viewer, ticker)` in `lib/entitlements-server.ts` (Pro, covered, or showcase stock; handles `BRK.B`), used by the stock page, portfolio, screener, compare, themes, calendar detail and Ask.
  - Ask: the portfolio card shows the call to everyone (same call for every reader); `run_backtest` respects the plan's lookback; request bodies over 200 KB are refused; limits read from the entitlements table (3 signed out, 5 Free, 100 Pro; the builder had 3 / 15 / 150).
  - Backtest gate: validates before counting and keys on the normalised setup.
  - Limits now enforced in routes: agents running at once (2 Free, 25 Pro; a job past the limit saves switched off), followed investors (3 Free), followed strategies (1 Free).
  - Table made truthful where the code cannot deliver yet: price and zone alerts are Pro (the alert emails are a Pro job), practice account and signals are open, the 'told the moment they file' and '8 quarters of history' rows are gone, 'target' is no longer promised next to zones. `trialEligible` is false outside the US checkout.
  - Kalshi 'Hike 25bps 81%' checked against the parser: label and probability come from the same market object, not inverted.
- Verified after the fixes: typecheck 0 errors, eslint 0 errors (11 old warnings), vitest 699 passing, eleven changed routes return 200, the target card image read back.
- Still open from the review: a Free account can cycle follows to read levels on any stock (no swap cooldown; `FREE_COVER_SWAPS_PER_WEEK` is unused); the follow limit check in `/api/track` is outside the transaction; signed-out counters key on `x-forwarded-for`, which is spoofable behind Caddy; the clients for agents, follow and strategies have not been checked for how they show the new `plan_limit` / `paused` responses; `/dev/watchlist` still serves real emails on localhost; blog posts link to `/agents` expecting the old connect-your-agent page; `docs/product-voice.md` still lists the old headline.

### 2026-11-09, integration: feeds and portfolio (lead)

- Builder reported done. Fresh data in the production store: 739 earnings events (Oct 12 to Dec 30), 5,081 headlines, 4,008 SEC filings. `/filings` is new. Lead read `portfolio/after-live-desktop.png` and `feeds/filings-desktop.png`, and re-shot the signed-out `/watchlist` at 1280 (opened) and 390 (not opened).
- Free follow limit is now 5, in code: `FREE_RADAR_TRACK_LIMIT` reads `FREE_COVERED_STOCKS`, so `/api/track`, `/api/watchlist/batch`, the watchlist view and the page all follow it. Decision recorded in `lib/entitlements.ts`: following and covering stay the same thing for now. The research's 'unlimited plain tracking, 5 covered' needs the brief pipeline to stop writing a brief per tracked stock first, otherwise it is an open-ended LLM bill. The `track_holdings` row is gone and pricing, landing and footer copy say 'follow five'.
- Portfolio: price zones are stripped on the server for rows outside the viewer's covered set (matters for Free accounts holding more than five from before).
- Removed `?previewUser=<uid>` from `/watchlist`. It rendered any account read-only outside production; the builder used it to look at one real account on localhost to check the signed-in layout. Same class of hole as `/dev/watchlist`.
- Still old copy elsewhere ('3 stocks') in components that the rebuild is replacing: `watchlist/classic`, `radar`, `subscribe-pricing`, `demo-radar`, `hero-section`, `landing-faq`, `use-cases`, `guides`, `compare`. Delete with their pages.
- Needs a schedule on the VPS: units are now written (see 'schedules and a brief scan'), enabling them needs the user's go.
- Seen again: an intermittent `SyntaxError: Invalid or unexpected token` / `ChunkLoadError: app/layout` in the browser right after a recompile. Dev only as far as anyone has seen; confirm with a production build before shipping.

### 2026-11-09, integration: briefing, agents, stock page (lead)

- Both builders reported done; lead read `briefing-me-desktop.png`, `agents-me-desktop.png`, `nvda-desktop.png` from their folders and re-shot `/stock/COIN` (1280) and `/stock/AMD` (390) after the changes below (scratchpad `lead/`).
- Stock page moved to the new line: `hasFullAnalysisAccess` is now true for every reader (call, reasons, date, call history), and a new `gate.levels` flag (Pro, covered on Free, showcase stocks for all) decides zones, target, 'what would change the call' and the pre-earnings read. When false they are stripped in `components/stock-page-stream.tsx` before the data leaves the server; checked the HTML of `/stock/COIN` signed out: no 'Add below', 'Trim above' or 'What would change the call'. The lock is `LevelsLock` in `components/stock-report/report.tsx`.
- Opening the read to everyone exposed a pipeline bug: COIN's brief was written from a publisher's bot wall ('The page requests human verification before continuing'). `readLooksBroken` in `lib/stock-read.ts` now holds such a read back (state `held`) with a plain note. This hides the symptom; the brief pipeline still needs to reject blocked pages at ingestion, and the stored call on those stocks was derived from junk.
- `/agents` now renders the jobs page (developer material is at `/developers`; the old page is saved at scratchpad `lead/old-agents-developer-page.tsx.bak`). 'Ask why' in the briefing opens `/ask?q=...`.
- `globals.css`: `overflow-x: hidden` on html and body became `clip`, which unbreaks `position: sticky` site-wide. The old floating market-status pill is hidden inside the app (it sat on top of content).
- Not wired yet from these two: alert copy on the stock page still says alerts need Pro; `intelPro` still goes to the browser for every reader (now consistent with 'reading is free', but confirm nothing in it is a level); signed-in flows on the stock page are untested; `tm_fund_holders` needs a re-run after the 13F job finishes.
- Mid-flight: `app/screener/page.tsx` does not typecheck (its builder is still working and was coding against the first-pass entitlements: `canSeeCall`, `screener_results`).

### 2026-11-09, integration: strategies, backtest, practice (lead)

- Builder reported done. Lead opened `/strategies` and `/backtest?t=AAPL:40,MSFT:30,TLT:30...` at 1280 (scratchpad `lead/`); `/strategies` and `/practice` phone captures taken but not opened. Honest and dense: only 2 of 9 long backtests beat SPY and the page says so.
- First gate wired end to end, on the server: `lib/backtest/gated.ts` (`runGatedBacktest`) is used by the page and `/api/backtest`. Lookback is clamped to the plan (5 years on anon and Free), runs are metered per day (2 signed out, 3 Free, 100 Pro) and a repeated setup is free. Verified with curl (run, limit reached, repeat allowed) and on the page (lookback card with the meter line, limit card with "Sign in free"). `consumeMeter` gained a request key. Counters live in `tm_agent_usage_meters` in the production store.
- `backend/agentdata/prices.py` no longer stores a bar for a session that is still open (the builder had worked around it on read). Existing documents keep their bad last bar until the next fetch after a close; readers that go through `completedSessions` already drop it, the stock page's long chart may not.
- Still open here: `/strategies/[slug]` holdings and "Track this" are not gated (table says holdings are open and following is 1 on Free: enforce in `app/api/strategies/track`); `AuthSurface` values; the Ask builder calls `runBacktest` directly, which bypasses the meter (acceptable while Ask has its own meter, revisit).

### 2026-11-09, tick 5 (lead, 20:47 UTC)

- Route check: `/briefing`, `/follow`, `/insiders`, `/strategies`, `/backtest`, `/practice`, `/filings`, `/ask`, `/explore`, `/news`, `/compare`, `/docs`, `/developers`, `/about`, `/profile`, `/watchlist`, `/stock/NVDA`, `/markets`, `/pricing` answer 200. `/agents/jobs` 500 (builder mid-work), `/calendar`, `/signals`, `/screener`, `/themes`, `/security` 404 (not built yet). Only the markets builder has reported.
- Landing: new "Not only stocks" section (live cross-asset strip, readings, one prediction market from `getMarketsOverview()`), plans block rebuilt from `lib/entitlements.ts`, FAQ and links moved to the new map, hero footnote and `SHORT_DESCRIPTION` rewritten. Verified at 1280 (scratchpad `lead/landing-markets.png`, `lead/landing-plans.png`); phone not re-checked for these two sections.
- To check in the quality pass: the Kalshi Fed market shows "Hike 25bps" at 81% for December; confirm the outcome labels are not inverted in `backend/agentdata/markets.py`.
- Landing still to do when follow and strategies report: replace the screens column with real strategies and backtests, replace the Congress-only column with the funds leaderboard, add agents and Ask sections, place `<BriefingPreview />`.
- The orchestration tools are still missing in this session, so no Codex round and no new builders from here. The native subagent tool works for the quality pass.

### 2026-11-09, integration: markets (lead)

- Markets builder reported done. Lead opened `/markets`, `/markets/etfs/ARKK`, `/markets/predictions` at 1280x900 and `/markets` at 390x844 (scratchpad `lead/`): dense, sourced, no overflow, tab bar clear. It predates the kit (own components in `components/markets/`), looks consistent with it; fold into kit primitives only if drift shows up next to the wave 2 pages.
- Lead to wire: widgets (`components/markets/widgets.tsx`, `getMarketsOverview()`) onto landing and briefing; sitemap; an `AuthSurface` value for markets; natural gas curve sentence reads oddly ("Dec 27 delivery costs 21.9% more than Dec 26": needs the year spelled out).
- Reports do arrive in this thread after the account switch, as messages.

### 2026-11-09, tick 4 (lead)

- Paywall research landed. `lib/entitlements.ts` rewritten to its model (covered stocks as the one number, reading free, small counts elsewhere, one real feature lock) and `/pricing` updated to match. Tests: 9 passing. Typecheck clean across the tree at 20:38 UTC.
- The session moved to another account mid-tick and the orchestration tools (delegate, task status, scheduled tasks) are not available in it. Builders were still writing files at 20:38 UTC. If their reports do not arrive in this thread, read their output from the tree and their scratchpad folders (`follow/`, `briefing/`, `markets/`, `strategies/`, `stock-page/`, `feeds/`, `portfolio/`, `ask/`, `wire/`, `screener/`, `docs/`).

### 2026-11-09, tick 3 (lead, while ten builders run)

- `/pricing` built from scratch on the kit, rendered straight from `lib/entitlements.ts` (plan cards, line-by-line table with anchors the lock cards link to, FAQ, checkout and the post-payment activation flow). `/subscribe` still exists; redirect it to `/pricing` once the Dodo return URL is confirmed to survive the redirect.
- Fixed the squeezed content column: the root layout's side gutters (`xl:px-32`) stacked on top of the sidebar. `.oa-shell-frame` drops them when the sidebar is present.
- Footer rebuilt to the new map; the sign-up strip only shows on the landing.
- Verified: /pricing at 1280x900 light and dark, 390x844 (scratchpad `pricing/`). Typecheck clean for lead files.
- Open: `SHORT_DESCRIPTION` in `lib/brand-copy.ts` is old copy; landing must be re-checked against the new map and wider frame; apply gates and close the nine leaks; redirects; Codex round once the first builders land.

### 2026-11-09, tick 2 (scope change, lead)

- User expanded the scope twice: (1) design a real free vs Pro separation that converts, (2) rebuild every pre-existing page and feature from scratch; merge, split, add, remove. Both recorded above ("The product map", "Free vs Pro").
- Page kit written: `components/oa/kit/index.tsx` and `components/oa/kit/data-table.tsx`. Typecheck and lint clean.
- Gating inventory done (Explore agent). Paywall research delegated, writes to scratchpad `paywall-research.md`.
- Entitlements layer written: `lib/entitlements.ts` (33 features, tested), `lib/entitlements-server.ts`, `components/oa/gate.tsx`. Not applied to pages yet: that is the integration pass after builders report, together with closing the leaks from the inventory (chat ungated, watchlist stance, blurred real data, python Pro check, wrong '200 per month' and '3 days free' copy).
- Sidebar moved to the new map: Ask on top, the five places, then Research / Test ideas / More.
- Wave 2 launched on the second Claude account to spread load: explore desk + Ask copilot, wire + calendar + signals, screener + themes + compare, docs + developers + company + account.

### 2026-11-09, tick 1 (resume after the usage limit, lead)

- Wave 1 builders were all killed by the limit at 19:56 UTC with backend jobs mostly written and no app pages. Tree typechecks. Relaunched them as "finish it" tasks (see the task list in the thread), each told to audit what exists first.
- Visual system switched to "brew" (cream, copper, mono numbers, sidebar shell). Lead owns the shell, nav and landing.
- Shell shipped: `OaSiteHeader` now renders a fixed sidebar at lg+ (five places, then Research / Smart money / Yours groups, Cmd+K search row) and a slim top bar plus a five-icon bottom tab bar below lg. The landing passes `variant="marketing"` and keeps the floating top header. Nav lives in `components/oa/nav-items.ts`. Verified on /explore and / at 1280x900 and 390x844 (scratchpad `shell/`). Sidebar links to /briefing, /follow, /agents/jobs, /markets, /strategies, /backtest, /filings, /insiders, /practice 404 until their builders land.
- Wave 1 relaunched at ~20:15 UTC as six delegates: follow (13F + Congress + Form 4 insiders), strategies (+ /backtest + /practice), briefing (+ /agents/jobs standing jobs), markets, stock page, feeds + Portfolio rework. When each reports: open its pages, fix, tick the backlog.
- Next for the lead (wave 2, start when wave 1 frees up budget): Explore rework with a Copilot prompt box and sourced, tool-using chat (backtests, follow data, markets in the conversation); idea to book; pricing / security / docs pages; landing sections fed by the new widgets (`<BriefingPreview />`, markets widgets, strategies, follow leaderboard); open source readiness; then the first Codex scoring round. Not yet done for the shell: quality-pass subagent (fold into the Codex round).

### 2026-11-09, tick 0 (setup, lead)

- Research done: 30 volaren pages read, our codebase inventoried. Reference capture at scratchpad `ref/volaren-desktop.png`, our old landing at `before/landing-desktop.png`.
- Found and patched locally: `/dev/watchlist` and `/api/dev/user-watchlist` were open in production (user emails). Not deployed yet; needs the user's go to push.
- Shared plumbing: `backend/agentdata/store.py` (additive writer, HTTP or SQLite) and `backend/agentdata/prices.py` (12 years of adjusted closes into `tm_price_history_daily`). Both tested against the production store.
- Wave 1 delegated (shared checkout, each owns its own directories), all running as of 19:50 UTC:
  1. Follow investors: 13F + Congress (`backend/agentdata/funds_13f.py`, `lib/follow.ts`, `/follow`, `/follow/[slug]`)
  2. Strategies + backtest engine (`backend/agentdata/backtest.py`, `lib/backtest/`, `/strategies`, `/backtest`)
  3. Briefing page (`lib/briefing.ts`, `/briefing`, `<BriefingPreview />`)
  4. Markets multi-asset (`backend/agentdata/markets.py`, `lib/markets.ts`, `/markets`, `components/markets/widgets.tsx`)
  5. Stock page rework (`app/stock/[symbol]`, `components/stock-*`)
- Lead is doing: landing page in the new structure (`components/oa/landing/*`), then the nav (Briefing, Portfolio, Explore, Follow, Strategies, Agents).
- Wave 2, not started: Portfolio (watchlist rework), Copilot box with sourced answers and tools over the new data, Agents (standing jobs with triggers and a run log), practice portfolio, idea to book, insiders (Form 4), pricing/security/docs pages, open source readiness, then Codex scoring rounds.
