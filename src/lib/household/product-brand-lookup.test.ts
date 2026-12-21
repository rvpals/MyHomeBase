import { describe, expect, it } from "vitest";
import { indexProductBrands } from "./product-brand-lookup";

const BRANDS = [
  { id: 1, name: "Bosch", description: "", hasIcon: true, updatedAt: "2026-12-20 10:00:00" },
  { id: 2, name: "Dyson", description: "", hasIcon: false, updatedAt: "2026-12-20 10:00:00" },
];

describe("indexProductBrands", () => {
  it("finds a brand whatever its case and surrounding spaces", () => {
    const find = indexProductBrands(BRANDS);
    expect(find("bosch")?.id).toBe(1);
    expect(find("  DYSON ")?.id).toBe(2);
  });

  it("returns undefined for a blank or unlisted brand", () => {
    const find = indexProductBrands(BRANDS);
    expect(find("")).toBeUndefined();
    expect(find("   ")).toBeUndefined();
    expect(find("Miele")).toBeUndefined();
  });
});
