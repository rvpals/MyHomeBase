"use client";

import { ViewportSwitch } from "./viewport-switch";

// What a Full-mode-only module shows in the Compact layout, in place of its screen.
//
// Rendered by `TwoTierShell` for any module `isFullModeOnlyModule` names, so a module
// never builds its own. Reached only by a URL — a bookmark, a shortcut, the startup
// module — because the module is already left out of every Compact module list.
//
// The way out is the app's own layout switch, not a link: the reader is in Compact
// either because the screen is narrow or because they pinned it, and the switch is
// the one control that changes that (and pins the choice, as it does in the top bar).

export interface FullModeOnlyNoticeProps {
  /** The module's short name, as the admin set it. */
  moduleName: string;
  /** Whether the layout is pinned — passed through to the switch, which shows it. */
  viewportPinned: boolean;
}

export function FullModeOnlyNotice({ moduleName, viewportPinned }: FullModeOnlyNoticeProps) {
  return (
    <div className="mx-auto mt-8 flex max-w-md flex-col items-center gap-3 rounded-xl border border-dashed border-line p-6 text-center">
      <p className="font-display text-lg text-ink">{moduleName} is available in Full mode only</p>
      <p className="text-sm text-muted">
        Its screens are built for a wide window. Switch to the full layout to use it, or pick another module from the
        bar below.
      </p>
      <ViewportSwitch
        pinned={viewportPinned}
        className="inline-flex items-center gap-1.5 rounded-full border border-line px-4 py-2 text-sm font-semibold text-ink transition-colors hover:bg-brass-soft hover:text-brass-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass disabled:opacity-50"
      />
    </div>
  );
}
