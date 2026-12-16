// Actors on a video (migration 0205), against real SQLite built from the Video Library's
// own migrations — the repository's actor SQL and the migration's one-off backfill from
// the `.nfo` `Actor = …` description line. The use-case paths over the fake repository
// are in video-library.test.ts.

import path from "node:path";
import { readdirSync, readFileSync } from "node:fs";
import Database from "better-sqlite3";
import { beforeEach, describe, expect, it } from "vitest";
import { SqliteVideoLibraryRepository } from "./repository";
import { videoFilterSchema } from "./schema";
import type { VideoCreateData } from "./ports";

const MIGRATIONS_DIR = path.join(process.cwd(), "migrations");
const ACTORS_MIGRATION = "0205_video_library_actors.sql";
/**
 * The module's schema migrations, in order — not its seeds, which touch shared tables.
 * 0208 is the one whose name lacks "video_library", so it's named here.
 */
const VIDEO_MIGRATIONS = readdirSync(MIGRATIONS_DIR)
  .filter(
    (file) =>
      file.endsWith(".sql") &&
      (file.includes("video_library") || file === "0208_video_thumbnail_file.sql") &&
      !file.includes("seed"),
  )
  .sort();

function migrate(db: Database.Database, files: string[]) {
  for (const file of files) db.exec(readFileSync(path.join(MIGRATIONS_DIR, file), "utf8"));
}

let db: Database.Database;
let repo: SqliteVideoLibraryRepository;

function newVideo(title: string, actors: string[], extra: Partial<VideoCreateData> = {}) {
  return repo.createVideo({
    videoCode: "",
    title,
    description: "",
    durationSeconds: 0,
    isVr: false,
    language: "japanese",
    hasCaptions: false,
    categories: ["MISC"],
    tags: [],
    actors,
    files: [{ relativePath: `MISC/${title}.mp4`, originalFileName: `${title}.mp4`, fileSizeBytes: 1, durationSeconds: 0 }],
    createdBy: null,
    ...extra,
  });
}

beforeEach(() => {
  db = new Database(":memory:");
  migrate(db, VIDEO_MIGRATIONS);
  repo = new SqliteVideoLibraryRepository(db);
});

describe("actors in the repository", () => {
  it("keeps the typed order, and a new spelling joins the one already in use", () => {
    newVideo("First", ["Aoi Sora", "Ken"]);
    const second = newVideo("Second", ["ken", "Ann"]);
    expect(second.actors).toEqual(["Ken", "Ann"]);
    expect(repo.listActorNames()).toEqual([
      { name: "Ann", videoCount: 1 },
      { name: "Aoi Sora", videoCount: 1 },
      { name: "Ken", videoCount: 2 },
    ]);
  });

  it("replaces the list on an update, so a removed actor goes", () => {
    const video = newVideo("One", ["Ann", "Ken"]);
    const updated = repo.updateVideo(video.id, { ...video, actors: ["Mia", "Ann"] });
    expect(updated.actors).toEqual(["Mia", "Ann"]);
    expect(repo.listActorNames().map((entry) => entry.name)).toEqual(["Ann", "Mia"]);
  });

  it("filters by actor (ignoring case, every one named must match) and finds an actor by search", () => {
    const both = newVideo("Both", ["Ann", "Ken"]);
    const annOnly = newVideo("Ann only", ["Ann"]);
    newVideo("Nobody", []);
    const ids = (input: object) => repo.listVideos(videoFilterSchema.parse(input)).map((video) => video.id);
    expect(ids({ actors: ["ann"] }).sort()).toEqual([both.id, annOnly.id].sort());
    expect(ids({ actors: ["Ann", "Ken"] })).toEqual([both.id]);
    expect(ids({ actors: ["Nobody Here"] })).toEqual([]);
    expect(ids({ search: "ke" })).toEqual([both.id]);
  });

  it("keeps the actors, in order, through the bin and a restore, and drops them on a purge", () => {
    const video = newVideo("Binned", ["Ken", "Ann"]);
    const recycledId = repo.recycleVideo(video.id);
    expect(repo.listActorNames()).toEqual([]);
    expect(repo.restoreRecycledVideo(recycledId).actors).toEqual(["Ken", "Ann"]);

    const again = repo.recycleVideo(video.id);
    repo.deleteRecycledVideo(again);
    const left = db.prepare(`SELECT COUNT(*) AS n FROM vid_recycled_video_actors`).get() as { n: number };
    expect(left.n).toBe(0);
  });
});

describe("actor profiles (migration 0206)", () => {
  const png = { data: Buffer.from("headshot"), mimeType: "image/jpeg" };

  it("lists names on videos merged with profiles, the profile's spelling winning", () => {
    newVideo("One", ["aoi sora", "Ken"]);
    repo.saveActorProfile("Mia", "No video yet");
    repo.saveActorProfile("AOI SORA", "Lead");
    expect(repo.listActors().map(({ name, hasProfile, videoCount, description }) => ({ name, hasProfile, videoCount, description }))).toEqual([
      // The profile was saved under the spelling the videos already used.
      { name: "aoi sora", hasProfile: true, videoCount: 1, description: "Lead" },
      { name: "Ken", hasProfile: false, videoCount: 1, description: "" },
      { name: "Mia", hasProfile: true, videoCount: 0, description: "No video yet" },
    ]);
  });

  it("keeps the headshot out of the list, and deleting the profile leaves the videos' names", () => {
    newVideo("One", ["Ann"]);
    repo.setActorHeadshot("ann", png);
    expect(repo.getActor("ANN")).toMatchObject({ name: "Ann", hasHeadshot: true, hasProfile: true });
    expect(repo.getActorHeadshot("Ann")?.data.toString()).toBe("headshot");

    repo.deleteActorProfile("Ann");
    expect(repo.getActorHeadshot("Ann")).toBeUndefined();
    expect(repo.getActor("Ann")).toMatchObject({ hasProfile: false, videoCount: 1 });
  });

  it("renames on every video, the bin and the profile", () => {
    const live = newVideo("Live", ["Ken", "Ann"]);
    const binned = newVideo("Binned", ["Ann"]);
    repo.saveActorProfile("Ann", "Kept");
    const recycledId = repo.recycleVideo(binned.id);

    repo.renameActor("Ann", "Anna");
    expect(repo.getVideoById(live.id)?.actors).toEqual(["Ken", "Anna"]);
    expect(repo.getActor("Anna")).toMatchObject({ description: "Kept", videoCount: 1 });
    expect(repo.getActor("Ann")).toBeUndefined();
    expect(repo.restoreRecycledVideo(recycledId).actors).toEqual(["Anna"]);
  });

  it("merges onto an existing actor: one pairing per video, the target's profile kept, blanks filled", () => {
    const both = newVideo("Both", ["Ann", "Anna"]);
    const oldOnly = newVideo("Old only", ["Ann"]);
    repo.saveActorProfile("Ann", "From the old one");
    repo.setActorHeadshot("Ann", png);
    repo.saveActorProfile("Anna", "");

    repo.renameActor("Ann", "anna");
    expect(repo.getVideoById(both.id)?.actors).toEqual(["Anna"]);
    expect(repo.getVideoById(oldOnly.id)?.actors).toEqual(["Anna"]);
    expect(repo.listActors()).toHaveLength(1);
    expect(repo.getActor("Anna")).toMatchObject({ name: "Anna", description: "From the old one", hasHeadshot: true, videoCount: 2 });
  });

  it("re-spells when only the case changes", () => {
    const video = newVideo("One", ["aoi sora"]);
    repo.saveActorProfile("aoi sora", "x");
    repo.renameActor("aoi sora", "Aoi Sora");
    expect(repo.getVideoById(video.id)?.actors).toEqual(["Aoi Sora"]);
    expect(repo.listActors().map((actor) => actor.name)).toEqual(["Aoi Sora"]);
  });
});

describe("favourite performers (migration 0209)", () => {
  const favorites = () => repo.listActors().filter((actor) => actor.isFavorite).map((actor) => actor.name);

  it("hearts a name that only a video carries, ignoring case, without making a profile", () => {
    newVideo("One", ["Ken", "Ann"]);
    repo.setActorFavorite("KEN", true);
    repo.setActorFavorite("Ken", true); // twice is still one heart
    expect(favorites()).toEqual(["Ken"]);
    expect(repo.getActor("Ken")).toMatchObject({ hasProfile: false });
    expect(db.prepare(`SELECT name FROM vid_favorite_actors`).all()).toEqual([{ name: "Ken" }]);

    repo.setActorFavorite("ken", false);
    expect(favorites()).toEqual([]);
  });

  it("keeps the heart when the profile is deleted", () => {
    newVideo("One", ["Ann"]);
    repo.saveActorProfile("Ann", "Lead");
    repo.setActorFavorite("Ann", true);
    repo.deleteActorProfile("Ann");
    expect(repo.getActor("Ann")).toMatchObject({ hasProfile: false, isFavorite: true });
  });

  it("moves the heart on a rename and a re-spelling", () => {
    newVideo("One", ["aoi sora"]);
    repo.setActorFavorite("aoi sora", true);
    repo.renameActor("aoi sora", "Aoi Sora");
    expect(favorites()).toEqual(["Aoi Sora"]);
    repo.renameActor("Aoi Sora", "Sora Aoi");
    expect(favorites()).toEqual(["Sora Aoi"]);
  });

  it("keeps the heart on a merge when either side had one", () => {
    newVideo("Old", ["Ann"]);
    newVideo("Target", ["Anna"]);
    newVideo("Other", ["Ken"]);
    repo.setActorFavorite("Ann", true);
    repo.renameActor("Ann", "Anna");
    expect(favorites()).toEqual(["Anna"]);

    repo.setActorFavorite("Anna", true);
    repo.renameActor("Ken", "Anna"); // the target was already a favourite
    expect(favorites()).toEqual(["Anna"]);
    expect((db.prepare(`SELECT COUNT(*) AS n FROM vid_favorite_actors`).get() as { n: number }).n).toBe(1);
  });
});

describe("migration 0205's backfill", () => {
  beforeEach(() => {
    // Build the schema up to just before 0205, file videos the old way, then run 0205 and
    // everything after it (the repository now reads 0206's vid_actors too).
    db = new Database(":memory:");
    migrate(
      db,
      VIDEO_MIGRATIONS.filter((file) => file < ACTORS_MIGRATION),
    );
  });

  function insertVideo(description: string): number {
    const result = db.prepare(`INSERT INTO vid_videos (title, description) VALUES ('T', ?)`).run(description);
    return Number(result.lastInsertRowid);
  }

  it("copies an .nfo Actor line's names, in order, and leaves the description alone", () => {
    const nfo = insertVideo("Title = X\r\nGenre = Drama\r\nActor = Ann, Ken Ito ,  Mia\r\nPlot = later");
    const last = insertVideo("Title = Y\nActor = Solo");
    const none = insertVideo("Nothing about actors here");
    migrate(db, VIDEO_MIGRATIONS.filter((file) => file >= ACTORS_MIGRATION));
    repo = new SqliteVideoLibraryRepository(db);

    expect(repo.getVideoById(nfo)?.actors).toEqual(["Ann", "Ken Ito", "Mia"]);
    expect(repo.getVideoById(nfo)?.description).toContain("Actor = Ann, Ken Ito ,  Mia");
    expect(repo.getVideoById(last)?.actors).toEqual(["Solo"]);
    expect(repo.getVideoById(none)?.actors).toEqual([]);
  });

  it("skips a name the description cap cut short, a blank and a repeat", () => {
    const id = insertVideo("Actor = Ann, , ann, Ken, Mi…");
    migrate(db, VIDEO_MIGRATIONS.filter((file) => file >= ACTORS_MIGRATION));
    repo = new SqliteVideoLibraryRepository(db);
    expect(repo.getVideoById(id)?.actors).toEqual(["Ann", "Ken"]);
  });

  it("does not read an Actor that is not at the start of its own line", () => {
    const id = insertVideo("Plot = The Actor = nobody line");
    migrate(db, VIDEO_MIGRATIONS.filter((file) => file >= ACTORS_MIGRATION));
    repo = new SqliteVideoLibraryRepository(db);
    expect(repo.getVideoById(id)?.actors).toEqual([]);
  });

  it("backfills a binned video too, so a restore brings the actors back", () => {
    db.prepare(
      `INSERT INTO vid_recycled_videos (video_id, title, description, created_at, updated_at)
       VALUES (41, 'Binned', 'Actor = Ann, Ken', datetime('now'), datetime('now'))`,
    ).run();
    migrate(db, VIDEO_MIGRATIONS.filter((file) => file >= ACTORS_MIGRATION));
    repo = new SqliteVideoLibraryRepository(db);
    const recycledId = (db.prepare(`SELECT id FROM vid_recycled_videos`).get() as { id: number }).id;
    expect(repo.restoreRecycledVideo(recycledId).actors).toEqual(["Ann", "Ken"]);
  });
});
