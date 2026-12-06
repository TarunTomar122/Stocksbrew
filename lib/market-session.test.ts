import { describe, expect, it } from "vitest";

import {
  countdownParts,
  countdownTickMs,
  etWallTimeToUtcMs,
  formatCountdown,
  formatNextOpenLabel,
  formatNextOpenPhrase,
  getMarketSessionState,
} from "@/lib/market-session";
import {
  isNyseEarlyClose,
  isNyseTradingDay,
  nextTradingDay,
  previousTradingDay,
} from "@/lib/market-session";
import { getMarketStatusBannerCopy, marketStatusInlineText, marketStatusInlineTip } from "@/lib/market-status-copy";

/** Build a Date for an ET wall-clock time so tests don't depend on the host TZ. */
function et(y: number, m: number, d: number, hh: number, mm: number): Date {
  return new Date(etWallTimeToUtcMs(y, m, d, hh, mm));
}

describe("market session state", () => {
  it("reads premarket before the bell with an accurate countdown", () => {
    const state = getMarketSessionState(et(2026, 9, 9, 8, 0)); // Wed
    expect(state.kind).toBe("premarket");
    expect(state.msToOpen).toBe(90 * 60 * 1000);
    expect(state.countdown).toBe("1h 30m");
  });

  it("reads open during regular hours", () => {
    expect(getMarketSessionState(et(2026, 9, 9, 9, 31)).kind).toBe("open");
    expect(getMarketSessionState(et(2026, 9, 9, 12, 0)).kind).toBe("open");
    expect(getMarketSessionState(et(2026, 9, 9, 15, 59)).kind).toBe("open");
  });

  it("reads afterhours after the close", () => {
    expect(getMarketSessionState(et(2026, 9, 9, 16, 1)).kind).toBe("afterhours");
    expect(getMarketSessionState(et(2026, 9, 9, 19, 59)).kind).toBe("afterhours");
  });

  it("reads closed on weeknights before the 23/5 session and counts to the morning open", () => {
    const state = getMarketSessionState(et(2026, 9, 9, 23, 0)); // Wed 23:00
    expect(state.kind).toBe("closed");
    expect(state.msToOpen).toBe(10.5 * 60 * 60 * 1000);
  });

  it("reads weekend on friday night, saturday and sunday", () => {
    expect(getMarketSessionState(et(2026, 9, 11, 21, 0)).kind).toBe("weekend"); // Fri night
    expect(getMarketSessionState(et(2026, 9, 12, 12, 0)).kind).toBe("weekend"); // Sat
    const sunday = getMarketSessionState(et(2026, 9, 13, 12, 0));
    expect(sunday.kind).toBe("weekend");
    expect(sunday.msToOpen).toBe(21.5 * 60 * 60 * 1000); // Mon 9:30 open
  });

  it("reads holidays with a name and skips them for the next open", () => {
    const thanksgiving = getMarketSessionState(et(2026, 11, 26, 10, 0));
    expect(thanksgiving.kind).toBe("holiday");
    expect(thanksgiving.holidayName).toBe("Thanksgiving");

    // The night before a holiday should target Friday's open, not Thursday.
    const eve = getMarketSessionState(et(2026, 11, 25, 21, 0)); // Wed 21:00
    expect(eve.msToOpen).toBe(36.5 * 60 * 60 * 1000);
  });

  it("honors observed July 4th", () => {
    const observed = getMarketSessionState(et(2026, 7, 3, 10, 0)); // Friday
    expect(observed.kind).toBe("holiday");
    expect(observed.holidayName).toBe("Independence Day (observed)");
  });

  it("counts across the DST change correctly", () => {
    // DST ends Sun Nov 1 2026 at 2:00 ET; Monday's open is still 9:30 local.
    const sunday = getMarketSessionState(et(2026, 11, 1, 12, 0));
    expect(sunday.kind).toBe("weekend");
    expect(sunday.msToOpen).toBe(21.5 * 60 * 60 * 1000);
  });

  it("formats countdowns by scale", () => {
    expect(formatCountdown(47 * 60 * 1000 + 12_000)).toBe("47:12");
    expect(formatCountdown(9 * 3_600_000 + 12 * 60_000)).toBe("9h 12m");
    expect(formatCountdown(2 * 86_400_000 + 14 * 3_600_000)).toBe("2d 14h");
    expect(formatCountdown(-5)).toBe("0:00");
  });
});

describe("market status copy", () => {
  it("uses absolute ET-to-UTC conversion", () => {
    // 9:30 ET on 2026-09-09 (EDT) is 13:30 UTC.
    expect(etWallTimeToUtcMs(2026, 9, 9, 9, 30)).toBe(Date.UTC(2026, 8, 9, 13, 30));
    // 9:30 ET on 2026-12-09 (EST) is 14:30 UTC.
    expect(etWallTimeToUtcMs(2026, 12, 9, 9, 30)).toBe(Date.UTC(2026, 11, 9, 14, 30));
  });

  it("resolves exact session boundary seconds", () => {
    expect(getMarketSessionState(et(2026, 9, 9, 9, 29)).kind).toBe("premarket");
    expect(getMarketSessionState(et(2026, 9, 9, 9, 30)).kind).toBe("open");
    expect(getMarketSessionState(et(2026, 9, 9, 15, 59)).kind).toBe("open");
    expect(getMarketSessionState(et(2026, 9, 9, 16, 0)).kind).toBe("afterhours");
    expect(getMarketSessionState(et(2026, 9, 9, 19, 59)).kind).toBe("afterhours");
    expect(getMarketSessionState(et(2026, 9, 9, 20, 0)).kind).toBe("closed");
    expect(getMarketSessionState(et(2026, 9, 11, 20, 0)).kind).toBe("weekend");
  });

  it("skips a holiday before the bell", () => {
    // Thanksgiving 08:00 should target Friday's open.
    const state = getMarketSessionState(et(2026, 11, 26, 8, 0));
    expect(state.kind).toBe("holiday");
    expect(state.msToOpen).toBe(25.5 * 60 * 60 * 1000);
  });

  it("computes holidays for any year, not a fixed table", () => {
    expect(getMarketSessionState(et(2028, 12, 25, 10, 0)).holidayName).toBe("Christmas Day");
    // Jan 1 2028 is a Saturday: the NYSE does not observe it, so Friday Dec 31 2027 trades (backend/mail/nyse.py).
    expect(getMarketSessionState(et(2027, 12, 31, 10, 0)).kind).toBe("open");
    // Jan 1 2028's neighbour the other way: a Sunday New Year's Day (2023) is observed Monday Jan 2.
    expect(getMarketSessionState(et(2023, 1, 2, 10, 0)).holidayName).toBe("New Year's Day (observed)");
    // Good Friday 2030: Easter Mar 31 2030, so Apr 19 2030 is a holiday.
    expect(getMarketSessionState(et(2030, 4, 19, 10, 0)).kind).toBe("holiday");
  });

  it("returns the right banner copy per state", () => {
    expect(getMarketStatusBannerCopy(getMarketSessionState(et(2026, 9, 12, 12, 0)))?.headline).toContain("touch some grass");
    expect(getMarketStatusBannerCopy(getMarketSessionState(et(2026, 9, 13, 12, 0)))?.headline).toContain("Still Sunday");
    const fridayNight = getMarketStatusBannerCopy(getMarketSessionState(et(2026, 9, 11, 21, 0)));
    expect(fridayNight?.state).toBe("weekend_friday");
    expect(fridayNight?.headline).toBe("Markets are closed for the weekend.");
    const holiday = getMarketStatusBannerCopy(getMarketSessionState(et(2026, 11, 26, 12, 0)));
    expect(holiday?.headline).toContain("Thanksgiving");
    expect(getMarketStatusBannerCopy(getMarketSessionState(et(2026, 9, 9, 8, 0)))?.state).toBe("premarket");
    expect(getMarketStatusBannerCopy(getMarketSessionState(et(2026, 9, 9, 17, 0)))?.state).toBe("afterhours");
    expect(getMarketStatusBannerCopy(getMarketSessionState(et(2026, 9, 9, 12, 0)))).toBeNull();
    expect(getMarketStatusBannerCopy(getMarketSessionState(et(2026, 9, 9, 22, 0)))).toBeNull();
  });
});

describe("countdown clock helpers", () => {
  it("splits milliseconds into clock parts", () => {
    const ms = ((2 * 24 + 14) * 3600 + 3 * 60 + 9) * 1000;
    expect(countdownParts(ms)).toEqual({ days: 2, hours: 14, minutes: 3, seconds: 9 });
    expect(countdownParts(-500)).toEqual({ days: 0, hours: 0, minutes: 0, seconds: 0 });
  });

  it("phrases the next open as a sentence tail", () => {
    expect(formatNextOpenPhrase(et(2026, 9, 9, 8, 0))).toBe("at 9:30 AM ET");
    expect(formatNextOpenPhrase(et(2026, 9, 13, 12, 0))).toBe("Monday, Sep 14 at 9:30 AM ET");
  });

  it("labels the next open in ET", () => {
    // Sunday noon ET -> Monday's open with the date.
    expect(formatNextOpenLabel(et(2026, 9, 13, 12, 0))).toBe("Monday, Sep 14, 9:30 AM ET");
    // Same-day premarket -> just the time.
    expect(formatNextOpenLabel(et(2026, 9, 9, 8, 0))).toBe("9:30 AM ET");
    // Friday night -> Monday with the date.
    expect(formatNextOpenLabel(et(2026, 9, 11, 21, 0))).toBe("Monday, Sep 14, 9:30 AM ET");
  });
});

describe("countdown cadence", () => {
  it("ticks fast under an hour, slower beyond", () => {
    expect(countdownTickMs(30 * 60_000)).toBe(1_000);
    expect(countdownTickMs(9 * 3_600_000)).toBe(15_000);
    expect(countdownTickMs(2 * 86_400_000)).toBe(300_000);
  });

  it("always ticks every second when a seconds cell is visible", () => {
    expect(countdownTickMs(2 * 86_400_000, true)).toBe(1_000);
    expect(countdownTickMs(9 * 3_600_000, true)).toBe(1_000);
  });
});

describe("calendar parity with backend/mail/nyse.py", () => {
  it("keeps Juneteenth only from 2022 and the Carter day of mourning", () => {
    expect(isNyseTradingDay("2021-06-18")).toBe(true);
    expect(isNyseTradingDay("2026-06-19")).toBe(false);
    expect(isNyseTradingDay("2025-01-09")).toBe(false);
  });

  it("knows the 1 PM half days, only on trading weekdays", () => {
    expect(isNyseEarlyClose("2026-11-27")).toBe(true); // day after Thanksgiving
    expect(isNyseEarlyClose("2026-12-24")).toBe(true); // Thursday Christmas Eve
    expect(isNyseEarlyClose("2026-07-03")).toBe(false); // Friday: the observed Independence Day
    expect(isNyseEarlyClose("2025-07-03")).toBe(true); // Thursday
  });

  it("steps over weekends and holidays", () => {
    expect(nextTradingDay("2026-11-25")).toBe("2026-11-27");
    expect(previousTradingDay("2026-11-16")).toBe("2026-11-13");
    expect(previousTradingDay("2026-01-20")).toBe("2026-01-16"); // MLK Monday Jan 19
  });
});

describe("the next change of session (the stock and fund header)", () => {
  it("counts to the 4 PM close, when after hours starts, while the market is open", () => {
    const state = getMarketSessionState(et(2026, 11, 12, 15, 3)); // Thursday 3:03 PM
    expect(state.kind).toBe("open");
    expect(state.next.kind).toBe("close");
    expect(state.next.countdown).toBe("57:00");
    expect(marketStatusInlineText(state)).toBe("Market open · closes in 57:00");
    expect(marketStatusInlineTip(state, "")).toBe("After hours from 4:00 PM ET");
  });

  it("after the close says after hours and counts to the market's next open, never 'after hours opens'", () => {
    const state = getMarketSessionState(et(2026, 11, 11, 16, 16)); // Wednesday 4:16 PM
    expect(state.kind).toBe("afterhours");
    expect(state.next.kind).toBe("afterhours_end");
    expect(state.countdown).toBe("17h 14m");
    expect(marketStatusInlineText(state)).toBe("After hours · market opens in 17h 14m");
    expect(marketStatusInlineText(state)).not.toMatch(/^After hours opens/);
  });

  it("closes at 1 PM on a half day and after hours ends at 5 PM", () => {
    const open = getMarketSessionState(et(2026, 11, 27, 12, 30)); // Friday after Thanksgiving
    expect(open.kind).toBe("open");
    expect(open.earlyClose).toBe(true);
    expect(open.next.countdown).toBe("30:00");
    expect(marketStatusInlineTip(open, "")).toBe("Half day. After hours from 1:00 PM ET");
    expect(getMarketSessionState(et(2026, 11, 27, 13, 30)).kind).toBe("afterhours");
    expect(getMarketSessionState(et(2026, 11, 27, 17, 30)).kind).toBe("weekend"); // Friday night
  });

  it("counts across the weekend and a holiday to the next bell", () => {
    const saturday = getMarketSessionState(et(2026, 11, 14, 15, 3));
    expect(saturday.next.kind).toBe("open");
    expect(saturday.countdown).toBe("1d 18h");
    expect(marketStatusInlineText(saturday)).toBe("Market closed · opens in 1d 18h");
    const thanksgiving = getMarketSessionState(et(2026, 11, 26, 15, 3));
    expect(marketStatusInlineText(thanksgiving)).toBe("Closed for Thanksgiving · opens in 18h 27m");
    const premarket = getMarketSessionState(et(2026, 11, 12, 8, 0));
    expect(marketStatusInlineText(premarket)).toBe("Premarket · market opens in 1h 30m");
    const night = getMarketSessionState(et(2026, 11, 12, 22, 0));
    expect(marketStatusInlineText(night)).toBe("Market closed · opens in 11h 30m");
  });

  it("trades overnight from Sunday Dec 6 2026, 9 PM to 4 AM ET, into the next trading day", () => {
    // Sunday afternoon: still the weekend, with tonight's start said.
    const sundayAfternoon = getMarketSessionState(et(2026, 12, 6, 13, 0));
    expect(sundayAfternoon.kind).toBe("weekend");
    expect(sundayAfternoon.overnightTonight).toBe(true);
    expect(getMarketStatusBannerCopy(sundayAfternoon)?.headline).toBe("Still Sunday. Overnight trading starts at 9 PM ET.");
    expect(getMarketSessionState(et(2026, 12, 6, 20, 59)).kind).toBe("weekend");
    // Sunday 9 PM through Monday 4 AM.
    const sundayNight = getMarketSessionState(et(2026, 12, 6, 21, 0));
    expect(sundayNight.kind).toBe("overnight");
    expect(sundayNight.overnightTonight).toBe(false);
    expect(sundayNight.next.kind).toBe("open");
    expect(marketStatusInlineText(sundayNight)).toBe("Overnight trading · regular session opens in 12h 30m");
    expect(getMarketStatusBannerCopy(sundayNight)?.badge).toBe("Overnight");
    expect(getMarketStatusBannerCopy(getMarketSessionState(et(2026, 12, 9, 20, 30)))).toBeNull(); // the 8-9 PM pause
    expect(getMarketSessionState(et(2026, 12, 7, 3, 59)).kind).toBe("overnight");
    expect(getMarketSessionState(et(2026, 12, 7, 4, 0)).kind).toBe("premarket");
    // Weeknights: after hours to 8 PM, an hour's pause, then overnight.
    expect(getMarketSessionState(et(2026, 12, 9, 19, 59)).kind).toBe("afterhours");
    expect(getMarketSessionState(et(2026, 12, 9, 20, 30)).kind).toBe("closed");
    expect(getMarketSessionState(et(2026, 12, 9, 21, 0)).kind).toBe("overnight");
    expect(getMarketSessionState(et(2026, 12, 10, 2, 0)).kind).toBe("overnight");
    // Friday and Saturday nights don't trade.
    expect(getMarketSessionState(et(2026, 12, 11, 21, 30)).kind).toBe("weekend");
    expect(getMarketSessionState(et(2026, 12, 12, 1, 0)).kind).toBe("weekend");
    expect(getMarketSessionState(et(2026, 12, 12, 22, 0)).kind).toBe("weekend");
  });

  it("skips the overnight session into a holiday and runs it on a holiday's evening", () => {
    // Christmas 2026 is a Friday: no session Thursday night into it.
    expect(getMarketSessionState(et(2026, 12, 24, 22, 0)).kind).toBe("closed");
    expect(getMarketSessionState(et(2026, 12, 25, 2, 0)).kind).toBe("holiday");
    // MLK Day 2027 (Mon Jan 18): no Sunday-night session, but Monday night trades into Tuesday.
    const sunday = getMarketSessionState(et(2027, 1, 17, 22, 0));
    expect(sunday.kind).toBe("weekend");
    expect(getMarketSessionState(et(2027, 1, 17, 12, 0)).overnightTonight).toBe(false);
    expect(getMarketSessionState(et(2027, 1, 18, 12, 0)).overnightTonight).toBe(true);
    expect(getMarketSessionState(et(2027, 1, 18, 21, 30)).kind).toBe("overnight");
    // Thanksgiving 2027's evening trades into the Friday half day; Thursday night into Friday trades too.
    expect(getMarketSessionState(et(2027, 11, 25, 22, 0)).kind).toBe("overnight");
    expect(getMarketSessionState(et(2026, 12, 11, 1, 0)).kind).toBe("overnight");
    // The DST Sunday (Mar 14 2027) still opens at 9 PM local.
    expect(getMarketSessionState(et(2027, 3, 14, 21, 0)).kind).toBe("overnight");
  });
});
