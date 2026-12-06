import { describe, expect, it } from "vitest";
import { listFavoriteVideos, setFavoriteVideoNote, setVideosFavorite } from "./favorites";
import { deleteVideo, fileVideoFromIntake, restoreRecycledVideos } from "./video-library";
import { FakeVideoLibraryRepository, INTAKE, fakeFiles } from "./test-fakes";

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

describe("favourites", () => {
  it("stars videos, lists them newest first, and marks them on the video", async () => {
    const { repo, ids } = await setupWithVideos(2);
    setVideosFavorite(repo, { videoIds: [ids[0]], isFavorite: true });
    setVideosFavorite(repo, { videoIds: [ids[1]], isFavorite: true });
    expect(listFavoriteVideos(repo).map((entry) => entry.video.id)).toEqual([ids[1], ids[0]]);
    expect(repo.getVideoById(ids[0])!.isFavorite).toBe(true);
  });

  it("keeps the note when starred again, and un-starring twice is not an error", async () => {
    const { repo, ids } = await setupWithVideos(1);
    setVideosFavorite(repo, { videoIds: ids, isFavorite: true });
    setFavoriteVideoNote(repo, { videoId: ids[0], note: " Best one " });
    setVideosFavorite(repo, { videoIds: ids, isFavorite: true });
    expect(listFavoriteVideos(repo)[0].note).toBe("Best one");
    setVideosFavorite(repo, { videoIds: ids, isFavorite: false });
    setVideosFavorite(repo, { videoIds: ids, isFavorite: false });
    expect(listFavoriteVideos(repo)).toEqual([]);
  });

  it("refuses a note on a video that is not a favourite, and starring a missing video", async () => {
    const { repo, ids } = await setupWithVideos(1);
    expect(() => setFavoriteVideoNote(repo, { videoId: ids[0], note: "x" })).toThrow("not on the favourites list");
    expect(() => setVideosFavorite(repo, { videoIds: [999], isFavorite: true })).toThrow("no longer exist");
  });

  it("hides a binned favourite, restores it, and forgets it when deleted for good", async () => {
    const { repo, files, ids } = await setupWithVideos(1);
    setVideosFavorite(repo, { videoIds: ids, isFavorite: true });
    await deleteVideo(repo, files, { id: ids[0] });
    expect(listFavoriteVideos(repo)).toEqual([]);
    restoreRecycledVideos(repo, [repo.listRecycledVideos()[0].id]);
    expect(listFavoriteVideos(repo)).toHaveLength(1);
    await deleteVideo(repo, files, { id: ids[0], deleteFile: true });
    expect(repo.favorites.size).toBe(0);
  });
});
