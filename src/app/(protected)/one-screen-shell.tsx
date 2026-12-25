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
import type { ModuleMenuItem } from "@/components/module-menu-fan";
import type { ModuleTabRoute } from "@/components/module-tab-bar";
import { OneScreenFrame } from "@/components/one-screen-frame";
import type { SectionNode } from "@/components/section-panel";
import { SESSION_COOKIE_NAME, getCurrentUser } from "@/lib/auth";
import { getModuleBySlug } from "@/lib/modules";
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
  /** Tree-icon concept for its tab. */
  icon?: string;
}

export interface OneScreenShellProps {
  slug: string;
  fallbackName: string;
  fallbackIcon: string;
  /** Required, never defaulted to the slug: see `ModuleShell`. */
  iconNamespace: string;
  /** The module's sections, flat, its home (`main`) included. */
  sections: (context: ModuleShellContext) => SectionNode[];
  editorRoutes?: OneScreenEditorRoute[];
  children: ReactNode;
}

export async function OneScreenShell({
  slug,
  fallbackName,
  fallbackIcon,
  iconNamespace,
  sections,
  editorRoutes = [],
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
  // Flat lists only (new_module_ui.md §7): a node with no href is a group heading, which
  // a one-screen module doesn't have, so it is dropped rather than drawn as a dead item.
  const nodes = sections({ isAdmin: admin }).filter(
    (node): node is SectionNode & { href: string } =>
      node.id !== HOME_SECTION_ID && node.href !== undefined,
  );

  const menuItems: ModuleMenuItem[] = nodes.map((node) => ({
    id: node.id,
    label: node.label,
    hint: node.hint,
    href: node.href,
    icon: node.icon,
  }));

  // Editors return to the tab that opened them when they close (Save, Cancel, ✕).
  const tabRoutes: ModuleTabRoute[] = [
    ...nodes.map((node) => ({
      id: node.id,
      path: node.href,
      label: node.label,
      icon: node.icon,
      isSection: true,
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
      menuItems={menuItems}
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
    >
      <ModuleTextureLayer slug={slug}>{children}</ModuleTextureLayer>
    </OneScreenFrame>
  );
}
