"use client";

// The box a 3D walk-through draws into (2026-12-31), shared by Picture Gallery →
// Exhibitions and Video Library → Library View: the focusable frame the Walkthrough
// Engine's canvas fills, and everything over it — the room's name top-left, the
// module's buttons top-right with "Go to VR" after them, the first-visit hint and the
// in-headset hint along the bottom, and the loading cover until the first frame.
//
// "Go to VR" shows only when this browser can open a headset session (asked once, on
// mount). The click asks for the session synchronously — a browser grants a headset
// only inside the click — and hands it to `vr.onEnter`, which gives it to the engine.
//
// Narrow behaviour: the same box on a phone, a little shorter (`max-lg:` heights); the
// buttons wrap. Everything sits inside the box, absolutely placed, never `fixed`, so a
// walk-through adds no surface to the shell's floating layer.

import { useEffect, useState, type ReactNode, type RefObject } from "react";
import { Button } from "@/components/button";

export interface WalkthroughBoxProps {
  /** The engine's container: `createWalkthrough(containerRef.current, …)`. */
  containerRef: RefObject<HTMLDivElement | null>;
  /** What the box is and how to move, for a screen reader. */
  ariaLabel: string;
  /** The room the visitor is in. */
  roomName: string;
  /** After the name: "Room 2 of 5", and anything the module adds. */
  roomDetail: string;
  /** The module's own buttons, top-right (Leave; a button per room). */
  actions?: ReactNode;
  /** The first-visit hint, until the first drag, tap or key. */
  hint: string;
  hasInteracted: boolean;
  /** False until the first frame is drawn. */
  isReady: boolean;
  /** The loading cover's text: "Loading the library in 3D…". */
  loadingText: string;
  vr: {
    /** Hands the headset session to the engine (`walkthrough.enterVr`). */
    onEnter: (session: XRSession) => void;
    isInVr: boolean;
    /** What the button's tooltip says: "Walk the library in your VR headset". */
    title: string;
    /** Shown while in the headset: how to move, and how to come back. */
    hint: string;
  };
  /** A taller box, for a walk-through that is the whole screen. */
  isTall?: boolean;
  /** Drawn over the scene, inside the box (a book, a viewer). */
  children?: ReactNode;
}

export function WalkthroughBox({
  containerRef,
  ariaLabel,
  roomName,
  roomDetail,
  actions,
  hint,
  hasInteracted,
  isReady,
  loadingText,
  vr,
  isTall = false,
  children,
}: WalkthroughBoxProps) {
  const [canVr, setCanVr] = useState(false);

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

  const goToVr = () => {
    if (navigator.xr === undefined) return;
    navigator.xr
      .requestSession("immersive-vr", { optionalFeatures: ["local-floor"] })
      .then((session) => vr.onEnter(session))
      .catch(() => undefined);
  };

  const height = isTall ? "h-[75vh] min-h-[420px] max-lg:h-[68vh]" : "h-[70vh] min-h-[360px] max-lg:h-[62vh]";

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      aria-label={ariaLabel}
      className={`relative overflow-hidden rounded-lg border border-line bg-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass ${height}`}
    >
      <div className="pointer-events-none absolute left-3 top-3 z-10 rounded-md bg-paper/85 px-3 py-1.5 text-sm text-ink shadow-sm">
        <span className="font-display">{roomName}</span>
        <span className="ml-2 text-muted max-lg:block max-lg:ml-0 max-lg:text-xs">{roomDetail}</span>
      </div>
      <div className="absolute right-3 top-3 z-10 flex max-w-[55%] flex-wrap justify-end gap-1.5">
        {actions}
        {canVr && (
          <Button size="sm" variant="secondary" onClick={goToVr} disabled={vr.isInVr} title={vr.title}>
            {vr.isInVr ? "In VR" : "Go to VR"}
          </Button>
        )}
      </div>
      {vr.isInVr && (
        <p
          role="status"
          className="pointer-events-none absolute inset-x-3 bottom-3 z-10 rounded-md bg-paper/90 px-3 py-1.5 text-center text-sm text-ink"
        >
          {vr.hint}
        </p>
      )}
      {!hasInteracted && !vr.isInVr && (
        <p className="pointer-events-none absolute inset-x-3 bottom-3 z-10 rounded-md bg-paper/85 px-3 py-1.5 text-center text-xs text-muted">
          {hint}
          <span className="max-lg:hidden"> · W A S D or the arrow keys move you</span>
        </p>
      )}
      {!isReady && (
        <div
          role="status"
          className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-paper text-sm text-muted"
        >
          <span aria-hidden="true" className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-brass" />
          {loadingText}
        </div>
      )}
      {children}
    </div>
  );
}
