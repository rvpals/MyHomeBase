// The tab list of a one-screen module (see new_module_ui.md, "Tabs").
//
// A one-screen module shows its sections as closable tabs under the hero. Each tab is
// a link to the section's existing route, so this file never renders or loads
// anything: it decides which tabs exist, which one is active, and where to go when one
// closes. The component (`ModuleTabBar`) reads the location, calls these functions and
// writes the result to sessionStorage.
//
// Pure: data in, data out. No storage, no router, no React.

import { z } from "zod";

/** The key of the pinned home tab. Always `tabs[0]`, never closable. */
export const PINNED_TAB_KEY = "main";

/**
 * One route a tab can stand for.
 *
 * A section is `{ id: "tree", path: "/modules/documents/tree" }`. An editor route that
 * can be open more than once at a time names the query param that tells its tabs apart:
 * `{ id: "edit", path: "/modules/documents/edit", keyParam: "edit" }` gives `edit:12`
 * and `edit:40` as two tabs.
 *
 * `returnsToOpener`: closing the tab goes back to the tab that was active when it
 * opened, rather than to its neighbour. Editors set it, so Save or Cancel lands you
 * where you started the edit.
 */
export interface TabRoute {
  id: string;
  path: string;
  keyParam?: string;
  returnsToOpener?: boolean;
  /**
   * `"prefix"`: the route is `path/<one segment>`, a record's own page such as the
   * Journal's `/modules/journal/entries/12`. Never `path` itself, which may well be a
   * section (Entries). One tab whatever the segment, so paging Previous/Next through
   * records moves that tab rather than opening one per record.
   */
  match?: "exact" | "prefix";
}

/** Whether `pathname` is one segment under a prefix route's `path`. */
function isUnderPrefix(path: string, pathname: string): boolean {
  if (!pathname.startsWith(`${path}/`)) return false;
  const rest = pathname.slice(path.length + 1);
  return rest !== "" && !rest.includes("/");
}

export interface OpenTab {
  /** Unique within the list: the route id, plus `:<value>` for a `keyParam` route. */
  key: string;
  routeId: string;
  /** The full URL the tab was last on, query string included. */
  href: string;
  /** For a `returnsToOpener` route: the tab that was active when this one opened. */
  openerKey?: string;
}

export interface TabState {
  tabs: OpenTab[];
  activeKey: string;
}

export interface LocationMatch {
  key: string;
  routeId: string;
}

/** A fresh list: only the pinned tab, pointing at the module root. */
export function initialTabState(rootPath: string): TabState {
  return {
    tabs: [{ key: PINNED_TAB_KEY, routeId: PINNED_TAB_KEY, href: rootPath }],
    activeKey: PINNED_TAB_KEY,
  };
}

/**
 * Which tab the current location is, or `undefined` when it is none of this module's.
 *
 * `search` is the query string without the leading `?` (what `URLSearchParams` prints).
 * A `keyParam` route with the param missing still matches, keyed by the bare route id:
 * that is the editor opened with no record, which is still one tab.
 */
export function matchLocation(
  routes: readonly TabRoute[],
  rootPath: string,
  pathname: string,
  search: string,
): LocationMatch | undefined {
  if (pathname === rootPath) return { key: PINNED_TAB_KEY, routeId: PINNED_TAB_KEY };
  // Exact routes first: a prefix route's own path is usually a section's.
  const route =
    routes.find((candidate) => candidate.match !== "prefix" && candidate.path === pathname) ??
    routes.find((candidate) => candidate.match === "prefix" && isUnderPrefix(candidate.path, pathname));
  if (!route) return undefined;
  if (!route.keyParam) return { key: route.id, routeId: route.id };
  const value = new URLSearchParams(search).get(route.keyParam);
  return { key: value ? `${route.id}:${value}` : route.id, routeId: route.id };
}

/**
 * The list once the reader is at `match` / `href`.
 *
 * - A location with no tab gets one, appended at the end, and becomes active.
 * - A location that has a tab updates that tab's remembered href and activates it.
 * - `suppressKey` is a tab that was just closed while the reader is still standing on
 *   its route (the navigation away hasn't landed yet). It is NOT re-added, or closing
 *   the active tab would bring it straight back.
 *
 * Returns the same object when nothing changed, so a caller can skip a storage write.
 */
export function syncLocation(
  state: TabState,
  routes: readonly TabRoute[],
  match: LocationMatch | undefined,
  href: string,
  suppressKey?: string,
): TabState {
  if (!match || match.key === suppressKey) return state;
  const existing = state.tabs.find((tab) => tab.key === match.key);
  if (existing) {
    if (existing.href === href && state.activeKey === match.key) return state;
    return {
      tabs: state.tabs.map((tab) => (tab.key === match.key ? { ...tab, href } : tab)),
      activeKey: match.key,
    };
  }
  const route = routes.find((candidate) => candidate.id === match.routeId);
  const tab: OpenTab = { key: match.key, routeId: match.routeId, href };
  if (route?.returnsToOpener) tab.openerKey = state.activeKey;
  return { tabs: [...state.tabs, tab], activeKey: match.key };
}

/**
 * Closes `key`. `navigateTo` is set only when the closed tab was the active one: the
 * href of the tab that takes over.
 *
 * Who takes over: the opener, for a `returnsToOpener` tab whose opener is still open;
 * otherwise the tab to its right, else the one to its left (what a browser does). The
 * pinned tab can't be closed, and an unknown key changes nothing.
 */
export function closeTab(
  state: TabState,
  key: string,
): { state: TabState; navigateTo?: string } {
  const index = state.tabs.findIndex((tab) => tab.key === key);
  if (index <= 0) return { state };
  const closing = state.tabs[index];
  const tabs = state.tabs.filter((tab) => tab.key !== key);
  if (state.activeKey !== key) return { state: { tabs, activeKey: state.activeKey } };

  const opener = closing.openerKey ? tabs.find((tab) => tab.key === closing.openerKey) : undefined;
  const next = opener ?? tabs[index] ?? tabs[index - 1];
  return { state: { tabs, activeKey: next.key }, navigateTo: next.href };
}

/**
 * Moves `key` so it ends up at `toIndex` in the list (the reader dragged it there).
 *
 * The pinned tab never moves and nothing goes in front of it, so `toIndex` is clamped
 * to 1..last. An unknown key, the pinned tab, or a move to where the tab already is
 * returns the same object, so a caller can skip a storage write. The active tab and
 * every tab's href and opener are unchanged: only the order is.
 */
export function moveTab(state: TabState, key: string, toIndex: number): TabState {
  const from = state.tabs.findIndex((tab) => tab.key === key);
  if (from <= 0 || !Number.isFinite(toIndex)) return state;
  const to = Math.min(Math.max(Math.trunc(toIndex), 1), state.tabs.length - 1);
  if (to === from) return state;
  const tabs = [...state.tabs];
  const [moving] = tabs.splice(from, 1);
  tabs.splice(to, 0, moving);
  return { tabs, activeKey: state.activeKey };
}

const storedTabSchema = z.object({
  key: z.string().min(1),
  routeId: z.string().min(1),
  href: z.string().startsWith("/"),
  openerKey: z.string().optional(),
});

const storedStateSchema = z.object({
  tabs: z.array(storedTabSchema),
  activeKey: z.string(),
});

/**
 * Reads a stored list back, trusting nothing.
 *
 * Unparseable or missing → a fresh list. Tabs whose route no longer exists (a section
 * renamed or removed) are dropped, as are tabs whose href has left the module, so a
 * stale entry can't leave a dead tab. The pinned tab is always first, whatever was
 * stored; an active key that no longer exists falls back to it.
 */
export function parseStoredTabs(
  raw: string | null,
  routes: readonly TabRoute[],
  rootPath: string,
): TabState {
  const fresh = initialTabState(rootPath);
  if (!raw) return fresh;
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return fresh;
  }
  const parsed = storedStateSchema.safeParse(json);
  if (!parsed.success) return fresh;

  const known = new Set(routes.map((route) => route.id));
  const inModule = (href: string) => href === rootPath || href.startsWith(`${rootPath}/`) || href.startsWith(`${rootPath}?`);
  const storedPinned = parsed.data.tabs.find((tab) => tab.key === PINNED_TAB_KEY);
  const pinned: OpenTab = {
    key: PINNED_TAB_KEY,
    routeId: PINNED_TAB_KEY,
    href: storedPinned && inModule(storedPinned.href) ? storedPinned.href : rootPath,
  };

  const seen = new Set<string>([PINNED_TAB_KEY]);
  const rest: OpenTab[] = [];
  for (const tab of parsed.data.tabs) {
    if (seen.has(tab.key) || !known.has(tab.routeId) || !inModule(tab.href)) continue;
    seen.add(tab.key);
    rest.push(tab.openerKey ? { ...tab } : { key: tab.key, routeId: tab.routeId, href: tab.href });
  }

  const tabs = [pinned, ...rest];
  const activeKey = seen.has(parsed.data.activeKey) ? parsed.data.activeKey : PINNED_TAB_KEY;
  return { tabs, activeKey };
}

/** The string `parseStoredTabs` reads back. */
export function serializeTabs(state: TabState): string {
  return JSON.stringify(state);
}

/** The sessionStorage key for one module's tabs. */
export function tabStorageKey(moduleSlug: string): string {
  return `myhomebase:module-tabs:${moduleSlug}`;
}
