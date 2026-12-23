// Merging tags on the Meta Data screen (2026-12-10): the repository's one-transaction
// SQL against real SQLite built from the module's migrations, and the use-case's
// validation over the fake repository.

import path from "node:path";
import { readdirSync, readFileSync } from "node:fs";
import Database from "better-sqlite3";
import { beforeEach, describe, expect, it } from "vitest";
import { SqliteVideoLibraryRepository } from "./repository";
import { FakeVideoLibraryRepository } from "./test-fakes";
import { mergeTags, saveTag } from "./video-library";

const MIGRATIONS_DIR = path.join(process.cwd(), "migrations");
const VIDEO_MIGRATIONS = readdirSync(MIGRATIONS_DIR)
  .filter((file) => file.endsWith(".sql") && (file.includes("video_library") || file === "0208_video_thumbnail_file.sql") && !file.includes("seed"))
  .sort();

let db: Database.Database;
let repo: SqliteVideoLibraryRepository;

function newVideo(title: string, tags: string[]) {
  return repo.createVideo({
    videoCode: "",
    title,
    description: "",
    durationSeconds: 0,
    isVr: false,
    language: "japanese",
    hasCaptions: false,
    categories: ["MISC"],
    tags,
    actors: [],
    files: [{ relativePath: `MISC/${title}.mp4`, originalFileName: `${title}.mp4`, fileSizeBytes: 1, durationSeconds: 0 }],
    createdBy: null,
  });
}

const tagNames = () => repo.listTags().map((tag) => tag.name);

beforeEach(() => {
  db = new Database(":memory:");
  for (const file of VIDEO_MIGRATIONS) db.exec(readFileSync(path.join(MIGRATIONS_DIR, file), "utf8"));
  repo = new SqliteVideoLibraryRepository(db);
});

describe("mergeTags in the repository", () => {
  it("swaps the old tags for a new one on every video, then deletes the old tags", () => {
    const a = newVideo("A", ["Funny", "Sea"]);
    const b = newVideo("B", ["LOL"]);
    const both = newVideo("Both", ["Funny", "LOL"]);
    const other = newVideo("Other", ["Sea"]);

    expect(repo.mergeTags(["Funny", "LOL"], "Comedy")).toBe(3);

    expect(repo.getVideoById(a.id)?.tags.sort()).toEqual(["Comedy", "Sea"]);
    expect(repo.getVideoById(b.id)?.tags).toEqual(["Comedy"]);
    expect(repo.getVideoById(both.id)?.tags).toEqual(["Comedy"]);
    expect(repo.getVideoById(other.id)?.tags).toEqual(["Sea"]);
    expect(tagNames()).toEqual(["Comedy", "Sea"]);
  });

  it("keeps a selected tag that the new name matches, in its stored spelling", () => {
    const a = newVideo("A", ["Comedy"]);
    const b = newVideo("B", ["Funny"]);

    repo.mergeTags(["Comedy", "Funny"], "comedy");

    expect(repo.getVideoById(a.id)?.tags).toEqual(["Comedy"]);
    expect(repo.getVideoById(b.id)?.tags).toEqual(["Comedy"]);
    expect(tagNames()).toEqual(["Comedy"]);
  });

  it("merges into an existing tag that was not selected, keeping its description", () => {
    repo.upsertTag("Comedy", "Laughs");
    const a = newVideo("A", ["Comedy", "Funny"]);

    repo.mergeTags(["Funny", "LOL"], "COMEDY");

    expect(repo.getVideoById(a.id)?.tags).toEqual(["Comedy"]);
    expect(repo.listTags()).toMatchObject([{ name: "Comedy", description: "Laughs" }]);
  });

  it("retags recycled videos, so a restore brings the new tag back", () => {
    const binned = newVideo("Binned", ["Funny"]);
    const recycledId = repo.recycleVideo(binned.id);

    repo.mergeTags(["Funny", "LOL"], "Comedy");

    expect(repo.getRecycledVideo(recycledId)?.tags).toEqual(["Comedy"]);
  });

  it("swaps the old tags in saved combos", () => {
    const combo = repo.saveCombo({ name: "Laughs", description: "", categories: [], tags: ["Funny", "LOL", "Sea"] });
    repo.upsertTag("Funny", "");
    repo.upsertTag("LOL", "");

    repo.mergeTags(["Funny", "LOL"], "Comedy");

    expect(repo.getComboById(combo.id)?.tags).toEqual(["Comedy", "Sea"]);
  });
});

describe("mergeTags use-case", () => {
  it("returns the target's stored spelling and the number of videos retagged", () => {
    const fake = new FakeVideoLibraryRepository();
    saveTag(fake, { name: "Funny" });
    saveTag(fake, { name: "LOL" });
    expect(mergeTags(fake, { from: ["Funny", "LOL"], to: "Comedy" })).toEqual({ target: "Comedy", videosRetagged: 0 });
    expect(fake.listTags().map((tag) => tag.name)).toEqual(["Comedy"]);
  });

  it("refuses fewer than two tags, a blank target, and a tag that does not exist", () => {
    const fake = new FakeVideoLibraryRepository();
    saveTag(fake, { name: "Funny" });
    expect(() => mergeTags(fake, { from: ["Funny", "funny"], to: "Comedy" })).toThrow("Pick at least two tags");
    expect(() => mergeTags(fake, { from: ["Funny", "LOL"], to: "  " })).toThrow();
    expect(() => mergeTags(fake, { from: ["Funny", "LOL"], to: "Comedy" })).toThrow('No tag named "LOL".');
    expect(fake.listTags().map((tag) => tag.name)).toEqual(["Funny"]);
  });
});
