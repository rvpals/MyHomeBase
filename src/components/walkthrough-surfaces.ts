// The surfaces every 3D walk-through room is made of, painted once on canvases: wooden
// planks, plaster, carpets, wall finishes, the room's name lettered in the script face, and the theme colours
// they are tinted with. Shared by Picture Gallery → Exhibitions and Video Library →
// Library View, so the two buildings look like the same architect's.
//
// Not a React component: plain three.js helpers that touch the DOM (canvas, computed
// styles, fonts), so they run in the browser only — call them from inside an effect.
// They are procedural on purpose: a walk-through needs no downloaded assets and follows
// the active theme.

import { CanvasTexture, Color, RepeatWrapping, SRGBColorSpace, Texture } from "three";
import type { CarpetColor, CarpetPattern, WallTexture } from "@/lib/room-dressing";
import type { Wall } from "@/lib/exhibitions/types";

/**
 * A theme colour, read from the page so the room wears the active theme.
 *
 * Resolved through a 2D canvas, which normalises any CSS colour (including `oklch()`,
 * which three.js can't parse) to `#rrggbb` or `rgba()`. Falls back when the variable is
 * missing, so a theme without it still draws.
 */
export function themeColor(variable: string, fallback: string): Color {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(variable).trim();
  const context = document.createElement("canvas").getContext("2d");
  if (context === null || raw === "") return new Color(fallback);
  context.fillStyle = fallback;
  context.fillStyle = raw;
  const normalised = context.fillStyle;
  const rgba = normalised.match(/rgba?\(([^)]+)\)/);
  if (rgba !== null) {
    const [r, g, b] = rgba[1].split(",").map((part) => Number.parseFloat(part));
    return new Color(r / 255, g / 255, b / 255);
  }
  return new Color(normalised);
}

/** A small seeded random, so a floor looks the same on every visit. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A three.js colour as a CSS `#rrggbb`, for drawing on a canvas. */
export const css = (color: Color) => `#${color.getHexString()}`;

/** Metres of floor one plank texture covers, each way. */
export const FLOOR_TILE = 4;

/** Which way a wall faces into its room, as a turn about y (a plane faces +z). */
export const WALL_FACING: Record<Wall, number> = { n: 0, s: Math.PI, w: Math.PI / 2, e: -Math.PI / 2 };

/** Wooden planks, 20cm wide and staggered, with grain and dark seams. */
export function woodTexture(base: Color): CanvasTexture {
  const size = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d")!;
  const random = seededRandom(7);
  const plankWidth = size / (FLOOR_TILE / 0.2);
  for (let row = 0; row * plankWidth < size; row += 1) {
    const y = row * plankWidth;
    let x = -random() * size * 0.4;
    while (x < size) {
      const length = size * (0.25 + random() * 0.25);
      const tone = base.clone().multiplyScalar(0.82 + random() * 0.3);
      context.fillStyle = css(tone);
      context.fillRect(x, y, length, plankWidth);
      // Grain: faint streaks along the plank.
      for (let streak = 0; streak < 7; streak += 1) {
        context.fillStyle = `rgba(0,0,0,${0.03 + random() * 0.05})`;
        context.fillRect(x, y + random() * plankWidth, length, 1 + random() * 1.5);
      }
      context.fillStyle = "rgba(0,0,0,0.35)";
      context.fillRect(x, y, 2, plankWidth); // end seam
      x += length;
    }
    context.fillStyle = "rgba(0,0,0,0.4)";
    context.fillRect(0, y, size, 2); // long seam
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

/**
 * Plaster: the wall colour with a fine speckle, a touch lighter toward the ceiling and
 * darker toward the floor, which is most of what makes a flat wall read as lit.
 */
export function plasterTexture(base: Color): CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d")!;
  context.fillStyle = css(base);
  context.fillRect(0, 0, size, size);
  const image = context.getImageData(0, 0, size, size);
  const random = seededRandom(11);
  for (let index = 0; index < image.data.length; index += 4) {
    const noise = (random() - 0.5) * 10;
    image.data[index] += noise;
    image.data[index + 1] += noise;
    image.data[index + 2] += noise;
  }
  context.putImageData(image, 0, 0);
  const gradient = context.createLinearGradient(0, 0, 0, size);
  gradient.addColorStop(0, "rgba(255,255,255,0.10)");
  gradient.addColorStop(0.75, "rgba(0,0,0,0)");
  gradient.addColorStop(1, "rgba(0,0,0,0.12)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  return texture;
}

// ---- Carpets ------------------------------------------------------------------------

/** Whether a pattern is one rug for the whole room, rather than a repeat. */
export function isWholeRoomCarpet(pattern: CarpetPattern): boolean {
  return pattern === "bordered" || pattern === "medallion";
}

/** A carpet's colours: its ground, a darker shade and an accent for the pattern. */
export interface CarpetColors {
  base: Color;
  /** Defaults to the ground, darkened. */
  dark?: Color;
  /** Defaults to the ground. */
  accent?: Color;
}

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
 * A carpet: a soft pile in `colors.base`, with a drawn pattern over it. `plain` (the
 * default) is the pile alone: Library View's carpet when no carpet picture is chosen.
 * The other patterns are Exhibitions' Room settings choices. A repeating pattern tiles;
 * a bordered or medallion rug is painted once for the whole floor (`isWholeRoomCarpet`),
 * so stretch it over the room rather than repeating it.
 */
export function carpetTexture(colors: CarpetColors, pattern: CarpetPattern = "plain"): CanvasTexture {
  const size = isWholeRoomCarpet(pattern) ? 1024 : 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d")!;
  const { base } = colors;
  const dark = colors.dark ?? base.clone().multiplyScalar(0.65);
  const accent = colors.accent ?? base;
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

/** Metres a repeating drawn carpet tile covers, each way. */
export const CARPET_TILE = 2;

/** Each carpet colour as a ground, a darker shade and an accent for the pattern. */
const CARPET_PALETTES: Record<CarpetColor, { base: Color; dark: Color; accent: Color }> = {
  burgundy: { base: new Color("#6e1f2a"), dark: new Color("#47121a"), accent: new Color("#c9a25a") },
  navy: { base: new Color("#22325e"), dark: new Color("#141e3b"), accent: new Color("#cdb47c") },
  sage: { base: new Color("#7d8f72"), dark: new Color("#58684f"), accent: new Color("#ece2c6") },
  charcoal: { base: new Color("#3b3b3e"), dark: new Color("#242426"), accent: new Color("#aaa49b") },
  sand: { base: new Color("#c9b48f"), dark: new Color("#a38c66"), accent: new Color("#6e5a3c") },
};

/**
 * A carpet's colours: one of the named palettes, or undefined for the theme's own carpet
 * colour, a muted version of its accent, so it suits every theme.
 */
export function carpetPalette(color: CarpetColor | undefined, theme: { brass: Color; paper: Color }): CarpetColors {
  return color === undefined ? { base: theme.brass.clone().lerp(theme.paper, 0.35).multiplyScalar(0.7) } : CARPET_PALETTES[color];
}

// ---- Walls --------------------------------------------------------------------------

/** Metres across one wall finish covers; it always covers the full wall height. */
export const WALL_TILE = 2;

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

// ---- Surface detail (Standard and High quality) ------------------------------------

/** A drawn surface's relief: a bump (normal) map and a roughness map, the same size. */
export interface SurfaceDetail {
  normal: CanvasTexture;
  roughness: CanvasTexture;
}

/**
 * The relief of a drawn surface, read from its own picture: darker is lower (a plank's
 * seam, a brick's mortar, the troughs of a carpet's pile) and a touch rougher. `depth`
 * is how deep the relief reads. Sampling wraps at the edges, so a repeating surface
 * stays seamless. Computed once per drawn texture: a few milliseconds for 1024².
 *
 * Only for drawn (canvas) textures; an uploaded picture has no relief to read from and
 * undefined comes back.
 */
export function surfaceDetail(source: Texture, depth = 2): SurfaceDetail | undefined {
  const image = source.image as HTMLCanvasElement | undefined;
  if (!(image instanceof HTMLCanvasElement)) return undefined;
  const { width, height } = image;
  const pixels = image.getContext("2d")?.getImageData(0, 0, width, height).data;
  if (pixels === undefined) return undefined;

  const height01 = new Float32Array(width * height);
  for (let index = 0; index < height01.length; index += 1) {
    const at = index * 4;
    height01[index] = (pixels[at] * 0.299 + pixels[at + 1] * 0.587 + pixels[at + 2] * 0.114) / 255;
  }
  const sample = (x: number, y: number) => height01[((y + height) % height) * width + ((x + width) % width)];

  const makeCanvas = () => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d")!;
    return { canvas, context, image: context.createImageData(width, height) };
  };
  const normal = makeCanvas();
  const rough = makeCanvas();
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      // Sobel: the slope each way, from the 3×3 around the pixel.
      const dx =
        sample(x + 1, y - 1) + 2 * sample(x + 1, y) + sample(x + 1, y + 1) -
        (sample(x - 1, y - 1) + 2 * sample(x - 1, y) + sample(x - 1, y + 1));
      const dy =
        sample(x - 1, y + 1) + 2 * sample(x, y + 1) + sample(x + 1, y + 1) -
        (sample(x - 1, y - 1) + 2 * sample(x, y - 1) + sample(x + 1, y - 1));
      const nx = -dx * depth;
      const ny = dy * depth;
      const length = Math.hypot(nx, ny, 1);
      const at = (y * width + x) * 4;
      normal.image.data[at] = ((nx / length) * 0.5 + 0.5) * 255;
      normal.image.data[at + 1] = ((ny / length) * 0.5 + 0.5) * 255;
      normal.image.data[at + 2] = ((1 / length) * 0.5 + 0.5) * 255;
      normal.image.data[at + 3] = 255;
      // Roughness in green (three.js reads G), scaling the material's own: 0.8–1.
      const roughness = (1 - sample(x, y) * 0.2) * 255;
      rough.image.data[at] = roughness;
      rough.image.data[at + 1] = roughness;
      rough.image.data[at + 2] = roughness;
      rough.image.data[at + 3] = 255;
    }
  }
  normal.context.putImageData(normal.image, 0, 0);
  rough.context.putImageData(rough.image, 0, 0);

  const asTexture = (canvas: HTMLCanvasElement) => {
    const texture = new CanvasTexture(canvas);
    // Data, not colour: no sRGB conversion.
    texture.wrapS = source.wrapS;
    texture.wrapT = source.wrapT;
    texture.anisotropy = source.anisotropy;
    return texture;
  };
  return { normal: asTexture(normal.canvas), roughness: asTexture(rough.canvas) };
}

/** Metres one repeat of an uploaded carpet or wall picture covers, each way. */
export const PICTURE_TILE = 1.5;

/**
 * An uploaded picture as a repeating surface: a carpet pattern or a wall paper from the
 * texture library (migration 0225). Resolves once the picture has arrived, or to
 * undefined when it can't be loaded; until then the caller draws the surface in its
 * plain colour and puts the picture on when it comes. Clone it per surface to set each
 * one's repeat: clones share the one image.
 */
export function pictureTexture(url: string): Promise<Texture | undefined> {
  return new Promise((resolve) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => {
      const texture = new Texture(image);
      texture.colorSpace = SRGBColorSpace;
      texture.wrapS = RepeatWrapping;
      texture.wrapT = RepeatWrapping;
      texture.anisotropy = 8;
      texture.needsUpdate = true;
      resolve(texture);
    };
    image.onerror = () => resolve(undefined);
    image.src = url;
  });
}

/**
 * A room's name in the app's script face (Admin → Display Settings → Script Fonts),
 * on a transparent canvas, as if lettered on the wall. Waits for the face to load, or
 * the canvas would fall back to a plain font.
 */
export async function letteringTexture(text: string, color: Color): Promise<{ texture: Texture; aspect: number }> {
  const family =
    getComputedStyle(document.documentElement).getPropertyValue("--font-script").trim() || "cursive";
  const fontSize = 140;
  const font = `${fontSize}px ${family}`;
  try {
    await document.fonts.load(font, text);
  } catch {
    // An unloadable face still draws, in the fallback.
  }
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d")!;
  context.font = font;
  const width = Math.min(2048, Math.ceil(context.measureText(text).width) + fontSize);
  canvas.width = width;
  canvas.height = Math.round(fontSize * 1.5);
  context.font = font;
  context.fillStyle = css(color);
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(text, canvas.width / 2, canvas.height / 2, canvas.width - fontSize / 2);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return { texture, aspect: canvas.width / canvas.height };
}
