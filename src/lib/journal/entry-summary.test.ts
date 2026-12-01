import { describe, expect, it } from "vitest";
import { summarizeCount, summarizeLocations, summarizeNames, summarizeWeather } from "./entry-summary";

describe("summarizeNames", () => {
  it("names the first two and counts the rest", () => {
    expect(summarizeNames(["beach", "winter", "kids"])).toEqual({ label: "beach · winter", more: 1 });
  });

  it("names them all when they fit", () => {
    expect(summarizeNames(["Family"])).toEqual({ label: "Family", more: 0 });
  });

  it("is empty for no names, and skips blank ones", () => {
    expect(summarizeNames([])).toEqual({ label: "", more: 0 });
    expect(summarizeNames(["  ", ""])).toEqual({ label: "", more: 0 });
    expect(summarizeNames(["a", " ", "b"])).toEqual({ label: "a · b", more: 0 });
  });

  it("never shows fewer than one name", () => {
    expect(summarizeNames(["a", "b"], 0)).toEqual({ label: "a", more: 1 });
  });
});

describe("summarizeWeather", () => {
  it("joins temperature, unit and description", () => {
    expect(summarizeWeather("7", "°C", "Clear")).toEqual({ label: "7°C Clear", more: 0 });
  });

  it("drops a missing description", () => {
    expect(summarizeWeather(" 18 ", "°F", " ")).toEqual({ label: "18°F", more: 0 });
  });

  it("is empty without a temperature, whatever else is typed", () => {
    expect(summarizeWeather("", "°C", "Light rain")).toEqual({ label: "", more: 0 });
  });
});

describe("summarizeLocations", () => {
  it("prefers the typed place name and counts the extra pins", () => {
    const pins = [{ locationName: "A" }, { locationName: "B" }];
    expect(summarizeLocations("Island Beach SP", pins)).toEqual({ label: "Island Beach SP", more: 1 });
  });

  it("falls back to the first named pin", () => {
    expect(summarizeLocations("", [{ locationName: "" }, { locationName: "Princeton" }])).toEqual({
      label: "Princeton",
      more: 1,
    });
  });

  it("counts unnamed pins rather than claiming none", () => {
    expect(summarizeLocations("", [{ locationName: "" }, { locationName: " " }])).toEqual({
      label: "2 locations",
      more: 0,
    });
  });

  it("is empty with no place and no pins", () => {
    expect(summarizeLocations("  ", [])).toEqual({ label: "", more: 0 });
  });
});

describe("summarizeCount", () => {
  it("uses the singular for one and the plural otherwise", () => {
    expect(summarizeCount(1, "person", "people")).toEqual({ label: "1 person", more: 0 });
    expect(summarizeCount(3, "person", "people")).toEqual({ label: "3 people", more: 0 });
  });

  it("is empty for zero or a nonsense count", () => {
    expect(summarizeCount(0, "clip", "clips").label).toBe("");
    expect(summarizeCount(-2, "clip", "clips").label).toBe("");
    expect(summarizeCount(Number.NaN, "clip", "clips").label).toBe("");
  });
});
