// Library View's floor plan (2026-12-30, Min: "arrange them in aisles", "add some random
// furniture"): where every room, stack of shelves and piece of furniture stands, where a
// visitor may stand, and how to walk round the stacks to a tapped point.
//
// Pure functions over plain data. Rooms run one after another toward -z, joined by
// doorways in the middle of the shared wall; the visitor walks in through the south
// (+z) wall facing north. Coordinates are metres; each room is centred on (0, centerZ).
//
//                 north wall (doorway to the next room)
//      ┌──────────────────────────────────────────────┐
//      │              north cross-aisle               │
//      │  ═══════════ stack ═══   ═══ stack ═══════   │   each stack: three bookcases
//      │       aisle              walkway    aisle    │   back to back, cards on both
//      │  ═══════════ stack ═══   ═══ stack ═══════   │   faces, running out from the
//      │                                              │   central walkway
//      │  reading corner         │      reading corner│   (couch, armchair, rug, lamp,
//      └──────────────────── doorway ─────────────────┘    table and chairs, plants)
//
// The walls stay clear of shelves (Min, 2026-12-30): the stacks stand in aisles in the
// middle, the furniture by the walls at the entrance end. Stacks run perpendicular to
// the walkway, so every aisle opens onto it, the way a real library's do.

/** A point on the floor plan. */
export interface FloorPoint {
  x: number;
  z: number;
}

/** An axis-aligned rectangle on the floor. */
export interface FloorRect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export const DOOR_WIDTH = 2;
export const DOOR_HEIGHT = 2.6;
/** Half the central walkway's width: stacks start this far either side of the centre line. */
export const WALKWAY_HALF = 1.5;
/** One bookcase: its width along the stack, and how far it stands out from its back. */
export const BOOKCASE_WIDTH = 1.7;
export const BOOKCASE_DEPTH = 0.35;
/** Width of an aisle between two stacks, and of the cross-aisle by the north wall. */
export const AISLE_WIDTH = 1.6;
/** The side aisle between a stack's outer end and the wall. */
const SIDE_AISLE = 1.4;
/** Depth of the reading corner between the entrance wall and the first stacks. */
export const ENTRANCE_ZONE = 4.5;

/**
 * How big a room is (Library settings, migration 0225): wider — more bookcases to a
 * stack — and taller. The depth still grows with the cards a room holds. Medium is the
 * room as first built, and what a room with no settings gets.
 */
export type LibraryRoomSize = "small" | "medium" | "large" | "huge";

export const LIBRARY_ROOM_SIZES: readonly LibraryRoomSize[] = ["small", "medium", "large", "huge"];

/** Bookcases per stack, end to end (each has a face on both sides), and the ceiling. */
export const ROOM_SIZE_SHAPES: Record<LibraryRoomSize, { bookcasesPerStack: number; wallHeight: number }> = {
  small: { bookcasesPerStack: 2, wallHeight: 2.8 },
  medium: { bookcasesPerStack: 3, wallHeight: 3.2 },
  large: { bookcasesPerStack: 4, wallHeight: 3.6 },
  huge: { bookcasesPerStack: 6, wallHeight: 4.2 },
};

/** East–west width of a room of this size: walkway, a stack each side, a side aisle each side. */
export function roomWidth(size: LibraryRoomSize): number {
  return 2 * (WALKWAY_HALF + ROOM_SIZE_SHAPES[size].bookcasesPerStack * BOOKCASE_WIDTH + SIDE_AISLE);
}

/** Faces per row of stacks: two stacks (west, east), two faces each, a face per bookcase. */
export function facesPerRow(size: LibraryRoomSize = "medium"): number {
  return 2 * 2 * ROOM_SIZE_SHAPES[size].bookcasesPerStack;
}
/** The visitor's radius: how close to a wall, a stack or a sofa they may stand. */
export const VISITOR_RADIUS = 0.35;
/** Grid spacing for tap-to-walk's path search. */
export const WALK_GRID_STEP = 0.25;

const STACK_DEPTH = BOOKCASE_DEPTH * 2;
const ROW_PITCH = STACK_DEPTH + AISLE_WIDTH;

export type FurnitureKind =
  | "couch"
  | "armchair"
  | "coffee-table"
  | "rug"
  | "floor-lamp"
  | "plant"
  | "reading-table"
  | "chair";

/**
 * Each piece's size: `width` along its own x, `depth` along its own z (its front faces
 * +z), `height` up. The walk-through builds each piece to exactly this box, so what you
 * bump into is what you see.
 */
export const FURNITURE_SIZES: Record<FurnitureKind, { width: number; depth: number; height: number }> = {
  couch: { width: 2.2, depth: 0.9, height: 0.85 },
  armchair: { width: 0.9, depth: 0.9, height: 0.9 },
  "coffee-table": { width: 1.1, depth: 0.6, height: 0.42 },
  rug: { width: 3, depth: 2.4, height: 0.01 },
  "floor-lamp": { width: 0.4, depth: 0.4, height: 1.6 },
  plant: { width: 0.5, depth: 0.5, height: 1.2 },
  "reading-table": { width: 1.8, depth: 0.9, height: 0.75 },
  chair: { width: 0.5, depth: 0.5, height: 0.9 },
};

/** Furniture you walk over rather than round. */
const FLAT: ReadonlySet<FurnitureKind> = new Set(["rug"]);

export interface FurniturePiece {
  kind: FurnitureKind;
  x: number;
  z: number;
  /** A quarter turn about y, as radians; the piece's front faces +z at 0. */
  rotationY: number;
  /** Which of the walk-through's few colourways to wear: 0, 1 or 2. */
  tone: number;
}

/** One face of one bookcase: where it stands and which way it faces. */
export interface ShelfFace {
  /** Position in the room's reading order — the order cards fill faces in. */
  faceIndex: number;
  /** The middle of the bookcase's back, on the stack's centre line. */
  x: number;
  z: number;
  /** 0 faces south (+z), π faces north. */
  rotationY: number;
}

/** One stack: three bookcases back to back, so six faces. */
export interface ShelfStack {
  rect: FloorRect;
  /** Its faces' `faceIndex`es, in reading order. */
  faceIndices: number[];
  /** The end panel on the walkway: where it is and which way it faces. */
  end: FloorPoint & { rotationY: number };
}

/**
 * The movie projector (Library settings, migration 0228): a screen on the reading
 * corner's side wall, across the room from the couch, a projector hanging from the
 * ceiling, and the spot a visitor is walked to when a film starts, facing the screen.
 * In the room's own coordinates, like the furniture.
 */
export interface ProjectorPlan {
  /** The screen's centre, just off the wall; `rotationY` turns its face (+z at 0) into the room. */
  screen: { x: number; y: number; z: number; width: number; height: number; rotationY: number };
  /** The projector's lens, under the ceiling. */
  projector: { x: number; y: number; z: number };
  /** Where the visitor is walked to when a film starts. */
  seat: FloorPoint;
}

/** The screen: 16:9, as wide as fits the reading corner with a little wall either side. */
export const PROJECTOR_SCREEN_WIDTH = 3.6;
export const PROJECTOR_SCREEN_HEIGHT = (PROJECTOR_SCREEN_WIDTH * 9) / 16;
/** How far from the screen the visitor is seated (Min, 2027-01-01: walk me to it). */
const SEAT_DISTANCE = 6;

/**
 * One room. `faces`, `stacks` and `furniture` are in the room's OWN coordinates (z from
 * its centre: add `centerZ` to place them); `obstacles` are already on the whole plan.
 */
export interface LibraryRoomPlan {
  name: string;
  centerZ: number;
  /** East–west (x). */
  width: number;
  /** North–south (z). */
  depth: number;
  /** Floor to ceiling. */
  wallHeight: number;
  hasEntrance: boolean;
  hasExit: boolean;
  faces: ShelfFace[];
  stacks: ShelfStack[];
  furniture: FurniturePiece[];
  /** The movie projector, when the room has one switched on (0228). */
  projector?: ProjectorPlan;
  /** Everything a visitor walks round: the stacks and the furniture that isn't flat. */
  obstacles: FloorRect[];
}

export interface LibraryFloorPlan {
  rooms: LibraryRoomPlan[];
  /** The tallest room's ceiling. */
  wallHeight: number;
  /** The widest room's width: the walk grid spans it. */
  width: number;
  doorWidth: number;
  doorHeight: number;
}

/** A small seeded random, so a room's furniture is the same on every visit. */
function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Rows of stacks a room of `size` needs for `faceCount` faces: at least one. */
export function rowsFor(faceCount: number, size: LibraryRoomSize = "medium"): number {
  return Math.max(1, Math.ceil(faceCount / facesPerRow(size)));
}

/** North–south depth of a room with `rows` rows of stacks. */
export function roomDepth(rows: number): number {
  return ENTRANCE_ZONE + rows * ROW_PITCH;
}

/** The floor a piece of furniture covers, turned by its rotation. */
export function furnitureRect(piece: FurniturePiece, centerZ = 0): FloorRect {
  const size = FURNITURE_SIZES[piece.kind];
  const quarter = Math.round(piece.rotationY / (Math.PI / 2));
  const turned = Math.abs(quarter) % 2 === 1;
  const halfX = (turned ? size.depth : size.width) / 2;
  const halfZ = (turned ? size.width : size.depth) / 2;
  return { minX: piece.x - halfX, maxX: piece.x + halfX, minZ: centerZ + piece.z - halfZ, maxZ: centerZ + piece.z + halfZ };
}

/**
 * The reading corners: one each side of the walkway at the entrance end, a lounge
 * (couch, coffee table, armchair on a rug, a lamp) on one side and a reading table with
 * chairs on the other, which side seeded per room. Plants in some corners. Coordinates
 * are the room's own (z relative to its centre).
 */
function furnishRoom(roomIndex: number, depth: number, width: number): { pieces: FurniturePiece[]; loungeSide: -1 | 1 } {
  const random = seededRandom(1013 + roomIndex * 7919);
  const south = depth / 2;
  const north = -depth / 2;
  // Every piece is placed from the outer wall in, so a corner keeps its shape in a room
  // of any size; the same draws are made at every size, so only the room changes.
  const outer = width / 2;
  const tone = () => Math.floor(random() * 3);
  const pieces: FurniturePiece[] = [];
  const loungeSide = random() < 0.5 ? -1 : 1;
  const midZ = south - ENTRANCE_ZONE / 2 - 0.15;

  for (const side of [-1, 1] as const) {
    // Facing toward the walkway is a turn of -side·π/2; toward the outer wall, +side·π/2.
    const inward = (-side * Math.PI) / 2;
    const outward = (side * Math.PI) / 2;
    if (side === loungeSide) {
      const fabric = tone();
      pieces.push(
        { kind: "rug", x: side * (outer - 2.4), z: midZ, rotationY: 0, tone: tone() },
        { kind: "couch", x: side * (outer - 0.5), z: midZ, rotationY: inward, tone: fabric },
        { kind: "coffee-table", x: side * (outer - 1.7), z: midZ, rotationY: inward, tone: 0 },
        { kind: "armchair", x: side * (outer - 3.4), z: midZ, rotationY: outward, tone: random() < 0.5 ? fabric : tone() },
        { kind: "floor-lamp", x: side * (outer - 0.45), z: midZ - 1.5, rotationY: 0, tone: 0 },
      );
    } else {
      pieces.push(
        { kind: "rug", x: side * (outer - 3), z: midZ, rotationY: Math.PI / 2, tone: tone() },
        { kind: "reading-table", x: side * (outer - 3), z: midZ, rotationY: 0, tone: 0 },
        { kind: "chair", x: side * (outer - 3.5), z: midZ - 0.75, rotationY: 0, tone: 0 },
        { kind: "chair", x: side * (outer - 2.5), z: midZ - 0.75, rotationY: 0, tone: 0 },
        { kind: "chair", x: side * (outer - 3.5), z: midZ + 0.75, rotationY: Math.PI, tone: 0 },
        { kind: "chair", x: side * (outer - 2.5), z: midZ + 0.75, rotationY: Math.PI, tone: 0 },
        { kind: "floor-lamp", x: side * (outer - 0.45), z: midZ, rotationY: 0, tone: 0 },
      );
    }
    // A plant in the corner by the entrance, sometimes one by the walkway too.
    pieces.push({ kind: "plant", x: side * (outer - 0.45), z: south - 0.45, rotationY: 0, tone: tone() });
    if (random() < 0.5) pieces.push({ kind: "plant", x: side * 2.4, z: south - 0.45, rotationY: 0, tone: tone() });
    // And, now and then, one at the far end of the side aisle.
    if (random() < 0.6) pieces.push({ kind: "plant", x: side * (outer - 0.45), z: north + 0.45, rotationY: 0, tone: tone() });
  }
  return { pieces, loungeSide };
}

/**
 * The movie projector for a room `depth` × `width` whose couch is on `loungeSide`: the
 * screen on the opposite side wall, centred on the reading corner, the seat
 * `SEAT_DISTANCE` out from it and the projector a metre behind the seat, under the
 * ceiling. The same whether or not the furniture is shown.
 */
export function planProjector(depth: number, width: number, wallHeight: number, loungeSide: -1 | 1): ProjectorPlan {
  const screenSide = -loungeSide;
  const outer = width / 2;
  // Centred in the reading corner, a little north of its middle, clear of the plant
  // standing in the corner by the entrance.
  const z = depth / 2 - 2.55;
  const y = Math.min(1.9, wallHeight - 0.2 - PROJECTOR_SCREEN_HEIGHT / 2);
  const seatX = screenSide * (outer - SEAT_DISTANCE);
  return {
    screen: {
      x: screenSide * (outer - 0.03),
      y,
      z,
      width: PROJECTOR_SCREEN_WIDTH,
      height: PROJECTOR_SCREEN_HEIGHT,
      // Facing back into the room, away from its wall.
      rotationY: (-screenSide * Math.PI) / 2,
    },
    projector: { x: seatX - screenSide, y: wallHeight - 0.4, z },
    seat: { x: seatX, z },
  };
}

/**
 * Lays out one room with `faceCount` faces' worth of cards (more faces stand empty, to
 * finish the row). Rows fill from the entrance north; in a row, west stack then east.
 * In a stack the reading order goes round it: its south faces from the walkway outward,
 * then its north faces back toward the walkway.
 */
function layoutLibraryRoom(roomIndex: number, room: LibraryRoomInput, hasEntrance: boolean, hasExit: boolean) {
  const { name, faceCount } = room;
  const size = room.size ?? "medium";
  const bookcasesPerStack = ROOM_SIZE_SHAPES[size].bookcasesPerStack;
  const stackLength = BOOKCASE_WIDTH * bookcasesPerStack;
  const width = roomWidth(size);
  const rows = rowsFor(faceCount, size);
  const depth = roomDepth(rows);
  const faces: ShelfFace[] = [];
  const stacks: ShelfStack[] = [];

  for (let row = 0; row < rows; row += 1) {
    const stackZ = depth / 2 - ENTRANCE_ZONE - BOOKCASE_DEPTH - row * ROW_PITCH;
    for (const side of [-1, 1] as const) {
      const faceIndices: number[] = [];
      const along = (unit: number) => side * (WALKWAY_HALF + BOOKCASE_WIDTH * (unit + 0.5));
      for (let unit = 0; unit < bookcasesPerStack; unit += 1) {
        faceIndices.push(faces.length);
        faces.push({ faceIndex: faces.length, x: along(unit), z: stackZ, rotationY: 0 });
      }
      for (let unit = bookcasesPerStack - 1; unit >= 0; unit -= 1) {
        faceIndices.push(faces.length);
        faces.push({ faceIndex: faces.length, x: along(unit), z: stackZ, rotationY: Math.PI });
      }
      const near = side * WALKWAY_HALF;
      const far = side * (WALKWAY_HALF + stackLength);
      stacks.push({
        rect: {
          minX: Math.min(near, far),
          maxX: Math.max(near, far),
          minZ: stackZ - BOOKCASE_DEPTH,
          maxZ: stackZ + BOOKCASE_DEPTH,
        },
        faceIndices,
        end: { x: near, z: stackZ, rotationY: (-side * Math.PI) / 2 },
      });
    }
  }

  // The Furniture and Potted plants switches (0225) leave pieces out; the rest stand
  // where they would anyway.
  const wallHeight = ROOM_SIZE_SHAPES[size].wallHeight;
  const { pieces, loungeSide } = furnishRoom(roomIndex, depth, width);
  const projector = room.showProjector === true ? planProjector(depth, width, wallHeight, loungeSide) : undefined;
  const furniture = pieces.filter((piece) => {
    // The floor lamp by the screen's wall would stand in front of it.
    if (projector !== undefined && piece.kind === "floor-lamp" && Math.sign(piece.x) === Math.sign(projector.screen.x)) return false;
    return piece.kind === "plant" ? room.showPlants !== false : room.showFurniture !== false;
  });
  return { name, width, depth, wallHeight, hasEntrance, hasExit, faces, stacks, furniture, projector };
}

/** One room to lay out: its name, how many faces of cards, and its settings. */
export interface LibraryRoomInput {
  name: string;
  faceCount: number;
  /** Default medium. */
  size?: LibraryRoomSize;
  /** Default true: couch, chairs, tables, rugs, lamps. */
  showFurniture?: boolean;
  /** Default true. */
  showPlants?: boolean;
  /** Default false: a movie projector and its screen (0228). */
  showProjector?: boolean;
}

/** Lays out every room in order and strings them together, the first room at the origin. */
export function planLibraryRooms(rooms: readonly LibraryRoomInput[]): LibraryFloorPlan {
  let centerZ = 0;
  let previousHalf = 0;
  const planned = rooms.map((room, index): LibraryRoomPlan => {
    const laid = layoutLibraryRoom(index, room, index > 0, index < rooms.length - 1);
    const half = laid.depth / 2;
    if (index > 0) centerZ -= previousHalf + half;
    previousHalf = half;
    const shift = (rect: FloorRect): FloorRect => ({ ...rect, minZ: rect.minZ + centerZ, maxZ: rect.maxZ + centerZ });
    const obstacles = [
      ...laid.stacks.map((stack) => shift(stack.rect)),
      ...laid.furniture.filter((piece) => !FLAT.has(piece.kind)).map((piece) => furnitureRect(piece, centerZ)),
    ];
    return { ...laid, centerZ, obstacles };
  });
  return {
    rooms: planned,
    wallHeight: Math.max(ROOM_SIZE_SHAPES.medium.wallHeight, ...planned.map((room) => room.wallHeight)),
    width: Math.max(roomWidth("medium"), ...planned.map((room) => room.width)),
    doorWidth: DOOR_WIDTH,
    doorHeight: DOOR_HEIGHT,
  };
}

/** Where a visit (or a jump to a room) starts: in the walkway just inside its entrance. */
export function libraryEntrance(plan: LibraryFloorPlan, index: number): FloorPoint {
  const room = plan.rooms[index];
  if (room === undefined) return { x: 0, z: 0 };
  return { x: 0, z: room.centerZ + room.depth / 2 - 1.5 };
}

/** The room whose floor holds this point, or -1. On a shared wall, the earlier room. */
export function libraryRoomIndexAt(plan: LibraryFloorPlan, point: FloorPoint): number {
  return plan.rooms.findIndex(
    (room) => Math.abs(point.x) <= room.width / 2 && Math.abs(point.z - room.centerZ) <= room.depth / 2,
  );
}

/** Whether a visitor of `radius` may stand here: in a room or a doorway, clear of every obstacle. */
export function isLibraryWalkable(plan: LibraryFloorPlan, point: FloorPoint, radius = VISITOR_RADIUS): boolean {
  let isOnFloor = false;
  for (let index = 0; index < plan.rooms.length && !isOnFloor; index += 1) {
    const room = plan.rooms[index];
    const halfZ = room.depth / 2;
    if (Math.abs(point.x) <= room.width / 2 - radius && Math.abs(point.z - room.centerZ) <= halfZ - radius) {
      isOnFloor = true;
    } else if (room.hasExit) {
      // The doorway: a short passage straddling the north wall.
      const wallZ = room.centerZ - halfZ;
      isOnFloor = Math.abs(point.x) <= plan.doorWidth / 2 - radius && Math.abs(point.z - wallZ) <= radius;
    }
  }
  if (!isOnFloor) return false;
  return plan.rooms.every((room) =>
    room.obstacles.every(
      (rect) =>
        point.x <= rect.minX - radius ||
        point.x >= rect.maxX + radius ||
        point.z <= rect.minZ - radius ||
        point.z >= rect.maxZ + radius,
    ),
  );
}

/** One step of movement, kept out of walls and obstacles; slides along them on a diagonal. */
export function constrainLibraryMove(
  plan: LibraryFloorPlan,
  from: FloorPoint,
  to: FloorPoint,
  radius = VISITOR_RADIUS,
): FloorPoint {
  if (isLibraryWalkable(plan, to, radius)) return to;
  const alongX = { x: to.x, z: from.z };
  if (isLibraryWalkable(plan, alongX, radius)) return alongX;
  const alongZ = { x: from.x, z: to.z };
  if (isLibraryWalkable(plan, alongZ, radius)) return alongZ;
  return from;
}

/** Which grid cells a visitor may stand in, for tap-to-walk. Build once per plan. */
export interface WalkGrid {
  originX: number;
  originZ: number;
  columns: number;
  rows: number;
  step: number;
  radius: number;
  walkable: Uint8Array;
}

export function buildWalkGrid(plan: LibraryFloorPlan, radius = VISITOR_RADIUS, step = WALK_GRID_STEP): WalkGrid {
  const first = plan.rooms[0];
  const last = plan.rooms[plan.rooms.length - 1];
  const originX = -plan.width / 2;
  const originZ = last === undefined ? 0 : last.centerZ - last.depth / 2;
  const maxZ = first === undefined ? 0 : first.centerZ + first.depth / 2;
  const columns = Math.max(1, Math.ceil(plan.width / step));
  const rows = Math.max(1, Math.ceil((maxZ - originZ) / step));
  const walkable = new Uint8Array(columns * rows);
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const point = { x: originX + (column + 0.5) * step, z: originZ + (row + 0.5) * step };
      walkable[row * columns + column] = isLibraryWalkable(plan, point, radius) ? 1 : 0;
    }
  }
  return { originX, originZ, columns, rows, step, radius, walkable };
}

/**
 * Whether the straight line between two points stays walkable, checked every 5cm with
 * a few centimetres to spare, so a shortened leg never clips a table's corner between
 * two checks.
 */
function hasClearLine(plan: LibraryFloorPlan, from: FloorPoint, to: FloorPoint, radius: number): boolean {
  const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / 0.05));
  for (let index = 1; index < steps; index += 1) {
    const t = index / steps;
    if (!isLibraryWalkable(plan, { x: from.x + (to.x - from.x) * t, z: from.z + (to.z - from.z) * t }, radius + 0.03)) {
      return false;
    }
  }
  return true;
}

/**
 * The waypoints for "walk to where I tapped", round stacks and furniture.
 *
 * A* over the grid (eight ways, never cutting a blocked corner), then shortened to the
 * fewest straight legs that stay clear. A target inside a sofa or a stack walks to the
 * nearest place a visitor can stand. Empty when no way exists or the visitor is already
 * there.
 */
export function planLibraryWalk(plan: LibraryFloorPlan, grid: WalkGrid, from: FloorPoint, target: FloorPoint): FloorPoint[] {
  const { columns, rows, step, walkable, radius } = grid;
  const cellOf = (point: FloorPoint) => {
    const column = Math.min(columns - 1, Math.max(0, Math.floor((point.x - grid.originX) / step)));
    const row = Math.min(rows - 1, Math.max(0, Math.floor((point.z - grid.originZ) / step)));
    return row * columns + column;
  };
  const centreOf = (cell: number): FloorPoint => ({
    x: grid.originX + ((cell % columns) + 0.5) * step,
    z: grid.originZ + (Math.floor(cell / columns) + 0.5) * step,
  });
  /** The walkable cell nearest a point, searching outward ring by ring. */
  const nearestWalkable = (point: FloorPoint): number | undefined => {
    const start = cellOf(point);
    if (walkable[start] === 1) return start;
    const startColumn = start % columns;
    const startRow = Math.floor(start / columns);
    for (let ring = 1; ring < 40; ring += 1) {
      let best: number | undefined;
      let bestDistance = Infinity;
      for (let dr = -ring; dr <= ring; dr += 1) {
        for (let dc = -ring; dc <= ring; dc += 1) {
          if (Math.max(Math.abs(dr), Math.abs(dc)) !== ring) continue;
          const row = startRow + dr;
          const column = startColumn + dc;
          if (row < 0 || row >= rows || column < 0 || column >= columns) continue;
          const cell = row * columns + column;
          if (walkable[cell] !== 1) continue;
          const centre = centreOf(cell);
          const distance = Math.hypot(centre.x - point.x, centre.z - point.z);
          if (distance < bestDistance) {
            best = cell;
            bestDistance = distance;
          }
        }
      }
      if (best !== undefined) return best;
    }
    return undefined;
  };

  const startCell = nearestWalkable(from);
  const goalCell = nearestWalkable(target);
  if (startCell === undefined || goalCell === undefined) return [];
  const destination = isLibraryWalkable(plan, target, radius) ? target : centreOf(goalCell);

  // A*, with a binary heap on f = g + straight-line distance.
  const g = new Float64Array(columns * rows).fill(Infinity);
  const cameFrom = new Int32Array(columns * rows).fill(-1);
  const closed = new Uint8Array(columns * rows);
  const goalColumn = goalCell % columns;
  const goalRow = Math.floor(goalCell / columns);
  const heuristic = (cell: number) => Math.hypot((cell % columns) - goalColumn, Math.floor(cell / columns) - goalRow);
  const heap: [number, number][] = [];
  const push = (entry: [number, number]) => {
    heap.push(entry);
    let index = heap.length - 1;
    while (index > 0) {
      const parent = (index - 1) >> 1;
      if (heap[parent][0] <= heap[index][0]) break;
      [heap[parent], heap[index]] = [heap[index], heap[parent]];
      index = parent;
    }
  };
  const pop = (): [number, number] => {
    const top = heap[0];
    const lastEntry = heap.pop()!;
    if (heap.length > 0) {
      heap[0] = lastEntry;
      let index = 0;
      for (;;) {
        const left = index * 2 + 1;
        const right = left + 1;
        let smallest = index;
        if (left < heap.length && heap[left][0] < heap[smallest][0]) smallest = left;
        if (right < heap.length && heap[right][0] < heap[smallest][0]) smallest = right;
        if (smallest === index) break;
        [heap[smallest], heap[index]] = [heap[index], heap[smallest]];
        index = smallest;
      }
    }
    return top;
  };

  g[startCell] = 0;
  push([heuristic(startCell), startCell]);
  let found = false;
  while (heap.length > 0) {
    const [, cell] = pop();
    if (closed[cell] === 1) continue;
    if (cell === goalCell) {
      found = true;
      break;
    }
    closed[cell] = 1;
    const column = cell % columns;
    const row = Math.floor(cell / columns);
    for (let dr = -1; dr <= 1; dr += 1) {
      for (let dc = -1; dc <= 1; dc += 1) {
        if (dr === 0 && dc === 0) continue;
        const nextRow = row + dr;
        const nextColumn = column + dc;
        if (nextRow < 0 || nextRow >= rows || nextColumn < 0 || nextColumn >= columns) continue;
        const next = nextRow * columns + nextColumn;
        if (walkable[next] !== 1 || closed[next] === 1) continue;
        // A diagonal only when both cells beside it are open: never cut a corner.
        if (dr !== 0 && dc !== 0 && (walkable[row * columns + nextColumn] !== 1 || walkable[nextRow * columns + column] !== 1)) {
          continue;
        }
        const cost = g[cell] + (dr !== 0 && dc !== 0 ? Math.SQRT2 : 1);
        if (cost < g[next]) {
          g[next] = cost;
          cameFrom[next] = cell;
          push([cost + heuristic(next), next]);
        }
      }
    }
  }
  if (!found) return [];

  const cells: number[] = [];
  for (let cell = goalCell; cell !== -1; cell = cameFrom[cell]) cells.push(cell);
  cells.reverse();
  const route = [from, ...cells.slice(1, -1).map(centreOf), destination];

  // String-pull: from each point, jump to the farthest later point in clear sight.
  const waypoints: FloorPoint[] = [];
  let anchor = 0;
  while (anchor < route.length - 1) {
    let next = route.length - 1;
    while (next > anchor + 1 && !hasClearLine(plan, route[anchor], route[next], radius)) next -= 1;
    waypoints.push(route[next]);
    anchor = next;
  }
  return waypoints;
}
