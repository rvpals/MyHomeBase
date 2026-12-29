// Which home screen `/` draws -- the `home_screen_layout` application setting
// (migration 0220). One household-wide switch, Administration -> Configuration ->
// Application -> Home screen layout:
//
//   - `classic`    -- the original home screen: the navigation tree, the widget grid,
//                     Dashboard Widgets. Unchanged; kept as the fallback.
//   - `one-screen` -- Home drawn like a one-screen module: hero, systems menu, tabs.
//                     See docs/mockups/home-one-screen.html.
//
// ## Fails towards classic
//
// Only the exact value `one-screen` (trimmed, any case) picks the new layout. A missing
// row, a blank or a typo all read as classic: the classic screen is the known-good page,
// so a misread lands on it rather than on the newer one.

export const HOME_SCREEN_LAYOUT_SETTING_KEY = "home_screen_layout";

export const HOME_SCREEN_LAYOUTS = ["classic", "one-screen"] as const;
export type HomeScreenLayout = (typeof HOME_SCREEN_LAYOUTS)[number];

/** Classic. A fresh install, and "Reset to Default", both show the original screen. */
export const DEFAULT_HOME_SCREEN_LAYOUT: HomeScreenLayout = "classic";

export const HOME_SCREEN_LAYOUT_DESCRIPTION =
  "Which home screen everyone sees: classic (the original, with the navigation tree and widget grid) or one-screen (drawn like a module, with the systems menu and tabs).";

/** Reads the switch from the settings rows. Anything but `one-screen` is classic. */
export function resolveHomeScreenLayout(rows: { key: string; value: string }[]): HomeScreenLayout {
  const stored = rows.find((row) => row.key === HOME_SCREEN_LAYOUT_SETTING_KEY);
  if (stored === undefined) return DEFAULT_HOME_SCREEN_LAYOUT;
  return stored.value.trim().toLowerCase() === "one-screen" ? "one-screen" : "classic";
}

/**
 * The stored spelling of a layout. Anything that isn't `one-screen` stores `classic`,
 * so a server action handed a stray POST value can't write a third spelling.
 */
export function homeScreenLayoutValue(layout: unknown): HomeScreenLayout {
  return layout === "one-screen" ? "one-screen" : "classic";
}
