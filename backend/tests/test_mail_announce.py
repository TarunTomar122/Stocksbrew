from datetime import datetime, timezone

from backend.mail import announce


def test_tickers_from_ids_keeps_us_order_without_repeats():
    assert announce.tickers_from_ids(["US_NVDA", "IN_TCS", "US_BRK_B", "US_NVDA", None]) == ["NVDA", "BRK.B"]


def test_says_tonight_on_launch_day_and_since_after_it():
    before = announce.build_extended_hours(now=datetime(2026, 12, 6, 19, 0, tzinfo=timezone.utc))
    assert "Starting tonight at 9 PM ET" in before.text
    after = announce.build_extended_hours(now=datetime(2026, 12, 8, 15, 0, tzinfo=timezone.utc))
    assert "Since Sunday night, Dec 6" in after.text
    assert "tonight" not in after.text


def test_names_two_stocks_at_most_and_uses_the_product_category():
    email = announce.build_extended_hours(first_name="Ada", tickers=["NVDA", "AAPL", "MSFT"])
    assert "NVDA, AAPL and 1 more of your stocks" in email.text
    assert email.category == "product" and email.kind == announce.KIND
    assert "Hi Ada" in email.text and "Open your watchlist" in email.text
    plain = announce.build_extended_hours()
    assert "of your stocks" not in plain.text and "Add a stock you own" in plain.text
    india_only = announce.build_extended_hours(tickers=[], has_stocks=True)
    assert "Open your watchlist" in india_only.text


def test_signup_version_has_its_own_stop_link_and_no_settings():
    email = announce.build_extended_hours(stop_url="https://example.com/stop", reason="You signed up.")
    assert "https://example.com/stop" in email.html and "Email settings" not in email.html
