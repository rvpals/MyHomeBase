// The Walkthrough Engine: what runs a 3D walk-through room, with nothing in it. Shared by
// Picture Gallery → Exhibitions and Video Library → Library View (2026-12-31), which
// each build their own contents (frames, bookcases) into the scene it hands them.
//
// It owns the renderer, the scene's light and haze, the visitor (a rig on the floor
// carrying the camera), the theme colours, the disposables list, resizing, and every
// way of moving: W A S D and the arrow keys, drag to look, tap the floor to walk there,
// and in a headset the thumbsticks (left walks the way you look, right turns) with a
// ray from each controller. Where the visitor may stand and how a tap-to-walk routes are
// the module's floor plan's (`WalkthroughFloor`), from its own `src/lib/` — this file
// decides nothing about a room.
//
// A mesh is tappable once handed to `makePickable` with what it is. A `floor` walks
// there; a `wall` is in the way (it hides what's behind it); anything else is the
// module's, handed to `onPick`.
//
// Not a React component: plain three.js, run from inside a walk-through's effect and
// disposed from its cleanup. The box it draws into is `WalkthroughBox`.

import {
  BufferGeometry,
  Color,
  DirectionalLight,
  Fog,
  Group,
  HemisphereLight,
  Line,
  LineBasicMaterial,
  Matrix4,
  NeutralToneMapping,
  PerspectiveCamera,
  Raycaster,
  SRGBColorSpace,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Intersection,
  type Object3D,
} from "three";
import { themeColor } from "./walkthrough-surfaces";

export const EYE_HEIGHT = 1.6;
const WALK_SPEED = 2.6; // metres a second, keys and thumbstick
const PATH_SPEED = 3.2; // metres a second, tap-to-walk
const TURN_SPEED = 1.8; // radians a second, arrow keys and thumbstick
const DRAG_TURN = 0.005; // radians a pixel
const DRAG_THRESHOLD = 6; // pixels before a press counts as a drag, not a tap
const PITCH_LIMIT = 0.8;
const STICK_DEAD_ZONE = 0.15;
const MOVE_KEYS = ["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"];

/** A spot on the floor, in metres. */
export interface FloorPoint {
  x: number;
  z: number;
}

/** The module's floor plan, as the engine walks it. */
export interface WalkthroughFloor {
  /** Where the visit starts, looking north (-z). */
  start: FloorPoint;
  /** The room a point is in, or -1. */
  roomIndexAt: (point: FloorPoint) => number;
  /** As far toward `to` as the visitor may go from `from`. */
  constrainMove: (from: FloorPoint, to: FloorPoint) => FloorPoint;
  /** The waypoints of a tap-to-walk, or none when `to` can't be reached. */
  planWalk: (from: FloorPoint, to: FloorPoint) => FloorPoint[];
}

/** What every walk-through's picks include: the floor walks there, a wall is in the way. */
export type WalkPick = { kind: "floor" } | { kind: "wall" };

/** The active theme's colours, read once, and the two every room derives from them. */
export interface WalkthroughTheme {
  paper: Color;
  raised: Color;
  line: Color;
  ink: Color;
  brass: Color;
  /** Floor planks: the theme's brass, darkened. */
  wood: Color;
  /** Skirting and door frames: a darker wall tone. */
  trim: Color;
}

export interface WalkthroughOptions<P extends { kind: string }> {
  floor: WalkthroughFloor;
  /** True while something is open over the scene: keys and taps don't walk. */
  isPaused: () => boolean;
  /** The visitor walked into another room. */
  onRoomChange: (index: number) => void;
  /** The first drag, tap or key: the hint can go. */
  onInteract: () => void;
  /** The first frame is drawn: the loading cover can go. */
  onFirstFrame: () => void;
  /** A tap on something pickable that is neither floor nor wall. Any tap-to-walk stops. */
  onPick: (pick: P) => void;
  /** A headset session started (true) or ended (false). */
  onVrChange: (isInVr: boolean) => void;
  /** Headset extras, for a module that shows something of its own in VR. */
  vr?: {
    /** Objects a controller's ray can meet besides the pickables (an open panel). */
    extraTargets?: () => Object3D[];
    /** A trigger pull: what the ray met first, or undefined. */
    onSelect?: (hit: Intersection | undefined) => void;
    /** True while the sticks must wait (a panel that stays where it opened). */
    isStickLocked?: () => boolean;
  };
}

export interface Walkthrough<P extends { kind: string }> {
  renderer: WebGLRenderer;
  scene: Scene;
  camera: PerspectiveCamera;
  theme: WalkthroughTheme;
  /** Registers something to dispose when the walk-through closes; returns it. */
  track: <T extends { dispose: () => void }>(item: T) => T;
  /** True once closed: anything arriving after that is dropped. */
  isDisposed: () => boolean;
  /** Makes a mesh tappable, as `pick`. */
  makePickable: (object: Object3D, pick: P | WalkPick) => void;
  /** Puts the visitor at `point`, looking north. */
  goTo: (point: FloorPoint) => void;
  /** Where the visitor looks, flat on the floor (a unit vector, reused). */
  lookDirection: () => Vector3;
  /** Draws into a headset session asked for inside a click (`WalkthroughBox`). */
  enterVr: (session: XRSession) => void;
  /** Ends the headset session, if one is open. */
  endVr: () => Promise<void>;
  dispose: () => void;
}

/**
 * Starts a walk-through in `container`: appends its canvas, listens for input on it and
 * on the container (which should be focusable, for the keys), and draws every frame.
 */
export function createWalkthrough<P extends { kind: string }>(
  container: HTMLElement,
  options: WalkthroughOptions<P>,
): Walkthrough<P> {
  const { floor } = options;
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
  const theme: WalkthroughTheme = {
    paper,
    raised,
    line,
    ink,
    brass,
    wood: brass.clone().lerp(ink, 0.35),
    trim: raised.clone().lerp(ink, 0.12),
  };

  const renderer = new WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = SRGBColorSpace;
  // Gentle tone mapping keeps lit plaster from clipping to flat white.
  renderer.toneMapping = NeutralToneMapping;
  renderer.xr.enabled = true;
  container.appendChild(renderer.domElement);
  const canvas = renderer.domElement;
  canvas.style.touchAction = "none";
  canvas.style.display = "block";

  const scene = new Scene();
  const backdrop = paper.clone().multiplyScalar(0.8);
  scene.background = backdrop;
  // A faint haze toward the far rooms, for depth through the doorways.
  scene.fog = new Fog(backdrop, 14, 60);
  const camera = new PerspectiveCamera(70, 1, 0.05, 300);

  // Light: a soft sky/floor fill, and one key light from high on one side so each wall
  // takes a different shade, the way a real room does. No shadow maps: too costly on a
  // phone.
  scene.add(new HemisphereLight(paper.clone().lerp(new Color(1, 1, 1), 0.5), theme.wood, 2.2));
  const key = new DirectionalLight(new Color(1, 0.97, 0.9), 1.1);
  key.position.set(-3, 8, 4);
  scene.add(key);

  // The visitor: a rig on the floor that walks and turns, carrying the camera (and, in a
  // headset, the controllers). On a screen the camera sits at eye height on the rig; in
  // a headset the headset places it, standing on the real floor.
  const rig = new Group();
  rig.add(camera);
  scene.add(rig);

  const pickables: Object3D[] = [];
  const makePickable = (object: Object3D, pick: P | WalkPick) => {
    object.userData.pick = pick;
    pickables.push(object);
  };
  const isOwnPick = (pick: P | WalkPick | undefined): pick is P =>
    pick !== undefined && pick.kind !== "floor" && pick.kind !== "wall";

  // ---- Movement --------------------------------------------------------------------
  let position: FloorPoint = floor.start;
  let yaw = 0; // 0 looks north (-z)
  let pitch = 0;
  let path: FloorPoint[] = [];
  const keys = new Set<string>();
  let currentRoom = -1;

  const goTo = (point: FloorPoint) => {
    position = point;
    yaw = 0;
    pitch = 0;
    path = [];
    container.focus({ preventScroll: true });
  };

  const facing = new Vector3();
  const lookDirection = () => {
    camera.getWorldDirection(facing);
    facing.y = 0;
    if (facing.lengthSq() < 1e-6) facing.set(0, 0, -1);
    return facing.normalize();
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

  // ---- In a headset ----------------------------------------------------------------
  const raycaster = new Raycaster();
  const head = new Vector3();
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

  /** What a controller's ray meets first. */
  const xrHit = (controller: Object3D): Intersection | undefined => {
    rayRotation.identity().extractRotation(controller.matrixWorld);
    raycaster.ray.origin.setFromMatrixPosition(controller.matrixWorld);
    raycaster.ray.direction.set(0, 0, -1).applyMatrix4(rayRotation);
    const extra = options.vr?.extraTargets?.() ?? [];
    return raycaster.intersectObjects(extra.length > 0 ? [...extra, ...pickables] : pickables, false)[0];
  };

  const selectHandlers = controllers.map((controller) => {
    const handler = () => options.vr?.onSelect?.(xrHit(controller));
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
    const deadZone = (value: number) => (Math.abs(value) < STICK_DEAD_ZONE ? 0 : value);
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
        // The HEAD is what must stay out of the walls, wherever it stands on the rig.
        camera.getWorldPosition(head);
        const from = { x: head.x, z: head.z };
        const moved = floor.constrainMove(from, { x: from.x + dx, z: from.z + dz });
        position = { x: position.x + moved.x - from.x, z: position.z + moved.z - from.z };
      } else if (source.handedness === "right" && stickX !== 0) {
        turnAboutHead(-stickX * TURN_SPEED * dt);
      }
    }
  };

  const onSessionEnd = () => options.onVrChange(false);
  const enterVr = (session: XRSession) => {
    renderer.xr.setReferenceSpaceType("local-floor");
    session.addEventListener("end", onSessionEnd, { once: true });
    renderer.xr
      .setSession(session)
      .then(() => options.onVrChange(true))
      .catch(() => void session.end().catch(() => undefined));
  };
  const endVr = async () => {
    await renderer.xr.getSession()?.end();
  };

  // ---- Every frame -----------------------------------------------------------------
  let last = performance.now();
  let hasDrawn = false;
  renderer.setAnimationLoop((now) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;

    if (!options.isPaused()) {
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
        position = floor.constrainMove(position, to);
      } else if (path.length > 0) {
        const target = path[0];
        const dx = target.x - position.x;
        const dz = target.z - position.z;
        const distance = Math.hypot(dx, dz);
        const step = PATH_SPEED * dt;
        if (distance <= step) {
          position = floor.constrainMove(position, target);
          path.shift();
        } else {
          const to = { x: position.x + (dx / distance) * step, z: position.z + (dz / distance) * step };
          const moved = floor.constrainMove(position, to);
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

    const session = renderer.xr.isPresenting ? renderer.xr.getSession() : null;
    if (session !== null) {
      if (options.vr?.isStickLocked?.() !== true) readThumbsticks(session, dt);
      for (const controller of controllers) {
        const hit = xrHit(controller);
        (controller.userData.ray as Line).scale.z = hit === undefined ? 5 : hit.distance;
      }
    }

    const room = floor.roomIndexAt(position);
    if (room >= 0 && room !== currentRoom) {
      currentRoom = room;
      options.onRoomChange(room);
    }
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
      options.onFirstFrame();
    }
  });

  // ---- Input -----------------------------------------------------------------------
  let press: { x: number; y: number; dragged: boolean; id: number } | undefined;

  /** The FIRST thing under the pointer decides: a wall in front hides what's behind. */
  const pickAt = (event: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    const pointer = new Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    raycaster.setFromCamera(pointer, camera);
    const [hit] = raycaster.intersectObjects(pickables, false);
    return hit === undefined ? undefined : { hit, pick: hit.object.userData.pick as P | WalkPick | undefined };
  };

  const onPointerDown = (event: PointerEvent) => {
    press = { x: event.clientX, y: event.clientY, dragged: false, id: event.pointerId };
    canvas.setPointerCapture(event.pointerId);
    options.onInteract();
  };
  const onPointerMove = (event: PointerEvent) => {
    if (press === undefined) {
      // Hovering with a mouse: a hand over something that opens.
      if (event.pointerType === "mouse" && !options.isPaused()) {
        canvas.style.cursor = isOwnPick(pickAt(event)?.pick) ? "pointer" : "";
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
    if (!wasTap || options.isPaused()) return;
    const found = pickAt(event);
    if (found === undefined || found.pick === undefined) return;
    if (found.pick.kind === "floor") {
      path = floor.planWalk(position, { x: found.hit.point.x, z: found.hit.point.z });
    } else if (isOwnPick(found.pick)) {
      path = [];
      options.onPick(found.pick);
    }
  };
  const onKeyDown = (event: KeyboardEvent) => {
    // While something is open over the scene, its own keys must work.
    if (options.isPaused()) return;
    const pressed = event.key.toLowerCase();
    if (MOVE_KEYS.includes(pressed)) {
      event.preventDefault();
      keys.add(pressed);
      options.onInteract();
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

  const dispose = () => {
    isDisposed = true;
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

  return {
    renderer,
    scene,
    camera,
    theme,
    track,
    isDisposed: () => isDisposed,
    makePickable,
    goTo,
    lookDirection,
    enterVr,
    endVr,
    dispose,
  };
}
