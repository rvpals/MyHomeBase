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
  DEFAULT_ROOM_SETTINGS,
  FRAME_STYLE_NAMES,
  WALLS,
  type ExhibitionLayout,
  type FloorPoint,
  type FrameStyleName,
  type Furnishing,
  type LibraryPictureResolver,
  type PicturePlacement,
  type PlacedRoom,
  type RoomLayout,
  type RoomPicture,
  type RoomSettings,
  type RoomSize,
  type RoomWithPictures,
  type Wall,
  type WallSlot,
} from "./types";

/** Distance between neighbouring picture positions along a wall. */
export const SLOT_SPACING = 2;
/** Wall left clear at each corner. */
export const CORNER_MARGIN = 1;
/** The fewest positions a wall may have (so a doorway wall still has two). */
const MIN_SLOTS_PER_WALL = 3;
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

/**
 * Positions per wall for each size preset: Small 10 m, Medium 14 m, Large 20 m, Huge
 * 28 m a side. `auto` starts at the smallest room (8 m) and grows to fit.
 */
const SIZE_PRESET_SLOTS: Record<RoomSize, number> = {
  auto: MIN_SLOTS_PER_WALL,
  small: 4,
  medium: 6,
  large: 9,
  huge: 13,
};

/** The fewest positions a wall of a room with this size setting has. */
export function minSlotsFor(size: RoomSize): number {
  return SIZE_PRESET_SLOTS[size];
}

/**
 * The smallest room that holds `count` pictures, no smaller than `minSlots` a wall.
 * A size preset is that minimum: a room fuller than its preset grows.
 */
export function slotsPerWallFor(
  count: number,
  hasEntrance: boolean,
  hasExit: boolean,
  minSlots = MIN_SLOTS_PER_WALL,
): number {
  let slotsPerWall = Math.max(MIN_SLOTS_PER_WALL, minSlots);
  while (roomCapacity(slotsPerWall, hasEntrance, hasExit) < count) slotsPerWall += 1;
  return slotsPerWall;
}

/**
 * The frame a picture gets from the automatic mix: picked by a hash of its path, so a
 * room reads like a real gallery's mix and a picture keeps its frame between visits.
 */
export function mixedFrameFor(relativePath: string): FrameStyleName {
  let hash = 0;
  for (let index = 0; index < relativePath.length; index += 1) {
    hash = (Math.imul(hash, 31) + relativePath.charCodeAt(index)) | 0;
  }
  return FRAME_STYLE_NAMES[Math.abs(hash) % FRAME_STYLE_NAMES.length];
}

/** Rooms at least this wide get a sideboard and a seating group. */
const SEATING_MIN_SIZE = 14;
/** Rooms at least this wide get a second row of benches and a second seating group. */
const LARGE_ROOM_SIZE = 20;
/** Benches stand this far either side of the middle, clear of the door-to-door line. */
const BENCH_OFFSET = 1.7;

/**
 * Where the furniture and plants go.
 *
 * Plants stand in the corners, which no picture uses. Benches run front to back either
 * side of the middle, leaving the line between the doorways clear. Larger rooms add a
 * sideboard against the entrance wall (to the left as you walk in) and armchairs with a
 * side table, facing a side wall's pictures.
 */
export function furnishRoom(size: number, settings: RoomSettings): Furnishing[] {
  const half = size / 2;
  const items: Furnishing[] = [];

  if (settings.plants) {
    const corner = half - 0.5;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        items.push({ kind: "plant", x: sx * corner, z: sz * corner, rotationY: 0, width: 0.6, depth: 0.6 });
      }
    }
  }

  if (settings.furniture) {
    const benchRows = size >= LARGE_ROOM_SIZE ? [-size / 5, size / 5] : [0];
    for (const z of benchRows) {
      for (const sx of [-1, 1]) {
        items.push({ kind: "bench", x: sx * BENCH_OFFSET, z, rotationY: Math.PI / 2, width: 1.6, depth: 0.5 });
      }
    }
    if (size >= SEATING_MIN_SIZE) {
      items.push({ kind: "sideboard", x: -half / 2, z: half - 0.25, rotationY: Math.PI, width: 1.6, depth: 0.45 });
      const sides = size >= LARGE_ROOM_SIZE ? [1, -1] : [1];
      for (const side of sides) {
        const x = side * (half - 2.4);
        // Facing the side wall: +x for the east group, -x for the west.
        const facing = side === 1 ? Math.PI / 2 : -Math.PI / 2;
        items.push({ kind: "armchair", x, z: -0.75, rotationY: facing, width: 0.8, depth: 0.8 });
        items.push({ kind: "side-table", x, z: 0, rotationY: 0, width: 0.5, depth: 0.5 });
        items.push({ kind: "armchair", x, z: 0.75, rotationY: facing, width: 0.8, depth: 0.8 });
      }
    }
  }

  return items;
}

/** A furnishing's footprint on the floor plan, half-widths along x and z. */
function footprint(item: Furnishing): { halfX: number; halfZ: number } {
  const quarterTurned = Math.abs(Math.sin(item.rotationY)) > 0.5;
  return quarterTurned
    ? { halfX: item.depth / 2, halfZ: item.width / 2 }
    : { halfX: item.width / 2, halfZ: item.depth / 2 };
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
  settings: RoomSettings = DEFAULT_ROOM_SETTINGS,
  resolvePicture?: LibraryPictureResolver,
): RoomLayout {
  const ordered = [...pictures].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
  const minSlots = minSlotsFor(settings.size);
  const slotsPerWall = slotsPerWallFor(ordered.length, hasEntrance, hasExit, minSlots);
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
      frameStyle: picture.frameStyle === "" ? mixedFrameFor(picture.relativePath) : picture.frameStyle,
      frameChosen: picture.frameStyle !== "",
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

  const size = roomSize(slotsPerWall);
  // A library picture applies only where its surface is in use: a carpet picture on a
  // carpet floor, a wall picture on textured walls. Gone or wrong-kind resolves to
  // undefined, which draws the room's own pattern.
  const carpetPictureUrl =
    settings.floor === "carpet" && settings.carpetTextureId !== null
      ? resolvePicture?.(settings.carpetTextureId, "carpet")
      : undefined;
  const wallPictureUrl =
    settings.wallMode === "texture" && settings.wallTextureId !== null
      ? resolvePicture?.(settings.wallTextureId, "wall")
      : undefined;
  return {
    slotsPerWall,
    size,
    settings,
    outgrewPreset: settings.size !== "auto" && slotsPerWall > minSlots,
    ...(carpetPictureUrl === undefined ? {} : { carpetPictureUrl }),
    ...(wallPictureUrl === undefined ? {} : { wallPictureUrl }),
    furnishings: furnishRoom(size, settings),
    hasEntrance,
    hasExit,
    // In the room's order, so the viewer pages through pictures as the editor lists them.
    placements: ordered.map((picture) => placed.get(picture.id)!),
    freeSlots: free.slice(next),
    ignoredPinIds,
  };
}

/** Lays out every room and strings them together, first room at the origin. */
export function layoutExhibition(
  rooms: readonly RoomWithPictures[],
  resolvePicture?: LibraryPictureResolver,
): ExhibitionLayout {
  const ordered = [...rooms].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
  let centerZ = 0;
  let previousHalf = 0;

  const placedRooms = ordered.map((room, index) => {
    const layout = layoutRoom(room.pictures, index > 0, index < ordered.length - 1, room.settings, resolvePicture);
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
      // Inside the room: walkable unless it's within a radius of a piece of furniture.
      return !isInFurnishing(rooms[index], point, radius);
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

/** Whether a visitor of `radius` standing here would be inside a piece of furniture. */
function isInFurnishing(room: PlacedRoom, point: FloorPoint, radius: number): boolean {
  return room.layout.furnishings.some((item) => {
    const { halfX, halfZ } = footprint(item);
    return (
      Math.abs(point.x - item.x) < halfX + radius &&
      Math.abs(point.z - (room.centerZ + item.z)) < halfZ + radius
    );
  });
}

/** Whether walking straight from `a` to `b` stays walkable all the way. */
function isClearLine(layout: ExhibitionLayout, a: FloorPoint, b: FloorPoint, radius: number): boolean {
  const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1));
  for (let step = 1; step <= steps; step += 1) {
    const t = step / steps;
    if (!isWalkable(layout, { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }, radius)) {
      return false;
    }
  }
  return true;
}

/**
 * The way from `a` to `b` in one room, going round furniture if it's in the way: by
 * the shortest single corner of a piece (just outside its reach) from which both legs
 * are clear. Furniture stands apart, so one corner is enough in practice; if none
 * works, the walk goes straight and slides along whatever it meets.
 */
function routeAround(
  layout: ExhibitionLayout,
  a: FloorPoint,
  b: FloorPoint,
  radius: number,
): FloorPoint[] {
  if (isClearLine(layout, a, b, radius)) return [b];
  const index = roomIndexAt(layout, b);
  const room = layout.rooms[index];
  if (room === undefined) return [b];

  const distance = (p: FloorPoint, q: FloorPoint) => Math.hypot(q.x - p.x, q.z - p.z);
  const margin = radius + 0.15;
  let best: { vias: FloorPoint[]; length: number } | undefined;
  const consider = (vias: FloorPoint[]) => {
    const points = [a, ...vias, b];
    let length = 0;
    for (let index = 1; index < points.length; index += 1) {
      if (!isClearLine(layout, points[index - 1], points[index], radius)) return;
      length += distance(points[index - 1], points[index]);
    }
    if (best === undefined || length < best.length) best = { vias, length };
  };

  for (const item of room.layout.furnishings) {
    const { halfX, halfZ } = footprint(item);
    const corners: FloorPoint[] = [];
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const corner = { x: item.x + sx * (halfX + margin), z: room.centerZ + item.z + sz * (halfZ + margin) };
        if (isWalkable(layout, corner, radius)) corners.push(corner);
      }
    }
    // Round one corner, or along one side by two (passing the length of a bench).
    for (const corner of corners) consider([corner]);
    for (const first of corners) {
      for (const second of corners) if (first !== second) consider([first, second]);
    }
  }
  return best === undefined ? [b] : [...best.vias, b];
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
  // A tap on the floor under a piece of furniture goes nowhere.
  if (!isWalkable(layout, destination, radius)) return [];

  const legs: FloorPoint[] = [];
  const step = toIndex > fromIndex ? 1 : -1;
  for (let index = fromIndex; index !== toIndex; index += step) {
    const { centerZ, layout: room } = layout.rooms[index];
    const half = room.size / 2;
    // Going on (+1) leaves through the north wall, toward -z; going back, the south.
    const wallZ = step === 1 ? centerZ - half : centerZ + half;
    legs.push({ x: 0, z: wallZ + step * DOOR_APPROACH });
    legs.push({ x: 0, z: wallZ - step * DOOR_APPROACH });
  }
  legs.push(destination);

  // Each leg goes round any furniture standing in its way.
  const waypoints: FloorPoint[] = [];
  let legStart = from;
  for (const next of legs) {
    waypoints.push(...routeAround(layout, legStart, next, radius));
    legStart = next;
  }
  return waypoints;
}
