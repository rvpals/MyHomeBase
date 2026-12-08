import { describe, expect, it } from "vitest";
import {
  bookmarksInGroup,
  createVideoBookmark,
  deleteVideoBookmark,
  groupBookmarks,
  listAllBookmarks,
  listVideoBookmarks,
  updateVideoBookmark,
} from "./bookmarks";
import { VIDEO_BOOKMARK_NOTE_MAX, videoFilterSchema } from "./schema";
import { FakeVideoLibraryRepository, INTAKE, fakeFiles } from "./test-fakes";
import { deleteVideo, fileVideoFromIntake, removeVideoPart, restoreRecycledVideos } from "./video-library";

async function setup() {
  const repo = new FakeVideoLibraryRepository();
  const files = fakeFiles();
  files.store.put(INTAKE, "a1.mp4");
  files.store.put(INTAKE, "a2.mp4");
  files.store.put(INTAKE, "b.mp4");
  const twoParts = await fileVideoFromIntake(
    repo,
    files,
    { intakeFileNames: ["a1.mp4", "a2.mp4"], title: "Two parts", categories: ["Drama", "Travel"], tags: ["Sea"] },
    null,
  );
  const onePart = await fileVideoFromIntake(
    repo,
    files,
    { intakeFileNames: ["b.mp4"], title: "One part", categories: ["Drama"] },
    null,
  );
  return { repo, files, twoParts, onePart };
}

describe("createVideoBookmark", () => {
  it("bookmarks a part and a time, with the part's file name and an optional note", async () => {
    const { repo, twoParts } = await setup();

    const entry = createVideoBookmark(repo, { videoId: twoParts.id, partIndex: 1, positionSeconds: 754.2, note: "  The bridge  " }, 7);

    expect(entry.partIndex).toBe(1);
    expect(entry.fileName).toBe("a2.mp4");
    expect(entry.bookmark).toMatchObject({ positionSeconds: 754.2, note: "The bridge", createdBy: 7 });
    expect(createVideoBookmark(repo, { videoId: twoParts.id, positionSeconds: 5 }, null).bookmark.note).toBe("");
  });

  it("refuses a missing video or part, a negative time and a long note", async () => {
    const { repo, onePart } = await setup();
    expect(() => createVideoBookmark(repo, { videoId: 999, positionSeconds: 1 }, null)).toThrow("no longer exists");
    expect(() => createVideoBookmark(repo, { videoId: onePart.id, partIndex: 1, positionSeconds: 1 }, null)).toThrow(
      "part",
    );
    expect(() => createVideoBookmark(repo, { videoId: onePart.id, positionSeconds: -1 }, null)).toThrow("before the start");
    expect(() =>
      createVideoBookmark(repo, { videoId: onePart.id, positionSeconds: 1, note: "x".repeat(VIDEO_BOOKMARK_NOTE_MAX + 1) }, null),
    ).toThrow("at most");
  });
});

describe("editing and deleting", () => {
  it("changes the note or the time alone, and deletes (twice is not an error)", async () => {
    const { repo, onePart } = await setup();
    const { bookmark } = createVideoBookmark(repo, { videoId: onePart.id, positionSeconds: 60, note: "Old" }, null);

    expect(updateVideoBookmark(repo, { id: bookmark.id, note: "New" })).toMatchObject({ note: "New", positionSeconds: 60 });
    expect(updateVideoBookmark(repo, { id: bookmark.id, positionSeconds: 90 })).toMatchObject({ note: "New", positionSeconds: 90 });
    expect(() => updateVideoBookmark(repo, { id: bookmark.id })).toThrow("Nothing to change.");

    deleteVideoBookmark(repo, bookmark.id);
    deleteVideoBookmark(repo, bookmark.id);
    expect(listVideoBookmarks(repo, onePart.id)).toEqual([]);
    expect(() => updateVideoBookmark(repo, { id: bookmark.id, note: "x" })).toThrow("no longer exists");
  });
});

describe("listing", () => {
  it("lists one video's bookmarks in play order: by part, then by time", async () => {
    const { repo, twoParts } = await setup();
    createVideoBookmark(repo, { videoId: twoParts.id, partIndex: 1, positionSeconds: 10 }, null);
    createVideoBookmark(repo, { videoId: twoParts.id, partIndex: 0, positionSeconds: 300 }, null);
    createVideoBookmark(repo, { videoId: twoParts.id, partIndex: 0, positionSeconds: 20 }, null);

    expect(listVideoBookmarks(repo, twoParts.id).map((entry) => [entry.partIndex, entry.bookmark.positionSeconds])).toEqual([
      [0, 20],
      [0, 300],
      [1, 10],
    ]);
  });

  it("groups by category (a video in two counts in both) and by tag, and drills into one", async () => {
    const { repo, twoParts, onePart } = await setup();
    createVideoBookmark(repo, { videoId: twoParts.id, positionSeconds: 1 }, null);
    createVideoBookmark(repo, { videoId: onePart.id, positionSeconds: 2 }, null);
    const entries = listAllBookmarks(repo);

    expect(groupBookmarks(entries, "category")).toEqual([
      { name: "Drama", count: 2 },
      { name: "Travel", count: 1 },
    ]);
    expect(groupBookmarks(entries, "tag")).toEqual([{ name: "Sea", count: 1 }]);
    expect(bookmarksInGroup(entries, "category", "travel").map((entry) => entry.video.id)).toEqual([twoParts.id]);
  });

  it("finds a video on Home by its bookmark's note", async () => {
    const { repo, onePart } = await setup();
    createVideoBookmark(repo, { videoId: onePart.id, positionSeconds: 2, note: "lighthouse scene" }, null);

    expect(repo.listVideos(videoFilterSchema.parse({ search: "lighthouse" })).map((video) => video.id)).toEqual([onePart.id]);
  });
});

describe("the bookmark lifecycle", () => {
  it("hides a binned video's bookmarks and brings them back on restore", async () => {
    const { repo, files, onePart } = await setup();
    createVideoBookmark(repo, { videoId: onePart.id, positionSeconds: 2 }, null);

    await deleteVideo(repo, files, { id: onePart.id });
    expect(listAllBookmarks(repo)).toEqual([]);

    restoreRecycledVideos(repo, [repo.listRecycledVideos()[0].id]);
    expect(listVideoBookmarks(repo, onePart.id)).toHaveLength(1);
  });

  it("deletes a removed part's bookmarks, and every bookmark on a permanent delete", async () => {
    const { repo, files, twoParts } = await setup();
    createVideoBookmark(repo, { videoId: twoParts.id, partIndex: 0, positionSeconds: 1 }, null);
    createVideoBookmark(repo, { videoId: twoParts.id, partIndex: 1, positionSeconds: 2 }, null);

    await removeVideoPart(repo, files, twoParts.files[1].id);
    expect(listVideoBookmarks(repo, twoParts.id).map((entry) => entry.bookmark.positionSeconds)).toEqual([1]);

    await deleteVideo(repo, files, { id: twoParts.id, deleteFile: true });
    expect(repo.bookmarks).toEqual([]);
  });
});
