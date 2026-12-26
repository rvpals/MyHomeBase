"use client";

// The tabs of a one-screen module (new_module_ui.md, §4).
//
// Each tab is a LINK to a route the module already has. Only the active tab's content
// is mounted, because only the current route renders; this component decides which
// tabs exist and draws them. Every rule about the list (opening, dedupe, the href a
// tab remembers, who takes over when one closes, cleaning a stored list) lives in
// `@/lib/module-tabs`, and this file only feeds it the location and writes the result
// to sessionStorage.
//
// Two exports, because two places need the list:
//   - `ModuleTabsProvider` owns it. It wraps the whole one-screen frame, so a page
//     inside can ask to close its own tab (the editor's Save and Cancel do).
//   - `ModuleTabBar` draws it, as raised buttons, after a small blue dot that goes back
//     to the application home screen (the menu has no Home item since 2026-12-25).
// `useModuleTabs()` returns `null` outside a provider, so a view shared with a module
// that isn't one-screen can fall back to its old navigation.

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";
import { getIconSlot, sectionSlotId } from "@/lib/icons";
import {
  PINNED_TAB_KEY,
  closeTab,
  matchLocation,
  parseStoredTabs,
  serializeTabs,
  syncLocation,
  tabStorageKey,
  type TabRoute,
  type TabState,
} from "@/lib/module-tabs";
import { ModuleIcon } from "./module-icons";
import { SlotIcon } from "./slot-icon";
import { TreeIcon } from "./tree-icons";
import { useStoredValue, writeStoredValue } from "./use-stored-value";

/** A route a tab can stand for, with what its tab shows. */
export interface ModuleTabRoute extends TabRoute {
  label: string;
  /** Tree-icon concept, drawn when the route has no section slot (the editors). */
  icon?: string;
  /** True for a section, whose icon is its `<namespace>_section_<id>` slot. */
  isSection?: boolean;
}

interface ModuleTabsContextValue {
  state: TabState;
  routes: ModuleTabRoute[];
  close: (key: string, options?: CloseTabOptions) => void;
  /**
   * Closes the tab the reader is on and goes where `closeTab` says: the opener for an
   * editor, else a neighbour. On the pinned tab (or off any tab) it goes to the root.
   */
  closeCurrentTab: (options?: CloseTabOptions) => void;
}

export interface CloseTabOptions {
  /**
   * Replace the history entry instead of pushing one: after a save, so Back doesn't
   * land on the form that was just saved (the Journal's New Entry, a clone above all).
   */
  replace?: boolean;
}

const ModuleTabsContext = createContext<ModuleTabsContextValue | null>(null);

export function useModuleTabs(): ModuleTabsContextValue | null {
  return useContext(ModuleTabsContext);
}

export interface ModuleTabsProviderProps {
  moduleSlug: string;
  /** The module root, `/modules/<slug>`: the pinned tab's route. */
  rootPath: string;
  routes: ModuleTabRoute[];
  children: ReactNode;
}

export function ModuleTabsProvider({ moduleSlug, rootPath, routes, children }: ModuleTabsProviderProps) {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const router = useRouter();
  const href = search === "" ? pathname : `${pathname}?${search}`;
  const storageKey = tabStorageKey(moduleSlug);
  const raw = useStoredValue(storageKey, "session");

  // A tab just closed while the reader still stands on its route: the navigation
  // away hasn't landed, and without this the sync below would re-add it at once.
  // Dropped as soon as the location moves (React's "adjust state while rendering").
  const [justClosed, setJustClosed] = useState<{ key: string; href: string } | null>(null);
  if (justClosed && justClosed.href !== href) setJustClosed(null);
  const suppressKey = justClosed?.href === href ? justClosed.key : undefined;

  // Derived during render, so the current location's tab is on the very first paint.
  // The server and the hydrating client both see `raw === null` here, so they agree.
  const state = useMemo(
    () =>
      syncLocation(
        parseStoredTabs(raw, routes, rootPath),
        routes,
        matchLocation(routes, rootPath, pathname, search),
        href,
        suppressKey,
      ),
    [raw, routes, rootPath, pathname, search, href, suppressKey],
  );

  const serialized = serializeTabs(state);
  useEffect(() => {
    if (serialized !== raw) writeStoredValue(storageKey, serialized, "session");
  }, [serialized, raw, storageKey]);

  const value = useMemo<ModuleTabsContextValue>(() => {
    function close(key: string, options?: CloseTabOptions) {
      const result = closeTab(state, key);
      writeStoredValue(storageKey, serializeTabs(result.state), "session");
      if (result.navigateTo) {
        setJustClosed({ key, href });
        if (options?.replace) router.replace(result.navigateTo);
        else router.push(result.navigateTo);
      }
    }
    function closeCurrentTab(options?: CloseTabOptions) {
      const current = matchLocation(routes, rootPath, pathname, search);
      if (!current || current.key === PINNED_TAB_KEY) {
        if (options?.replace) router.replace(rootPath);
        else router.push(rootPath);
        return;
      }
      close(current.key, options);
    }
    return { state, routes, close, closeCurrentTab };
  }, [state, routes, rootPath, pathname, search, href, storageKey, router]);

  return <ModuleTabsContext.Provider value={value}>{children}</ModuleTabsContext.Provider>;
}

export interface ModuleTabBarProps {
  moduleSlug: string;
  moduleName: string;
  /** The module's own icon (`sys_modules.icon`), for the pinned tab. */
  moduleIcon: string;
  iconNamespace: string;
  /**
   * The application home screen. Drawn as the small blue dot before the tabs: the one
   * way back out of the module, since the menu no longer carries a Home item.
   */
  homeHref: string;
  className?: string;
}

const tabIconClass = "h-[0.9375rem] w-[0.9375rem] shrink-0";

export function ModuleTabBar({
  moduleSlug,
  moduleName,
  moduleIcon,
  iconNamespace,
  homeHref,
  className = "",
}: ModuleTabBarProps) {
  const context = useModuleTabs();
  const activeRef = useRef<HTMLDivElement>(null);
  const activeKey = context?.state.activeKey;
  // The tabs already there when this bar mounted. Moving between the module root and a
  // section renders a different page, which remounts the bar; without this every tab
  // would replay its arrival animation on every click. Only a tab opened since mount
  // animates (`data-new`).
  const [mountedKeys] = useState(() => new Set(context?.state.tabs.map((tab) => tab.key) ?? []));

  // Keep the active tab in view when the bar scrolls sideways (a phone, many tabs).
  // The bar's own scrollLeft, not `scrollIntoView`, which would also scroll the PAGE
  // up to the bar. `.module-tabs` is `position: relative`, so offsetLeft is measured
  // from it.
  useEffect(() => {
    const tab = activeRef.current;
    const bar = tab?.closest<HTMLElement>(".module-tabs");
    if (!tab || !bar) return;
    const left = tab.offsetLeft;
    const right = left + tab.offsetWidth;
    if (left < bar.scrollLeft) bar.scrollLeft = left;
    else if (right > bar.scrollLeft + bar.clientWidth) bar.scrollLeft = right - bar.clientWidth;
  }, [activeKey]);

  if (!context) return null;
  const { state, routes, close } = context;

  return (
    // The dot sits OUTSIDE the scrolling strip, so on a phone it stays put while the
    // tabs scroll sideways under it. A link, not a tab: it leaves the module, so it
    // stays out of the tablist.
    <div className={`module-tabs-row ${className}`}>
      <Link
        href={homeHref}
        aria-label="Home"
        title="Home: back to the application home screen"
        className="module-home-dot-link focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
      >
        <span className="module-home-dot" aria-hidden />
      </Link>
      <nav aria-label="Open screens" className="module-tabs">
        <div role="tablist" className="flex items-center gap-1.5">
          {state.tabs.map((tab) => {
            const pinned = tab.key === PINNED_TAB_KEY;
            const route = pinned ? undefined : routes.find((candidate) => candidate.id === tab.routeId);
            const label = pinned ? moduleName : (route?.label ?? tab.routeId);
            const active = tab.key === state.activeKey;
            const slot = route?.isSection ? getIconSlot(sectionSlotId(iconNamespace, route.id)) : undefined;

            // Middle-click closes, as in a browser. preventDefault stops the link
            // opening in a new browser tab instead.
            const onAuxClick = (event: MouseEvent) => {
              if (event.button !== 1 || pinned) return;
              event.preventDefault();
              close(tab.key);
            };

            return (
              <div
                key={tab.key}
                ref={active ? activeRef : undefined}
                className="module-tab card-raised card-raised-hover"
                data-active={active ? "" : undefined}
                data-pinned={pinned ? "" : undefined}
                data-new={mountedKeys.has(tab.key) ? undefined : ""}
                onAuxClick={onAuxClick}
              >
                <Link
                  href={tab.href}
                  role="tab"
                  aria-selected={active}
                  title={pinned ? `${moduleName}: always open` : label}
                  className="module-tab-link focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
                >
                  <span className="module-tab-icon">
                    {pinned ? (
                      <ModuleIcon slug={moduleSlug} name={moduleIcon} className={tabIconClass} />
                    ) : slot ? (
                      <SlotIcon slot={slot} className={tabIconClass} />
                    ) : (
                      <TreeIcon name={route?.icon} className={tabIconClass} />
                    )}
                  </span>
                  <span className="truncate">{label}</span>
                </Link>
                {!pinned && (
                  <button
                    type="button"
                    onClick={() => close(tab.key)}
                    aria-label={`Close ${label}`}
                    title={`Close ${label}`}
                    className="module-tab-close focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className="h-3.5 w-3.5" aria-hidden>
                      <path d="M6 6l12 12M18 6L6 18" />
                    </svg>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
