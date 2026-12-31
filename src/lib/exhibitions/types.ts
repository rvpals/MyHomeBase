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

export interface Exhibition {
  id: number;
  name: string;
  /** `""` when nothing was written — never null, per `coding-guide.md`. */
  description: string;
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
}

/** One room's computed layout. Rooms are square. */
export interface RoomLayout {
  /** Positions per wall, before doorways take any. */
  slotsPerWall: number;
  /** Length of each wall, metres. */
  size: number;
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
