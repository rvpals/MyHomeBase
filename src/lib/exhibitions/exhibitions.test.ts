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
  applyDefaultsToAllRooms,
  setPictureFrame,
  setPictureNote,
  unpinPicture,
  updateExhibition,
  updateExhibitionDefaults,
  updateRoomSettings,
  type TextureLookup,
} from "./exhibitions";
import type { DashboardTextureItem } from "@/lib/dashboard-texture";
import { DEFAULT_ROOM_SETTINGS } from "./types";
import { SqliteExhibitionRepository } from "./repository";
import { MAX_EXHIBITION_ROOMS, MAX_ROOM_PICTURES } from "./schema";

function newRepo(): { repo: SqliteExhibitionRepository; db: Database.Database } {
  const db = new Database(":memory:");
  for (const migration of ["0223_create_exhibitions.sql", "0224_add_exhibition_room_settings.sql", "0226_add_exhibition_library_textures.sql", "0229_add_exhibition_sharing.sql"]) {
    db.exec(readFileSync(path.join(process.cwd(), "migrations", migration), "utf8"));
  }
  return { repo: new SqliteExhibitionRepository(db), db };
}

const paths = (count: number, prefix = "2019") =>
  Array.from({ length: count }, (_, index) => `${prefix}/IMG_${index + 1}.jpg`);

/** A small texture library: one carpet, one wall paper, one background. */
const LIBRARY: DashboardTextureItem[] = [
  { id: 1, name: "Kilim", kind: "carpet", hasImage: true, opacity: 1, mode: "tile", blur: 0, updatedAt: "2026-12-31 10:00:00" },
  { id: 2, name: "Toile", kind: "wall", hasImage: true, opacity: 1, mode: "tile", blur: 0, updatedAt: "2026-12-31 11:00:00" },
  { id: 3, name: "Linen", kind: "background", hasImage: true, opacity: 0.2, mode: "tile", blur: 0, updatedAt: "2026-12-31 12:00:00" },
];
const textures: TextureLookup = { getTextureById: (id) => LIBRARY.find((picture) => picture.id === id) };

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

  it("counts positions on a room's preset size, not just its pictures", () => {
    must(updateRoomSettings(repo, textures, { roomId: firstRoomId, settings: { size: "medium" } }));
    // Four pictures alone would make 3 positions a wall; Medium has 6.
    expect(pinPicture(repo, { pictureId: ids[0], wall: "w", slot: 5 }).ok).toBe(true);
  });
});

describe("room settings", () => {
  it("starts every room with today's look", () => {
    expect(repo.getRoom(firstRoomId)?.settings).toEqual(DEFAULT_ROOM_SETTINGS);
  });

  it("changes only the settings named, and stores colours lower-case", () => {
    must(updateRoomSettings(repo, textures, { roomId: firstRoomId, settings: { floor: "carpet", carpetPattern: "medallion" } }));
    const value = must(updateRoomSettings(repo, textures, { roomId: firstRoomId, settings: { wallColor: "#A0B1C2" } }));
    expect(value).toMatchObject({ floor: "carpet", carpetPattern: "medallion", wallColor: "#a0b1c2", size: "auto" });
    expect(repo.getRoom(firstRoomId)?.settings).toEqual(value);
  });

  it("refuses an unknown option or a malformed colour", () => {
    expect(() => updateRoomSettings(repo, textures, { roomId: firstRoomId, settings: { floor: "lava" } })).toThrow();
    expect(() => updateRoomSettings(repo, textures, { roomId: firstRoomId, settings: { wallColor: "red" } })).toThrow();
    expect(() => updateRoomSettings(repo, textures, { roomId: firstRoomId, settings: { sofa: true } })).toThrow();
    expect(updateRoomSettings(repo, textures, { roomId: 999, settings: {} }).ok).toBe(false);
  });

  it("dresses new rooms with the exhibition's defaults, leaving existing rooms alone", () => {
    must(updateExhibitionDefaults(repo, textures, { exhibitionId, settings: { furniture: true, wallTexture: "brick", wallMode: "texture" } }));
    expect(repo.getRoom(firstRoomId)?.settings.furniture).toBe(false);
    const added = must(addRoom(repo, { exhibitionId, name: "Split" }));
    expect(added.settings).toMatchObject({ furniture: true, wallMode: "texture", wallTexture: "brick" });
  });

  it("applies the defaults to every room on request", () => {
    must(addRoom(repo, { exhibitionId, name: "Split" }));
    must(updateExhibitionDefaults(repo, textures, { exhibitionId, settings: { plants: true, size: "large" } }));
    expect(must(applyDefaultsToAllRooms(repo, exhibitionId))).toEqual({ rooms: 2 });
    for (const room of repo.listRooms(exhibitionId)) {
      expect(room.settings).toMatchObject({ plants: true, size: "large" });
    }
    expect(applyDefaultsToAllRooms(repo, 999).ok).toBe(false);
  });

  it("carries the settings into the plan", () => {
    must(updateRoomSettings(repo, textures, { roomId: firstRoomId, settings: { size: "huge", plants: true } }));
    const room = getExhibitionPlan(repo, exhibitionId)!.layout.rooms[0].layout;
    expect(room.size).toBe(28);
    expect(room.furnishings.filter((item) => item.kind === "plant")).toHaveLength(4);
  });
});

describe("picture frames", () => {
  it("chooses a frame for one picture and returns it to the mix", () => {
    must(addPicturesToRoom(repo, { roomId: firstRoomId, relativePaths: paths(1) }));
    const [picture] = repo.listPictures(firstRoomId);
    expect(picture.frameStyle).toBe("");
    must(setPictureFrame(repo, { pictureId: picture.id, frameStyle: "silver" }));
    expect(repo.getPicture(picture.id)?.frameStyle).toBe("silver");
    must(setPictureFrame(repo, { pictureId: picture.id, frameStyle: "" }));
    expect(repo.getPicture(picture.id)?.frameStyle).toBe("");
  });

  it("refuses an unknown frame", () => {
    expect(() => setPictureFrame(repo, { pictureId: 1, frameStyle: "plastic" })).toThrow();
    expect(setPictureFrame(repo, { pictureId: 999, frameStyle: "oak" }).ok).toBe(false);
  });
});

describe("texture library pictures", () => {
  const roomLayout = () => getExhibitionPlan(repo, exhibitionId, LIBRARY)!.layout.rooms[0].layout;

  it("starts with none, and keeps the drawn patterns", () => {
    expect(repo.getRoom(firstRoomId)?.settings).toMatchObject({ carpetTextureId: null, wallTextureId: null });
    expect(roomLayout().carpetPictureUrl).toBeUndefined();
  });

  it("dresses a carpet floor and textured walls with library pictures, cache-busted", () => {
    must(
      updateRoomSettings(repo, textures, {
        roomId: firstRoomId,
        settings: { floor: "carpet", carpetTextureId: 1, wallMode: "texture", wallTextureId: 2 },
      }),
    );
    expect(roomLayout().carpetPictureUrl).toBe(`/api/dashboard/texture?id=1&v=${encodeURIComponent("2026-12-31 10:00:00")}`);
    expect(roomLayout().wallPictureUrl).toContain("id=2&v=");
  });

  it("uses a picture only where its surface is in use", () => {
    must(updateRoomSettings(repo, textures, { roomId: firstRoomId, settings: { carpetTextureId: 1, wallTextureId: 2 } }));
    // Still a wooden floor and plain colour walls: the pictures are kept, not drawn.
    expect(roomLayout().carpetPictureUrl).toBeUndefined();
    expect(roomLayout().wallPictureUrl).toBeUndefined();
    expect(repo.getRoom(firstRoomId)?.settings.carpetTextureId).toBe(1);
  });

  it("refuses a picture of the wrong kind, or one not in the library", () => {
    expect(updateRoomSettings(repo, textures, { roomId: firstRoomId, settings: { carpetTextureId: 2 } })).toEqual({
      ok: false,
      error: "“Toile” isn't a carpet picture in the texture library.",
    });
    expect(updateRoomSettings(repo, textures, { roomId: firstRoomId, settings: { wallTextureId: 3 } }).ok).toBe(false);
    expect(updateRoomSettings(repo, textures, { roomId: firstRoomId, settings: { wallTextureId: 99 } }).ok).toBe(false);
    expect(updateExhibitionDefaults(repo, textures, { exhibitionId, settings: { carpetTextureId: 3 } }).ok).toBe(false);
  });

  it("clears a picture with null, back to the drawn pattern", () => {
    must(updateRoomSettings(repo, textures, { roomId: firstRoomId, settings: { floor: "carpet", carpetTextureId: 1 } }));
    must(updateRoomSettings(repo, textures, { roomId: firstRoomId, settings: { carpetTextureId: null } }));
    expect(roomLayout().carpetPictureUrl).toBeUndefined();
  });

  it("reads a picture deleted from the library as none", () => {
    must(updateRoomSettings(repo, textures, { roomId: firstRoomId, settings: { floor: "carpet", carpetTextureId: 1 } }));
    const withoutKilim = LIBRARY.filter((picture) => picture.id !== 1);
    expect(getExhibitionPlan(repo, exhibitionId, withoutKilim)!.layout.rooms[0].layout.carpetPictureUrl).toBeUndefined();
  });

  it("copies library pictures into new rooms from the defaults", () => {
    must(updateExhibitionDefaults(repo, textures, { exhibitionId, settings: { wallMode: "texture", wallTextureId: 2 } }));
    const added = must(addRoom(repo, { exhibitionId, name: "Split" }));
    expect(added.settings.wallTextureId).toBe(2);
  });
});
