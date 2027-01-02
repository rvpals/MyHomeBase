"use client";

// The 3D walk-through of one exhibition: rooms, doorways and framed photographs, drawn
// with plain three.js (no React renderer). The Walkthrough Engine
// (`@/components/walkthrough-engine`) runs it — renderer, walking, input, and a headset
// through "Go to VR" — in its box (`@/components/walkthrough-box`), as it runs Video
// Library → Library View; this file adds the rooms and the pictures. In a headset the
// sticks walk and turn; the trigger does nothing on a picture yet (the photo viewer is
// a page overlay, which a headset can't show).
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
//
// Graphics quality (2027-01-01): the module's saved level (Exhibition settings) goes to
// the engine. At High, a small pool of spotlights lights the pictures nearest the
// visitor, fading from one picture to the next as they walk; a fixed pool, so walking
// never changes the light count.

import { useEffect, useRef, useState } from "react";
import {
  AdditiveBlending,
  CanvasTexture,
  Color,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  Path,
  PMREMGenerator,
  Shape,
  SpotLight,
  SRGBColorSpace,
  TextureLoader,
  type Texture,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { Button } from "@/components/button";
import { WalkthroughBox } from "@/components/walkthrough-box";
import { createWalkthrough, type WalkPick } from "@/components/walkthrough-engine";
import { createRoomBuilder } from "@/components/walkthrough-room";
import { buildFurniture, furnitureMaterials } from "@/components/walkthrough-furniture";
import {
  CARPET_TILE,
  carpetPalette,
  carpetTexture,
  defaultWallTint,
  FLOOR_TILE,
  isWholeRoomCarpet,
  PICTURE_TILE,
  wallTexture,
  woodTexture,
} from "@/components/walkthrough-surfaces";
import {
  constrainMove,
  planWalk,
  roomIndexAt,
  startPoint,
} from "@/lib/exhibitions/layout";
import type {
  ExhibitionLayout,
  FrameStyleName,
  RoomSettings,
  WallTexture,
} from "@/lib/exhibitions/types";
import { PICTURE_LIGHT_POOL, type WalkthroughQuality } from "@/lib/walkthrough-quality/types";

/** The picture spotlights: warm, narrow, from high and about a metre out from the wall. */
const PICTURE_LIGHT_COLOR = new Color(1, 0.94, 0.84);
const PICTURE_LIGHT_INTENSITY = 8;
const PICTURE_LIGHT_OUT = 1.3;
/** Seconds between choosing which pictures are lit, and how fast a light fades. */
const PICTURE_LIGHT_PICK = 0.25;
const PICTURE_LIGHT_FADE = 4;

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

/** What a picked mesh is, read back off `userData` by the raycaster. */
type PicturePick = { kind: "picture"; roomIndex: number; placementIndex: number };
type Pick = WalkPick | PicturePick;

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
  /** Picture Gallery's walk-through graphics quality (Exhibition settings). */
  quality: WalkthroughQuality;
  /** The thumbnail URL hung on the wall (the card size, a few dozen KB). */
  thumbUrl: (relativePath: string) => string;
  /** A picture was tapped: open it. */
  onOpenPicture: (roomIndex: number, placementIndex: number) => void;
  onExit: () => void;
  /** Paused while the photo viewer is open over the scene, so keys don't walk. */
  isPaused: boolean;
}

export function ExhibitionWalk({ layout, quality, thumbUrl, onOpenPicture, onExit, isPaused }: ExhibitionWalkProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [roomIndex, setRoomIndex] = useState(0);
  const [hasInteracted, setHasInteracted] = useState(false);
  /** False until the exhibition has drawn its first frame: the loading cover shows till then. */
  const [isReady, setIsReady] = useState(false);
  const [isInVr, setIsInVr] = useState(false);
  // The latest callbacks and pause flag, read by the long-lived scene without
  // rebuilding it when the parent re-renders.
  const openRef = useRef(onOpenPicture);
  const pausedRef = useRef(isPaused);
  /** Filled by the scene: hands it a headset session to draw into. */
  const enterVrRef = useRef<(session: XRSession) => void>(() => undefined);
  useEffect(() => {
    openRef.current = onOpenPicture;
    pausedRef.current = isPaused;
  }, [onOpenPicture, isPaused]);

  useEffect(() => {
    const container = containerRef.current;
    if (container === null) return;

    // Pictures are loaded nearest the visitor's room first (see `loadNext`).
    let currentRoom = 0;
    let loadNext = () => undefined as void;

    const walk = createWalkthrough<PicturePick>(container, {
      floor: {
        start: startPoint(layout),
        roomIndexAt: (point) => roomIndexAt(layout, point),
        constrainMove: (from, to) => constrainMove(layout, from, to),
        planWalk: (from, to) => planWalk(layout, from, to),
      },
      quality,
      isPaused: () => pausedRef.current,
      onRoomChange: (index) => {
        currentRoom = index;
        setRoomIndex(index);
        loadNext();
      },
      onInteract: () => setHasInteracted(true),
      onFirstFrame: () => setIsReady(true),
      onPick: (pick) => openRef.current(pick.roomIndex, pick.placementIndex),
      onVrChange: setIsInVr,
    });
    enterVrRef.current = walk.enterVr;
    const { renderer, scene, track } = walk;
    const { paper, raised, line, ink, brass, wood } = walk.theme;
    const builder = createRoomBuilder(walk, { width: layout.doorWidth, height: layout.doorHeight });
    const { addPlane } = builder;

    // ---- Shared materials -----------------------------------------------------------
    const woodMap = track(woodTexture(wood));
    const glowMap = track(glowTexture());
    const shadowMap = track(shadowTexture());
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
      if (!finishes.has(key)) {
        // "" is the theme's own carpet colour.
        const palette = carpetPalette(settings.carpetColor === "" ? undefined : settings.carpetColor, walk.theme);
        finishes.set(key, track(carpetTexture(palette, settings.carpetPattern)));
      }
      return finishes.get(key)!;
    };
    const furniture = furnitureMaterials({ paper, brass, ink }, track);

    // Pictures waiting for their texture, nearest room first (see `loadNext`).
    const pending: { roomIndex: number; path: string; mesh: Mesh }[] = [];
    // Where every picture hangs, in world metres, and which way it faces: for the spotlights.
    const hung: { roomIndex: number; x: number; y: number; z: number; facing: number }[] = [];
    // Each room's name, lettered over its doorway once the script face has loaded.
    const lettering: Parameters<typeof builder.letter>[0][number][] = [];

    layout.rooms.forEach((room, index) => {
      const { size, hasEntrance, hasExit, settings } = room.layout;

      // Floor: planks, or carpet. A repeating floor tiles per metre; a bordered or
      // medallion rug is stretched once over the whole room.
      const isCarpet = settings.floor === "carpet";
      const tile = !isCarpet ? FLOOR_TILE : isWholeRoomCarpet(settings.carpetPattern) ? size : CARPET_TILE;
      const floorMaterial = builder.floorMaterial(
        isCarpet ? carpetFinish(settings) : woodMap,
        size / tile,
        size / tile,
        isCarpet ? 1 : 0.55,
      );
      // A carpet picture from the texture library replaces the drawn pattern once loaded.
      if (room.layout.carpetPictureUrl !== undefined) {
        builder.dressWithPicture(floorMaterial, room.layout.carpetPictureUrl, { width: size, height: size, tile: PICTURE_TILE });
      }

      // Walls in the room's finish; a wall picture from the texture library, when
      // chosen, papers every piece of them once it has arrived, shown as uploaded.
      const finish = wallFinish(settings);
      const wallPictureUrl = room.layout.wallPictureUrl;
      const { south, north } = builder.buildRoom({
        width: size,
        depth: size,
        centerZ: room.centerZ,
        wallHeight: layout.wallHeight,
        hasEntrance,
        hasExit,
        floorMaterial,
        wallMaterial: (piece) => {
          const material = builder.finishMaterial(finish, piece, layout.wallHeight);
          if (wallPictureUrl !== undefined) {
            builder.dressWithPicture(material, wallPictureUrl, { ...piece, tile: PICTURE_TILE });
          }
          return material;
        },
        // One long light panel down the middle.
        lightPanels: [{ x: 0, width: 0.7, length: size * 0.55 }],
      });

      // Furniture and plants, where the layout put them (it also keeps the visitor out
      // of them). Not pickable: a tap passes through to the floor or picture behind.
      // Each piece takes one of the kit's colourways, in turn, so a room isn't all one.
      room.layout.furnishings.forEach((item, itemIndex) => {
        const piece = buildFurniture(item.kind, item, (index + itemIndex) % 3, furniture, track);
        piece.position.set(item.x, 0, room.centerZ + item.z);
        piece.rotation.y = item.rotationY;
        scene.add(piece);
      });

      // The room's name, in script, "by the entrance": above the doorway into it, on the
      // side you approach from (the previous room's exit wall). The first room has no
      // doorway in, so its name goes above the middle of its entrance wall, behind
      // where the visit starts.
      const wallHeight = layout.wallHeight;
      if (index === 0) {
        lettering.push({ parent: south, name: room.name, maxWidth: size - 1, wallHeight });
      }
      const next = layout.rooms[index + 1];
      if (next !== undefined) {
        lettering.push({ parent: north, name: next.name, maxWidth: Math.min(size, next.layout.size) - 1, wallHeight });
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
        hung.push({ roomIndex: index, x: frame.position.x, y: frame.position.y, z: frame.position.z, facing: placement.rotationY });
      });
    });

    // ---- Picture spotlights (High) ---------------------------------------------------
    // A fixed pool, always in the scene (hidden below High): each light serves one of
    // the pictures nearest the visitor in their room, and when that picture drops out
    // of the nearest it fades out, then moves to one that came in and fades up.
    const pictureLights = Array.from({ length: PICTURE_LIGHT_POOL }, () => {
      const light = new SpotLight(PICTURE_LIGHT_COLOR, 0, 6, 0.42, 0.6, 2);
      const target = new Object3D();
      light.target = target;
      scene.add(light, target);
      return { light, target, picture: -1, wanted: false };
    });
    walk.onFeatures((features) => {
      for (const { light } of pictureLights) light.visible = features.pictureLights;
    });
    const aimAt = (slot: (typeof pictureLights)[number], pictureIndex: number) => {
      const picture = hung[pictureIndex];
      const outX = Math.sin(picture.facing);
      const outZ = Math.cos(picture.facing);
      slot.light.position.set(picture.x + outX * PICTURE_LIGHT_OUT, layout.wallHeight - 0.25, picture.z + outZ * PICTURE_LIGHT_OUT);
      slot.target.position.set(picture.x, picture.y, picture.z);
      slot.target.updateMatrixWorld();
      slot.picture = pictureIndex;
    };
    let sincePick = PICTURE_LIGHT_PICK;
    let nearest = new Set<number>();
    walk.onFrame((dt) => {
      if (!walk.features().pictureLights || hung.length === 0) return;
      sincePick += dt;
      if (sincePick >= PICTURE_LIGHT_PICK) {
        sincePick = 0;
        const at = walk.visitorPosition();
        nearest = new Set(
          hung
            .map((picture, pictureIndex) => ({ pictureIndex, picture }))
            .filter(({ picture }) => picture.roomIndex === currentRoom)
            .sort((a, b) => Math.hypot(a.picture.x - at.x, a.picture.z - at.z) - Math.hypot(b.picture.x - at.x, b.picture.z - at.z))
            .slice(0, PICTURE_LIGHT_POOL)
            .map(({ pictureIndex }) => pictureIndex),
        );
      }
      const served = new Set(pictureLights.filter((slot) => nearest.has(slot.picture)).map((slot) => slot.picture));
      const unserved = [...nearest].filter((pictureIndex) => !served.has(pictureIndex));
      const fade = 1 - Math.exp(-PICTURE_LIGHT_FADE * dt);
      for (const slot of pictureLights) {
        slot.wanted = nearest.has(slot.picture);
        // A light that is out (or never lit) takes the next picture waiting for one.
        if (!slot.wanted && slot.light.intensity < 0.05 && unserved.length > 0) {
          aimAt(slot, unserved.shift()!);
          slot.wanted = true;
        }
        const goal = slot.wanted ? PICTURE_LIGHT_INTENSITY : 0;
        slot.light.intensity += (goal - slot.light.intensity) * fade;
      }
    });

    // ---- Textures: a few at a time, nearest room first ------------------------------
    const loader = new TextureLoader();
    let inFlight = 0;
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

    builder.letter(lettering);

    loadNext = () => {
      while (!walk.isDisposed() && inFlight < MAX_IN_FLIGHT && pending.length > 0) {
        pending.sort(
          (a, b) => Math.abs(a.roomIndex - currentRoom) - Math.abs(b.roomIndex - currentRoom),
        );
        const job = pending.shift()!;
        inFlight += 1;
        loader.load(
          thumbUrl(job.path),
          (texture) => {
            inFlight -= 1;
            if (walk.isDisposed()) {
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

    return () => {
      enterVrRef.current = () => undefined;
      walk.dispose();
    };
  }, [layout, quality, thumbUrl]);

  const room = layout.rooms[roomIndex];

  return (
    <WalkthroughBox
      containerRef={containerRef}
      ariaLabel="Exhibition walk-through. Drag to look around, click the floor to walk, click a picture to open it."
      roomName={room?.name ?? ""}
      roomDetail={`Room ${roomIndex + 1} of ${layout.rooms.length}`}
      actions={
        <Button size="sm" variant="secondary" onClick={onExit}>
          Leave
        </Button>
      }
      hint="Drag to look around · click or tap the floor to walk · click a picture to open it"
      hasInteracted={hasInteracted}
      isReady={isReady}
      loadingText="Loading the exhibition in 3D…"
      vr={{
        onEnter: (session) => enterVrRef.current(session),
        isInVr,
        title: "Walk the exhibition in your VR headset",
        hint: "In the headset: left stick walks, right stick turns. Take the headset off or use its menu to come back.",
      }}
    />
  );
}
