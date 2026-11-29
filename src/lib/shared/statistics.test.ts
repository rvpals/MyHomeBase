import { describe, expect, it } from "vitest";
import { linearRegressionSlope, mean, sampleStandardDeviation, zScore } from "./statistics";

describe("mean", () => {
  it("averages the values", () => {
    expect(mean([2, 4, 6])).toBe(4);
  });

  it("is undefined for an empty list rather than NaN", () => {
    expect(mean([])).toBeUndefined();
  });
});

describe("sampleStandardDeviation", () => {
  it("uses the n - 1 denominator", () => {
    // Deviations -2, 0, 2 → squares 8 / (3 - 1) = 4 → 2.
    expect(sampleStandardDeviation([2, 4, 6])).toBe(2);
  });

  it("is zero for a flat series", () => {
    expect(sampleStandardDeviation([5, 5, 5])).toBe(0);
  });

  it("is undefined below two values", () => {
    expect(sampleStandardDeviation([7])).toBeUndefined();
    expect(sampleStandardDeviation([])).toBeUndefined();
  });
});

describe("zScore", () => {
  it("measures distance from the mean in standard deviations", () => {
    expect(zScore(10, 4, 2)).toBe(3);
    expect(zScore(2, 4, 2)).toBe(-1);
  });

  it("is undefined for a zero spread instead of Infinity", () => {
    expect(zScore(10, 5, 0)).toBeUndefined();
  });

  it("is undefined when the baseline is unknown", () => {
    expect(zScore(10, undefined, 2)).toBeUndefined();
    expect(zScore(10, 4, undefined)).toBeUndefined();
  });
});

describe("linearRegressionSlope", () => {
  it("recovers the step of a perfectly linear series", () => {
    expect(linearRegressionSlope([100, 120, 140, 160])).toBeCloseTo(20);
  });

  it("is zero for a flat series and negative for a falling one", () => {
    expect(linearRegressionSlope([50, 50, 50])).toBe(0);
    expect(linearRegressionSlope([30, 20, 10])).toBeCloseTo(-10);
  });

  it("fits through noise", () => {
    // Best-fit line through (0,1) (1,3) (2,2) (3,5) has slope 1.1.
    expect(linearRegressionSlope([1, 3, 2, 5])).toBeCloseTo(1.1);
  });

  it("is undefined below two points", () => {
    expect(linearRegressionSlope([42])).toBeUndefined();
  });
});
