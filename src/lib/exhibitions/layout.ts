// The floor plan of an exhibition: where every room sits, where every picture hangs,
// and where a visitor may walk. Pure functions over plain data, no I/O and no imports
// beyond this module's own types, so the walk-through (a client component) can import
// this file directly and the tests can cover every rule without a browser.
//
// Coordinates are metres. Each room is a square centred on (0, centerZ); y is up. The
// visitor walks in through the south wall (+z side) facing north (-z), and rooms run
// one after another toward -z, joined by doorways in the middle of the shared wall.
//
// A wall's positions ("slots") are counted from the LEFT as seen from inside the room
// facing that wall, which is what the editor shows and what a pin stores.

import {
  WALLS,
  type ExhibitionLayout,
  type FloorPoint,
  type PicturePlacement,
  type RoomLayout,
  type RoomPicture,
  type RoomWithPictures,
  type Wall,
  type WallSlot,
} from "./types";

/** Distance between neighbouring picture positions along a wall. */
export const SLOT_SPACING = 2;
/** Wall left clear at each corner. */
export const CORNER_MARGIN = 1;
/** The fewest positions a wall may have (so a doorway wall still has two). */
export const MIN_SLOTS_PER_WALL = 3;
export const WALL_HEIGHT = 3.2;
export const DOOR_WIDTH = 2;
export const DOOR_HEIGHT = 2.6;
export const PICTURE_MAX_WIDTH = 1.5;
export const PICTURE_MAX_HEIGHT = 1.2;
/** Eye level, roughly: where a picture's centre hangs. */
export const PICTURE_CENTER_Y = 1.6;
/** How far a picture stands off its wall, so the two never z-fight. */
const PICTURE_INSET = 0.03;
/**
 * A position is unusable when a picture there would overlap the doorway: half the
 * door, half the widest picture, and a hand's width of air.
 */
const DOOR_CLEARANCE = DOOR_WIDTH / 2 + PICTURE_MAX_WIDTH / 2 + 0.1;
/** The visitor's radius: how close to a wall they may stand. */
export const VISITOR_RADIUS = 0.4;
/** How far either side of a doorway the walk lines up before passing through it. */
const DOOR_APPROACH = 0.8;

/** Length of a wall with `slotsPerWall` positions. */
export function roomSize(slotsPerWall: number): number {
  return 2 * CORNER_MARGIN + slotsPerWall * SLOT_SPACING;
}

/** Offset of a position's centre from the middle of its wall, negative to the left. */
function slotOffset(slot: number, slotsPerWall: number): number {
  return SLOT_SPACING * (slot + 0.5 - slotsPerWall / 2);
}

/** Whether a doorway takes this position. Doorways are on the north and south walls only. */
export function isDoorSlot(
  wall: Wall,
  slot: number,
  slotsPerWall: number,
  hasEntrance: boolean,
  hasExit: boolean,
): boolean {
  const hasDoor = (wall === "s" && hasEntrance) || (wall === "n" && hasExit);
  return hasDoor && Math.abs(slotOffset(slot, slotsPerWall)) < DOOR_CLEARANCE;
}

/** How many pictures a room with these walls and doorways can hold. */
export function roomCapacity(slotsPerWall: number, hasEntrance: boolean, hasExit: boolean): number {
  let capacity = 0;
  for (const wall of WALLS) {
    for (let slot = 0; slot < slotsPerWall; slot += 1) {
      if (!isDoorSlot(wall, slot, slotsPerWall, hasEntrance, hasExit)) capacity += 1;
    }
  }
  return capacity;
}

/** The smallest room that holds `count` pictures. The room grows with its contents. */
export function slotsPerWallFor(count: number, hasEntrance: boolean, hasExit: boolean): number {
  let slotsPerWall = MIN_SLOTS_PER_WALL;
  while (roomCapacity(slotsPerWall, hasEntrance, hasExit) < count) slotsPerWall += 1;
  return slotsPerWall;
}

/** Where a position is on the floor plan, and which way a picture there faces. */
export function slotPosition(
  wall: Wall,
  slot: number,
  slotsPerWall: number,
): { x: number; z: number; rotationY: number } {
  const half = roomSize(slotsPerWall) / 2 - PICTURE_INSET;
  const offset = slotOffset(slot, slotsPerWall);
  // A plane faces +z by default; turning it by θ about y points it at (sin θ, 0, cos θ).
  switch (wall) {
    case "n": // facing north, left is west (-x); the picture faces south (+z)
      return { x: offset, z: -half, rotationY: 0 };
    case "s": // facing south, left is east (+x); the picture faces north (-z)
      return { x: -offset, z: half, rotationY: Math.PI };
    case "w": // facing west, left is south (+z); the picture faces east (+x)
      return { x: -half, z: -offset, rotationY: Math.PI / 2 };
    case "e": // facing east, left is north (-z); the picture faces west (-x)
      return { x: half, z: offset, rotationY: -Math.PI / 2 };
  }
}

/**
 * Every usable position in auto-layout's fill order: the left wall as you walk in
 * (west), then the far wall, then the right wall, then the wall behind you, each from
 * its left. That walks the room once, clockwise, starting beside the entrance.
 */
function fillOrder(slotsPerWall: number, hasEntrance: boolean, hasExit: boolean): WallSlot[] {
  const slots: WallSlot[] = [];
  for (const wall of WALLS) {
    for (let slot = 0; slot < slotsPerWall; slot += 1) {
      if (!isDoorSlot(wall, slot, slotsPerWall, hasEntrance, hasExit)) slots.push({ wall, slot });
    }
  }
  return slots;
}

const slotKey = (wall: Wall, slot: number) => `${wall}${slot}`;

/**
 * Lays out one room.
 *
 * The room is sized for its picture count, never for its pins, so pinning cannot make
 * a room grow. Pinned pictures are placed first, in the room's order; a pin whose
 * position doesn't exist (the room shrank), is a doorway, or was taken by an earlier
 * pin is ignored and reported in `ignoredPinIds`. Everything else fills the free
 * positions in fill order. Capacity always covers the count, so every picture hangs.
 */
export function layoutRoom(
  pictures: readonly RoomPicture[],
  hasEntrance: boolean,
  hasExit: boolean,
): RoomLayout {
  const ordered = [...pictures].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
  const slotsPerWall = slotsPerWallFor(ordered.length, hasEntrance, hasExit);
  const taken = new Set<string>();
  const placed = new Map<number, PicturePlacement>();
  const ignoredPinIds: number[] = [];

  const place = (picture: RoomPicture, wall: Wall, slot: number, pinned: boolean) => {
    taken.add(slotKey(wall, slot));
    placed.set(picture.id, {
      pictureId: picture.id,
      relativePath: picture.relativePath,
      note: picture.note,
      wall,
      slot,
      pinned,
      ...slotPosition(wall, slot, slotsPerWall),
    });
  };

  for (const picture of ordered) {
    if (picture.pinWall === "") continue;
    const { pinWall: wall, pinSlot: slot } = picture;
    const usable =
      slot < slotsPerWall &&
      !isDoorSlot(wall, slot, slotsPerWall, hasEntrance, hasExit) &&
      !taken.has(slotKey(wall, slot));
    if (usable) place(picture, wall, slot, true);
    else ignoredPinIds.push(picture.id);
  }

  const free = fillOrder(slotsPerWall, hasEntrance, hasExit).filter(
    ({ wall, slot }) => !taken.has(slotKey(wall, slot)),
  );
  let next = 0;
  for (const picture of ordered) {
    if (placed.has(picture.id)) continue;
    const target = free[next];
    next += 1;
    place(picture, target.wall, target.slot, false);
  }

  return {
    slotsPerWall,
    size: roomSize(slotsPerWall),
    hasEntrance,
    hasExit,
    // In the room's order, so the viewer pages through pictures as the editor lists them.
    placements: ordered.map((picture) => placed.get(picture.id)!),
    freeSlots: free.slice(next),
    ignoredPinIds,
  };
}

/** Lays out every room and strings them together, first room at the origin. */
export function layoutExhibition(rooms: readonly RoomWithPictures[]): ExhibitionLayout {
  const ordered = [...rooms].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
  let centerZ = 0;
  let previousHalf = 0;

  const placedRooms = ordered.map((room, index) => {
    const layout = layoutRoom(room.pictures, index > 0, index < ordered.length - 1);
    const half = layout.size / 2;
    if (index > 0) centerZ -= previousHalf + half;
    previousHalf = half;
    return { roomId: room.id, name: room.name, centerZ, layout };
  });

  return {
    rooms: placedRooms,
    wallHeight: WALL_HEIGHT,
    doorWidth: DOOR_WIDTH,
    doorHeight: DOOR_HEIGHT,
    pictureCenterY: PICTURE_CENTER_Y,
    pictureMaxWidth: PICTURE_MAX_WIDTH,
    pictureMaxHeight: PICTURE_MAX_HEIGHT,
  };
}

/** Where a visit starts: just inside the first room's south wall, facing north. */
export function startPoint(layout: ExhibitionLayout): FloorPoint {
  const first = layout.rooms[0];
  if (first === undefined) return { x: 0, z: 0 };
  return { x: 0, z: first.centerZ + first.layout.size / 2 - 1.5 };
}

/** The room whose floor holds this point, or -1. On a shared wall, the earlier room. */
export function roomIndexAt(layout: ExhibitionLayout, point: FloorPoint): number {
  return layout.rooms.findIndex(({ centerZ, layout: room }) => {
    const half = room.size / 2;
    return Math.abs(point.x) <= half && Math.abs(point.z - centerZ) <= half;
  });
}

/** Whether a visitor of radius `radius` may stand here: inside a room, or in a doorway. */
export function isWalkable(
  layout: ExhibitionLayout,
  point: FloorPoint,
  radius = VISITOR_RADIUS,
): boolean {
  const rooms = layout.rooms;
  for (let index = 0; index < rooms.length; index += 1) {
    const { centerZ, layout: room } = rooms[index];
    const half = room.size / 2;
    if (Math.abs(point.x) <= half - radius && Math.abs(point.z - centerZ) <= half - radius) {
      return true;
    }
    // The doorway to the next room: a short passage straddling the shared wall, as
    // wide as the door less the visitor's radius on each side.
    if (index < rooms.length - 1) {
      const wallZ = centerZ - half;
      if (
        Math.abs(point.x) <= layout.doorWidth / 2 - radius &&
        Math.abs(point.z - wallZ) <= radius
      ) {
        return true;
      }
    }
  }
  return false;
}

/**
 * One step of movement, kept out of the walls.
 *
 * Tries the whole step, then each axis alone, so walking diagonally into a wall slides
 * along it instead of stopping dead.
 */
export function constrainMove(
  layout: ExhibitionLayout,
  from: FloorPoint,
  to: FloorPoint,
  radius = VISITOR_RADIUS,
): FloorPoint {
  if (isWalkable(layout, to, radius)) return to;
  const alongX = { x: to.x, z: from.z };
  if (isWalkable(layout, alongX, radius)) return alongX;
  const alongZ = { x: from.x, z: to.z };
  if (isWalkable(layout, alongZ, radius)) return alongZ;
  return from;
}

/** A point pulled inside one room's walkable floor. */
function clampToRoom(
  layout: ExhibitionLayout,
  index: number,
  point: FloorPoint,
  radius: number,
): FloorPoint {
  const { centerZ, layout: room } = layout.rooms[index];
  const limit = room.size / 2 - radius;
  return {
    x: Math.max(-limit, Math.min(limit, point.x)),
    z: Math.max(centerZ - limit, Math.min(centerZ + limit, point.z)),
  };
}

/**
 * The waypoints for "walk to where I tapped".
 *
 * In the same room, straight there. In another room, through each doorway between,
 * lining up in front of every door first so the straight segments never cut a corner
 * into a wall. The target is pulled inside its room, so a tap at the foot of a wall
 * walks up to the wall rather than refusing. Empty when either point is off the plan.
 */
export function planWalk(
  layout: ExhibitionLayout,
  from: FloorPoint,
  target: FloorPoint,
  radius = VISITOR_RADIUS,
): FloorPoint[] {
  const fromIndex = roomIndexAt(layout, from);
  const toIndex = roomIndexAt(layout, target);
  if (fromIndex < 0 || toIndex < 0) return [];

  const destination = clampToRoom(layout, toIndex, target, radius);
  const waypoints: FloorPoint[] = [];
  const step = toIndex > fromIndex ? 1 : -1;

  for (let index = fromIndex; index !== toIndex; index += step) {
    const { centerZ, layout: room } = layout.rooms[index];
    const half = room.size / 2;
    // Going on (+1) leaves through the north wall, toward -z; going back, the south.
    const wallZ = step === 1 ? centerZ - half : centerZ + half;
    waypoints.push({ x: 0, z: wallZ + step * DOOR_APPROACH });
    waypoints.push({ x: 0, z: wallZ - step * DOOR_APPROACH });
  }

  waypoints.push(destination);
  return waypoints;
}
