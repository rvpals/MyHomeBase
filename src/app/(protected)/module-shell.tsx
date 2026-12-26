// The one chrome every module renders inside: the desktop tree, the compact
// two-tier bar, the header and the module's background picture.
//
// A server component, so it can read what only the server knows — the reader, the
// modules they can reach, their stored expanded set, this module's admin-edited name
// and icon, and its texture row. Each module's `*-shell.tsx` is now a thin wrapper
// that supplies the five things that genuinely differ between modules:
//
//   slug            the `sys_modules` slug ("tools", "investments", "music-library")
//   fallbackName    shown only when the module row is missing
//   fallbackIcon    likewise
//   iconNamespace   the icon-slot namespace. REQUIRED, never defaulted to the slug:
//                   three modules deliberately use another one (Investments → "stock",
//                   and the constants Code Library and Video Library export), and a
//                   wrong namespace silently orphans a user's uploaded section icons.
//   sections        the module's section list, built per render. A function so it
//                   can depend on the reader — Household shows Configuration to
//                   admins only.
//
// Before this, the fourteen shells were ~110 identical lines each, copied in a chain
// (each one's header said which other shell it "mirrored").
//
// A new module: write `<name>-shell.tsx` as a ModuleShell wrapper and register its
// sections in `module-sections.ts` for the tree. `modules.md` step 7. Since Tools moved
// to the one-screen UI (2026-12-25) no module shell renders ModuleShell; the
// one-screen shells (`expense-shell.tsx` flat, `journal-shell.tsx` grouped) are the
// live examples, and `toSectionNodes` here is still what they use.

import { cookies } from "next/headers";
import type { CSSProperties, ReactNode } from "react";
import { TwoTierShell } from "@/components/two-tier-shell";
import type { SectionNode } from "@/components/section-panel";
import {
  moduleTextureLayer,
  moduleTextureLibraryId,
  resolveAppTexture,
} from "@/lib/app-texture";
import { SESSION_COOKIE_NAME, getCurrentUser } from "@/lib/auth";
import { getDashboardTexture, getDashboardTextureById } from "@/lib/dashboard-texture";
import { getModuleTexture } from "@/lib/module-texture";
import { getModuleBySlug } from "@/lib/modules";
import { isAdmin } from "@/lib/user";
import { VIEWPORT_PINNED_COOKIE } from "@/lib/viewport";
import { deps } from "@/lib/wiring";
import { logoutAction } from "../login/actions";
import { getNavTreeData } from "./nav-tree-data";
import { setExpandedModulesAction } from "./nav-tree-actions";
import { MessageQueueHost } from "./message-queue-host";

/** What a module's `sections` builder is told about the reader. */
export interface ModuleShellContext {
  isAdmin: boolean;
}

export interface ModuleShellProps {
  slug: string;
  fallbackName: string;
  fallbackIcon: string;
  iconNamespace: string;
  sections: (context: ModuleShellContext) => SectionNode[];
  children: ReactNode;
}

/**
 * A flat section list from the four parallel exports every `*-sections.ts` publishes.
 *
 * The node-side twin of `toSections` in `module-sections.ts`, which builds the tree's
 * `TreeSection`s from the same four exports. Grouped modules call it per group.
 */
export function toSectionNodes<Slug extends string>(
  slugs: readonly Slug[],
  info: Record<Slug, { label: string; description: string }>,
  icons: Record<Slug, string>,
  href: (slug: Slug) => string,
): SectionNode[] {
  return slugs.map((slug) => ({
    id: slug,
    label: info[slug].label,
    href: href(slug),
    hint: info[slug].description,
    icon: icons[slug],
  }));
}

/**
 * This module's background (migrations 0064, 0116, 0117): its own upload, a picture
 * chosen from the app library, nothing, or (the default) the app-wide texture that the
 * protected layout already drew. Shared by `ModuleShell` and `OneScreenShell`.
 *
 * All three reads are cheap: each derives `image IS NOT NULL` in SQL, so no picture
 * bytes reach this render. The library lookup happens only when this module actually
 * points at one.
 */
export function moduleTextureLayerFor(slug: string) {
  const moduleTexture = getModuleTexture(deps.moduleTextureRepo, slug);
  const libraryId = moduleTextureLibraryId(moduleTexture);
  return moduleTextureLayer(
    resolveAppTexture(
      getDashboardTexture(deps.dashboardTextureRepo),
      moduleTexture,
      libraryId === undefined
        ? undefined
        : getDashboardTextureById(deps.dashboardTextureRepo, libraryId),
    ),
    moduleTexture,
  );
}

/**
 * The wrapper that announces a module's own texture layer, around the page content
 * only. Its `::before` is `fixed`, so it still covers the viewport.
 */
export function ModuleTextureLayer({ slug, children }: { slug: string; children: ReactNode }) {
  const layer = moduleTextureLayerFor(slug);
  return (
    <div
      data-app-texture={layer.vars ? "" : undefined}
      data-app-texture-override={layer.suppressesAppTexture ? "" : undefined}
      style={layer.vars as CSSProperties | undefined}
    >
      {children}
    </div>
  );
}

export async function ModuleShell({
  slug,
  fallbackName,
  fallbackIcon,
  iconNamespace,
  sections,
  children,
}: ModuleShellProps) {
  const cookieStore = await cookies();
  const sessionId = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const currentUser = getCurrentUser(sessionId, deps.sessionRepo, deps.userRepo);
  // The layout above already redirected an unauthenticated reader, so this is a
  // type narrowing rather than a real branch — but rendering the shell with no
  // user would crash on `currentUser.fullName`, so it's checked rather than
  // asserted away.
  if (!currentUser) return <>{children}</>;

  const viewportPinned = cookieStore.get(VIEWPORT_PINNED_COOKIE)?.value === "1";

  // The whole app's navigation, and the module links the compact bar uses — one
  // read of the module list and the reader's access, shared by both.
  const navTree = getNavTreeData(currentUser);
  const admin = isAdmin(currentUser);

  // Both fields are admin-editable, so they're read rather than hardcoded.
  const appModule = getModuleBySlug(deps.moduleRepo, slug);

  return (
    <TwoTierShell
      links={navTree.links}
      sections={sections({ isAdmin: admin })}
      iconNamespace={iconNamespace}
      module={{
        name: appModule?.shortName ?? fallbackName,
        icon: appModule?.icon ?? fallbackIcon,
        href: `/modules/${slug}`,
        slug,
      }}
      currentUser={{
        id: currentUser.id,
        fullName: currentUser.fullName,
        avatarMimeType: currentUser.avatarMimeType,
        updatedAt: currentUser.updatedAt,
      }}
      showAdmin={admin}
      headerActions={<MessageQueueHost />}
      logoutAction={logoutAction}
      viewportPinned={viewportPinned}
      // The full layout's one navigation column. `sections` above still feeds
      // the compact bottom bar, which is unchanged.
      tree={navTree.tree}
      expandedModules={navTree.expandedModules}
      onExpandedChange={setExpandedModulesAction}
      adminTreeModule={navTree.adminTreeModule}
      navTexture={navTree.navTexture}
    >
      {/* The texture wrapper goes inside the shell, around the section content
          only: its `::before` is `fixed` so it still covers the viewport, but
          keeping the tree and the section panel outside means this module's own
          navigation chrome stays on flat theme surfaces at any opacity.

          `data-app-texture-override` is what stops the app-wide layer showing
          through — the shared layout can't know which module is rendering, so
          the module announces itself and the ancestor stands down. See
          `[data-app-texture]:has([data-app-texture-override])` in globals.css,
          and `moduleTextureLayer` for when each attribute is set. */}
      <ModuleTextureLayer slug={slug}>{children}</ModuleTextureLayer>
    </TwoTierShell>
  );
}
