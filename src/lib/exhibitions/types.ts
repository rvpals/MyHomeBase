/**
 * Exhibitions: walk-through 3D galleries of the household's photos.
 *
 * An exhibition is a named set of rooms joined in a line by doorways; each room holds
 * photographs from anywhere in the archive. Like an album, everything here stores
 * PATHS into the photo archive, never bytes or copies. See
 * `migrations/0223_create_exhibitions.md`.
 */

/** A wall of a room, as seen from above: north is the far wall as you walk in. */
export type Wall = "n" | "e" | "s" | "w";

/** Every wall, in the order auto-layout fills them (see `layout.ts`). */
export const WALLS: readonly Wall[] = ["w", "n", "e", "s"];

// ---- Room settings (migrations/0224) ------------------------------------------------
//
// The option lists live here, as data, so the schema, the screens and the 3D scene
// all draw from one list. Floors, carpets and wall finishes are the shared room
// dressing's (`@/lib/room-dressing`, also Library View's), re-exported here.

import type { CarpetColor, CarpetPattern, FloorKind, WallTexture } from "@/lib/room-dressing";

export {
  CARPET_COLORS,
  CARPET_PATTERNS,
  FLOOR_KINDS,
  WALL_TEXTURES,
  type CarpetColor,
  type CarpetPattern,
  type FloorKind,
  type WallTexture,
} from "@/lib/room-dressing";

/** `auto` sizes the room to its pictures; a preset is a minimum the room grows past when full. */
export const ROOM_SIZES = ["auto", "small", "medium", "large", "huge"] as const;
export type RoomSize = (typeof ROOM_SIZES)[number];

export const WALL_MODES = ["color", "texture"] as const;
export type WallMode = (typeof WALL_MODES)[number];

/** Every frame the walk-through can draw. A picture with none chosen gets one by its path. */
export const FRAME_STYLE_NAMES = [
  "gilt",
  "walnut",
  "black",
  "oak",
  "silver",
  "white",
  "ebony",
  "barnwood",
  "float",
  "aluminium",
  "lacquer",
  "ornate",
] as const;
export type FrameStyleName = (typeof FRAME_STYLE_NAMES)[number];

/** How one room is dressed. */
export interface RoomSettings {
  floor: FloorKind;
  /** Used only when `floor` is `carpet`; kept otherwise, so switching back restores it. */
  carpetPattern: CarpetPattern;
  /** A named colour, or `""` for the theme's own carpet colour. */
  carpetColor: CarpetColor | "";
  size: RoomSize;
  wallMode: WallMode;
  /** `#rrggbb`, or `""` for the theme's own wall colour. Tints textures too. */
  wallColor: string;
  /** Used only when `wallMode` is `texture`. */
  wallTexture: WallTexture;
  furniture: boolean;
  plants: boolean;
  /**
   * A `carpet` picture from the app's texture library (migrations/0226), which replaces
   * the drawn carpet pattern; `null` keeps the pattern. Used only on a carpet floor.
   */
  carpetTextureId: number | null;
  /** A `wall` picture from the texture library, replacing the drawn finish; `null` keeps it. */
  wallTextureId: number | null;
}

/** What a room looks like before anyone changes it: today's look. */
export const DEFAULT_ROOM_SETTINGS: RoomSettings = {
  floor: "wood",
  carpetPattern: "plain",
  carpetColor: "burgundy",
  size: "auto",
  wallMode: "color",
  wallColor: "",
  wallTexture: "plaster",
  furniture: false,
  plants: false,
  carpetTextureId: null,
  wallTextureId: null,
};

/** What a library picture must be to dress a room: the texture library's own kinds. */
export type LibraryPictureKind = "carpet" | "wall";

/**
 * Looks up a texture library picture: its kind, and the URL that draws it, or
 * `undefined` when it is gone or isn't of that kind. Built by the use-case from the
 * library, handed to the pure layout as a function so `layout.ts` stays import-free.
 */
export type LibraryPictureResolver = (id: number, kind: LibraryPictureKind) => string | undefined;

// ---- Sharing (migrations/0229) -------------------------------------------------------

/**
 * Who can walk an exhibition. `private`: signed-in readers granted Picture Gallery only
 * (the behaviour before 0229). `public`: anyone with the link. `password`: anyone with
 * the link and the share password.
 */
export const SHARING_MODES = ["private", "public", "password"] as const;
export type SharingMode = (typeof SHARING_MODES)[number];

export interface ExhibitionSharing {
  mode: SharingMode;
  /**
   * The random part of the link (`/share/exhibition/<token>`), or `null` until the
   * exhibition is first shared. Kept when it goes back to private.
   */
  token: string | null;
  /** The share password for `password` mode, or `""`. Stored readable, by design. */
  password: string;
}

/** A share password's length, typed or generated. Here, not in the schema, so screens can use them. */
export const MIN_SHARE_PASSWORD_LENGTH = 4;
export const MAX_SHARE_PASSWORD_LENGTH = 64;

export const DEFAULT_SHARING: ExhibitionSharing = { mode: "private", token: null, password: "" };

export interface Exhibition {
  id: number;
  name: string;
  /** `""` when nothing was written — never null, per `coding-guide.md`. */
  description: string;
  /** The settings a new room starts with. Changing them doesn't touch existing rooms. */
  defaults: RoomSettings;
  /** Who can walk it, and the link and password when it is shared. */
  sharing: ExhibitionSharing;
  createdAt: string;
  updatedAt: string;
}

/** An exhibition plus counts and a cover, for the list screen. */
export interface ExhibitionSummary extends Exhibition {
  roomCount: number;
  pictureCount: number;
  /** The first picture of the first room, or `undefined` when there is none. */
  coverPath?: string;
}

export interface ExhibitionRoom {
  id: number;
  exhibitionId: number;
  name: string;
  /** Position in the exhibition's line of rooms, ascending. */
  sortOrder: number;
  settings: RoomSettings;
  createdAt: string;
  updatedAt: string;
}

/** One photograph hung in one room. */
export interface RoomPicture {
  id: number;
  roomId: number;
  /** Path from the photo root, e.g. `2019/2019-06 June/IMG_20190609_143501.jpg`. */
  relativePath: string;
  /** The room's own order: the order auto-layout hangs pictures in. */
  sortOrder: number;
  /** The curation note. `""` when none. */
  note: string;
  /** `""` = not pinned; otherwise the wall the picture is pinned to. */
  pinWall: Wall | "";
  /** The pinned position on that wall, from the left as seen from inside. */
  pinSlot: number;
  /** A frame chosen for this picture, or `""` for the automatic mix. */
  frameStyle: FrameStyleName | "";
  addedAt: string;
}

export interface RoomWithPictures extends ExhibitionRoom {
  pictures: RoomPicture[];
}

/** One exhibition with its rooms in order, each with its pictures in order. */
export interface ExhibitionWithRooms extends Exhibition {
  rooms: RoomWithPictures[];
}

/** A position on a wall. */
export interface WallSlot {
  wall: Wall;
  slot: number;
}

/** Where one picture hangs, in the room's own coordinates (metres, origin at the centre). */
export interface PicturePlacement extends WallSlot {
  pictureId: number;
  relativePath: string;
  note: string;
  /** Centre of the picture on the floor plan. */
  x: number;
  z: number;
  /** Turn about the vertical axis so the picture faces into the room. */
  rotationY: number;
  /** Whether it sits where it was pinned (false for auto-placed pictures). */
  pinned: boolean;
  /** The frame it hangs in: the one chosen for it, else one from the mix. */
  frameStyle: FrameStyleName;
  /** Whether `frameStyle` was chosen (false = from the automatic mix). */
  frameChosen: boolean;
}

export const FURNISHING_KINDS = ["bench", "armchair", "side-table", "sideboard", "plant"] as const;
export type FurnishingKind = (typeof FURNISHING_KINDS)[number];

/**
 * A piece of furniture or a plant, in the room's own coordinates. `width` runs along
 * the piece's own x and `depth` along its own z (its front faces +z at rotation 0).
 * Rotations are quarter turns, so its footprint is an axis-aligned box.
 */
export interface Furnishing {
  kind: FurnishingKind;
  x: number;
  z: number;
  rotationY: number;
  width: number;
  depth: number;
}

/** One room's computed layout. Rooms are square. */
export interface RoomLayout {
  /** Positions per wall, before doorways take any. */
  slotsPerWall: number;
  /** Length of each wall, metres. */
  size: number;
  /** The room's settings, echoed for the scene. */
  settings: RoomSettings;
  /** True when the room is bigger than its size preset, to fit its pictures. */
  outgrewPreset: boolean;
  /**
   * The library picture to carpet the floor with, when the floor is carpet and the
   * room's carpet picture is still in the library; otherwise the drawn pattern is used.
   */
  carpetPictureUrl?: string;
  /** The library picture to paper the walls with, when the walls are textured. */
  wallPictureUrl?: string;
  /** Furniture and plants, which a visitor walks around. */
  furnishings: Furnishing[];
  /** A doorway in the south wall, from the previous room. */
  hasEntrance: boolean;
  /** A doorway in the north wall, to the next room. */
  hasExit: boolean;
  /** Every picture in the room, where it hangs. */
  placements: PicturePlacement[];
  /** Positions nobody hangs in: what the editor offers as pin targets. */
  freeSlots: WallSlot[];
  /**
   * Pictures whose pin could not be honoured (the position is gone or taken by an
   * earlier pin). They are placed automatically instead; the pin is kept.
   */
  ignoredPinIds: number[];
}

/** A room placed in the exhibition's line. */
export interface PlacedRoom {
  roomId: number;
  name: string;
  /** The room's centre along the line (rooms run toward -z; x is always 0). */
  centerZ: number;
  layout: RoomLayout;
}

/** The whole exhibition's floor plan, as the walk-through draws it. */
export interface ExhibitionLayout {
  rooms: PlacedRoom[];
  wallHeight: number;
  doorWidth: number;
  doorHeight: number;
  pictureCenterY: number;
  pictureMaxWidth: number;
  pictureMaxHeight: number;
}

/** A point on the floor plan. */
export interface FloorPoint {
  x: number;
  z: number;
}
