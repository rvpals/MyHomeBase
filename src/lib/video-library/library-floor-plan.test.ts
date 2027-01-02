// Library View's floor plan: stacks in aisles, furniture, walking and tap-to-walk.

import { describe, expect, it } from "vitest";
import {
  buildWalkGrid,
  constrainLibraryMove,
  facesPerRow,
  isLibraryWalkable,
  libraryEntrance,
  libraryRoomIndexAt,
  planLibraryRooms,
  planLibraryWalk,
  roomDepth,
  roomWidth,
  rowsFor,
  WALKWAY_HALF,
  type FloorPoint,
  type FloorRect,
  type LibraryFloorPlan,
} from "./library-floor-plan";

const THREE_ROOMS = [
  { name: "Performers", faceCount: facesPerRow() + 1 },
  { name: "Category", faceCount: 3 },
  { name: "Video ID", faceCount: 0 },
];

const overlaps = (a: FloorRect, b: FloorRect) =>
  a.minX < b.maxX && b.minX < a.maxX && a.minZ < b.maxZ && b.minZ < a.maxZ;

/** Every leg of a walk stays walkable, checked every 5cm. */
function walkStaysClear(plan: LibraryFloorPlan, from: FloorPoint, waypoints: FloorPoint[]): boolean {
  let at = from;
  for (const next of waypoints) {
    const steps = Math.max(1, Math.ceil(Math.hypot(next.x - at.x, next.z - at.z) / 0.05));
    for (let index = 1; index <= steps; index += 1) {
      const t = index / steps;
      if (!isLibraryWalkable(plan, { x: at.x + (next.x - at.x) * t, z: at.z + (next.z - at.z) * t })) return false;
    }
    at = next;
  }
  return true;
}

describe("planLibraryRooms", () => {
  const plan = planLibraryRooms(THREE_ROOMS);

  it("gives each room enough rows of stacks, at least one, and grows its depth with them", () => {
    expect(rowsFor(0)).toBe(1);
    expect(rowsFor(facesPerRow())).toBe(1);
    expect(rowsFor(facesPerRow() + 1)).toBe(2);
    expect(plan.rooms.map((room) => room.faces.length)).toEqual([facesPerRow() * 2, facesPerRow(), facesPerRow()]);
    expect(plan.rooms[0].depth).toBe(roomDepth(2));
    expect(plan.rooms[0].faces.map((face) => face.faceIndex)).toEqual([...plan.rooms[0].faces.keys()]);
  });

  it("strings the rooms together toward -z, sharing walls, with doorways between them", () => {
    const [first, second, third] = plan.rooms;
    expect(first.centerZ).toBe(0);
    expect(second.centerZ + second.depth / 2).toBeCloseTo(first.centerZ - first.depth / 2);
    expect(third.centerZ + third.depth / 2).toBeCloseTo(second.centerZ - second.depth / 2);
    expect(plan.rooms.map((room) => [room.hasEntrance, room.hasExit])).toEqual([
      [false, true],
      [true, true],
      [true, false],
    ]);
  });

  it("keeps the walkway clear and every obstacle inside its room, never overlapping another", () => {
    for (const room of plan.rooms) {
      for (const rect of room.obstacles) {
        expect(rect.minX >= WALKWAY_HALF || rect.maxX <= -WALKWAY_HALF).toBe(true);
        expect(rect.minX).toBeGreaterThanOrEqual(-room.width / 2);
        expect(rect.maxX).toBeLessThanOrEqual(room.width / 2);
        expect(rect.minZ).toBeGreaterThanOrEqual(room.centerZ - room.depth / 2);
        expect(rect.maxZ).toBeLessThanOrEqual(room.centerZ + room.depth / 2);
      }
      room.obstacles.forEach((rect, index) =>
        room.obstacles.slice(index + 1).forEach((other) => expect(overlaps(rect, other)).toBe(false)),
      );
    }
  });

  it("furnishes every room with both a couch and a reading table, the same on every visit", () => {
    for (const room of plan.rooms) {
      const kinds = room.furniture.map((piece) => piece.kind);
      expect(kinds).toContain("couch");
      expect(kinds).toContain("reading-table");
    }
    expect(planLibraryRooms(THREE_ROOMS)).toEqual(plan);
  });
});

describe("walking", () => {
  const plan = planLibraryRooms(THREE_ROOMS);
  const grid = buildWalkGrid(plan);

  it("lets the visitor stand at each room's entrance, not inside a stack, a couch or a wall", () => {
    plan.rooms.forEach((room, index) => {
      const entrance = libraryEntrance(plan, index);
      expect(isLibraryWalkable(plan, entrance)).toBe(true);
      expect(libraryRoomIndexAt(plan, entrance)).toBe(index);
    });
    const stack = plan.rooms[0].stacks[0].rect;
    expect(isLibraryWalkable(plan, { x: (stack.minX + stack.maxX) / 2, z: (stack.minZ + stack.maxZ) / 2 })).toBe(false);
    const couch = plan.rooms[0].furniture.find((piece) => piece.kind === "couch")!;
    expect(isLibraryWalkable(plan, { x: couch.x, z: couch.z })).toBe(false);
    expect(isLibraryWalkable(plan, { x: 0, z: plan.rooms[0].depth / 2 })).toBe(false);
  });

  it("slides along a stack instead of walking into it", () => {
    const stack = plan.rooms[0].stacks[1].rect; // east stack, first row
    const from = { x: (stack.minX + stack.maxX) / 2, z: stack.maxZ + 0.5 };
    const moved = constrainLibraryMove(plan, from, { x: from.x + 0.1, z: stack.maxZ });
    expect(moved.z).toBe(from.z);
    expect(moved.x).toBeCloseTo(from.x + 0.1);
  });

  it("finds a clear way from the first room's entrance to an aisle in the last room", () => {
    const from = libraryEntrance(plan, 0);
    const last = plan.rooms[2];
    const stack = last.stacks[0].rect; // the room's own coordinates
    const target = { x: (stack.minX + stack.maxX) / 2, z: last.centerZ + stack.minZ - 0.8 }; // the aisle north of it
    const walk = planLibraryWalk(plan, grid, from, target);

    expect(walk.length).toBeGreaterThan(0);
    expect(walk[walk.length - 1]).toEqual(target);
    expect(walkStaysClear(plan, from, walk)).toBe(true);
  });

  it("walks to the nearest open floor when the tap lands on furniture", () => {
    const from = libraryEntrance(plan, 0);
    const table = plan.rooms[0].furniture.find((piece) => piece.kind === "reading-table")!;
    const walk = planLibraryWalk(plan, grid, from, { x: table.x, z: table.z });

    expect(walk.length).toBeGreaterThan(0);
    const end = walk[walk.length - 1];
    expect(isLibraryWalkable(plan, end)).toBe(true);
    expect(Math.hypot(end.x - table.x, end.z - table.z)).toBeLessThan(2);
    expect(walkStaysClear(plan, from, walk)).toBe(true);
  });
});

describe("room settings (migration 0225)", () => {
  it("makes a bigger room wider and taller, with more bookcases to a stack, medium as before", () => {
    expect(roomWidth("medium")).toBeCloseTo(16);
    const widths = (["small", "medium", "large", "huge"] as const).map(roomWidth);
    expect([...widths].sort((a, b) => a - b)).toEqual(widths);
    const plan = planLibraryRooms([
      { name: "Small", faceCount: 1, size: "small" },
      { name: "Huge", faceCount: 1, size: "huge" },
    ]);
    expect(plan.rooms[0].faces).toHaveLength(facesPerRow("small"));
    expect(plan.rooms[1].faces).toHaveLength(facesPerRow("huge"));
    expect(plan.rooms[0].wallHeight).toBeLessThan(plan.rooms[1].wallHeight);
    expect(plan.wallHeight).toBe(plan.rooms[1].wallHeight);
    expect(plan.width).toBeCloseTo(roomWidth("huge"));
  });

  it("needs fewer rows, so less depth, for the same cards in a bigger room", () => {
    const cards = facesPerRow("small") * 3;
    const plan = planLibraryRooms([
      { name: "Small", faceCount: cards, size: "small" },
      { name: "Huge", faceCount: cards, size: "huge" },
    ]);
    expect(plan.rooms[0].depth).toBeGreaterThan(plan.rooms[1].depth);
  });

  it("keeps every size's obstacles inside the room, off the walkway and apart", () => {
    for (const size of ["small", "medium", "large", "huge"] as const) {
      const plan = planLibraryRooms([0, 1, 2].map((index) => ({ name: `Room ${index}`, faceCount: 30, size })));
      for (const room of plan.rooms) {
        for (const rect of room.obstacles) {
          expect(rect.minX >= WALKWAY_HALF || rect.maxX <= -WALKWAY_HALF).toBe(true);
          expect(rect.minX).toBeGreaterThanOrEqual(-room.width / 2);
          expect(rect.maxX).toBeLessThanOrEqual(room.width / 2);
        }
        room.obstacles.forEach((rect, index) =>
          room.obstacles.slice(index + 1).forEach((other) => expect(overlaps(rect, other)).toBe(false)),
        );
      }
    }
  });

  it("leaves out the furniture, or the plants, when switched off", () => {
    const [bare, plantsOnly, furnitureOnly] = planLibraryRooms([
      { name: "Bare", faceCount: 1, showFurniture: false, showPlants: false },
      { name: "Plants", faceCount: 1, showFurniture: false },
      { name: "Furniture", faceCount: 1, showPlants: false },
    ]).rooms;
    expect(bare.furniture).toEqual([]);
    expect(plantsOnly.furniture.length).toBeGreaterThan(0);
    expect(plantsOnly.furniture.every((piece) => piece.kind === "plant")).toBe(true);
    expect(furnitureOnly.furniture.some((piece) => piece.kind === "plant")).toBe(false);
    expect(furnitureOnly.furniture.map((piece) => piece.kind)).toContain("couch");
  });

  it("hangs no projector unless it is switched on (0228)", () => {
    const [plain, off] = planLibraryRooms([
      { name: "Plain", faceCount: 1 },
      { name: "Off", faceCount: 1, showProjector: false },
    ]).rooms;
    expect(plain.projector).toBeUndefined();
    expect(off.projector).toBeUndefined();
  });

  it("puts the screen across from the couch, a clear seat facing it, and no lamp in front (0228)", () => {
    for (const size of ["small", "medium", "large", "huge"] as const) {
      const plan = planLibraryRooms([0, 1, 2].map((index) => ({ name: `R${index}`, faceCount: 9, size, showProjector: true })));
      for (const room of plan.rooms) {
        const projector = room.projector!;
        const { screen, seat } = projector;
        const couch = room.furniture.find((piece) => piece.kind === "couch")!;
        // On the side wall opposite the couch, facing back into the room.
        expect(Math.sign(screen.x)).toBe(-Math.sign(couch.x));
        expect(Math.abs(screen.x)).toBeCloseTo(room.width / 2, 1);
        expect(Math.sin(screen.rotationY)).toBeCloseTo(-Math.sign(screen.x));
        // Inside the wall, under the ceiling, within the reading corner.
        expect(screen.y + screen.height / 2).toBeLessThan(room.wallHeight);
        expect(screen.y - screen.height / 2).toBeGreaterThan(0.3);
        expect(screen.z + screen.width / 2).toBeLessThan(room.depth / 2);
        // The seat faces the screen, about 6 m out, somewhere a visitor may stand.
        expect(Math.abs(screen.x - seat.x)).toBeCloseTo(6, 1);
        expect(isLibraryWalkable(plan, { x: seat.x, z: room.centerZ + seat.z })).toBe(true);
        expect(projector.projector.y).toBeLessThan(room.wallHeight);
        // No floor lamp by the screen's wall.
        expect(room.furniture.some((piece) => piece.kind === "floor-lamp" && Math.sign(piece.x) === Math.sign(screen.x))).toBe(false);
      }
    }
  });

  it("walks between rooms of different widths", () => {
    const plan = planLibraryRooms([
      { name: "Huge", faceCount: 5, size: "huge" },
      { name: "Small", faceCount: 5, size: "small" },
    ]);
    const grid = buildWalkGrid(plan);
    const from = libraryEntrance(plan, 0);
    const to = libraryEntrance(plan, 1);
    const walk = planLibraryWalk(plan, grid, from, to);
    expect(walk.length).toBeGreaterThan(0);
    expect(walkStaysClear(plan, from, walk)).toBe(true);
    // Beyond the small room's wall, but inside the huge room's: no floor there.
    const small = plan.rooms[1];
    expect(isLibraryWalkable(plan, { x: small.width / 2 + 1, z: small.centerZ })).toBe(false);
  });
});
