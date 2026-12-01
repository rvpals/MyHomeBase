import { describe, expect, it } from "vitest";
import {
  CALENDAR_COMPACT_DOT_LIMIT,
  CALENDAR_SWIPE_MIN_PX,
  calendarCellDots,
  calendarSwipeStep,
  compactCalendarScope,
  summarizeCalendarRow,
} from "./calendar-compact";

describe("calendarCellDots", () => {
  it("draws one dot per entry, in order, when they fit", () => {
    expect(calendarCellDots([{ color: "rose" }, { color: "" }])).toEqual({
      colors: ["rose", ""],
      overflow: 0,
    });
  });

  it("caps at the limit and counts the rest", () => {
    const entries = [{ color: "rose" }, { color: "sage" }, { color: "" }, { color: "ocean" }, { color: "amber" }] as const;
    const dots = calendarCellDots(entries);
    expect(dots.colors).toHaveLength(CALENDAR_COMPACT_DOT_LIMIT);
    expect(dots.colors).toEqual(["rose", "sage", ""]);
    expect(dots.overflow).toBe(2);
  });

  it("is empty for a day with nothing written", () => {
    expect(calendarCellDots([])).toEqual({ colors: [], overflow: 0 });
  });

  it("rejects a limit with no room for a dot", () => {
    expect(() => calendarCellDots([{ color: "" }], 0)).toThrow(/positive integer/);
    expect(() => calendarCellDots([{ color: "" }], 1.5)).toThrow(/positive integer/);
  });
});

describe("compactCalendarScope", () => {
  it("folds 5 Weeks into Month", () => {
    expect(compactCalendarScope("weeks")).toBe("month");
  });

  it("keeps the scopes a phone draws", () => {
    expect(compactCalendarScope("week")).toBe("week");
    expect(compactCalendarScope("month")).toBe("month");
    expect(compactCalendarScope("year")).toBe("year");
  });
});

describe("summarizeCalendarRow", () => {
  it("joins categories, tags and the place", () => {
    expect(
      summarizeCalendarRow({ categories: ["Family"], tags: ["holiday"], placeName: "Princeton" }),
    ).toBe("Family · holiday · Princeton");
  });

  it("folds names past three into +N", () => {
    expect(
      summarizeCalendarRow({ categories: ["A", "B"], tags: ["c", "d", "e"], placeName: "" }),
    ).toBe("A · B · c +2");
  });

  it("is blank when the entry has none of the three", () => {
    expect(summarizeCalendarRow({ categories: [], tags: [" "], placeName: "  " })).toBe("");
  });

  it("shows the place alone when there are no names", () => {
    expect(summarizeCalendarRow({ categories: [], tags: [], placeName: "Home" })).toBe("Home");
  });
});

describe("calendarSwipeStep", () => {
  it("steps forward on a leftward swipe and back on a rightward one", () => {
    expect(calendarSwipeStep(-CALENDAR_SWIPE_MIN_PX, 0)).toBe(1);
    expect(calendarSwipeStep(CALENDAR_SWIPE_MIN_PX + 20, 10)).toBe(-1);
  });

  it("ignores a drag that is too short", () => {
    expect(calendarSwipeStep(CALENDAR_SWIPE_MIN_PX - 1, 0)).toBe(0);
  });

  it("ignores a drag that is mostly vertical (a scroll)", () => {
    expect(calendarSwipeStep(-80, 60)).toBe(0);
  });

  it("ignores non-finite input", () => {
    expect(calendarSwipeStep(Number.NaN, 0)).toBe(0);
    expect(calendarSwipeStep(-100, Number.POSITIVE_INFINITY)).toBe(0);
  });
});
