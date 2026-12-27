import { describe, expect, it } from "vitest";
import { describeMusicGlance, getMusicGlance } from "./glance";
import type { MusicRepository } from "./ports";
import type { ScanRun, ScanStatus } from "./types";

function run(status: ScanStatus, finishedAt?: string): ScanRun {
  return { status, finishedAt } as ScanRun;
}

function repoWith(trackCount: number, runs: ScanRun[]) {
  const asked: number[] = [];
  const repo = {
    countTracks: () => trackCount,
    listRecentScanRuns: (limit: number) => {
      asked.push(limit);
      return runs;
    },
  } as Pick<MusicRepository, "countTracks" | "listRecentScanRuns">;
  return { repo, asked };
}

/** A fixed UTC-5 clock, so the test doesn't depend on the machine's zone. */
const utcMinus5 = (date: Date) => new Date(date.getTime() - 5 * 3600 * 1000).toISOString().slice(0, 10);

describe("getMusicGlance", () => {
  it("dates the newest completed scan, skipping failed and cancelled runs", () => {
    const { repo, asked } = repoWith(4210, [
      run("failed", "2026-12-25 12:00:00"),
      run("cancelled", "2026-12-24 12:00:00"),
      run("completed", "2026-12-23 15:00:00"),
      run("completed", "2026-12-01 15:00:00"),
    ]);
    expect(getMusicGlance(repo, "2026-12-26", utcMinus5)).toEqual({
      trackCount: 4210,
      isScanning: false,
      lastScannedDate: "2026-12-23",
      daysSinceLastScanned: 3,
    });
    expect(asked).toEqual([10]);
  });

  it("notices a scan in progress", () => {
    const { repo } = repoWith(4210, [run("running"), run("completed", "2026-12-20 10:00:00")]);
    expect(getMusicGlance(repo, "2026-12-26", utcMinus5).isScanning).toBe(true);
  });

  it("has no date when nothing completed", () => {
    const { repo } = repoWith(0, [run("failed", "2026-12-25 12:00:00")]);
    expect(getMusicGlance(repo, "2026-12-26")).toEqual({ trackCount: 0, isScanning: false });
  });
});

describe("describeMusicGlance", () => {
  it("says tracks and the last completed scan", () => {
    expect(describeMusicGlance({ trackCount: 4210, isScanning: false, lastScannedDate: "2026-12-23", daysSinceLastScanned: 3 })).toBe(
      "4,210 tracks · last scanned 3 days ago",
    );
  });

  it("says a scan is running, whatever the last one was", () => {
    expect(describeMusicGlance({ trackCount: 1, isScanning: true, lastScannedDate: "2026-12-20", daysSinceLastScanned: 6 })).toBe(
      "1 track · scanning now",
    );
  });

  it("drops the recency when unknown or in the future", () => {
    expect(describeMusicGlance({ trackCount: 12, isScanning: false })).toBe("12 tracks");
    expect(describeMusicGlance({ trackCount: 12, isScanning: false, lastScannedDate: "2026-12-27", daysSinceLastScanned: -1 })).toBe(
      "12 tracks",
    );
  });

  it("says so when the library is empty", () => {
    expect(describeMusicGlance({ trackCount: 0, isScanning: false })).toBe("No tracks yet");
  });
});
