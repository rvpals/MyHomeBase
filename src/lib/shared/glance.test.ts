import { describe, expect, it } from "vitest";
import { daysBetweenIsoDates, describeDaysAgo, formatCount, localDateOfUtcStamp } from "./glance";

describe("daysBetweenIsoDates", () => {
  it("counts whole days across a DST change and a year boundary", () => {
    expect(daysBetweenIsoDates("2026-03-01", "2027-03-01")).toBe(365);
    expect(daysBetweenIsoDates("2026-12-20", "2026-12-26")).toBe(6);
  });

  it("goes negative when `from` is later", () => {
    expect(daysBetweenIsoDates("2027-01-02", "2026-12-26")).toBe(-7);
  });
});

describe("localDateOfUtcStamp", () => {
  it("hands the parsed instant to the local-date formatter", () => {
    // A fixed formatter standing in for a UTC-5 clock: 03:10 UTC is the evening before.
    const utcMinus5 = (date: Date) => new Date(date.getTime() - 5 * 3600 * 1000).toISOString().slice(0, 10);
    expect(localDateOfUtcStamp("2026-12-26 03:10:00", utcMinus5)).toBe("2026-12-25");
    expect(localDateOfUtcStamp("2026-12-26 15:10:00", utcMinus5)).toBe("2026-12-26");
  });

  it("returns undefined for a stamp it cannot parse", () => {
    expect(localDateOfUtcStamp("26/12/2026")).toBeUndefined();
    expect(localDateOfUtcStamp("")).toBeUndefined();
  });
});

describe("describeDaysAgo", () => {
  it("says today, yesterday, and N days ago", () => {
    expect(describeDaysAgo(0)).toBe("today");
    expect(describeDaysAgo(1)).toBe("yesterday");
    expect(describeDaysAgo(10)).toBe("10 days ago");
  });

  it("leaves a future date to the caller", () => {
    expect(describeDaysAgo(-1)).toBeUndefined();
  });
});

describe("formatCount", () => {
  it("groups thousands and picks singular or plural", () => {
    expect(formatCount(8361, "entry", "entries")).toBe("8,361 entries");
    expect(formatCount(1, "entry", "entries")).toBe("1 entry");
    expect(formatCount(0, "document", "documents")).toBe("0 documents");
  });
});
