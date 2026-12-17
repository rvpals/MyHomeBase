import { describe, expect, it } from "vitest";
import { filterVideosByCustomView, videoMatchesCustomView } from "./custom-view-filter";
import type { VideoPrefillFieldValue } from "./prefill";

const base = {
  categories: ["Drama", "VR"],
  tags: ["Studio X", "Beach"],
  language: "japanese" as const,
  isVr: true,
  hasCaptions: false,
  personalRating: 3,
};

const view = (fields: VideoPrefillFieldValue[]) => ({ fields });

describe("videoMatchesCustomView", () => {
  it("matches every video when the view names no matched field", () => {
    expect(videoMatchesCustomView(base, view([]))).toBe(true);
    expect(
      videoMatchesCustomView(base, view([{ field: "description", value: "x" }, { field: "personalNote", value: "y" }])),
    ).toBe(true);
  });

  it("needs every category and tag the view names, ignoring case", () => {
    expect(videoMatchesCustomView(base, view([{ field: "categories", value: "drama" }]))).toBe(true);
    expect(videoMatchesCustomView(base, view([{ field: "tags", value: "studio x, BEACH" }]))).toBe(true);
    expect(videoMatchesCustomView(base, view([{ field: "tags", value: "Studio X, Forest" }]))).toBe(false);
    expect(videoMatchesCustomView(base, view([{ field: "categories", value: "Comedy" }]))).toBe(false);
  });

  it("needs language and the two flags to be equal", () => {
    expect(videoMatchesCustomView(base, view([{ field: "language", value: "japanese" }]))).toBe(true);
    expect(videoMatchesCustomView(base, view([{ field: "language", value: "english" }]))).toBe(false);
    expect(videoMatchesCustomView(base, view([{ field: "isVr", value: "yes" }]))).toBe(true);
    expect(videoMatchesCustomView(base, view([{ field: "isVr", value: "no" }]))).toBe(false);
    expect(videoMatchesCustomView(base, view([{ field: "hasCaptions", value: "yes" }]))).toBe(false);
  });

  it("needs at least the view's rating", () => {
    expect(videoMatchesCustomView(base, view([{ field: "personalRating", value: "3" }]))).toBe(true);
    expect(videoMatchesCustomView(base, view([{ field: "personalRating", value: "2" }]))).toBe(true);
    expect(videoMatchesCustomView(base, view([{ field: "personalRating", value: "4" }]))).toBe(false);
  });
});

describe("filterVideosByCustomView", () => {
  it("keeps only the matching videos, in order", () => {
    const videos = [
      { ...base, id: 1 },
      { ...base, id: 2, isVr: false },
      { ...base, id: 3, personalRating: 5 },
    ];
    const kept = filterVideosByCustomView(videos, view([{ field: "isVr", value: "yes" }]));
    expect(kept.map((video) => video.id)).toEqual([1, 3]);
  });
});
