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
  CanvasTexture,
  Color,
  DoubleSide,
  FrontSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Raycaster,
  SRGBColorSpace,
  Scene,
  TextureLoader,
  Vector2,
  WebGLRenderer,
  type Material,
  type Object3D,
  type Texture,
} from "three";
import { Button } from "@/components/button";
import {
  constrainMove,
  planWalk,
  roomIndexAt,
  startPoint,
} from "@/lib/exhibitions/layout";
import type { ExhibitionLayout, FloorPoint, Wall } from "@/lib/exhibitions/types";

const EYE_HEIGHT = 1.6;
const WALK_SPEED = 2.6; // metres a second, keys
const PATH_SPEED = 3.2; // metres a second, tap-to-walk
const TURN_SPEED = 1.8; // radians a second, arrow keys
const DRAG_TURN = 0.005; // radians a pixel
const DRAG_THRESHOLD = 6; // pixels before a press counts as a drag, not a tap
const PITCH_LIMIT = 0.7;
const FRAME_BORDER = 0.06;

/** What a picked mesh is, read back off `userData` by the raycaster. */
type Pick =
  | { kind: "floor" }
  | { kind: "wall" }
  | { kind: "picture"; roomIndex: number; placementIndex: number };

/**
 * A theme colour, read from the page so the gallery wears the active theme.
 *
 * Resolved through a 2D canvas, which normalises any CSS colour (including `oklch()`,
 * which three.js can't parse) to `#rrggbb` or `rgba()`. Falls back when the variable is
 * missing, so a theme without it still draws.
 */
function themeColor(variable: string, fallback: string): Color {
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

/** A flat label texture, for the room names above the doorways. */
function labelTexture(text: string, ink: Color, background: Color): { texture: Texture; aspect: number } {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d")!;
  const fontSize = 64;
  context.font = `600 ${fontSize}px sans-serif`;
  const width = Math.min(2048, Math.ceil(context.measureText(text).width) + fontSize);
  canvas.width = width;
  canvas.height = Math.round(fontSize * 1.6);
  context.fillStyle = `#${background.getHexString()}`;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.font = `600 ${fontSize}px sans-serif`;
  context.fillStyle = `#${ink.getHexString()}`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(text, canvas.width / 2, canvas.height / 2, canvas.width - fontSize / 2);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return { texture, aspect: canvas.width / canvas.height };
}

/** Which way a wall faces into its room, as a turn about y (a plane faces +z). */
const WALL_FACING: Record<Wall, number> = { n: 0, s: Math.PI, w: Math.PI / 2, e: -Math.PI / 2 };

/** Slightly different shades per wall, so corners read without any lighting. */
const WALL_SHADE: Record<Wall, number> = { n: 1, e: 0.93, w: 0.93, s: 0.87 };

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

    const renderer = new WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = SRGBColorSpace;
    container.appendChild(renderer.domElement);
    renderer.domElement.style.touchAction = "none";
    renderer.domElement.style.display = "block";

    const scene = new Scene();
    scene.background = paper.clone().multiplyScalar(0.9);
    const camera = new PerspectiveCamera(70, 1, 0.05, 300);

    // ---- Build the rooms ---------------------------------------------------------
    const pickables: Object3D[] = [];
    const floorMaterial = track(new MeshBasicMaterial({ color: line.clone().multiplyScalar(0.85) }));
    const wallMaterials = new Map<Wall, Material>();
    for (const wall of ["n", "e", "s", "w"] as const) {
      wallMaterials.set(
        wall,
        track(new MeshBasicMaterial({ color: raised.clone().multiplyScalar(WALL_SHADE[wall]), side: FrontSide })),
      );
    }
    const frameMaterial = track(new MeshBasicMaterial({ color: ink }));
    const placeholderMaterial = track(new MeshBasicMaterial({ color: line }));

    const addPlane = (
      parent: Object3D,
      width: number,
      height: number,
      material: Material,
      x: number,
      y: number,
      pick: Pick,
    ): Mesh => {
      const mesh = new Mesh(track(new PlaneGeometry(width, height)), material);
      mesh.position.set(x, y, 0);
      mesh.userData.pick = pick;
      parent.add(mesh);
      pickables.push(mesh);
      return mesh;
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
      const material = wallMaterials.get(wall)!;
      const height = layout.wallHeight;
      if (!hasDoor) {
        addPlane(group, size, height, material, 0, height / 2, { kind: "wall" });
      } else {
        const door = layout.doorWidth;
        const side = (size - door) / 2;
        addPlane(group, side, height, material, -(door / 2 + side / 2), height / 2, { kind: "wall" });
        addPlane(group, side, height, material, door / 2 + side / 2, height / 2, { kind: "wall" });
        const lintel = height - layout.doorHeight;
        addPlane(group, door, lintel, material, 0, layout.doorHeight + lintel / 2, { kind: "wall" });
      }
      scene.add(group);
      return group;
    };

    // Pictures waiting for their texture, nearest room first (see `loadNext`).
    const pending: { roomIndex: number; path: string; mesh: Mesh }[] = [];

    layout.rooms.forEach((room, index) => {
      const { size, hasEntrance, hasExit } = room.layout;
      const floor = new Mesh(track(new PlaneGeometry(size, size)), floorMaterial);
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(0, 0, room.centerZ);
      floor.userData.pick = { kind: "floor" } satisfies Pick;
      scene.add(floor);
      pickables.push(floor);

      buildWall("w", size, room.centerZ, false);
      buildWall("e", size, room.centerZ, false);
      buildWall("s", size, room.centerZ, hasEntrance);
      const north = buildWall("n", size, room.centerZ, hasExit);

      // The NEXT room's name above this room's exit, facing the visitor walking up to it.
      const next = layout.rooms[index + 1];
      if (next !== undefined) {
        const { texture, aspect } = labelTexture(next.name, ink, brass.clone().lerp(raised, 0.6));
        track(texture);
        const labelHeight = 0.32;
        const labelWidth = Math.min(size - 0.4, labelHeight * aspect);
        const label = new Mesh(
          track(new PlaneGeometry(labelWidth, labelHeight)),
          track(new MeshBasicMaterial({ map: texture })),
        );
        label.position.set(0, layout.doorHeight + 0.3, 0.01);
        north.add(label);
      }

      room.layout.placements.forEach((placement, placementIndex) => {
        const frame = new Group();
        frame.position.set(placement.x, layout.pictureCenterY, room.centerZ + placement.z);
        frame.rotation.y = placement.rotationY;
        const pick: Pick = { kind: "picture", roomIndex: index, placementIndex };
        // A placeholder 4:3 until the thumbnail arrives and sets the real shape.
        const width = layout.pictureMaxWidth;
        const height = Math.min(layout.pictureMaxHeight, width * 0.75);
        const back = addPlane(frame, width + FRAME_BORDER * 2, height + FRAME_BORDER * 2, frameMaterial, 0, 0, pick);
        back.position.z = 0.005;
        const picture = addPlane(frame, width, height, placeholderMaterial, 0, 0, pick);
        picture.position.z = 0.01;
        picture.userData.back = back;
        scene.add(frame);
        pending.push({ roomIndex: index, path: placement.relativePath, mesh: picture });
      });
    });

    // ---- Textures: a few at a time, nearest room first ------------------------------
    const loader = new TextureLoader();
    let isDisposed = false;
    let inFlight = 0;
    let currentRoom = 0;
    const MAX_IN_FLIGHT = 4;

    const fitPicture = (mesh: Mesh, texture: Texture) => {
      const image = texture.image as { width: number; height: number };
      const aspect = image.width > 0 && image.height > 0 ? image.width / image.height : 4 / 3;
      let width = layout.pictureMaxWidth;
      let height = width / aspect;
      if (height > layout.pictureMaxHeight) {
        height = layout.pictureMaxHeight;
        width = height * aspect;
      }
      mesh.scale.set(width / layout.pictureMaxWidth, height / (mesh.geometry as PlaneGeometry).parameters.height, 1);
      const back = mesh.userData.back as Mesh;
      const backGeometry = back.geometry as PlaneGeometry;
      back.scale.set(
        (width + FRAME_BORDER * 2) / backGeometry.parameters.width,
        (height + FRAME_BORDER * 2) / backGeometry.parameters.height,
        1,
      );
    };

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
            job.mesh.material = track(new MeshBasicMaterial({ map: texture, side: DoubleSide }));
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
