"use client";

// Home, the bell and the profile menu of a one-screen module, pinned to the top-right
// corner (new_module_ui.md, §1; design.md → "The floating layer"). Home joined
// 2026-12-26, replacing the blue dot before the tabs.
//
// **The one sanctioned exception to the closed list of floating surfaces.** A
// one-screen module draws no header, and the profile menu is the way to log out, so it
// has to live somewhere a reader can't lose it. It is NOT a `FLOATING_COMPONENTS`
// entry, on purpose: those can be switched off on Account → Floating Components and
// open as windows, and a profile menu that can be switched off is a screen with no way
// to log out. Approved 2026-12-24. Don't use this for anything else.
//
// Position is `.floating-utility-cluster` in globals.css (top-right, clear of the
// notch and of a top personal toolbar). A floating puck docked top-right moves down to
// clear it; that rule is in globals.css too.

import type { ReactNode } from "react";

export interface FloatingUtilityClusterProps {
  /** Home, the message bell (`MessageQueueHost`, renders nothing for a non-admin) and the profile menu. */
  children: ReactNode;
  className?: string;
}

export function FloatingUtilityCluster({ children, className = "" }: FloatingUtilityClusterProps) {
  return (
    <div
      role="toolbar"
      aria-label="Account and messages"
      className={`floating-utility-cluster card-raised flex items-center gap-1 rounded-full border border-line bg-paper-raised p-1 ${className}`}
    >
      {children}
    </div>
  );
}
