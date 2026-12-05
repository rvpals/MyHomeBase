"use client";

// Plays an equirectangular VR video (180° or 360°, mono or stereo) on a sphere, either
// inside a WebXR headset session or full-window with drag/tilt to look around -- or,
// with `layout="flat"`, a regular video as itself in the window.
//
// Screens use `VideoPlayer` (video-player.tsx), which wraps this; render this directly
// only when the click handling has to be the caller's own.
//
// TWO THINGS MUST HAPPEN INSIDE THE CLICK, which is why `beginVrPlayback` exists apart
// from the component: `navigator.xr.requestSession()` and `video.play()` (with sound)
// both need the user's gesture, and a React render or an `await` can spend it. The
// caller's click handler calls `beginVrPlayback`, then renders `<VrVideoPlayer>` with
// what it returned.
//
// Pure presentation over browser APIs: it decides nothing about which file or format;
// those arrive as props. `readVrBrowserCapabilities` gathers what the browser says
// about itself; judging those facts is `judgeVrPlayback` in src/lib/code-test.

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import {
  Euler,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Quaternion,
  SRGBColorSpace,
  Scene,
  SphereGeometry,
  Vector3,
  VideoTexture,
  WebGLRenderer,
} from "three";
import { Button } from "@/components/button";

export type VrStereoLayout = "mono" | "top-bottom" | "side-by-side";

/** How to show the frame: as itself (`flat`), or on a sphere. */
export type VrVideoLayout = "flat" | { fieldOfView: 180 | 360; stereo: VrStereoLayout };

/** What `beginVrPlayback` started, to hand to the player. */
export interface VrPlaybackStart {
  video: HTMLVideoElement;
  /** Resolves to the headset session; absent when no immersive session was asked for. */
  session?: Promise<XRSession>;
  /** Rejects when the browser refused autoplay; the player then shows a Play button. */
  play: Promise<void>;
  startedAt: number;
}

export interface VrPlaybackEvent {
  /** Milliseconds since the click. */
  at: number;
  status: "info" | "warn" | "fail";
  text: string;
}

export interface VrPlaybackSummary {
  mode: "headset" | "window";
  /** Click to first frame, or undefined when it never played. */
  timeToFirstFrameMs?: number;
  framesShown?: number;
  framesDropped?: number;
  bufferingCount: number;
  watchedSeconds: number;
}

/**
 * Call from the click handler, synchronously, before anything is awaited. Starts the
 * video and, when `immersive` is true and the browser has WebXR, asks for the headset.
 * `lookAround` (default on) asks iOS for motion access instead, for tilt-to-look; pass
 * false for a flat video, which has nothing to look around.
 */
export function beginVrPlayback(src: string, immersive: boolean, lookAround = true): VrPlaybackStart {
  const startedAt = performance.now();
  const video = document.createElement("video");
  video.src = src;
  video.preload = "auto";
  video.playsInline = true;
  video.setAttribute("playsinline", "");
  const play = video.play();
  // Handled by the player; this keeps an early rejection from being "unhandled".
  play.catch(() => undefined);

  let session: Promise<XRSession> | undefined;
  if (immersive && navigator.xr !== undefined) {
    session = navigator.xr.requestSession("immersive-vr", { optionalFeatures: ["local-floor"] });
    session.catch(() => undefined);
  } else if (lookAround && typeof DeviceOrientationEvent !== "undefined") {
    // iOS asks for motion access, and only from inside a gesture.
    const orientation = DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> };
    orientation.requestPermission?.().catch(() => undefined);
  }
  return { video, session, play, startedAt };
}

/** What the browser says about itself, for the pre-flight checks. */
export async function readVrBrowserCapabilities(video: {
  codecString?: string;
  width: number;
  height: number;
  frameRate?: number;
  bitrateMbps?: number;
}) {
  const contentType = video.codecString ? `video/mp4; codecs="${video.codecString}"` : "video/mp4";
  const probe = document.createElement("video");
  const canPlayType = probe.canPlayType(contentType) as "" | "maybe" | "probably";

  let decoding: { supported: boolean; smooth: boolean; powerEfficient: boolean } | undefined;
  if (video.codecString && navigator.mediaCapabilities?.decodingInfo) {
    try {
      const info = await navigator.mediaCapabilities.decodingInfo({
        type: "file",
        video: {
          contentType,
          width: video.width,
          height: video.height,
          framerate: video.frameRate ?? 30,
          bitrate: Math.round((video.bitrateMbps ?? 40) * 1_000_000),
        },
      });
      decoding = { supported: info.supported, smooth: info.smooth, powerEfficient: info.powerEfficient };
    } catch {
      decoding = undefined;
    }
  }

  let maxTextureSize: number | undefined;
  try {
    const gl = document.createElement("canvas").getContext("webgl2") ?? document.createElement("canvas").getContext("webgl");
    if (gl) {
      maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
  } catch {
    maxTextureSize = undefined;
  }

  let isImmersiveVrSupported: boolean | undefined;
  if (navigator.xr !== undefined) {
    try {
      isImmersiveVrSupported = await navigator.xr.isSessionSupported("immersive-vr");
    } catch {
      isImmersiveVrSupported = false;
    }
  }

  return { isSecureContext: window.isSecureContext, isImmersiveVrSupported, canPlayType, decoding, maxTextureSize };
}

export interface VrVideoPlayerProps {
  /** What `beginVrPlayback` returned in the click handler. Read once, at mount. */
  start: VrPlaybackStart;
  /** A regular video in the window, or a VR frame mapped onto a sphere. */
  layout: VrVideoLayout;
  /** A line for the caller's log: loaded, playing, buffering, an error. */
  onEvent?: (event: VrPlaybackEvent) => void;
  /** The viewer left (Exit, Escape, the headset's own exit). Stop rendering the player. */
  onExit: (summary: VrPlaybackSummary) => void;
  className?: string;
}

const SPHERE_RADIUS = 500;
const DRAG_RADIANS_PER_PIXEL = 0.005;
const MAX_PITCH = (85 * Math.PI) / 180;

interface Engine {
  dispose: () => void;
  /** Ends the session and stops the video: the real goodbye. */
  stop: () => VrPlaybackSummary;
  setLook: (yaw: number, pitch: number) => void;
  zoom: (deltaFov: number) => void;
  resize: (width: number, height: number) => void;
}

export function VrVideoPlayer({ start, layout, onEvent, onExit, className = "" }: VrVideoPlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<Engine | undefined>(undefined);
  const teardownRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lookRef = useRef({ yaw: 0, pitch: 0, dragging: false, lastX: 0, lastY: 0 });
  const callbacksRef = useRef({ onEvent, onExit });
  const [mode, setMode] = useState<"starting" | "headset" | "window">(start.session ? "starting" : "window");
  const [isPaused, setIsPaused] = useState(false);
  const [needsTap, setNeedsTap] = useState(false);
  const [time, setTime] = useState({ current: 0, duration: 0 });

  useEffect(() => {
    callbacksRef.current = { onEvent, onExit };
  });

  useEffect(() => {
    // Strict mode unmounts and remounts once in dev: a pending teardown from that first
    // cleanup is cancelled here, and the engine (same DOM, same video) is kept.
    clearTimeout(teardownRef.current);
    const container = containerRef.current;
    if (container === null) return;
    engineRef.current ??= createEngine(container, start, layout, {
      emit: (status, text) => callbacksRef.current.onEvent?.({ at: Math.round(performance.now() - start.startedAt), status, text }),
      onMode: setMode,
      onPaused: setIsPaused,
      onNeedsTap: setNeedsTap,
      onTime: setTime,
      onSessionEnded: () => exit(),
    });
    const engine = engineRef.current;

    const observer = new ResizeObserver(() => engine.resize(container.clientWidth, container.clientHeight));
    observer.observe(container);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") exit();
      if (event.key === " ") {
        event.preventDefault();
        togglePause();
      }
    };
    window.addEventListener("keydown", onKey);

    return () => {
      observer.disconnect();
      window.removeEventListener("keydown", onKey);
      teardownRef.current = setTimeout(() => {
        engineRef.current?.stop();
        engineRef.current?.dispose();
        engineRef.current = undefined;
      }, 0);
    };
    // Mount-only by design: `start` is a one-shot hand-over from the click.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function exit() {
    const engine = engineRef.current;
    if (engine === undefined) return;
    engineRef.current = undefined;
    const summary = engine.stop();
    engine.dispose();
    callbacksRef.current.onExit(summary);
  }

  function togglePause() {
    const video = start.video;
    if (video.paused) void video.play().catch(() => setNeedsTap(true));
    else video.pause();
  }

  function onPointerDown(event: ReactPointerEvent) {
    const look = lookRef.current;
    look.dragging = true;
    look.lastX = event.clientX;
    look.lastY = event.clientY;
    (event.target as Element).setPointerCapture?.(event.pointerId);
  }

  function onPointerMove(event: ReactPointerEvent) {
    const look = lookRef.current;
    if (!look.dragging) return;
    // Grab-the-sphere: dragging right turns the view left.
    look.yaw += (event.clientX - look.lastX) * DRAG_RADIANS_PER_PIXEL;
    look.pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, look.pitch + (event.clientY - look.lastY) * DRAG_RADIANS_PER_PIXEL));
    look.lastX = event.clientX;
    look.lastY = event.clientY;
    engineRef.current?.setLook(look.yaw, look.pitch);
  }

  function onPointerUp() {
    lookRef.current.dragging = false;
  }

  return (
    <div className={`fixed inset-0 z-[100] bg-black text-white ${className}`} role="dialog" aria-label="Video player">
      <div
        ref={containerRef}
        className="absolute inset-0 touch-none select-none"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={(event) => engineRef.current?.zoom(event.deltaY > 0 ? 5 : -5)}
      />

      {/* Top bar: always reachable, even mid-drag. Safe-area padding for notched phones. */}
      <div className="absolute inset-x-0 top-0 flex items-center gap-3 bg-black/50 px-4 py-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <span className="min-w-0 flex-1 truncate text-sm">
          {mode === "starting"
            ? "Starting the headset session…"
            : mode === "headset"
              ? "Playing in the headset. Use its exit button, or Exit here."
              : layout === "flat"
                ? "Space to pause · Escape to exit"
                : "Drag to look around · scroll to zoom · Space to pause"}
        </span>
        <Button size="sm" variant="secondary" onClick={exit}>
          Exit
        </Button>
      </div>

      {needsTap && (
        <div className="absolute inset-0 flex items-center justify-center">
          <Button
            onClick={() => {
              setNeedsTap(false);
              void start.video.play().catch(() => setNeedsTap(true));
            }}
          >
            Tap to play
          </Button>
        </div>
      )}

      {mode === "window" && (
        <div className="absolute inset-x-0 bottom-0 flex items-center gap-3 bg-black/50 px-4 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          <Button size="sm" variant="secondary" onClick={togglePause}>
            {isPaused ? "Play" : "Pause"}
          </Button>
          <input
            type="range"
            aria-label="Position"
            min={0}
            max={Math.max(1, time.duration)}
            step={0.1}
            value={time.current}
            onChange={(event) => {
              start.video.currentTime = Number(event.target.value);
            }}
            className="min-w-0 flex-1 accent-white"
          />
          <span className="shrink-0 font-mono text-xs tabular-nums">
            {clock(time.current)} / {clock(time.duration)}
          </span>
        </div>
      )}
    </div>
  );
}

interface EngineHooks {
  emit: (status: VrPlaybackEvent["status"], text: string) => void;
  onMode: (mode: "headset" | "window") => void;
  onPaused: (paused: boolean) => void;
  onNeedsTap: (needs: boolean) => void;
  onTime: (time: { current: number; duration: number }) => void;
  onSessionEnded: () => void;
}

/**
 * A regular video: the element itself, letterboxed in the window. No WebGL, no session
 * -- the same event log and summary as the sphere, so callers can't tell the difference.
 */
function createFlatEngine(container: HTMLDivElement, start: VrPlaybackStart, hooks: EngineHooks): Engine {
  const { video } = start;
  video.className = "absolute inset-0 h-full w-full object-contain";
  container.appendChild(video);
  const watch = watchVideo(start, hooks, () => "window");
  return {
    setLook() {},
    zoom() {},
    resize() {},
    stop() {
      const summary = watch.summary();
      watch.release();
      return summary;
    },
    dispose() {
      video.remove();
    },
  };
}

/**
 * The video's events, for the log that answers "did it play, and how well?", plus the
 * play/pause/time state the controls show. Shared by the sphere and the flat engine.
 */
function watchVideo(start: VrPlaybackStart, hooks: EngineHooks, currentMode: () => "headset" | "window") {
  const { video } = start;
  let firstFrameAt: number | undefined;
  let bufferingCount = 0;

  const listeners: [string, () => void][] = [
    ["loadedmetadata", () => hooks.emit("info", `Metadata loaded: ${video.videoWidth}×${video.videoHeight}, ${clock(video.duration)}.`)],
    ["canplay", () => hooks.emit("info", "Enough is buffered to start.")],
    [
      "playing",
      () => {
        hooks.onPaused(false);
        hooks.onNeedsTap(false);
        if (firstFrameAt === undefined) {
          firstFrameAt = performance.now();
          hooks.emit("info", `Playing: first frame ${Math.round(firstFrameAt - start.startedAt)} ms after the click.`);
        }
      },
    ],
    ["pause", () => hooks.onPaused(true)],
    [
      "timeupdate",
      () => hooks.onTime({ current: video.currentTime, duration: Number.isFinite(video.duration) ? video.duration : 0 }),
    ],
    [
      "waiting",
      () => {
        if (firstFrameAt === undefined) return;
        bufferingCount += 1;
        hooks.emit("warn", `Buffering (${bufferingCount}) at ${clock(video.currentTime)}.`);
      },
    ],
    ["stalled", () => hooks.emit("warn", "The download stalled: no data arriving from the server.")],
    [
      "error",
      () => {
        const error = video.error;
        const kinds = ["", "aborted", "network error", "decode error", "format or codec not supported"];
        hooks.emit("fail", `Video error ${error?.code ?? "?"} (${kinds[error?.code ?? 0] ?? "unknown"}): ${error?.message || "no detail from the browser"}.`);
      },
    ],
    ["ended", () => hooks.emit("info", "Reached the end.")],
  ];
  for (const [name, handler] of listeners) video.addEventListener(name, handler);

  start.play.catch((error: unknown) => {
    const name = error instanceof Error ? error.name : "";
    if (name === "NotAllowedError") {
      hooks.emit("warn", "The browser blocked playback with sound; tap Play.");
      hooks.onNeedsTap(true);
    } else if (name !== "AbortError") {
      hooks.emit("fail", `play() refused: ${error instanceof Error ? error.message : String(error)}`);
    }
  });

  return {
    summary(): VrPlaybackSummary {
      const quality = typeof video.getVideoPlaybackQuality === "function" ? video.getVideoPlaybackQuality() : undefined;
      return {
        mode: currentMode(),
        timeToFirstFrameMs: firstFrameAt === undefined ? undefined : Math.round(firstFrameAt - start.startedAt),
        framesShown: quality?.totalVideoFrames,
        framesDropped: quality?.droppedVideoFrames,
        bufferingCount,
        watchedSeconds: Math.round(video.currentTime),
      };
    },
    /** Stops the video and releases the HTTP connection and the decoder, not just the picture. */
    release() {
      video.pause();
      for (const [name, handler] of listeners) video.removeEventListener(name, handler);
      video.removeAttribute("src");
      video.load();
    },
  };
}

function createEngine(
  container: HTMLDivElement,
  start: VrPlaybackStart,
  layout: VrVideoLayout,
  hooks: EngineHooks,
): Engine {
  if (layout === "flat") return createFlatEngine(container, start, hooks);
  const { fieldOfView, stereo } = layout;
  const { video } = start;
  let mode: "headset" | "window" = "window";
  let activeSession: XRSession | undefined;
  let deviceYawOffset: number | undefined;
  let deviceQuaternion: Quaternion | undefined;
  let look = { yaw: 0, pitch: 0 };

  const renderer = new WebGLRenderer({ antialias: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType("local");
  container.appendChild(renderer.domElement);

  const scene = new Scene();
  const camera = new PerspectiveCamera(75, container.clientWidth / Math.max(1, container.clientHeight), 0.1, 2000);
  // In a window there is one eye; show the left one. In a headset three.js gives the
  // left eye layer 1 and the right eye layer 2.
  camera.layers.enable(1);

  const texture = new VideoTexture(video);
  texture.colorSpace = SRGBColorSpace;
  const material = new MeshBasicMaterial({ map: texture });
  const geometries: SphereGeometry[] = [];

  const eyes: { layer: number; eye: "left" | "right" | "both" }[] =
    stereo === "mono" ? [{ layer: 0, eye: "both" }] : [{ layer: 1, eye: "left" }, { layer: 2, eye: "right" }];
  for (const { layer, eye } of eyes) {
    const geometry = sphereFor(fieldOfView, stereo, eye);
    geometries.push(geometry);
    const mesh = new Mesh(geometry, material);
    // Puts the centre of the frame straight ahead (-Z) rather than off to the side.
    mesh.rotation.y = -Math.PI / 2;
    mesh.layers.set(layer);
    scene.add(mesh);
  }

  const euler = new Euler();
  const yawQ = new Quaternion();
  const screenTilt = new Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5));
  const zAxis = new Vector3(0, 0, 1);
  const yAxis = new Vector3(0, 1, 0);
  const screenQ = new Quaternion();

  function onOrientation(event: DeviceOrientationEvent) {
    if (event.alpha === null || event.beta === null || event.gamma === null) return;
    const alpha = (event.alpha * Math.PI) / 180;
    const beta = (event.beta * Math.PI) / 180;
    const gamma = (event.gamma * Math.PI) / 180;
    const orient = (((screen.orientation?.angle ?? 0) as number) * Math.PI) / 180;
    // The first reading becomes "straight ahead", so the video starts facing its centre.
    deviceYawOffset ??= -alpha;
    deviceQuaternion ??= new Quaternion();
    euler.set(beta, alpha, -gamma, "YXZ");
    deviceQuaternion.setFromEuler(euler).multiply(screenTilt).multiply(screenQ.setFromAxisAngle(zAxis, -orient));
  }
  window.addEventListener("deviceorientation", onOrientation);

  function updateWindowCamera() {
    if (deviceQuaternion !== undefined) {
      yawQ.setFromAxisAngle(yAxis, look.yaw + (deviceYawOffset ?? 0));
      camera.quaternion.copy(yawQ).multiply(deviceQuaternion);
    } else {
      camera.rotation.set(look.pitch, look.yaw, 0, "YXZ");
    }
  }

  renderer.setAnimationLoop(() => {
    if (mode === "window") updateWindowCamera();
    renderer.render(scene, camera);
  });

  const watch = watchVideo(start, hooks, () => mode);

  renderer.domElement.addEventListener("webglcontextlost", () => hooks.emit("fail", "The GPU dropped the WebGL context (out of video memory?)."));

  // --- The headset session, if one was asked for ---
  const onSelect = () => (video.paused ? void video.play().catch(() => undefined) : video.pause());
  const onSessionEnd = () => {
    hooks.emit("info", "The headset session ended.");
    activeSession = undefined;
    hooks.onSessionEnded();
  };
  if (start.session !== undefined) {
    start.session
      .then(async (session) => {
        activeSession = session;
        await renderer.xr.setSession(session);
        mode = "headset";
        hooks.onMode("headset");
        session.addEventListener("select", onSelect);
        session.addEventListener("end", onSessionEnd);
        hooks.emit("info", "Headset session started (immersive-vr). Trigger pauses and resumes.");
      })
      .catch((error: unknown) => {
        mode = "window";
        hooks.onMode("window");
        hooks.emit("warn", `No headset session (${error instanceof Error ? error.message : String(error)}); playing in the window.`);
      });
  }

  return {
    setLook(yaw, pitch) {
      look = { yaw, pitch };
    },
    zoom(deltaFov) {
      camera.fov = Math.max(30, Math.min(100, camera.fov + deltaFov));
      camera.updateProjectionMatrix();
    },
    resize(width, height) {
      if (renderer.xr.isPresenting || width === 0 || height === 0) return;
      renderer.setSize(width, height);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    },
    stop() {
      const summary = watch.summary();
      if (activeSession !== undefined) {
        activeSession.removeEventListener("end", onSessionEnd);
        void activeSession.end().catch(() => undefined);
        activeSession = undefined;
      }
      watch.release();
      return summary;
    },
    dispose() {
      window.removeEventListener("deviceorientation", onOrientation);
      renderer.setAnimationLoop(null);
      texture.dispose();
      material.dispose();
      for (const geometry of geometries) geometry.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

/**
 * An inside-out sphere (or front hemisphere for 180°) whose UVs sample one eye's
 * half of the frame. Top-bottom puts the left eye on top; side-by-side on the left.
 */
function sphereFor(fieldOfView: 180 | 360, stereo: VrStereoLayout, eye: "left" | "right" | "both"): SphereGeometry {
  const geometry =
    fieldOfView === 180
      ? new SphereGeometry(SPHERE_RADIUS, 64, 32, Math.PI / 2, Math.PI)
      : new SphereGeometry(SPHERE_RADIUS, 64, 32);
  geometry.scale(-1, 1, 1);
  if (eye === "both") return geometry;

  const uv = geometry.attributes.uv;
  for (let index = 0; index < uv.count; index += 1) {
    const u = uv.getX(index);
    const v = uv.getY(index);
    if (stereo === "side-by-side") uv.setX(index, u * 0.5 + (eye === "right" ? 0.5 : 0));
    else uv.setY(index, v * 0.5 + (eye === "left" ? 0.5 : 0));
  }
  uv.needsUpdate = true;
  return geometry;
}

function clock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const whole = Math.floor(seconds);
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const secs = String(whole % 60).padStart(2, "0");
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${secs}` : `${minutes}:${secs}`;
}
