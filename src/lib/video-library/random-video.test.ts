import { describe, expect, it } from "vitest";
import { pickRandomVideo, videosWithTags } from "./random-video";

const a = { id: 1, tags: ["Beach", "Summer"] };
const b = { id: 2, tags: ["beach"] };
const c = { id: 3, tags: ["Winter"] };
const all = [a, b, c];

describe("videosWithTags", () => {
  it("keeps every video when no tags are given", () => {
    expect(videosWithTags(all)).toEqual(all);
    expect(videosWithTags(all, ["", "  "])).toEqual(all);
  });

  it("matches tags in any case", () => {
    expect(videosWithTags(all, ["BEACH"])).toEqual([a, b]);
  });

  it("narrows with each tag: two tags mean both", () => {
    expect(videosWithTags(all, ["beach", "summer"])).toEqual([a]);
  });

  it("returns nothing when no video has all the tags", () => {
    expect(videosWithTags(all, ["Beach", "Winter"])).toEqual([]);
  });
});

describe("pickRandomVideo", () => {
  it("draws from the matching videos by the random number", () => {
    expect(pickRandomVideo(all, {}, () => 0)).toBe(a);
    expect(pickRandomVideo(all, {}, () => 0.999999)).toBe(c);
    expect(pickRandomVideo(all, { tags: ["beach"] }, () => 0.6)).toBe(b);
  });

  it("returns undefined when nothing matches or the list is empty", () => {
    expect(pickRandomVideo(all, { tags: ["Snow"] })).toBeUndefined();
    expect(pickRandomVideo([], {})).toBeUndefined();
  });

  it("skips the excluded video when another matches", () => {
    expect(pickRandomVideo(all, { tags: ["beach"], excludeId: 1 }, () => 0)).toBe(b);
  });

  it("picks the excluded video again when it is the only match", () => {
    expect(pickRandomVideo(all, { tags: ["winter"], excludeId: 3 })).toBe(c);
  });

  it("stays in range for an out-of-range random number", () => {
    expect(pickRandomVideo(all, {}, () => 1)).toBe(c);
    expect(pickRandomVideo(all, {}, () => -1)).toBe(a);
  });
});
