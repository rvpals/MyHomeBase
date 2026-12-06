// The Video Library on the two-tier shell. A copy of `documents-shell.tsx` with the
// slug and section list changed — the shared shell is where every module's navigation
// comes from, so this file builds none of its own.
//
// `sections` feeds the compact bottom bar and the breadcrumb, the `SECTION_BUILDERS`
// entry in `module-sections.ts` feeds the desktop tree, and the four `tree`/
// `expandedModules`/`onExpandedChange`/`adminTreeModule` props are the journal shell's.

import { cookies } from "next/headers";
import type { CSSProperties, ReactNode } from "react";
import { TwoTierShell } from "@/components/two-tier-shell";
import type { SectionNode } from "@/components/section-panel";
import { moduleTextureLibraryId, resolveAppTexture } from "@/lib/app-texture";
import { SESSION_COOKIE_NAME, getCurrentUser } from "@/lib/auth";
import { getDashboardTexture, getDashboardTextureById } from "@/lib/dashboard-texture";
import { getModuleTexture } from "@/lib/module-texture";
import { getModuleBySlug, listModules } from "@/lib/modules";
import { getAccessibleModules, isAdmin } from "@/lib/user";
import { VIEWPORT_PINNED_COOKIE } from "@/lib/viewport";
import { deps } from "@/lib/wiring";
import { logoutAction } from "../../../login/actions";
import { getNavTreeData } from "../../nav-tree-data";
import { setExpandedModulesAction } from "../../nav-tree-actions";
import { MessageQueueHost } from "../../message-queue-host";
import {
  VIDEO_LIBRARY_GROUPS,
  VIDEO_LIBRARY_ICON_NAMESPACE,
  VIDEO_LIBRARY_SECTIONS,
  VIDEO_LIBRARY_SECTION_ICONS,
  VIDEO_LIBRARY_SECTION_INFO,
  videoLibrarySectionHref,
  type VideoLibrarySection,
} from "./video-library-sections";

const VIDEO_LIBRARY_MODULE_SLUG = "video-library";

export async function VideoLibraryShell({ children }: { children: ReactNode }) {
  const cookieStore = await cookies();
  const sessionId = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const currentUser = getCurrentUser(sessionId, deps.sessionRepo, deps.userRepo);
  // The layout above already redirected an unauthenticated reader; this narrows the type.
  if (!currentUser) return <>{children}</>;

  const viewportPinned = cookieStore.get(VIEWPORT_PINNED_COOKIE)?.value === "1";
  const links = getAccessibleModules(currentUser, listModules(deps.moduleRepo), deps.userRepo).map((appModule) => ({
    slug: appModule.slug,
    name: appModule.shortName,
    href: `/modules/${appModule.slug}`,
    icon: appModule.icon,
    hint: appModule.description,
  }));
  const navTree = getNavTreeData(currentUser);
  // Both name fields are admin-editable, so they are read rather than hardcoded.
  const appModule = getModuleBySlug(deps.moduleRepo, VIDEO_LIBRARY_MODULE_SLUG);

  const toNode = (section: VideoLibrarySection): SectionNode => ({
    id: section,
    label: VIDEO_LIBRARY_SECTION_INFO[section].label,
    href: videoLibrarySectionHref(section),
    hint: VIDEO_LIBRARY_SECTION_INFO[section].description,
    icon: VIDEO_LIBRARY_SECTION_ICONS[section],
  });
  // Three group headings (Watch / File / Manage), each over its own sections, as
  // Household's and Journal's groups are. A heading has no href — `SectionPanel` draws
  // it as a label and keeps it on the phone's sheet as a heading, not a destination.
  // Any section a group forgot still shows, ungrouped, rather than vanishing.
  const grouped = new Set<string>(VIDEO_LIBRARY_GROUPS.flatMap((group) => [...group.sections]));
  const sections: SectionNode[] = [
    ...VIDEO_LIBRARY_GROUPS.map(
      (group): SectionNode => ({
        id: group.id,
        label: group.label,
        hint: group.hint,
        icon: group.icon,
        children: group.sections.map(toNode),
      }),
    ),
    ...VIDEO_LIBRARY_SECTIONS.filter((section) => !grouped.has(section)).map(toNode),
  ];

  // This module's background: its own upload, a library picture, nothing, or the
  // app-wide texture. Same three cheap reads as every other shell.
  const moduleTexture = getModuleTexture(deps.moduleTextureRepo, VIDEO_LIBRARY_MODULE_SLUG);
  const libraryId = moduleTextureLibraryId(moduleTexture);
  const texture = resolveAppTexture(
    getDashboardTexture(deps.dashboardTextureRepo),
    moduleTexture,
    libraryId === undefined ? undefined : getDashboardTextureById(deps.dashboardTextureRepo, libraryId),
  );
  const textureVars = texture.source === "module" ? texture.vars : undefined;
  const suppressesAppTexture = texture.source === "module" || moduleTexture.source === "none";

  return (
    <TwoTierShell
      links={links}
      sections={sections}
      iconNamespace={VIDEO_LIBRARY_ICON_NAMESPACE}
      module={{
        name: appModule?.shortName ?? "Video Library",
        icon: appModule?.icon ?? "video",
        href: `/modules/${VIDEO_LIBRARY_MODULE_SLUG}`,
        slug: VIDEO_LIBRARY_MODULE_SLUG,
      }}
      currentUser={{
        id: currentUser.id,
        fullName: currentUser.fullName,
        avatarMimeType: currentUser.avatarMimeType,
        updatedAt: currentUser.updatedAt,
      }}
      showAdmin={isAdmin(currentUser)}
      headerActions={<MessageQueueHost />}
      logoutAction={logoutAction}
      viewportPinned={viewportPinned}
      tree={navTree.tree}
      expandedModules={navTree.expandedModules}
      onExpandedChange={setExpandedModulesAction}
      adminTreeModule={navTree.adminTreeModule}
      navTexture={navTree.navTexture}
    >
      <div
        data-app-texture={textureVars ? "" : undefined}
        data-app-texture-override={suppressesAppTexture ? "" : undefined}
        style={textureVars as CSSProperties | undefined}
      >
        {children}
      </div>
    </TwoTierShell>
  );
}
