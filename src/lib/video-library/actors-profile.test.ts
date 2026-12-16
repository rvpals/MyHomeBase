// The actor-profile use-cases (migration 0206) over the fake repository: what the
// Actors card and the CLI call. The SQL itself is tested in actors.test.ts.

import { describe, expect, it } from "vitest";
import {
  clearActorHeadshot,
  deleteActorProfile,
  getActorHeadshot,
  getActorWithVideos,
  listActors,
  renameActor,
  saveActor,
  setActorFavorite,
  setActorHeadshot,
} from "./actors";
import { VIDEO_ACTOR_DESCRIPTION_MAX, VIDEO_ACTOR_HEADSHOT_MAX_EDGE } from "./schema";
import { FakeVideoImageProcessor, FakeVideoLibraryRepository, INTAKE, PNG_BASE64, fakeFiles } from "./test-fakes";
import { fileVideoFromIntake } from "./video-library";

const png = { mimeType: "image/png" as const, base64Data: PNG_BASE64 };

async function setup() {
  const repo = new FakeVideoLibraryRepository();
  const files = fakeFiles();
  files.store.put(INTAKE, "a.mp4");
  files.store.put(INTAKE, "b.mp4");
  const a = await fileVideoFromIntake(repo, files, { intakeFileNames: ["a.mp4"], title: "A", actors: ["Ann", "Ken"] }, null);
  const b = await fileVideoFromIntake(repo, files, { intakeFileNames: ["b.mp4"], title: "B", actors: ["Ann"] }, null);
  return { repo, a, b };
}

describe("actor profiles", () => {
  it("adds an actor with no video, and saves a description on one that has videos", async () => {
    const { repo } = await setup();
    expect(saveActor(repo, { name: "  Mia   Lee ", description: " New " })).toMatchObject({
      name: "Mia Lee",
      description: "New",
      videoCount: 0,
      hasProfile: true,
    });
    expect(saveActor(repo, { name: "ann", description: "Lead" })).toMatchObject({ name: "Ann", videoCount: 2 });
    expect(listActors(repo).map((actor) => actor.name)).toEqual(["Ann", "Ken", "Mia Lee"]);
  });

  it("refuses a blank name and a description over the cap", async () => {
    const { repo } = await setup();
    expect(() => saveActor(repo, { name: "   " })).toThrow("Give the actor a name.");
    expect(() => saveActor(repo, { name: "Ann", description: "x".repeat(VIDEO_ACTOR_DESCRIPTION_MAX + 1) })).toThrow(
      "under 1,000",
    );
  });

  it("lists an actor's works, and refuses an actor nobody has", async () => {
    const { repo, a, b } = await setup();
    const { actor, videos } = getActorWithVideos(repo, "ANN");
    expect(actor.name).toBe("Ann");
    expect(videos.map((video) => video.id).sort()).toEqual([a.id, b.id].sort());
    expect(() => getActorWithVideos(repo, "Nobody")).toThrow('No actor named "Nobody".');
  });

  it("shrinks a headshot to 400px, serves it, and clears it", async () => {
    const { repo } = await setup();
    const processor = new FakeVideoImageProcessor();
    await setActorHeadshot(repo, processor, "Ken", png);
    expect(processor.calls).toEqual([VIDEO_ACTOR_HEADSHOT_MAX_EDGE]);
    expect(getActorHeadshot(repo, "Ken")?.mimeType).toBe("image/jpeg");
    expect(listActors(repo).find((actor) => actor.name === "Ken")).toMatchObject({ hasHeadshot: true, hasProfile: true });

    clearActorHeadshot(repo, "Ken");
    expect(getActorHeadshot(repo, "Ken")).toBeUndefined();
  });

  it("refuses a headshot for an unknown actor, or that is not a picture", async () => {
    const { repo } = await setup();
    const processor = new FakeVideoImageProcessor();
    await expect(setActorHeadshot(repo, processor, "Nobody", png)).rejects.toThrow("No actor named");
    await expect(
      setActorHeadshot(repo, processor, "Ken", { mimeType: "text/plain", base64Data: "aGk=" } as never),
    ).rejects.toThrow();
    expect(processor.calls).toEqual([]);
  });

  it("deletes the profile only: the videos keep the name", async () => {
    const { repo, a } = await setup();
    saveActor(repo, { name: "Ann", description: "Lead" });
    deleteActorProfile(repo, "Ann");
    expect(repo.getVideoById(a.id)?.actors).toEqual(["Ann", "Ken"]);
    expect(listActors(repo).find((actor) => actor.name === "Ann")).toMatchObject({ hasProfile: false, description: "" });
    expect(() => deleteActorProfile(repo, "Ann")).toThrow("has no profile");
  });

  it("renames everywhere, merging onto an existing actor", async () => {
    const { repo, a, b } = await setup();
    renameActor(repo, { from: "Ann", to: "Ken" });
    expect(repo.getVideoById(a.id)?.actors).toEqual(["Ken"]);
    expect(repo.getVideoById(b.id)?.actors).toEqual(["Ken"]);
    expect(listActors(repo)).toHaveLength(1);
    expect(() => renameActor(repo, { from: "Ken", to: "Ken" })).toThrow("already the actor's name");
    expect(() => renameActor(repo, { from: "Nobody", to: "X" })).toThrow("No actor named");
  });
});

describe("favourite performers (migration 0209)", () => {
  it("hearts and un-hearts a performer without creating a profile", async () => {
    const { repo } = await setup();
    expect(setActorFavorite(repo, { name: "ken", isFavorite: true })).toMatchObject({
      name: "Ken",
      isFavorite: true,
      hasProfile: false,
    });
    expect(listActors(repo).filter((actor) => actor.isFavorite).map((actor) => actor.name)).toEqual(["Ken"]);
    expect(setActorFavorite(repo, { name: "Ken", isFavorite: false }).isFavorite).toBe(false);
  });

  it("refuses an unknown performer and a blank name", async () => {
    const { repo } = await setup();
    expect(() => setActorFavorite(repo, { name: "Nobody", isFavorite: true })).toThrow('No actor named "Nobody".');
    expect(() => setActorFavorite(repo, { name: "  ", isFavorite: true })).toThrow("Give the actor a name.");
    expect(listActors(repo).some((actor) => actor.isFavorite)).toBe(false);
  });

  it("keeps the heart through Delete profile, and moves it on a rename", async () => {
    const { repo } = await setup();
    saveActor(repo, { name: "Ann", description: "Lead" });
    setActorFavorite(repo, { name: "Ann", isFavorite: true });
    deleteActorProfile(repo, "Ann");
    expect(listActors(repo).find((actor) => actor.name === "Ann")?.isFavorite).toBe(true);

    renameActor(repo, { from: "Ann", to: "Anna" });
    expect(listActors(repo).find((actor) => actor.name === "Anna")?.isFavorite).toBe(true);
  });
});
