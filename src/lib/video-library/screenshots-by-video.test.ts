// Home's CoverFlow screenshots, over the fake repository.

import { describe, expect, it } from "vitest";
import { screenshotsByVideo } from "./screenshots-by-video";
import { FakeVideoLibraryRepository, INTAKE, fakeFiles } from "./test-fakes";
import { fileVideoFromIntake } from "./video-library";

async function setup() {
  const repo = new FakeVideoLibraryRepository();
  const files = fakeFiles();
  files.store.put(INTAKE, "a.mp4");
  files.store.put(INTAKE, "b.mp4");
  files.store.put(INTAKE, "c.mp4");
  const a = await fileVideoFromIntake(repo, files, { intakeFileNames: ["a.mp4"], title: "A" }, null);
  const b = await fileVideoFromIntake(repo, files, { intakeFileNames: ["b.mp4"], title: "B" }, null);
  const c = await fileVideoFromIntake(repo, files, { intakeFileNames: ["c.mp4"], title: "C" }, null);
  return { repo, a, b, c };
}

function shot(videoId: number, sortOrder: number) {
  return { videoId, relativePath: `MISC/${videoId}-${sortOrder}.jpg`, width: 10, height: 10, byteSize: 1, sortOrder };
}

describe("screenshotsByVideo", () => {
  it("groups each listed video's screenshots in slot order, [] for none", async () => {
    const { repo, a, b } = await setup();
    repo.addScreenshot(shot(b.id, 3));
    repo.addScreenshot(shot(b.id, 1));
    repo.addScreenshot(shot(b.id, 2));

    const result = screenshotsByVideo(repo, [a, b]);

    expect(result[a.id]).toEqual([]);
    expect(result[b.id].map((s) => s.sortOrder)).toEqual([1, 2, 3]);
  });

  it("leaves out videos that are not in the list", async () => {
    const { repo, a, c } = await setup();
    repo.addScreenshot(shot(c.id, 1));

    const result = screenshotsByVideo(repo, [a]);

    expect(Object.keys(result).map(Number)).toEqual([a.id]);
    expect(result[c.id]).toBeUndefined();
  });

  it("returns an empty map for an empty list", async () => {
    const { repo, a } = await setup();
    repo.addScreenshot(shot(a.id, 1));
    expect(screenshotsByVideo(repo, [])).toEqual({});
  });
});
