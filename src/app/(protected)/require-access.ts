import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { SESSION_COOKIE_NAME, getCurrentUser } from "@/lib/auth";
import { getModuleBySlug, type Module } from "@/lib/modules";
import { isAdmin, userHasAnyModuleAccess, userHasModuleAccess } from "@/lib/user";
import type { User } from "@/lib/user";
import { deps } from "@/lib/wiring";

/**
 * The server-action half of access control.
 *
 * The module routes check `userHasModuleAccess` when they render, but a server
 * action is a POST endpoint of its own: neither the `(protected)` layout's
 * session redirect nor the page's own check runs before one fires. Hiding a
 * module from the rail therefore does nothing to stop a caller invoking that
 * module's actions directly, which is what these guards close.
 *
 * These are the ONLY guards. Several action files used to carry private copies
 * (`admin/actions.ts`, `background-tasks`, `user-management`, `account`, `widgets`,
 * `security`, `music`), each re-reading the session with its own wording; all now
 * import these (2026-12-08, reuse proposal H4). One of the copies' files also had an
 * export with no guard at all — `resetAdminSettingsAction` — which is the hole this
 * file exists to close. Don't declare a local `requireAdmin` again.
 *
 * Every guard returns the user it resolved. An action that needs the reader's id
 * keeps that return value — `const reader = await requireModuleAccess(SLUG)` — rather
 * than reading the session a second time.
 */

/**
 * Resolves the signed-in user, or throws.
 *
 * Exported for the home-screen widget actions, which no module owns: every signed-in
 * reader sees those widgets, so a session is the whole rule there.
 */
export async function requireUser(): Promise<User> {
  const sessionId = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const currentUser = getCurrentUser(sessionId, deps.sessionRepo, deps.userRepo);
  if (!currentUser) throw new Error("You must be signed in.");
  return currentUser;
}

/** Rejects a caller who isn't an admin. */
export async function requireAdmin(): Promise<User> {
  const currentUser = await requireUser();
  if (!isAdmin(currentUser)) throw new Error("Administrators only.");
  return currentUser;
}

/**
 * Rejects a caller who hasn't been granted the module named by `slug`.
 *
 * `slug` is matched **exactly**: it is passed to `getModuleBySlug`, which is a
 * `WHERE slug = ?` equality lookup. Nothing here does prefix or `startsWith`
 * matching, deliberately — a prefix test would let `investments` authorise a
 * future `investments-pro`, and would make `journal` authorise anything merely
 * beginning with it. Pass the module's own full slug, never a route path: the
 * paths are not slugs and some are deeper than one segment (for instance
 * `/modules/journal/metadata`).
 *
 * Admins pass by role, so a module added after their account was created needs
 * no backfilled grant — the same rule `getAccessibleModules` applies.
 */
export async function requireModuleAccess(slug: string): Promise<User> {
  const currentUser = await requireUser();

  const appModule = getModuleBySlug(deps.moduleRepo, slug);
  // An unknown slug is a programming error in the caller, not a denied user:
  // failing loudly stops a typo'd slug from silently authorising everyone.
  if (!appModule) throw new Error(`No module with the slug "${slug}".`);

  if (!userHasModuleAccess(currentUser, appModule.id, deps.userRepo)) {
    throw new Error("You don't have access to this module.");
  }
  return currentUser;
}

/**
 * Rejects a caller who holds NONE of the modules named by `slugs`.
 *
 * For an action two modules share. The photo archive is the case that needs it: the
 * Journal's picture viewer and every Picture Gallery screen open the same
 * `PhotoViewer`, so its album, favourite and culling actions must accept a reader
 * holding either grant, and nothing less. Same exact-slug rule as
 * `requireModuleAccess`; the route-handler twin is `routeModuleAccess` in
 * `src/app/api/route-access.ts`.
 */
export async function requireAnyModuleAccess(...slugs: string[]): Promise<User> {
  const currentUser = await requireUser();

  const moduleIds = slugs.map((slug) => {
    const appModule = getModuleBySlug(deps.moduleRepo, slug);
    if (!appModule) throw new Error(`No module with the slug "${slug}".`);
    return appModule.id;
  });

  if (!userHasAnyModuleAccess(currentUser, moduleIds, deps.userRepo)) {
    throw new Error("You don't have access to this module.");
  }
  return currentUser;
}

/** The two modules that show the photo archive. Either grant opens it. */
export const PHOTO_ARCHIVE_MODULE_SLUGS = ["journal", "picture-gallery"] as const;

/**
 * The page-side twin of `requireModuleAccess`, for a module route's `page.tsx`.
 *
 * A page answers `notFound()` rather than throwing, and does so for an unknown slug
 * AND for a reader without the grant alike -- the (protected) layout already
 * guarantees a session, so the miss here is someone navigating straight to an
 * unassigned module's URL, and a 404 doesn't confirm the module exists. Returns the
 * module row and the reader for the page to render with.
 *
 * Same exact-slug rule as `requireModuleAccess`. A page with its own earlier checks
 * (a retired slug's redirect, a Journal-only route) runs those first.
 */
export async function requireModulePage(slug: string): Promise<{ appModule: Module; currentUser: User }> {
  const appModule = getModuleBySlug(deps.moduleRepo, slug);
  if (!appModule) notFound();

  const sessionId = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const currentUser = getCurrentUser(sessionId, deps.sessionRepo, deps.userRepo);
  if (!currentUser || !userHasModuleAccess(currentUser, appModule.id, deps.userRepo)) notFound();

  return { appModule, currentUser };
}

/** A search param's first value: `?a=1&a=2` gives `"1"`, an absent one `undefined`. */
export function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}
