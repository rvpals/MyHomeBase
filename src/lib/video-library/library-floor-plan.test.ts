// Library View's floor plan: stacks in aisles, furniture, walking and tap-to-walk.

import { describe, expect, it } from "vitest";
import {
  buildWalkGrid,
  constrainLibraryMove,
  FACES_PER_ROW,
  isLibraryWalkable,
  libraryEntrance,
  libraryRoomIndexAt,
  planLibraryRooms,
  planLibraryWalk,
  roomDepth,
  rowsFor,
  WALKWAY_HALF,
  type FloorPoint,
  type FloorRect,
  type LibraryFloorPlan,
} from "./library-floor-plan";

const THREE_ROOMS = [
  { name: "Performers", faceCount: FACES_PER_ROW + 1 },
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
    expect(rowsFor(FACES_PER_ROW)).toBe(1);
    expect(rowsFor(FACES_PER_ROW + 1)).toBe(2);
    expect(plan.rooms.map((room) => room.faces.length)).toEqual([FACES_PER_ROW * 2, FACES_PER_ROW, FACES_PER_ROW]);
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
