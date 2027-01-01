"use client";

// The chrome of a one-screen module (new_module_ui.md).
//
// Replaces `TwoTierShell` for a module that has been converted: no navigation tree, no
// compact bottom bar, no breadcrumb header. In their place:
//
//   hero       one row: module icon, name, the description as a `PopUpHint` green dot,
//              the spin-out menu (`ModuleMenuFan`), the module's own `heroActions`
//              (Journal's search), and on the right its `heroSummary` line and
//              `heroPrimaryAction` button (2026-12-26)
//   tab bar    `ModuleTabBar`: the pinned home tab, then one closable tab per section
//   cluster    `FloatingUtilityCluster`: Home (back to the application home screen),
//              bell, profile menu, pinned top-right
//
// then the current route's content. What this does NOT replace: the floating layer,
// the music player, toasts and personal toolbars all live above the shell and carry on.
//
// `<html data-shell="one-screen">` tells globals.css to reserve no side column and no
// bottom bar: a fourth value next to `two-tier`, `tree` and `horizontal`, for the same
// reason those are separate (the reservations must never stack).

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { getIconSlot } from "@/lib/icons";
import { FloatingUtilityCluster } from "./floating-utility-cluster";
import { ModuleIcon } from "./module-icons";
import { ModuleMenuFan, type ModuleMenuGroup, type ModuleMenuItem } from "./module-menu-fan";
import { ModuleTabBar, ModuleTabsProvider, type ModuleTabRoute } from "./module-tab-bar";
import { UserMenu } from "./nav-menus";
import { NavPendingProvider, NavProgressBar } from "./nav-pending";
import { PopUpHint } from "./popup-hint";
import { SlotIcon } from "./slot-icon";

/**
 * "The way home", the same slot the navigation tree's Home row uses: one slot for
 * one meaning, whatever shape the navigation takes (see its note in slots.ts).
 */
const HOME_SLOT = getIconSlot("chrome_tree_home")!;

export interface OneScreenFrameProps {
  module: {
    slug: string;
    name: string;
    icon: string;
    /** What the module is for: the green hint dot beside the name. None, no dot. */
    description?: string;
  };
  /** The module's icon-slot namespace. Required, never guessed from the slug. */
  iconNamespace: string;
  /** The application home screen: the Home button in the floating cluster. */
  homeHref: string;
  /**
   * The pinned tab's route. Default `/modules/<slug>`; the one-screen home passes `/`.
   */
  rootPath?: string;
  /**
   * The hero's heading, when it should read differently from `module.name` (which
   * still names the pinned tab and the menu). The one-screen home's greeting.
   */
  heroTitle?: string;
  /**
   * True on the home screen itself: the cluster's Home button is drawn lit, as the
   * current page, rather than as a way back.
   */
  atHome?: boolean;
  /**
   * Module-specific controls right after the menu button, on every tab (the Journal's
   * search). Rendered as flex items of the hero row: a fragment's pieces can each
   * place themselves, e.g. a form that takes `max-lg:order-last max-lg:basis-full`
   * to drop to its own line on a phone.
   */
  heroActions?: ReactNode;
  /** One muted line at a glance, right of the row on desktop, under the name on a phone. */
  heroSummary?: string;
  /** The module's main action, at the row's right end ("+ New entry"). */
  heroPrimaryAction?: ReactNode;
  /** The ungrouped sections the menu offers: every one except the module's home. */
  menuItems: ModuleMenuItem[];
  /** The grouped sections, one column each in the menu. Empty for a flat module. */
  menuGroups?: ModuleMenuGroup[];
  /**
   * How the grouped menu is drawn on a phone: side-by-side columns (the default) or
   * an accordion, one group open at a time. See `ModuleMenuFan`'s `compactLayout`.
   */
  menuCompactLayout?: "columns" | "accordion";
  /** Every route a tab can stand for: those sections plus any editor routes. */
  tabRoutes: ModuleTabRoute[];
  currentUser: { id: number; fullName: string; avatarMimeType?: string; updatedAt?: string };
  showAdmin: boolean;
  logoutAction: () => Promise<void>;
  viewportPinned: boolean;
  /** Whole-app actions for the floating cluster: the message bell. */
  utilityActions?: ReactNode;
  children: ReactNode;
}

export function OneScreenFrame({
  module,
  iconNamespace,
  homeHref,
  rootPath: rootPathOverride,
  heroTitle,
  atHome = false,
  menuItems,
  menuGroups,
  menuCompactLayout,
  tabRoutes,
  currentUser,
  showAdmin,
  logoutAction,
  viewportPinned,
  utilityActions,
  heroActions,
  heroSummary,
  heroPrimaryAction,
  children,
}: OneScreenFrameProps) {
  const pathname = usePathname();
  const rootPath = rootPathOverride ?? `/modules/${module.slug}`;

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.shell = "one-screen";
    return () => {
      delete root.dataset.shell;
    };
  }, []);

  return (
    <NavPendingProvider>
      <NavProgressBar />

      <FloatingUtilityCluster>
        {/* Home first: it leaves the module, the other two act on the reader. Sized
            like the bell beside it. Replaced the blue dot before the tabs 2026-12-26. */}
        <Link
          href={homeHref}
          aria-label="Home"
          aria-current={atHome ? "page" : undefined}
          title={atHome ? "You are on Home" : "Home: back to the application home screen"}
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass ${
            atHome ? "bg-brass-soft text-brass" : "text-muted hover:bg-line/60 hover:text-ink"
          }`}
        >
          <SlotIcon slot={HOME_SLOT} className="h-4 w-4" />
        </Link>
        {utilityActions}
        <UserMenu
          currentUser={currentUser}
          showAdmin={showAdmin}
          logoutAction={logoutAction}
          viewportPinned={viewportPinned}
          isAdminRoute={pathname.startsWith("/admin")}
        />
      </FloatingUtilityCluster>

      <ModuleTabsProvider moduleSlug={module.slug} rootPath={rootPath} routes={tabRoutes}>
        {/* `relative z-[26]` lifts the hero, and with it the menu, above the page and
            above the menu's own scrim's reach. The top padding on compact leaves the
            floating cluster its own row above the name; on desktop the right padding
            keeps the row clear of it instead (Home + bell + profile, about 9.5rem).

            One row, wrapping only when it must: on a phone an open search form
            drops to its own line (`order-last basis-full`) rather than squeezing
            the name. The right-hand block takes `ml-auto`, so the empty space
            between the menu and it is what an open search field grows into. */}
        <section className="one-screen-hero relative z-[26] pt-8 pr-44 max-lg:pt-16 max-lg:pr-0">
          <div className="flex min-w-0 flex-wrap items-center gap-x-3.5 gap-y-3 max-lg:gap-x-2.5">
            {/* `relative z-[1]` on the icon and the name keeps both above the menu's
                scrim (z-0), so the module stays named while the menu is open. */}
            <span className="relative z-[1] grid h-[3.25rem] w-[3.25rem] shrink-0 place-items-center rounded-2xl bg-brass-soft text-brass max-lg:h-10 max-lg:w-10 max-lg:rounded-xl">
              <ModuleIcon slug={module.slug} name={module.icon} className="h-7 w-7 max-lg:h-5 max-lg:w-5" />
            </span>
            <h1 className="relative z-[1] min-w-0 truncate font-display text-[1.0625rem] leading-tight text-ink max-lg:text-xs">
              {heroTitle ?? module.name}
            </h1>
            {/* The description, behind the green dot (2026-12-26): it was a paragraph
                under the name, read once and then only in the way. */}
            {module.description && (
              <PopUpHint title={`About ${module.name}`} content={module.description} className="relative z-[1]" />
            )}
            <ModuleMenuFan
              moduleName={module.name}
              items={menuItems}
              groups={menuGroups}
              iconNamespace={iconNamespace}
              compactLayout={menuCompactLayout}
            />
            {heroActions}
            {(heroSummary || heroPrimaryAction) && (
              <div className="ml-auto flex shrink-0 items-center gap-4">
                {heroSummary && (
                  <p className="text-sm text-muted tabular-nums max-lg:hidden">{heroSummary}</p>
                )}
                {heroPrimaryAction}
              </div>
            )}
          </div>
          {heroSummary && <p className="mt-1.5 text-sm text-muted tabular-nums lg:hidden">{heroSummary}</p>}
        </section>

        <ModuleTabBar
          moduleSlug={module.slug}
          moduleName={module.name}
          moduleIcon={module.icon}
          iconNamespace={iconNamespace}
          className="mt-6 max-lg:mt-4"
        />

        <div className="pt-5 pb-10 max-lg:pt-4">{children}</div>
      </ModuleTabsProvider>
    </NavPendingProvider>
  );
}
