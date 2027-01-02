"use server";

import { cookies } from "next/headers";
import { unlockSharedExhibition, type ExhibitionResult } from "@/lib/exhibitions";
import { deps } from "@/lib/wiring";

// The one server action a visitor without an account can call.
//
// It has NO session check on its first line, and that is deliberate (the rule in
// ARCHITECTURE.md is about actions a module owns for signed-in readers): this action's
// authorisation IS the check it performs. `unlockSharedExhibition` resolves the link,
// refuses a private or unknown one, throttles wrong passwords per link and compares in
// constant time. All it can grant is a cookie for that one link.

/** How long an unlocked link stays unlocked in this browser. */
const UNLOCK_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

export async function unlockSharedExhibitionAction(token: string, password: string): Promise<ExhibitionResult<null>> {
  const result = unlockSharedExhibition(
    deps.exhibitionRepo,
    deps.exhibitionShareLimiter,
    { token, password },
    Date.now(),
  );
  if (!result.ok) return result;

  (await cookies()).set(result.value.cookieName, result.value.proof, {
    httpOnly: true,
    sameSite: "lax",
    // The same rule as the session cookie (src/app/login/actions.ts).
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: UNLOCK_MAX_AGE_SECONDS,
  });
  return { ok: true, value: null };
}
