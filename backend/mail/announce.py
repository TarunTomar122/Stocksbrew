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

# A trading day from the overnight start, in hours, with each block's colour: the new overnight block in copper. Mid
# tones only, so every block shows on the light card and on a dark-mode one (no dark-mode override reaches them).
DAY = [
    ("Overnight", "9 PM to 4 AM", 7.0, t.COPPER, "New"),
    ("Pre-market", "4 to 9:30 AM", 5.5, "#dfb48c", ""),
    ("Regular hours", "9:30 AM to 4 PM", 6.5, "#857660", ""),
    ("After hours", "4 to 8 PM", 4.0, "#dfb48c", ""),
    ("Pause", "8 to 9 PM", 1.0, t.BAR_FLAT, ""),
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
    """"NVDA, AAPL and 3 more of your stocks" (never more than two named)."""
    if len(tickers) == 1:
        return f"{tickers[0]} can now move while you sleep."
    if len(tickers) == 2:
        return f"{tickers[0]} and {tickers[1]} can now move while you sleep."
    return f"{tickers[0]}, {tickers[1]} and {len(tickers) - 2} more of your stocks can now move while you sleep."


def _day_strip() -> tuple[str, str]:
    """The trading day as one bar (each block as wide as its hours) and a key under it. Tables only, for Outlook."""
    total = sum(hours for _, _, hours, _, _ in DAY)
    cells = "".join(
        f"<td width='{hours / total * 100:.1f}%' height='14' bgcolor='{color}' style='height:14px;background:{color};font-size:0;line-height:0'>&nbsp;</td>"
        for _, _, hours, color, _ in DAY
    )
    bar = (
        "<table role='presentation' width='100%' cellpadding='0' cellspacing='0' "
        f"style='margin:6px 0 12px;border-collapse:separate;border-radius:7px;overflow:hidden'><tr>{cells}</tr></table>"
    )
    rows = []
    for name, when, _, color, tag in DAY:
        badge = (
            f" <span style='display:inline-block;margin-left:6px;padding:1px 8px;border-radius:999px;background:{t.COPPER_WASH};"
            f"color:{t.COPPER};font-size:{t.TEXT_XS - 1}px;font-weight:700'>{kit.esc(tag)}</span>"
            if tag else ""
        )
        rows.append(
            "<tr>"
            # a cell, not a div: Outlook drops a div's size
            "<td width='18' valign='middle' style='padding:5px 0'><table role='presentation' cellpadding='0' cellspacing='0'><tr>"
            f"<td width='10' height='10' bgcolor='{color}' style='width:10px;height:10px;border-radius:3px;background:{color};font-size:0;line-height:0'>&nbsp;</td>"
            "</tr></table></td>"
            f"<td class='sbi' valign='middle' style='padding:5px 0;font-size:{t.TEXT_SM}px;font-weight:600;color:{t.INK}'>{kit.esc(name)}{badge}</td>"
            f"<td class='sbm' align='right' valign='middle' style='padding:5px 0;font-size:{t.TEXT_SM}px;color:{t.MUTED};white-space:nowrap'>{kit.esc(when)} ET</td>"
            "</tr>"
        )
    key = f"<table role='presentation' width='100%' cellpadding='0' cellspacing='0' style='margin:0 0 6px'>{''.join(rows)}</table>"
    text = "\n".join(f"- {name}: {when} ET{' (new)' if tag else ''}" for name, when, _, _, tag in DAY)
    return bar + key, text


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
    doc.h1("US stocks now trade 23 hours a day.")
    hello = f"Hi {first_name}, quick one. " if first_name else ""
    doc.p(f"{hello}{when}, Nasdaq and NYSE Arca keep US stocks trading through the night, Sunday to Friday.")
    if tickers:
        doc.p(_yours(tickers), gap=18)

    doc.h2("A trading day now", aside="New York time")
    strip_html, strip_text = _day_strip()
    doc.raw(strip_html, strip_text)
    doc.p("Friday 8 PM to Sunday 9 PM stays closed, and so do the nights before market holidays.", muted=True, size=t.TEXT_SM)

    doc.h2("What it means for you")
    points = [
        ("News lands on a live market.", "Headlines at 11 PM or 2 AM now move the price right away, hours before pre-market."),
        ("Night trading is thin.", "Fewer buyers and sellers means wider spreads and jumpier prices."),
        ("Your broker decides.", "You can only trade overnight if your broker offers it. Check your broker's app."),
    ]
    for head, body in points:
        doc.rich(f"<strong class='sbi' style='color:{t.INK}'>{kit.esc(head)}</strong> {kit.esc(body)}", f"{head} {body}")

    doc.note(
        "The app now marks the overnight session while it trades. Our calls, levels and the day's % change stay on regular-hours "
        "prices, so a thin 2 AM trade never flips a call.",
        title="On stocksbrew",
    )
    if stop_url:
        doc.button("Open stocksbrew", kit.app_url("/"))
    else:
        doc.button("Open your watchlist" if has_stocks else "Add a stock you own", kit.app_url("/watchlist"))

    subject = "US stocks now trade 23 hours a day"
    preheader = f"{when}. What changes for your stocks." if before else "What the overnight session changes for your stocks."
    return kit.render(doc, kind=KIND, category="product", subject=subject, preheader=preheader,
                      unsubscribe_token=unsubscribe_token, dateline="Market news", stop_url=stop_url, reason=reason)
