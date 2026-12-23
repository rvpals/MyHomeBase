// Renaming one category or tag on the Meta Data screen (2026-12-23): the repository's
// one-transaction SQL against real SQLite built from the module's migrations, and the
// use-case's validation over the fake repository. Also: a tag merge now rewrites the
// intake tag rules' targets, as a rename does.

import path from "node:path";
import { readdirSync, readFileSync } from "node:fs";
import Database from "better-sqlite3";
import { beforeEach, describe, expect, it } from "vitest";
import { SqliteVideoLibraryRepository } from "./repository";
import { FakeVideoLibraryRepository } from "./test-fakes";
import { renameCategory, renameTag, saveCategory, saveTag } from "./video-library";

const MIGRATIONS_DIR = path.join(process.cwd(), "migrations");
const VIDEO_MIGRATIONS = readdirSync(MIGRATIONS_DIR)
  .filter((file) => file.endsWith(".sql") && (file.includes("video_library") || file === "0208_video_thumbnail_file.sql") && !file.includes("seed"))
  .sort();

let db: Database.Database;
let repo: SqliteVideoLibraryRepository;

function newVideo(title: string, tags: string[], categories: string[] = ["MISC"]) {
  return repo.createVideo({
    videoCode: "",
    title,
    description: "",
    durationSeconds: 0,
    isVr: false,
    language: "japanese",
    hasCaptions: false,
    categories,
    tags,
    actors: [],
    files: [{ relativePath: `MISC/${title}.mp4`, originalFileName: `${title}.mp4`, fileSizeBytes: 1, durationSeconds: 0 }],
    createdBy: null,
  });
}

const tagNames = () => repo.listTags().map((tag) => tag.name);
const ICON = { data: Buffer.from([1, 2, 3]), mimeType: "image/png" };

beforeEach(() => {
  db = new Database(":memory:");
  for (const file of VIDEO_MIGRATIONS) db.exec(readFileSync(path.join(MIGRATIONS_DIR, file), "utf8"));
  repo = new SqliteVideoLibraryRepository(db);
});

describe("renameTaxonomy in the repository", () => {
  it("renames a tag on every video, keeping its description and icon", () => {
    repo.upsertTag("Beahc", "Sand");
    repo.setTagIcon("Beahc", ICON);
    const a = newVideo("A", ["Beahc", "Sea"]);
    const b = newVideo("B", ["Sea"]);

    expect(repo.renameTaxonomy("tag", "Beahc", "Beach")).toBe(1);

    expect(repo.getVideoById(a.id)?.tags).toEqual(["Beach", "Sea"]);
    expect(repo.getVideoById(b.id)?.tags).toEqual(["Sea"]);
    expect(tagNames()).toEqual(["Beach", "Sea"]);
    expect(repo.listTags()[0]).toMatchObject({ description: "Sand", hasIcon: true });
  });

  it("re-spells on a case-only change", () => {
    const a = newVideo("A", ["beach"]);
    repo.renameTaxonomy("tag", "beach", "Beach");
    expect(repo.getVideoById(a.id)?.tags).toEqual(["Beach"]);
    expect(tagNames()).toEqual(["Beach"]);
  });

  it("merges onto an existing tag: one pairing per video, the target's description kept, blanks filled", () => {
    repo.upsertTag("Beach", "");
    repo.upsertTag("Beahc", "Sand");
    repo.setTagIcon("Beahc", ICON);
    repo.upsertTag("Beach", "Kept");
    const both = newVideo("Both", ["Beach", "Beahc"]);
    const old = newVideo("Old", ["Beahc"]);

    expect(repo.renameTaxonomy("tag", "Beahc", "BEACH")).toBe(2);

    expect(repo.getVideoById(both.id)?.tags).toEqual(["Beach"]);
    expect(repo.getVideoById(old.id)?.tags).toEqual(["Beach"]);
    expect(repo.listTags()).toMatchObject([{ name: "Beach", description: "Kept", hasIcon: true }]);
  });

  it("renames on recycled videos, in combos and in intake tag rule targets", () => {
    const binned = newVideo("Binned", ["Beahc"]);
    const recycledId = repo.recycleVideo(binned.id);
    const combo = repo.saveCombo({ name: "Holiday", description: "", categories: [], tags: ["Beahc", "Sea"] });
    const rule = repo.saveIntakeTagRule({ inputTag: "plage", skip: false, targetTags: ["Beahc", "Sea"] });

    repo.renameTaxonomy("tag", "Beahc", "Beach");

    expect(repo.getRecycledVideo(recycledId)?.tags).toEqual(["Beach"]);
    expect(repo.getComboById(combo.id)?.tags).toEqual(["Beach", "Sea"]);
    expect(repo.getIntakeTagRuleById(rule.id)?.targetTags).toEqual(["Beach", "Sea"]);
  });

  it("renames a category on videos and combos, leaving file paths alone", () => {
    const a = newVideo("A", [], ["Dramma"]);
    const combo = repo.saveCombo({ name: "Evening", description: "", categories: ["Dramma"], tags: [] });

    expect(repo.renameTaxonomy("category", "Dramma", "Drama")).toBe(1);

    const video = repo.getVideoById(a.id);
    expect(video?.categories).toEqual(["Drama"]);
    expect(video?.files[0]?.relativePath).toBe("MISC/A.mp4");
    expect(repo.listCategories().map((item) => item.name)).toContain("Drama");
    expect(repo.listCategories().map((item) => item.name)).not.toContain("Dramma");
    expect(repo.getComboById(combo.id)?.categories).toEqual(["Drama"]);
  });
});

describe("mergeTags rewrites intake tag rule targets", () => {
  it("swaps merged tags in a rule's targets, keeping one", () => {
    newVideo("A", ["Funny", "LOL"]);
    const rule = repo.saveIntakeTagRule({ inputTag: "haha", skip: false, targetTags: ["Funny", "Sea", "LOL"] });

    repo.mergeTags(["Funny", "LOL"], "Comedy");

    expect(repo.getIntakeTagRuleById(rule.id)?.targetTags).toEqual(["Comedy", "Sea"]);
  });
});

describe("renameTag / renameCategory use-cases", () => {
  it("returns the stored spelling of the target and the videos changed", () => {
    const fake = new FakeVideoLibraryRepository();
    saveTag(fake, { name: "Beahc" });
    saveTag(fake, { name: "Beach" });
    expect(renameTag(fake, { from: "beahc", to: "beach" })).toEqual({ target: "Beach", videosChanged: 0 });
    expect(fake.listTags().map((tag) => tag.name)).toEqual(["Beach"]);
  });

  it("renames a category", () => {
    const fake = new FakeVideoLibraryRepository();
    saveCategory(fake, { name: "Dramma" });
    expect(renameCategory(fake, { from: "Dramma", to: "Drama" }).target).toBe("Drama");
    expect(fake.listCategories().map((item) => item.name)).toEqual(["Drama"]);
  });

  it("refuses an unknown name, the same name and a blank one", () => {
    const fake = new FakeVideoLibraryRepository();
    saveTag(fake, { name: "Beach" });
    expect(() => renameTag(fake, { from: "Sea", to: "Ocean" })).toThrow('No tag named "Sea".');
    expect(() => renameTag(fake, { from: "Beach", to: "Beach" })).toThrow("already the tag's name");
    expect(() => renameTag(fake, { from: "Beach", to: "  " })).toThrow();
    expect(fake.listTags().map((tag) => tag.name)).toEqual(["Beach"]);
  });
});
