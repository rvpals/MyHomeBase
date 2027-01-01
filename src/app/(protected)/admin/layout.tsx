import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { ModuleTabRoute } from "@/components/module-tab-bar";
import { describeAdminGlance } from "@/lib/admin";
import { SESSION_COOKIE_NAME, getCurrentUser } from "@/lib/auth";
import { listDashboardTextures } from "@/lib/dashboard-texture";
import { countMessages } from "@/lib/messages";
import { listAllModuleSettings } from "@/lib/module-settings";
import { getModuleTexture } from "@/lib/module-texture";
import { splitMenuNodes } from "@/lib/module-tabs";
import { listModules } from "@/lib/modules";
import { listSettings } from "@/lib/settings";
import { isAdmin, listUsers } from "@/lib/user";
import { VIEWPORT_PINNED_COOKIE } from "@/lib/viewport";
import { deps } from "@/lib/wiring";
import { logoutAction } from "../../login/actions";
import { MessageQueueHost } from "../message-queue-host";
import { AdminShell } from "./admin-shell";
import { adminNav } from "./nav";

/**
 * Routes that open as a tab but are not in the menu (new_module_ui.md §1a, editor
 * routes). Each closes back to the tab that opened it. No icon slot: an editor is not
 * a place.
 */
const ADMIN_EDITOR_ROUTES: ModuleTabRoute[] = [
  {
    id: "daily-quote-add",
    label: "Add quote",
    path: "/admin/daily-quote/add",
    icon: "plus",
    returnsToOpener: true,
  },
  {
    id: "daily-quote-import",
    label: "Import quotes",
    path: "/admin/daily-quote/import",
    icon: "newspaper",
    returnsToOpener: true,
  },
  {
    // One tab that follows the reader from user to user.
    id: "user-preferences",
    label: "User preferences",
    path: "/admin/user-management/preferences",
    match: "prefix",
    icon: "users",
    returnsToOpener: true,
  },
];

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const cookieStore = await cookies();
  const sessionId = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const currentUser = getCurrentUser(sessionId, deps.sessionRepo, deps.userRepo);
  if (!currentUser || !isAdmin(currentUser)) redirect("/");

  const modules = listModules(deps.moduleRepo, { includeHidden: true });
  const settings = listSettings(deps.settingsRepo);
  const moduleSettings = listAllModuleSettings(deps.moduleSettingsRepo);

  // The texture library and each module's current choice, for Module
  // Configuration's background picker (migration 0117). Read here because
  // `AdminShell` is a client component and cannot touch `deps`. Every read is a
  // primary-key lookup that derives `image IS NOT NULL` in SQL, so no picture bytes
  // are materialised.
  const moduleTextures = listDashboardTextures(deps.dashboardTextureRepo);
  const moduleTextureChoices = Object.fromEntries(
    modules.map((appModule) => {
      const texture = getModuleTexture(deps.moduleTextureRepo, appModule.slug);
      return [
        appModule.slug,
        { source: texture.source, textureId: texture.textureId, hasOwnImage: texture.hasImage },
      ];
    }),
  );

  // The one-screen menu and the tabs it can open (new_module_ui.md). Administration
  // has no `main` section in `adminNav`: its home is the `/admin` overview, the pinned
  // tab, so no id is dropped here.
  const menu = splitMenuNodes(adminNav, "main");
  const tabRoutes: ModuleTabRoute[] = [
    ...menu.links.map((link) => ({
      id: link.id,
      path: link.href,
      label: link.label,
      icon: link.icon,
      isSection: true,
    })),
    ...ADMIN_EDITOR_ROUTES,
  ];

  // The hero's summary line, worded in `src/lib/admin`. Three cheap reads: the user
  // list, the module list already read above, and the message counts the bell reads.
  const heroSummary = describeAdminGlance({
    users: listUsers(deps.userRepo).length,
    modules: modules.length,
    unreadMessages: countMessages(deps.messageRepo).unread,
  });

  return (
    <AdminShell
      initialModules={modules}
      initialSettings={settings}
      initialModuleSettings={moduleSettings}
      textureLibrary={moduleTextures}
      moduleTextureChoices={moduleTextureChoices}
      menuItems={menu.items}
      menuGroups={menu.groups}
      tabRoutes={tabRoutes}
      heroSummary={heroSummary}
      currentUser={{
        id: currentUser.id,
        fullName: currentUser.fullName,
        avatarMimeType: currentUser.avatarMimeType,
        updatedAt: currentUser.updatedAt,
      }}
      utilityActions={<MessageQueueHost />}
      logoutAction={logoutAction}
      viewportPinned={cookieStore.get(VIEWPORT_PINNED_COOKIE)?.value === "1"}
    >
      {children}
    </AdminShell>
  );
}
