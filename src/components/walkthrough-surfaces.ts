// The surfaces every 3D walk-through room is made of, painted once on canvases: wooden
// planks, plaster, the room's name lettered in the script face, and the theme colours
// they are tinted with. Shared by Picture Gallery → Exhibitions and Video Library →
// Library View, so the two buildings look like the same architect's.
//
// Not a React component: plain three.js helpers that touch the DOM (canvas, computed
// styles, fonts), so they run in the browser only — call them from inside an effect.
// They are procedural on purpose: a walk-through needs no downloaded assets and follows
// the active theme.

import { CanvasTexture, Color, RepeatWrapping, SRGBColorSpace, Texture } from "three";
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

/**
 * A plain carpet (Library settings, migration 0225): a fine, soft pile in the given
 * colour, with no pattern. Used when a room's floor is carpet but no carpet picture is
 * chosen. Covers `FLOOR_TILE` metres each way, like the planks.
 */
export function carpetTexture(base: Color): CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d")!;
  context.fillStyle = css(base);
  context.fillRect(0, 0, size, size);
  const image = context.getImageData(0, 0, size, size);
  const random = seededRandom(23);
  for (let index = 0; index < image.data.length; index += 4) {
    const noise = (random() - 0.5) * 22;
    image.data[index] += noise;
    image.data[index + 1] += noise;
    image.data[index + 2] += noise;
  }
  context.putImageData(image, 0, 0);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  return texture;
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
