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
//
// Graphics quality (2027-01-01, `@/lib/walkthrough-quality`): the module's saved level
// for a screen and for a headset picks what is drawn: pixel density, a soft reflection
// environment, a pool of warm lights under the current room's ceiling panels, and (for
// the room builder and the module) bump maps and picture spotlights. Entering or
// leaving a headset switches level; listeners registered with `onFeatures` follow.
// Lights are a FIXED pool moved from room to room, never added or removed while
// walking: a change in the number of lights recompiles every shader, which stutters.
// No shadow maps at any level: they roughly double a headset's frame time.
//
// Frame stats: F3, or `?stats` in the address, shows frame time, draw calls, triangles
// and memory in the box's corner, for measuring what a change costs. Not in a headset:
// the page isn't visible there.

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
  PMREMGenerator,
  PerspectiveCamera,
  PointLight,
  Raycaster,
  SRGBColorSpace,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Intersection,
  type Object3D,
  type Texture,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import {
  PANEL_LIGHT_POOL,
  SNAP_TURN_ANGLE,
  walkthroughFeatures,
  type WalkthroughFeatures,
  type WalkthroughQuality,
} from "@/lib/walkthrough-quality/types";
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
/** How quickly walking picks up and dies away: higher is snappier. */
const MOVE_EASE = 9;
/** A tap-to-walk slows over its last this-many metres. */
const ARRIVE_DISTANCE = 0.8;
/** Head-bob on a screen: metres of stride per bob, and how far the eye dips. Never in a headset. */
const BOB_STRIDE = 0.7;
const BOB_HEIGHT = 0.018;
/** A snap turn fires past this much stick, and re-arms below the lower figure. */
const SNAP_FIRE = 0.6;
const SNAP_REARM = 0.3;
/** The ceiling panels' lights: warm, and reaching about a room's width. */
const PANEL_LIGHT_COLOR = new Color(1, 0.93, 0.82);
const PANEL_LIGHT_INTENSITY = 5;
const PANEL_LIGHT_REACH = 7;
/** How strongly the reflection environment lights the room, against the fill it replaces. */
const ENVIRONMENT_INTENSITY = 0.3;
const FILL_INTENSITY = 2.2;
const FILL_WITH_ENVIRONMENT = 1.8;
const KEY_INTENSITY = 1.1;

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
  /** The module's saved graphics quality (Room settings). */
  quality: WalkthroughQuality;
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
  /** Puts the visitor at `point`, looking north, or toward `lookAt` when given. */
  goTo: (point: FloorPoint, lookAt?: FloorPoint) => void;
  /** Where the visitor looks, flat on the floor (a unit vector, reused). */
  lookDirection: () => Vector3;
  /** Draws into a headset session asked for inside a click (`WalkthroughBox`). */
  enterVr: (session: XRSession) => void;
  /** Ends the headset session, if one is open. */
  endVr: () => Promise<void>;
  /** What the current quality level draws: the screen's, or the headset's while in one. */
  features: () => WalkthroughFeatures;
  /** Calls `listener` now and whenever the level changes (entering or leaving a headset). */
  onFeatures: (listener: (features: WalkthroughFeatures) => void) => void;
  /**
   * A room's ceiling panels, where its lights hang, in world metres. Call once per room,
   * in room order (the first call is room 0): the engine's light pool moves to the room
   * the visitor is in.
   */
  addRoomLights: (points: readonly { x: number; y: number; z: number }[]) => void;
  /** Runs every frame, after moving and before drawing, with the seconds since the last. */
  onFrame: (listener: (dt: number) => void) => void;
  /**
   * Fades the room's light to `level` (1 as lit, 0 dark) over `seconds` (default 1.5):
   * the lights, the reflections and every material given to `dimMaterial`.
   */
  setLightLevel: (level: number, seconds?: number) => void;
  /**
   * A self-lit material (a `MeshBasicMaterial`: a light panel, a card, a sign) that should
   * dim with the room. Its colour as it is now is its full brightness.
   */
  dimMaterial: (material: { color: Color }) => void;
  /** Where the visitor stands, in world metres (their head, in a headset). */
  visitorPosition: () => FloorPoint;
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

  const screenFeatures = walkthroughFeatures(options.quality.screen);
  const headsetFeatures = walkthroughFeatures(options.quality.headset);
  let features = screenFeatures;

  const renderer = new WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, screenFeatures.maxPixelRatio));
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
  // phone and in a headset.
  const fill = new HemisphereLight(paper.clone().lerp(new Color(1, 1, 1), 0.5), theme.wood, FILL_INTENSITY);
  scene.add(fill);
  const key = new DirectionalLight(new Color(1, 0.97, 0.9), KEY_INTENSITY);
  key.position.set(-3, 8, 4);
  scene.add(key);

  // A soft studio environment (Standard and High): every surface picks up a little
  // reflected light, so the room reads less flat. Generated once, here, not downloaded.
  let environment: Texture | undefined;
  const environmentMap = () => {
    if (environment === undefined) {
      const pmrem = new PMREMGenerator(renderer);
      const studio = new RoomEnvironment();
      environment = track(pmrem.fromScene(studio, 0.04).texture);
      studio.dispose();
      pmrem.dispose();
    }
    return environment;
  };
  scene.environmentIntensity = ENVIRONMENT_INTENSITY;

  // ---- The light level (2027-01-01, Library View's projector) ----------------------
  // 1 is the room as lit; lower dims every light, the reflections and each self-lit
  // material registered with `dimMaterial` (light panels, lamp shades, cards, signs).
  // Only intensities and colours change, never the number of lights, so no shader is
  // recompiled. `setLightLevel` fades to a level over a few frames.
  let lightLevel = 1;
  let lightTarget = 1;
  let lightFadeSeconds = 1;
  const dimmed: { material: { color: Color }; base: Color }[] = [];
  const dimMaterial = (material: { color: Color }) => {
    dimmed.push({ material, base: material.color.clone() });
    material.color.multiplyScalar(lightLevel);
  };

  // The ceiling panels' lights: a fixed pool that moves to the visitor's room.
  const roomLights: { x: number; y: number; z: number }[][] = [];
  const panelLights = Array.from({ length: PANEL_LIGHT_POOL }, () => {
    const light = new PointLight(PANEL_LIGHT_COLOR, PANEL_LIGHT_INTENSITY, PANEL_LIGHT_REACH, 2);
    light.visible = false;
    scene.add(light);
    return light;
  });
  /** The room the panel lights are in, so a change of light level re-lights the same room. */
  let litRoom = 0;
  const placePanelLights = (roomIndex: number) => {
    litRoom = roomIndex;
    const points = roomLights[roomIndex] ?? [];
    panelLights.forEach((light, index) => {
      const point = points[index];
      // A room with fewer panels than the pool parks the rest, dark, where they are:
      // switching one off would change the light count and recompile every shader.
      light.intensity = point === undefined ? 0 : PANEL_LIGHT_INTENSITY * lightLevel;
      if (point !== undefined) light.position.set(point.x, point.y, point.z);
    });
  };

  const featureListeners: ((next: WalkthroughFeatures) => void)[] = [];
  const applyFeatures = (next: WalkthroughFeatures) => {
    features = next;
    scene.environment = next.reflections ? environmentMap() : null;
    fill.intensity = (next.reflections ? FILL_WITH_ENVIRONMENT : FILL_INTENSITY) * lightLevel;
    for (const light of panelLights) light.visible = next.panelLights;
    if (!renderer.xr.isPresenting) renderer.setPixelRatio(Math.min(window.devicePixelRatio, next.maxPixelRatio));
    for (const listener of featureListeners) listener(next);
  };
  const onFeatures = (listener: (next: WalkthroughFeatures) => void) => {
    featureListeners.push(listener);
    listener(features);
  };
  const frameListeners: ((dt: number) => void)[] = [];
  applyFeatures(screenFeatures);

  const applyLightLevel = () => {
    fill.intensity = (features.reflections ? FILL_WITH_ENVIRONMENT : FILL_INTENSITY) * lightLevel;
    key.intensity = KEY_INTENSITY * lightLevel;
    scene.environmentIntensity = ENVIRONMENT_INTENSITY * lightLevel;
    placePanelLights(litRoom);
    for (const { material, base } of dimmed) material.color.copy(base).multiplyScalar(lightLevel);
  };
  const setLightLevel = (level: number, seconds = 1.5) => {
    lightTarget = Math.min(1, Math.max(0, level));
    lightFadeSeconds = Math.max(0.01, seconds);
  };
  /** Steps the fade, once a frame. */
  const fadeLights = (dt: number) => {
    if (lightLevel === lightTarget) return;
    const step = dt / lightFadeSeconds;
    lightLevel = lightLevel < lightTarget ? Math.min(lightTarget, lightLevel + step) : Math.max(lightTarget, lightLevel - step);
    applyLightLevel();
  };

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
  // Walking eases in and out: the keys set where the velocity is heading, not the velocity.
  let velocity = { x: 0, z: 0 };
  // Head-bob on a screen: how far along a stride, and how much bob (eased with speed).
  let bobPhase = 0;
  let bobAmount = 0;
  // A snap turn fires once per push of the right stick.
  let isSnapArmed = true;

  const goTo = (point: FloorPoint, lookAt?: FloorPoint) => {
    position = point;
    // Yaw 0 looks north (-z); looking along (dx, dz) is atan2(-dx, -dz).
    yaw = lookAt === undefined ? 0 : Math.atan2(-(lookAt.x - point.x), -(lookAt.z - point.z));
    pitch = 0;
    path = [];
    velocity = { x: 0, z: 0 };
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
      } else if (source.handedness === "right") {
        if (options.quality.headsetTurn === "smooth") {
          if (stickX !== 0) turnAboutHead(-stickX * TURN_SPEED * dt);
        } else if (isSnapArmed && Math.abs(stickX) > SNAP_FIRE) {
          // Snap: one 30° step per push, which is far kinder to the stomach than a glide.
          turnAboutHead(-Math.sign(stickX) * SNAP_TURN_ANGLE);
          isSnapArmed = false;
        } else if (Math.abs(stickX) < SNAP_REARM) {
          isSnapArmed = true;
        }
      }
    }
  };

  const onSessionEnd = () => {
    applyFeatures(screenFeatures);
    options.onVrChange(false);
  };
  const enterVr = (session: XRSession) => {
    renderer.xr.setReferenceSpaceType("local-floor");
    // Only settable before the session starts.
    renderer.xr.setFramebufferScaleFactor(headsetFeatures.headsetResolution);
    session.addEventListener("end", onSessionEnd, { once: true });
    renderer.xr
      .setSession(session)
      .then(() => {
        velocity = { x: 0, z: 0 };
        // The level switch happens behind the headset's own fade-in, where a
        // one-off shader recompile can't be seen.
        applyFeatures(headsetFeatures);
        options.onVrChange(true);
      })
      .catch(() => void session.end().catch(() => undefined));
  };
  const endVr = async () => {
    await renderer.xr.getSession()?.end();
  };

  // ---- Every frame -----------------------------------------------------------------
  let last = performance.now();
  let hasDrawn = false;
  const stats = { frames: 0, frameMs: 0, workMs: 0, since: last };
  renderer.setAnimationLoop((now) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    stats.frames += 1;
    stats.frameMs += now - last;
    last = now;
    const workStart = performance.now();
    const before = position;

    if (!options.isPaused()) {
      let forward = 0;
      let strafe = 0;
      if (keys.has("w") || keys.has("arrowup")) forward += 1;
      if (keys.has("s") || keys.has("arrowdown")) forward -= 1;
      if (keys.has("d")) strafe += 1;
      if (keys.has("a")) strafe -= 1;
      if (keys.has("arrowleft")) yaw += TURN_SPEED * dt;
      if (keys.has("arrowright")) yaw -= TURN_SPEED * dt;

      // Looking along yaw: forward is (-sin, -cos); right is (cos, -sin). The keys set
      // the velocity walking heads for; it eases there, and back to rest when let go.
      const wanted = {
        x: (-Math.sin(yaw) * forward + Math.cos(yaw) * strafe) * WALK_SPEED,
        z: (-Math.cos(yaw) * forward - Math.sin(yaw) * strafe) * WALK_SPEED,
      };
      const ease = 1 - Math.exp(-MOVE_EASE * dt);
      velocity = { x: velocity.x + (wanted.x - velocity.x) * ease, z: velocity.z + (wanted.z - velocity.z) * ease };
      const isGliding = Math.hypot(velocity.x, velocity.z) > 0.02;

      if (forward !== 0 || strafe !== 0 || (path.length === 0 && isGliding)) {
        path = [];
        const to = { x: position.x + velocity.x * dt, z: position.z + velocity.z * dt };
        position = floor.constrainMove(position, to);
        // Stopped by a wall: don't keep pushing into it once the keys are let go.
        if (position.x === before.x && position.z === before.z) velocity = { x: 0, z: 0 };
      } else if (path.length > 0) {
        velocity = { x: 0, z: 0 };
        const target = path[0];
        const dx = target.x - position.x;
        const dz = target.z - position.z;
        const distance = Math.hypot(dx, dz);
        // Slows over the last stretch of the last leg, so a walk arrives rather than halts.
        const arriving = path.length === 1 ? Math.max(0.3, Math.min(1, distance / ARRIVE_DISTANCE)) : 1;
        const step = PATH_SPEED * arriving * dt;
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
      placePanelLights(room);
      options.onRoomChange(room);
    }
    rig.position.set(position.x, 0, position.z);
    rig.rotation.y = yaw;
    if (session === null) {
      // On a screen the eye is at a fixed height on the rig; a headset places it itself.
      // A gentle bob while walking, by distance walked, fading in and out with speed.
      const walked = Math.hypot(position.x - before.x, position.z - before.z);
      const speed = dt > 0 ? walked / dt : 0;
      bobAmount += ((speed > 0.3 ? 1 : 0) - bobAmount) * (1 - Math.exp(-6 * dt));
      bobPhase += (walked / BOB_STRIDE) * Math.PI;
      camera.position.set(0, EYE_HEIGHT - Math.abs(Math.sin(bobPhase)) * BOB_HEIGHT * bobAmount, 0);
      camera.rotation.set(pitch, 0, 0);
    }
    fadeLights(dt);
    for (const listener of frameListeners) listener(dt);
    renderer.render(scene, camera);
    if (!hasDrawn) {
      hasDrawn = true;
      options.onFirstFrame();
    }
    stats.workMs += performance.now() - workStart;
    if (now - stats.since >= 500) {
      showStats();
      stats.frames = 0;
      stats.frameMs = 0;
      stats.workMs = 0;
      stats.since = now;
    }
  });

  // ---- Frame stats (F3, or ?stats) ---------------------------------------------------
  // Frame time is the gap between frames (what the eye sees); "work" is this loop's own
  // share of it on the CPU, drawing calls included. The GPU's share isn't measured.
  let statsPanel: HTMLDivElement | undefined;
  const toggleStats = () => {
    if (statsPanel !== undefined) {
      statsPanel.remove();
      statsPanel = undefined;
      return;
    }
    statsPanel = document.createElement("div");
    statsPanel.setAttribute("aria-hidden", "true");
    statsPanel.className =
      "pointer-events-none absolute bottom-14 left-3 z-20 whitespace-pre rounded-md bg-paper/90 px-2 py-1 font-mono text-[11px] leading-snug text-ink shadow-sm";
    container.appendChild(statsPanel);
    showStats();
  };
  function showStats() {
    if (statsPanel === undefined || stats.frames === 0) return;
    const frame = stats.frameMs / stats.frames;
    const work = stats.workMs / stats.frames;
    const { render, memory } = renderer.info;
    const level = renderer.xr.isPresenting ? `${options.quality.headset} (headset)` : `${options.quality.screen} (screen)`;
    statsPanel.textContent = [
      `frame ${frame.toFixed(1)} ms · ${(1000 / frame).toFixed(0)} fps · work ${work.toFixed(1)} ms`,
      `draw calls ${render.calls} · triangles ${render.triangles.toLocaleString()}`,
      `textures ${memory.textures} · geometries ${memory.geometries} · shaders ${renderer.info.programs?.length ?? 0}`,
      `quality ${level} · pixel ratio ${renderer.getPixelRatio()}`,
    ].join("\n");
  }
  if (new URLSearchParams(window.location.search).has("stats")) toggleStats();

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
    if (event.key === "F3") {
      event.preventDefault();
      toggleStats();
      return;
    }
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
    statsPanel?.remove();
    renderer.dispose();
    canvas.remove();
  };

  const addRoomLights = (points: readonly { x: number; y: number; z: number }[]) => {
    roomLights.push(points.slice(0, PANEL_LIGHT_POOL));
    // The first room's lights are placed straight away, before the visitor "enters" it.
    if (roomLights.length === 1) placePanelLights(0);
  };

  const visitorPosition = (): FloorPoint => {
    if (!renderer.xr.isPresenting) return position;
    camera.getWorldPosition(head);
    return { x: head.x, z: head.z };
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
    features: () => features,
    onFeatures,
    addRoomLights,
    onFrame: (listener) => void frameListeners.push(listener),
    setLightLevel,
    dimMaterial,
    visitorPosition,
    dispose,
  };
}
