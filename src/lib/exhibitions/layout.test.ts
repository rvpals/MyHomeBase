import { describe, expect, it } from "vitest";
import {
  constrainMove,
  furnishRoom,
  isDoorSlot,
  mixedFrameFor,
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
import {
  DEFAULT_ROOM_SETTINGS,
  FRAME_STYLE_NAMES,
  type RoomPicture,
  type RoomSettings,
  type RoomWithPictures,
  type Wall,
} from "./types";

function picture(id: number, pin?: { wall: Wall; slot: number }): RoomPicture {
  return {
    id,
    roomId: 1,
    relativePath: `2019/IMG_${id}.jpg`,
    sortOrder: id,
    note: "",
    pinWall: pin?.wall ?? "",
    pinSlot: pin?.slot ?? 0,
    frameStyle: "",
    addedAt: "2026-12-30 12:00:00",
  };
}

function pictures(count: number): RoomPicture[] {
  return Array.from({ length: count }, (_, index) => picture(index + 1));
}

function room(id: number, count: number, settings: Partial<RoomSettings> = {}): RoomWithPictures {
  return {
    id,
    exhibitionId: 1,
    name: `Room ${id}`,
    sortOrder: id,
    settings: { ...DEFAULT_ROOM_SETTINGS, ...settings },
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

describe("room size presets", () => {
  const settings = (size: RoomSettings["size"]): RoomSettings => ({ ...DEFAULT_ROOM_SETTINGS, size });

  it("makes a room at least its preset's size", () => {
    const layout = layoutRoom(pictures(2), false, false, settings("medium"));
    expect(layout.size).toBe(14);
    expect(layout.outgrewPreset).toBe(false);
    expect(layoutRoom(pictures(2), false, false, settings("huge")).size).toBe(28);
  });

  it("grows past the preset when it holds more pictures than fit, and says so", () => {
    const layout = layoutRoom(pictures(30), true, true, settings("small"));
    expect(layout.slotsPerWall).toBeGreaterThan(4);
    expect(layout.outgrewPreset).toBe(true);
    expect(layout.placements).toHaveLength(30);
  });

  it("never reports outgrowing on auto", () => {
    expect(layoutRoom(pictures(60), true, true).outgrewPreset).toBe(false);
  });
});

describe("frames", () => {
  it("picks a stable frame from the mix by path", () => {
    expect(mixedFrameFor("2019/A.jpg")).toBe(mixedFrameFor("2019/A.jpg"));
    expect(FRAME_STYLE_NAMES).toContain(mixedFrameFor("2019/A.jpg"));
  });

  it("uses a picture's chosen frame over the mix", () => {
    const chosen = { ...picture(1), frameStyle: "ornate" as const };
    const [placement, mixed] = layoutRoom([chosen, picture(2)], false, false).placements;
    expect(placement).toMatchObject({ frameStyle: "ornate", frameChosen: true });
    expect(mixed.frameChosen).toBe(false);
    expect(mixed.frameStyle).toBe(mixedFrameFor(mixed.relativePath));
  });
});

describe("furnishRoom", () => {
  const dressed = (furniture: boolean, plants: boolean): RoomSettings => ({
    ...DEFAULT_ROOM_SETTINGS,
    furniture,
    plants,
  });
  const kinds = (size: number, settings: RoomSettings) => furnishRoom(size, settings).map((item) => item.kind).sort();

  it("puts nothing in a room with both switched off", () => {
    expect(furnishRoom(14, dressed(false, false))).toEqual([]);
  });

  it("puts a plant in each corner", () => {
    expect(kinds(8, dressed(false, true))).toEqual(["plant", "plant", "plant", "plant"]);
  });

  it("gives a small room benches only, and a larger one seating and a sideboard", () => {
    expect(kinds(8, dressed(true, false))).toEqual(["bench", "bench"]);
    expect(kinds(14, dressed(true, false))).toEqual([
      "armchair",
      "armchair",
      "bench",
      "bench",
      "side-table",
      "sideboard",
    ]);
    const huge = kinds(28, dressed(true, false));
    expect(huge.filter((kind) => kind === "bench")).toHaveLength(4);
    expect(huge.filter((kind) => kind === "armchair")).toHaveLength(4);
  });
});

describe("walking around furniture", () => {
  const furnished = layoutExhibition([room(1, 2, { size: "medium", furniture: true, plants: true }), room(2, 2)]);

  it("keeps a visitor out of the furniture", () => {
    expect(isWalkable(furnished, { x: 1.7, z: 0 })).toBe(false); // a bench
    expect(isWalkable(furnished, { x: 6.5 - 0.1, z: 6.5 - 0.1 })).toBe(false); // a plant
  });

  it("leaves the line between the doorways clear", () => {
    for (let z = 6; z >= -6; z -= 0.5) expect(isWalkable(furnished, { x: 0, z })).toBe(true);
  });

  it("walks round a bench rather than into it", () => {
    const start = { x: 1.7, z: 2.5 };
    const waypoints = planWalk(furnished, start, { x: 1.7, z: -2.5 });
    expect(waypoints.length).toBeGreaterThan(1); // at least one detour point
    expect(waypoints.at(-1)).toEqual({ x: 1.7, z: -2.5 });
    // Every leg stays walkable all the way along.
    let previous = start;
    for (const point of waypoints) {
      for (let t = 0; t <= 1; t += 0.05) {
        const along = { x: previous.x + (point.x - previous.x) * t, z: previous.z + (point.z - previous.z) * t };
        expect(isWalkable(furnished, along)).toBe(true);
      }
      previous = point;
    }
  });

  it("goes nowhere for a tap on the floor under a bench", () => {
    expect(planWalk(furnished, { x: 0, z: 3 }, { x: 1.7, z: 0 })).toEqual([]);
  });
});
