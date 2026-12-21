import { describe, expect, it } from "vitest";
import { filterProductsByStatus, parseProductStatus, readProductStatusFilter } from "./product-status";

const ROWS = [
  { id: 1, status: "in-use" as const },
  { id: 2, status: "not-in-use" as const },
  { id: 3, status: "in-use" as const },
];

describe("filterProductsByStatus", () => {
  it("keeps only the matching status, in order", () => {
    expect(filterProductsByStatus(ROWS, "in-use").map((row) => row.id)).toEqual([1, 3]);
    expect(filterProductsByStatus(ROWS, "not-in-use").map((row) => row.id)).toEqual([2]);
  });

  it("keeps everything for All", () => {
    expect(filterProductsByStatus(ROWS, "all")).toHaveLength(3);
  });
});

describe("readProductStatusFilter", () => {
  it("defaults to in use for a missing or stale value", () => {
    expect(readProductStatusFilter(null)).toBe("in-use");
    expect(readProductStatusFilter("retired")).toBe("in-use");
    expect(readProductStatusFilter("all")).toBe("all");
  });
});

describe("parseProductStatus", () => {
  it("reads the spellings people write", () => {
    expect(parseProductStatus("In-Use")).toBe("in-use");
    expect(parseProductStatus("in use")).toBe("in-use");
    expect(parseProductStatus("Not in-Use")).toBe("not-in-use");
    expect(parseProductStatus("NOT_IN_USE")).toBe("not-in-use");
    expect(parseProductStatus("no")).toBe("not-in-use");
  });

  it("returns undefined for blank and throws on an unknown word", () => {
    expect(parseProductStatus("  ")).toBeUndefined();
    expect(() => parseProductStatus("broken")).toThrow(/not a status/);
  });
});
