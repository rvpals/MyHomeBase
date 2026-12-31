// The exhibition use-cases against the real repository on an in-memory SQLite built
// from migration 0223, so the SQL (ordering, cascades, the CHECK on pin_wall) is
// covered along with the rules.
import path from "node:path";
import { readFileSync } from "node:fs";
import Database from "better-sqlite3";
import { beforeEach, describe, expect, it } from "vitest";
import type { PhotoFileStore } from "@/lib/journal-photos";
import {
  addAlbumToRoom,
  addFolderToRoom,
  addPicturesToRoom,
  addRoom,
  createExhibition,
  deleteExhibition,
  deleteRoom,
  FIRST_ROOM_NAME,
  getExhibition,
  getExhibitionPlan,
  listExhibitions,
  pinPicture,
  removePicturesFromRoom,
  renameRoom,
  reorderRoomPictures,
  reorderRooms,
  setPictureNote,
  unpinPicture,
  updateExhibition,
} from "./exhibitions";
import { SqliteExhibitionRepository } from "./repository";
import { MAX_EXHIBITION_ROOMS, MAX_ROOM_PICTURES } from "./schema";

function newRepo(): { repo: SqliteExhibitionRepository; db: Database.Database } {
  const db = new Database(":memory:");
  db.exec(readFileSync(path.join(process.cwd(), "migrations", "0223_create_exhibitions.sql"), "utf8"));
  return { repo: new SqliteExhibitionRepository(db), db };
}

const paths = (count: number, prefix = "2019") =>
  Array.from({ length: count }, (_, index) => `${prefix}/IMG_${index + 1}.jpg`);

function must<T>(result: { ok: true; value: T } | { ok: false; error: string }): T {
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

let repo: SqliteExhibitionRepository;
let db: Database.Database;
let exhibitionId: number;
let firstRoomId: number;

beforeEach(() => {
  ({ repo, db } = newRepo());
  exhibitionId = must(createExhibition(repo, { name: "Croatia", description: "" })).id;
  firstRoomId = repo.listRooms(exhibitionId)[0].id;
});

describe("exhibitions", () => {
  it("creates an exhibition with one empty first room", () => {
    const exhibition = getExhibition(repo, exhibitionId);
    expect(exhibition?.rooms.map((room) => room.name)).toEqual([FIRST_ROOM_NAME]);
    expect(listExhibitions(repo)[0]).toMatchObject({ name: "Croatia", roomCount: 1, pictureCount: 0 });
  });

  it("refuses a duplicate name, whatever its case", () => {
    const result = createExhibition(repo, { name: "croatia" });
    expect(result).toEqual({ ok: false, error: "There is already an exhibition called “croatia”." });
  });

  it("renames, keeping its own name allowed", () => {
    expect(updateExhibition(repo, { id: exhibitionId, name: "Croatia", description: "Summer" }).ok).toBe(true);
    must(createExhibition(repo, { name: "Japan" }));
    expect(updateExhibition(repo, { id: exhibitionId, name: "Japan" }).ok).toBe(false);
    expect(updateExhibition(repo, { id: 999, name: "Peru" })).toEqual({
      ok: false,
      error: "That exhibition no longer exists.",
    });
  });

  it("deletes the exhibition with its rooms and pictures", () => {
    must(addPicturesToRoom(repo, { roomId: firstRoomId, relativePaths: paths(2) }));
    must(deleteExhibition(repo, exhibitionId));
    const count = (table: string) =>
      (db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;
    expect(count("pho_exhibitions")).toBe(0);
    expect(count("pho_exhibition_rooms")).toBe(0);
    expect(count("pho_exhibition_pictures")).toBe(0);
  });

  it("throws on a malformed id: that's a caller bug", () => {
    expect(() => getExhibition(repo, "abc")).toThrow();
  });
});

describe("rooms", () => {
  it("adds rooms in order and refuses a duplicate name within the exhibition", () => {
    must(addRoom(repo, { exhibitionId, name: "Split" }));
    expect(addRoom(repo, { exhibitionId, name: "split" }).ok).toBe(false);
    // Another exhibition may reuse it.
    const other = must(createExhibition(repo, { name: "Japan" })).id;
    expect(addRoom(repo, { exhibitionId: other, name: "Split" }).ok).toBe(true);
    expect(repo.listRooms(exhibitionId).map((room) => room.name)).toEqual([FIRST_ROOM_NAME, "Split"]);
  });

  it("caps the number of rooms", () => {
    for (let index = 2; index <= MAX_EXHIBITION_ROOMS; index += 1) {
      must(addRoom(repo, { exhibitionId, name: `Room ${index}` }));
    }
    const result = addRoom(repo, { exhibitionId, name: "One too many" });
    expect(result.ok).toBe(false);
  });

  it("renames and reorders, refusing a stale order", () => {
    const split = must(addRoom(repo, { exhibitionId, name: "Split" })).id;
    must(renameRoom(repo, { roomId: firstRoomId, name: "Dubrovnik" }));
    expect(renameRoom(repo, { roomId: firstRoomId, name: "SPLIT" }).ok).toBe(false);

    must(reorderRooms(repo, { exhibitionId, roomIds: [split, firstRoomId] }));
    expect(repo.listRooms(exhibitionId).map((room) => room.name)).toEqual(["Split", "Dubrovnik"]);
    expect(reorderRooms(repo, { exhibitionId, roomIds: [split] }).ok).toBe(false);
  });

  it("deletes a room with its pictures", () => {
    must(addPicturesToRoom(repo, { roomId: firstRoomId, relativePaths: paths(3) }));
    must(deleteRoom(repo, firstRoomId));
    expect(repo.listPictures(firstRoomId)).toEqual([]);
    expect(getExhibition(repo, exhibitionId)?.rooms).toEqual([]);
  });
});

describe("pictures", () => {
  it("adds paths once each, normalised, and reports what was already there", () => {
    must(addPicturesToRoom(repo, { roomId: firstRoomId, relativePaths: ["2019/A.jpg"] }));
    const outcome = must(
      addPicturesToRoom(repo, {
        roomId: firstRoomId,
        relativePaths: ["2019/A.jpg", "2019\\B.jpg", "2019/B.jpg"],
      }),
    );
    expect(outcome).toEqual({ added: 1, alreadyPresent: 1 });
    expect(repo.listPictures(firstRoomId).map((picture) => picture.relativePath)).toEqual([
      "2019/A.jpg",
      "2019/B.jpg",
    ]);
  });

  it("refuses an unsafe path", () => {
    expect(() =>
      addPicturesToRoom(repo, { roomId: firstRoomId, relativePaths: ["../etc/passwd"] }),
    ).toThrow();
  });

  it("caps a room and says how to carry on", () => {
    must(addPicturesToRoom(repo, { roomId: firstRoomId, relativePaths: paths(MAX_ROOM_PICTURES) }));
    const result = addPicturesToRoom(repo, { roomId: firstRoomId, relativePaths: ["2020/X.jpg"] });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("Add another room");
    // Re-adding what's already there is not over the cap.
    expect(addPicturesToRoom(repo, { roomId: firstRoomId, relativePaths: ["2019/IMG_1.jpg"] }).ok).toBe(true);
  });

  it("fills a room from an album, in the album's order", () => {
    const albums = {
      getWithPhotos: (id: number) =>
        id === 7
          ? {
              id: 7,
              name: "Summer",
              description: "",
              createdAt: "",
              updatedAt: "",
              photos: [
                { relativePath: "2019/Z.jpg", sortOrder: 0, addedAt: "" },
                { relativePath: "2019/A.jpg", sortOrder: 1, addedAt: "" },
              ],
            }
          : undefined,
    };
    expect(must(addAlbumToRoom(repo, albums, { roomId: firstRoomId, albumId: 7 }))).toEqual({
      added: 2,
      alreadyPresent: 0,
    });
    expect(repo.listPictures(firstRoomId).map((picture) => picture.relativePath)).toEqual([
      "2019/Z.jpg",
      "2019/A.jpg",
    ]);
    expect(addAlbumToRoom(repo, albums, { roomId: firstRoomId, albumId: 8 }).ok).toBe(false);
  });

  it("fills a room from one archive folder", async () => {
    const store = {
      checkRoot: async () => ({ kind: "ok" }),
      folderExists: async (folder: string) => folder === "2019/June",
      listFolderNames: async () => ["Day 2"],
      listPhotoNames: async () => ["IMG_1.jpg", "IMG_2.jpg"],
    } as unknown as PhotoFileStore;

    const outcome = must(await addFolderToRoom(repo, store, { roomId: firstRoomId, relativePath: "2019/June" }));
    expect(outcome.added).toBe(2);
    expect(repo.listPictures(firstRoomId).map((picture) => picture.relativePath)).toEqual([
      "2019/June/IMG_1.jpg",
      "2019/June/IMG_2.jpg",
    ]);

    const missing = await addFolderToRoom(repo, store, { roomId: firstRoomId, relativePath: "2018" });
    expect(missing.ok).toBe(false);
  });

  it("removes and reorders, refusing a stale order", () => {
    must(addPicturesToRoom(repo, { roomId: firstRoomId, relativePaths: paths(3) }));
    const [a, b, c] = repo.listPictures(firstRoomId).map((picture) => picture.id);
    must(reorderRoomPictures(repo, { roomId: firstRoomId, pictureIds: [c, a, b] }));
    expect(repo.listPictures(firstRoomId).map((picture) => picture.id)).toEqual([c, a, b]);
    expect(reorderRoomPictures(repo, { roomId: firstRoomId, pictureIds: [a, b] }).ok).toBe(false);

    expect(must(removePicturesFromRoom(repo, { roomId: firstRoomId, pictureIds: [a] }))).toEqual({
      removed: 1,
    });
  });

  it("writes and clears a curation note", () => {
    must(addPicturesToRoom(repo, { roomId: firstRoomId, relativePaths: paths(1) }));
    const [picture] = repo.listPictures(firstRoomId);
    must(setPictureNote(repo, { pictureId: picture.id, note: "  The morning we arrived.  " }));
    expect(repo.getPicture(picture.id)?.note).toBe("The morning we arrived.");
    must(setPictureNote(repo, { pictureId: picture.id, note: "" }));
    expect(repo.getPicture(picture.id)?.note).toBe("");
    expect(setPictureNote(repo, { pictureId: 999, note: "x" }).ok).toBe(false);
  });
});

describe("pins", () => {
  let ids: number[];

  beforeEach(() => {
    must(addPicturesToRoom(repo, { roomId: firstRoomId, relativePaths: paths(4) }));
    ids = repo.listPictures(firstRoomId).map((picture) => picture.id);
  });

  it("pins a picture, and the plan hangs it there", () => {
    must(pinPicture(repo, { pictureId: ids[3], wall: "e", slot: 2 }));
    const plan = getExhibitionPlan(repo, exhibitionId)!;
    const placement = plan.layout.rooms[0].layout.placements.find((p) => p.pictureId === ids[3]);
    expect(placement).toMatchObject({ wall: "e", slot: 2, pinned: true });
  });

  it("swaps with a picture already pinned there", () => {
    must(pinPicture(repo, { pictureId: ids[0], wall: "n", slot: 0 }));
    must(pinPicture(repo, { pictureId: ids[1], wall: "e", slot: 1 }));
    const result = must(pinPicture(repo, { pictureId: ids[1], wall: "n", slot: 0 }));
    expect(result.swappedWithId).toBe(ids[0]);
    expect(repo.getPicture(ids[1])).toMatchObject({ pinWall: "n", pinSlot: 0 });
    expect(repo.getPicture(ids[0])).toMatchObject({ pinWall: "e", pinSlot: 1 });
  });

  it("unpins the other picture when the mover had no pin", () => {
    must(pinPicture(repo, { pictureId: ids[0], wall: "n", slot: 0 }));
    must(pinPicture(repo, { pictureId: ids[2], wall: "n", slot: 0 }));
    expect(repo.getPicture(ids[0])?.pinWall).toBe("");
  });

  it("refuses a position past the wall's end or on a doorway", () => {
    expect(pinPicture(repo, { pictureId: ids[0], wall: "w", slot: 3 })).toEqual({
      ok: false,
      error: "Each wall of this room has positions 1 to 3.",
    });
    must(addRoom(repo, { exhibitionId, name: "Next" }));
    // The first room now has an exit in the middle of its north wall.
    expect(pinPicture(repo, { pictureId: ids[0], wall: "n", slot: 1 })).toEqual({
      ok: false,
      error: "That position is taken by the doorway.",
    });
  });

  it("unpins", () => {
    must(pinPicture(repo, { pictureId: ids[0], wall: "s", slot: 2 }));
    must(unpinPicture(repo, ids[0]));
    expect(repo.getPicture(ids[0])).toMatchObject({ pinWall: "", pinSlot: 0 });
  });

  it("rejects an unknown wall at the boundary", () => {
    expect(() => pinPicture(repo, { pictureId: ids[0], wall: "up", slot: 0 })).toThrow();
  });
});
