// The one-screen home's routes (migration 0220's `one-screen` layout).
//
// Today is `/` itself, the pinned tab. A system opens as a closable tab at
// `/systems/<id>`. Deliberately not `/home/...`: the navigation tree documents that
// `/home` is no route (HOME_SECTION in src/lib/navigation/tree.ts), and a prefix that
// sometimes resolves would be a trap.

import type { HomeSystemId } from "@/lib/home-systems";

export const HOME_ROOT_PATH = "/";

export function homeSystemHref(id: HomeSystemId): string {
  return `/systems/${id}`;
}

/**
 * The slot a system's tab, menu entry and tile draw: shipped with the Control Center.
 *
 * Tools draws the retired Workbench panel's slot, re-pointed rather than renamed
 * because the id is persisted against uploads — see `homescreen_system_workbench`.
 */
export function homeSystemSlotId(id: HomeSystemId): string {
  return id === "tools" ? "homescreen_system_workbench" : `homescreen_system_${id}`;
}
