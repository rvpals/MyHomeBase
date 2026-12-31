import { describe, expect, it } from "vitest";
import {
  constrainMove,
  isDoorSlot,
  isWalkable,
  layoutExhibition,
  layoutRoom,
  planWalk,
  roomCapacity,
  roomIndexAt,
  roomSize,
  slotPosition,
  slotsPerWallFor,
  startPoint,
} from "./layout";
import type { RoomPicture, RoomWithPictures, Wall } from "./types";

function picture(id: number, pin?: { wall: Wall; slot: number }): RoomPicture {
  return {
    id,
    roomId: 1,
    relativePath: `2019/IMG_${id}.jpg`,
    sortOrder: id,
    note: "",
    pinWall: pin?.wall ?? "",
    pinSlot: pin?.slot ?? 0,
    addedAt: "2026-12-30 12:00:00",
  };
}

function pictures(count: number): RoomPicture[] {
  return Array.from({ length: count }, (_, index) => picture(index + 1));
}

function room(id: number, count: number): RoomWithPictures {
  return {
    id,
    exhibitionId: 1,
    name: `Room ${id}`,
    sortOrder: id,
    createdAt: "",
    updatedAt: "",
    pictures: pictures(count),
  };
}

describe("room sizing", () => {
  it("counts the doorway positions out of a wall's capacity", () => {
    expect(roomCapacity(3, false, false)).toBe(12);
    // Odd walls lose their middle position to a door; even walls lose the middle two.
    expect(roomCapacity(3, true, true)).toBe(10);
    expect(roomCapacity(4, true, false)).toBe(14);
  });

  it("is never smaller than three positions a wall, and grows with the count", () => {
    expect(slotsPerWallFor(0, false, false)).toBe(3);
    expect(slotsPerWallFor(12, false, false)).toBe(3);
    expect(slotsPerWallFor(13, false, false)).toBe(4);
    expect(slotsPerWallFor(11, true, true)).toBe(4);
    expect(roomSize(3)).toBe(8);
  });

  it("puts doorways only on the north (exit) and south (entrance) walls", () => {
    expect(isDoorSlot("s", 1, 3, true, false)).toBe(true);
    expect(isDoorSlot("n", 1, 3, true, false)).toBe(false);
    expect(isDoorSlot("n", 1, 3, false, true)).toBe(true);
    expect(isDoorSlot("w", 1, 3, true, true)).toBe(false);
    expect(isDoorSlot("s", 0, 3, true, true)).toBe(false);
  });
});

describe("slotPosition", () => {
  it("counts each wall from the left as seen from inside, and faces the picture inward", () => {
    // North wall: left is west.
    expect(slotPosition("n", 0, 3).x).toBeLessThan(0);
    expect(slotPosition("n", 0, 3).z).toBeLessThan(0);
    expect(slotPosition("n", 0, 3).rotationY).toBe(0);
    // South wall: left is east.
    expect(slotPosition("s", 0, 3).x).toBeGreaterThan(0);
    expect(slotPosition("s", 0, 3).rotationY).toBeCloseTo(Math.PI);
    // West wall: left is south.
    expect(slotPosition("w", 0, 3).z).toBeGreaterThan(0);
    expect(slotPosition("w", 0, 3).rotationY).toBeCloseTo(Math.PI / 2);
    // East wall: left is north.
    expect(slotPosition("e", 0, 3).z).toBeLessThan(0);
    expect(slotPosition("e", 0, 3).rotationY).toBeCloseTo(-Math.PI / 2);
  });

  it("centres the middle position of an odd wall", () => {
    expect(slotPosition("n", 1, 3).x).toBeCloseTo(0);
  });
});

describe("layoutRoom", () => {
  it("fills the left wall, then the far wall, in the room's order", () => {
    const layout = layoutRoom(pictures(5), false, false);
    expect(layout.placements.map(({ wall, slot }) => `${wall}${slot}`)).toEqual([
      "w0",
      "w1",
      "w2",
      "n0",
      "n1",
    ]);
    expect(layout.freeSlots).toHaveLength(7);
    expect(layout.ignoredPinIds).toEqual([]);
  });

  it("hangs a pinned picture where it was pinned and fills around it", () => {
    const layout = layoutRoom([picture(1), picture(2, { wall: "w", slot: 0 }), picture(3)], false, false);
    const byId = new Map(layout.placements.map((placement) => [placement.pictureId, placement]));
    expect(byId.get(2)).toMatchObject({ wall: "w", slot: 0, pinned: true });
    expect(byId.get(1)).toMatchObject({ wall: "w", slot: 1, pinned: false });
    expect(byId.get(3)).toMatchObject({ wall: "w", slot: 2, pinned: false });
  });

  it("ignores a pin on a doorway, past the wall's end, or already taken, and places those pictures anyway", () => {
    const layout = layoutRoom(
      [
        picture(1, { wall: "s", slot: 1 }), // the entrance
        picture(2, { wall: "e", slot: 9 }), // no such position
        picture(3, { wall: "n", slot: 2 }),
        picture(4, { wall: "n", slot: 2 }), // taken by picture 3
      ],
      true,
      false,
    );
    expect(layout.ignoredPinIds).toEqual([1, 2, 4]);
    expect(layout.placements).toHaveLength(4);
    const keys = layout.placements.map(({ wall, slot }) => `${wall}${slot}`);
    expect(new Set(keys).size).toBe(4);
    expect(keys).not.toContain("s1");
  });

  it("never hangs two pictures in one place, even when full", () => {
    const layout = layoutRoom(pictures(60), true, true);
    const keys = layout.placements.map(({ wall, slot }) => `${wall}${slot}`);
    expect(new Set(keys).size).toBe(60);
    expect(layout.placements.every((p) => !isDoorSlot(p.wall, p.slot, layout.slotsPerWall, true, true))).toBe(true);
  });
});

describe("layoutExhibition", () => {
  const plan = layoutExhibition([room(1, 3), room(2, 3)]);

  it("strings rooms toward -z with a door between each pair", () => {
    expect(plan.rooms.map((placed) => placed.centerZ)).toEqual([0, -8]);
    expect(plan.rooms[0].layout).toMatchObject({ hasEntrance: false, hasExit: true });
    expect(plan.rooms[1].layout).toMatchObject({ hasEntrance: true, hasExit: false });
  });

  it("lets a visitor stand in a room or a doorway, but not in a wall", () => {
    expect(isWalkable(plan, { x: 0, z: 0 })).toBe(true);
    expect(isWalkable(plan, { x: 0, z: -4 })).toBe(true); // the doorway
    expect(isWalkable(plan, { x: 3, z: -4 })).toBe(false); // the wall beside it
    expect(isWalkable(plan, { x: 5, z: 0 })).toBe(false); // outside
  });

  it("slides along a wall instead of stopping dead", () => {
    const moved = constrainMove(plan, { x: 3.5, z: 0 }, { x: 3.9, z: -0.5 });
    expect(moved).toEqual({ x: 3.5, z: -0.5 });
  });

  it("finds the room under a point", () => {
    expect(roomIndexAt(plan, { x: 0, z: 1 })).toBe(0);
    expect(roomIndexAt(plan, { x: 0, z: -9 })).toBe(1);
    expect(roomIndexAt(plan, { x: 0, z: 20 })).toBe(-1);
  });

  it("starts the visit inside the first room", () => {
    const start = startPoint(plan);
    expect(roomIndexAt(plan, start)).toBe(0);
    expect(isWalkable(plan, start)).toBe(true);
  });
});

describe("planWalk", () => {
  const plan = layoutExhibition([room(1, 3), room(2, 3), room(3, 3)]);

  it("walks straight to a point in the same room", () => {
    expect(planWalk(plan, { x: 0, z: 2 }, { x: 1, z: -1 })).toEqual([{ x: 1, z: -1 }]);
  });

  it("lines up in front of every doorway on the way to another room", () => {
    const waypoints = planWalk(plan, { x: 2, z: 2 }, { x: 1, z: -16 });
    // Two doorways (at z=-4 and z=-12), two points each, then the target.
    expect(waypoints).toHaveLength(5);
    expect(waypoints[0]).toEqual({ x: 0, z: -3.2 });
    expect(waypoints[3]).toEqual({ x: 0, z: -12.8 });
    expect(waypoints.every((point) => isWalkable(plan, point))).toBe(true);
  });

  it("walks back through the doorways the other way", () => {
    const waypoints = planWalk(plan, { x: 0, z: -8 }, { x: 0, z: 0 });
    expect(waypoints.slice(0, 2)).toEqual([
      { x: 0, z: -4.8 },
      { x: 0, z: -3.2 },
    ]);
  });

  it("pulls a target at the foot of a wall inside the room", () => {
    const [destination] = planWalk(plan, { x: 0, z: 0 }, { x: 3.99, z: 0 });
    expect(destination.x).toBeCloseTo(3.6);
  });

  it("plans nothing for a point off the floor plan", () => {
    expect(planWalk(plan, { x: 0, z: 0 }, { x: 0, z: 50 })).toEqual([]);
  });
});
