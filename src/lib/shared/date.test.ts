import { afterEach, describe, expect, it, vi } from "vitest";
import {
  calendarAgeSince,
  describeDayOffset,
  formatCalendarAge,
  formatDurationShort,
  isRealIsoDate,
  localDateTimeParts,
  parseIsoDateLocal,
  shiftIsoDate,
  startOfMonthIso,
  startOfWeekIso,
  startOfYearIso,
  toIsoDateLocal,
  todayIsoInZone,
  todayIsoLocal,
  toLocalTimeLabel,
} from "./date";

describe("localDateTimeParts", () => {
  it("gives the local clock's fields, each padded to two digits", () => {
    expect(localDateTimeParts(new Date(2026, 0, 9, 7, 5, 3))).toEqual({
      year: "2026",
      month: "01",
      day: "09",
      hours: "07",
      minutes: "05",
      seconds: "03",
    });
  });

  it("leaves two-digit fields alone", () => {
    const parts = localDateTimeParts(new Date(2026, 11, 31, 23, 59, 58));
    expect(`${parts.year}-${parts.month}-${parts.day} ${parts.hours}:${parts.minutes}:${parts.seconds}`).toBe(
      "2026-12-31 23:59:58",
    );
  });
});

describe("isRealIsoDate", () => {
  it("accepts a real calendar date, Feb 29 in a leap year included", () => {
    expect(isRealIsoDate("2026-08-04")).toBe(true);
    expect(isRealIsoDate("2024-02-29")).toBe(true);
  });

  it("rejects a date the calendar does not have", () => {
    expect(isRealIsoDate("2026-02-29")).toBe(false);
    expect(isRealIsoDate("2026-02-31")).toBe(false);
    expect(isRealIsoDate("2026-13-01")).toBe(false);
    expect(isRealIsoDate("2026-00-10")).toBe(false);
  });

  it("rejects anything not shaped YYYY-MM-DD", () => {
    expect(isRealIsoDate("2026-8-4")).toBe(false);
    expect(isRealIsoDate("2026-08-04T00:00")).toBe(false);
    expect(isRealIsoDate("")).toBe(false);
  });
});

describe("toIsoDateLocal / todayIsoLocal", () => {
  it("formats a Date as its local calendar day", () => {
    expect(toIsoDateLocal(new Date(2026, 7, 4))).toBe("2026-08-04");
  });

  it("zero-pads single-digit months and days", () => {
    expect(toIsoDateLocal(new Date(2026, 0, 9))).toBe("2026-01-09");
  });

  it("uses the local day, not the UTC one, late in the evening", () => {
    // 23:30 local on 4 Aug is already 5 Aug in UTC for any negative offset, which
    // is exactly the case toISOString() would get wrong.
    expect(todayIsoLocal(new Date(2026, 7, 4, 23, 30))).toBe("2026-08-04");
  });
});

describe("todayIsoInZone", () => {
  // Instants are built from an explicit UTC epoch so these assertions do not
  // depend on the timezone the test runner happens to be in.
  it("gives the calendar date in the named zone, not the server's", () => {
    // 2026-11-19T02:30Z is still the evening of the 18th in New York.
    const instant = new Date(Date.UTC(2026, 10, 19, 2, 30));

    expect(todayIsoInZone("America/New_York", instant)).toBe("2026-11-18");
    expect(todayIsoInZone("UTC", instant)).toBe("2026-11-19");
  });

  it("crosses forward as well as back", () => {
    // Midday UTC is already the 19th in Tokyo's evening and still the 19th in
    // New York's morning.
    const instant = new Date(Date.UTC(2026, 10, 19, 12, 0));

    expect(todayIsoInZone("Asia/Tokyo", instant)).toBe("2026-11-19");
    expect(todayIsoInZone("America/New_York", instant)).toBe("2026-11-19");

    // ...but late UTC evening is already tomorrow in Tokyo.
    const evening = new Date(Date.UTC(2026, 10, 19, 23, 0));
    expect(todayIsoInZone("Asia/Tokyo", evening)).toBe("2026-11-20");
  });

  it("always returns a zero-padded YYYY-MM-DD", () => {
    const instant = new Date(Date.UTC(2026, 0, 9, 12, 0));

    expect(todayIsoInZone("America/New_York", instant)).toBe("2026-01-09");
  });

  it("throws on an unrecognised timezone", () => {
    // The right outcome for a typo in a constant: better than silently falling
    // back to UTC and skipping the wrong days.
    expect(() => todayIsoInZone("America/Nowhere", new Date())).toThrow();
  });

  describe("on a runtime with only en-US locale data", () => {
    // The production bug this guards, reproduced rather than described.
    //
    // The NAS runs Synology's small-icu Node build, which carries one locale.
    // Every other locale tag silently resolves to en-US, so the previous
    // implementation -- which leaned on en-CA's ISO-shaped short date -- returned
    // "11/11/2026" there and "2026-11-11" on every dev machine. The market-day
    // check then threw on its own input and the Investments auto refresh failed
    // on every tick.
    //
    // Stubbing the locale rather than the formatter is what makes this a real
    // test: the genuine Intl still does the timezone arithmetic, exactly as it
    // does on the NAS, and only the locale negotiation is forced.
    const RealDateTimeFormat = Intl.DateTimeFormat;

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    function stubSmallIcu(): void {
      vi.stubGlobal("Intl", {
        ...Intl,
        // A `function`, not an arrow: the code under test calls
        // `new Intl.DateTimeFormat(...)`, and an arrow is not constructible.
        // Returning an object from a constructor call hands back that object.
        DateTimeFormat: function (_locale?: unknown, options?: Intl.DateTimeFormatOptions) {
          return new RealDateTimeFormat("en-US", options);
        },
      });
    }

    it("still returns YYYY-MM-DD, not the en-US M/D/YYYY", () => {
      stubSmallIcu();

      // The exact instant and zone that produced `got "11/11/2026"` in the log.
      const instant = new Date(Date.UTC(2026, 10, 11, 15, 0));
      expect(todayIsoInZone("America/New_York", instant)).toBe("2026-11-11");
    });

    it("still reads the named zone rather than the server clock", () => {
      stubSmallIcu();

      // The fallback must cost the locale only -- small-icu keeps full tz data,
      // so an evening in New York is still the previous day there.
      const instant = new Date(Date.UTC(2026, 10, 19, 2, 30));
      expect(todayIsoInZone("America/New_York", instant)).toBe("2026-11-18");
      expect(todayIsoInZone("UTC", instant)).toBe("2026-11-19");
    });
  });
});

describe("toLocalTimeLabel", () => {
  it("formats an instant as a local HH:MM", () => {
    expect(toLocalTimeLabel(new Date(2026, 7, 4, 14, 30))).toBe("14:30");
  });

  it("zero-pads both fields", () => {
    expect(toLocalTimeLabel(new Date(2026, 7, 4, 9, 5))).toBe("09:05");
  });

  it("reads the local clock, not the UTC one, late in the evening", () => {
    // The bug this helper exists to prevent: at 23:01 local on 16 Aug, a UTC
    // slice yields "03:01" — a late-evening register labelled as an early-morning
    // one, and labelled that on a date that was filed from the local clock.
    const lateEvening = new Date(2026, 7, 16, 23, 1);
    expect(toLocalTimeLabel(lateEvening)).toBe("23:01");
    expect(toIsoDateLocal(lateEvening)).toBe("2026-08-16");
  });

  it("stays on the same day as toIsoDateLocal for any instant", () => {
    // The invariant that matters: label and date never come from different clocks.
    const justBeforeMidnight = new Date(2026, 11, 31, 23, 59);
    expect(toIsoDateLocal(justBeforeMidnight)).toBe("2026-12-31");
    expect(toLocalTimeLabel(justBeforeMidnight)).toBe("23:59");
  });
});

describe("parseIsoDateLocal", () => {
  it("parses a valid date to local midnight", () => {
    const date = parseIsoDateLocal("2026-08-04");
    expect(date.getFullYear()).toBe(2026);
    expect(date.getMonth()).toBe(7);
    expect(date.getDate()).toBe(4);
    expect(date.getHours()).toBe(0);
  });

  it("rejects a malformed string", () => {
    expect(() => parseIsoDateLocal("08/04/2026")).toThrow();
    expect(() => parseIsoDateLocal("2026-8-4")).toThrow();
    expect(() => parseIsoDateLocal("")).toThrow();
  });

  it("rejects a well-formed but impossible date instead of rolling it forward", () => {
    expect(() => parseIsoDateLocal("2026-02-31")).toThrow();
    expect(() => parseIsoDateLocal("2026-13-01")).toThrow();
  });
});

describe("shiftIsoDate", () => {
  it("moves forward and back by whole days", () => {
    expect(shiftIsoDate("2026-11-16", 1)).toBe("2026-11-17");
    expect(shiftIsoDate("2026-11-16", -1)).toBe("2026-11-15");
    expect(shiftIsoDate("2026-11-16", 0)).toBe("2026-11-16");
  });

  it("rolls over a month boundary in both directions", () => {
    expect(shiftIsoDate("2026-11-30", 1)).toBe("2026-12-01");
    expect(shiftIsoDate("2026-11-01", -1)).toBe("2026-10-31");
  });

  it("rolls over a year boundary", () => {
    expect(shiftIsoDate("2026-12-31", 1)).toBe("2027-01-01");
    expect(shiftIsoDate("2027-01-01", -1)).toBe("2026-12-31");
  });

  it("handles a leap day", () => {
    // 2028 is a leap year; 2027 is not.
    expect(shiftIsoDate("2028-02-28", 1)).toBe("2028-02-29");
    expect(shiftIsoDate("2027-02-28", 1)).toBe("2027-03-01");
  });

  it("rejects a malformed date", () => {
    expect(() => shiftIsoDate("16/11/2026", 1)).toThrow(/YYYY-MM-DD/);
  });

  it("rejects a well-formed but impossible date", () => {
    expect(() => shiftIsoDate("2026-02-31", 1)).toThrow(/not a real date/);
  });

  it("rejects a fractional day count", () => {
    expect(() => shiftIsoDate("2026-11-16", 1.5)).toThrow(/whole number of days/);
  });
});

describe("startOfWeekIso", () => {
  it("returns the Monday of that week", () => {
    // 2026-08-04 is a Tuesday.
    expect(startOfWeekIso("2026-08-04")).toBe("2026-08-03");
  });

  it("returns the day itself when it is already Monday", () => {
    expect(startOfWeekIso("2026-08-03")).toBe("2026-08-03");
  });

  it("puts Sunday in the week that started six days earlier, not the next one", () => {
    // 2026-08-09 is a Sunday; its Monday is 2026-08-03.
    expect(startOfWeekIso("2026-08-09")).toBe("2026-08-03");
  });

  it("crosses a month boundary", () => {
    // 2026-08-01 is a Saturday; its Monday is in July.
    expect(startOfWeekIso("2026-08-01")).toBe("2026-07-27");
  });
});

describe("startOfMonthIso and startOfYearIso", () => {
  it("returns the first of the month", () => {
    expect(startOfMonthIso("2026-08-04")).toBe("2026-08-01");
    expect(startOfMonthIso("2026-08-01")).toBe("2026-08-01");
  });

  it("returns the first of the year", () => {
    expect(startOfYearIso("2026-08-04")).toBe("2026-01-01");
  });

  it("rejects an invalid date rather than guessing", () => {
    expect(() => startOfMonthIso("not-a-date")).toThrow();
    expect(() => startOfYearIso("2026-02-31")).toThrow();
  });
});

describe("calendarAgeSince", () => {
  it("counts whole years, months and days", () => {
    expect(calendarAgeSince("2019-06-09", new Date(2026, 7, 29))).toEqual({
      years: 7,
      months: 2,
      days: 20,
    });
  });

  it("reports an exact anniversary as whole years, with no stray days", () => {
    // The case `days / 365` gets wrong: two leap days fall in this span, so a
    // divisor would say "5 years, 11 months" where a reader expects 6 years.
    expect(calendarAgeSince("2019-06-09", new Date(2025, 5, 9))).toEqual({
      years: 6,
      months: 0,
      days: 0,
    });
  });

  it("counts a month from the 31st into a shorter month without going negative", () => {
    // 31 Jan + 1 month clamps to 28 Feb, so 31 Jan -> 1 Mar is 1 month and 1 day.
    // Subtracting the day fields and borrowing February's 28 gave "1 month, -2 days".
    expect(calendarAgeSince("2026-01-31", new Date(2026, 2, 1))).toEqual({
      years: 0,
      months: 1,
      days: 1,
    });
  });

  it("does the same in a leap year, where the short month has 29", () => {
    expect(calendarAgeSince("2024-01-31", new Date(2024, 2, 1))).toEqual({
      years: 0,
      months: 1,
      days: 1,
    });
  });

  it("counts a month from the 31st into a 30-day month", () => {
    expect(calendarAgeSince("2026-03-31", new Date(2026, 4, 1))).toEqual({
      years: 0,
      months: 1,
      days: 1,
    });
  });

  it("keeps an ordinary mid-month span exact", () => {
    // 15 Jan + 1 month is 15 Feb, and 15 Feb -> 10 Mar is 23 days.
    expect(calendarAgeSince("2026-01-15", new Date(2026, 2, 10))).toEqual({
      years: 0,
      months: 1,
      days: 23,
    });
  });

  it("treats the clamped month-end as an exact anniversary", () => {
    // There is no 31 Feb; 28 Feb is one whole month after 31 Jan, with nothing left.
    expect(calendarAgeSince("2026-01-31", new Date(2026, 1, 28))).toEqual({
      years: 0,
      months: 1,
      days: 0,
    });
  });

  it("never reports a negative day count, over ten years of month ends", () => {
    // The bug this guards was a negative `days`, which no caller can render.
    for (let offset = 0; offset < 3_650; offset += 1) {
      const then = new Date(2020, 0, 1 + offset);
      const iso = `${then.getFullYear()}-${String(then.getMonth() + 1).padStart(2, "0")}-${String(then.getDate()).padStart(2, "0")}`;
      const age = calendarAgeSince(iso, new Date(2030, 0, 1));
      expect(age.days).toBeGreaterThanOrEqual(0);
      expect(age.months).toBeGreaterThanOrEqual(0);
      expect(age.years).toBeGreaterThanOrEqual(0);
      expect(age.months).toBeLessThan(12);
    }
  });

  it("borrows a month across a year boundary", () => {
    expect(calendarAgeSince("2025-12-20", new Date(2026, 0, 5))).toEqual({
      years: 0,
      months: 0,
      days: 16,
    });
  });

  it("ignores the time of day in `now`", () => {
    expect(calendarAgeSince("2026-08-28", new Date(2026, 7, 29, 23, 45))).toEqual({
      years: 0,
      months: 0,
      days: 1,
    });
  });

  it("is all zeros for today", () => {
    expect(calendarAgeSince("2026-08-29", new Date(2026, 7, 29, 10, 0))).toEqual({
      years: 0,
      months: 0,
      days: 0,
    });
  });

  it("clamps a future date to zero rather than going negative", () => {
    // A camera with a wrong clock. "-3 days ago" is worse than "today".
    expect(calendarAgeSince("2027-01-01", new Date(2026, 7, 29))).toEqual({
      years: 0,
      months: 0,
      days: 0,
    });
  });

  it("rejects a malformed date rather than guessing", () => {
    expect(() => calendarAgeSince("not-a-date")).toThrow();
    expect(() => calendarAgeSince("2019-02-30")).toThrow();
  });
});

describe("formatCalendarAge", () => {
  it("names all three units when all three are non-zero", () => {
    expect(formatCalendarAge({ years: 7, months: 2, days: 20 })).toBe(
      "7 years, 2 months, 20 days ago",
    );
  });

  it("drops zero units", () => {
    expect(formatCalendarAge({ years: 6, months: 0, days: 0 })).toBe("6 years ago");
    expect(formatCalendarAge({ years: 0, months: 0, days: 3 })).toBe("3 days ago");
    expect(formatCalendarAge({ years: 2, months: 0, days: 5 })).toBe("2 years, 5 days ago");
  });

  it("singularises a unit of one", () => {
    expect(formatCalendarAge({ years: 1, months: 1, days: 1 })).toBe(
      "1 year, 1 month, 1 day ago",
    );
  });

  it("says today rather than 0 days ago", () => {
    expect(formatCalendarAge({ years: 0, months: 0, days: 0 })).toBe("today");
  });
});

describe("describeDayOffset", () => {
  it("names the nearby days in words rather than counts", () => {
    expect(describeDayOffset("2026-09-21", "2026-09-21")).toBe("today");
    expect(describeDayOffset("2026-09-20", "2026-09-21")).toBe("yesterday");
    expect(describeDayOffset("2026-09-22", "2026-09-21")).toBe("tomorrow");
  });

  it("counts whole days further out, in both directions", () => {
    expect(describeDayOffset("2026-09-18", "2026-09-21")).toBe("3 days ago");
    expect(describeDayOffset("2026-09-25", "2026-09-21")).toBe("in 4 days");
  });

  it("counts across a month and a year boundary", () => {
    expect(describeDayOffset("2026-08-31", "2026-09-02")).toBe("2 days ago");
    expect(describeDayOffset("2025-12-30", "2026-01-02")).toBe("3 days ago");
  });

  it("counts across a leap day", () => {
    expect(describeDayOffset("2028-02-28", "2028-03-01")).toBe("2 days ago");
  });

  it("does not clamp a future date the way calendarAgeSince does", () => {
    // The distinction this helper exists for: a register dated ahead of today is
    // a mistake worth naming, where a future photo timestamp is just a bad clock.
    expect(formatCalendarAge(calendarAgeSince("2026-09-25", new Date(2026, 8, 21)))).toBe("today");
    expect(describeDayOffset("2026-09-25", "2026-09-21")).toBe("in 4 days");
  });

  it("rejects a date that is not a real YYYY-MM-DD", () => {
    expect(() => describeDayOffset("2026-02-31", "2026-09-21")).toThrow(/not a real date/);
    expect(() => describeDayOffset("21/09/2026", "2026-09-21")).toThrow(/YYYY-MM-DD/);
    expect(() => describeDayOffset("2026-09-21", "")).toThrow(/YYYY-MM-DD/);
  });
});

describe("formatDurationShort", () => {
  it("reports sub-second work in whole milliseconds", () => {
    expect(formatDurationShort(0)).toBe("0ms");
    expect(formatDurationShort(1)).toBe("1ms");
    expect(formatDurationShort(999)).toBe("999ms");
  });

  it("reports seconds to one decimal place", () => {
    expect(formatDurationShort(1000)).toBe("1.0s");
    expect(formatDurationShort(1440)).toBe("1.4s");
    expect(formatDurationShort(59_400)).toBe("59.4s");
  });

  it("switches to minutes and zero-padded seconds at a minute", () => {
    expect(formatDurationShort(60_000)).toBe("1m 00s");
    expect(formatDurationShort(125_000)).toBe("2m 05s");
    expect(formatDurationShort(3_600_000)).toBe("60m 00s");
  });

  it("carries a rounded-up 60th second into the minute", () => {
    // 59.6s of leftover rounds to 60, which must not render as "1m 60s".
    expect(formatDurationShort(119_600)).toBe("2m 00s");
  });

  it("clamps a negative span to zero rather than showing a sign", () => {
    // Only reachable via a clock adjustment mid-job; "-3s" is never right.
    expect(formatDurationShort(-3000)).toBe("0ms");
  });
});
