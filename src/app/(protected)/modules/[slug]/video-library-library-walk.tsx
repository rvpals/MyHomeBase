"use client";

// Video Library → Library View's 3D building: three rooms of bookcases (Performers,
// Category, Video ID), each shelf holding portrait cards. Plain three.js, the way
// Picture Gallery's Exhibitions walk is drawn, and wearing the same surfaces
// (`@/components/walkthrough-surfaces`).
//
// It DECIDES nothing. What stands on which shelf and where every bookcase is come from
// `@/lib/video-library/library-view`; walking, doorways and tap-to-walk from
// `@/lib/exhibitions/layout`. This file builds meshes from that plan and turns pointer
// and key input into calls on it. A tapped card is handed up (`onOpenItem`); the book
// it opens is the parent's, drawn over this box as `children`.
//
// Loaded with `next/dynamic` and `ssr: false`, so three.js is fetched only on this screen.
//
// Narrow behaviour: the same component on a phone. Drag looks around, a tap on the floor
// walks there, a tap on a card opens it, and the room buttons jump between rooms; the
// keyboard is optional. The canvas sets `touch-action: none` so a drag turns the view
// instead of scrolling the page. Everything over the scene sits inside this box, never
// `fixed`, so nothing is added to the shell's floating layer.

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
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
  css,
  FLOOR_TILE,
  letteringTexture,
  plasterTexture,
  themeColor,
  WALL_FACING,
  woodTexture,
} from "@/components/walkthrough-surfaces";
import { constrainMove, planWalk, roomIndexAt } from "@/lib/exhibitions/layout";
import type { FloorPoint, Wall } from "@/lib/exhibitions/types";
import {
  BOOKCASE_COLUMNS,
  BOOKCASE_DEPTH,
  bookcaseItems,
  CARDS_PER_BOOKCASE,
  LIBRARY_VISITOR_RADIUS,
  type LibraryRoomKind,
  type LibraryShelfItem,
  type LibraryView,
} from "@/lib/video-library/library-view";

const EYE_HEIGHT = 1.6;
const WALK_SPEED = 2.6; // metres a second, keys
const PATH_SPEED = 3.2; // metres a second, tap-to-walk
const TURN_SPEED = 1.8; // radians a second, arrow keys
const DRAG_TURN = 0.005; // radians a pixel
const DRAG_THRESHOLD = 6; // pixels before a press counts as a drag, not a tap
const PITCH_LIMIT = 0.8;
const SKIRTING_HEIGHT = 0.12;
const JAMB = 0.1;
/** How far inside a room's entrance a jump (the room buttons) puts the visitor. */
const ENTRANCE_STEP = 1.5;

// ---- Bookcases ------------------------------------------------------------------------
//
// 1.7m wide (a picture slot is 2m, so neighbours keep a gap), 2.3m tall (under the 2.6m
// door head), four shelves of four cards. Cards are 30 × 40cm portraits leaning back a
// little, the way a framed photo stands on a shelf.

const CASE_WIDTH = 1.7;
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

export interface LibraryWalkProps {
  view: LibraryView;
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
}

export function LibraryWalk({ view, cardImageUrl, onOpenItem, isPaused, children }: LibraryWalkProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [roomIndex, setRoomIndex] = useState(0);
  const [hasInteracted, setHasInteracted] = useState(false);
  // The latest callback and pause flag, read by the long-lived scene without rebuilding it.
  const openRef = useRef(onOpenItem);
  const pausedRef = useRef(isPaused);
  /** Filled by the scene: puts the visitor just inside a room's entrance. */
  const goToRoomRef = useRef<(index: number) => void>(() => undefined);
  useEffect(() => {
    openRef.current = onOpenItem;
    pausedRef.current = isPaused;
  }, [onOpenItem, isPaused]);

  useEffect(() => {
    const container = containerRef.current;
    if (container === null) return;
    const { layout, rooms } = view;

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

    // ---- Shared materials -----------------------------------------------------------
    const pickables: Object3D[] = [];
    const woodMap = track(woodTexture(wood));
    const plasterMap = track(plasterTexture(raised));
    const trimMaterial = track(new MeshStandardMaterial({ color: trim, roughness: 0.6 }));
    const ceilingMaterial = track(new MeshStandardMaterial({ color: paper, roughness: 1 }));
    const ceilingLightMaterial = track(new MeshBasicMaterial({ color: new Color(1, 0.98, 0.93), toneMapped: false }));
    const caseMaterial = track(new MeshStandardMaterial({ color: caseWood, roughness: 0.55 }));
    const caseBackMaterial = track(new MeshStandardMaterial({ color: caseWood.clone().multiplyScalar(0.7), roughness: 0.8 }));
    const cardBackMaterial = track(new MeshStandardMaterial({ color: ink.clone().lerp(caseWood, 0.4), roughness: 0.4 }));

    const wallMaterial = (width: number): Material => {
      const map = track(plasterMap.clone());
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

    /** One wall, with a doorway cut in its middle when `hasDoor`. Local x runs along it. */
    const buildWall = (wall: Wall, size: number, centerZ: number, hasDoor: boolean) => {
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
        addWallPiece(group, size, height, 0, height / 2);
      } else {
        const door = layout.doorWidth;
        const side = (size - door) / 2;
        addWallPiece(group, side, height, -(door / 2 + side / 2), height / 2);
        addWallPiece(group, side, height, door / 2 + side / 2, height / 2);
        const lintel = height - layout.doorHeight;
        addWallPiece(group, door, lintel, 0, layout.doorHeight + lintel / 2);
      }
      scene.add(group);
      return group;
    };

    const buildDoorFrame = (parent: Object3D) => {
      const door = layout.doorWidth;
      const depth = 0.2;
      for (const sign of [-1, 1]) {
        addBox(parent, [JAMB, layout.doorHeight, depth], trimMaterial, [sign * (door / 2 + JAMB / 2), layout.doorHeight / 2, 0]);
      }
      addBox(parent, [door + JAMB * 2, JAMB, depth], trimMaterial, [0, layout.doorHeight + JAMB / 2, 0]);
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

    // Cards waiting for their picture, nearest room first (see `loadNext`).
    const pending: { roomIndex: number; url: string; item: LibraryShelfItem; kind: LibraryRoomKind; canvas: HTMLCanvasElement; texture: CanvasTexture }[] = [];

    const LETTERING_HEIGHT = 0.42;
    const letteringY = layout.doorHeight + JAMB + (layout.wallHeight - layout.doorHeight - JAMB) / 2;
    const lettering: { parent: Object3D; name: string; maxWidth: number }[] = [];
    const innerWidth = CASE_WIDTH - SIDE * 2;
    const columnWidth = innerWidth / BOOKCASE_COLUMNS;

    layout.rooms.forEach((placed, index) => {
      const { size, hasEntrance, hasExit } = placed.layout;
      const room = rooms[index];

      const floorMap = track(woodMap.clone());
      floorMap.repeat.set(size / FLOOR_TILE, size / FLOOR_TILE);
      floorMap.needsUpdate = true;
      const floor = new Mesh(track(new PlaneGeometry(size, size)), track(new MeshStandardMaterial({ map: floorMap, roughness: 0.55 })));
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(0, 0, placed.centerZ);
      floor.userData.pick = { kind: "floor" } satisfies Pick;
      scene.add(floor);
      pickables.push(floor);

      const ceiling = new Mesh(track(new PlaneGeometry(size, size)), ceilingMaterial);
      ceiling.rotation.x = Math.PI / 2;
      ceiling.position.set(0, layout.wallHeight, placed.centerZ);
      scene.add(ceiling);
      const panel = new Mesh(track(new PlaneGeometry(0.7, size * 0.55)), ceilingLightMaterial);
      panel.rotation.x = Math.PI / 2;
      panel.position.set(0, layout.wallHeight - 0.005, placed.centerZ);
      scene.add(panel);

      buildWall("w", size, placed.centerZ, false);
      buildWall("e", size, placed.centerZ, false);
      const south = buildWall("s", size, placed.centerZ, hasEntrance);
      const north = buildWall("n", size, placed.centerZ, hasExit);
      if (hasExit) buildDoorFrame(north);

      // Each room's name over the doorway into it, on the side you approach from; the
      // first room's on its entrance wall, behind where the visit starts.
      if (index === 0) lettering.push({ parent: south, name: placed.name, maxWidth: size - 1 });
      const next = layout.rooms[index + 1];
      if (next !== undefined) {
        lettering.push({ parent: north, name: next.name, maxWidth: Math.min(size, next.layout.size) - 1 });
      }

      placed.layout.placements.forEach((placement, placementIndex) => {
        const bookcase = new Group();
        bookcase.position.set(placement.x, 0, placed.centerZ + placement.z);
        bookcase.rotation.y = placement.rotationY;
        buildBookcase(bookcase);

        bookcaseItems(room, placementIndex).forEach((item, slot) => {
          const itemIndex = placementIndex * CARDS_PER_BOOKCASE + slot;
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
      for (const { parent, name, maxWidth } of lettering) {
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
          letteringY,
        );
        word.position.z = 0.005;
      }
    })();

    // ---- Movement --------------------------------------------------------------------
    const entranceOf = (index: number): FloorPoint => {
      const placed = layout.rooms[index];
      return { x: 0, z: placed.centerZ + placed.layout.size / 2 - ENTRANCE_STEP };
    };
    let position: FloorPoint = entranceOf(0);
    let yaw = 0; // 0 looks north (-z)
    let pitch = 0;
    let path: FloorPoint[] = [];
    const keys = new Set<string>();

    goToRoomRef.current = (index: number) => {
      if (layout.rooms[index] === undefined) return;
      position = entranceOf(index);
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
          const to = {
            x: position.x + (-Math.sin(yaw) * forward + Math.cos(yaw) * strafe) * step,
            z: position.z + (-Math.cos(yaw) * forward - Math.sin(yaw) * strafe) * step,
          };
          position = constrainMove(layout, position, to, LIBRARY_VISITOR_RADIUS);
        } else if (path.length > 0) {
          const target = path[0];
          const dx = target.x - position.x;
          const dz = target.z - position.z;
          const distance = Math.hypot(dx, dz);
          const step = PATH_SPEED * dt;
          if (distance <= step) {
            position = constrainMove(layout, position, target, LIBRARY_VISITOR_RADIUS);
            path.shift();
          } else {
            const to = { x: position.x + (dx / distance) * step, z: position.z + (dz / distance) * step };
            const moved = constrainMove(layout, position, to, LIBRARY_VISITOR_RADIUS);
            if (moved.x === position.x && moved.z === position.z) path = [];
            position = moved;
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
        path = planWalk(layout, position, { x: found.hit.point.x, z: found.hit.point.z }, LIBRARY_VISITOR_RADIUS);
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
  }, [view, cardImageUrl]);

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
      </div>
      {!hasInteracted && (
        <p className="pointer-events-none absolute inset-x-3 bottom-3 z-10 rounded-md bg-paper/85 px-3 py-1.5 text-center text-xs text-muted">
          Drag to look around · click or tap the floor to walk · click a card to open its book
          <span className="max-lg:hidden"> · W A S D or the arrow keys move you</span>
        </p>
      )}
      {children}
    </div>
  );
}
