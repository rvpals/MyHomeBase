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
// THE CONTROLS (2026-12-05): one bottom toolbar — ⏪ 10 s · play/pause · ⏩ 10 s, ⏮/⏭
// between parts of a split video, the seek bar, the time, ✕ — that fades a few seconds
// after playback starts and comes back only when the pointer (or a tap) reaches the
// lower-right corner. A window playback goes browser full screen; leaving full screen
// by any route leaves the player.
//
// IN A HEADSET (2026-12-06) the page can't be seen, so the controls are drawn into the
// scene: pausing (trigger) stands a seek bar for the current file in front of the
// viewer, with a ray from each controller. Trigger aimed at the bar jumps there (still
// paused); trigger anywhere else plays or pauses. A thumbstick flick left / right skips
// ±10 s and shows the bar for a moment. Grip exits.
//
// ZOOM IN A HEADSET (2026-12-07): a page can't change a headset's field of view (the
// window's scroll-wheel zoom does nothing there), so thumbstick up / down warps the
// sphere instead, magnifying around where the viewer looked when the zoom began, 1× to
// 1.5×. A thumbstick press snaps back to 1×. Not remembered between videos.
//
// Pure presentation over browser APIs: it decides nothing about which file or format;
// those arrive as props. `readVrBrowserCapabilities` gathers what the browser says
// about itself; judging those facts is `judgeVrPlayback` in src/lib/code-test.

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import {
  BufferGeometry,
  CanvasTexture,
  Euler,
  Group,
  Line,
  LineBasicMaterial,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  Raycaster,
  SRGBColorSpace,
  Scene,
  SphereGeometry,
  Vector3,
  VideoTexture,
  WebGLRenderer,
  type XRTargetRaySpace,
} from "three";
import { Button } from "@/components/button";
import { vrSeekTarget, vrThumbstickFlick } from "@/lib/code-test/vr-video";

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
 * false for a flat video, which has nothing to look around. `startAtSeconds` starts
 * part-way in, for a resume.
 */
export function beginVrPlayback(
  src: string,
  immersive: boolean,
  lookAround = true,
  startAtSeconds = 0,
): VrPlaybackStart {
  const startedAt = performance.now();
  const video = document.createElement("video");
  video.src = src;
  video.preload = "auto";
  video.playsInline = true;
  video.setAttribute("playsinline", "");
  if (startAtSeconds > 0) {
    // Set before any metadata exists, this becomes the element's start position. Some
    // browsers drop it instead, so it is applied again once the length is known.
    video.currentTime = startAtSeconds;
    video.addEventListener(
      "loadedmetadata",
      () => {
        if (video.currentTime < startAtSeconds - 1) video.currentTime = startAtSeconds;
      },
      { once: true },
    );
  }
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

/** Where playback is, for a caller that remembers it (the Video Library's resume). */
export interface VrPlaybackPosition {
  /** 0-based place in `sources`; 0 for a single file. */
  partIndex: number;
  positionSeconds: number;
  /** The playing file's length; 0 while unknown. */
  durationSeconds: number;
}

export interface VrVideoPlayerProps {
  /** What `beginVrPlayback` returned in the click handler. Read once, at mount. */
  start: VrPlaybackStart;
  /** A regular video in the window, or a VR frame mapped onto a sphere. */
  layout: VrVideoLayout;
  /**
   * Every part's stream URL, in play order, for a video split into several files. When
   * a part ends the next one plays by itself, and the toolbar offers ⏮ / ⏭. Omit for a
   * single file — `start` already holds it.
   */
  sources?: string[];
  /** Which of `sources` `start` is playing. Defaults to 0. */
  startIndex?: number;
  /** A line for the caller's log: loaded, playing, buffering, an error. */
  onEvent?: (event: VrPlaybackEvent) => void;
  /** The viewer left (Exit, Escape, the headset's own exit). Stop rendering the player. */
  onExit: (summary: VrPlaybackSummary) => void;
  /**
   * Where playback is: every `POSITION_REPORT_MS` while playing, on each pause, and once
   * more on leaving (before `onExit`). Never called before the file's length is known.
   */
  onPosition?: (position: VrPlaybackPosition) => void;
  /**
   * Offers bookmarking: a 🔖 toolbar button in the window (pauses, asks for an optional
   * note, Save resumes) and the A / X controller button in a headset (no note: typing
   * there isn't practical). Resolve `true` once saved; the player says so briefly.
   */
  onBookmark?: (bookmark: VrPlaybackPosition & { note: string }) => Promise<boolean>;
  /** Shown over the picture once playback starts, for `seconds`: an opened bookmark's note. */
  startNote?: { text: string; seconds: number };
  className?: string;
}

const SPHERE_RADIUS = 500;
const DRAG_RADIANS_PER_PIXEL = 0.005;
const MAX_PITCH = (85 * Math.PI) / 180;

/** How far ⏪ / ⏩ and the arrow keys move, in seconds. */
const SKIP_SECONDS = 10;
/** How long the toolbar stays after playback starts or after the last use, in ms. */
const TOOLBAR_HIDE_MS = 3000;
/** How often `onPosition` is called while a video plays, in ms. */
const POSITION_REPORT_MS = 15_000;
/**
 * The corner that brings the toolbar back: the bottom-right quarter of the screen —
 * Min's call (2026-12-05), corner only, so ordinary mouse movement while watching (or
 * dragging to look around a VR video) never pops it up.
 */
const REVEAL_CORNER_FRACTION = 0.75;

// The headset's seek bar, in metres. It is drawn into the 3D scene, since the page
// can't be seen in a headset; it stands where the viewer was looking when it appeared.
const BAR_WIDTH = 1.6;
const BAR_HEIGHT = 0.05;
const BAR_DISTANCE = 2;
/** How far below eye level, so it sits under the picture rather than across it. */
const BAR_DROP = 0.45;
/** How long the bar stays after a thumbstick skip while playing, in ms. */
const BAR_FLASH_MS = 2000;
/**
 * Headset zoom (2026-12-07): thumbstick up / down magnifies the picture around where the
 * viewer was looking when the zoom began, from 1× to ZOOM_MAX. Capped low on purpose:
 * magnifying stereo video bends its depth, and past about 1.5× that turns uncomfortable.
 */
const ZOOM_MAX = 1.5;
/** How fast a held stick zooms, in "×" per second. */
const ZOOM_PER_SECOND = 0.6;
/** How far the stick must lean (of 1) before it zooms, so a resting thumb does nothing. */
const ZOOM_DEADZONE = 0.5;
/** The in-scene message (a bookmark's note) stands this far above eye level, in metres. */
const MESSAGE_RISE = 0.35;
const MESSAGE_WIDTH = 1.4;
const RAY_LENGTH = 4;
/** The bar's hover accent. WebGL can't read the theme's CSS variables, so a literal. */
const BAR_ACCENT = "#38bdf8";

/** Whether a pointer at (x, y) is in the reveal corner of a `width` × `height` screen. */
function isInRevealCorner(x: number, y: number, width: number, height: number): boolean {
  return x >= width * REVEAL_CORNER_FRACTION && y >= height * REVEAL_CORNER_FRACTION;
}

interface Engine {
  dispose: () => void;
  /** Ends the session and stops the video: the real goodbye. */
  stop: () => VrPlaybackSummary;
  setLook: (yaw: number, pitch: number) => void;
  zoom: (deltaFov: number) => void;
  resize: (width: number, height: number) => void;
  /** A headset's in-scene message (a bookmark's note); undefined hides it. The window shows its own. */
  showMessage: (text: string | undefined) => void;
}

export function VrVideoPlayer({
  start,
  layout,
  sources = [],
  startIndex = 0,
  onEvent,
  onExit,
  onPosition,
  onBookmark,
  startNote,
  className = "",
}: VrVideoPlayerProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<Engine | undefined>(undefined);
  const teardownRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** Whether this player put the page into browser full screen — so leaving it means leaving the player. */
  const enteredFullscreenRef = useRef(false);
  const lookRef = useRef({ yaw: 0, pitch: 0, dragging: false, lastX: 0, lastY: 0 });
  const callbacksRef = useRef({ onEvent, onExit, onPosition, onBookmark });
  /** A message over the picture (an opened bookmark's note, "Bookmarked 42:10"); undefined = none. */
  const [flash, setFlash] = useState<string>();
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** The window's "new bookmark" box: where it was asked for, and the note typed so far. */
  const [bookmarkDraft, setBookmarkDraft] = useState<{ position: VrPlaybackPosition; note: string; isSaving: boolean }>();
  /** Read by the mount-only key handler, so typing a note never pauses or skips the video. */
  const isDraftOpenRef = useRef(false);
  const [mode, setMode] = useState<"starting" | "headset" | "window">(start.session ? "starting" : "window");
  // Paused until the first `playing` event, so the toolbar's hide countdown starts when
  // the picture does — not while the first seconds are still buffering.
  const [isPaused, setIsPaused] = useState(true);
  const [needsTap, setNeedsTap] = useState(false);
  const [time, setTime] = useState({ current: 0, duration: 0 });
  const [isToolbarVisible, setIsToolbarVisible] = useState(true);
  const [partIndex, setPartIndex] = useState(startIndex);
  const partIndexRef = useRef(startIndex);
  const partCount = sources.length;

  useEffect(() => {
    callbacksRef.current = { onEvent, onExit, onPosition, onBookmark };
    isDraftOpenRef.current = bookmarkDraft !== undefined;
  });

  /** Shows `text` over the picture (and in a headset, in front of the viewer) for `ms`. */
  function showFlash(text: string, ms: number) {
    clearTimeout(flashTimerRef.current);
    setFlash(text);
    engineRef.current?.showMessage(text);
    flashTimerRef.current = setTimeout(() => {
      setFlash(undefined);
      engineRef.current?.showMessage(undefined);
    }, ms);
  }

  /** Where playback is now, or undefined before the file's length is known. */
  function currentPosition(): VrPlaybackPosition | undefined {
    const video = start.video;
    if (video.readyState < HTMLMediaElement.HAVE_METADATA) return undefined;
    return {
      partIndex: partIndexRef.current,
      positionSeconds: video.currentTime,
      durationSeconds: Number.isFinite(video.duration) ? video.duration : 0,
    };
  }

  /** The headset's A / X button: a bookmark here and now, without a note. */
  function bookmarkFromHeadset() {
    const save = callbacksRef.current.onBookmark;
    const position = currentPosition();
    if (save === undefined || position === undefined) return;
    void save({ ...position, note: "" }).then((ok) =>
      showFlash(ok ? `Bookmarked ${clock(position.positionSeconds)}` : "The bookmark could not be saved.", 2500),
    );
  }

  /** The window's 🔖: pause, and ask for a note. */
  function openBookmarkDraft() {
    const position = currentPosition();
    if (position === undefined) return;
    start.video.pause();
    setBookmarkDraft({ position, note: "", isSaving: false });
  }

  async function saveBookmarkDraft() {
    const save = callbacksRef.current.onBookmark;
    if (bookmarkDraft === undefined || save === undefined) return;
    setBookmarkDraft({ ...bookmarkDraft, isSaving: true });
    const ok = await save({ ...bookmarkDraft.position, note: bookmarkDraft.note });
    if (!ok) {
      setBookmarkDraft({ ...bookmarkDraft, isSaving: false });
      showFlash("The bookmark could not be saved.", 2500);
      return;
    }
    setBookmarkDraft(undefined);
    showFlash(`Bookmarked ${clock(bookmarkDraft.position.positionSeconds)}`, 2000);
    void start.video.play().catch(() => setNeedsTap(true));
  }

  // An opened bookmark's note: shown once, when the picture first moves, so it isn't
  // spent on a screen still buffering.
  useEffect(() => {
    if (startNote === undefined || startNote.text.trim() === "") return;
    const video = start.video;
    const onFirstPlaying = () => showFlash(startNote.text, startNote.seconds * 1000);
    video.addEventListener("playing", onFirstPlaying, { once: true });
    return () => video.removeEventListener("playing", onFirstPlaying);
    // Mount-only: the note belongs to the start, like `start` itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => () => clearTimeout(flashTimerRef.current), []);

  /**
   * Tells the caller where playback is. Skipped until the file's metadata is in: before
   * then `currentTime` is 0 (or a resume's pending start), not a place anyone watched to.
   */
  function reportPosition() {
    const video = start.video;
    if (video.readyState < HTMLMediaElement.HAVE_METADATA) return;
    callbacksRef.current.onPosition?.({
      partIndex: partIndexRef.current,
      positionSeconds: video.currentTime,
      durationSeconds: Number.isFinite(video.duration) ? video.duration : 0,
    });
  }

  // Position reports: throttled while playing, and on every pause. Own listeners, like
  // the next-part one below, so the engine stays ignorant of who is remembering what.
  useEffect(() => {
    const video = start.video;
    let lastReportAt = performance.now();
    const onTimeUpdate = () => {
      const now = performance.now();
      if (now - lastReportAt < POSITION_REPORT_MS) return;
      lastReportAt = now;
      reportPosition();
    };
    video.addEventListener("timeupdate", onTimeUpdate);
    video.addEventListener("pause", reportPosition);
    return () => {
      video.removeEventListener("timeupdate", onTimeUpdate);
      video.removeEventListener("pause", reportPosition);
    };
    // `reportPosition` reads only refs and `start`, fixed for the player's life.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start.video]);

  /** Plays part `index` of `sources` from its start, on the same video element (and texture). */
  function goToPart(index: number) {
    if (index < 0 || index >= partCount) return;
    partIndexRef.current = index;
    setPartIndex(index);
    const video = start.video;
    video.src = sources[index];
    video.currentTime = 0;
    void video.play().catch(() => setNeedsTap(true));
    callbacksRef.current.onEvent?.({
      at: Math.round(performance.now() - start.startedAt),
      status: "info",
      text: `Part ${index + 1} of ${partCount}.`,
    });
  }

  /** Shows the toolbar, then hides it again after a pause in use — unless paused. */
  function revealToolbar() {
    setIsToolbarVisible(true);
    clearTimeout(hideTimerRef.current);
    if (!start.video.paused) {
      hideTimerRef.current = setTimeout(() => setIsToolbarVisible(false), TOOLBAR_HIDE_MS);
    }
  }

  // Playing: the toolbar goes after a few seconds — this is also what hides it once
  // playback first starts. Paused: no countdown, and the toolbar shows because
  // `showToolbar` below reads `isPaused` (derived, so this effect never sets state
  // synchronously). Resuming from the toolbar or a key reveals it via `togglePause`.
  useEffect(() => {
    clearTimeout(hideTimerRef.current);
    if (isPaused) return;
    hideTimerRef.current = setTimeout(() => setIsToolbarVisible(false), TOOLBAR_HIDE_MS);
    return () => clearTimeout(hideTimerRef.current);
  }, [isPaused]);

  // The next part when one ends. A listener of its own rather than in `watchVideo`, which
  // knows nothing of parts; the index travels in a ref so the listener never goes stale.
  useEffect(() => {
    const video = start.video;
    const onEnded = () => {
      if (partIndexRef.current < partCount - 1) goToPart(partIndexRef.current + 1);
    };
    video.addEventListener("ended", onEnded);
    return () => video.removeEventListener("ended", onEnded);
    // `goToPart` reads only refs and props fixed for the player's life.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start.video, partCount]);

  // Browser full screen for a window playback (not a headset, which is its own screen).
  // Asked at mount, still inside the click's activation window. Leaving full screen by
  // any route — Escape, the browser's own control — closes the player, so the reader is
  // never left in a black window with no toolbar. Phones that have no element full
  // screen (iPhone Safari) simply keep the full-window overlay.
  useEffect(() => {
    if (start.session !== undefined) return;
    const root = rootRef.current;
    if (root?.requestFullscreen) {
      root
        .requestFullscreen()
        .then(() => {
          enteredFullscreenRef.current = true;
        })
        .catch(() => undefined);
    }
    const onFullscreenChange = () => {
      if (enteredFullscreenRef.current && document.fullscreenElement === null) {
        enteredFullscreenRef.current = false;
        exit();
      }
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
    // Mount-only, like the engine below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
      onBookmarkButton: () => bookmarkFromHeadset(),
    });
    const engine = engineRef.current;

    const observer = new ResizeObserver(() => engine.resize(container.clientWidth, container.clientHeight));
    observer.observe(container);
    const onKey = (event: KeyboardEvent) => {
      // While the bookmark box is open, keys are for the note: Escape closes the box
      // (not the player), and Space and the arrows type rather than pause and skip.
      if (isDraftOpenRef.current) {
        if (event.key === "Escape") {
          event.preventDefault();
          setBookmarkDraft(undefined);
        }
        return;
      }
      if (event.key === "Escape") exit();
      if (event.key === " ") {
        event.preventDefault();
        togglePause();
      }
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        skip(event.key === "ArrowLeft" ? -SKIP_SECONDS : SKIP_SECONDS);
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
    clearTimeout(hideTimerRef.current);
    // Leave browser full screen too, or the page would stay full screen behind us.
    if (enteredFullscreenRef.current && document.fullscreenElement !== null) {
      enteredFullscreenRef.current = false;
      void document.exitFullscreen().catch(() => undefined);
    }
    // Before `stop`, which may empty the element: this is the last moment it knows.
    reportPosition();
    const summary = engine.stop();
    engine.dispose();
    callbacksRef.current.onExit(summary);
  }

  function togglePause() {
    const video = start.video;
    if (video.paused) void video.play().catch(() => setNeedsTap(true));
    else video.pause();
    revealToolbar();
  }

  /** Moves the position by `seconds`, clamped to the part. */
  function skip(seconds: number) {
    const video = start.video;
    const duration = Number.isFinite(video.duration) ? video.duration : Infinity;
    video.currentTime = Math.max(0, Math.min(duration, video.currentTime + seconds));
    revealToolbar();
  }

  /** The reveal corner, for a pointer or a tap. */
  function onRootPointer(event: ReactPointerEvent) {
    const root = rootRef.current;
    if (root === null) return;
    const bounds = root.getBoundingClientRect();
    if (isInRevealCorner(event.clientX - bounds.left, event.clientY - bounds.top, bounds.width, bounds.height)) {
      revealToolbar();
    }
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

  // In a headset the page is not what the viewer sees, so the toolbar has nothing to
  // hide from: it stays, as the way back for whoever is at the screen.
  const isWindow = mode === "window";
  const showToolbar = !isWindow || isPaused || isToolbarVisible || needsTap;

  return (
    <div
      ref={rootRef}
      className={`fixed inset-0 z-[100] bg-black text-white ${isWindow && !showToolbar ? "cursor-none" : ""} ${className}`}
      role="dialog"
      aria-label="Video player"
      // Capture, so the corner still reveals the toolbar while the sphere has the drag.
      onPointerMoveCapture={onRootPointer}
      onPointerDownCapture={onRootPointer}
    >
      <div
        ref={containerRef}
        className="absolute inset-0 touch-none select-none"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={(event) => engineRef.current?.zoom(event.deltaY > 0 ? 5 : -5)}
      />

      {/* An opened bookmark's note, or "Bookmarked 42:10". A headset draws its own copy
          into the scene; this one is for the window and whoever is at the screen. */}
      {flash !== undefined && (
        <div
          role="status"
          className="pointer-events-none absolute inset-x-0 top-6 flex justify-center px-4"
        >
          <p className="max-w-2xl whitespace-pre-wrap rounded-lg bg-black/75 px-4 py-2 text-center text-sm text-white shadow-lg">
            {flash}
          </p>
        </div>
      )}

      {/* The window's new-bookmark box. Inside the player on purpose: the player is the
          full-screen element, and anything outside it can't be seen. */}
      {bookmarkDraft !== undefined && (
        <form
          className="absolute inset-x-0 bottom-20 mx-auto flex w-[min(32rem,calc(100%-2rem))] flex-col gap-2 rounded-lg bg-black/85 p-3 shadow-lg"
          onSubmit={(event) => {
            event.preventDefault();
            void saveBookmarkDraft();
          }}
        >
          <span className="text-sm text-white/90">
            Bookmark at {partCount > 1 ? `Part ${bookmarkDraft.position.partIndex + 1} · ` : ""}
            {clock(bookmarkDraft.position.positionSeconds)}
          </span>
          <input
            type="text"
            autoFocus
            maxLength={500}
            value={bookmarkDraft.note}
            placeholder="A note (optional)"
            onChange={(event) => setBookmarkDraft({ ...bookmarkDraft, note: event.target.value })}
            className="rounded-md border border-white/30 bg-black/60 px-3 py-1.5 text-sm text-white placeholder:text-white/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setBookmarkDraft(undefined)} disabled={bookmarkDraft.isSaving}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={bookmarkDraft.isSaving}>
              Save bookmark
            </Button>
          </div>
        </form>
      )}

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

      {/*
        The one toolbar. It fades out a few seconds after playback starts (and after
        each use), stays while paused, and comes back when the pointer — or a tap —
        reaches the lower-right corner. ✕ and Escape both leave, as does leaving browser
        full screen. Safe-area padding for notched phones.
      */}
      <div
        className={`absolute inset-x-0 bottom-0 flex flex-wrap items-center gap-2 bg-black/60 px-4 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] transition-opacity duration-300 ${
          showToolbar ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
        onPointerEnter={() => clearTimeout(hideTimerRef.current)}
        onPointerLeave={() => revealToolbar()}
      >
        {isWindow ? (
          <>
            {partCount > 1 && (
              <ToolbarButton label="Previous part" disabled={partIndex === 0} onClick={() => goToPart(partIndex - 1)}>
                ⏮
              </ToolbarButton>
            )}
            <ToolbarButton label={`Back ${SKIP_SECONDS} seconds`} onClick={() => skip(-SKIP_SECONDS)}>
              ⏪
            </ToolbarButton>
            <ToolbarButton label={isPaused ? "Play" : "Pause"} onClick={togglePause}>
              {isPaused ? "▶" : "⏸"}
            </ToolbarButton>
            <ToolbarButton label={`Forward ${SKIP_SECONDS} seconds`} onClick={() => skip(SKIP_SECONDS)}>
              ⏩
            </ToolbarButton>
            {partCount > 1 && (
              <ToolbarButton
                label="Next part"
                disabled={partIndex >= partCount - 1}
                onClick={() => goToPart(partIndex + 1)}
              >
                ⏭
              </ToolbarButton>
            )}
            <input
              type="range"
              aria-label="Position"
              min={0}
              max={Math.max(1, time.duration)}
              step={0.1}
              value={time.current}
              onChange={(event) => {
                start.video.currentTime = Number(event.target.value);
                revealToolbar();
              }}
              className="min-w-24 flex-1 accent-white"
            />
            <span className="shrink-0 font-mono text-xs tabular-nums">
              {clock(time.current)} / {clock(time.duration)}
            </span>
            {partCount > 1 && (
              <span className="shrink-0 text-xs text-white/80">
                Part {partIndex + 1} of {partCount}
              </span>
            )}
            {onBookmark !== undefined && (
              <ToolbarButton label="Bookmark this moment" disabled={bookmarkDraft !== undefined} onClick={openBookmarkDraft}>
                🔖
              </ToolbarButton>
            )}
          </>
        ) : (
          <span className="min-w-0 flex-1 truncate text-sm">
            {mode === "starting"
              ? "Starting the headset session…"
              : `Playing in the headset — trigger pauses (then aim at the bar to jump), stick ←→ skips ±10 s, stick ↑↓ zooms (press for 1×), grip exits${
                  onBookmark !== undefined ? ", A / X bookmarks" : ""
                }. Or Exit here.`}
          </span>
        )}
        <ToolbarButton label="Exit" onClick={exit}>
          ✕
        </ToolbarButton>
      </div>
    </div>
  );
}

/** One round toolbar button: a glyph, with its words as the accessible name and tooltip. */
function ToolbarButton({
  label,
  disabled = false,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-base transition-colors hover:bg-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-30"
    >
      {children}
    </button>
  );
}

interface EngineHooks {
  emit: (status: VrPlaybackEvent["status"], text: string) => void;
  onMode: (mode: "headset" | "window") => void;
  onPaused: (paused: boolean) => void;
  onNeedsTap: (needs: boolean) => void;
  onTime: (time: { current: number; duration: number }) => void;
  onSessionEnded: () => void;
  /** The headset's A / X button was pressed. */
  onBookmarkButton: () => void;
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
    showMessage() {},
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
  const meshes: Mesh[] = [];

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
    meshes.push(mesh);
  }

  // --- Headset zoom: the spheres' vertices, warped around an anchor direction ---
  // A page can't change a headset's field of view, so zoom moves the picture instead:
  // each vertex's angle from the anchor is multiplied by the zoom, which spreads what is
  // in front over more of the view. Both eyes are warped identically, so they stay in
  // step. The untouched positions are kept, so 1× is an exact restore, not a drift.
  const basePositions = geometries.map((geometry) => Float32Array.from(geometry.attributes.position.array));
  let zoomLevel = 1;
  /** Where the viewer looked when the zoom began, in the spheres' own space. Fixed while zoomed, so turning the head doesn't make the picture swim. */
  let zoomAnchor: Vector3 | undefined;
  let lastZoomPollAt = performance.now();
  const zoomResetLatches = new WeakMap<XRInputSource, boolean>();
  const warpDirection = new Vector3();
  const warpPerpendicular = new Vector3();
  const meshInverse = new Quaternion();

  function warpSpheres() {
    const anchor = zoomAnchor;
    geometries.forEach((geometry, index) => {
      const base = basePositions[index];
      const attribute = geometry.attributes.position;
      const out = attribute.array as Float32Array;
      if (anchor === undefined || zoomLevel === 1) {
        out.set(base);
      } else {
        for (let i = 0; i < base.length; i += 3) {
          warpDirection.set(base[i], base[i + 1], base[i + 2]);
          const radius = warpDirection.length();
          if (radius === 0) continue;
          warpDirection.divideScalar(radius);
          const cos = Math.min(1, Math.max(-1, warpDirection.dot(anchor)));
          const angle = Math.acos(cos);
          if (angle < 1e-6) {
            out[i] = base[i];
            out[i + 1] = base[i + 1];
            out[i + 2] = base[i + 2];
            continue;
          }
          warpPerpendicular.copy(warpDirection).addScaledVector(anchor, -cos).normalize();
          // Past the far side, vertices fold onto it: only what's behind the viewer.
          const warped = Math.min(Math.PI, angle * zoomLevel);
          warpDirection
            .copy(anchor)
            .multiplyScalar(Math.cos(warped))
            .addScaledVector(warpPerpendicular, Math.sin(warped))
            .multiplyScalar(radius);
          out[i] = warpDirection.x;
          out[i + 1] = warpDirection.y;
          out[i + 2] = warpDirection.z;
        }
      }
      attribute.needsUpdate = true;
      geometry.computeBoundingSphere();
    });
  }

  /** Sets the zoom, clamped to 1..ZOOM_MAX, taking the anchor from the gaze as it leaves 1×. */
  function setZoom(next: number) {
    const clamped = Math.min(ZOOM_MAX, Math.max(1, next));
    if (Math.abs(clamped - zoomLevel) < 1e-4) return;
    if (zoomAnchor === undefined && clamped > 1) {
      const gaze = new Vector3();
      camera.getWorldDirection(gaze);
      // Into the spheres' space: they are turned a quarter round to face the frame forward.
      zoomAnchor = gaze.applyQuaternion(meshInverse.copy(meshes[0].quaternion).invert()).normalize();
    }
    zoomLevel = clamped;
    if (zoomLevel <= 1 + 1e-4) {
      zoomLevel = 1;
      zoomAnchor = undefined;
    }
    warpSpheres();
  }

  /**
   * Thumbstick up / down (when it leans more up-down than sideways, so a ±10 s flick never
   * zooms) zooms while held; a thumbstick press (xr-standard button 3) snaps back to 1×.
   */
  function pollZoom() {
    const now = performance.now();
    const seconds = Math.min(0.1, (now - lastZoomPollAt) / 1000);
    lastZoomPollAt = now;
    if (activeSession === undefined) return;
    let target = zoomLevel;
    for (const source of activeSession.inputSources) {
      const gamepad = source.gamepad;
      if (!gamepad) continue;
      const hasStick = gamepad.axes.length >= 4;
      const x = (hasStick ? gamepad.axes[2] : gamepad.axes[0]) ?? 0;
      const y = (hasStick ? gamepad.axes[3] : gamepad.axes[1]) ?? 0;
      // Up is negative on the stick, and up zooms in.
      if (Math.abs(y) > ZOOM_DEADZONE && Math.abs(y) > Math.abs(x)) target -= y * ZOOM_PER_SECOND * seconds;
      const pressed = gamepad.buttons[3]?.pressed ?? false;
      if (pressed && !(zoomResetLatches.get(source) ?? false)) target = 1;
      zoomResetLatches.set(source, pressed);
    }
    setZoom(target);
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

  // --- The headset's own controls: a seek bar in the scene, and a ray per controller ---
  // The bar shows while paused (and for a moment after a thumbstick skip). Trigger on the
  // bar jumps within the current file; trigger anywhere else plays or pauses; a
  // thumbstick flick skips ±10 s; grip exits.
  const seekBar = createHeadsetSeekBar();
  scene.add(seekBar.group);
  const rayGeometry = new BufferGeometry().setFromPoints([new Vector3(0, 0, 0), new Vector3(0, 0, -1)]);
  const rayMaterial = new LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 });
  const raycaster = new Raycaster();
  const rayRotation = new Matrix4();
  const hitLocal = new Vector3();
  const headPosition = new Vector3();
  const headForward = new Vector3();
  let barFlashUntil = 0;
  const flickLatches = new WeakMap<XRInputSource, boolean>();
  /** Whether each controller's A / X was down last frame, so one press is one bookmark. */
  const bookmarkLatches = new WeakMap<XRInputSource, boolean>();
  // The in-scene message (a bookmark's note): placed in front of the viewer when it
  // appears, like the seek bar, but above eye level so the two never overlap.
  const message = createHeadsetMessage();
  scene.add(message.group);
  let pendingMessage: string | undefined;
  let messageChanged = false;

  type SeekHit = { fraction: number; seconds: number; distance: number };
  const controllers = [0, 1].map((index) => {
    const controller = renderer.xr.getController(index);
    const ray = new Line(rayGeometry, rayMaterial);
    ray.visible = false;
    controller.add(ray);
    scene.add(controller);
    const pointer = { controller, ray, hit: undefined as SeekHit | undefined };
    controller.addEventListener("select", () => onControllerSelect(pointer.hit));
    return pointer;
  });

  function videoDuration(): number {
    return Number.isFinite(video.duration) ? video.duration : 0;
  }

  function togglePlay() {
    if (video.paused) void video.play().catch(() => undefined);
    else video.pause();
  }

  function onControllerSelect(hit: SeekHit | undefined) {
    if (seekBar.group.visible && hit !== undefined) {
      video.currentTime = hit.seconds;
      barFlashUntil = performance.now() + BAR_FLASH_MS;
    } else {
      togglePlay();
    }
  }

  function skipBy(seconds: number) {
    const duration = Number.isFinite(video.duration) ? video.duration : Infinity;
    video.currentTime = Math.max(0, Math.min(duration, video.currentTime + seconds));
    barFlashUntil = performance.now() + BAR_FLASH_MS;
  }

  /** One skip per flick of either thumbstick (the touchpad on controllers without one). */
  function pollThumbsticks() {
    if (activeSession === undefined) return;
    for (const source of activeSession.inputSources) {
      const axes = source.gamepad?.axes;
      if (axes === undefined || axes.length === 0) continue;
      // xr-standard mapping: axes 2/3 are the thumbstick, 0/1 a touchpad.
      const flick = vrThumbstickFlick(axes.length >= 4 ? axes[2] : axes[0], flickLatches.get(source) ?? false);
      flickLatches.set(source, flick.latched);
      if (flick.direction !== 0) skipBy(flick.direction * SKIP_SECONDS);
    }
  }

  /**
   * A / X (xr-standard button 4) bookmarks the moment, once per press. Controllers
   * without a fourth button simply never bookmark from the headset.
   */
  function pollBookmarkButtons() {
    if (activeSession === undefined) return;
    for (const source of activeSession.inputSources) {
      const pressed = source.gamepad?.buttons[4]?.pressed ?? false;
      if (pressed && !(bookmarkLatches.get(source) ?? false)) hooks.onBookmarkButton();
      bookmarkLatches.set(source, pressed);
    }
  }

  /** Shows (or hides) the in-scene message, standing it in front of where the viewer looks. */
  function updateHeadsetMessage() {
    if (!messageChanged) return;
    messageChanged = false;
    if (pendingMessage === undefined) {
      message.group.visible = false;
      return;
    }
    camera.getWorldPosition(headPosition);
    camera.getWorldDirection(headForward);
    headForward.y = 0;
    if (headForward.lengthSq() < 1e-6) headForward.set(0, 0, -1);
    headForward.normalize();
    message.group.position.copy(headPosition).addScaledVector(headForward, BAR_DISTANCE);
    message.group.position.y = headPosition.y + MESSAGE_RISE;
    message.group.lookAt(headPosition.x, message.group.position.y, headPosition.z);
    message.show(pendingMessage);
  }

  /** Stands the bar in front of where the viewer is looking now, level, facing them. */
  function placeSeekBar() {
    camera.getWorldPosition(headPosition);
    camera.getWorldDirection(headForward);
    headForward.y = 0;
    if (headForward.lengthSq() < 1e-6) headForward.set(0, 0, -1);
    headForward.normalize();
    seekBar.group.position.copy(headPosition).addScaledVector(headForward, BAR_DISTANCE);
    seekBar.group.position.y = headPosition.y - BAR_DROP;
    seekBar.group.lookAt(headPosition.x, seekBar.group.position.y, headPosition.z);
    seekBar.group.updateMatrixWorld(true);
  }

  function hitSeekBar(controller: XRTargetRaySpace): SeekHit | undefined {
    controller.updateMatrixWorld(true);
    rayRotation.identity().extractRotation(controller.matrixWorld);
    raycaster.ray.origin.setFromMatrixPosition(controller.matrixWorld);
    raycaster.ray.direction.set(0, 0, -1).applyMatrix4(rayRotation);
    const [hit] = raycaster.intersectObject(seekBar.hitArea, false);
    if (hit === undefined) return undefined;
    const target = vrSeekTarget(seekBar.group.worldToLocal(hitLocal.copy(hit.point)).x, BAR_WIDTH, videoDuration());
    return target === undefined ? undefined : { ...target, distance: hit.distance };
  }

  function updateHeadsetControls() {
    pollThumbsticks();
    pollZoom();
    pollBookmarkButtons();
    updateHeadsetMessage();
    const visible = video.paused || performance.now() < barFlashUntil;
    if (visible && !seekBar.group.visible) placeSeekBar();
    seekBar.group.visible = visible;
    let hover: SeekHit | undefined;
    for (const pointer of controllers) {
      pointer.hit = visible ? hitSeekBar(pointer.controller) : undefined;
      pointer.ray.visible = visible;
      pointer.ray.scale.z = pointer.hit?.distance ?? RAY_LENGTH;
      hover ??= pointer.hit;
    }
    if (visible) seekBar.update(video.currentTime, videoDuration(), hover);
  }

  renderer.setAnimationLoop(() => {
    if (mode === "window") updateWindowCamera();
    else updateHeadsetControls();
    renderer.render(scene, camera);
  });

  const watch = watchVideo(start, hooks, () => mode);

  renderer.domElement.addEventListener("webglcontextlost", () => hooks.emit("fail", "The GPU dropped the WebGL context (out of video memory?)."));

  // --- The headset session, if one was asked for ---
  // The grip ends the session: the page's toolbar can't be seen inside the headset, so
  // this is the way out that needs no headset menu. Ending fires `end`, which exits.
  const onSqueeze = () => void activeSession?.end().catch(() => undefined);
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
        // The trigger ("select") is heard on the controllers above, which know where they point.
        session.addEventListener("squeeze", onSqueeze);
        session.addEventListener("end", onSessionEnd);
        hooks.emit(
          "info",
          "Headset session started (immersive-vr). Trigger pauses and resumes, or jumps when aimed at the bar; thumbstick left/right skips ±10 s, up/down zooms (press for 1×); grip exits.",
        );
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
    showMessage(text) {
      // Picked up by the next headset frame, which knows where the viewer is looking.
      pendingMessage = text;
      messageChanged = true;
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
      for (const pointer of controllers) scene.remove(pointer.controller);
      rayGeometry.dispose();
      rayMaterial.dispose();
      seekBar.dispose();
      message.dispose();
      texture.dispose();
      material.dispose();
      for (const geometry of geometries) geometry.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

/**
 * The headset's seek bar: a dark panel holding the track, the played part, a marker
 * under the pointer, and a label (time, jump target, a one-line hint). Its local +Z
 * faces the viewer; `hitArea` is a taller invisible strip so it's easy to aim at.
 */
function createHeadsetSeekBar() {
  const group = new Group();
  group.visible = false;
  const disposables: { dispose: () => void }[] = [];

  function plane(width: number, height: number, color: number | string, opacity: number, z: number): Mesh {
    const geometry = new PlaneGeometry(width, height);
    const material = new MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false });
    disposables.push(geometry, material);
    const mesh = new Mesh(geometry, material);
    mesh.position.z = z;
    mesh.renderOrder = 10;
    group.add(mesh);
    return mesh;
  }

  const LABEL_HEIGHT = (BAR_WIDTH * 160) / 1024;
  const panel = plane(BAR_WIDTH + 0.12, LABEL_HEIGHT + BAR_HEIGHT + 0.12, 0x000000, 0.6, -0.003);
  panel.position.y = (LABEL_HEIGHT + 0.01) / 2;
  const track = plane(BAR_WIDTH, BAR_HEIGHT, 0xffffff, 0.3, -0.002);
  const fill = plane(1, BAR_HEIGHT, 0xffffff, 0.95, -0.001);
  fill.geometry.translate(0.5, 0, 0);
  fill.position.x = -BAR_WIDTH / 2;
  const marker = plane(0.012, BAR_HEIGHT * 2.2, BAR_ACCENT, 1, 0);

  const hitGeometry = new PlaneGeometry(BAR_WIDTH + 0.06, 0.2);
  const hitMaterial = new MeshBasicMaterial({ visible: false });
  disposables.push(hitGeometry, hitMaterial);
  const hitArea = new Mesh(hitGeometry, hitMaterial);
  group.add(hitArea);

  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 160;
  const context = canvas.getContext("2d");
  const labelTexture = new CanvasTexture(canvas);
  labelTexture.colorSpace = SRGBColorSpace;
  const labelGeometry = new PlaneGeometry(BAR_WIDTH, LABEL_HEIGHT);
  const labelMaterial = new MeshBasicMaterial({ map: labelTexture, transparent: true, depthTest: false });
  disposables.push(labelTexture, labelGeometry, labelMaterial);
  const label = new Mesh(labelGeometry, labelMaterial);
  label.position.set(0, BAR_HEIGHT / 2 + 0.01 + LABEL_HEIGHT / 2, 0);
  label.renderOrder = 10;
  group.add(label);
  let drawnText = "";

  function drawLabel(left: string, right: string) {
    const text = `${left}|${right}`;
    if (context === null || text === drawnText) return;
    drawnText = text;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.textBaseline = "middle";
    context.font = "600 56px system-ui, sans-serif";
    context.fillStyle = "#ffffff";
    context.textAlign = "left";
    context.fillText(left, 8, 50);
    context.fillStyle = BAR_ACCENT;
    context.textAlign = "right";
    context.fillText(right, canvas.width - 8, 50);
    context.font = "32px system-ui, sans-serif";
    context.fillStyle = "rgba(255,255,255,0.7)";
    context.textAlign = "center";
    // maxWidth: the canvas squeezes the line rather than cutting it off at the edges.
    context.fillText(
      "Trigger: play/pause, or jump on the bar · Stick ←→ ±10 s, ↑↓ zoom, press 1× · Grip: exit",
      canvas.width / 2,
      125,
      canvas.width - 16,
    );
    labelTexture.needsUpdate = true;
  }

  return {
    group,
    hitArea,
    /** The played part and the label for `current` of `duration`, and the marker at `hover`. */
    update(current: number, duration: number, hover: { fraction: number; seconds: number } | undefined) {
      const fraction = duration > 0 ? Math.min(1, Math.max(0, current / duration)) : 0;
      fill.scale.x = Math.max(0.0001, fraction * BAR_WIDTH);
      (track.material as MeshBasicMaterial).opacity = hover === undefined ? 0.3 : 0.45;
      marker.visible = hover !== undefined;
      if (hover !== undefined) marker.position.x = (hover.fraction - 0.5) * BAR_WIDTH;
      drawLabel(`${clock(current)} / ${clock(duration)}`, hover === undefined ? "" : `Jump to ${clock(hover.seconds)}`);
    },
    dispose() {
      for (const item of disposables) item.dispose();
    },
  };
}

/**
 * The headset's message panel: a dark card with up to three wrapped lines of text,
 * drawn on a canvas — the page's own overlay can't be seen in a headset. Local +Z faces
 * the viewer, like the seek bar's.
 */
function createHeadsetMessage() {
  const group = new Group();
  group.visible = false;
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 256;
  const context = canvas.getContext("2d");
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const geometry = new PlaneGeometry(MESSAGE_WIDTH, (MESSAGE_WIDTH * canvas.height) / canvas.width);
  const material = new MeshBasicMaterial({ map: texture, transparent: true, depthTest: false });
  const mesh = new Mesh(geometry, material);
  mesh.renderOrder = 11;
  group.add(mesh);

  /** Greedy word wrap to the canvas width; a fourth line and beyond become "…". */
  function wrap(text: string): string[] {
    if (context === null) return [text];
    const lines: string[] = [];
    let line = "";
    for (const word of text.replace(/\s+/g, " ").trim().split(" ")) {
      const next = line === "" ? word : `${line} ${word}`;
      if (context.measureText(next).width > canvas.width - 64 && line !== "") {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    if (line !== "") lines.push(line);
    return lines.length > 3 ? [...lines.slice(0, 2), `${lines[2]}…`] : lines;
  }

  return {
    group,
    show(text: string) {
      if (context !== null) {
        context.clearRect(0, 0, canvas.width, canvas.height);
        context.fillStyle = "rgba(0,0,0,0.75)";
        context.beginPath();
        context.roundRect(0, 0, canvas.width, canvas.height, 32);
        context.fill();
        context.font = "500 52px system-ui, sans-serif";
        context.fillStyle = "#ffffff";
        context.textAlign = "center";
        context.textBaseline = "middle";
        const lines = wrap(text);
        const lineHeight = 64;
        const top = canvas.height / 2 - ((lines.length - 1) * lineHeight) / 2;
        lines.forEach((value, index) => context.fillText(value, canvas.width / 2, top + index * lineHeight));
        texture.needsUpdate = true;
      }
      group.visible = true;
    },
    dispose() {
      texture.dispose();
      geometry.dispose();
      material.dispose();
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
