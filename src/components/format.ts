// Small display formatters several screens repeated verbatim. Presentation only:
// a screen calls these to print a value it already has.

/** A point as `lat, lng` to five places (about a metre), e.g. `40.34957, -74.65943`. */
export function formatCoords(latitude: number, longitude: number): string {
  return `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
}

/**
 * A game timer's whole seconds as `m:ss`, e.g. `75` → `1:15`. Minutes are not
 * capped, so an hour reads `60:00`. The CLI's play queue prints hours too and keeps
 * its own.
 */
export function formatClock(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}
