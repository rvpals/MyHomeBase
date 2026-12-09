import { describe, expect, it } from "vitest";
import { FakeVideoLibraryRepository } from "./test-fakes";
import {
  clearWatchPosition,
  getResumePoints,
  isWatchFinished,
  listWatchPositions,
  recordWatchPosition,
} from "./watch-positions";

const ALICE = 1;
const BOB = 2;

/** A video straight into the fake, with parts of known lengths (seconds). */
function videoWithParts(repo: FakeVideoLibraryRepository, lengths: number[]) {
  return repo.createVideo({
    videoCode: "",
    title: `Video of ${lengths.length} part(s)`,
    description: "",
    durationSeconds: lengths.reduce((sum, length) => sum + length, 0),
    isVr: false,
    language: "english",
    hasCaptions: false,
    categories: [],
    tags: [],
    actors: [],
    createdBy: null,
    files: lengths.map((length, index) => ({
      relativePath: `MISC/v-part${index + 1}.mp4`,
      originalFileName: `v-part${index + 1}.mp4`,
      fileSizeBytes: 1000,
      durationSeconds: length,
    })),
  });
}

describe("isWatchFinished", () => {
  it("counts the last 30 s, or the last 5%, of the last part as finished", () => {
    // Either rule is enough on its own, so each is tested where only it applies.
    expect(isWatchFinished(0, 1, 3571, 3600)).toBe(true); // within the last 30 s
    expect(isWatchFinished(0, 1, 3400, 3600)).toBe(false); // neither
    expect(isWatchFinished(0, 1, 20_000, 21_000)).toBe(true); // 95%, though 1000 s remain
  });

  it("never treats an earlier part's end, or an unknown length, as finished", () => {
    expect(isWatchFinished(0, 2, 3599, 3600)).toBe(false);
    expect(isWatchFinished(0, 1, 5000, 0)).toBe(false);
  });
});

describe("recordWatchPosition", () => {
  it("saves a spot for the reader and resolves it against the parts", () => {
    const repo = new FakeVideoLibraryRepository();
    const video = videoWithParts(repo, [600, 900]);

    const outcome = recordWatchPosition(repo, ALICE, {
      videoId: video.id,
      partIndex: 1,
      positionSeconds: 300,
      durationSeconds: 900,
    });

    expect(outcome).toEqual({
      kind: "saved",
      resume: { partIndex: 1, partCount: 2, positionSeconds: 300, partDurationSeconds: 900, progress: 900 / 1500 },
    });
    expect(getResumePoints(repo, ALICE, [video])[video.id]?.positionSeconds).toBe(300);
  });

  it("keeps one spot per reader per video, and readers apart", () => {
    const repo = new FakeVideoLibraryRepository();
    const video = videoWithParts(repo, [3600]);
    recordWatchPosition(repo, ALICE, { videoId: video.id, partIndex: 0, positionSeconds: 100, durationSeconds: 3600 });
    recordWatchPosition(repo, ALICE, { videoId: video.id, partIndex: 0, positionSeconds: 200, durationSeconds: 3600 });
    recordWatchPosition(repo, BOB, { videoId: video.id, partIndex: 0, positionSeconds: 50, durationSeconds: 3600 });

    expect(repo.listWatchPositions(ALICE)).toHaveLength(1);
    expect(getResumePoints(repo, ALICE, [video])[video.id]?.positionSeconds).toBe(200);
    expect(getResumePoints(repo, BOB, [video])[video.id]?.positionSeconds).toBe(50);
  });

  it("ignores the first seconds of the first part, leaving an earlier spot alone", () => {
    const repo = new FakeVideoLibraryRepository();
    const video = videoWithParts(repo, [3600]);
    recordWatchPosition(repo, ALICE, { videoId: video.id, partIndex: 0, positionSeconds: 1200, durationSeconds: 3600 });

    expect(
      recordWatchPosition(repo, ALICE, { videoId: video.id, partIndex: 0, positionSeconds: 4, durationSeconds: 3600 }),
    ).toEqual({ kind: "ignored" });
    expect(getResumePoints(repo, ALICE, [video])[video.id]?.positionSeconds).toBe(1200);
  });

  it("clears the spot when the video was watched to the end", () => {
    const repo = new FakeVideoLibraryRepository();
    const video = videoWithParts(repo, [600, 900]);
    recordWatchPosition(repo, ALICE, { videoId: video.id, partIndex: 0, positionSeconds: 300, durationSeconds: 600 });

    expect(
      recordWatchPosition(repo, ALICE, { videoId: video.id, partIndex: 1, positionSeconds: 890, durationSeconds: 900 }),
    ).toEqual({ kind: "cleared" });
    expect(getResumePoints(repo, ALICE, [video])).toEqual({});
  });

  it("ignores every report while resume is turned off, keeping the saved spot", () => {
    const repo = new FakeVideoLibraryRepository();
    const video = videoWithParts(repo, [3600]);
    recordWatchPosition(repo, ALICE, { videoId: video.id, partIndex: 0, positionSeconds: 1200, durationSeconds: 3600 });

    const report = { videoId: video.id, partIndex: 0, positionSeconds: 3590, durationSeconds: 3600 };
    expect(recordWatchPosition(repo, ALICE, report, false)).toEqual({ kind: "ignored" });
    expect(getResumePoints(repo, ALICE, [video])[video.id]?.positionSeconds).toBe(1200);
  });

  it("falls back to the catalogue's part length when the player didn't measure one", () => {
    const repo = new FakeVideoLibraryRepository();
    const video = videoWithParts(repo, [1000]);

    expect(
      recordWatchPosition(repo, ALICE, { videoId: video.id, partIndex: 0, positionSeconds: 990, durationSeconds: 0 }),
    ).toEqual({ kind: "cleared" });
  });

  it("refuses a video or a part that no longer exists, and a nonsense report", () => {
    const repo = new FakeVideoLibraryRepository();
    const video = videoWithParts(repo, [600]);

    expect(() =>
      recordWatchPosition(repo, ALICE, { videoId: 999, partIndex: 0, positionSeconds: 60, durationSeconds: 600 }),
    ).toThrow("That video no longer exists.");
    expect(() =>
      recordWatchPosition(repo, ALICE, { videoId: video.id, partIndex: 3, positionSeconds: 60, durationSeconds: 600 }),
    ).toThrow("That part of the video no longer exists.");
    expect(() =>
      recordWatchPosition(repo, ALICE, { videoId: video.id, partIndex: 0, positionSeconds: -5, durationSeconds: 600 }),
    ).toThrow();
    expect(() =>
      recordWatchPosition(repo, ALICE, { videoId: video.id, partIndex: 0, positionSeconds: Number.NaN, durationSeconds: 600 }),
    ).toThrow();
  });
});

describe("getResumePoints", () => {
  it("drops a spot whose part was removed, and videos not asked about", () => {
    const repo = new FakeVideoLibraryRepository();
    const first = videoWithParts(repo, [600, 600]);
    const second = videoWithParts(repo, [600]);
    recordWatchPosition(repo, ALICE, { videoId: first.id, partIndex: 1, positionSeconds: 60, durationSeconds: 600 });
    recordWatchPosition(repo, ALICE, { videoId: second.id, partIndex: 0, positionSeconds: 60, durationSeconds: 600 });

    // The saved part is gone: the video as the screens now see it has only part 1.
    const firstWithoutPart2 = { ...first, files: first.files.slice(0, 1) };
    expect(getResumePoints(repo, ALICE, [firstWithoutPart2])).toEqual({});
    expect(Object.keys(getResumePoints(repo, ALICE, [second]))).toEqual([String(second.id)]);
  });

  it("follows the part when parts are reordered", () => {
    const repo = new FakeVideoLibraryRepository();
    const video = videoWithParts(repo, [600, 900]);
    recordWatchPosition(repo, ALICE, { videoId: video.id, partIndex: 1, positionSeconds: 60, durationSeconds: 900 });

    const reordered = { ...video, files: [video.files[1], video.files[0]] };
    expect(getResumePoints(repo, ALICE, [reordered])[video.id]?.partIndex).toBe(0);
  });
});

describe("clearing and listing", () => {
  it("Start over clears only that reader's spot, and clearing twice is not an error", () => {
    const repo = new FakeVideoLibraryRepository();
    const video = videoWithParts(repo, [3600]);
    recordWatchPosition(repo, ALICE, { videoId: video.id, partIndex: 0, positionSeconds: 100, durationSeconds: 3600 });
    recordWatchPosition(repo, BOB, { videoId: video.id, partIndex: 0, positionSeconds: 100, durationSeconds: 3600 });

    clearWatchPosition(repo, ALICE, video.id);
    clearWatchPosition(repo, ALICE, video.id);

    expect(listWatchPositions(repo, ALICE)).toEqual([]);
    expect(listWatchPositions(repo, BOB).map((entry) => entry.video.id)).toEqual([video.id]);
    expect(() => clearWatchPosition(repo, ALICE, 0)).toThrow();
  });

  it("a permanent delete forgets every reader's spot in that video", () => {
    const repo = new FakeVideoLibraryRepository();
    const video = videoWithParts(repo, [3600]);
    recordWatchPosition(repo, ALICE, { videoId: video.id, partIndex: 0, positionSeconds: 100, durationSeconds: 3600 });

    repo.forgetVideoInCollections(video.id);

    expect(repo.listWatchPositions(ALICE)).toEqual([]);
  });
});
