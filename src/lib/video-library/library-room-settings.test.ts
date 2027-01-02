// Library View's room settings (migration 0225).

import { describe, expect, it } from "vitest";
import type { DashboardTextureItem, DashboardTextureKind, DashboardTextureRepository } from "@/lib/dashboard-texture";
import {
  DEFAULT_LIBRARY_ROOM,
  getLibraryRoomSettings,
  resetLibraryRoomSettings,
  saveLibraryRoomSettings,
  type LibraryRoomSettings,
  type LibraryRoomSettingsByKind,
  type LibraryRoomSettingsRepository,
} from "./library-room-settings";
import type { LibraryRoomKind } from "./library-view";

function makeRepo(): LibraryRoomSettingsRepository & { saved: Partial<LibraryRoomSettingsByKind> } {
  const repo = {
    saved: {} as Partial<LibraryRoomSettingsByKind>,
    listRooms: () => ({ ...repo.saved }),
    saveRoom(kind: LibraryRoomKind, settings: LibraryRoomSettings) {
      repo.saved[kind] = settings;
    },
    clearRoom(kind: LibraryRoomKind) {
      delete repo.saved[kind];
    },
  };
  return repo;
}

/** Only `getTextureById` is read by these use-cases. */
function makeTextures(items: { id: number; kind: DashboardTextureKind }[]): DashboardTextureRepository {
  const byId = new Map(
    items.map(({ id, kind }): [number, DashboardTextureItem] => [
      id,
      { id, name: `Picture ${id}`, kind, hasImage: true, opacity: 1, mode: "tile", blur: 0, updatedAt: "" },
    ]),
  );
  return { getTextureById: (id: number) => byId.get(id) } as unknown as DashboardTextureRepository;
}

const TEXTURES = makeTextures([
  { id: 1, kind: "background" },
  { id: 2, kind: "wall" },
  { id: 3, kind: "carpet" },
]);

const DRESSED = {
  size: "large",
  floor: "carpet",
  carpetPattern: "medallion",
  carpetColor: "navy",
  carpetTextureId: 3,
  wallColor: "#AABBCC",
  wallTexture: "brick",
  wallTextureId: 2,
  showFurniture: false,
  showPlants: true,
  showProjector: true,
} as const;

describe("getLibraryRoomSettings", () => {
  it("gives every room the room as first built until it is saved", () => {
    expect(getLibraryRoomSettings(makeRepo())).toEqual({
      performers: DEFAULT_LIBRARY_ROOM,
      categories: DEFAULT_LIBRARY_ROOM,
      codes: DEFAULT_LIBRARY_ROOM,
    });
  });
});

describe("saveLibraryRoomSettings", () => {
  it("saves one room, leaving the others at the defaults, and lower-cases the colour", () => {
    const repo = makeRepo();
    saveLibraryRoomSettings(repo, TEXTURES, "categories", DRESSED);
    const settings = getLibraryRoomSettings(repo);
    expect(settings.categories).toEqual({ ...DRESSED, wallColor: "#aabbcc" });
    expect(settings.performers).toEqual(DEFAULT_LIBRARY_ROOM);
  });

  it("reads a projector left out as off, and refuses one that isn't on or off (0228)", () => {
    const repo = makeRepo();
    const { showProjector, ...withoutProjector } = DRESSED;
    expect(showProjector).toBe(true);
    expect(saveLibraryRoomSettings(repo, TEXTURES, "codes", withoutProjector).showProjector).toBe(false);
    expect(() => saveLibraryRoomSettings(repo, TEXTURES, "codes", { ...DRESSED, showProjector: "yes" as never })).toThrow();
    expect(getLibraryRoomSettings(repo).codes.showProjector).toBe(false);
  });

  it("refuses a wall picture that is really a carpet or a background", () => {
    const repo = makeRepo();
    expect(() => saveLibraryRoomSettings(repo, TEXTURES, "codes", { ...DRESSED, wallTextureId: 3 })).toThrow(/wall/);
    expect(() => saveLibraryRoomSettings(repo, TEXTURES, "codes", { ...DRESSED, carpetTextureId: 1 })).toThrow(/carpet/);
    expect(repo.saved).toEqual({});
  });

  it("refuses a picture no longer in the library", () => {
    expect(() => saveLibraryRoomSettings(makeRepo(), TEXTURES, "codes", { ...DRESSED, wallTextureId: 99 })).toThrow(
      /no longer/,
    );
  });

  it("refuses a size, a floor, a colour or a room that isn't one of the choices", () => {
    const repo = makeRepo();
    expect(() => saveLibraryRoomSettings(repo, TEXTURES, "codes", { ...DRESSED, size: "giant" as never })).toThrow();
    expect(() => saveLibraryRoomSettings(repo, TEXTURES, "codes", { ...DRESSED, floor: "tile" as never })).toThrow();
    expect(() => saveLibraryRoomSettings(repo, TEXTURES, "codes", { ...DRESSED, wallColor: "red" })).toThrow(/#rrggbb/);
    expect(() => saveLibraryRoomSettings(repo, TEXTURES, "attic" as never, DRESSED)).toThrow();
    expect(repo.saved).toEqual({});
  });

  it("keeps the carpet pattern while the floor is wood", () => {
    const repo = makeRepo();
    saveLibraryRoomSettings(repo, TEXTURES, "codes", { ...DRESSED, floor: "wood" });
    expect(getLibraryRoomSettings(repo).codes.carpetTextureId).toBe(3);
    expect(getLibraryRoomSettings(repo).codes.carpetPattern).toBe("medallion");
  });

  it("saves a drawn carpet in the theme's colour and a drawn wall finish, with no pictures (0227)", () => {
    const repo = makeRepo();
    saveLibraryRoomSettings(repo, TEXTURES, "performers", {
      ...DRESSED,
      carpetColor: undefined,
      carpetTextureId: undefined,
      wallTexture: "damask",
      wallTextureId: undefined,
    });
    expect(getLibraryRoomSettings(repo).performers).toMatchObject({
      carpetPattern: "medallion",
      carpetColor: undefined,
      wallTexture: "damask",
    });
  });

  it("refuses a carpet pattern, carpet colour or wall finish that isn't one of the choices", () => {
    const repo = makeRepo();
    expect(() =>
      saveLibraryRoomSettings(repo, TEXTURES, "codes", { ...DRESSED, carpetPattern: "tartan" as never }),
    ).toThrow(/carpet pattern/);
    expect(() => saveLibraryRoomSettings(repo, TEXTURES, "codes", { ...DRESSED, carpetColor: "teal" as never })).toThrow(
      /carpet colour/,
    );
    expect(() => saveLibraryRoomSettings(repo, TEXTURES, "codes", { ...DRESSED, wallTexture: "marble" as never })).toThrow(
      /wall texture/,
    );
    expect(repo.saved).toEqual({});
  });
});

describe("resetLibraryRoomSettings", () => {
  it("puts a room back the way it was first built", () => {
    const repo = makeRepo();
    saveLibraryRoomSettings(repo, TEXTURES, "performers", DRESSED);
    resetLibraryRoomSettings(repo, "performers");
    expect(getLibraryRoomSettings(repo).performers).toEqual(DEFAULT_LIBRARY_ROOM);
  });
});
