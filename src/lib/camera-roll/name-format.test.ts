import { describe, expect, it } from "vitest";
import { DEFAULT_NAME_FORMAT, exampleName, formatStem, parseNameFormat, wallClockOf } from "./name-format";

const AT = { year: 2026, month: 10, day: 6, hour: 13, minute: 50, second: 30 };

function stem(format: string) {
  const parsed = parseNameFormat(format);
  if (!parsed.ok) throw new Error(parsed.error);
  return formatStem(parsed.tokens, AT);
}

describe("parseNameFormat / formatStem", () => {
  it("reads the default format's second MM as minutes", () => {
    expect(stem(DEFAULT_NAME_FORMAT)).toBe("20261006_135030");
  });

  it("copies literals and accepts mm for minutes", () => {
    expect(stem("IMG_YYYY-MM-DD HH.mm.SS")).toBe("IMG_2026-10-06 13.50.30");
  });

  it("treats MM before any HH as the month", () => {
    expect(stem("MMDDYYYY")).toBe("10062026");
  });

  it("zero-pads every part", () => {
    const parsed = parseNameFormat("YYYYMMDD_HHMMSS");
    if (!parsed.ok) throw new Error();
    expect(formatStem(parsed.tokens, { year: 2026, month: 1, day: 2, hour: 3, minute: 4, second: 5 })).toBe(
      "20260102_030405",
    );
  });

  it.each([
    ["", "Give"],
    ["YYYY/MM/DD", "cannot contain"],
    ["HHMMSS", "needs at least"],
    [" YYYYMMDD", "space"],
    ["YYYYMMDD.", "dot"],
    ["YYYYMMDD".padEnd(90, "x"), "under"],
  ])("rejects %j", (format, message) => {
    const parsed = parseNameFormat(format);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.error).toContain(message);
  });
});

describe("exampleName", () => {
  it("adds the extension", () => {
    expect(exampleName(DEFAULT_NAME_FORMAT, AT)).toBe("20261006_135030.jpg");
  });
  it("is undefined for a bad format", () => {
    expect(exampleName("HH", AT)).toBeUndefined();
  });
});

describe("wallClockOf", () => {
  it("reads a Date in the server's local time", () => {
    expect(wallClockOf(new Date(2026, 9, 6, 13, 50, 30))).toEqual(AT);
  });
});
