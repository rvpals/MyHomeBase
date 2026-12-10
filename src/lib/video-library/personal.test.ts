import { describe, expect, it } from "vitest";
import { setVideoPersonal } from "./personal";
import { VIDEO_PERSONAL_NOTE_MAX, videoFilterSchema } from "./schema";
import { FakeVideoLibraryRepository, INTAKE, fakeFiles } from "./test-fakes";
import { deleteVideo, fileVideoFromIntake, restoreRecycledVideos } from "./video-library";

async function setupWithVideo() {
  const repo = new FakeVideoLibraryRepository();
  const files = fakeFiles();
  files.store.put(INTAKE, "v1.mp4");
  const video = await fileVideoFromIntake(repo, files, { intakeFileNames: ["v1.mp4"], title: "Video 1" }, null);
  return { repo, files, video };
}

describe("setVideoPersonal", () => {
  it("starts unrated with no note, then sets the rating and the note", async () => {
    const { repo, video } = await setupWithVideo();
    expect(video.personalRating).toBe(0);
    expect(video.personalNote).toBe("");

    expect(setVideoPersonal(repo, { videoId: video.id, rating: 4 }).personalRating).toBe(4);
    const noted = setVideoPersonal(repo, { videoId: video.id, note: "  Watch the ending again  " });
    expect(noted.personalNote).toBe("Watch the ending again");
    // The note's save kept the rating, and vice versa.
    expect(noted.personalRating).toBe(4);
    expect(setVideoPersonal(repo, { videoId: video.id, rating: 0 }).personalNote).toBe("Watch the ending again");
  });

  it("clears the rating with 0 and the note with a blank", async () => {
    const { repo, video } = await setupWithVideo();
    setVideoPersonal(repo, { videoId: video.id, rating: 5, note: "Great" });

    const cleared = setVideoPersonal(repo, { videoId: video.id, rating: 0, note: "   " });
    expect(cleared.personalRating).toBe(0);
    expect(cleared.personalNote).toBe("");
  });

  it("keeps both through the recycle bin and a restore", async () => {
    const { repo, files, video } = await setupWithVideo();
    setVideoPersonal(repo, { videoId: video.id, rating: 3, note: "Keep" });

    await deleteVideo(repo, files, { id: video.id });
    restoreRecycledVideos(repo, [repo.listRecycledVideos()[0].id]);

    expect(repo.getVideoById(video.id)).toMatchObject({ personalRating: 3, personalNote: "Keep" });
  });

  it("refuses a rating outside 0–5, a long note, an empty change and a missing video", async () => {
    const { repo, video } = await setupWithVideo();
    expect(() => setVideoPersonal(repo, { videoId: video.id, rating: 6 })).toThrow("0 to 5 stars");
    expect(() => setVideoPersonal(repo, { videoId: video.id, rating: 2.5 })).toThrow();
    expect(() => setVideoPersonal(repo, { videoId: video.id, note: "x".repeat(VIDEO_PERSONAL_NOTE_MAX + 1) })).toThrow(
      "at most",
    );
    expect(() => setVideoPersonal(repo, { videoId: video.id })).toThrow("Nothing to change.");
    expect(() => setVideoPersonal(repo, { videoId: 999, rating: 1 })).toThrow("no longer exists");
  });
});

describe("filing with a personal rating and note", () => {
  it("stores the rating and the trimmed note with the new video", async () => {
    const repo = new FakeVideoLibraryRepository();
    const files = fakeFiles();
    files.store.put(INTAKE, "v1.mp4");
    const video = await fileVideoFromIntake(
      repo,
      files,
      { intakeFileNames: ["v1.mp4"], title: "Video 1", personalRating: 5, personalNote: "  Loved it  " },
      null,
    );
    expect(repo.getVideoById(video.id)).toMatchObject({ personalRating: 5, personalNote: "Loved it" });
  });

  it("refuses a bad rating or an over-long note before any file moves", async () => {
    const repo = new FakeVideoLibraryRepository();
    const files = fakeFiles();
    files.store.put(INTAKE, "v1.mp4");
    await expect(
      fileVideoFromIntake(repo, files, { intakeFileNames: ["v1.mp4"], title: "V", personalRating: 6 }, null),
    ).rejects.toThrow("0 to 5 stars");
    await expect(
      fileVideoFromIntake(
        repo,
        files,
        { intakeFileNames: ["v1.mp4"], title: "V", personalNote: "x".repeat(VIDEO_PERSONAL_NOTE_MAX + 1) },
        null,
      ),
    ).rejects.toThrow("at most");
    expect(await files.store.statFile(INTAKE, "v1.mp4")).toBeDefined();
    expect(repo.listVideos(videoFilterSchema.parse({}))).toEqual([]);
  });
});
