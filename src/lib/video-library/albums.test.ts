import { describe, expect, it } from "vitest";
import {
  addVideosToAlbum,
  deleteVideoAlbum,
  getVideoAlbum,
  listVideoAlbums,
  removeVideosFromAlbum,
  reorderAlbumVideos,
  saveVideoAlbum,
  sharedPlayMode,
} from "./albums";
import { deleteVideo, fileVideoFromIntake, restoreRecycledVideos } from "./video-library";
import { FakeVideoLibraryRepository, INTAKE, fakeFiles } from "./test-fakes";
import { testVideo } from "./test-videos";

async function setupWithVideos(count: number) {
  const repo = new FakeVideoLibraryRepository();
  const files = fakeFiles();
  const ids: number[] = [];
  for (let n = 1; n <= count; n += 1) {
    files.store.put(INTAKE, `v${n}.mp4`);
    ids.push((await fileVideoFromIntake(repo, files, { intakeFileNames: [`v${n}.mp4`], title: `Video ${n}` }, null)).id);
  }
  return { repo, files, ids };
}

describe("albums", () => {
  it("creates an album, refuses a clashing name, and renames", async () => {
    const { repo } = await setupWithVideos(0);
    const album = saveVideoAlbum(repo, { name: "Beach" });
    expect(() => saveVideoAlbum(repo, { name: "beach" })).toThrow("already exists");
    expect(saveVideoAlbum(repo, { id: album.id, name: "BEACH", description: "Summer" }).name).toBe("BEACH");
  });

  it("adds videos in order, ignoring ones already in it, and lists them with a count", async () => {
    const { repo, ids } = await setupWithVideos(3);
    const album = saveVideoAlbum(repo, { name: "Mix" });
    expect(addVideosToAlbum(repo, { albumId: album.id, videoIds: [ids[2], ids[0]] }).added).toBe(2);
    expect(addVideosToAlbum(repo, { albumId: album.id, videoIds: [ids[0], ids[1]] }).added).toBe(1);
    expect(getVideoAlbum(repo, album.id)!.videos.map((video) => video.id)).toEqual([ids[2], ids[0], ids[1]]);
    expect(listVideoAlbums(repo)[0].videoCount).toBe(3);
  });

  it("refuses a video or an album that no longer exists", async () => {
    const { repo, ids } = await setupWithVideos(1);
    const album = saveVideoAlbum(repo, { name: "A" });
    expect(() => addVideosToAlbum(repo, { albumId: album.id, videoIds: [999] })).toThrow("no longer exist");
    expect(() => addVideosToAlbum(repo, { albumId: 999, videoIds: [ids[0]] })).toThrow("no longer exists");
  });

  it("reorders and removes, and refuses an order that is not every video once", async () => {
    const { repo, ids } = await setupWithVideos(3);
    const album = saveVideoAlbum(repo, { name: "A" });
    addVideosToAlbum(repo, { albumId: album.id, videoIds: ids });
    reorderAlbumVideos(repo, { albumId: album.id, videoIds: [ids[2], ids[1], ids[0]] });
    expect(getVideoAlbum(repo, album.id)!.videos.map((video) => video.id)).toEqual([ids[2], ids[1], ids[0]]);
    expect(() => reorderAlbumVideos(repo, { albumId: album.id, videoIds: [ids[0]] })).toThrow("changed");
    removeVideosFromAlbum(repo, { albumId: album.id, videoIds: [ids[1]] });
    expect(getVideoAlbum(repo, album.id)!.videos.map((video) => video.id)).toEqual([ids[2], ids[0]]);
  });

  it("hides a binned video, brings it back on restore, and forgets it when deleted for good", async () => {
    const { repo, files, ids } = await setupWithVideos(2);
    const album = saveVideoAlbum(repo, { name: "A" });
    addVideosToAlbum(repo, { albumId: album.id, videoIds: ids });
    await deleteVideo(repo, files, { id: ids[0] });
    expect(getVideoAlbum(repo, album.id)!.videos.map((video) => video.id)).toEqual([ids[1]]);
    restoreRecycledVideos(repo, [repo.listRecycledVideos()[0].id]);
    expect(getVideoAlbum(repo, album.id)!.videos.map((video) => video.id)).toEqual([ids[0], ids[1]]);
    await deleteVideo(repo, files, { id: ids[0], deleteFile: true });
    expect(repo.albumIdsContaining(ids[0])).toEqual([]);
  });

  it("deletes an album without touching its videos", async () => {
    const { repo, ids } = await setupWithVideos(1);
    const album = saveVideoAlbum(repo, { name: "A" });
    addVideosToAlbum(repo, { albumId: album.id, videoIds: ids });
    deleteVideoAlbum(repo, album.id);
    expect(listVideoAlbums(repo)).toEqual([]);
    expect(repo.getVideoById(ids[0])).toBeDefined();
  });
});

describe("sharedPlayMode", () => {
  it("is flat for all-flat, the layout for all-same VR, and nothing for a mix", () => {
    const flat = testVideo(1);
    const vr180 = testVideo(2, { isVr: true, parts: [{ originalFileName: "a_180_LR.mp4" }] });
    const vr180b = testVideo(3, { isVr: true, parts: [{ originalFileName: "b_180_LR.mp4" }] });
    const vr360 = testVideo(4, { isVr: true, parts: [{ originalFileName: "c_360_TB.mp4" }] });
    expect(sharedPlayMode([flat, testVideo(5)])).toBe("flat");
    expect(sharedPlayMode([vr180, vr180b])).toBe("sbs-180");
    expect(sharedPlayMode([vr180, vr360])).toBeUndefined();
    expect(sharedPlayMode([flat, vr180])).toBeUndefined();
    expect(sharedPlayMode([])).toBeUndefined();
  });

  it("offers no Play album when any video is an AVI, which no browser plays", () => {
    const avi = testVideo(6, { parts: [{ relativePath: "Home/MISC/holiday.avi", originalFileName: "holiday.avi" }] });
    expect(sharedPlayMode([testVideo(1), avi])).toBeUndefined();
  });
});
