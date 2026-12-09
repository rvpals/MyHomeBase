"use client";

// What the two force-directed graph views (`LocationGraphView`, `TaxonomyGraphView`)
// both draw with: the canvas's theme colours and the shared tuning constants. Each
// view keeps its own simulation input, drawing and list.

import { useCallback, useEffect, useState } from "react";

/** Node radius in graph units, before zoom. Grows a little with degree. */
export const BASE_RADIUS = 6;
export const MAX_RADIUS = 16;

/** Zoom limits. Past these the picture is either a smear or one dot. */
export const MIN_ZOOM = 0.2;
export const MAX_ZOOM = 4;

/**
 * Below this much kinetic energy the layout has settled and the loop stops.
 *
 * Stopping matters: a force simulation that keeps running redraws an identical
 * picture sixty times a second forever, which on a laptop is a fan spinning up
 * for nothing.
 */
export const REST_ENERGY = 0.05;

/**
 * Frames to run before giving up on settling.
 *
 * A dense graph can jitter below the rest threshold without ever crossing it;
 * this stops the loop anyway, because a layout still twitching after ten seconds
 * is not going to improve.
 */
export const MAX_FRAMES = 600;

/** How far the pointer may move between down and up and still count as a click. */
export const CLICK_SLOP = 4;

export interface GraphThemeColors {
  brass: string;
  brassDark: string;
  ink: string;
  line: string;
  paper: string;
}

const FALLBACK_COLORS: GraphThemeColors = {
  brass: "#b9975b",
  brassDark: "#8a6f3e",
  ink: "#e8e3d8",
  line: "#3a3a3a",
  paper: "#1a1a1a",
};

/**
 * The theme's colours, resolved to values canvas can use.
 *
 * Canvas takes no CSS classes, so the tokens have to be read off `:root` at
 * runtime. Re-read whenever the theme changes rather than once per mount: this
 * app swaps themes live, and a cached brass would leave the graph drawn in the
 * previous theme's accent until something else forced a remount. The fallbacks
 * only apply on the server, where there is no computed style to read.
 */
export function useThemeColors(): GraphThemeColors {
  const read = useCallback((): GraphThemeColors => {
    if (typeof window === "undefined") return FALLBACK_COLORS;
    const styles = getComputedStyle(document.documentElement);
    const token = (name: string, fallback: string) =>
      styles.getPropertyValue(name).trim() || fallback;
    return {
      brass: token("--brass", FALLBACK_COLORS.brass),
      brassDark: token("--brass-dark", FALLBACK_COLORS.brassDark),
      ink: token("--ink", FALLBACK_COLORS.ink),
      line: token("--line", FALLBACK_COLORS.line),
      paper: token("--paper", FALLBACK_COLORS.paper),
    };
  }, []);

  const [colors, setColors] = useState(read);

  useEffect(() => {
    // The theme is swapped by setting attributes on <html>, so that is what we
    // watch. Cheaper and more reliable than polling the computed style.
    const observer = new MutationObserver(() => setColors(read()));
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "class", "style"],
    });
    // Computed style is unknowable during render (no `window` on the server), so
    // the first real read has to happen after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- computed theme colours are browser-only and absent on the server; this is the first read, and the observer above handles every later one.
    setColors(read());
    return () => observer.disconnect();
  }, [read]);

  return colors;
}
