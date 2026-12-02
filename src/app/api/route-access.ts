import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, getCurrentUser } from "@/lib/auth";
import { getModuleBySlug } from "@/lib/modules";
import { isAdmin, userHasAnyModuleAccess } from "@/lib/user";
import type { User } from "@/lib/user";
import { deps } from "@/lib/wiring";

/**
 * The route-handler half of access control — `require-access.ts` is the server-action
 * half, and the rules are the same. A route returns a Response rather than throwing,
 * so these hand back either the user or the 401/403 to return:
 *
 *     const access = await routeModuleAccess("journal", "picture-gallery");
 *     if (access instanceof NextResponse) return access;
 *
 * A session alone is NOT enough for module data. A signed-in account can hold zero
 * grants (an admin made it for one module, or it signed up while public signup was
 * open), and before these existed such an account could read the photo archive, the
 * journal metadata and the server log (security audit 2026-12-01, finding C1).
 *
 * Slugs are full slugs matched exactly, never a prefix or a route path — the rule
 * CLAUDE.md states for `requireModuleAccess`. An unknown slug throws: a typo must fail
 * loudly rather than silently authorise or silently lock everyone out.
 */

async function signedInUser(): Promise<User | undefined> {
  const sessionId = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  return getCurrentUser(sessionId, deps.sessionRepo, deps.userRepo);
}

/**
 * The signed-in user holding ANY of `slugs`, or a 401 (no session) / 403 (no grant).
 * Admins pass by role. Several slugs are for data two modules share.
 */
export async function routeModuleAccess(...slugs: string[]): Promise<User | NextResponse> {
  const user = await signedInUser();
  if (!user) return new NextResponse(null, { status: 401 });

  const moduleIds = slugs.map((slug) => {
    const appModule = getModuleBySlug(deps.moduleRepo, slug);
    if (!appModule) throw new Error(`No module with the slug "${slug}".`);
    return appModule.id;
  });

  if (!userHasAnyModuleAccess(user, moduleIds, deps.userRepo)) {
    return new NextResponse(null, { status: 403 });
  }
  return user;
}

/** The signed-in admin, or a 401 (no session) / 403 (not an admin). */
export async function routeAdminAccess(): Promise<User | NextResponse> {
  const user = await signedInUser();
  if (!user) return new NextResponse(null, { status: 401 });
  if (!isAdmin(user)) return new NextResponse(null, { status: 403 });
  return user;
}
