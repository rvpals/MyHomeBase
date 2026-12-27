// The server side of a ONE-SCREEN module's chrome (new_module_ui.md).
//
// The one-screen twin of `ModuleShell`: it reads what only the server knows (the
// reader, this module's admin-edited name, icon and description, its texture row) and
// hands `OneScreenFrame` plain data. A converted module's `*-shell.tsx` becomes a thin
// wrapper over this, supplying the same inputs `ModuleShell` takes plus its editor
// routes, if it has any.
//
// What it deliberately does not read: the navigation tree. A one-screen module draws
// no tree and no bottom bar, so building the whole app's navigation per render would
// be paid for and thrown away.

import { cookies } from "next/headers";
import type { ReactNode } from "react";
import type { ModuleTabRoute } from "@/components/module-tab-bar";
import { OneScreenFrame } from "@/components/one-screen-frame";
import type { SectionNode } from "@/components/section-panel";
import { SESSION_COOKIE_NAME, getCurrentUser } from "@/lib/auth";
import { getModuleBySlug } from "@/lib/modules";
import { splitMenuNodes } from "@/lib/module-tabs";
import { HOME_SECTION } from "@/lib/navigation";
import { isAdmin } from "@/lib/user";
import { VIEWPORT_PINNED_COOKIE } from "@/lib/viewport";
import { deps } from "@/lib/wiring";
import { logoutAction } from "../login/actions";
import { MessageQueueHost } from "./message-queue-host";
import { ModuleTextureLayer, type ModuleShellContext } from "./module-shell";

/** The section id that is the module's home: the pinned tab, never a menu item. */
const HOME_SECTION_ID = "main";

/**
 * A route that opens as a tab but is not a section: an editor. No icon slot, because a
 * slot marks a place and "the form I am filling in" is not one.
 */
export interface OneScreenEditorRoute {
  id: string;
  label: string;
  path: string;
  /** The query param that tells two open copies apart (`edit` in `?edit=12`). */
  keyParam?: string;
  /**
   * `"prefix"`: a record's own page, `path/<id>` (the Journal's entry viewer). One tab
   * that follows the reader from record to record. See `TabRoute.match`.
   */
  match?: "exact" | "prefix";
  /** Tree-icon concept for its tab. */
  icon?: string;
}

export interface OneScreenShellProps {
  slug: string;
  fallbackName: string;
  fallbackIcon: string;
  /** Required, never defaulted to the slug: see `ModuleShell`. */
  iconNamespace: string;
  /**
   * The module's sections, its home (`main`) included: flat, or grouped under heading
   * nodes that have no href (one menu column per group).
   */
  sections: (context: ModuleShellContext) => SectionNode[];
  editorRoutes?: OneScreenEditorRoute[];
  /**
   * Sections that behave like an editor when their tab closes: back to the tab that
   * opened them, not to a neighbour. A section that is really a form (the Journal's New
   * Entry) still sits in the menu and keeps its slot, but Save or Close lands you where
   * you started writing.
   */
  openerSections?: readonly string[];
  /** Controls right after the menu button, on every tab (the Journal's search). */
  heroActions?: ReactNode;
  /**
   * One line at a glance on the hero's right ("8,361 entries · last written today").
   * Composed in `src/lib/` (a `describe…Glance` function), never in the shell.
   */
  heroSummary?: string;
  /** The module's main action at the hero's right end ("+ New entry"). */
  heroPrimaryAction?: ReactNode;
  children: ReactNode;
}

export async function OneScreenShell({
  slug,
  fallbackName,
  fallbackIcon,
  iconNamespace,
  sections,
  editorRoutes = [],
  openerSections = [],
  heroActions,
  heroSummary,
  heroPrimaryAction,
  children,
}: OneScreenShellProps) {
  const cookieStore = await cookies();
  const sessionId = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const currentUser = getCurrentUser(sessionId, deps.sessionRepo, deps.userRepo);
  // The layout above already redirected an unauthenticated reader; this narrows the
  // type rather than being a real branch, as in `ModuleShell`.
  if (!currentUser) return <>{children}</>;

  const admin = isAdmin(currentUser);
  const appModule = getModuleBySlug(deps.moduleRepo, slug);
  // Flat or grouped (new_module_ui.md §3): a node with no href is a group heading, and
  // its children become one column of the menu. The home section is the pinned tab,
  // never a menu item, even when a group lists it.
  const menu = splitMenuNodes(sections({ isAdmin: admin }), HOME_SECTION_ID);

  // Editors return to the tab that opened them when they close (Save, Cancel, ✕).
  const tabRoutes: ModuleTabRoute[] = [
    ...menu.links.map((link) => ({
      id: link.id,
      path: link.href,
      label: link.label,
      icon: link.icon,
      isSection: true,
      ...(openerSections.includes(link.id) ? { returnsToOpener: true } : {}),
    })),
    ...editorRoutes.map((route) => ({ ...route, returnsToOpener: true })),
  ];

  return (
    <OneScreenFrame
      module={{
        slug,
        name: appModule?.shortName ?? fallbackName,
        icon: appModule?.icon ?? fallbackIcon,
        description: appModule?.description,
      }}
      iconNamespace={iconNamespace}
      homeHref={HOME_SECTION.href}
      menuItems={menu.items}
      menuGroups={menu.groups}
      tabRoutes={tabRoutes}
      currentUser={{
        id: currentUser.id,
        fullName: currentUser.fullName,
        avatarMimeType: currentUser.avatarMimeType,
        updatedAt: currentUser.updatedAt,
      }}
      showAdmin={admin}
      logoutAction={logoutAction}
      viewportPinned={cookieStore.get(VIEWPORT_PINNED_COOKIE)?.value === "1"}
      utilityActions={<MessageQueueHost />}
      heroActions={heroActions}
      heroSummary={heroSummary}
      heroPrimaryAction={heroPrimaryAction}
    >
      <ModuleTextureLayer slug={slug}>{children}</ModuleTextureLayer>
    </OneScreenFrame>
  );
}
