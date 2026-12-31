// How an Exhibitions room is dressed, as three.js parts: carpets, wall finishes, and the
// furniture and plants a room can hold. Each room chooses these in its Room settings
// (migrations/0224); WHERE each piece stands is decided in `@/lib/exhibitions/layout`.
// This file only paints and models them.
//
// Exhibitions-only, unlike `@/components/walkthrough-surfaces` (planks, plaster,
// lettering), which the Video Library's walk-through shares. Browser-only: every
// function draws on a canvas, so call them from inside an effect.
//
// Procedural on purpose, like the rest of the walk-through: no downloaded assets.
// Colours here are MATERIALS (wool, brick, walnut, terracotta), not interface colours,
// so they are literals; the theme reaches the room through its walls, wood and trim.

import {
  CanvasTexture,
  Color,
  CylinderGeometry,
  BoxGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  RepeatWrapping,
  SphereGeometry,
  SRGBColorSpace,
  type BufferGeometry,
  type Material,
  type Texture,
} from "three";
import type { CarpetColor, CarpetPattern, FurnishingKind, WallTexture } from "@/lib/exhibitions/types";
import { css, plasterTexture, seededRandom } from "@/components/walkthrough-surfaces";

// ---- Carpets ------------------------------------------------------------------------

/** Each carpet colour as a ground, a darker shade and an accent for the pattern. */
const CARPET_PALETTES: Record<CarpetColor, { base: Color; dark: Color; accent: Color }> = {
  burgundy: { base: new Color("#6e1f2a"), dark: new Color("#47121a"), accent: new Color("#c9a25a") },
  navy: { base: new Color("#22325e"), dark: new Color("#141e3b"), accent: new Color("#cdb47c") },
  sage: { base: new Color("#7d8f72"), dark: new Color("#58684f"), accent: new Color("#ece2c6") },
  charcoal: { base: new Color("#3b3b3e"), dark: new Color("#242426"), accent: new Color("#aaa49b") },
  sand: { base: new Color("#c9b48f"), dark: new Color("#a38c66"), accent: new Color("#6e5a3c") },
};

/** Whether a pattern is one rug for the whole room, rather than a repeat. */
export function isWholeRoomCarpet(pattern: CarpetPattern): boolean {
  return pattern === "bordered" || pattern === "medallion";
}

/** Metres a repeating carpet tile covers, each way. */
export const CARPET_TILE = 2;

/** A woollen speckle over whatever is already drawn: what makes it read as pile. */
function addPile(context: CanvasRenderingContext2D, size: number, strength: number): void {
  const image = context.getImageData(0, 0, size, size);
  const random = seededRandom(23);
  for (let index = 0; index < image.data.length; index += 4) {
    const noise = (random() - 0.5) * strength;
    image.data[index] += noise;
    image.data[index + 1] += noise;
    image.data[index + 2] += noise;
  }
  context.putImageData(image, 0, 0);
}

/** A rug's border: a dark band, a thin accent line inside it, then the field. */
function drawBorder(context: CanvasRenderingContext2D, size: number, base: Color, dark: Color, accent: Color): void {
  const band = size * 0.07;
  context.fillStyle = css(dark);
  context.fillRect(0, 0, size, size);
  context.fillStyle = css(base);
  context.fillRect(band, band, size - band * 2, size - band * 2);
  context.strokeStyle = css(accent);
  context.lineWidth = size * 0.006;
  context.strokeRect(band * 0.5, band * 0.5, size - band, size - band);
  context.strokeRect(band * 1.25, band * 1.25, size - band * 2.5, size - band * 2.5);
  // A running motif of small diamonds along the dark band.
  context.fillStyle = css(accent);
  const step = band * 0.9;
  for (let along = band; along < size - band; along += step) {
    for (const [x, y] of [
      [along, band * 0.5],
      [along, size - band * 0.5],
      [band * 0.5, along],
      [size - band * 0.5, along],
    ]) {
      context.beginPath();
      context.moveTo(x, y - band * 0.18);
      context.lineTo(x + band * 0.18, y);
      context.lineTo(x, y + band * 0.18);
      context.lineTo(x - band * 0.18, y);
      context.closePath();
      context.fill();
    }
  }
}

/**
 * A carpet texture. Repeating patterns tile every `CARPET_TILE` metres; a bordered or
 * medallion rug is painted once for the whole floor (see `isWholeRoomCarpet`).
 */
export function carpetTexture(pattern: CarpetPattern, color: CarpetColor): CanvasTexture {
  const size = isWholeRoomCarpet(pattern) ? 1024 : 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d")!;
  const { base, dark, accent } = CARPET_PALETTES[color];
  context.fillStyle = css(base);
  context.fillRect(0, 0, size, size);

  switch (pattern) {
    case "plain":
      break;
    case "stripes": {
      const stripe = size / 8;
      for (let index = 0; index < 8; index += 2) {
        context.fillStyle = css(dark);
        context.fillRect(index * stripe, 0, stripe, size);
      }
      context.fillStyle = css(accent);
      for (let index = 0; index < 8; index += 1) context.fillRect(index * stripe - 2, 0, 4, size);
      break;
    }
    case "diamond": {
      const cell = size / 4;
      context.lineWidth = 3;
      for (let row = 0; row <= 4; row += 1) {
        for (let column = 0; column <= 4; column += 1) {
          const cx = column * cell;
          const cy = row * cell;
          context.beginPath();
          context.moveTo(cx, cy - cell * 0.42);
          context.lineTo(cx + cell * 0.42, cy);
          context.lineTo(cx, cy + cell * 0.42);
          context.lineTo(cx - cell * 0.42, cy);
          context.closePath();
          context.fillStyle = css(dark);
          context.fill();
          context.strokeStyle = css(accent);
          context.stroke();
        }
      }
      break;
    }
    case "herringbone": {
      // Short slanted blocks, alternating direction column by column.
      const column = size / 8;
      const block = column * 0.5;
      for (let c = 0; c < 8; c += 1) {
        const lean = c % 2 === 0 ? 1 : -1;
        for (let y = -column; y < size + column; y += block) {
          context.fillStyle = css(((y / block) | 0) % 2 === 0 ? dark : base);
          context.beginPath();
          const x0 = c * column;
          context.moveTo(x0, y);
          context.lineTo(x0 + column, y + lean * column * 0.5);
          context.lineTo(x0 + column, y + lean * column * 0.5 + block);
          context.lineTo(x0, y + block);
          context.closePath();
          context.fill();
        }
      }
      break;
    }
    case "bordered": {
      drawBorder(context, size, base, dark, accent);
      break;
    }
    case "medallion": {
      drawBorder(context, size, base, dark, accent);
      // The central medallion: rings of petals around a rosette.
      const centre = size / 2;
      context.fillStyle = css(dark);
      context.beginPath();
      context.ellipse(centre, centre, size * 0.24, size * 0.17, 0, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = css(accent);
      context.lineWidth = size * 0.005;
      context.stroke();
      context.fillStyle = css(accent);
      for (let petal = 0; petal < 12; petal += 1) {
        const angle = (petal / 12) * Math.PI * 2;
        context.beginPath();
        context.ellipse(
          centre + Math.cos(angle) * size * 0.1,
          centre + Math.sin(angle) * size * 0.07,
          size * 0.035,
          size * 0.014,
          angle,
          0,
          Math.PI * 2,
        );
        context.fill();
      }
      context.fillStyle = css(base);
      context.beginPath();
      context.arc(centre, centre, size * 0.04, 0, Math.PI * 2);
      context.fill();
      // Quarter medallions in the field's corners.
      context.fillStyle = css(dark);
      const inner = size * 0.105;
      for (const [x, y] of [
        [inner, inner],
        [size - inner, inner],
        [inner, size - inner],
        [size - inner, size - inner],
      ]) {
        context.beginPath();
        context.arc(x, y, size * 0.09, 0, Math.PI * 2);
        context.fill();
      }
      break;
    }
  }

  addPile(context, size, 18);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

// ---- Walls --------------------------------------------------------------------------

/**
 * The colour a wall finish takes when the room keeps "the theme's wall colour": plain
 * finishes wear the theme, but brick should look like brick and panelling like wood.
 */
export function defaultWallTint(texture: WallTexture, themeWall: Color, themeWood: Color): Color {
  switch (texture) {
    case "brick":
      return new Color(0.56, 0.28, 0.2);
    case "concrete":
      return new Color(0.64, 0.63, 0.6);
    case "panelling":
      return themeWood.clone();
    default:
      return themeWall.clone();
  }
}

/** Metres of wall one finish texture covers across; it always covers the full height. */
export const WALL_TILE = 2;

/**
 * A wall finish tinted with `tint`. The canvas is one `WALL_TILE` across and the full
 * wall high (512 × 820 for a 3.2 m wall), so courses and panels keep real proportions.
 */
export function wallTexture(kind: WallTexture, tint: Color): Texture {
  if (kind === "plaster") return plasterTexture(tint);

  const width = 512;
  const height = 820;
  const perMetre = width / WALL_TILE;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d")!;
  const random = seededRandom(31);
  const shade = (factor: number) => css(tint.clone().multiplyScalar(factor));
  context.fillStyle = css(tint);
  context.fillRect(0, 0, width, height);

  switch (kind) {
    case "damask": {
      // A symmetrical leaf-and-scroll motif in a slightly darker tint, rows staggered.
      context.fillStyle = shade(0.9);
      const cellX = perMetre * 0.5;
      const cellY = perMetre * 0.65;
      for (let row = 0; row * cellY < height + cellY; row += 1) {
        for (let column = -1; column * cellX < width + cellX; column += 1) {
          const cx = column * cellX + (row % 2 === 0 ? 0 : cellX / 2);
          const cy = row * cellY;
          for (const side of [-1, 1]) {
            context.beginPath();
            context.moveTo(cx, cy - cellY * 0.38);
            context.bezierCurveTo(cx + side * cellX * 0.34, cy - cellY * 0.2, cx + side * cellX * 0.3, cy + cellY * 0.18, cx, cy + cellY * 0.36);
            context.bezierCurveTo(cx + side * cellX * 0.1, cy + cellY * 0.1, cx + side * cellX * 0.12, cy - cellY * 0.12, cx, cy - cellY * 0.38);
            context.fill();
          }
          context.beginPath();
          context.arc(cx, cy, cellX * 0.05, 0, Math.PI * 2);
          context.fill();
        }
      }
      break;
    }
    case "stripes": {
      const stripe = perMetre * 0.12;
      for (let x = 0; x < width; x += stripe * 2) {
        context.fillStyle = shade(0.88);
        context.fillRect(x, 0, stripe, height);
        context.fillStyle = shade(1.06);
        context.fillRect(x + stripe - 1, 0, 2, height);
      }
      break;
    }
    case "panelling": {
      // Raised panels in a frame of rails and stiles, two panels a tile, a chair rail.
      const stile = perMetre * 0.09;
      const panels = [
        { top: 0.06, bottom: 0.6 },
        { top: 0.66, bottom: 0.97 },
      ];
      for (let column = 0; column < 2; column += 1) {
        const x0 = column * (width / 2) + stile;
        const x1 = (column + 1) * (width / 2) - stile;
        for (const panel of panels) {
          const y0 = height * panel.top;
          const y1 = height * panel.bottom;
          context.fillStyle = shade(0.93);
          context.fillRect(x0, y0, x1 - x0, y1 - y0);
          context.fillStyle = shade(1.12); // lit top and left bevels
          context.fillRect(x0, y0, x1 - x0, 4);
          context.fillRect(x0, y0, 4, y1 - y0);
          context.fillStyle = shade(0.7); // shadowed bottom and right
          context.fillRect(x0, y1 - 4, x1 - x0, 4);
          context.fillRect(x1 - 4, y0, 4, y1 - y0);
        }
      }
      context.fillStyle = shade(0.75);
      context.fillRect(0, height * 0.625, width, 6); // chair rail
      for (let streak = 0; streak < 160; streak += 1) {
        context.fillStyle = `rgba(0,0,0,${0.02 + random() * 0.04})`;
        context.fillRect(random() * width, 0, 1 + random(), height);
      }
      break;
    }
    case "brick": {
      // Running bond: 21.5 × 6.5 cm bricks with 1 cm mortar.
      const brickW = perMetre * 0.215;
      const brickH = perMetre * 0.065;
      const joint = perMetre * 0.01;
      context.fillStyle = css(new Color(0.78, 0.75, 0.7));
      context.fillRect(0, 0, width, height);
      for (let row = 0; row * (brickH + joint) < height; row += 1) {
        const y = row * (brickH + joint);
        const offset = row % 2 === 0 ? 0 : (brickW + joint) / 2;
        for (let x = -offset; x < width; x += brickW + joint) {
          context.fillStyle = shade(0.82 + random() * 0.3);
          context.fillRect(x, y, brickW, brickH);
        }
      }
      break;
    }
    case "concrete": {
      for (let blotch = 0; blotch < 90; blotch += 1) {
        context.fillStyle = `rgba(0,0,0,${0.02 + random() * 0.04})`;
        context.beginPath();
        context.arc(random() * width, random() * height, 10 + random() * 60, 0, Math.PI * 2);
        context.fill();
      }
      // Formwork: a seam every 1.2 m and tie holes on a 60 cm grid.
      const tie = perMetre * 0.6;
      for (let y = tie / 2; y < height; y += tie) {
        for (let x = tie / 2; x < width; x += tie) {
          context.fillStyle = "rgba(0,0,0,0.35)";
          context.beginPath();
          context.arc(x, y, 4, 0, Math.PI * 2);
          context.fill();
        }
      }
      context.fillStyle = "rgba(0,0,0,0.12)";
      for (let y = perMetre * 1.2; y < height; y += perMetre * 1.2) context.fillRect(0, y, width, 2);
      break;
    }
    case "linen": {
      // A fine weave: faint threads both ways.
      for (let x = 0; x < width; x += 3) {
        context.fillStyle = `rgba(0,0,0,${0.03 + random() * 0.04})`;
        context.fillRect(x, 0, 1, height);
      }
      for (let y = 0; y < height; y += 3) {
        context.fillStyle = `rgba(255,255,255,${0.03 + random() * 0.04})`;
        context.fillRect(0, y, width, 1);
      }
      break;
    }
  }

  // The same light-from-above gradient plaster has, so every finish reads as lit.
  const gradient = context.createLinearGradient(0, 0, 0, height);
  gradient.addColorStop(0, "rgba(255,255,255,0.08)");
  gradient.addColorStop(0.75, "rgba(0,0,0,0)");
  gradient.addColorStop(1, "rgba(0,0,0,0.12)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, width, height);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

// ---- Furniture and plants -----------------------------------------------------------

/**
 * Builds the furniture models. One kit per scene: its geometries and materials are made
 * once and shared by every piece, and handed to `track` so the scene disposes them.
 *
 * Each model stands on the floor at its origin, `width` along its x and `depth` along
 * its z, front toward +z, matching the footprint `furnishRoom` gives it.
 */
export function createFurnitureKit(
  track: <T extends { dispose: () => void }>(item: T) => T,
  woodColor: Color,
  reflections: Texture,
): (kind: FurnishingKind) => Group {
  const material = (color: Color, roughness: number, metalness = 0): Material =>
    track(new MeshStandardMaterial({ color, roughness, metalness, envMap: reflections, envMapIntensity: 0.6 }));
  const leather = material(new Color(0.24, 0.14, 0.09), 0.55);
  const fabric = material(new Color(0.27, 0.36, 0.34), 0.95);
  const cushion = material(new Color(0.32, 0.42, 0.4), 0.95);
  const metal = material(new Color(0.18, 0.18, 0.19), 0.35, 0.85);
  const wood = material(woodColor.clone().multiplyScalar(0.8), 0.5);
  const brassy = material(new Color(0.78, 0.6, 0.3), 0.3, 0.9);
  const ceramic = material(new Color(0.9, 0.88, 0.83), 0.3);
  const terracotta = material(new Color(0.62, 0.33, 0.22), 0.85);
  const soil = material(new Color(0.18, 0.12, 0.08), 1);
  const leaf = material(new Color(0.16, 0.36, 0.15), 0.6);
  const leafLight = material(new Color(0.26, 0.48, 0.2), 0.6);
  const stem = material(new Color(0.3, 0.24, 0.14), 0.8);

  const geometries = new Map<string, BufferGeometry>();
  const box = (w: number, h: number, d: number) => {
    const key = `b${w},${h},${d}`;
    if (!geometries.has(key)) geometries.set(key, track(new BoxGeometry(w, h, d)));
    return geometries.get(key)!;
  };
  const cylinder = (top: number, bottom: number, h: number) => {
    const key = `c${top},${bottom},${h}`;
    if (!geometries.has(key)) geometries.set(key, track(new CylinderGeometry(top, bottom, h, 24)));
    return geometries.get(key)!;
  };
  const leafGeometry = track(new SphereGeometry(1, 10, 6));

  const part = (group: Group, geometry: BufferGeometry, mat: Material, x: number, y: number, z: number) => {
    const mesh = new Mesh(geometry, mat);
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  };

  const bench = () => {
    const group = new Group();
    part(group, box(1.6, 0.06, 0.48), wood, 0, 0.4, 0);
    part(group, box(1.54, 0.08, 0.44), leather, 0, 0.47, 0); // the upholstered top
    for (const x of [-0.7, 0.7]) {
      for (const z of [-0.19, 0.19]) part(group, box(0.04, 0.37, 0.04), metal, x, 0.185, z);
      part(group, box(0.04, 0.04, 0.42), metal, x, 0.08, 0); // stretcher
    }
    return group;
  };

  const armchair = () => {
    const group = new Group();
    for (const x of [-0.33, 0.33]) {
      for (const z of [-0.33, 0.33]) part(group, box(0.05, 0.1, 0.05), wood, x, 0.05, z);
    }
    part(group, box(0.8, 0.26, 0.8), fabric, 0, 0.23, 0); // base
    part(group, box(0.6, 0.12, 0.62), cushion, 0, 0.42, 0.06); // seat cushion
    part(group, box(0.8, 0.58, 0.16), fabric, 0, 0.55, -0.32); // back
    part(group, box(0.6, 0.36, 0.1), cushion, 0, 0.62, -0.2); // back cushion
    for (const x of [-0.34, 0.34]) part(group, box(0.12, 0.3, 0.78), fabric, x, 0.45, 0.01); // arms
    return group;
  };

  const sideTable = () => {
    const group = new Group();
    part(group, cylinder(0.25, 0.25, 0.03), wood, 0, 0.56, 0);
    part(group, cylinder(0.03, 0.03, 0.52), brassy, 0, 0.29, 0);
    part(group, cylinder(0.17, 0.19, 0.03), brassy, 0, 0.015, 0);
    part(group, cylinder(0.04, 0.06, 0.2), ceramic, 0.06, 0.675, 0.02); // a vase
    return group;
  };

  const sideboard = () => {
    const group = new Group();
    for (const x of [-0.74, 0.74]) {
      for (const z of [-0.18, 0.18]) part(group, box(0.04, 0.12, 0.04), wood, x, 0.06, z);
    }
    part(group, box(1.6, 0.66, 0.45), wood, 0, 0.45, 0); // body
    part(group, box(1.64, 0.03, 0.48), wood, 0, 0.795, 0); // top
    // Four doors: dark seams between them, a brass pull on each.
    for (const x of [-0.4, 0, 0.4]) part(group, box(0.008, 0.6, 0.01), metal, x, 0.45, 0.226);
    for (const x of [-0.6, -0.2, 0.2, 0.6]) part(group, box(0.012, 0.12, 0.02), brassy, x + (x < 0 ? 0.15 : -0.15), 0.5, 0.235);
    // On top: a vase and a pair of books.
    part(group, cylinder(0.05, 0.08, 0.3), ceramic, -0.5, 0.96, 0);
    part(group, box(0.26, 0.04, 0.2), leather, 0.45, 0.83, 0);
    part(group, box(0.24, 0.035, 0.18), cushion, 0.46, 0.867, 0.01);
    return group;
  };

  const plant = () => {
    const group = new Group();
    part(group, cylinder(0.2, 0.15, 0.42), terracotta, 0, 0.21, 0);
    part(group, cylinder(0.22, 0.22, 0.05), terracotta, 0, 0.42, 0); // rim
    part(group, cylinder(0.19, 0.19, 0.01), soil, 0, 0.44, 0);
    part(group, cylinder(0.015, 0.02, 0.8), stem, 0, 0.84, 0);
    // Leaves spiral up the stem, each a flattened ellipsoid tilted out and down.
    const random = seededRandom(5);
    const count = 22;
    for (let index = 0; index < count; index += 1) {
      const t = index / count;
      const angle = index * 2.4;
      const reach = 0.12 + (1 - t) * 0.14;
      const mesh = part(
        group,
        leafGeometry,
        index % 3 === 0 ? leafLight : leaf,
        Math.cos(angle) * reach,
        0.6 + t * 0.75,
        Math.sin(angle) * reach,
      );
      mesh.scale.set(0.07 + random() * 0.02, 0.012, 0.17 + random() * 0.05);
      // "YXZ": tilt about the leaf's own axis first, then turn it to point outward.
      mesh.rotation.set(0.35 + random() * 0.3, Math.PI / 2 - angle, 0, "YXZ");
    }
    return group;
  };

  const builders: Record<FurnishingKind, () => Group> = {
    bench,
    armchair,
    "side-table": sideTable,
    sideboard,
    plant,
  };
  return (kind) => builders[kind]();
}
