import { describe, expect, it } from "vitest";
import { frameNumberTime, sampleFrameTimes } from "./frame-sample";

describe("sampleFrameTimes", () => {
  it("takes one point in each half of the 15%–85% window", () => {
    // 100 s: window 15–85, bands 15–50 and 50–85.
    expect(sampleFrameTimes(100, 2, () => 0)).toEqual([15, 50]);
    const late = sampleFrameTimes(100, 2, () => 0.5);
    expect(late[0]).toBeCloseTo(32.5);
    expect(late[1]).toBeCloseTo(67.5);
    const top = sampleFrameTimes(100, 2, () => 1);
    expect(top[0]).toBeLessThan(50);
    expect(top[1]).toBeLessThan(85);
  });

  it("is random by default but stays in its bands", () => {
    for (let run = 0; run < 50; run += 1) {
      const [first, second] = sampleFrameTimes(3600);
      expect(first).toBeGreaterThanOrEqual(540);
      expect(first).toBeLessThan(1800);
      expect(second).toBeGreaterThanOrEqual(1800);
      expect(second).toBeLessThan(3060);
    }
  });

  it("refuses an unknown length or a bad count", () => {
    expect(() => sampleFrameTimes(0)).toThrow("length is not known");
    expect(() => sampleFrameTimes(Number.NaN)).toThrow("length is not known");
    expect(() => sampleFrameTimes(Number.POSITIVE_INFINITY)).toThrow("length is not known");
    expect(() => sampleFrameTimes(100, 0)).toThrow("at least one");
    expect(() => sampleFrameTimes(100, 1.5)).toThrow("at least one");
  });
});

describe("frameNumberTime", () => {
  it("aims at the middle of the frame at 30 fps", () => {
    expect(frameNumberTime(5, 600)).toBeCloseTo(0.15);
    expect(frameNumberTime(1, 600, 25)).toBeCloseTo(0.02);
  });

  it("never goes past the end of a very short video", () => {
    expect(frameNumberTime(5, 0.1)).toBe(0.1);
  });

  it("refuses frame 0 and a zero frame rate", () => {
    expect(() => frameNumberTime(0, 600)).toThrow("numbered from 1");
    expect(() => frameNumberTime(5, 600, 0)).toThrow("frame rate");
  });
});
