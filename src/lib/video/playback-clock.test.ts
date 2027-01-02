import { describe, expect, it } from "vitest";
import { clampSeekTime, formatPlaybackClock } from "./playback-clock";

describe("formatPlaybackClock", () => {
  it("shows minutes and seconds, adding hours only when there are some", () => {
    expect(formatPlaybackClock(0)).toBe("0:00");
    expect(formatPlaybackClock(7)).toBe("0:07");
    expect(formatPlaybackClock(655)).toBe("10:55");
    expect(formatPlaybackClock(4844)).toBe("1:20:44");
    expect(formatPlaybackClock(3600)).toBe("1:00:00");
  });

  it("floors part seconds, never showing a second not yet reached", () => {
    expect(formatPlaybackClock(59.99)).toBe("0:59");
  });

  it("reads unknown, infinite and negative times as 0:00", () => {
    expect(formatPlaybackClock(Number.NaN)).toBe("0:00");
    expect(formatPlaybackClock(Number.POSITIVE_INFINITY)).toBe("0:00");
    expect(formatPlaybackClock(-5)).toBe("0:00");
  });
});

describe("clampSeekTime", () => {
  it("moves by the delta inside the video", () => {
    expect(clampSeekTime(30, 10, 100)).toBe(40);
    expect(clampSeekTime(30, -10, 100)).toBe(20);
  });

  it("stops at the start and at the end", () => {
    expect(clampSeekTime(4, -10, 100)).toBe(0);
    expect(clampSeekTime(95, 10, 100)).toBe(100);
  });

  it("caps nothing above when the duration is not known yet", () => {
    expect(clampSeekTime(95, 10, Number.NaN)).toBe(105);
    expect(clampSeekTime(95, 10, 0)).toBe(105);
  });
});
