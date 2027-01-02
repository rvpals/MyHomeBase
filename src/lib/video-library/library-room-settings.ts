// Video Library → Library View's room settings (Min, 2026-12-31, migration 0225): how
// each of the three rooms is dressed — its size, its floor (wood, or carpet with a
// pattern from the texture library), its wall colour and wall paper, and whether its
// furniture and potted plants stand in it. Migration 0227 added the drawn carpet
// pattern and colour and the drawn wall finish Exhibitions already had
// (`@/lib/room-dressing`): a texture-library picture, when chosen, replaces them.
// Migration 0228 (Min, 2027-01-01) added "A movie projector": a screen in the reading
// corner that a video's file can be projected on, the lights dimming while it plays.
//
// Household-wide, and changeable by anyone granted Video Library: it only changes how
// a room looks. A room with no row is the room as first built (`DEFAULT_LIBRARY_ROOM`).
//
// The patterns live in the app's one texture library (`@/lib/dashboard-texture`), as
// `carpet` and `wall` pictures. A saved id is checked to be a picture of the right kind;
// one deleted later reads as none (plain carpet, plaster) wherever it's drawn.

import { z } from "zod";
import type { DashboardTextureKind, DashboardTextureRepository } from "@/lib/dashboard-texture";
import {
  carpetColorSchema,
  carpetPatternSchema,
  wallTextureSchema,
  type CarpetColor,
  type CarpetPattern,
  type WallTexture,
} from "@/lib/room-dressing";
import { LIBRARY_ROOM_SIZES, type LibraryRoomSize } from "./library-floor-plan";
import { LIBRARY_ROOMS, type LibraryRoomKind } from "./library-view";

export type LibraryFloor = "wood" | "carpet";

export const LIBRARY_FLOORS: readonly LibraryFloor[] = ["wood", "carpet"];

/** One room's settings. */
export interface LibraryRoomSettings {
  size: LibraryRoomSize;
  floor: LibraryFloor;
  /** The drawn carpet's pattern (0227). Kept while the floor is wood. */
  carpetPattern: CarpetPattern;
  /** The drawn carpet's colour, or undefined for the theme's carpet colour (0227). */
  carpetColor: CarpetColor | undefined;
  /** A `carpet` picture in the texture library, replacing the drawn carpet; undefined for none. */
  carpetTextureId: number | undefined;
  /** `#rrggbb`, or undefined for the theme's colour. Tints the wall finish and paper. */
  wallColor: string | undefined;
  /** The drawn wall finish (0227). */
  wallTexture: WallTexture;
  /** A `wall` picture in the texture library, replacing the drawn finish; undefined for none. */
  wallTextureId: number | undefined;
  showFurniture: boolean;
  showPlants: boolean;
  /** A movie projector and its screen in the reading corner (0228). */
  showProjector: boolean;
}

/** Every room's settings, by kind. */
export type LibraryRoomSettingsByKind = Record<LibraryRoomKind, LibraryRoomSettings>;

/** The room as first built: what a room with no saved settings gets. */
export const DEFAULT_LIBRARY_ROOM: LibraryRoomSettings = {
  size: "medium",
  floor: "wood",
  carpetPattern: "plain",
  carpetColor: undefined,
  carpetTextureId: undefined,
  wallColor: undefined,
  wallTexture: "plaster",
  wallTextureId: undefined,
  showFurniture: true,
  showPlants: true,
  showProjector: false,
};

export const libraryRoomKindSchema = z.enum(["performers", "categories", "codes"], {
  message: "Choose the Performers, Category or Video ID room.",
});

const textureIdSchema = z.number().int().positive().optional();

export const libraryRoomSettingsSchema = z.object({
  size: z.enum(LIBRARY_ROOM_SIZES as [LibraryRoomSize, ...LibraryRoomSize[]], {
    message: "Choose small, medium, large or huge.",
  }),
  floor: z.enum(LIBRARY_FLOORS as [LibraryFloor, ...LibraryFloor[]], { message: "Choose a wooden floor or carpet." }),
  carpetPattern: carpetPatternSchema,
  carpetColor: carpetColorSchema.optional(),
  carpetTextureId: textureIdSchema,
  wallTexture: wallTextureSchema,
  wallColor: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, "Give the wall colour as #rrggbb.")
    .transform((value) => value.toLowerCase())
    .optional(),
  wallTextureId: textureIdSchema,
  showFurniture: z.boolean(),
  showPlants: z.boolean(),
  // Optional, so a caller from before 0228 (an old CLI script) keeps working: off.
  showProjector: z.boolean().optional(),
});

export type LibraryRoomSettingsInput = z.input<typeof libraryRoomSettingsSchema>;

/** Where the settings are kept. */
export interface LibraryRoomSettingsRepository {
  /** Every saved room, by kind. A room never saved is absent. */
  listRooms(): Partial<LibraryRoomSettingsByKind>;
  /** Saves one room's settings whole, creating its row if needed. */
  saveRoom(kind: LibraryRoomKind, settings: LibraryRoomSettings): void;
  /** Forgets one room's settings, so it goes back to the defaults. */
  clearRoom(kind: LibraryRoomKind): void;
}

/** Every room's settings: saved ones, and the defaults for the rest. */
export function getLibraryRoomSettings(repo: LibraryRoomSettingsRepository): LibraryRoomSettingsByKind {
  const saved = repo.listRooms();
  const byKind = {} as LibraryRoomSettingsByKind;
  for (const { kind } of LIBRARY_ROOMS) byKind[kind] = saved[kind] ?? DEFAULT_LIBRARY_ROOM;
  return byKind;
}

/** Throws unless `id` is a picture of `kind` in the texture library. */
function requireTexture(textures: DashboardTextureRepository, id: number, kind: DashboardTextureKind, what: string) {
  const texture = textures.getTextureById(id);
  if (texture === undefined) throw new Error(`That ${what} picture is no longer in the texture library.`);
  if (texture.kind !== kind) throw new Error(`"${texture.name}" isn't a ${what} picture in the texture library.`);
}

/**
 * Saves one room's settings. A carpet or wall picture must be one of that kind in the
 * texture library. The carpet pattern is kept while the floor is wood, so switching
 * back to carpet brings it back.
 */
export function saveLibraryRoomSettings(
  repo: LibraryRoomSettingsRepository,
  textures: DashboardTextureRepository,
  kind: LibraryRoomKind,
  input: LibraryRoomSettingsInput,
): LibraryRoomSettings {
  const cleanKind = libraryRoomKindSchema.parse(kind);
  const parsed = libraryRoomSettingsSchema.parse(input);
  if (parsed.carpetTextureId !== undefined) requireTexture(textures, parsed.carpetTextureId, "carpet", "carpet");
  if (parsed.wallTextureId !== undefined) requireTexture(textures, parsed.wallTextureId, "wall", "wall");
  const settings: LibraryRoomSettings = {
    size: parsed.size,
    floor: parsed.floor,
    carpetPattern: parsed.carpetPattern,
    carpetColor: parsed.carpetColor,
    carpetTextureId: parsed.carpetTextureId,
    wallColor: parsed.wallColor,
    wallTexture: parsed.wallTexture,
    wallTextureId: parsed.wallTextureId,
    showFurniture: parsed.showFurniture,
    showPlants: parsed.showPlants,
    showProjector: parsed.showProjector ?? false,
  };
  repo.saveRoom(cleanKind, settings);
  return settings;
}

/** Puts one room back the way it was first built. */
export function resetLibraryRoomSettings(repo: LibraryRoomSettingsRepository, kind: LibraryRoomKind): void {
  repo.clearRoom(libraryRoomKindSchema.parse(kind));
}
