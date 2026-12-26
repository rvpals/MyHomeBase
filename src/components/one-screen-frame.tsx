"use client";

// The chrome of a one-screen module (new_module_ui.md).
//
// Replaces `TwoTierShell` for a module that has been converted: no navigation tree, no
// compact bottom bar, no breadcrumb header. In their place:
//
//   hero       module icon, name, the spin-out menu (`ModuleMenuFan`), description
//   tab bar    `ModuleTabBar`: the blue home dot (back to the application home screen),
//              the pinned home tab, then one closable tab per section
//   cluster    `FloatingUtilityCluster`: bell + profile menu, pinned top-right
//
// then the current route's content. What this does NOT replace: the floating layer,
// the music player, toasts and personal toolbars all live above the shell and carry on.
//
// `<html data-shell="one-screen">` tells globals.css to reserve no side column and no
// bottom bar: a fourth value next to `two-tier`, `tree` and `horizontal`, for the same
// reason those are separate (the reservations must never stack).

import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { FloatingUtilityCluster } from "./floating-utility-cluster";
import { ModuleIcon } from "./module-icons";
import { ModuleMenuFan, type ModuleMenuGroup, type ModuleMenuItem } from "./module-menu-fan";
import { ModuleTabBar, ModuleTabsProvider, type ModuleTabRoute } from "./module-tab-bar";
import { UserMenu } from "./nav-menus";
import { NavPendingProvider, NavProgressBar } from "./nav-pending";

export interface OneScreenFrameProps {
  module: {
    slug: string;
    name: string;
    icon: string;
    /** The hero's description: one or two lines on what the module is for. */
    description?: string;
  };
  /** The module's icon-slot namespace. Required, never guessed from the slug. */
  iconNamespace: string;
  /** The application home screen: the blue dot before the tabs. */
  homeHref: string;
  /** The ungrouped sections the menu offers: every one except the module's home. */
  menuItems: ModuleMenuItem[];
  /** The grouped sections, one column each in the menu. Empty for a flat module. */
  menuGroups?: ModuleMenuGroup[];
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
  menuItems,
  menuGroups,
  tabRoutes,
  currentUser,
  showAdmin,
  logoutAction,
  viewportPinned,
  utilityActions,
  children,
}: OneScreenFrameProps) {
  const pathname = usePathname();
  const rootPath = `/modules/${module.slug}`;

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
            keeps the name clear of it instead. */}
        <section className="one-screen-hero relative z-[26] pt-8 pr-32 max-lg:pt-16 max-lg:pr-0">
          <div className="flex min-w-0 items-center gap-3.5 max-lg:gap-2.5">
            {/* `relative z-[1]` on the icon and the name keeps both above the menu's
                scrim (z-0), so the module stays named while the menu is open. */}
            <span className="relative z-[1] grid h-[3.25rem] w-[3.25rem] shrink-0 place-items-center rounded-2xl bg-brass-soft text-brass max-lg:h-10 max-lg:w-10 max-lg:rounded-xl">
              <ModuleIcon slug={module.slug} name={module.icon} className="h-7 w-7 max-lg:h-5 max-lg:w-5" />
            </span>
            <h1 className="relative z-[1] min-w-0 truncate font-display text-[2.125rem] leading-tight text-ink max-lg:text-2xl">
              {module.name}
            </h1>
            <ModuleMenuFan
              moduleName={module.name}
              items={menuItems}
              groups={menuGroups}
              iconNamespace={iconNamespace}
            />
          </div>
          {module.description && (
            <p className="mt-3 max-w-2xl text-[0.9375rem] leading-relaxed text-muted max-lg:mt-2 max-lg:text-sm">
              {module.description}
            </p>
          )}
        </section>

        <ModuleTabBar
          moduleSlug={module.slug}
          moduleName={module.name}
          moduleIcon={module.icon}
          iconNamespace={iconNamespace}
          homeHref={homeHref}
          className="mt-6 max-lg:mt-4"
        />

        <div className="pt-5 pb-10 max-lg:pt-4">{children}</div>
      </ModuleTabsProvider>
    </NavPendingProvider>
  );
}
