// The shell of a walk-through room (2026-12-31), shared by Picture Gallery → Exhibitions
// and Video Library → Library View: four walls with a doorway cut where the plan says,
// skirting along their foot, a door frame on each exit, the floor, the ceiling with its
// light panels, the room's name lettered over the doorway, and texture-library pictures
// (Room settings) put on a floor or wall once they arrive.
//
// What a room is DRESSED in stays the module's: it hands in the floor's material and a
// material for each wall piece, built from `@/components/walkthrough-surfaces`. What
// stands in the room (frames, bookcases) is the module's too.
//
// Not a React component: plain three.js, run from inside a walk-through's effect after
// `createWalkthrough`, whose `track` disposes everything made here.

import {
  BoxGeometry,
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  FrontSide,
  type Material,
  type Object3D,
  type Texture,
} from "three";
import type { Wall } from "@/lib/exhibitions/types";
import type { Walkthrough, WalkPick } from "./walkthrough-engine";
import { letteringTexture, pictureTexture, WALL_FACING, WALL_TILE } from "./walkthrough-surfaces";

export const SKIRTING_HEIGHT = 0.12;
/** A door frame's jamb: its width, and the head's height. */
export const JAMB = 0.1;
/** How tall a room's lettered name stands over its doorway, at most. */
const LETTERING_HEIGHT = 0.42;

/** One rectangle of wall: beside a doorway, over it (a lintel), or a whole wall. */
export interface WallPiece {
  width: number;
  height: number;
  /** How far up the wall its bottom edge is: 0, or the door's height for a lintel. */
  bottomY: number;
}

/** One room's shell, in metres. Rooms run north (-z) from the first. */
export interface RoomShell {
  /** Across (x). */
  width: number;
  /** Along the walk (z). */
  depth: number;
  centerZ: number;
  wallHeight: number;
  /** A doorway in the south wall, from the room before. */
  hasEntrance: boolean;
  /** A doorway in the north wall, to the room after, with its door frame. */
  hasExit: boolean;
  floorMaterial: Material;
  /** The material for one wall piece (called once a piece). */
  wallMaterial: (piece: WallPiece) => Material;
  /** The ceiling's light panels: where across each runs, its width, and its length along z. */
  lightPanels: readonly { x: number; width: number; length: number }[];
}

export interface RoomBuilder<P extends { kind: string }> {
  /** A plane on `parent`, `width` × `height`, centred at (`x`, `y`) on it; tappable as `pick`. */
  addPlane: (parent: Object3D, width: number, height: number, material: Material, x: number, y: number, pick?: P | WalkPick) => Mesh;
  /** A box on `parent`, `size` (w, h, d), centred `at`; tappable as `pick`. */
  addBox: (parent: Object3D, size: [number, number, number], material: Material, at: [number, number, number], pick?: P | WalkPick) => Mesh;
  /** Builds a room's shell; returns its south and north walls, to letter. */
  buildRoom: (room: RoomShell) => { south: Group; north: Group };
  /**
   * A wall finish on one piece: repeated every `WALL_TILE` across, and cropped rather
   * than squashed vertically, so a lintel shows the top of the finish and the pattern
   * runs on from the pieces beside it.
   */
  finishMaterial: (finish: Texture, piece: WallPiece, wallHeight: number) => MeshStandardMaterial;
  /** A floor texture repeated `repeatX` × `repeatY` times over the floor. */
  floorMaterial: (texture: Texture, repeatX: number, repeatY: number, roughness: number) => MeshStandardMaterial;
  /**
   * Puts a texture-library picture on `material` when it arrives (each URL is fetched
   * once), repeated every `tile` metres over a surface `width` × `height` whose bottom
   * is `bottomY` up (so wall paper runs on from a piece to the lintel above it). Until it
   * arrives, and if it can't be loaded, the material keeps what it had. `tint` colours
   * the picture; white shows it as uploaded.
   */
  dressWithPicture: (
    material: MeshStandardMaterial,
    url: string,
    surface: { width: number; height: number; bottomY?: number; tile: number; tint?: Color },
  ) => void;
  /**
   * Letters each room's name over a doorway, in the band of wall between the door
   * frame's head and the ceiling, once the script face has loaded. `parent` is the wall
   * it goes on (from `buildRoom`).
   */
  letter: (names: readonly { parent: Object3D; name: string; maxWidth: number; wallHeight: number }[]) => void;
}

/** A room builder for one walk-through, with doorways `door.width` × `door.height`. */
export function createRoomBuilder<P extends { kind: string }>(
  walk: Walkthrough<P>,
  door: { width: number; height: number },
): RoomBuilder<P> {
  const { scene, track, theme } = walk;
  const trimMaterial = track(new MeshStandardMaterial({ color: theme.trim, roughness: 0.6 }));
  const ceilingMaterial = track(new MeshStandardMaterial({ color: theme.paper, roughness: 1 }));
  const ceilingLightMaterial = track(new MeshBasicMaterial({ color: new Color(1, 0.98, 0.93), toneMapped: false }));

  const addPlane: RoomBuilder<P>["addPlane"] = (parent, width, height, material, x, y, pick) => {
    const mesh = new Mesh(track(new PlaneGeometry(width, height)), material);
    mesh.position.set(x, y, 0);
    parent.add(mesh);
    if (pick !== undefined) walk.makePickable(mesh, pick);
    return mesh;
  };

  const addBox: RoomBuilder<P>["addBox"] = (parent, size, material, at, pick) => {
    const mesh = new Mesh(track(new BoxGeometry(...size)), material);
    mesh.position.set(...at);
    parent.add(mesh);
    if (pick !== undefined) walk.makePickable(mesh, pick);
    return mesh;
  };

  const finishMaterial: RoomBuilder<P>["finishMaterial"] = (finish, piece, wallHeight) => {
    const map = track(finish.clone());
    map.repeat.set(piece.width / WALL_TILE, piece.height / wallHeight);
    map.offset.set(0, piece.bottomY / wallHeight);
    map.needsUpdate = true;
    return track(new MeshStandardMaterial({ map, roughness: 0.95, side: FrontSide }));
  };

  const floorMaterial: RoomBuilder<P>["floorMaterial"] = (texture, repeatX, repeatY, roughness) => {
    const map = track(texture.clone());
    map.repeat.set(repeatX, repeatY);
    map.needsUpdate = true;
    return track(new MeshStandardMaterial({ map, roughness }));
  };

  const pictures = new Map<string, Promise<Texture | undefined>>();
  const dressWithPicture: RoomBuilder<P>["dressWithPicture"] = (material, url, surface) => {
    let loading = pictures.get(url);
    if (loading === undefined) {
      loading = pictureTexture(url).then((texture) => (texture === undefined ? undefined : track(texture)));
      pictures.set(url, loading);
    }
    void loading.then((picture) => {
      if (picture === undefined || walk.isDisposed()) return;
      const map = track(picture.clone());
      map.repeat.set(surface.width / surface.tile, surface.height / surface.tile);
      map.offset.set(0, (surface.bottomY ?? 0) / surface.tile);
      map.needsUpdate = true;
      material.map = map;
      material.color = surface.tint ?? new Color(1, 1, 1);
      material.needsUpdate = true;
    });
  };

  /** A wall piece with its skirting board along the bottom. */
  const addWallPiece = (parent: Object3D, room: RoomShell, width: number, height: number, x: number, y: number) => {
    const bottomY = y - height / 2;
    addPlane(parent, width, height, room.wallMaterial({ width, height, bottomY }), x, y, { kind: "wall" });
    if (bottomY < 0.01) {
      addBox(parent, [width, SKIRTING_HEIGHT, 0.02], trimMaterial, [x, SKIRTING_HEIGHT / 2, 0.01]);
    }
  };

  /** One wall, with a doorway cut in its middle when `hasDoor`. Local x runs along it. */
  const buildWall = (room: RoomShell, wall: Wall, hasDoor: boolean) => {
    const { width, depth, centerZ, wallHeight: height } = room;
    const group = new Group();
    const length = wall === "n" || wall === "s" ? width : depth;
    const position: Record<Wall, [number, number]> = {
      n: [0, centerZ - depth / 2],
      s: [0, centerZ + depth / 2],
      w: [-width / 2, centerZ],
      e: [width / 2, centerZ],
    };
    group.position.set(position[wall][0], 0, position[wall][1]);
    group.rotation.y = WALL_FACING[wall];
    if (!hasDoor) {
      addWallPiece(group, room, length, height, 0, height / 2);
    } else {
      const side = (length - door.width) / 2;
      addWallPiece(group, room, side, height, -(door.width / 2 + side / 2), height / 2);
      addWallPiece(group, room, side, height, door.width / 2 + side / 2, height / 2);
      const lintel = height - door.height;
      addWallPiece(group, room, door.width, lintel, 0, door.height + lintel / 2);
    }
    scene.add(group);
    return group;
  };

  /**
   * The door frame: two jambs and a head, as boxes straddling the wall so both rooms see
   * them. Outside the walkable passage (door width less the visitor's radius).
   */
  const buildDoorFrame = (parent: Object3D) => {
    const depth = 0.2;
    for (const sign of [-1, 1]) {
      addBox(parent, [JAMB, door.height, depth], trimMaterial, [sign * (door.width / 2 + JAMB / 2), door.height / 2, 0]);
    }
    addBox(parent, [door.width + JAMB * 2, JAMB, depth], trimMaterial, [0, door.height + JAMB / 2, 0]);
  };

  const buildRoom: RoomBuilder<P>["buildRoom"] = (room) => {
    const { width, depth, centerZ, wallHeight } = room;

    const floor = new Mesh(track(new PlaneGeometry(width, depth)), room.floorMaterial);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, centerZ);
    scene.add(floor);
    walk.makePickable(floor, { kind: "floor" });

    // The ceiling, facing down, and its long light panels.
    const ceiling = new Mesh(track(new PlaneGeometry(width, depth)), ceilingMaterial);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, wallHeight, centerZ);
    scene.add(ceiling);
    for (const panel of room.lightPanels) {
      const mesh = new Mesh(track(new PlaneGeometry(panel.width, panel.length)), ceilingLightMaterial);
      mesh.rotation.x = Math.PI / 2;
      mesh.position.set(panel.x, wallHeight - 0.005, centerZ);
      scene.add(mesh);
    }

    buildWall(room, "w", false);
    buildWall(room, "e", false);
    const south = buildWall(room, "s", room.hasEntrance);
    const north = buildWall(room, "n", room.hasExit);
    if (room.hasExit) buildDoorFrame(north);
    return { south, north };
  };

  const letter: RoomBuilder<P>["letter"] = (names) => {
    void (async () => {
      const letterColor = theme.brass.clone().lerp(theme.ink, 0.45);
      for (const { parent, name, maxWidth, wallHeight } of names) {
        const { texture, aspect } = await letteringTexture(name, letterColor);
        if (walk.isDisposed()) {
          texture.dispose();
          return;
        }
        track(texture);
        const width = Math.min(maxWidth, LETTERING_HEIGHT * aspect);
        const y = door.height + JAMB + (wallHeight - door.height - JAMB) / 2;
        const word = addPlane(
          parent,
          width,
          width / aspect,
          track(new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false })),
          0,
          y,
        );
        word.position.z = 0.005;
      }
    })();
  };

  return { addPlane, addBox, buildRoom, finishMaterial, floorMaterial, dressWithPicture, letter };
}
