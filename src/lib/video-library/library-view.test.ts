// Library View's shelves and floor plan: pure functions over fixture videos.

import { describe, expect, it } from "vitest";
import {
  bookcaseCount,
  bookcaseItems,
  buildLibraryView,
  CARDS_PER_BOOKCASE,
  compareForBook,
  libraryCodeShelf,
  shelfRange,
  shelfRangeText,
} from "./library-view";
import { FACES_PER_ROW } from "./library-floor-plan";
import { testVideo } from "./test-videos";
import type { VideoActor, VideoTaxonomyItem } from "./types";

function performer(name: string, overrides: Partial<VideoActor> = {}): VideoActor {
  return {
    name,
    description: "",
    hasHeadshot: false,
    hasProfile: true,
    videoCount: 0,
    updatedAt: "2026-12-01",
    isFavorite: false,
    ...overrides,
  };
}

function category(name: string, hasIcon = false): VideoTaxonomyItem {
  return { name, description: "", hasIcon, createdAt: "", updatedAt: "2026-12-02" };
}

describe("buildLibraryView", () => {
  it("builds the three rooms in walking order, even when the library is empty", () => {
    const view = buildLibraryView([], [], []);
    expect(view.rooms.map((room) => room.name)).toEqual(["Performers", "Category", "Video ID"]);
    expect(view.rooms.every((room) => room.items.length === 0)).toBe(true);
    expect(view.plan.rooms).toHaveLength(3);
    expect(view.rooms.every((room) => room.faceRanges.every((range) => range === undefined))).toBe(true);
  });

  it("shelves only performers a video names, favourites first then A–Z", () => {
    const videos = [
      testVideo(1, { actors: ["Bea", "Cai"] }),
      testVideo(2, { actors: ["Abe"] }),
      testVideo(3, { actors: ["Cai"] }),
    ];
    const performers = [
      performer("Abe"),
      performer("Bea"),
      performer("Cai", { isFavorite: true, hasHeadshot: true }),
      performer("Nobody"),
    ];
    const [room] = buildLibraryView(videos, performers, []).rooms;

    expect(room.items.map((item) => item.key)).toEqual(["Cai", "Abe", "Bea"]);
    expect(room.items[0]).toMatchObject({ isFavorite: true, videoIds: [1, 3] });
    expect(room.items[0].picture).toEqual({ kind: "headshot", performer: performers[2] });
  });

  it("falls back to the first thumbnail in the book, then to no picture", () => {
    const videos = [
      testVideo(1, { actors: ["Abe"], videoCode: "AAA-1" }),
      testVideo(2, { actors: ["Abe"], videoCode: "AAA-2", hasThumbnail: true, updatedAt: "u2" }),
      testVideo(3, { actors: ["Bea"] }),
    ];
    const [room] = buildLibraryView(videos, [], []).rooms;
    expect(room.items[0].picture).toEqual({ kind: "cover", videoId: 2, updatedAt: "u2" });
    expect(room.items[1].picture).toEqual({ kind: "none" });
  });

  it("puts a video in every category it names, with the category's icon when it has one", () => {
    const videos = [testVideo(1, { categories: ["Drama", "Comedy"] }), testVideo(2, { categories: ["Drama"] })];
    const rooms = buildLibraryView(videos, [], [category("Drama", true), category("Comedy")]).rooms;
    const categories = rooms[1].items;

    expect(categories.map((item) => [item.key, item.videoIds])).toEqual([
      ["Comedy", [1]],
      ["Drama", [1, 2]],
    ]);
    expect(categories[1].picture.kind).toBe("icon");
    expect(categories[0].picture.kind).toBe("none");
  });

  it("shelves the Video ID room by prefix, MISC last for videos without a clear one", () => {
    const videos = [
      testVideo(1, { videoCode: "NISS-10" }),
      testVideo(2, { videoCode: "NISS-2" }),
      testVideo(3, { videoCode: "" }),
      testVideo(4, { videoCode: "ABP-073" }),
      testVideo(5, { videoCode: "ZZZ123" }),
    ];
    const codes = buildLibraryView(videos, [], []).rooms[2].items;

    expect(codes.map((item) => [item.key, item.videoIds])).toEqual([
      ["ABP", [4]],
      ["NISS", [2, 1]],
      ["MISC", [5, 3]],
    ]);
  });

  it("files a video once under a name it repeats, and ignores blank names", () => {
    const videos = [testVideo(1, { actors: ["Abe", " Abe ", ""] })];
    const [room] = buildLibraryView(videos, [], []).rooms;
    expect(room.items).toHaveLength(1);
    expect(room.items[0].videoIds).toEqual([1]);
  });

  it("stands one bookcase per shelf-load of cards, and hands each its own cards", () => {
    const count = CARDS_PER_BOOKCASE + 3;
    const videos = Array.from({ length: count }, (_, index) =>
      testVideo(index + 1, { actors: [`Performer ${String(index).padStart(2, "0")}`] }),
    );
    const view = buildLibraryView(videos, [], []);
    const room = view.rooms[0];

    // One row of stacks holds the two faces' worth; the rest of the row stands empty.
    expect(view.plan.rooms[0].faces).toHaveLength(FACES_PER_ROW);
    expect(bookcaseItems(room, 0)).toHaveLength(CARDS_PER_BOOKCASE);
    expect(bookcaseItems(room, 1).map((item) => item.key)).toEqual(room.items.slice(CARDS_PER_BOOKCASE).map((item) => item.key));
    expect(bookcaseItems(room, 2)).toEqual([]);
  });

  it("labels each face and each stack with its first and last card, empty ones with none", () => {
    const names = Array.from({ length: CARDS_PER_BOOKCASE + 2 }, (_, index) => `Name ${String(index).padStart(2, "0")}`);
    const videos = names.map((name, index) => testVideo(index + 1, { actors: [name] }));
    const room = buildLibraryView(videos, [], []).rooms[0];

    expect(room.faceRanges[0]).toEqual({ first: "Name 00", last: `Name ${CARDS_PER_BOOKCASE - 1}` });
    expect(room.faceRanges[1]).toEqual({ first: `Name ${CARDS_PER_BOOKCASE}`, last: `Name ${CARDS_PER_BOOKCASE + 1}` });
    expect(room.faceRanges[2]).toBeUndefined();
    // The west stack holds both faces in use; the east stack stands empty.
    expect(room.stackRanges).toEqual([{ first: "Name 00", last: `Name ${CARDS_PER_BOOKCASE + 1}` }, undefined]);
  });
});

describe("helpers", () => {
  it("bookcaseCount rounds up and is 0 for nothing", () => {
    expect(bookcaseCount(0)).toBe(0);
    expect(bookcaseCount(1)).toBe(1);
    expect(bookcaseCount(CARDS_PER_BOOKCASE)).toBe(1);
    expect(bookcaseCount(CARDS_PER_BOOKCASE + 1)).toBe(2);
  });

  it("compareForBook reads code numbers as numbers and puts code-less videos last", () => {
    const sorted = [
      testVideo(1, { videoCode: "", title: "b" }),
      testVideo(2, { videoCode: "X-10" }),
      testVideo(3, { videoCode: "", title: "a" }),
      testVideo(4, { videoCode: "X-9" }),
    ].sort(compareForBook);
    expect(sorted.map((video) => video.id)).toEqual([4, 2, 3, 1]);
  });

  it("libraryCodeShelf upper-cases the prefix and falls back to MISC", () => {
    expect(libraryCodeShelf("niss-001")).toBe("NISS");
    expect(libraryCodeShelf("1234-56")).toBe("MISC");
    expect(libraryCodeShelf("")).toBe("MISC");
  });

  it("shelfRange and shelfRangeText give full first and last names, one name for one card", () => {
    const item = (label: string) => ({ key: label, label, videoIds: [1], picture: { kind: "none" as const }, isFavorite: false });
    expect(shelfRange([])).toBeUndefined();
    expect(shelfRangeText(shelfRange([item("Wakaba Onoue"), item("Waki"), item("Wakui Yuki")])!)).toBe(
      "Wakaba Onoue – Wakui Yuki",
    );
    expect(shelfRangeText(shelfRange([item("Solo")])!)).toBe("Solo");
  });
});
