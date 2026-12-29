import { describe, expect, it } from "vitest";
import {
  describeGreeting,
  describeHomeGlance,
  describeSystemGlance,
  formatShortDay,
  formatSignedCents,
  formatSignedPct,
} from "./glance";

// 28 Dec 2026 is a Monday. Built from local fields, so the test holds in any zone.
const MON_28_DEC = new Date(2026, 11, 28, 20, 15);

describe("describeGreeting", () => {
  it("picks the part of day and the first name", () => {
    expect(describeGreeting(0, "Min Huang")).toBe("Good morning, Min");
    expect(describeGreeting(11, "Min")).toBe("Good morning, Min");
    expect(describeGreeting(12, "Min")).toBe("Good afternoon, Min");
    expect(describeGreeting(17, "Min")).toBe("Good afternoon, Min");
    expect(describeGreeting(18, "  Min  Huang ")).toBe("Good evening, Min");
    expect(describeGreeting(23, "Min")).toBe("Good evening, Min");
  });

  it("drops the name when there is none", () => {
    expect(describeGreeting(9)).toBe("Good morning");
    expect(describeGreeting(9, "   ")).toBe("Good morning");
  });

  it("refuses an hour outside 0-23", () => {
    expect(() => describeGreeting(24)).toThrow();
    expect(() => describeGreeting(-1)).toThrow();
    expect(() => describeGreeting(7.5)).toThrow();
  });
});

describe("formatShortDay / signed formats", () => {
  it("prints the short day", () => {
    expect(formatShortDay(MON_28_DEC)).toBe("Mon 28 Dec");
  });

  it("signs money and percent, zero as a gain", () => {
    expect(formatSignedCents(128400)).toBe("+$1,284.00");
    expect(formatSignedCents(-1250)).toBe("-$12.50");
    expect(formatSignedCents(0)).toBe("+$0.00");
    expect(formatSignedPct(0.842)).toBe("+0.84%");
    expect(formatSignedPct(-1.2)).toBe("-1.20%");
  });
});

describe("describeHomeGlance", () => {
  it("joins the parts it has", () => {
    expect(describeHomeGlance({ today: MON_28_DEC, openTodos: 11, dayMovePct: 0.84 })).toBe(
      "Mon 28 Dec · 11 open to-dos · portfolio +0.84%",
    );
    expect(describeHomeGlance({ today: MON_28_DEC, openTodos: 1 })).toBe("Mon 28 Dec · 1 open to-do");
  });

  it("is the date alone when the reader can open neither source", () => {
    expect(describeHomeGlance({ today: MON_28_DEC })).toBe("Mon 28 Dec");
  });

  it("still prints zero to-dos, which is news", () => {
    expect(describeHomeGlance({ today: MON_28_DEC, openTodos: 0 })).toBe("Mon 28 Dec · 0 open to-dos");
  });
});

describe("describeSystemGlance", () => {
  it("money: signed amount, tone from the sign", () => {
    expect(describeSystemGlance({ kind: "money", gainLossCents: 128400, changePct: 0.84 })).toEqual({
      headline: "+$1,284.00",
      detail: "today · +0.84%",
      tone: "up",
    });
    expect(describeSystemGlance({ kind: "money", gainLossCents: -500, changePct: -0.1 }).tone).toBe("down");
  });

  it("todo: open count and lists", () => {
    expect(describeSystemGlance({ kind: "todo", open: 1, lists: 3 })).toEqual({
      headline: "1",
      detail: "open to-do · 3 lists",
    });
  });

  it("journal: count and recency", () => {
    expect(describeSystemGlance({ kind: "journal", totalCount: 8361, daysSinceLastEntry: 0 })).toEqual({
      headline: "8,361",
      detail: "entries · wrote today",
    });
    expect(describeSystemGlance({ kind: "journal", totalCount: 1, daysSinceLastEntry: 4 }).detail).toBe(
      "entry · last written 4 days ago",
    );
    expect(describeSystemGlance({ kind: "journal", totalCount: 0 }).detail).toBe(
      "entries · nothing written yet",
    );
  });

  it("classroom: today's class first, else the next, else none", () => {
    const classes = [
      { name: "Year 4", meetsToday: false },
      { name: "Year 5 Maths", meetsToday: true },
    ];
    expect(describeSystemGlance({ kind: "classroom", classes })).toEqual({
      headline: "Year 5 Maths",
      detail: "meets today",
    });
    expect(describeSystemGlance({ kind: "classroom", classes: [classes[0]] }).detail).toBe("next class");
    expect(describeSystemGlance({ kind: "classroom", classes: [] })).toEqual({ headline: "0", detail: "classes" });
  });

  it("modules: the fallback count", () => {
    expect(describeSystemGlance({ kind: "modules", count: 1 })).toEqual({ headline: "1", detail: "module" });
  });
});
