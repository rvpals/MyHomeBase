"use client";

// Video Library → Library View's 3D building: three rooms (Performers, Category, Video
// ID) of double-sided stacks standing in aisles off a central walkway, each shelf
// holding portrait cards, each bookcase topped with a range label ("Wakaba Onoue – Wakui
// Yuki") and each stack's end carrying the range of the whole stack, as a library's do.
// A reading corner by the entrance of every room: couch, armchair, rug, lamps, a table
// with chairs, plants. Plain three.js, the way Picture Gallery's Exhibitions walk is
// drawn, wearing the same surfaces (`@/components/walkthrough-surfaces`); the furniture
// is `@/components/walkthrough-furniture`.
//
// It DECIDES nothing. What stands on which shelf and what each label says come from
// `@/lib/video-library/library-view`; where stacks and furniture stand, walking and
// tap-to-walk (round the stacks) from `@/lib/video-library/library-floor-plan`. This
// file builds meshes from that plan and turns pointer and key input into calls on it. A
// tapped card is handed up (`onOpenItem`); the book it opens is the parent's, drawn over
// this box as `children`.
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
  BufferGeometry,
  Line,
  LineBasicMaterial,
  Matrix4,
  Vector3,
  BoxGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  Fog,
  FrontSide,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NeutralToneMapping,
  PerspectiveCamera,
  PlaneGeometry,
  Raycaster,
  SRGBColorSpace,
  Scene,
  Vector2,
  WebGLRenderer,
  type Material,
  type Object3D,
} from "three";
import { Button } from "@/components/button";
import {
  carpetTexture,
  css,
  FLOOR_TILE,
  letteringTexture,
  PICTURE_TILE,
  pictureTexture,
  plasterTexture,
  themeColor,
  WALL_FACING,
  woodTexture,
} from "@/components/walkthrough-surfaces";
import { buildFurniture, furnitureMaterials } from "@/components/walkthrough-furniture";
import type { Wall } from "@/lib/exhibitions/types";
import {
  BOOKCASE_DEPTH,
  BOOKCASE_WIDTH,
  buildWalkGrid,
  constrainLibraryMove,
  libraryEntrance,
  libraryRoomIndexAt,
  planLibraryWalk,
  type FloorPoint,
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
import { createVrBook } from "./video-library-library-vr-book";

const EYE_HEIGHT = 1.6;
const WALK_SPEED = 2.6; // metres a second, keys
const PATH_SPEED = 3.2; // metres a second, tap-to-walk
const TURN_SPEED = 1.8; // radians a second, arrow keys
const DRAG_TURN = 0.005; // radians a pixel
const DRAG_THRESHOLD = 6; // pixels before a press counts as a drag, not a tap
const PITCH_LIMIT = 0.8;
const SKIRTING_HEIGHT = 0.12;
const JAMB = 0.1;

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
type Pick = { kind: "floor" } | { kind: "wall" } | { kind: "item"; roomIndex: number; itemIndex: number };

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
  /** The carpet's pattern, when the floor is carpet and one is chosen. */
  carpetUrl?: string;
  /** `#rrggbb`, or undefined for the theme's colour. */
  wallColor?: string;
  /** The walls' paper, or undefined for plaster. */
  wallUrl?: string;
}

export interface LibraryWalkProps {
  view: LibraryView;
  /**
   * Each room's floor and walls, by room. Must be stable (memoised): a new array
   * rebuilds the whole building, which is how a saved setting shows.
   */
  looks: readonly LibraryRoomLook[];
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
}

export function LibraryWalk({
  view,
  looks,
  cardImageUrl,
  onOpenItem,
  isPaused,
  children,
  videosById,
  screenshots,
  playPaths,
  vrPlayRef,
  onVrVideoShown,
}: LibraryWalkProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [roomIndex, setRoomIndex] = useState(0);
  const [hasInteracted, setHasInteracted] = useState(false);
  /** False until the building has drawn its first frame: the loading cover shows till then. */
  const [isReady, setIsReady] = useState(false);
  /** Whether this browser can open a headset session: "Go to VR" shows only then. */
  const [canVr, setCanVr] = useState(false);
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

  // Asked once, ahead of the click: the click itself must not await anything.
  useEffect(() => {
    let cancelled = false;
    if (!window.isSecureContext || navigator.xr === undefined) return;
    navigator.xr
      .isSessionSupported("immersive-vr")
      .then((supported) => {
        if (!cancelled) setCanVr(supported);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  /** Go to VR: asks for the headset synchronously, inside the click, then hands it over. */
  const goToVr = () => {
    if (navigator.xr === undefined) return;
    navigator.xr
      .requestSession("immersive-vr", { optionalFeatures: ["local-floor"] })
      .then((session) => enterVrRef.current(session))
      .catch(() => undefined);
  };

  useEffect(() => {
    const container = containerRef.current;
    if (container === null) return;
    const { plan, rooms } = view;

    const disposables: { dispose: () => void }[] = [];
    const track = <T extends { dispose: () => void }>(item: T): T => {
      disposables.push(item);
      return item;
    };

    const paper = themeColor("--color-paper", "#f5f1e8");
    const raised = themeColor("--color-paper-raised", "#ffffff");
    const ink = themeColor("--color-ink", "#1f1b16");
    const brass = themeColor("--color-brass", "#b08d57");
    const cardColors: CardColors = { paper, raised, ink, brass };

    const wood = brass.clone().lerp(ink, 0.35);
    const trim = raised.clone().lerp(ink, 0.12);
    // Bookcases a shade darker than the floor, so they stand out from it.
    const caseWood = brass.clone().lerp(ink, 0.55);

    const renderer = new WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.toneMapping = NeutralToneMapping;
    container.appendChild(renderer.domElement);
    renderer.domElement.style.touchAction = "none";
    renderer.domElement.style.display = "block";

    const scene = new Scene();
    const backdrop = paper.clone().multiplyScalar(0.8);
    scene.background = backdrop;
    scene.fog = new Fog(backdrop, 14, 60);
    const camera = new PerspectiveCamera(70, 1, 0.05, 300);

    scene.add(new HemisphereLight(paper.clone().lerp(new Color(1, 1, 1), 0.5), wood, 2.2));
    const key = new DirectionalLight(new Color(1, 0.97, 0.9), 1.1);
    key.position.set(-3, 8, 4);
    scene.add(key);

    // The visitor: a rig on the floor that walks and turns, carrying the camera (and, in
    // a headset, the controllers). On a screen the camera sits at eye height on the rig;
    // in a headset the headset places it, standing on the real floor.
    renderer.xr.enabled = true;
    const rig = new Group();
    rig.add(camera);
    scene.add(rig);

    // ---- Shared materials -----------------------------------------------------------
    const pickables: Object3D[] = [];
    const woodMap = track(woodTexture(wood));
    const plasterMap = track(plasterTexture(raised));
    // A plain carpet: a muted version of the theme's accent, so it suits every theme.
    const plainCarpet = track(carpetTexture(brass.clone().lerp(paper, 0.35).multiplyScalar(0.7)));
    const trimMaterial = track(new MeshStandardMaterial({ color: trim, roughness: 0.6 }));
    const ceilingMaterial = track(new MeshStandardMaterial({ color: paper, roughness: 1 }));
    const ceilingLightMaterial = track(new MeshBasicMaterial({ color: new Color(1, 0.98, 0.93), toneMapped: false }));
    const caseMaterial = track(new MeshStandardMaterial({ color: caseWood, roughness: 0.55 }));
    const caseBackMaterial = track(new MeshStandardMaterial({ color: caseWood.clone().multiplyScalar(0.7), roughness: 0.8 }));
    const cardBackMaterial = track(new MeshStandardMaterial({ color: ink.clone().lerp(caseWood, 0.4), roughness: 0.4 }));

    // Each room's walls (0225): plaster in its colour, or an uploaded paper tinted by it.
    // The papers and carpets are fetched once per URL, and put on as they arrive.
    const pictures = new Map<string, ReturnType<typeof pictureTexture>>();
    const picture = (url: string) => {
      let loading = pictures.get(url);
      if (loading === undefined) {
        loading = pictureTexture(url).then((texture) => (texture === undefined ? undefined : track(texture)));
        pictures.set(url, loading);
      }
      return loading;
    };
    /** Puts a picture on a material when it arrives, repeated `repeatX` × `repeatY` times. */
    const dressWith = (material: MeshStandardMaterial, url: string, repeatX: number, repeatY: number, tint: Color) => {
      void picture(url).then((texture) => {
        if (texture === undefined || isDisposed) return;
        const map = track(texture.clone());
        map.repeat.set(repeatX, repeatY);
        map.needsUpdate = true;
        material.map = map;
        material.color = tint;
        material.needsUpdate = true;
      });
    };
    const plasterMaps = new Map<string, ReturnType<typeof plasterTexture>>();
    let wallLook: LibraryRoomLook = { floor: "wood" };
    let wallHeight = 0;
    const wallMaterial = (width: number): Material => {
      const colour = wallLook.wallColor === undefined ? raised : new Color(wallLook.wallColor);
      if (wallLook.wallUrl !== undefined) {
        // Plain in the wall colour (or a pale paper colour) until the paper arrives.
        const material = track(new MeshStandardMaterial({ color: colour, roughness: 0.9, side: FrontSide }));
        dressWith(
          material,
          wallLook.wallUrl,
          width / PICTURE_TILE,
          wallHeight / PICTURE_TILE,
          wallLook.wallColor === undefined ? new Color(1, 1, 1) : colour,
        );
        return material;
      }
      const key = css(colour);
      let plaster = plasterMaps.get(key);
      if (plaster === undefined) {
        plaster = key === css(raised) ? plasterMap : track(plasterTexture(colour));
        plasterMaps.set(key, plaster);
      }
      const map = track(plaster.clone());
      map.repeat.set(width / 2, 1);
      map.needsUpdate = true;
      return track(new MeshStandardMaterial({ map, roughness: 0.95, side: FrontSide }));
    };

    const addPlane = (parent: Object3D, width: number, height: number, material: Material, x: number, y: number, pick?: Pick): Mesh => {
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
      size: [number, number, number],
      material: Material,
      at: [number, number, number],
      pick?: Pick,
    ): Mesh => {
      const mesh = new Mesh(track(new BoxGeometry(...size)), material);
      mesh.position.set(...at);
      parent.add(mesh);
      if (pick !== undefined) {
        mesh.userData.pick = pick;
        pickables.push(mesh);
      }
      return mesh;
    };

    const addWallPiece = (parent: Object3D, width: number, height: number, x: number, y: number) => {
      addPlane(parent, width, height, wallMaterial(width), x, y, { kind: "wall" });
      if (y - height / 2 < 0.01) {
        addBox(parent, [width, SKIRTING_HEIGHT, 0.02], trimMaterial, [x, SKIRTING_HEIGHT / 2, 0.01]);
      }
    };

    /**
     * One wall of a room `width` (x) by `depth` (z), with a doorway cut in its middle
     * when `hasDoor`. Local x runs along it.
     */
    const buildWall = (wall: Wall, width: number, depth: number, centerZ: number, hasDoor: boolean) => {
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
      const height = wallHeight;
      if (!hasDoor) {
        addWallPiece(group, length, height, 0, height / 2);
      } else {
        const door = plan.doorWidth;
        const side = (length - door) / 2;
        addWallPiece(group, side, height, -(door / 2 + side / 2), height / 2);
        addWallPiece(group, side, height, door / 2 + side / 2, height / 2);
        const lintel = height - plan.doorHeight;
        addWallPiece(group, door, lintel, 0, plan.doorHeight + lintel / 2);
      }
      scene.add(group);
      return group;
    };

    const buildDoorFrame = (parent: Object3D) => {
      const door = plan.doorWidth;
      const depth = 0.2;
      for (const sign of [-1, 1]) {
        addBox(parent, [JAMB, plan.doorHeight, depth], trimMaterial, [sign * (door / 2 + JAMB / 2), plan.doorHeight / 2, 0]);
      }
      addBox(parent, [door + JAMB * 2, JAMB, depth], trimMaterial, [0, plan.doorHeight + JAMB / 2, 0]);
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

    const LETTERING_HEIGHT = 0.42;
    const letteringYFor = (height: number) => plan.doorHeight + JAMB + (height - plan.doorHeight - JAMB) / 2;
    const lettering: { parent: Object3D; name: string; maxWidth: number; y: number }[] = [];
    const innerWidth = CASE_WIDTH - SIDE * 2;
    const columnWidth = innerWidth / BOOKCASE_COLUMNS;

    plan.rooms.forEach((placed, index) => {
      const { width, depth, hasEntrance, hasExit, centerZ } = placed;
      const room = rooms[index];
      const look = looks[index] ?? { floor: "wood" };
      wallLook = look;
      wallHeight = placed.wallHeight;

      // The floor (0225): planks, a plain carpet, or an uploaded carpet pattern.
      let floorMaterial: MeshStandardMaterial;
      if (look.floor === "wood") {
        const floorMap = track(woodMap.clone());
        floorMap.repeat.set(width / FLOOR_TILE, depth / FLOOR_TILE);
        floorMap.needsUpdate = true;
        floorMaterial = track(new MeshStandardMaterial({ map: floorMap, roughness: 0.55 }));
      } else {
        const floorMap = track(plainCarpet.clone());
        floorMap.repeat.set(width / FLOOR_TILE, depth / FLOOR_TILE);
        floorMap.needsUpdate = true;
        floorMaterial = track(new MeshStandardMaterial({ map: floorMap, roughness: 1 }));
        if (look.carpetUrl !== undefined) {
          dressWith(floorMaterial, look.carpetUrl, width / PICTURE_TILE, depth / PICTURE_TILE, new Color(1, 1, 1));
        }
      }
      const floor = new Mesh(track(new PlaneGeometry(width, depth)), floorMaterial);
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(0, 0, centerZ);
      floor.userData.pick = { kind: "floor" } satisfies Pick;
      scene.add(floor);
      pickables.push(floor);

      const ceiling = new Mesh(track(new PlaneGeometry(width, depth)), ceilingMaterial);
      ceiling.rotation.x = Math.PI / 2;
      ceiling.position.set(0, placed.wallHeight, centerZ);
      scene.add(ceiling);
      // Three long light panels: one over the walkway, one over each side's aisles.
      for (const x of [0, -width / 3.4, width / 3.4]) {
        const panel = new Mesh(track(new PlaneGeometry(0.6, depth * 0.7)), ceilingLightMaterial);
        panel.rotation.x = Math.PI / 2;
        panel.position.set(x, placed.wallHeight - 0.005, centerZ);
        scene.add(panel);
      }

      buildWall("w", width, depth, centerZ, false);
      buildWall("e", width, depth, centerZ, false);
      const south = buildWall("s", width, depth, centerZ, hasEntrance);
      const north = buildWall("n", width, depth, centerZ, hasExit);
      if (hasExit) buildDoorFrame(north);

      // Each room's name over the doorway into it, on the side you approach from; the
      // first room's on its entrance wall, behind where the visit starts.
      const y = letteringYFor(placed.wallHeight);
      if (index === 0) lettering.push({ parent: south, name: placed.name, maxWidth: width - 1, y });
      const next = plan.rooms[index + 1];
      if (next !== undefined) lettering.push({ parent: north, name: next.name, maxWidth: width - 1, y });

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
            track(new MeshBasicMaterial({ map: track(rangePlateTexture(range, plaque, plaqueInk)), toneMapped: false })),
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
            track(new MeshBasicMaterial({ map: texture, toneMapped: false })),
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
            track(new MeshBasicMaterial({ map: track(endSignTexture(room.kind, range, plaque, plaqueInk)), toneMapped: false })),
            0,
            1.55,
          );
          sign.position.z = 0.044;
        }
        scene.add(end);
      });

      // ---- The reading corner ------------------------------------------------------
      for (const piece of placed.furniture) {
        const built = buildFurniture(piece.kind, piece.tone, furniture, track);
        built.position.set(piece.x, 0, centerZ + piece.z);
        built.rotation.y = piece.rotationY;
        // A tap on a rug walks there, as on the floor; anything else is in the way.
        const pick: Pick = piece.kind === "rug" ? { kind: "floor" } : { kind: "wall" };
        built.traverse((child) => {
          if (child instanceof Mesh) {
            child.userData.pick = pick;
            pickables.push(child);
          }
        });
        scene.add(built);
      }
    });

    // ---- Pictures: a few at a time, nearest room first -------------------------------
    let isDisposed = false;
    let inFlight = 0;
    let currentRoom = 0;

    const loadNext = () => {
      while (!isDisposed && inFlight < MAX_IN_FLIGHT && pending.length > 0) {
        pending.sort((a, b) => Math.abs(a.roomIndex - currentRoom) - Math.abs(b.roomIndex - currentRoom));
        const job = pending.shift()!;
        inFlight += 1;
        const image = new Image();
        image.decoding = "async";
        image.onload = () => {
          inFlight -= 1;
          if (isDisposed) return;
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

    void (async () => {
      const letterColor = brass.clone().lerp(ink, 0.45);
      for (const { parent, name, maxWidth, y } of lettering) {
        const { texture, aspect } = await letteringTexture(name, letterColor);
        if (isDisposed) {
          texture.dispose();
          return;
        }
        track(texture);
        const width = Math.min(maxWidth, LETTERING_HEIGHT * aspect);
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

    // ---- Movement --------------------------------------------------------------------
    // Tap-to-walk's grid: which spots are clear of walls, stacks and furniture. Once.
    const walkGrid = buildWalkGrid(plan);
    let position: FloorPoint = libraryEntrance(plan, 0);
    let yaw = 0; // 0 looks north (-z)
    let pitch = 0;
    let path: FloorPoint[] = [];
    const keys = new Set<string>();

    goToRoomRef.current = (index: number) => {
      if (plan.rooms[index] === undefined) return;
      position = libraryEntrance(plan, index);
      yaw = 0;
      pitch = 0;
      path = [];
      container.focus({ preventScroll: true });
    };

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
    const observer = new ResizeObserver(() => {
      // A headset sets its own size; the renderer refuses a change while presenting.
      if (!renderer.xr.isPresenting) resize();
    });
    observer.observe(container);
    resize();

    // ---- In a headset (Go to VR) ---------------------------------------------------------
    //
    // The left thumbstick walks the way you look, the right one turns (Min, 2026-12-30:
    // thumbstick walking, not teleport). Each controller casts a ray; the trigger on a
    // card opens the headset's own book in front of you, on the book presses its buttons,
    // anywhere else closes it. Grabbing the headset's menu ends the session as usual.
    const raycaster = new Raycaster();
    const vrBook = track(createVrBook({ paper, raised, ink, brass }));
    // Always drawn over the room, so a shelf you stand close to never cuts into it.
    (vrBook.mesh.material as MeshBasicMaterial).depthTest = false;
    vrBook.mesh.renderOrder = 10;
    vrBook.mesh.visible = false;
    scene.add(vrBook.mesh);

    const head = new Vector3();
    const facing = new Vector3();
    const rayRotation = new Matrix4();
    const rayMaterial = track(new LineBasicMaterial({ color: brass }));
    const rayGeometry = track(new BufferGeometry().setFromPoints([new Vector3(0, 0, 0), new Vector3(0, 0, -1)]));
    const controllers = [0, 1].map((index) => {
      const controller = renderer.xr.getController(index);
      const ray = new Line(rayGeometry, rayMaterial);
      ray.scale.z = 5;
      controller.add(ray);
      controller.userData.ray = ray;
      rig.add(controller);
      return controller;
    });

    /** What a controller's ray meets first: the open book, a card, a shelf, a wall… */
    const xrHit = (controller: Object3D) => {
      rayRotation.identity().extractRotation(controller.matrixWorld);
      raycaster.ray.origin.setFromMatrixPosition(controller.matrixWorld);
      raycaster.ray.direction.set(0, 0, -1).applyMatrix4(rayRotation);
      const targets = vrBook.mesh.visible ? [vrBook.mesh, ...pickables] : pickables;
      return raycaster.intersectObjects(targets, false)[0];
    };

    /** Where you look, flat on the floor. */
    const lookDirection = () => {
      camera.getWorldDirection(facing);
      facing.y = 0;
      if (facing.lengthSq() < 1e-6) facing.set(0, 0, -1);
      return facing.normalize();
    };

    const closeVrBook = () => {
      vrBook.mesh.visible = false;
      vrDataRef.current.onVrVideoShown(undefined);
    };

    const openVrBook = (roomIndex: number, itemIndex: number) => {
      const room = rooms[roomIndex];
      const item = room?.items[itemIndex];
      if (item === undefined) return;
      const { videosById: byId, screenshots: shots, playPaths: paths } = vrDataRef.current;
      vrBook.show({
        room,
        item,
        pictureUrl: cardImageUrl(item),
        videos: item.videoIds.map((id) => byId.get(id)).filter((video): video is Video => video !== undefined),
        screenshots: shots,
        playPaths: paths,
      });
      // At arm's length in front of you, a little below the eyes, tilted up to them.
      camera.getWorldPosition(head);
      const ahead = lookDirection();
      const y = head.y - 0.2;
      vrBook.mesh.position.set(head.x + ahead.x * 0.85, y, head.z + ahead.z * 0.85);
      vrBook.mesh.lookAt(head.x, y, head.z);
      vrBook.mesh.rotateX(-0.15);
      vrBook.mesh.visible = true;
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
      await renderer.xr.getSession()?.end();
      handle.play();
    };

    const onXrSelect = (controller: Object3D) => {
      const hit = xrHit(controller);
      if (hit !== undefined && hit.object === vrBook.mesh && hit.uv !== undefined) {
        const action = vrBook.select(hit.uv);
        if (action.kind === "close") closeVrBook();
        else if (action.kind === "turned") vrDataRef.current.onVrVideoShown(action.videoId);
        else if (action.kind === "play") void playFromVr(action.videoId);
        return;
      }
      const pick = hit?.object.userData.pick as Pick | undefined;
      if (pick?.kind === "item") openVrBook(pick.roomIndex, pick.itemIndex);
      else if (vrBook.mesh.visible) closeVrBook();
    };
    const selectHandlers = controllers.map((controller) => {
      const handler = () => onXrSelect(controller);
      controller.addEventListener("select", handler);
      return { controller, handler };
    });

    /** Turns the visitor by `angle` about where their head is, not the rig's origin. */
    const turnAboutHead = (angle: number) => {
      const { x, z } = camera.position; // the head, in the rig's own space
      const turned = (a: number) => ({ x: x * Math.cos(a) + z * Math.sin(a), z: -x * Math.sin(a) + z * Math.cos(a) });
      const before = turned(yaw);
      const after = turned(yaw + angle);
      position = { x: position.x + before.x - after.x, z: position.z + before.z - after.z };
      yaw += angle;
    };

    /** The thumbsticks, read each frame while presenting. */
    const readThumbsticks = (session: XRSession, dt: number) => {
      const deadZone = (value: number) => (Math.abs(value) < 0.15 ? 0 : value);
      for (const source of session.inputSources) {
        const pad = source.gamepad;
        if (!pad) continue;
        const stickX = deadZone(pad.axes[2] ?? 0);
        const stickY = deadZone(pad.axes[3] ?? 0);
        if (source.handedness === "left" && (stickX !== 0 || stickY !== 0)) {
          const ahead = lookDirection();
          const step = WALK_SPEED * dt;
          // Stick up (negative y) walks forward; right of `ahead` is (-z, x).
          const dx = (ahead.x * -stickY - ahead.z * stickX) * step;
          const dz = (ahead.z * -stickY + ahead.x * stickX) * step;
          // The HEAD is what must stay out of the shelves, wherever it stands on the rig.
          camera.getWorldPosition(head);
          const from = { x: head.x, z: head.z };
          const moved = constrainLibraryMove(plan, from, { x: from.x + dx, z: from.z + dz });
          position = { x: position.x + moved.x - from.x, z: position.z + moved.z - from.z };
        } else if (source.handedness === "right" && stickX !== 0) {
          turnAboutHead(-stickX * TURN_SPEED * dt);
        }
      }
    };

    const onSessionEnd = () => {
      setIsInVr(false);
      closeVrBook();
    };
    enterVrRef.current = (session: XRSession) => {
      renderer.xr.setReferenceSpaceType("local-floor");
      session.addEventListener("end", onSessionEnd, { once: true });
      renderer.xr
        .setSession(session)
        .then(() => setIsInVr(true))
        .catch(() => void session.end().catch(() => undefined));
    };

    let last = performance.now();
    let hasDrawn = false;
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
          const to = {
            x: position.x + (-Math.sin(yaw) * forward + Math.cos(yaw) * strafe) * step,
            z: position.z + (-Math.cos(yaw) * forward - Math.sin(yaw) * strafe) * step,
          };
          position = constrainLibraryMove(plan, position, to);
        } else if (path.length > 0) {
          const target = path[0];
          const dx = target.x - position.x;
          const dz = target.z - position.z;
          const distance = Math.hypot(dx, dz);
          const step = PATH_SPEED * dt;
          if (distance <= step) {
            position = constrainLibraryMove(plan, position, target);
            path.shift();
          } else {
            const to = { x: position.x + (dx / distance) * step, z: position.z + (dz / distance) * step };
            const moved = constrainLibraryMove(plan, position, to);
            if (moved.x === position.x && moved.z === position.z) path = [];
            position = moved;
            const heading = Math.atan2(-dx, -dz);
            let turn = heading - yaw;
            turn = Math.atan2(Math.sin(turn), Math.cos(turn));
            yaw += turn * Math.min(1, dt * 4);
          }
        }
      }

      const session = renderer.xr.isPresenting ? renderer.xr.getSession() : null;
      if (session !== null) {
        // The book stays where it opened, so the sticks wait while it's up.
        if (!vrBook.mesh.visible) readThumbsticks(session, dt);
        for (const controller of controllers) {
          const hit = xrHit(controller);
          (controller.userData.ray as Line).scale.z = hit === undefined ? 5 : hit.distance;
        }
      }

      setRoom(libraryRoomIndexAt(plan, position));
      rig.position.set(position.x, 0, position.z);
      rig.rotation.y = yaw;
      if (session === null) {
        // On a screen the eye is at a fixed height on the rig; a headset places it itself.
        camera.position.set(0, EYE_HEIGHT, 0);
        camera.rotation.set(pitch, 0, 0);
      }
      renderer.render(scene, camera);
      if (!hasDrawn) {
        hasDrawn = true;
        setIsReady(true);
      }
    });

    // ---- Input -----------------------------------------------------------------------
    const canvas = renderer.domElement;
    let press: { x: number; y: number; dragged: boolean; id: number } | undefined;

    /** The first thing under the pointer: a bookcase or wall in front hides what's behind. */
    const pickAt = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const pointer = new Vector2(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(pointer, camera);
      const [hit] = raycaster.intersectObjects(pickables, false);
      return hit === undefined ? undefined : { hit, pick: hit.object.userData.pick as Pick | undefined };
    };

    const onPointerDown = (event: PointerEvent) => {
      press = { x: event.clientX, y: event.clientY, dragged: false, id: event.pointerId };
      canvas.setPointerCapture(event.pointerId);
      setHasInteracted(true);
    };
    const onPointerMove = (event: PointerEvent) => {
      if (press === undefined) {
        // Hovering with a mouse: a hand over a card says it opens.
        if (event.pointerType === "mouse" && !pausedRef.current) {
          canvas.style.cursor = pickAt(event)?.pick?.kind === "item" ? "pointer" : "";
        }
        return;
      }
      if (press.id !== event.pointerId) return;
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
      const found = pickAt(event);
      if (found === undefined || found.pick === undefined) return;
      if (found.pick.kind === "item") {
        path = [];
        openRef.current(found.pick.roomIndex, found.pick.itemIndex);
      } else if (found.pick.kind === "floor") {
        path = planLibraryWalk(plan, walkGrid, position, { x: found.hit.point.x, z: found.hit.point.z });
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      // While the book is open its own keys (scrolling its list) must work.
      if (pausedRef.current) return;
      const pressed = event.key.toLowerCase();
      if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(pressed)) {
        event.preventDefault();
        keys.add(pressed);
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
      goToRoomRef.current = () => undefined;
      enterVrRef.current = () => undefined;
      for (const { controller, handler } of selectHandlers) controller.removeEventListener("select", handler);
      // Leaving the screen mid-visit ends the headset session too.
      void renderer.xr.getSession()?.end().catch(() => undefined);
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
  }, [view, looks, cardImageUrl, vrPlayRef]);

  const room = view.rooms[roomIndex];
  const cardCount = room?.items.length ?? 0;

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      aria-label="Library walk-through. Drag to look around, click the floor to walk, click a card to open its book."
      className="relative h-[75vh] min-h-[420px] overflow-hidden rounded-lg border border-line bg-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass max-lg:h-[68vh]"
    >
      {/* The HUD: inside the canvas's box, absolutely placed, never `fixed`. */}
      <div className="pointer-events-none absolute left-3 top-3 z-10 rounded-md bg-paper/85 px-3 py-1.5 text-sm text-ink shadow-sm">
        <span className="font-display">{room?.name ?? ""}</span>
        <span className="ml-2 text-muted max-lg:block max-lg:ml-0 max-lg:text-xs">
          Room {roomIndex + 1} of {view.rooms.length} · {cardCount} {cardCount === 1 ? "shelf card" : "shelf cards"}
        </span>
      </div>
      <div className="absolute right-3 top-3 z-10 flex max-w-[55%] flex-wrap justify-end gap-1.5">
        {view.rooms.map((entry, index) => (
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
        {canVr && (
          <Button size="sm" variant="secondary" onClick={goToVr} disabled={isInVr} title="Walk the library in your VR headset">
            {isInVr ? "In VR" : "Go to VR"}
          </Button>
        )}
      </div>
      {isInVr && (
        <p
          role="status"
          className="pointer-events-none absolute inset-x-3 bottom-3 z-10 rounded-md bg-paper/90 px-3 py-1.5 text-center text-sm text-ink"
        >
          In the headset: left stick walks, right stick turns, trigger on a card opens its book. Take the headset off or
          use its menu to come back.
        </p>
      )}
      {!hasInteracted && (
        <p className="pointer-events-none absolute inset-x-3 bottom-3 z-10 rounded-md bg-paper/85 px-3 py-1.5 text-center text-xs text-muted">
          Drag to look around · click or tap the floor to walk · click a card to open its book
          <span className="max-lg:hidden"> · W A S D or the arrow keys move you</span>
        </p>
      )}
      {!isReady && (
        <div
          role="status"
          className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-paper text-sm text-muted"
        >
          <span aria-hidden="true" className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-brass" />
          Loading the library in 3D…
        </div>
      )}
      {children}
    </div>
  );
}
