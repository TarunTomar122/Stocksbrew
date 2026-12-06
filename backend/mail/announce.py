"""One-off product news to everyone who signed up: accounts (product category, so their "product email" switch and
the daily product cap hold) and confirmed no-account signups (their own stop link). Sent at most once per address:
the dedupe key is the announcement's own.

    python -m backend.mail.jobs announce                                   # dry run: who would get it
    python -m backend.mail.jobs announce --uid <uid> --to you@example.com  # one real render to your inbox
    python -m backend.mail.jobs announce --send                            # everyone (VPS only)

The current one: US stocks trade 23 hours a day from Sunday Dec 6 2026, 9 PM ET (Nasdaq and NYSE Arca's 23/5
overnight session). lib/market-session.ts has the same schedule.
"""
from __future__ import annotations

from datetime import datetime, timezone

from backend.mail import kit
from backend.mail import theme as t
from backend.mail.data import ET

KIND = "news_23_5"
DEDUPE_KEY = "news_23_5_2026-12"
START = datetime(2026, 12, 6, 21, 0, tzinfo=ET)

# The sessions, New York time (Nasdaq and NYSE Arca's 23/5 schedule). The overnight one is the new one.
HOURS = [
    ("Overnight (new)", "9 PM to 4 AM, Sunday night to Thursday night"),
    ("Pre-market", "4 AM to 9:30 AM"),
    ("Regular session", "9:30 AM to 4 PM"),
    ("After hours", "4 PM to 8 PM"),
    ("Break", "8 PM to 9 PM, Monday to Thursday"),
]


def tickers_from_ids(ids: list[object]) -> list[str]:
    """US instrument ids ("US_BRK_B") as tickers ("BRK.B"), in order, without repeats."""
    out: list[str] = []
    for raw in ids:
        value = str(raw or "")
        if not value.startswith("US_"):
            continue
        ticker = value[3:].replace("_", ".")
        if ticker and ticker not in out:
            out.append(ticker)
    return out


def _yours(tickers: list[str]) -> str:
    """"Your stocks, including NVDA, AAPL and 39 others, ..." (never more than two named)."""
    if len(tickers) == 1:
        named = tickers[0]
    elif len(tickers) == 2:
        named = f"{tickers[0]} and {tickers[1]}"
    else:
        rest = len(tickers) - 2
        named = f"{tickers[0]}, {tickers[1]} and {rest} {'other' if rest == 1 else 'others'}"
    return f"That means your stocks, including {named}, can now change price while you sleep."


def _hours_table() -> tuple[str, str]:
    """The sessions as a plain two-column table with hairlines: no colours, no chart."""
    rows = []
    for index, (name, when) in enumerate(HOURS):
        top = f"border-top:1px solid {t.DIVIDER};" if index else ""
        weight = 700 if index == 0 else 600
        rows.append(
            "<tr>"
            f"<td class='sbi' valign='top' style='{top}padding:9px 12px 9px 0;font-size:{t.TEXT_SM}px;font-weight:{weight};color:{t.INK};white-space:nowrap'>{kit.esc(name)}</td>"
            f"<td class='sbt' valign='top' style='{top}padding:9px 0;font-size:{t.TEXT_SM}px;line-height:1.45;color:{t.BODY}'>{kit.esc(when)}</td>"
            "</tr>"
        )
    html_value = f"<table role='presentation' width='100%' cellpadding='0' cellspacing='0' style='margin:0 0 10px'>{''.join(rows)}</table>"
    return html_value, "\n".join(f"- {name}: {when}" for name, when in HOURS)


def build_extended_hours(*, first_name: str = "", tickers: list[str] | None = None, has_stocks: bool | None = None,
                         now: datetime | None = None,
                         unsubscribe_token: str | None = None, stop_url: str | None = None,
                         reason: str | None = None) -> kit.Email:
    now = now or datetime.now(timezone.utc)
    before = now.astimezone(ET) < START
    same_day = now.astimezone(ET).date() == START.date()
    when = "Starting tonight at 9 PM ET" if before and same_day else "Starting Sunday, Dec 6 at 9 PM ET" if before else "Since Sunday night, Dec 6"
    tickers = tickers or []
    # an account with only Indian stocks has stocks, just none named here
    has_stocks = bool(tickers) if has_stocks is None else has_stocks

    doc = kit.Doc()
    doc.h1("US stocks now trade 23 hours a day")
    hello = f"Hi {first_name}. " if first_name else ""
    doc.p(f"{hello}{when}, Nasdaq and NYSE Arca keep US stocks trading overnight, from Sunday night through Thursday night. "
          "NYSE-listed stocks trade overnight on NYSE Arca, so it isn't only Nasdaq stocks.")
    if tickers:
        doc.p(_yours(tickers))

    doc.h2("The new hours", aside="New York time")
    table_html, table_text = _hours_table()
    doc.raw(table_html, table_text)
    doc.p("Trading stops for the weekend at 8 PM on Friday and starts again at 9 PM on Sunday.", muted=True, size=t.TEXT_SM)

    doc.h2("What it means for you")
    points = [
        ("News now hits a live market.",
         "When a company reports after the close or news breaks at midnight, the stock can trade on it right away. "
         "By the time you wake up, the price may already reflect it."),
        ("Overnight prices are less reliable.",
         "Overnight trading is still under 1% of a day's volume. With so few buyers and sellers, the gap between the "
         "buy and sell price is wider, and a handful of orders can move a stock a lot."),
        ("Market orders don't work overnight.",
         "The exchanges only accept limit orders in this session, so you have to set the highest price you'll pay or "
         "the lowest you'll accept."),
        ("Your broker has to offer it.",
         "You trade the session through your broker, and each broker decides whether to offer it and for which stocks. "
         "Robinhood, Schwab, Interactive Brokers and Webull already run overnight trading on selected stocks, and others "
         "are adding it on their own timelines."),
        ("Halts carry through the night.",
         "If a stock is halted for news or for a split or merger, it stays halted for the whole overnight session and "
         "only reopens when its main exchange opens it again, usually the next morning."),
    ]
    for head, body in points:
        doc.rich(f"<strong class='sbi' style='color:{t.INK}'>{kit.esc(head)}</strong> {kit.esc(body)}", f"{head} {body}")

    doc.note(
        "Our calls, price levels and each day's % change keep using regular-session prices, from 9:30 AM to 4 PM. "
        "A single thin trade at 2 AM won't flip a call.",
        title="What stays the same on stocksbrew",
    )
    if stop_url:
        doc.button("Open stocksbrew", kit.app_url("/"))
    else:
        doc.button("Open your watchlist" if has_stocks else "Add a stock you own", kit.app_url("/watchlist"))

    subject = "US stocks now trade 23 hours a day"
    preheader = (f"{when}. Here's what changes for the stocks you own." if before
                 else "Here's what the new overnight session changes for the stocks you own.")
    return kit.render(doc, kind=KIND, category="product", subject=subject, preheader=preheader,
                      unsubscribe_token=unsubscribe_token, dateline="Market news", stop_url=stop_url, reason=reason)
