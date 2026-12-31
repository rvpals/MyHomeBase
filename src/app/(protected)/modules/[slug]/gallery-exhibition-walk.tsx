"use client";

// The 3D walk-through of one exhibition: rooms, doorways and framed photographs, drawn
// with plain three.js (no React renderer), the same way the VR video player is.
//
// It DECIDES nothing. Where every room and picture is, where a visitor may stand and
// which way to walk to a tapped point all come from `@/lib/exhibitions/layout`
// (imported directly, not through the module's index: see the note there). This file
// only builds meshes from that plan and turns pointer and key input into calls on it.
//
// Loaded with `next/dynamic` and `ssr: false` by the Exhibitions view, so three.js is
// fetched only when someone presses "Walk through".
//
// Narrow behaviour: the same component on a phone. Drag looks around, a tap on the
// floor walks there, a tap on a picture opens it; the keyboard is optional. The canvas
// sets `touch-action: none` so a drag turns the view instead of scrolling the page.
// The HUD is positioned inside the canvas's own box, never `fixed`, so this adds no
// surface to the shell's floating layer.

import { useEffect, useRef, useState } from "react";
import {
  AdditiveBlending,
  BoxGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  ExtrudeGeometry,
  Fog,
  FrontSide,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NeutralToneMapping,
  Path,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Raycaster,
  Shape,
  SRGBColorSpace,
  Scene,
  TextureLoader,
  Vector2,
  WebGLRenderer,
  type Material,
  type Object3D,
  type Texture,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { Button } from "@/components/button";
import {
  FLOOR_TILE,
  letteringTexture,
  PICTURE_TILE,
  pictureTexture,
  themeColor,
  WALL_FACING,
  woodTexture,
} from "@/components/walkthrough-surfaces";
import {
  CARPET_TILE,
  carpetTexture,
  createFurnitureKit,
  defaultWallTint,
  isWholeRoomCarpet,
  WALL_TILE,
  wallTexture,
} from "./gallery-exhibition-dressing";
import {
  constrainMove,
  planWalk,
  roomIndexAt,
  startPoint,
} from "@/lib/exhibitions/layout";
import type {
  ExhibitionLayout,
  FloorPoint,
  FrameStyleName,
  RoomSettings,
  Wall,
  WallTexture,
} from "@/lib/exhibitions/types";

const EYE_HEIGHT = 1.6;
const WALK_SPEED = 2.6; // metres a second, keys
const PATH_SPEED = 3.2; // metres a second, tap-to-walk
const TURN_SPEED = 1.8; // radians a second, arrow keys
const DRAG_TURN = 0.005; // radians a pixel
const DRAG_THRESHOLD = 6; // pixels before a press counts as a drag, not a tap
const PITCH_LIMIT = 0.7;
const SKIRTING_HEIGHT = 0.12;

// ---- Frames ---------------------------------------------------------------------------
//
// A frame is a moulding: a rectangular ring extruded with a rounded bevel, so its
// corners come out mitred and its edges catch the light. Some styles add a second,
// narrower ring at the sight edge: a raised bead on the gilt frame, a thin gold fillet
// on the walnut. Inside it, a mat, and a bright bevel-cut edge around the photo.
//
// Which style a picture wears is decided in the library (`placement.frameStyle`): the
// one chosen for it, else one from the automatic mix, picked by its path.

/** A ring of moulding: `band` wide, `depth` deep, edges rounded by `bevel`. */
interface Moulding {
  band: number;
  depth: number;
  bevel: number;
}

interface Finish {
  color: Color;
  metalness: number;
  roughness: number;
  /** How strongly it reflects the studio environment. */
  reflection: number;
}

interface FrameStyle {
  moulding: Moulding;
  /** The second ring, `inset` metres inside the frame's opening (0 = on its edge). */
  lip?: Moulding & { inset: number };
  /** Mat width around the photo. */
  mat: number;
  frame: Finish;
  lipFrame?: Finish;
  matColor: Color;
  /** A second, coloured mat just around the photo (a double mat). */
  innerMat?: { width: number; color: Color };
}

const GOLD: Finish = { color: new Color(0.83, 0.64, 0.3), metalness: 0.9, roughness: 0.32, reflection: 1.1 };
const OLD_GOLD: Finish = { ...GOLD, color: new Color(0.72, 0.53, 0.22), roughness: 0.4 };
const GOLD_FILLET = { inset: 0.012, band: 0.012, depth: 0.012, bevel: 0.003 };
const CREAM = new Color(0.95, 0.92, 0.84);
const WHITE_MAT = new Color(0.98, 0.98, 0.97);

const FRAME_STYLES: Record<FrameStyleName, FrameStyle> = {
  gilt: {
    moulding: { band: 0.1, depth: 0.055, bevel: 0.018 },
    lip: { inset: 0, band: 0.035, depth: 0.075, bevel: 0.012 },
    mat: 0.08,
    frame: GOLD,
    lipFrame: OLD_GOLD,
    matColor: CREAM,
  },
  walnut: {
    moulding: { band: 0.075, depth: 0.045, bevel: 0.012 },
    lip: GOLD_FILLET,
    mat: 0.07,
    frame: { color: new Color(0.24, 0.14, 0.08), metalness: 0, roughness: 0.45, reflection: 0.5 },
    lipFrame: GOLD,
    matColor: new Color(0.96, 0.95, 0.91),
  },
  black: {
    moulding: { band: 0.03, depth: 0.035, bevel: 0.004 },
    mat: 0.12,
    frame: { color: new Color(0.05, 0.05, 0.05), metalness: 0.1, roughness: 0.35, reflection: 0.7 },
    matColor: WHITE_MAT,
  },
  oak: {
    moulding: { band: 0.05, depth: 0.04, bevel: 0.008 },
    mat: 0.06,
    frame: { color: new Color(0.7, 0.53, 0.34), metalness: 0, roughness: 0.55, reflection: 0.35 },
    matColor: new Color(0.97, 0.96, 0.93),
  },
  silver: {
    moulding: { band: 0.085, depth: 0.05, bevel: 0.014 },
    lip: { inset: 0, band: 0.025, depth: 0.065, bevel: 0.01 },
    mat: 0.08,
    frame: { color: new Color(0.76, 0.76, 0.78), metalness: 0.9, roughness: 0.3, reflection: 1.1 },
    lipFrame: { color: new Color(0.6, 0.6, 0.62), metalness: 0.9, roughness: 0.4, reflection: 1 },
    matColor: new Color(0.93, 0.93, 0.92),
  },
  white: {
    moulding: { band: 0.05, depth: 0.04, bevel: 0.006 },
    mat: 0.1,
    frame: { color: new Color(0.93, 0.93, 0.91), metalness: 0, roughness: 0.5, reflection: 0.4 },
    matColor: WHITE_MAT,
  },
  ebony: {
    moulding: { band: 0.07, depth: 0.05, bevel: 0.01 },
    lip: GOLD_FILLET,
    mat: 0.09,
    frame: { color: new Color(0.06, 0.05, 0.05), metalness: 0, roughness: 0.3, reflection: 0.8 },
    lipFrame: GOLD,
    matColor: new Color(0.95, 0.94, 0.9),
  },
  barnwood: {
    moulding: { band: 0.09, depth: 0.04, bevel: 0.004 },
    mat: 0.05,
    frame: { color: new Color(0.45, 0.38, 0.3), metalness: 0, roughness: 0.92, reflection: 0.1 },
    matColor: new Color(0.9, 0.87, 0.8),
  },
  // A floated print: thin wood, and a dark gap instead of a mat, so the photo seems to
  // hover in the frame.
  float: {
    moulding: { band: 0.025, depth: 0.05, bevel: 0.003 },
    mat: 0.035,
    frame: { color: new Color(0.55, 0.42, 0.28), metalness: 0, roughness: 0.5, reflection: 0.3 },
    matColor: new Color(0.1, 0.1, 0.1),
  },
  aluminium: {
    moulding: { band: 0.02, depth: 0.03, bevel: 0.002 },
    mat: 0.1,
    frame: { color: new Color(0.78, 0.79, 0.8), metalness: 1, roughness: 0.45, reflection: 1 },
    matColor: WHITE_MAT,
  },
  lacquer: {
    moulding: { band: 0.07, depth: 0.045, bevel: 0.012 },
    lip: { ...GOLD_FILLET, band: 0.01 },
    mat: 0.08,
    frame: { color: new Color(0.55, 0.07, 0.06), metalness: 0, roughness: 0.2, reflection: 0.9 },
    lipFrame: GOLD,
    matColor: new Color(0.95, 0.93, 0.86),
  },
  ornate: {
    moulding: { band: 0.13, depth: 0.07, bevel: 0.022 },
    lip: { inset: 0, band: 0.045, depth: 0.09, bevel: 0.015 },
    mat: 0.07,
    frame: GOLD,
    lipFrame: OLD_GOLD,
    matColor: CREAM,
    innerMat: { width: 0.025, color: new Color(0.45, 0.15, 0.12) },
  },
};

/** The widest frame plus mat: how far below a picture its note label must start. */
const MAX_FRAME_BORDER = Math.max(
  ...Object.values(FRAME_STYLES).map((style) => style.mat + style.moulding.band),
);

/**
 * A rectangular ring around an opening `openWidth` × `openHeight`, extruded toward +z
 * from 0 to `depth`. The bevel rounds both edges; the shape is shrunk by it so the
 * finished ring still covers exactly `band` and the opening stays the size asked for.
 */
function ringGeometry(openWidth: number, openHeight: number, { band, depth, bevel }: Moulding): ExtrudeGeometry {
  const outerX = openWidth / 2 + band - bevel;
  const outerY = openHeight / 2 + band - bevel;
  const innerX = openWidth / 2 + bevel;
  const innerY = openHeight / 2 + bevel;
  const shape = new Shape();
  shape.moveTo(-outerX, -outerY);
  shape.lineTo(outerX, -outerY);
  shape.lineTo(outerX, outerY);
  shape.lineTo(-outerX, outerY);
  shape.closePath();
  const hole = new Path();
  hole.moveTo(-innerX, -innerY);
  hole.lineTo(-innerX, innerY);
  hole.lineTo(innerX, innerY);
  hole.lineTo(innerX, -innerY);
  hole.closePath();
  shape.holes.push(hole);
  const geometry = new ExtrudeGeometry(shape, {
    depth: Math.max(0.001, depth - bevel * 2),
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 1,
  });
  // The bevel extends the extrusion by `bevel` on both sides; shift it to start at 0.
  geometry.translate(0, 0, bevel);
  return geometry;
}
const JAMB = 0.1;

/** What a picked mesh is, read back off `userData` by the raycaster. */
type Pick =
  | { kind: "floor" }
  | { kind: "wall" }
  | { kind: "picture"; roomIndex: number; placementIndex: number };

// ---- Surfaces, painted once on canvases ---------------------------------------------
//
// Everything that makes the room read as a room (planks, plaster, the glow of a picture
// light, a frame's shadow) is a small procedural texture rather than a downloaded
// image, so the walk-through needs no assets and follows the active theme's colours.

/** The warm pool of light a picture lamp throws on the wall. Drawn additively. */
function glowTexture(): CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d")!;
  const gradient = context.createRadialGradient(size / 2, size * 0.35, 0, size / 2, size * 0.45, size / 2);
  gradient.addColorStop(0, "rgba(255,236,200,0.55)");
  gradient.addColorStop(0.5, "rgba(255,226,180,0.22)");
  gradient.addColorStop(1, "rgba(255,220,170,0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** A soft, blurred rectangle: the shadow a frame casts on the wall behind it. */
function shadowTexture(): CanvasTexture {
  const size = 256;
  const inset = 48;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d")!;
  // Drawn off-canvas with its shadow offset back on: `shadowBlur` is the one blur every
  // browser's canvas supports (Safari's `filter` support is recent).
  context.shadowColor = "rgba(0,0,0,0.55)";
  context.shadowBlur = 28;
  context.shadowOffsetX = size * 2;
  context.fillStyle = "#000";
  context.fillRect(inset - size * 2, inset, size - inset * 2, size - inset * 2);
  return new CanvasTexture(canvas);
}

/** The wall label under a picture with a note: its size on the wall, in metres. */
const PLACARD_WIDTH = 0.9;
const PLACARD_MAX_LINES = 5;
/** Gap between the lowest a picture can hang and the label's top edge. */
const PLACARD_GAP = 0.1;

/**
 * A museum-style wall label: the note, word-wrapped, cut to a few lines with an
 * ellipsis (the full note is in the viewer's Note panel). Returns its height in metres
 * at `PLACARD_WIDTH`, so short notes get short labels.
 */
function placardTexture(note: string, ink: Color, background: Color): { texture: Texture; height: number } {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d")!;
  const width = 512;
  const fontSize = 26;
  const lineHeight = Math.round(fontSize * 1.35);
  const padding = 22;
  const font = `${fontSize}px sans-serif`;
  context.font = font;

  // Greedy word wrap; a single over-long word is broken by characters.
  const maxWidth = width - padding * 2;
  const lines: string[] = [];
  for (const paragraph of note.split(/\r?\n/)) {
    let line = "";
    for (const word of paragraph.split(/\s+/).filter((part) => part !== "")) {
      const candidate = line === "" ? word : `${line} ${word}`;
      if (context.measureText(candidate).width <= maxWidth) {
        line = candidate;
        continue;
      }
      if (line !== "") lines.push(line);
      line = word;
      while (context.measureText(line).width > maxWidth && line.length > 1) {
        let cut = line.length - 1;
        while (cut > 1 && context.measureText(line.slice(0, cut)).width > maxWidth) cut -= 1;
        lines.push(line.slice(0, cut));
        line = line.slice(cut);
      }
    }
    lines.push(line);
  }
  while (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
  if (lines.length > PLACARD_MAX_LINES) {
    lines.length = PLACARD_MAX_LINES;
    let last = lines[PLACARD_MAX_LINES - 1];
    while (last.length > 0 && context.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1);
    lines[PLACARD_MAX_LINES - 1] = `${last.trimEnd()}…`;
  }

  canvas.width = width;
  canvas.height = padding * 2 + lines.length * lineHeight;
  context.fillStyle = `#${background.getHexString()}`;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.font = font;
  context.fillStyle = `#${ink.getHexString()}`;
  context.textBaseline = "top";
  lines.forEach((text, index) => context.fillText(text, padding, padding + index * lineHeight));

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return { texture, height: (canvas.height / canvas.width) * PLACARD_WIDTH };
}


export interface ExhibitionWalkProps {
  layout: ExhibitionLayout;
  /** The thumbnail URL hung on the wall (the card size, a few dozen KB). */
  thumbUrl: (relativePath: string) => string;
  /** A picture was tapped: open it. */
  onOpenPicture: (roomIndex: number, placementIndex: number) => void;
  onExit: () => void;
  /** Paused while the photo viewer is open over the scene, so keys don't walk. */
  isPaused: boolean;
}

export function ExhibitionWalk({ layout, thumbUrl, onOpenPicture, onExit, isPaused }: ExhibitionWalkProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [roomIndex, setRoomIndex] = useState(0);
  const [hasInteracted, setHasInteracted] = useState(false);
  // The latest callbacks and pause flag, read by the long-lived scene without
  // rebuilding it when the parent re-renders.
  const openRef = useRef(onOpenPicture);
  const pausedRef = useRef(isPaused);
  useEffect(() => {
    openRef.current = onOpenPicture;
    pausedRef.current = isPaused;
  }, [onOpenPicture, isPaused]);

  useEffect(() => {
    const container = containerRef.current;
    if (container === null) return;

    // Set on unmount; anything that arrives asynchronously after that is dropped.
    let isDisposed = false;
    const disposables: { dispose: () => void }[] = [];
    const track = <T extends { dispose: () => void }>(item: T): T => {
      disposables.push(item);
      return item;
    };

    const paper = themeColor("--color-paper", "#f5f1e8");
    const raised = themeColor("--color-paper-raised", "#ffffff");
    const line = themeColor("--color-line", "#c9c2b2");
    const ink = themeColor("--color-ink", "#1f1b16");
    const brass = themeColor("--color-brass", "#b08d57");

    // Wood takes its warmth from the theme's brass, darkened; trim is a darker wall tone.
    const wood = brass.clone().lerp(ink, 0.35);
    const trim = raised.clone().lerp(ink, 0.12);

    const renderer = new WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = SRGBColorSpace;
    // Gentle tone mapping keeps lit plaster from clipping to flat white.
    renderer.toneMapping = NeutralToneMapping;
    container.appendChild(renderer.domElement);
    renderer.domElement.style.touchAction = "none";
    renderer.domElement.style.display = "block";

    const scene = new Scene();
    const backdrop = paper.clone().multiplyScalar(0.8);
    scene.background = backdrop;
    // A faint haze toward the far rooms, for depth through the doorways.
    scene.fog = new Fog(backdrop, 14, 60);
    const camera = new PerspectiveCamera(70, 1, 0.05, 300);

    // Light: a soft sky/floor fill, and one key light from high on one side so each wall
    // takes a different shade, the way a real room does. No shadow maps: too costly
    // on a phone; frames get a painted shadow instead.
    scene.add(new HemisphereLight(paper.clone().lerp(new Color(1, 1, 1), 0.5), wood, 2.2));
    const key = new DirectionalLight(new Color(1, 0.97, 0.9), 1.1);
    key.position.set(-3, 8, 4);
    scene.add(key);

    // ---- Shared materials -----------------------------------------------------------
    const pickables: Object3D[] = [];
    const woodMap = track(woodTexture(wood));
    const glowMap = track(glowTexture());
    const shadowMap = track(shadowTexture());

    const trimMaterial = track(new MeshStandardMaterial({ color: trim, roughness: 0.6 }));
    const ceilingMaterial = track(new MeshStandardMaterial({ color: paper, roughness: 1 }));
    const ceilingLightMaterial = track(
      new MeshBasicMaterial({ color: new Color(1, 0.98, 0.93), toneMapped: false }),
    );
    // Reflections for the frames only: a soft studio environment, so gilt reads as gold
    // and lacquer catches a highlight. Not set as the scene's environment, which would
    // also relight the walls.
    const pmrem = new PMREMGenerator(renderer);
    const studio = new RoomEnvironment();
    const reflections = track(pmrem.fromScene(studio, 0.04).texture);
    studio.dispose();
    pmrem.dispose();

    const finish = (spec: FrameStyle["frame"]) =>
      track(
        new MeshStandardMaterial({
          color: spec.color,
          metalness: spec.metalness,
          roughness: spec.roughness,
          envMap: reflections,
          envMapIntensity: spec.reflection,
        }),
      );
    const styleMaterials = new Map(
      (Object.entries(FRAME_STYLES) as [FrameStyleName, FrameStyle][]).map(([name, style]) => [
        name,
        {
          frame: finish(style.frame),
          lip: style.lipFrame === undefined ? undefined : finish(style.lipFrame),
          mat: track(new MeshStandardMaterial({ color: style.matColor, roughness: 1 })),
          innerMat:
            style.innerMat === undefined
              ? undefined
              : track(new MeshStandardMaterial({ color: style.innerMat.color, roughness: 1 })),
        },
      ]),
    );
    // The bevel-cut edge of the mat: the white core a mat knife exposes.
    const coreMaterial = track(new MeshBasicMaterial({ color: new Color(1, 1, 1), toneMapped: false }));

    /**
     * (Re)builds a picture's moulding, lip and mat edge for a photo `width` × `height`.
     * Called with a 4:3 placeholder at first and again when the thumbnail sets the real
     * shape. Rebuilt rather than scaled, so the moulding keeps its width on every side.
     */
    const mountFrame = (holder: Group, name: FrameStyleName, width: number, height: number) => {
      for (const child of [...holder.children]) {
        holder.remove(child);
        (child as Mesh).geometry.dispose();
      }
      const style = FRAME_STYLES[name];
      const materials = styleMaterials.get(name)!;
      const openWidth = width + style.mat * 2;
      const openHeight = height + style.mat * 2;
      holder.add(new Mesh(track(ringGeometry(openWidth, openHeight, style.moulding)), materials.frame));
      if (style.lip !== undefined && materials.lip !== undefined) {
        const { inset } = style.lip;
        holder.add(
          new Mesh(track(ringGeometry(openWidth - inset * 2, openHeight - inset * 2, style.lip)), materials.lip),
        );
      }
      // A double mat: a coloured band around the photo, on top of the outer mat. The
      // white bevel-cut core below then sits between it and the photo.
      if (style.innerMat !== undefined && materials.innerMat !== undefined) {
        const band = style.innerMat.width;
        const inner = new Mesh(track(ringGeometry(width, height, { band, depth: 0.002, bevel: 0 })), materials.innerMat);
        inner.position.z = 0.002;
        holder.add(inner);
      }
      const core = new Mesh(track(ringGeometry(width, height, { band: 0.008, depth: 0.002, bevel: 0 })), coreMaterial);
      core.position.z = 0.003;
      holder.add(core);
    };
    const placeholderMaterial = track(new MeshBasicMaterial({ color: line, toneMapped: false }));
    const glowMaterial = track(
      new MeshBasicMaterial({
        map: glowMap,
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    const frameShadowMaterial = track(
      new MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false }),
    );

    // ---- Room dressing (Room settings) -------------------------------------------
    // Wall finishes and carpets are painted once per distinct choice and shared by
    // every room that makes it.
    const finishes = new Map<string, Texture>();
    const wallFinish = (settings: RoomSettings): Texture => {
      const kind: WallTexture = settings.wallMode === "texture" ? settings.wallTexture : "plaster";
      const tint =
        settings.wallColor !== ""
          ? new Color(settings.wallColor)
          : defaultWallTint(kind, raised, wood);
      const key = `wall:${kind}:${tint.getHexString()}`;
      if (!finishes.has(key)) finishes.set(key, track(wallTexture(kind, tint)));
      return finishes.get(key)!;
    };
    const carpetFinish = (settings: RoomSettings): Texture => {
      const key = `carpet:${settings.carpetPattern}:${settings.carpetColor}`;
      if (!finishes.has(key)) finishes.set(key, track(carpetTexture(settings.carpetPattern, settings.carpetColor)));
      return finishes.get(key)!;
    };
    const buildFurnishing = createFurnitureKit(track, wood, reflections);

    /**
     * Wall material for a piece `width` wide, `height` tall, whose bottom edge is
     * `bottomY` up the wall: the finish repeats every WALL_TILE across and is cropped
     * vertically, so a lintel shows the top of the wallpaper, not all of it squashed.
     */
    const wallMaterial = (finish: Texture, width: number, height: number, bottomY: number): MeshStandardMaterial => {
      const map = track(finish.clone());
      map.repeat.set(width / WALL_TILE, height / layout.wallHeight);
      map.offset.set(0, bottomY / layout.wallHeight);
      map.needsUpdate = true;
      return track(new MeshStandardMaterial({ map, roughness: 0.95, side: FrontSide }));
    };

    // Texture library pictures (Room settings → a carpet or wall picture). Each URL is
    // fetched once and shared; a surface wears its drawn pattern until the picture has
    // arrived, and keeps it if the picture can't be loaded.
    const libraryPictures = new Map<string, Promise<Texture | undefined>>();
    const libraryPicture = (url: string) => {
      let loading = libraryPictures.get(url);
      if (loading === undefined) {
        loading = pictureTexture(url).then((texture) => (texture === undefined ? undefined : track(texture)));
        libraryPictures.set(url, loading);
      }
      return loading;
    };
    /**
     * Puts a library picture on a surface, repeating every PICTURE_TILE metres. The
     * offset keeps a wall paper's pattern continuous from a wall piece to the lintel
     * above it. Shown exactly as uploaded: the material's colour stays white.
     */
    const dressWithPicture = (
      material: MeshStandardMaterial,
      url: string,
      width: number,
      height: number,
      bottomY = 0,
    ) => {
      void libraryPicture(url).then((picture) => {
        if (picture === undefined || isDisposed) return;
        const map = track(picture.clone());
        map.repeat.set(width / PICTURE_TILE, height / PICTURE_TILE);
        map.offset.set(0, bottomY / PICTURE_TILE);
        map.needsUpdate = true;
        material.map = map;
        material.color.set(1, 1, 1);
        material.needsUpdate = true;
      });
    };
    /** The wall pieces of the room being built, so a wall picture can dress them all. */
    let roomWallPieces: { material: MeshStandardMaterial; width: number; height: number; bottomY: number }[] = [];

    const addPlane = (
      parent: Object3D,
      width: number,
      height: number,
      material: Material,
      x: number,
      y: number,
      pick?: Pick,
    ): Mesh => {
      const mesh = new Mesh(track(new PlaneGeometry(width, height)), material);
      mesh.position.set(x, y, 0);
      parent.add(mesh);
      if (pick !== undefined) {
        mesh.userData.pick = pick;
        pickables.push(mesh);
      }
      return mesh;
    };

    const addBox = (
      parent: Object3D,
      width: number,
      height: number,
      depth: number,
      material: Material,
      x: number,
      y: number,
      z: number,
    ): Mesh => {
      const mesh = new Mesh(track(new BoxGeometry(width, height, depth)), material);
      mesh.position.set(x, y, z);
      parent.add(mesh);
      return mesh;
    };

    /** A wall piece with its skirting board along the bottom. */
    const addWallPiece = (
      parent: Object3D,
      finish: Texture,
      width: number,
      height: number,
      x: number,
      y: number,
    ) => {
      const bottomY = y - height / 2;
      const material = wallMaterial(finish, width, height, bottomY);
      roomWallPieces.push({ material, width, height, bottomY });
      addPlane(parent, width, height, material, x, y, { kind: "wall" });
      if (bottomY < 0.01) {
        addBox(parent, width, SKIRTING_HEIGHT, 0.02, trimMaterial, x, SKIRTING_HEIGHT / 2, 0.01);
      }
    };

    /** One wall, with a doorway cut in its middle when `hasDoor`. Local x runs along it. */
    const buildWall = (wall: Wall, size: number, centerZ: number, hasDoor: boolean, finish: Texture) => {
      const group = new Group();
      const half = size / 2;
      const position: Record<Wall, [number, number]> = {
        n: [0, centerZ - half],
        s: [0, centerZ + half],
        w: [-half, centerZ],
        e: [half, centerZ],
      };
      group.position.set(position[wall][0], 0, position[wall][1]);
      group.rotation.y = WALL_FACING[wall];
      const height = layout.wallHeight;
      if (!hasDoor) {
        addWallPiece(group, finish, size, height, 0, height / 2);
      } else {
        const door = layout.doorWidth;
        const side = (size - door) / 2;
        addWallPiece(group, finish, side, height, -(door / 2 + side / 2), height / 2);
        addWallPiece(group, finish, side, height, door / 2 + side / 2, height / 2);
        const lintel = height - layout.doorHeight;
        addWallPiece(group, finish, door, lintel, 0, layout.doorHeight + lintel / 2);
      }
      scene.add(group);
      return group;
    };

    /**
     * The door frame: two jambs and a head, as boxes straddling the wall so both rooms
     * see them. Outside the walkable passage (door width less the visitor's radius).
     */
    const buildDoorFrame = (parent: Object3D) => {
      const door = layout.doorWidth;
      const depth = 0.2;
      for (const sign of [-1, 1]) {
        addBox(parent, JAMB, layout.doorHeight, depth, trimMaterial, sign * (door / 2 + JAMB / 2), layout.doorHeight / 2, 0);
      }
      addBox(parent, door + JAMB * 2, JAMB, depth, trimMaterial, 0, layout.doorHeight + JAMB / 2, 0);
    };

    /** Where a room's name is lettered: centred above the doorway, under the ceiling. */
    const LETTERING_HEIGHT = 0.42;
    const letteringY = layout.doorHeight + JAMB + (layout.wallHeight - layout.doorHeight - JAMB) / 2;
    const lettering: { parent: Object3D; name: string; maxWidth: number }[] = [];

    // Pictures waiting for their texture, nearest room first (see `loadNext`).
    const pending: { roomIndex: number; path: string; mesh: Mesh }[] = [];

    layout.rooms.forEach((room, index) => {
      const { size, hasEntrance, hasExit, settings } = room.layout;

      // Floor: planks, or carpet. A repeating floor tiles per metre; a bordered or
      // medallion rug is stretched once over the whole room.
      const isCarpet = settings.floor === "carpet";
      const floorMap = track((isCarpet ? carpetFinish(settings) : woodMap).clone());
      const tile = !isCarpet ? FLOOR_TILE : isWholeRoomCarpet(settings.carpetPattern) ? size : CARPET_TILE;
      floorMap.repeat.set(size / tile, size / tile);
      floorMap.needsUpdate = true;
      const floorMaterial = track(new MeshStandardMaterial({ map: floorMap, roughness: isCarpet ? 1 : 0.55 }));
      // A carpet picture from the texture library replaces the drawn pattern once loaded.
      if (room.layout.carpetPictureUrl !== undefined) {
        dressWithPicture(floorMaterial, room.layout.carpetPictureUrl, size, size);
      }
      const floor = new Mesh(track(new PlaneGeometry(size, size)), floorMaterial);
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(0, 0, room.centerZ);
      floor.userData.pick = { kind: "floor" } satisfies Pick;
      scene.add(floor);
      pickables.push(floor);

      // Ceiling, facing down, with a long light panel down the middle.
      const ceiling = new Mesh(track(new PlaneGeometry(size, size)), ceilingMaterial);
      ceiling.rotation.x = Math.PI / 2;
      ceiling.position.set(0, layout.wallHeight, room.centerZ);
      scene.add(ceiling);
      const panel = new Mesh(track(new PlaneGeometry(0.7, size * 0.55)), ceilingLightMaterial);
      panel.rotation.x = Math.PI / 2;
      panel.position.set(0, layout.wallHeight - 0.005, room.centerZ);
      scene.add(panel);

      const finish = wallFinish(settings);
      roomWallPieces = [];
      buildWall("w", size, room.centerZ, false, finish);
      buildWall("e", size, room.centerZ, false, finish);
      const south = buildWall("s", size, room.centerZ, hasEntrance, finish);
      const north = buildWall("n", size, room.centerZ, hasExit, finish);
      if (hasExit) buildDoorFrame(north);
      // A wall picture from the texture library papers every piece of this room's walls.
      const wallPictureUrl = room.layout.wallPictureUrl;
      if (wallPictureUrl !== undefined) {
        for (const piece of roomWallPieces) {
          dressWithPicture(piece.material, wallPictureUrl, piece.width, piece.height, piece.bottomY);
        }
      }

      // Furniture and plants, where the layout put them (it also keeps the visitor out
      // of them). Not pickable: a tap passes through to the floor or picture behind.
      for (const item of room.layout.furnishings) {
        const piece = buildFurnishing(item.kind);
        piece.position.set(item.x, 0, room.centerZ + item.z);
        piece.rotation.y = item.rotationY;
        scene.add(piece);
      }

      // The room's name, in script, "by the entrance": above the doorway into it, on the
      // side you approach from (the previous room's exit wall). The first room has no
      // doorway in, so its name goes above the middle of its entrance wall, behind
      // where the visit starts.
      const previous = layout.rooms[index - 1];
      if (previous === undefined) {
        lettering.push({ parent: south, name: room.name, maxWidth: size - 1 });
      }
      const next = layout.rooms[index + 1];
      if (next !== undefined) {
        lettering.push({ parent: north, name: next.name, maxWidth: Math.min(size, next.layout.size) - 1 });
      }

      room.layout.placements.forEach((placement, placementIndex) => {
        const frame = new Group();
        frame.position.set(placement.x, layout.pictureCenterY, room.centerZ + placement.z);
        frame.rotation.y = placement.rotationY;
        const pick: Pick = { kind: "picture", roomIndex: index, placementIndex };
        // A placeholder 4:3 until the thumbnail arrives and sets the real shape. Each
        // part remembers how far it extends past the photo, so `fitPicture` can resize
        // them all together.
        const width = layout.pictureMaxWidth;
        const height = Math.min(layout.pictureMaxHeight, width * 0.75);
        const wallZ = -0.028; // the group stands 3cm off the wall; this is just on it
        const sized = (mesh: Mesh, extra: number) => {
          mesh.userData.extra = extra;
          mesh.userData.baseWidth = width + extra * 2;
          mesh.userData.baseHeight = height + extra * 2;
          return mesh;
        };

        const styleName = placement.frameStyle;
        const style = FRAME_STYLES[styleName];
        const border = style.mat + style.moulding.band;

        const glow = addPlane(frame, 2.0, 2.4, glowMaterial, 0, 0.3);
        glow.position.z = wallZ;
        const shadow = sized(
          addPlane(frame, width + (border + 0.13) * 2, height + (border + 0.13) * 2, frameShadowMaterial, 0.03, -0.06),
          border + 0.13,
        );
        shadow.position.z = wallZ + 0.002;
        // The frame's back sits on the wall; the photo is recessed inside the moulding.
        // The mat is one plane as big as the whole frame: only its middle shows through
        // the opening, and as the one pickable surface behind the moulding it makes a
        // tap anywhere on the frame open the picture.
        const mat = sized(
          addPlane(frame, width + border * 2, height + border * 2, styleMaterials.get(styleName)!.mat, 0, 0, pick),
          border,
        );
        mat.position.z = wallZ + 0.004;
        const picture = sized(addPlane(frame, width, height, placeholderMaterial, 0, 0, pick), 0);
        picture.position.z = wallZ + 0.008;
        picture.userData.parts = [shadow, mat, picture];

        const holder = new Group();
        holder.position.z = wallZ + 0.003;
        frame.add(holder);
        mountFrame(holder, styleName, width, height);
        picture.userData.mount = { holder, styleName };

        // The note as a wall label under the picture. Its top sits below the lowest a
        // picture can reach, so it never moves when the thumbnail sets the real shape.
        // Tapping it opens the picture, like tapping the picture.
        if (placement.note.trim() !== "") {
          // `paper`, not the wall's `raised`, so the card reads against the wall.
          const { texture, height: placardHeight } = placardTexture(placement.note, ink, paper);
          track(texture);
          const top = -layout.pictureMaxHeight / 2 - MAX_FRAME_BORDER - PLACARD_GAP;
          const placard = addPlane(
            frame,
            PLACARD_WIDTH,
            placardHeight,
            track(new MeshBasicMaterial({ map: texture, toneMapped: false })),
            0,
            top - placardHeight / 2,
            pick,
          );
          placard.position.z = -0.02;
        }

        scene.add(frame);
        pending.push({ roomIndex: index, path: placement.relativePath, mesh: picture });
      });
    });

    // ---- Textures: a few at a time, nearest room first ------------------------------
    const loader = new TextureLoader();
    let inFlight = 0;
    let currentRoom = 0;
    const MAX_IN_FLIGHT = 4;

    /** Gives the photo its real shape, and resizes its shadow, moulding and mat to match. */
    const fitPicture = (mesh: Mesh, texture: Texture) => {
      const image = texture.image as { width: number; height: number };
      const aspect = image.width > 0 && image.height > 0 ? image.width / image.height : 4 / 3;
      let width = layout.pictureMaxWidth;
      let height = width / aspect;
      if (height > layout.pictureMaxHeight) {
        height = layout.pictureMaxHeight;
        width = height * aspect;
      }
      for (const part of mesh.userData.parts as Mesh[]) {
        const extra = part.userData.extra as number;
        part.scale.set(
          (width + extra * 2) / (part.userData.baseWidth as number),
          (height + extra * 2) / (part.userData.baseHeight as number),
          1,
        );
      }
      const { holder, styleName } = mesh.userData.mount as { holder: Group; styleName: FrameStyleName };
      mountFrame(holder, styleName, width, height);
    };

    // The room names, lettered once the script face has loaded, in the band of wall
    // between the door frame's head and the ceiling.
    void (async () => {
      const letterColor = brass.clone().lerp(ink, 0.45);
      for (const { parent, name, maxWidth } of lettering) {
        const { texture, aspect } = await letteringTexture(name, letterColor);
        if (isDisposed) {
          texture.dispose();
          return;
        }
        track(texture);
        const width = Math.min(maxWidth, LETTERING_HEIGHT * aspect);
        const height = width / aspect;
        const word = addPlane(
          parent,
          width,
          height,
          track(new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false })),
          0,
          letteringY,
        );
        word.position.z = 0.005;
      }
    })();

    const loadNext = () => {
      while (!isDisposed && inFlight < MAX_IN_FLIGHT && pending.length > 0) {
        pending.sort(
          (a, b) => Math.abs(a.roomIndex - currentRoom) - Math.abs(b.roomIndex - currentRoom),
        );
        const job = pending.shift()!;
        inFlight += 1;
        loader.load(
          thumbUrl(job.path),
          (texture) => {
            inFlight -= 1;
            if (isDisposed) {
              texture.dispose();
              return;
            }
            texture.colorSpace = SRGBColorSpace;
            track(texture);
            // Unlit and not tone-mapped: a photo should look like the photo.
            job.mesh.material = track(new MeshBasicMaterial({ map: texture, toneMapped: false }));
            fitPicture(job.mesh, texture);
            loadNext();
          },
          undefined,
          () => {
            // A missing or unreadable photo keeps its grey placeholder.
            inFlight -= 1;
            loadNext();
          },
        );
      }
    };
    loadNext();

    // ---- Movement --------------------------------------------------------------------
    let position: FloorPoint = startPoint(layout);
    let yaw = 0; // 0 looks north (-z)
    let pitch = 0;
    let path: FloorPoint[] = [];
    const keys = new Set<string>();

    const setRoom = (index: number) => {
      if (index >= 0 && index !== currentRoom) {
        currentRoom = index;
        setRoomIndex(index);
      }
    };

    const resize = () => {
      const { clientWidth, clientHeight } = container;
      if (clientWidth === 0 || clientHeight === 0) return;
      renderer.setSize(clientWidth, clientHeight);
      camera.aspect = clientWidth / clientHeight;
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    resize();

    let last = performance.now();
    renderer.setAnimationLoop((now) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;

      if (!pausedRef.current) {
        let forward = 0;
        let strafe = 0;
        if (keys.has("w") || keys.has("arrowup")) forward += 1;
        if (keys.has("s") || keys.has("arrowdown")) forward -= 1;
        if (keys.has("d")) strafe += 1;
        if (keys.has("a")) strafe -= 1;
        if (keys.has("arrowleft")) yaw += TURN_SPEED * dt;
        if (keys.has("arrowright")) yaw -= TURN_SPEED * dt;

        if (forward !== 0 || strafe !== 0) {
          path = [];
          const step = WALK_SPEED * dt;
          // Looking along yaw: forward is (-sin, -cos); right is (cos, -sin).
          const to = {
            x: position.x + (-Math.sin(yaw) * forward + Math.cos(yaw) * strafe) * step,
            z: position.z + (-Math.cos(yaw) * forward - Math.sin(yaw) * strafe) * step,
          };
          position = constrainMove(layout, position, to);
        } else if (path.length > 0) {
          const target = path[0];
          const dx = target.x - position.x;
          const dz = target.z - position.z;
          const distance = Math.hypot(dx, dz);
          const step = PATH_SPEED * dt;
          if (distance <= step) {
            position = constrainMove(layout, position, target);
            path.shift();
          } else {
            const to = { x: position.x + (dx / distance) * step, z: position.z + (dz / distance) * step };
            const moved = constrainMove(layout, position, to);
            if (moved.x === position.x && moved.z === position.z) path = [];
            position = moved;
            // Turn gently toward where the walk is going, so a doorway comes into view.
            const heading = Math.atan2(-dx, -dz);
            let turn = heading - yaw;
            turn = Math.atan2(Math.sin(turn), Math.cos(turn));
            yaw += turn * Math.min(1, dt * 4);
          }
        }
      }

      setRoom(roomIndexAt(layout, position));
      camera.position.set(position.x, EYE_HEIGHT, position.z);
      camera.rotation.set(pitch, yaw, 0, "YXZ");
      renderer.render(scene, camera);
    });

    // ---- Input -----------------------------------------------------------------------
    const canvas = renderer.domElement;
    const raycaster = new Raycaster();
    let press: { x: number; y: number; dragged: boolean; id: number } | undefined;

    const onPointerDown = (event: PointerEvent) => {
      press = { x: event.clientX, y: event.clientY, dragged: false, id: event.pointerId };
      canvas.setPointerCapture(event.pointerId);
      setHasInteracted(true);
    };
    const onPointerMove = (event: PointerEvent) => {
      if (press === undefined || press.id !== event.pointerId) return;
      const dx = event.clientX - press.x;
      const dy = event.clientY - press.y;
      if (!press.dragged && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      press.dragged = true;
      yaw += dx * DRAG_TURN;
      pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, pitch + dy * DRAG_TURN));
      press.x = event.clientX;
      press.y = event.clientY;
    };
    const onPointerUp = (event: PointerEvent) => {
      if (press === undefined || press.id !== event.pointerId) return;
      const wasTap = !press.dragged;
      press = undefined;
      if (!wasTap || pausedRef.current) return;

      const rect = canvas.getBoundingClientRect();
      const pointer = new Vector2(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(pointer, camera);
      // The FIRST thing hit decides: a wall in front of a picture hides it.
      const [hit] = raycaster.intersectObjects(pickables, false);
      const pick = hit?.object.userData.pick as Pick | undefined;
      if (hit === undefined || pick === undefined) return;
      if (pick.kind === "picture") {
        path = [];
        openRef.current(pick.roomIndex, pick.placementIndex);
      } else if (pick.kind === "floor") {
        path = planWalk(layout, position, { x: hit.point.x, z: hit.point.z });
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key)) {
        event.preventDefault();
        keys.add(key);
        setHasInteracted(true);
      }
    };
    const onKeyUp = (event: KeyboardEvent) => keys.delete(event.key.toLowerCase());
    const onBlur = () => keys.clear();

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);
    container.addEventListener("keydown", onKeyDown);
    container.addEventListener("keyup", onKeyUp);
    container.addEventListener("blur", onBlur);
    container.focus({ preventScroll: true });

    return () => {
      isDisposed = true;
      renderer.setAnimationLoop(null);
      observer.disconnect();
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      container.removeEventListener("keydown", onKeyDown);
      container.removeEventListener("keyup", onKeyUp);
      container.removeEventListener("blur", onBlur);
      for (const item of disposables) item.dispose();
      renderer.dispose();
      canvas.remove();
    };
  }, [layout, thumbUrl]);

  const room = layout.rooms[roomIndex];

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      aria-label="Exhibition walk-through. Drag to look around, click the floor to walk, click a picture to open it."
      className="relative h-[70vh] min-h-[360px] overflow-hidden rounded-lg border border-line bg-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass max-lg:h-[62vh]"
    >
      {/* The HUD: inside the canvas's box, absolutely placed, never `fixed`. */}
      <div className="pointer-events-none absolute left-3 top-3 z-10 rounded-md bg-paper/85 px-3 py-1.5 text-sm text-ink shadow-sm">
        <span className="font-display">{room?.name ?? ""}</span>
        <span className="ml-2 text-muted">
          Room {roomIndex + 1} of {layout.rooms.length}
        </span>
      </div>
      <div className="absolute right-3 top-3 z-10">
        <Button size="sm" variant="secondary" onClick={onExit}>
          Leave
        </Button>
      </div>
      {!hasInteracted && (
        <p className="pointer-events-none absolute inset-x-3 bottom-3 z-10 rounded-md bg-paper/85 px-3 py-1.5 text-center text-xs text-muted">
          Drag to look around · click or tap the floor to walk · click a picture to open it
          <span className="max-lg:hidden"> · W A S D or the arrow keys move you</span>
        </p>
      )}
    </div>
  );
}
