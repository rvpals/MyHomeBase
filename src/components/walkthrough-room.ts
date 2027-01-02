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
//
// Detail (2027-01-01): crown moulding under the ceiling, a capped skirting, a casing
// round each doorway on both faces, and a recess round each ceiling light panel. All
// the trim on one wall is merged into ONE mesh, so the detail costs geometry, which is
// cheap, rather than draw calls, which aren't. A soft shadow is painted where each wall
// meets the floor and the ceiling (baked, not computed: nothing per frame). At Standard
// quality and up, floors and walls get bump and roughness maps read from their own
// drawn texture (`surfaceDetail`); an uploaded texture-library picture gets none.

import {
  BoxGeometry,
  CanvasTexture,
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  FrontSide,
  type BufferGeometry,
  type Material,
  type Object3D,
  type Texture,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Wall } from "@/lib/exhibitions/types";
import type { Walkthrough, WalkPick } from "./walkthrough-engine";
import {
  letteringTexture,
  pictureTexture,
  surfaceDetail,
  WALL_FACING,
  WALL_TILE,
  type SurfaceDetail,
} from "./walkthrough-surfaces";

export const SKIRTING_HEIGHT = 0.12;
/** A door frame's jamb: its width, and the head's height. */
export const JAMB = 0.1;
/** How tall a room's lettered name stands over its doorway, at most. */
const LETTERING_HEIGHT = 0.42;
/** How far the crown moulding comes down the wall. */
const CROWN_DROP = 0.12;
/** How far the painted shadow reaches up a wall, down from the ceiling, and out across the floor. */
const SHADE_UP = 0.4;
const SHADE_DOWN = 0.3;
const SHADE_OUT = 0.35;
/** The casing round a doorway: its width on the wall, and how far it stands proud. */
const CASING = 0.08;
const CASING_DEPTH = 0.025;
/** How far a light hangs below the ceiling. */
const LIGHT_DROP = 0.35;
/** How strongly bump maps read. */
const BUMP = 0.6;

/** Boxes and planes gathered up and drawn as one mesh. */
class Batch {
  private parts: BufferGeometry[] = [];

  box(size: [number, number, number], at: [number, number, number]) {
    this.parts.push(new BoxGeometry(...size).translate(...at));
  }

  add(geometry: BufferGeometry) {
    this.parts.push(geometry);
  }

  /** Adds the merged mesh to `parent` (nothing when empty) and frees the parts. */
  flush(parent: Object3D, material: Material, track: <T extends { dispose: () => void }>(item: T) => T): Mesh | undefined {
    if (this.parts.length === 0) return undefined;
    const merged = mergeGeometries(this.parts, false);
    for (const part of this.parts) part.dispose();
    this.parts = [];
    if (merged === null) return undefined;
    const mesh = new Mesh(track(merged), material);
    parent.add(mesh);
    return mesh;
  }
}

/** A black fade, dark at the top of the canvas, for the painted shadows. */
function shadeTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 4;
  canvas.height = 64;
  const context = canvas.getContext("2d")!;
  const gradient = context.createLinearGradient(0, 0, 0, 64);
  gradient.addColorStop(0, "rgba(0,0,0,0.32)");
  gradient.addColorStop(0.35, "rgba(0,0,0,0.12)");
  gradient.addColorStop(1, "rgba(0,0,0,0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 4, 64);
  return new CanvasTexture(canvas);
}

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
  /**
   * Whether the wall over a doorway is tall enough for a casing head and the crown
   * (a 3.2 m wall over a 2.6 m door is; Library View's small 2.8 m room isn't).
   */
  const hasHeadTrim = (wallHeight: number) => wallHeight - door.height - JAMB >= CASING + CROWN_DROP + 0.05;
  const trimMaterial = track(new MeshStandardMaterial({ color: theme.trim, roughness: 0.6 }));
  const ceilingMaterial = track(new MeshStandardMaterial({ color: theme.paper, roughness: 1 }));
  const ceilingLightMaterial = track(new MeshBasicMaterial({ color: new Color(1, 0.98, 0.93), toneMapped: false }));
  const shadeMaterial = track(
    new MeshBasicMaterial({ map: track(shadeTexture()), transparent: true, depthWrite: false, toneMapped: false }),
  );
  // Self-lit, so they dim with the room's light level (the engine's `setLightLevel`).
  walk.dimMaterial(ceilingLightMaterial);
  walk.dimMaterial(shadeMaterial);

  // ---- Surface detail: bump and roughness maps, on at Standard and High -------------
  // Read once per drawn texture, and cloned per surface for its repeat, like the map.
  const details = new Map<Texture, SurfaceDetail | undefined>();
  const detailOf = (source: Texture) => {
    if (!details.has(source)) {
      const detail = surfaceDetail(source);
      if (detail !== undefined) {
        track(detail.normal);
        track(detail.roughness);
      }
      details.set(source, detail);
    }
    return details.get(source);
  };
  interface Detailed {
    material: MeshStandardMaterial;
    source: Texture;
    repeat: [number, number];
    offset: [number, number];
    maps?: { normal: Texture; roughness: Texture };
    /** An uploaded picture has replaced the drawn surface: its relief no longer fits. */
    hasPicture: boolean;
  }
  const detailed = new Map<Material, Detailed>();
  const showDetail = (entry: Detailed, isOn: boolean) => {
    const wanted = isOn && !entry.hasPicture;
    if (wanted && entry.maps === undefined) {
      const detail = detailOf(entry.source);
      if (detail === undefined) return;
      const fit = (texture: Texture) => {
        const copy = track(texture.clone());
        copy.repeat.set(...entry.repeat);
        copy.offset.set(...entry.offset);
        copy.needsUpdate = true;
        return copy;
      };
      entry.maps = { normal: fit(detail.normal), roughness: fit(detail.roughness) };
    }
    const normal = wanted ? (entry.maps?.normal ?? null) : null;
    if (entry.material.normalMap === normal) return;
    entry.material.normalMap = normal;
    entry.material.roughnessMap = wanted ? (entry.maps?.roughness ?? null) : null;
    entry.material.normalScale.set(BUMP, BUMP);
    entry.material.needsUpdate = true;
  };
  const withDetail = (material: MeshStandardMaterial, source: Texture, repeat: [number, number], offset: [number, number]) => {
    const entry: Detailed = { material, source, repeat, offset, hasPicture: false };
    detailed.set(material, entry);
    showDetail(entry, walk.features().surfaceDetail);
    return material;
  };
  walk.onFeatures((features) => {
    for (const entry of detailed.values()) showDetail(entry, features.surfaceDetail);
  });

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
    const material = track(new MeshStandardMaterial({ map, roughness: 0.95, side: FrontSide }));
    return withDetail(material, finish, [map.repeat.x, map.repeat.y], [map.offset.x, map.offset.y]);
  };

  const floorMaterial: RoomBuilder<P>["floorMaterial"] = (texture, repeatX, repeatY, roughness) => {
    const map = track(texture.clone());
    map.repeat.set(repeatX, repeatY);
    map.needsUpdate = true;
    return withDetail(track(new MeshStandardMaterial({ map, roughness })), texture, [repeatX, repeatY], [0, 0]);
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
      const entry = detailed.get(material);
      if (entry !== undefined) {
        entry.hasPicture = true;
        showDetail(entry, false);
      }
      material.needsUpdate = true;
    });
  };

  /**
   * A wall piece, and into the wall's batches: its skirting (capped) along the bottom,
   * the crown moulding along the top, and the painted shadows at floor and ceiling.
   */
  const addWallPiece = (
    parent: Object3D,
    room: RoomShell,
    batches: { trim: Batch; shade: Batch },
    width: number,
    height: number,
    x: number,
    y: number,
  ) => {
    const bottomY = y - height / 2;
    const topY = y + height / 2;
    addPlane(parent, width, height, room.wallMaterial({ width, height, bottomY }), x, y, { kind: "wall" });
    const { trim, shade } = batches;
    if (bottomY < 0.01) {
      trim.box([width, SKIRTING_HEIGHT, 0.02], [x, SKIRTING_HEIGHT / 2, 0.01]);
      trim.box([width, 0.02, 0.03], [x, SKIRTING_HEIGHT + 0.01, 0.015]); // the cap
      // Shadow up the wall from the floor: the fade turned over, dark at the bottom.
      shade.add(new PlaneGeometry(width, SHADE_UP).rotateZ(Math.PI).translate(x, SHADE_UP / 2, 0.004));
      // And out across the floor from the wall: dark at the wall (the canvas's top).
      shade.add(new PlaneGeometry(width, SHADE_OUT).rotateX(-Math.PI / 2).translate(x, 0.002, SHADE_OUT / 2));
    }
    // Over a doorway, only where the lintel has room for the crown above the casing.
    const isLintel = bottomY > 0.01;
    if (topY > room.wallHeight - 0.01 && (!isLintel || hasHeadTrim(room.wallHeight))) {
      // Crown moulding: a deep fascia under the ceiling, a step, and a bead.
      trim.box([width, 0.06, 0.09], [x, topY - 0.03, 0.045]);
      trim.box([width, 0.045, 0.05], [x, topY - 0.0825, 0.025]);
      trim.box([width, 0.015, 0.02], [x, topY - CROWN_DROP + 0.0075, 0.01]);
      shade.add(new PlaneGeometry(width, SHADE_DOWN).translate(x, topY - CROWN_DROP - SHADE_DOWN / 2, 0.004));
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
    const batches = { trim: new Batch(), shade: new Batch() };
    if (!hasDoor) {
      addWallPiece(group, room, batches, length, height, 0, height / 2);
    } else {
      const side = (length - door.width) / 2;
      addWallPiece(group, room, batches, side, height, -(door.width / 2 + side / 2), height / 2);
      addWallPiece(group, room, batches, side, height, door.width / 2 + side / 2, height / 2);
      const lintel = height - door.height;
      addWallPiece(group, room, batches, door.width, lintel, 0, door.height + lintel / 2);
    }
    // One mesh for all the wall's trim, one for its painted shadows.
    batches.trim.flush(group, trimMaterial, track);
    const shade = batches.shade.flush(group, shadeMaterial, track);
    // Before anything else see-through on the wall, so it never darkens the lettering.
    if (shade !== undefined) shade.renderOrder = -1;
    scene.add(group);
    return group;
  };

  /**
   * The door frame: two jambs and a head, as boxes straddling the wall so both rooms see
   * them, with a casing round it on each face. Outside the walkable passage (door width
   * less the visitor's radius). One mesh.
   */
  const buildDoorFrame = (parent: Object3D, wallHeight: number) => {
    const depth = 0.2;
    const frame = new Batch();
    const outer = door.width / 2 + JAMB;
    for (const sign of [-1, 1]) {
      frame.box([JAMB, door.height, depth], [sign * (door.width / 2 + JAMB / 2), door.height / 2, 0]);
    }
    frame.box([door.width + JAMB * 2, JAMB, depth], [0, door.height + JAMB / 2, 0]);
    const hasHead = hasHeadTrim(wallHeight);
    const casingHeight = door.height + JAMB + (hasHead ? CASING : 0);
    for (const face of [-1, 1]) {
      const z = face * (depth / 2 + CASING_DEPTH / 2);
      for (const sign of [-1, 1]) {
        frame.box([CASING, casingHeight, CASING_DEPTH], [sign * (outer + CASING / 2), casingHeight / 2, z]);
      }
      if (hasHead) frame.box([(outer + CASING) * 2, CASING, CASING_DEPTH], [0, door.height + JAMB + CASING / 2, z]);
    }
    frame.flush(parent, trimMaterial, track);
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
    const recess = new Batch();
    const lights: { x: number; y: number; z: number }[] = [];
    // The engine's light pool shared out along the panels: two along one long panel,
    // one under each of three.
    const perPanel = Math.max(1, Math.floor(4 / Math.max(1, room.lightPanels.length)));
    for (const panel of room.lightPanels) {
      const mesh = new Mesh(track(new PlaneGeometry(panel.width, panel.length)), ceilingLightMaterial);
      mesh.rotation.x = Math.PI / 2;
      mesh.position.set(panel.x, wallHeight - 0.005, centerZ);
      scene.add(mesh);
      // A shallow frame round the panel, so it reads as set into the ceiling.
      const rim = 0.04;
      for (const sign of [-1, 1]) {
        recess.box([panel.width + rim * 2, rim, rim], [panel.x, wallHeight - rim / 2, centerZ + sign * (panel.length / 2 + rim / 2)]);
        recess.box([rim, rim, panel.length], [panel.x + sign * (panel.width / 2 + rim / 2), wallHeight - rim / 2, centerZ]);
      }
      for (let index = 0; index < perPanel; index += 1) {
        const along = ((index + 0.5) / perPanel - 0.5) * panel.length;
        lights.push({ x: panel.x, y: wallHeight - LIGHT_DROP, z: centerZ + along });
      }
    }
    recess.flush(scene, trimMaterial, track);
    walk.addRoomLights(lights);

    buildWall(room, "w", false);
    buildWall(room, "e", false);
    const south = buildWall(room, "s", room.hasEntrance);
    const north = buildWall(room, "n", room.hasExit);
    if (room.hasExit) buildDoorFrame(north, wallHeight);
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
        // Between the doorway's casing head and the crown moulding, where they fit;
        // otherwise the whole band over the door frame, as before the trim.
        const hasHead = hasHeadTrim(wallHeight);
        const bandBottom = door.height + JAMB + (hasHead ? CASING : 0);
        const bandTop = wallHeight - (hasHead ? CROWN_DROP : 0);
        const tallest = hasHead ? Math.min(LETTERING_HEIGHT, (bandTop - bandBottom) * 0.9) : LETTERING_HEIGHT;
        const width = Math.min(maxWidth, tallest * aspect);
        const y = (bandBottom + bandTop) / 2;
        const wordMaterial = track(new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false }));
        walk.dimMaterial(wordMaterial);
        const word = addPlane(parent, width, width / aspect, wordMaterial, 0, y);
        word.position.z = 0.005;
      }
    })();
  };

  return { addPlane, addBox, buildRoom, finishMaterial, floorMaterial, dressWithPicture, letter };
}
