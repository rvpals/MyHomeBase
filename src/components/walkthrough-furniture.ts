// Furniture for the 3D walk-through rooms: the one kit Video Library → Library View's
// reading corners (a couch, armchairs, a coffee table, rugs, floor lamps, a reading table
// and its chairs) and Picture Gallery → Exhibitions' rooms (benches, armchairs round a
// side table, a sideboard) are both furnished from, with potted plants in either
// (2026-12-31: one kit, Library View's look). Built from boxes, cylinders and faceted
// spheres, so nothing is downloaded and every piece is drawn the same on any device.
//
// Not a React component: plain three.js, run from inside a walk-through's effect. Each
// builder returns a Group standing on the floor at its origin, its front facing +z, and
// exactly the footprint the caller passes — its module's floor plan walks visitors
// round that same box, so what you bump into is what you see.
//
// Finer (2027-01-01): upholstery is rounded (cushions, arms, backs, pillows), legs are
// turned and tapered, plants are fuller. Each piece's parts are then merged into one
// mesh per material, so a couch is two or three draw calls, not twenty.

import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshStandardMaterial,
  type BufferGeometry,
  type Material,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/** Every piece the kit builds. Each module's floor plan uses some of them. */
export type WalkthroughFurnitureKind =
  | "couch"
  | "armchair"
  | "coffee-table"
  | "rug"
  | "floor-lamp"
  | "plant"
  | "reading-table"
  | "chair"
  | "bench"
  | "side-table"
  | "sideboard";

/** A piece's size: `width` along its own x, `depth` along its own z, `height` up. */
export interface FurnitureSize {
  width: number;
  depth: number;
  /** Defaults to the piece's usual height. */
  height?: number;
}

/** Each piece's usual height, when its floor plan gives only a footprint. */
const USUAL_HEIGHT: Record<WalkthroughFurnitureKind, number> = {
  couch: 0.85,
  armchair: 0.9,
  "coffee-table": 0.42,
  rug: 0.01,
  "floor-lamp": 1.6,
  plant: 1.2,
  "reading-table": 0.75,
  chair: 0.9,
  bench: 0.51,
  "side-table": 0.58,
  sideboard: 0.81,
};

type Track = <T extends { dispose: () => void }>(item: T) => T;

/** The materials every piece is made from, created once per scene. */
export interface FurnitureMaterials {
  /** Upholstery, three colourways (a piece's `tone`). */
  fabric: Material[];
  /** Rugs, three colourways; the border wears the next one along. */
  rug: Material[];
  /** Plant foliage, three greens. */
  leaf: Material[];
  wood: Material;
  darkWood: Material;
  metal: Material;
  pot: Material;
  soil: Material;
  /** The lamp's shade: lit from within, so it glows a little. */
  shade: Material;
  /** Book covers, for the tables' little stacks. */
  books: Material[];
  paper: Material;
  /** Pulls, a table's stem: the theme's brass, polished. */
  brass: Material;
  /** A vase. */
  ceramic: Material;
}

/** Cozy colours, nudged toward the theme's paper so they sit in its light. */
export function furnitureMaterials(theme: { paper: Color; brass: Color; ink: Color }, track: Track): FurnitureMaterials {
  const tint = (hex: string, amount = 0.15) => new Color(hex).lerp(theme.paper, amount);
  const matte = (color: Color, roughness = 0.9) => track(new MeshStandardMaterial({ color, roughness }));
  return {
    fabric: [tint("#3e6b67"), tint("#9a4d32"), tint("#7d8a5c")].map((color) => matte(color, 0.95)),
    rug: [tint("#7a2f2f", 0.1), tint("#2f4a6d", 0.1), tint("#c2a25e", 0.1)].map((color) => matte(color, 1)),
    leaf: [tint("#2f6b3a", 0.05), tint("#4d7d2f", 0.05), tint("#295c4f", 0.05)].map((color) =>
      track(new MeshStandardMaterial({ color, roughness: 0.8, flatShading: true })),
    ),
    wood: matte(theme.brass.clone().lerp(theme.ink, 0.25), 0.55),
    darkWood: matte(theme.brass.clone().lerp(theme.ink, 0.65), 0.5),
    metal: track(new MeshStandardMaterial({ color: new Color(0.2, 0.2, 0.2), metalness: 0.7, roughness: 0.35 })),
    pot: matte(tint("#b5653d", 0.1), 0.85),
    soil: matte(new Color(0.18, 0.12, 0.08), 1),
    shade: track(
      new MeshStandardMaterial({
        color: new Color(1, 0.95, 0.85),
        emissive: new Color(1, 0.85, 0.6),
        emissiveIntensity: 0.6,
        roughness: 1,
      }),
    ),
    books: ["#6b2d2d", "#2d4a6b", "#3d5c3a", "#8a6d2f"].map((hex) => matte(tint(hex, 0.1), 0.8)),
    paper: matte(new Color(0.96, 0.94, 0.88), 1),
    brass: track(new MeshStandardMaterial({ color: theme.brass.clone(), metalness: 0.8, roughness: 0.3 })),
    ceramic: matte(tint("#e6e0d4", 0.1), 0.35),
  };
}

/** Builds one piece, `footprint` in size. `tone` picks its colourway where it has one. */
export function buildFurniture(
  kind: WalkthroughFurnitureKind,
  footprint: FurnitureSize,
  tone: number,
  materials: FurnitureMaterials,
  track: Track,
): Group {
  const group = new Group();
  const size = { width: footprint.width, depth: footprint.depth, height: footprint.height ?? USUAL_HEIGHT[kind] };
  const add = (geometry: BufferGeometry, material: Material, x: number, y: number, z: number, rotationY = 0) => {
    const mesh = new Mesh(track(geometry), material);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotationY;
    group.add(mesh);
    return mesh;
  };
  const fabric = materials.fabric[tone % materials.fabric.length];
  const accent = materials.fabric[(tone + 1) % materials.fabric.length];
  const isSoft = (material: Material) => materials.fabric.includes(material);
  /** A box; upholstery gets rounded edges, as a stuffed cushion has. */
  const box = (width: number, height: number, depth: number, material: Material, x: number, y: number, z: number, rotationY = 0) => {
    const radius = Math.min(0.045, Math.min(width, height, depth) / 2.5);
    const geometry = isSoft(material) ? new RoundedBoxGeometry(width, height, depth, 2, radius) : new BoxGeometry(width, height, depth);
    return add(geometry, material, x, y, z, rotationY);
  };
  /** Four legs: turned and tapered when round, else square. */
  const legs = (width: number, depth: number, height: number, inset: number, thickness: number, material: Material, isTurned = true) => {
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const x = sx * (width / 2 - inset);
        const z = sz * (depth / 2 - inset);
        if (isTurned) {
          add(new CylinderGeometry(thickness * 0.5, thickness * 0.32, height, 10), material, x, height / 2, z);
        } else {
          box(thickness, height, thickness, material, x, height / 2, z);
        }
      }
    }
  };
  /** A small stack of books, for a tabletop at height `y`. */
  const bookStack = (x: number, y: number, z: number, count: number) => {
    let top = y;
    for (let index = 0; index < count; index += 1) {
      const thick = 0.035 + (index % 2) * 0.01;
      box(0.24 - index * 0.02, thick, 0.17, materials.books[(tone + index) % materials.books.length], x, top + thick / 2, z, index * 0.25);
      top += thick;
    }
  };

  switch (kind) {
    case "couch": {
      const { width, depth } = size;
      const legHeight = 0.08;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          add(new CylinderGeometry(0.03, 0.025, legHeight, 10), materials.darkWood, sx * (width / 2 - 0.12), legHeight / 2, sz * (depth / 2 - 0.12));
        }
      }
      box(width, 0.2, depth, fabric, 0, legHeight + 0.1, 0); // the base
      for (const sx of [-1, 1]) {
        box(width / 2 - 0.22, 0.16, depth - 0.3, fabric, sx * (width / 4 - 0.01), legHeight + 0.28, 0.09); // seat cushions
        box(0.2, 0.62 - legHeight, depth, fabric, sx * (width / 2 - 0.1), legHeight + (0.62 - legHeight) / 2, 0); // arms
      }
      box(width - 0.4, 0.5, 0.24, fabric, 0, legHeight + 0.55, -depth / 2 + 0.12); // the back
      // Two throw pillows in the other colourway, set at a slant.
      for (const sx of [-1, 1]) {
        const pillow = box(0.42, 0.38, 0.12, accent, sx * 0.62, legHeight + 0.54, -depth / 2 + 0.32, sx * 0.25);
        pillow.rotation.x = -0.25;
      }
      break;
    }
    case "armchair": {
      const { width, depth } = size;
      const legHeight = 0.1;
      legs(width, depth, legHeight, 0.1, 0.05, materials.darkWood);
      box(width, 0.18, depth, fabric, 0, legHeight + 0.09, 0);
      box(width - 0.3, 0.15, depth - 0.25, fabric, 0, legHeight + 0.25, 0.07);
      for (const sx of [-1, 1]) box(0.15, 0.4, depth, fabric, sx * (width / 2 - 0.075), legHeight + 0.38, 0);
      box(width - 0.3, 0.55, 0.2, fabric, 0, legHeight + 0.6, -depth / 2 + 0.1);
      const pillow = box(0.34, 0.3, 0.1, accent, 0, legHeight + 0.5, -depth / 2 + 0.26);
      pillow.rotation.x = -0.2;
      break;
    }
    case "coffee-table": {
      const { width, depth, height } = size;
      box(width, 0.05, depth, materials.wood, 0, height - 0.025, 0);
      legs(width, depth, height - 0.05, 0.06, 0.05, materials.darkWood);
      box(width - 0.12, 0.03, depth - 0.12, materials.darkWood, 0, 0.12, 0); // the lower shelf
      bookStack(-0.25, height, 0.02, 3);
      add(new CylinderGeometry(0.05, 0.045, 0.1, 16), materials.pot, 0.3, height + 0.05, -0.05); // a mug
      break;
    }
    case "rug": {
      const { width, depth } = size;
      box(width, 0.008, depth, materials.rug[(tone + 1) % materials.rug.length], 0, 0.004, 0); // border
      box(width - 0.3, 0.01, depth - 0.3, materials.rug[tone % materials.rug.length], 0, 0.005, 0);
      break;
    }
    case "floor-lamp": {
      const { height } = size;
      add(new CylinderGeometry(0.16, 0.18, 0.03, 24), materials.metal, 0, 0.015, 0);
      add(new CylinderGeometry(0.015, 0.015, height - 0.3, 8), materials.metal, 0, (height - 0.3) / 2, 0);
      add(new CylinderGeometry(0.13, 0.2, 0.3, 24, 1, true), materials.shade, 0, height - 0.15, 0);
      break;
    }
    case "plant": {
      add(new CylinderGeometry(0.2, 0.15, 0.35, 20), materials.pot, 0, 0.175, 0);
      add(new CylinderGeometry(0.18, 0.18, 0.02, 20), materials.soil, 0, 0.34, 0);
      const leaf = materials.leaf[tone % materials.leaf.length];
      // A few stems up from the soil, then faceted clumps of foliage round them, the same
      // shape for the same tone.
      for (const [x, z, lean] of [[0.03, 0.02, 0.12], [-0.04, -0.02, -0.1], [0.01, -0.04, 0.05]] as const) {
        const stem = add(new CylinderGeometry(0.008, 0.012, 0.5, 5), materials.darkWood, x, 0.58, z);
        stem.rotation.z = lean;
      }
      const clumps: [number, number, number, number][] = [
        [0, 0.6, 0, 0.22],
        [0.13, 0.7, 0.04, 0.16],
        [-0.12, 0.72, -0.05, 0.15],
        [0.05, 0.72, -0.13, 0.14],
        [-0.04, 0.74, 0.12, 0.14],
        [0.1, 0.88, 0.05, 0.17],
        [-0.09, 0.84, -0.06, 0.16],
        [0.02, 1.05, -0.02, 0.13],
      ];
      clumps.forEach(([x, y, z, radius], index) => {
        const clump = add(new IcosahedronGeometry(radius, 1), leaf, x, y, z, index * 0.7 + tone);
        clump.scale.y = 1.25;
      });
      break;
    }
    case "reading-table": {
      const { width, depth, height } = size;
      box(width, 0.05, depth, materials.wood, 0, height - 0.025, 0);
      legs(width, depth, height - 0.05, 0.08, 0.06, materials.darkWood);
      bookStack(-0.55, height, -0.15, 4);
      // An open book: two pages, tilted up from the spine.
      for (const sx of [-1, 1]) {
        const page = box(0.2, 0.012, 0.28, materials.paper, sx * 0.105 + 0.3, height + 0.02, 0.1);
        page.rotation.z = sx * -0.08;
      }
      break;
    }
    case "chair": {
      const { width, depth } = size;
      const seat = 0.45;
      legs(width - 0.05, depth - 0.05, seat, 0.04, 0.04, materials.darkWood);
      box(width - 0.05, 0.05, depth - 0.05, materials.wood, 0, seat, 0);
      box(width - 0.05, 0.4, 0.04, materials.wood, 0, seat + 0.25, -depth / 2 + 0.045);
      break;
    }
    case "bench": {
      // A gallery bench: an upholstered top on a wooden frame, with a stretcher each end.
      const { width, depth, height } = size;
      box(width, 0.06, depth - 0.02, materials.wood, 0, height - 0.11, 0);
      box(width - 0.06, 0.08, depth - 0.06, fabric, 0, height - 0.04, 0);
      legs(width - 0.1, depth - 0.1, height - 0.14, 0.03, 0.05, materials.darkWood);
      for (const sx of [-1, 1]) box(0.05, 0.04, depth - 0.14, materials.darkWood, sx * (width / 2 - 0.08), 0.08, 0);
      break;
    }
    case "side-table": {
      // A round top on a brass stem, with a vase.
      const { width, height } = size;
      const radius = width / 2;
      add(new CylinderGeometry(radius, radius, 0.03, 24), materials.wood, 0, height - 0.015, 0);
      add(new CylinderGeometry(0.03, 0.03, height - 0.06, 10), materials.brass, 0, (height - 0.03) / 2, 0);
      add(new CylinderGeometry(radius * 0.7, radius * 0.75, 0.03, 20), materials.brass, 0, 0.015, 0);
      add(new CylinderGeometry(0.04, 0.06, 0.2, 14), materials.ceramic, 0.06, height + 0.1, 0.02);
      break;
    }
    case "sideboard": {
      // A long low cabinet on short legs: four doors with brass pulls, a vase and books on top.
      const { width, depth, height } = size;
      legs(width - 0.1, depth - 0.1, 0.12, 0.02, 0.04, materials.darkWood);
      box(width, height - 0.15, depth, materials.wood, 0, 0.12 + (height - 0.15) / 2, 0);
      box(width + 0.04, 0.03, depth + 0.03, materials.darkWood, 0, height - 0.015, 0);
      for (const x of [-width / 4, 0, width / 4]) {
        box(0.008, height - 0.21, 0.01, materials.darkWood, x, 0.12 + (height - 0.15) / 2, depth / 2 + 0.002);
      }
      for (const x of [-0.6, -0.2, 0.2, 0.6]) {
        const at = (x * width) / 1.6;
        box(0.012, 0.12, 0.02, materials.brass, at + (at < 0 ? 0.15 : -0.15), height - 0.31, depth / 2 + 0.01);
      }
      add(new CylinderGeometry(0.05, 0.08, 0.3, 16), materials.ceramic, -width * 0.31, height + 0.15, 0);
      bookStack(width * 0.28, height, 0, 2);
      break;
    }
  }
  return mergeByMaterial(group, track);
}

/**
 * The piece's parts merged into one mesh per material, each part's placement baked in.
 * Rounded boxes come unindexed, so every part is unindexed first: the merge needs them
 * alike.
 */
function mergeByMaterial(group: Group, track: Track): Group {
  const byMaterial = new Map<Material, BufferGeometry[]>();
  for (const child of group.children) {
    if (!(child instanceof Mesh)) continue;
    child.updateMatrix();
    const source = child.geometry as BufferGeometry;
    const part = (source.index !== null ? source.toNonIndexed() : source.clone()).applyMatrix4(child.matrix);
    source.dispose();
    const material = child.material as Material;
    byMaterial.set(material, [...(byMaterial.get(material) ?? []), part]);
  }
  const merged = new Group();
  for (const [material, parts] of byMaterial) {
    const geometry = mergeGeometries(parts, false);
    for (const part of parts) part.dispose();
    if (geometry !== null) merged.add(new Mesh(track(geometry), material));
  }
  return merged;
}
