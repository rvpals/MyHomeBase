// The one-screen home's shell: Home drawn by the same `OneScreenFrame` every module
// uses, for the `one-screen` value of the `home_screen_layout` switch (migration 0220).
// The classic home keeps `HomeShell` and is untouched.
//
// What differs from a module's `OneScreenShell`, and why this isn't one:
//   - Home has no `sys_modules` row and no sections. Its menu lists the **systems**
//     (the Control Center's grouping), each opening as a tab at `/systems/<id>`.
//   - The pinned tab is `/`, not `/modules/<slug>` (`rootPath`).
//   - The hero reads a greeting (`heroTitle`) and the cluster's Home button is lit
//     (`atHome`).
//
// Server component. Reads the reader, their modules, and the two cheap figures for the
// hero's summary line; the words are composed in `src/lib/home-dashboard/glance.ts`.

import type { CSSProperties, ReactNode } from "react";
import { cookies } from "next/headers";
import { CaptureMenu, type CaptureMenuItem } from "@/components/capture-menu";
import type { ModuleTabRoute } from "@/components/module-tab-bar";
import { OneScreenFrame } from "@/components/one-screen-frame";
import { homeTexture } from "@/lib/app-texture";
import { SESSION_COOKIE_NAME, getCurrentUser } from "@/lib/auth";
import { getDashboardTexture } from "@/lib/dashboard-texture";
import { describeGreeting, describeHomeGlance } from "@/lib/home-dashboard";
import { groupModulesBySystem } from "@/lib/home-systems";
import type { MenuLink } from "@/lib/module-tabs";
import { listModules } from "@/lib/modules";
import { HOME_SECTION } from "@/lib/navigation";
import { computeDayMovesByType, listPositions } from "@/lib/stock-positions";
import { buildTodoBoard, summariseBoard } from "@/lib/todo";
import { getAccessibleModules, isAdmin } from "@/lib/user";
import { VIEWPORT_PINNED_COOKIE } from "@/lib/viewport";
import { deps } from "@/lib/wiring";
import { logoutAction } from "../login/actions";
import { HOME_ROOT_PATH, homeSystemHref, homeSystemSlotId } from "./home-routes";
import { MessageQueueHost } from "./message-queue-host";
import { clipsSectionHref } from "./modules/[slug]/clips-sections";
import { documentsEditorHref } from "./modules/[slug]/documents-sections";
import { expenseSectionHref } from "./modules/[slug]/expense-sections";
import { journalSectionHref } from "./modules/[slug]/journal-sections";
import { toolsSectionHref } from "./modules/[slug]/tools-sections";
import { PAGE_CONTAINER } from "./page-container";

const HOME_DESCRIPTION =
  "Everything in MyHomeBase, by system, with what changed today. The menu lists the systems; Capture writes something down without opening a module first.";

/**
 * Where "+ Capture" can go, each the module's own existing form. Filtered to the
 * modules this reader can open, so a menu entry never lands on a refusal.
 */
const CAPTURE_TARGETS: (CaptureMenuItem & { slug: string })[] = [
  { id: "journal", slug: "journal", label: "Journal entry", moduleName: "Journal", href: journalSectionHref("new-entry") },
  { id: "todo", slug: "tools", label: "To-do", moduleName: "Tools", href: toolsSectionHref("todo") },
  { id: "clip", slug: "clips", label: "Clip", moduleName: "Clips", href: clipsSectionHref("main") },
  { id: "expense", slug: "expense", label: "Expense", moduleName: "Expense", href: expenseSectionHref("transactions") },
  { id: "document", slug: "documents", label: "File a document", moduleName: "Documents", href: documentsEditorHref() },
];

export async function HomeOneScreenShell({ children }: { children: ReactNode }) {
  const cookieStore = await cookies();
  const sessionId = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const currentUser = getCurrentUser(sessionId, deps.sessionRepo, deps.userRepo);
  // The (protected) layout already redirected an unauthenticated reader; this narrows.
  if (!currentUser) return <>{children}</>;

  const modules = getAccessibleModules(currentUser, listModules(deps.moduleRepo), deps.userRepo);
  const slugs = new Set(modules.map((appModule) => appModule.slug));

  // The menu: one entry per system this reader has a module in. A system with none
  // drops out, as it does from the Control Center.
  const systems = groupModulesBySystem(modules);
  const menuItems: MenuLink[] = systems.map((card) => ({
    id: card.system.id,
    label: card.system.name,
    href: homeSystemHref(card.system.id),
    hint: card.modules.map((appModule) => appModule.shortName).join(", "),
    slotId: homeSystemSlotId(card.system.id),
  }));
  const tabRoutes: ModuleTabRoute[] = systems.map((card) => ({
    id: card.system.id,
    path: homeSystemHref(card.system.id),
    label: card.system.name,
    isSection: true,
    slotId: homeSystemSlotId(card.system.id),
  }));

  // The summary line's two figures, each read only for a reader who can open its
  // module. One board read and one positions read; both are cheap.
  const openTodos = slugs.has("tools")
    ? summariseBoard(buildTodoBoard({ categoryRepo: deps.todoCategoryRepo, itemRepo: deps.todoItemRepo })).open
    : undefined;
  const positions = slugs.has("investments") ? listPositions(deps.stockPositionRepo) : [];
  const dayMovePct = positions.length > 0 ? computeDayMovesByType(positions).total.changePct : undefined;

  const now = new Date();
  const captureItems = CAPTURE_TARGETS.filter((target) => slugs.has(target.slug));

  // The dashboard's background picture, as the classic home draws it. The attribute is
  // absent when nothing was uploaded or when the protected layout drew it app-wide.
  const textureVars = homeTexture(getDashboardTexture(deps.dashboardTextureRepo)).vars;

  return (
    <OneScreenFrame
      module={{ slug: "home", name: "Today", icon: "home", description: HOME_DESCRIPTION }}
      heroTitle={describeGreeting(now.getHours(), currentUser.fullName)}
      atHome
      iconNamespace="homescreen"
      homeHref={HOME_SECTION.href}
      rootPath={HOME_ROOT_PATH}
      menuItems={menuItems}
      tabRoutes={tabRoutes}
      currentUser={{
        id: currentUser.id,
        fullName: currentUser.fullName,
        avatarMimeType: currentUser.avatarMimeType,
        updatedAt: currentUser.updatedAt,
      }}
      showAdmin={isAdmin(currentUser)}
      logoutAction={logoutAction}
      viewportPinned={cookieStore.get(VIEWPORT_PINNED_COOKIE)?.value === "1"}
      utilityActions={<MessageQueueHost />}
      heroSummary={describeHomeGlance({ today: now, openTodos, dayMovePct })}
      heroPrimaryAction={<CaptureMenu items={captureItems} />}
    >
      <div
        className={PAGE_CONTAINER}
        data-app-texture={textureVars ? "" : undefined}
        style={textureVars as CSSProperties | undefined}
      >
        {children}
      </div>
    </OneScreenFrame>
  );
}
