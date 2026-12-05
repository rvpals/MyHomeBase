// Modules that are offered only in the Full layout, never in Compact.
//
// Pure, with no imports, so a client component may import this leaf directly — the
// rule is applied on the client, for the reason the toolbars' `fullModeOnly` is: a
// reader can pin the Compact layout on a wide window, and `useIsCompact()` is the one
// value the whole app agrees on.
//
// In Compact, a module listed here is left out of every module list (the bottom bar,
// the home carousel, the Systems card), and its own screens show a notice offering the
// switch to Full rather than the module.
//
// The Video Library is here by Min's decision (2026-12-04): its screens are wide
// grids, a frame grabber and multi-GB VR files filed from a NAS folder — a desk job.

export const FULL_MODE_ONLY_MODULE_SLUGS: readonly string[] = ["video-library"];

export function isFullModeOnlyModule(slug: string): boolean {
  return FULL_MODE_ONLY_MODULE_SLUGS.includes(slug);
}

/** The items a module list should show in a layout: all of them in Full, fewer in Compact. */
export function modulesForLayout<T>(items: readonly T[], slugOf: (item: T) => string, isCompact: boolean): T[] {
  return isCompact ? items.filter((item) => !isFullModeOnlyModule(slugOf(item))) : [...items];
}
