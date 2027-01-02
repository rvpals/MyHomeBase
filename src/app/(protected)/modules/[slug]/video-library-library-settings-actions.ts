"use server";

// Video Library → Library View → Library settings (migration 0225): save or reset one
// room's settings. Authorise, call the use-case, revalidate; no logic lives here.
//
// Anyone granted Video Library may change them (Min, 2026-12-31): they only change how
// a room looks. The guard is inside the try, so a denial renders inline.

import { revalidatePath } from "next/cache";
import {
  resetLibraryRoomSettings,
  saveLibraryRoomSettings,
  type LibraryRoomSettings,
  type LibraryRoomSettingsInput,
} from "@/lib/video-library";
import { saveWalkthroughQuality, type WalkthroughQuality, type WalkthroughQualityInput } from "@/lib/walkthrough-quality";
import { deps } from "@/lib/wiring";
import { requireModuleAccess } from "../../require-access";

/** The module these actions belong to, matched exactly by `requireModuleAccess`. */
const ACCESS_MODULE_SLUG = "video-library";

export interface LibraryRoomSettingsResult {
  ok: boolean;
  error?: string;
  /** The settings as stored, on success. */
  settings?: LibraryRoomSettings;
}

function failure(error: unknown, fallback: string): LibraryRoomSettingsResult {
  return { ok: false, error: error instanceof Error ? error.message : fallback };
}

/** Saves one room's settings whole. `kind` is validated by the use-case. */
export async function saveLibraryRoomSettingsAction(
  kind: string,
  input: LibraryRoomSettingsInput,
): Promise<LibraryRoomSettingsResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    const settings = saveLibraryRoomSettings(
      deps.libraryRoomSettingsRepo,
      deps.dashboardTextureRepo,
      kind as never,
      input,
    );
    revalidatePath("/modules/video-library", "layout");
    return { ok: true, settings };
  } catch (error) {
    return failure(error, "Could not save the room's settings.");
  }
}

/** Saves the walk-through's graphics quality (2027-01-01): one for the whole library, not per room. */
export async function saveLibraryWalkQualityAction(
  input: WalkthroughQualityInput,
): Promise<{ ok: boolean; error?: string; quality?: WalkthroughQuality }> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    const quality = saveWalkthroughQuality(deps.moduleRepo, deps.moduleSettingsRepo, ACCESS_MODULE_SLUG, input);
    revalidatePath("/modules/video-library", "layout");
    return { ok: true, quality };
  } catch (error) {
    const issue = (error as { issues?: { message?: string }[] }).issues?.[0]?.message;
    return { ok: false, error: issue ?? (error instanceof Error ? error.message : "Could not save the graphics quality.") };
  }
}

/** Puts one room back the way it was first built. */
export async function resetLibraryRoomSettingsAction(kind: string): Promise<LibraryRoomSettingsResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    resetLibraryRoomSettings(deps.libraryRoomSettingsRepo, kind as never);
    revalidatePath("/modules/video-library", "layout");
    return { ok: true };
  } catch (error) {
    return failure(error, "Could not reset the room.");
  }
}
