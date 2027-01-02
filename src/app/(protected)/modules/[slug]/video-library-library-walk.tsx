"use client";

// Video Library → Library View's 3D building: three rooms (Performers, Category, Video
// ID) of double-sided stacks standing in aisles off a central walkway, each shelf
// holding portrait cards, each bookcase topped with a range label ("Wakaba Onoue – Wakui
// Yuki") and each stack's end carrying the range of the whole stack, as a library's do.
// A reading corner by the entrance of every room: couch, armchair, rug, lamps, a table
// with chairs, plants. Plain three.js, run by the Walkthrough Engine
// (`@/components/walkthrough-engine`: renderer, walking, input, the headset) in its box
// (`@/components/walkthrough-box`), as Picture Gallery's Exhibitions walk is, wearing
// the same surfaces (`@/components/walkthrough-surfaces`); the furniture is
// `@/components/walkthrough-furniture`. This file adds the bookcases, cards and signs,
// and the headset's own book.
//
// It DECIDES nothing. What stands on which shelf and what each label says come from
// `@/lib/video-library/library-view`; where stacks and furniture stand, walking and
// tap-to-walk (round the stacks) from `@/lib/video-library/library-floor-plan`. This
// file builds meshes from that plan and turns pointer and key input into calls on it. A
// tapped card is handed up (`onOpenItem`); the book it opens is the parent's, drawn over
// this box as `children`.
//
// A room with "A movie projector" on (0228) gets a screen and a projector
// (`./video-library-library-projector`). The book's ▶ Project calls `projectRef`: the
// visitor is walked to the seat facing the screen, the engine dims the lights (cards
// and signs too, registered with `dimMaterial`), and the file plays there; the controls
// sit along the bottom of this box. Stop, or the last part ending, brings the lights up.
//
// Until the building has drawn its first frame, a "Loading the library in 3D…" cover
// sits over the box (Min, 2026-12-30): building hundreds of cards takes a moment.
//
// Loaded with `next/dynamic` and `ssr: false`, so three.js is fetched only on this screen.
//
// Narrow behaviour: the same component on a phone. Drag looks around, a tap on the floor
// walks there, a tap on a card opens it, and the room buttons jump between rooms; the
// keyboard is optional. The canvas sets `touch-action: none` so a drag turns the view
// instead of scrolling the page. Everything over the scene sits inside this box, never
// `fixed`, so nothing is added to the shell's floating layer.

import { useEffect, useRef, useState, type MutableRefObject, type ReactNode } from "react";
import {
  Vector3,
  CanvasTexture,
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SRGBColorSpace,
  type Intersection,
  type Material,
  type Object3D,
  type Texture,
} from "three";
import { Button } from "@/components/button";
import { WalkthroughBox } from "@/components/walkthrough-box";
import { createWalkthrough, type WalkPick } from "@/components/walkthrough-engine";
import { createRoomBuilder, type WallPiece } from "@/components/walkthrough-room";
import {
  CARPET_TILE,
  carpetPalette,
  carpetTexture,
  css,
  defaultWallTint,
  FLOOR_TILE,
  isWholeRoomCarpet,
  PICTURE_TILE,
  wallTexture,
  woodTexture,
} from "@/components/walkthrough-surfaces";
import { buildFurniture, furnitureMaterials } from "@/components/walkthrough-furniture";
import type { CarpetColor, CarpetPattern, WallTexture } from "@/lib/room-dressing";
import {
  BOOKCASE_DEPTH,
  BOOKCASE_WIDTH,
  buildWalkGrid,
  constrainLibraryMove,
  FURNITURE_SIZES,
  libraryEntrance,
  libraryRoomIndexAt,
  planLibraryWalk,
} from "@/lib/video-library/library-floor-plan";
import {
  BOOKCASE_COLUMNS,
  bookcaseItems,
  CARDS_PER_BOOKCASE,
  shelfRangeText,
  type LibraryRoomKind,
  type LibraryShelfItem,
  type LibraryView,
  type ShelfRange,
} from "@/lib/video-library/library-view";
import type { Video, VideoScreenshot } from "@/lib/video-library/types";
import type { WalkthroughQuality } from "@/lib/walkthrough-quality/types";
import { createLibraryProjectors } from "./video-library-library-projector";
import { LibraryProjectorControls } from "./video-library-library-projector-controls";
import { createVrBook } from "./video-library-library-vr-book";

// ---- Bookcases ------------------------------------------------------------------------
//
// 1.7m wide, 2.3m tall (under the 2.6m door head), four shelves of four cards. Stacks
// put two back to back. Cards are 30 × 40cm portraits leaning back a little, the way a
// framed photo stands on a shelf.

const CASE_WIDTH = BOOKCASE_WIDTH;
const CASE_HEIGHT = 2.3;
const BOARD = 0.03;
const SIDE = 0.04;
/** The top of each shelf board, top shelf first. */
const SHELF_TOPS = [1.72, 1.24, 0.76, 0.28];
const CARD_WIDTH = 0.3;
const CARD_HEIGHT = 0.4;
const CARD_LEAN = -0.12; // radians, top toward the wall
const CARD_PIXELS = { width: 168, height: 224 };
/** Card images loading at once, nearest room first. */
const MAX_IN_FLIGHT = 6;

/** What a picked mesh is, read back off `userData` by the raycaster. */
type ItemPick = { kind: "item"; roomIndex: number; itemIndex: number };
type Pick = WalkPick | ItemPick;

interface CardColors {
  paper: Color;
  raised: Color;
  ink: Color;
  brass: Color;
}

/** Up to two initials, for a performer with no picture. */
function initialsOf(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");
}

function countText(count: number): string {
  return count === 1 ? "1 video" : `${count} videos`;
}

/** `text` cut with an ellipsis to fit `maxWidth` in the context's current font. */
function fitText(context: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (context.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && context.measureText(`${cut}…`).width > maxWidth) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}

/** Draws `image` to cover (or, `contain`, to fit inside) the box, centred. */
function drawImage(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  x: number,
  y: number,
  width: number,
  height: number,
  mode: "cover" | "contain",
) {
  const scale =
    mode === "cover"
      ? Math.max(width / image.naturalWidth, height / image.naturalHeight)
      : Math.min(width / image.naturalWidth, height / image.naturalHeight);
  const drawWidth = image.naturalWidth * scale;
  const drawHeight = image.naturalHeight * scale;
  context.save();
  context.beginPath();
  context.rect(x, y, width, height);
  context.clip();
  context.drawImage(image, x + (width - drawWidth) / 2, y + (height - drawHeight) / 2, drawWidth, drawHeight);
  context.restore();
}

/**
 * One card's face: the picture, the name and the count. Drawn at once without the
 * picture (so names read before anything loads) and again when it arrives.
 */
function drawCard(
  canvas: HTMLCanvasElement,
  item: LibraryShelfItem,
  roomKind: LibraryRoomKind,
  colors: CardColors,
  image: HTMLImageElement | undefined,
) {
  const context = canvas.getContext("2d")!;
  const { width, height } = canvas;
  const soft = colors.brass.clone().lerp(colors.paper, 0.65);
  const dark = colors.brass.clone().lerp(colors.ink, 0.5);
  const pad = 10;
  context.clearRect(0, 0, width, height);

  const caption = (ink: string, sub: string) => {
    context.textAlign = "left";
    context.textBaseline = "alphabetic";
    context.fillStyle = ink;
    context.font = "600 19px sans-serif";
    context.fillText(fitText(context, item.label, width - pad * 2), pad, height - pad - 18);
    context.fillStyle = sub;
    context.font = "13px sans-serif";
    context.fillText(countText(item.videoIds.length), pad, height - pad);
  };

  if (item.picture.kind === "icon") {
    // A category icon: drawn whole on paper, the name under it in ink.
    context.fillStyle = css(colors.raised);
    context.fillRect(0, 0, width, height);
    if (image) drawImage(context, image, pad * 2, pad * 2, width - pad * 4, height * 0.62 - pad * 2, "contain");
    caption(css(colors.ink), css(dark));
    return;
  }

  // A headshot or a cover fills the card; without either, a soft brass ground.
  context.fillStyle = css(soft);
  context.fillRect(0, 0, width, height);
  if (image) drawImage(context, image, 0, 0, width, height, "cover");

  if (roomKind === "codes") {
    // The prefix is the point: large, across the middle, over a darkened cover.
    if (image) {
      context.fillStyle = "rgba(0,0,0,0.45)";
      context.fillRect(0, 0, width, height);
    }
    context.fillStyle = image ? "#ffffff" : css(dark);
    context.textAlign = "center";
    context.textBaseline = "middle";
    let size = 48;
    context.font = `700 ${size}px sans-serif`;
    while (size > 16 && context.measureText(item.label).width > width - pad * 2) {
      size -= 2;
      context.font = `700 ${size}px sans-serif`;
    }
    context.fillText(item.label, width / 2, height * 0.45);
    context.font = "14px sans-serif";
    context.fillText(countText(item.videoIds.length), width / 2, height * 0.45 + size * 0.75);
    return;
  }

  if (!image && item.picture.kind === "none") {
    context.fillStyle = css(dark);
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.font = "600 64px serif";
    context.fillText(initialsOf(item.label), width / 2, height * 0.4);
  }
  // A scrim along the bottom so the name reads over any picture.
  const scrim = context.createLinearGradient(0, height * 0.55, 0, height);
  scrim.addColorStop(0, "rgba(0,0,0,0)");
  scrim.addColorStop(1, "rgba(0,0,0,0.8)");
  context.fillStyle = scrim;
  context.fillRect(0, height * 0.55, width, height * 0.45);
  caption("#ffffff", "rgba(255,255,255,0.8)");

  if (item.isFavorite) {
    context.fillStyle = "rgba(0,0,0,0.7)";
    context.beginPath();
    context.arc(width - 20, 20, 13, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#ffffff";
    context.font = "16px sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText("♥", width - 20, 21);
  }
}

/** What each room's end panels call their cards, as a heading over the range. */
const ROOM_HEADING: Record<LibraryRoomKind, string> = {
  performers: "PERFORMERS",
  categories: "CATEGORIES",
  codes: "VIDEO IDS",
};

/** Sets the largest font from `max` down to `min` px at which `text` fits `maxWidth`. */
function fitFont(context: CanvasRenderingContext2D, text: string, weight: string, max: number, min: number, maxWidth: number) {
  let size = max;
  context.font = `${weight} ${size}px sans-serif`;
  while (size > min && context.measureText(text).width > maxWidth) {
    size -= 2;
    context.font = `${weight} ${size}px sans-serif`;
  }
  return size;
}

/** The range label along the top of a bookcase: full names, light on a dark plaque. */
function rangePlateTexture(range: ShelfRange, plaque: Color, ink: Color): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 112;
  const context = canvas.getContext("2d")!;
  context.fillStyle = css(plaque);
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.strokeStyle = "rgba(255,255,255,0.35)";
  context.lineWidth = 4;
  context.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);
  const text = shelfRangeText(range);
  context.fillStyle = css(ink);
  context.textAlign = "center";
  context.textBaseline = "middle";
  fitFont(context, text, "600", 60, 28, canvas.width - 64);
  context.fillText(fitText(context, text, canvas.width - 64), canvas.width / 2, canvas.height / 2 + 2);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** The sign on a stack's end, facing the walkway: the room, then first "to" last. */
function endSignTexture(kind: LibraryRoomKind, range: ShelfRange, plaque: Color, ink: Color): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 400;
  canvas.height = 580;
  const context = canvas.getContext("2d")!;
  context.fillStyle = css(plaque);
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.strokeStyle = "rgba(255,255,255,0.35)";
  context.lineWidth = 5;
  context.strokeRect(12, 12, canvas.width - 24, canvas.height - 24);
  context.fillStyle = css(ink);
  context.textAlign = "center";
  context.textBaseline = "middle";
  const maxWidth = canvas.width - 60;
  context.font = "600 30px sans-serif";
  context.fillText(ROOM_HEADING[kind], canvas.width / 2, 70);
  context.fillRect(60, 105, canvas.width - 120, 3);
  const name = (text: string, y: number) => {
    fitFont(context, text, "600", 46, 22, maxWidth);
    context.fillText(fitText(context, text, maxWidth), canvas.width / 2, y);
  };
  if (range.first === range.last) {
    name(range.first, 300);
  } else {
    name(range.first, 220);
    context.font = "italic 30px serif";
    context.fillText("to", canvas.width / 2, 300);
    name(range.last, 380);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/**
 * How one room is dressed (Library settings, migration 0225), in `view.rooms` order.
 * Picture URLs are resolved by the parent; a missing one is a plain carpet or plaster.
 */
export interface LibraryRoomLook {
  floor: "wood" | "carpet";
  /** The drawn carpet (0227): its pattern, and its colour or undefined for the theme's. */
  carpetPattern: CarpetPattern;
  carpetColor?: CarpetColor;
  /** A carpet picture, when the floor is carpet and one is chosen: replaces the drawn carpet. */
  carpetUrl?: string;
  /** `#rrggbb`, or undefined for the theme's colour. Tints the finish and the paper. */
  wallColor?: string;
  /** The drawn wall finish (0227). */
  wallTexture: WallTexture;
  /** The walls' paper, or undefined for none: replaces the drawn finish. */
  wallUrl?: string;
}

/** A room as first built: wooden floor, plaster walls in the theme's colour. */
const PLAIN_LOOK: LibraryRoomLook = { floor: "wood", carpetPattern: "plain", wallTexture: "plaster" };

export interface LibraryWalkProps {
  view: LibraryView;
  /**
   * Each room's floor and walls, by room. Must be stable (memoised): a new array
   * rebuilds the whole building, which is how a saved setting shows.
   */
  looks: readonly LibraryRoomLook[];
  /** Video Library's walk-through graphics quality (Library settings). Must be stable: a new one rebuilds the building. */
  quality: WalkthroughQuality;
  /**
   * The picture URL for a card, or undefined for none. Must be a stable function (a
   * module-level one): a new one rebuilds the whole building.
   */
  cardImageUrl: (item: LibraryShelfItem) => string | undefined;
  /** A card was tapped: open its book. */
  onOpenItem: (roomIndex: number, itemIndex: number) => void;
  /** True while the book is open over the scene, so keys and taps don't walk. */
  isPaused: boolean;
  /** Drawn over the scene, inside its box: the book. */
  children?: ReactNode;
  // ---- For the headset's own book (Go to VR) ----
  videosById: ReadonlyMap<number, Video>;
  screenshots: Record<number, VideoScreenshot[]>;
  playPaths: Record<number, string[]>;
  /**
   * Filled by the parent with "play this video in the VR player" for the video the
   * headset book shows (see `onVrVideoShown`). Called right after the library's own
   * headset session has ended, still inside the trigger pull that asked for it.
   */
  vrPlayRef: MutableRefObject<{ videoId: number; play: () => void } | null>;
  /** The headset book turned to a video (or away from one: undefined). */
  onVrVideoShown: (videoId: number | undefined) => void;
  /** Filled by the scene: the movie projector (0228), for the book's Project buttons. */
  projectRef: MutableRefObject<LibraryProjectHandle | null>;
}

/** What the book's Project buttons call (0228). */
export interface LibraryProjectHandle {
  /**
   * Walks the visitor to the seat, dims the lights and projects `urls` (a video's parts'
   * stream URLs) from part `startIndex`. Call inside the click: it starts playback.
   */
  project: (roomIndex: number, urls: readonly string[], startIndex: number, title: string) => void;
}

/** The light level while a film plays: dark enough to feel like a cinema, light enough to see the way out. */
const DIMMED = 0.12;

export function LibraryWalk({
  view,
  looks,
  quality,
  cardImageUrl,
  onOpenItem,
  isPaused,
  children,
  videosById,
  screenshots,
  playPaths,
  vrPlayRef,
  onVrVideoShown,
  projectRef,
}: LibraryWalkProps) {
  /** The film on the projector, for its controls; undefined when none plays. */
  const [film, setFilm] = useState<{ title: string; video: HTMLVideoElement }>();
  const [filmError, setFilmError] = useState<string>();
  /** Filled by the scene: stops the film and brings the lights up. */
  const stopFilmRef = useRef<() => void>(() => undefined);
  const containerRef = useRef<HTMLDivElement>(null);
  const [roomIndex, setRoomIndex] = useState(0);
  const [hasInteracted, setHasInteracted] = useState(false);
  /** False until the building has drawn its first frame: the loading cover shows till then. */
  const [isReady, setIsReady] = useState(false);
  const [isInVr, setIsInVr] = useState(false);
  // The latest callbacks, data and pause flag, read by the long-lived scene without rebuilding it.
  const openRef = useRef(onOpenItem);
  const pausedRef = useRef(isPaused);
  const vrDataRef = useRef({ videosById, screenshots, playPaths, onVrVideoShown });
  /** Filled by the scene: puts the visitor just inside a room's entrance. */
  const goToRoomRef = useRef<(index: number) => void>(() => undefined);
  /** Filled by the scene: hands it a headset session to draw into. */
  const enterVrRef = useRef<(session: XRSession) => void>(() => undefined);
  useEffect(() => {
    openRef.current = onOpenItem;
    pausedRef.current = isPaused;
    vrDataRef.current = { videosById, screenshots, playPaths, onVrVideoShown };
  }, [onOpenItem, isPaused, videosById, screenshots, playPaths, onVrVideoShown]);

  useEffect(() => {
    const container = containerRef.current;
    if (container === null) return;
    const { plan, rooms } = view;

    // Cards are loaded nearest the visitor's room first (see `loadNext`).
    let currentRoom = 0;
    let loadNext = () => undefined as void;
    // In a headset: the headset's own book, and what it does (set up below).
    const vr: { book?: ReturnType<typeof createVrBook> } = {};
    let onXrSelect: (hit: Intersection | undefined) => void = () => undefined;
    let closeVrBook = () => undefined as void;

    // Tap-to-walk's grid: which spots are clear of walls, stacks and furniture. Once.
    const walkGrid = buildWalkGrid(plan);
    const walk = createWalkthrough<ItemPick>(container, {
      floor: {
        start: libraryEntrance(plan, 0),
        roomIndexAt: (point) => libraryRoomIndexAt(plan, point),
        constrainMove: (from, to) => constrainLibraryMove(plan, from, to),
        planWalk: (from, to) => planLibraryWalk(plan, walkGrid, from, to),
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
      onPick: (pick) => openRef.current(pick.roomIndex, pick.itemIndex),
      onVrChange: (inVr) => {
        setIsInVr(inVr);
        if (!inVr) closeVrBook();
      },
      vr: {
        extraTargets: () => (vr.book?.mesh.visible === true ? [vr.book.mesh] : []),
        onSelect: (hit) => onXrSelect(hit),
        // The book stays where it opened, so the sticks wait while it's up.
        isStickLocked: () => vr.book?.mesh.visible === true,
      },
    });
    enterVrRef.current = walk.enterVr;
    goToRoomRef.current = (index: number) => {
      if (plan.rooms[index] !== undefined) walk.goTo(libraryEntrance(plan, index));
    };
    const { scene, camera, track } = walk;
    const { paper, raised, ink, brass, wood } = walk.theme;
    const builder = createRoomBuilder(walk, { width: plan.doorWidth, height: plan.doorHeight });
    const { addPlane, addBox } = builder;
    const cardColors: CardColors = { paper, raised, ink, brass };
    // Bookcases a shade darker than the floor, so they stand out from it.
    const caseWood = brass.clone().lerp(ink, 0.55);

    // ---- Shared materials -----------------------------------------------------------
    const woodMap = track(woodTexture(wood));
    // A plain carpet: a muted version of the theme's accent, so it suits every theme.
    const caseMaterial = track(new MeshStandardMaterial({ color: caseWood, roughness: 0.55 }));
    const caseBackMaterial = track(new MeshStandardMaterial({ color: caseWood.clone().multiplyScalar(0.7), roughness: 0.8 }));
    const cardBackMaterial = track(new MeshStandardMaterial({ color: ink.clone().lerp(caseWood, 0.4), roughness: 0.4 }));
    /** A self-lit card or sign: tracked, and dimmed with the room when a film plays. */
    const glowing = (material: MeshBasicMaterial) => {
      walk.dimMaterial(material);
      return track(material);
    };

    // Each room's floor and walls (0225, 0227): a drawn carpet or wall finish, painted
    // once per distinct choice and shared by every room that makes it; a texture-library
    // picture, when chosen, replaces it once it has arrived.
    const finishes = new Map<string, Texture>();
    const finish = (key: string, paint: () => Texture): Texture => {
      let texture = finishes.get(key);
      if (texture === undefined) {
        texture = track(paint());
        finishes.set(key, texture);
      }
      return texture;
    };
    const carpetFinish = (look: LibraryRoomLook) =>
      finish(`carpet:${look.carpetPattern}:${look.carpetColor ?? "theme"}`, () =>
        carpetTexture(carpetPalette(look.carpetColor, walk.theme), look.carpetPattern),
      );
    const wallMaterialFor = (look: LibraryRoomLook, wallHeight: number) => {
      // The theme's colour, unless one is chosen; brick and concrete keep their own.
      const tint = look.wallColor === undefined ? defaultWallTint(look.wallTexture, raised, wood) : new Color(look.wallColor);
      const drawn = finish(`wall:${look.wallTexture}:${tint.getHexString()}`, () => wallTexture(look.wallTexture, tint));
      return (piece: WallPiece): Material => {
        const material = builder.finishMaterial(drawn, piece, wallHeight);
        if (look.wallUrl !== undefined) {
          // The paper, tinted by the chosen colour (as uploaded when the room keeps the theme's).
          builder.dressWithPicture(material, look.wallUrl, {
            ...piece,
            tile: PICTURE_TILE,
            tint: look.wallColor === undefined ? new Color(1, 1, 1) : new Color(look.wallColor),
          });
        }
        return material;
      };
    };

    /** The empty carcass of one bookcase: back, sides, top, plinth and shelf boards. */
    const buildBookcase = (parent: Object3D) => {
      const block: Pick = { kind: "wall" };
      const depth = BOOKCASE_DEPTH;
      addBox(parent, [CASE_WIDTH, CASE_HEIGHT, 0.02], caseBackMaterial, [0, CASE_HEIGHT / 2, 0.01], block);
      for (const sign of [-1, 1]) {
        addBox(parent, [SIDE, CASE_HEIGHT, depth], caseMaterial, [sign * (CASE_WIDTH / 2 - SIDE / 2), CASE_HEIGHT / 2, depth / 2], block);
      }
      addBox(parent, [CASE_WIDTH, 0.04, depth], caseMaterial, [0, CASE_HEIGHT - 0.02, depth / 2], block);
      addBox(parent, [CASE_WIDTH, 0.12, depth], caseMaterial, [0, 0.06, depth / 2], block);
      for (const top of SHELF_TOPS) {
        addBox(parent, [CASE_WIDTH - SIDE * 2, BOARD, depth], caseMaterial, [0, top - BOARD / 2, depth / 2], block);
      }
    };

    // Range labels: light lettering on a plaque of the bookcases' own dark wood.
    const plaque = caseWood.clone().multiplyScalar(0.6);
    const plaqueInk = new Color(0.97, 0.93, 0.84);
    const signFrameMaterial = track(new MeshStandardMaterial({ color: brass, metalness: 0.6, roughness: 0.35 }));
    const furniture = furnitureMaterials({ paper, brass, ink }, track);

    // Cards waiting for their picture, nearest room first (see `loadNext`).
    const pending: { roomIndex: number; url: string; item: LibraryShelfItem; kind: LibraryRoomKind; canvas: HTMLCanvasElement; texture: CanvasTexture }[] = [];

    // Each room's name, lettered over its doorway once the script face has loaded.
    const lettering: Parameters<typeof builder.letter>[0][number][] = [];
    const innerWidth = CASE_WIDTH - SIDE * 2;
    const columnWidth = innerWidth / BOOKCASE_COLUMNS;

    plan.rooms.forEach((placed, index) => {
      const { width, depth, hasEntrance, hasExit, centerZ, wallHeight } = placed;
      const room = rooms[index];
      const look = looks[index] ?? PLAIN_LOOK;

      // The floor (0225, 0227): planks, or a drawn carpet (a bordered or medallion rug
      // is stretched once over the room), or an uploaded carpet picture over it.
      const isCarpet = look.floor === "carpet";
      const isRug = isCarpet && isWholeRoomCarpet(look.carpetPattern);
      const floorMaterial = builder.floorMaterial(
        isCarpet ? carpetFinish(look) : woodMap,
        isRug ? 1 : width / (isCarpet ? CARPET_TILE : FLOOR_TILE),
        isRug ? 1 : depth / (isCarpet ? CARPET_TILE : FLOOR_TILE),
        isCarpet ? 1 : 0.55,
      );
      if (isCarpet && look.carpetUrl !== undefined) {
        builder.dressWithPicture(floorMaterial, look.carpetUrl, { width, height: depth, tile: PICTURE_TILE });
      }

      const { south, north } = builder.buildRoom({
        width,
        depth,
        centerZ,
        wallHeight,
        hasEntrance,
        hasExit,
        floorMaterial,
        wallMaterial: wallMaterialFor(look, wallHeight),
        // Three long light panels: one over the walkway, one over each side's aisles.
        lightPanels: [0, -width / 3.4, width / 3.4].map((x) => ({ x, width: 0.6, length: depth * 0.7 })),
      });

      // Each room's name over the doorway into it, on the side you approach from; the
      // first room's on its entrance wall, behind where the visit starts.
      if (index === 0) lettering.push({ parent: south, name: placed.name, maxWidth: width - 1, wallHeight });
      const next = plan.rooms[index + 1];
      if (next !== undefined) lettering.push({ parent: north, name: next.name, maxWidth: width - 1, wallHeight });

      // ---- The stacks: a bookcase per face, back to back, cards on every face -------
      placed.faces.forEach((placement) => {
        const bookcase = new Group();
        bookcase.position.set(placement.x, 0, centerZ + placement.z);
        bookcase.rotation.y = placement.rotationY;
        buildBookcase(bookcase);

        // The range label, standing along the top front edge.
        const range = room.faceRanges[placement.faceIndex];
        if (range !== undefined) {
          const plate = addPlane(
            bookcase,
            CASE_WIDTH - 0.1,
            0.18,
            glowing(new MeshBasicMaterial({ map: track(rangePlateTexture(range, plaque, plaqueInk)), toneMapped: false })),
            0,
            CASE_HEIGHT + 0.1,
          );
          plate.position.z = BOOKCASE_DEPTH - 0.03;
          addBox(bookcase, [CASE_WIDTH - 0.06, 0.22, 0.02], signFrameMaterial, [0, CASE_HEIGHT + 0.1, BOOKCASE_DEPTH - 0.045]);
        }

        bookcaseItems(room, placement.faceIndex).forEach((item, slot) => {
          const itemIndex = placement.faceIndex * CARDS_PER_BOOKCASE + slot;
          const shelf = Math.floor(slot / BOOKCASE_COLUMNS);
          const column = slot % BOOKCASE_COLUMNS;
          const pick: Pick = { kind: "item", roomIndex: index, itemIndex };

          // The card pivots on its bottom edge, so it leans back like a standing frame.
          const stand = new Group();
          stand.position.set(-innerWidth / 2 + columnWidth * (column + 0.5), SHELF_TOPS[shelf], BOOKCASE_DEPTH - 0.14);
          stand.rotation.x = CARD_LEAN;
          bookcase.add(stand);
          addBox(stand, [CARD_WIDTH + 0.02, CARD_HEIGHT + 0.02, 0.012], cardBackMaterial, [0, CARD_HEIGHT / 2 + 0.01, 0], pick);

          const canvas = document.createElement("canvas");
          canvas.width = CARD_PIXELS.width;
          canvas.height = CARD_PIXELS.height;
          drawCard(canvas, item, room.kind, cardColors, undefined);
          const texture = track(new CanvasTexture(canvas));
          texture.colorSpace = SRGBColorSpace;
          texture.anisotropy = 4;
          const face = addPlane(
            stand,
            CARD_WIDTH,
            CARD_HEIGHT,
            glowing(new MeshBasicMaterial({ map: texture, toneMapped: false })),
            0,
            CARD_HEIGHT / 2 + 0.01,
            pick,
          );
          face.position.z = 0.007;

          const url = cardImageUrl(item);
          if (url !== undefined) pending.push({ roomIndex: index, url, item, kind: room.kind, canvas, texture });
        });
        scene.add(bookcase);
      });

      // ---- Each stack's end on the walkway: a panel and its range sign --------------
      placed.stacks.forEach((stack, stackIndex) => {
        const end = new Group();
        end.position.set(stack.end.x, 0, centerZ + stack.end.z);
        end.rotation.y = stack.end.rotationY;
        // The group faces the walkway; the panel sits just proud of the stack's end.
        addBox(end, [BOOKCASE_DEPTH * 2 + 0.04, CASE_HEIGHT, 0.03], caseMaterial, [0, CASE_HEIGHT / 2, 0.015], { kind: "wall" });
        const range = room.stackRanges[stackIndex];
        if (range !== undefined) {
          addBox(end, [0.64, 0.92, 0.015], signFrameMaterial, [0, 1.55, 0.035]);
          const sign = addPlane(
            end,
            0.6,
            0.87,
            glowing(new MeshBasicMaterial({ map: track(endSignTexture(room.kind, range, plaque, plaqueInk)), toneMapped: false })),
            0,
            1.55,
          );
          sign.position.z = 0.044;
        }
        scene.add(end);
      });

      // ---- The reading corner ------------------------------------------------------
      for (const piece of placed.furniture) {
        const built = buildFurniture(piece.kind, FURNITURE_SIZES[piece.kind], piece.tone, furniture, track);
        built.position.set(piece.x, 0, centerZ + piece.z);
        built.rotation.y = piece.rotationY;
        // A tap on a rug walks there, as on the floor; anything else is in the way.
        const pick: Pick = piece.kind === "rug" ? { kind: "floor" } : { kind: "wall" };
        built.traverse((child) => {
          if (child instanceof Mesh) walk.makePickable(child, pick);
        });
        scene.add(built);
      }
    });

    // ---- Pictures: a few at a time, nearest room first -------------------------------
    let inFlight = 0;

    loadNext = () => {
      while (!walk.isDisposed() && inFlight < MAX_IN_FLIGHT && pending.length > 0) {
        pending.sort((a, b) => Math.abs(a.roomIndex - currentRoom) - Math.abs(b.roomIndex - currentRoom));
        const job = pending.shift()!;
        inFlight += 1;
        const image = new Image();
        image.decoding = "async";
        image.onload = () => {
          inFlight -= 1;
          if (walk.isDisposed()) return;
          drawCard(job.canvas, job.item, job.kind, cardColors, image);
          job.texture.needsUpdate = true;
          loadNext();
        };
        // A missing picture keeps the card's name-only face.
        image.onerror = () => {
          inFlight -= 1;
          loadNext();
        };
        image.src = job.url;
      }
    };
    loadNext();

    builder.letter(lettering);

    // ---- The movie projector (0228), in each room that has one ------------------------
    const projectors = createLibraryProjectors(
      walk,
      builder,
      plan.rooms.map((placed) => placed.projector),
      plan.rooms.map((placed) => placed.centerZ),
      () => {
        // The last part ended: the lights come back up.
        walk.setLightLevel(1);
        setFilm(undefined);
      },
    );
    projectRef.current = {
      project: (index, urls, startIndex, title) => {
        const placed = plan.rooms[index];
        const projector = placed?.projector;
        if (placed === undefined || projector === undefined) return;
        // To the seat, facing the screen; then the lights go down as the film starts.
        walk.goTo(
          { x: projector.seat.x, z: placed.centerZ + projector.seat.z },
          { x: projector.screen.x, z: placed.centerZ + projector.screen.z },
        );
        walk.setLightLevel(DIMMED);
        setFilm({ title, video: projectors.video });
        setFilmError(undefined);
        // Called now, inside the click: playing with sound needs the gesture.
        void projectors.project(index, urls, startIndex).then((isPlaying) => {
          if (isPlaying || walk.isDisposed()) return;
          walk.setLightLevel(1);
          setFilm(undefined);
          setFilmError("The projector couldn't play this file.");
        });
      },
    };
    stopFilmRef.current = () => {
      projectors.stop();
      walk.setLightLevel(1);
      setFilm(undefined);
    };

    // ---- In a headset (Go to VR): the headset's own book ------------------------------
    //
    // Walking and turning are the engine's (left stick walks, right stick turns). The
    // trigger on a card opens the headset's own book in front of you, on the book presses
    // its buttons, anywhere else closes it.
    const book = track(createVrBook({ paper, raised, ink, brass }));
    vr.book = book;
    // Always drawn over the room, so a shelf you stand close to never cuts into it.
    (book.mesh.material as MeshBasicMaterial).depthTest = false;
    book.mesh.renderOrder = 10;
    book.mesh.visible = false;
    scene.add(book.mesh);
    const head = new Vector3();

    // Also called by the engine when the session ends (`onVrChange`, above).
    closeVrBook = () => {
      book.mesh.visible = false;
      vrDataRef.current.onVrVideoShown(undefined);
    };

    const openVrBook = (roomIndex: number, itemIndex: number) => {
      const room = rooms[roomIndex];
      const item = room?.items[itemIndex];
      if (item === undefined) return;
      const { videosById: byId, screenshots: shots, playPaths: paths } = vrDataRef.current;
      book.show({
        room,
        item,
        pictureUrl: cardImageUrl(item),
        videos: item.videoIds.map((id) => byId.get(id)).filter((video): video is Video => video !== undefined),
        screenshots: shots,
        playPaths: paths,
      });
      // At arm's length in front of you, a little below the eyes, tilted up to them.
      camera.getWorldPosition(head);
      const ahead = walk.lookDirection();
      const y = head.y - 0.2;
      book.mesh.position.set(head.x + ahead.x * 0.85, y, head.z + ahead.z * 0.85);
      book.mesh.lookAt(head.x, y, head.z);
      book.mesh.rotateX(-0.15);
      book.mesh.visible = true;
      vrDataRef.current.onVrVideoShown(undefined);
    };

    /**
     * Play from the headset's book: only one headset session may be open, so the
     * library's ends first, then the VR player starts its own — still inside the trigger
     * pull, which is the user gesture the browser asks for.
     */
    const playFromVr = async (videoId: number) => {
      const handle = vrPlayRef.current;
      if (handle === null || handle.videoId !== videoId) return;
      await walk.endVr();
      handle.play();
    };

    onXrSelect = (hit) => {
      if (hit !== undefined && hit.object === book.mesh && hit.uv !== undefined) {
        const action = book.select(hit.uv);
        if (action.kind === "close") closeVrBook();
        else if (action.kind === "turned") vrDataRef.current.onVrVideoShown(action.videoId);
        else if (action.kind === "play") void playFromVr(action.videoId);
        return;
      }
      const pick = hit?.object.userData.pick as Pick | undefined;
      if (pick?.kind === "item") openVrBook(pick.roomIndex, pick.itemIndex);
      else if (book.mesh.visible) closeVrBook();
    };

    return () => {
      goToRoomRef.current = () => undefined;
      enterVrRef.current = () => undefined;
      projectRef.current = null;
      stopFilmRef.current = () => undefined;
      setFilm(undefined);
      walk.dispose();
    };
  }, [view, looks, quality, cardImageUrl, vrPlayRef, projectRef]);

  const room = view.rooms[roomIndex];
  const cardCount = room?.items.length ?? 0;

  return (
    <WalkthroughBox
      containerRef={containerRef}
      ariaLabel="Library walk-through. Drag to look around, click the floor to walk, click a card to open its book."
      roomName={room?.name ?? ""}
      roomDetail={`Room ${roomIndex + 1} of ${view.rooms.length} · ${cardCount} ${cardCount === 1 ? "shelf card" : "shelf cards"}`}
      actions={view.rooms.map((entry, index) => (
        <Button
          key={entry.kind}
          size="sm"
          variant={index === roomIndex ? "primary" : "secondary"}
          onClick={() => goToRoomRef.current(index)}
          ariaPressed={index === roomIndex}
          title={`Go to the ${entry.name} room`}
        >
          {entry.name}
        </Button>
      ))}
      hint="Drag to look around · click or tap the floor to walk · click a card to open its book"
      hasInteracted={hasInteracted}
      isReady={isReady}
      loadingText="Loading the library in 3D…"
      vr={{
        onEnter: (session) => enterVrRef.current(session),
        isInVr,
        title: "Walk the library in your VR headset",
        hint: "In the headset: left stick walks, right stick turns, trigger on a card opens its book. Take the headset off or use its menu to come back.",
      }}
      isTall
    >
      {film !== undefined && (
        <LibraryProjectorControls video={film.video} title={film.title} onStop={() => stopFilmRef.current()} />
      )}
      {film === undefined && filmError !== undefined && (
        <p
          role="alert"
          className="absolute inset-x-3 bottom-3 z-10 rounded-md border border-line bg-paper/90 px-3 py-2 text-xs text-red-400"
        >
          {filmError}
        </p>
      )}
      {children}
    </WalkthroughBox>
  );
}
