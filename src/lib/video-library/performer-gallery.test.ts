// The Performers screen's read, over the fake repository.

import { describe, expect, it } from "vitest";
import { getPerformerGallery } from "./performer-gallery";
import { FakeVideoLibraryRepository, INTAKE, fakeFiles } from "./test-fakes";
import { fileVideoFromIntake } from "./video-library";

async function setup() {
  const repo = new FakeVideoLibraryRepository();
  const files = fakeFiles();
  files.store.put(INTAKE, "a.mp4");
  files.store.put(INTAKE, "b.mp4");
  const a = await fileVideoFromIntake(repo, files, { intakeFileNames: ["a.mp4"], title: "A", actors: ["Ann"] }, null);
  const b = await fileVideoFromIntake(repo, files, { intakeFileNames: ["b.mp4"], title: "B", actors: ["Ann", "Ken"] }, null);
  return { repo, a, b };
}

function shot(videoId: number, sortOrder: number) {
  return { videoId, relativePath: `MISC/${videoId}-${sortOrder}.jpg`, width: 10, height: 10, byteSize: 1, sortOrder };
}

describe("getPerformerGallery", () => {
  it("returns the performer, their videos and each video's screenshots in slot order", async () => {
    const { repo, a, b } = await setup();
    repo.addScreenshot(shot(b.id, 3));
    repo.addScreenshot(shot(b.id, 1));

    const gallery = getPerformerGallery(repo, "ann");

    expect(gallery.performer.name).toBe("Ann");
    expect(gallery.videos.map((video) => video.id).sort()).toEqual([a.id, b.id].sort());
    expect(gallery.screenshots[a.id]).toEqual([]);
    expect(gallery.screenshots[b.id].map((s) => s.sortOrder)).toEqual([1, 3]);
  });

  it("only lists the named performer's videos", async () => {
    const { repo, b } = await setup();
    expect(getPerformerGallery(repo, "Ken").videos.map((video) => video.id)).toEqual([b.id]);
  });

  it("refuses a performer nobody has, and a blank name", async () => {
    const { repo } = await setup();
    expect(() => getPerformerGallery(repo, "Nobody")).toThrow('No actor named "Nobody".');
    expect(() => getPerformerGallery(repo, "   ")).toThrow();
  });
});
