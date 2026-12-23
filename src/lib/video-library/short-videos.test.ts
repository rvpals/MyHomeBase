import { describe, expect, it } from "vitest";
import {
  SHORT_VIDEO_CATEGORY,
  filterShortVideos,
  isShortVideo,
  shortVideoPlayQueue,
  shortVideoTitle,
  shuffled,
  withoutShortVideos,
} from "./short-videos";
import { VIDEO_TITLE_MAX_LENGTH } from "./schema";
import { testVideo } from "./test-videos";
import type { Video } from "./types";

function short(id: number, overrides: Parameters<typeof testVideo>[1] = {}): Video {
  return testVideo(id, { categories: [SHORT_VIDEO_CATEGORY], ...overrides });
}

describe("isShortVideo", () => {
  it("is a video carrying the Short Video category, in any case", () => {
    expect(isShortVideo({ categories: ["Drama", "short video"] })).toBe(true);
    expect(isShortVideo({ categories: ["Drama"] })).toBe(false);
    expect(isShortVideo({ categories: [] })).toBe(false);
  });
});

describe("withoutShortVideos", () => {
  const list = [testVideo(1, { categories: ["Drama"] }), short(2)];

  it("hides the short videos by default", () => {
    expect(withoutShortVideos(list, { showShortVideos: false }).map((video) => video.id)).toEqual([1]);
  });

  it("keeps them when asked for, or when the list is filtered to their category", () => {
    expect(withoutShortVideos(list, { showShortVideos: true })).toHaveLength(2);
    expect(withoutShortVideos(list, { showShortVideos: false, category: " short video " })).toHaveLength(2);
    expect(withoutShortVideos(list, { showShortVideos: false, category: "Drama" })).toHaveLength(1);
  });
});

describe("filterShortVideos", () => {
  const list = [
    short(1, { title: "IMG_0001", tags: ["Cat", "Funny"] }),
    short(2, { title: "beach day", tags: ["Sea"], description: "sunset at the pier" }),
    testVideo(3, { title: "Cat drama", categories: ["Drama"], tags: ["Cat"] }),
    short(4, { title: "IMG_0004", tags: ["cat"] }),
  ];
  const ids = (videos: Video[]) => videos.map((video) => video.id);

  it("lists only short videos, in the order given", () => {
    expect(ids(filterShortVideos(list))).toEqual([1, 2, 4]);
  });

  it("narrows by every tag picked, any case", () => {
    expect(ids(filterShortVideos(list, { tags: ["CAT"] }))).toEqual([1, 4]);
    expect(ids(filterShortVideos(list, { tags: ["Cat", "Funny"] }))).toEqual([1]);
    expect(ids(filterShortVideos(list, { tags: ["Dog"] }))).toEqual([]);
  });

  it("searches title, description and tags, every word", () => {
    expect(ids(filterShortVideos(list, { search: "pier" }))).toEqual([2]);
    expect(ids(filterShortVideos(list, { search: "img funny" }))).toEqual([1]);
    expect(ids(filterShortVideos(list, { search: "  " }))).toEqual([1, 2, 4]);
  });
});

describe("shortVideoTitle", () => {
  it("is the file name without its extension", () => {
    expect(shortVideoTitle("IMG_0001.mp4")).toBe("IMG_0001");
    expect(shortVideoTitle("beach day.final.MOV")).toBe("beach day.final");
  });

  it("is never blank and never longer than a title may be", () => {
    expect(shortVideoTitle(".mp4")).toBe(".mp4");
    expect(shortVideoTitle(`${"a".repeat(VIDEO_TITLE_MAX_LENGTH + 100)}.mp4`)).toHaveLength(VIDEO_TITLE_MAX_LENGTH);
  });
});

describe("shuffled", () => {
  it("returns a reordered copy holding the same items, leaving the input alone", () => {
    const input = [1, 2, 3, 4];
    // random() = 0 always swaps with the first slot: [1,2,3,4] -> [2,3,4,1].
    expect(shuffled(input, () => 0)).toEqual([2, 3, 4, 1]);
    expect(input).toEqual([1, 2, 3, 4]);
    expect([...shuffled(input)].sort()).toEqual([1, 2, 3, 4]);
  });
});

describe("shortVideoPlayQueue", () => {
  const a = short(1);
  const b = short(2);
  const paths = { 1: ["/v/a.mp4"], 2: ["/v/b-part1.mp4", "/v/b-part2.mp4"] };

  it("plays every part of every video in list order, flat", () => {
    expect(shortVideoPlayQueue([a, b], paths)).toEqual({
      paths: ["/v/a.mp4", "/v/b-part1.mp4", "/v/b-part2.mp4"],
      mode: "flat",
    });
  });

  it("shuffles by video, so a video's parts stay in order", () => {
    const queue = shortVideoPlayQueue([a, b], paths, { shuffle: true, random: () => 0 });
    expect(queue.paths).toEqual(["/v/b-part1.mp4", "/v/b-part2.mp4", "/v/a.mp4"]);
  });

  it("has no mode when the videos don't all play the same way, and nothing to play for none", () => {
    const vr = short(3, { isVr: true, parts: [{ originalFileName: "clip_180_sbs.mp4" }] });
    expect(shortVideoPlayQueue([a, vr], { ...paths, 3: ["/v/c.mp4"] }).mode).toBeUndefined();
    expect(shortVideoPlayQueue([], paths)).toEqual({ paths: [], mode: undefined });
  });
});
