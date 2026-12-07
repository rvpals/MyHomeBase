"use server";

// Web adapters for the Video Library's taxonomy combos and their groups (migration
// 0198). Each authorises first (inside the try, so a denial renders inline), calls the
// use-case — which parses its own input with the module's zod schema — and revalidates.
// No logic here; the CLI drives the same functions.

import { revalidatePath } from "next/cache";
import type { ImageUploadInput } from "@/lib/shared/image-upload";
import {
  clearVideoComboGroupIcon,
  deleteVideoCombo,
  deleteVideoComboGroup,
  saveVideoCombo,
  saveVideoComboGroup,
  setVideoComboGroupIcon,
  type SaveVideoComboGroupInput,
  type SaveVideoComboInput,
  type VideoComboGroup,
  type VideoTaxonomyCombo,
} from "@/lib/video-library";
import { deps } from "@/lib/wiring";
import { requireModuleAccess } from "../../require-access";

/** The module these actions belong to, matched exactly by `requireModuleAccess`. */
const ACCESS_MODULE_SLUG = "video-library";

export interface VideoComboResult {
  ok: boolean;
  error?: string;
  combo?: VideoTaxonomyCombo;
  group?: VideoComboGroup;
}

function toErrorResult(error: unknown, fallback: string): VideoComboResult {
  return { ok: false, error: error instanceof Error ? error.message : fallback };
}

/** The picker is on File a video and on Edit, the manager on Meta Data: the whole module. */
function refreshModule(): void {
  revalidatePath("/modules/video-library", "layout");
}

export async function saveVideoComboAction(input: SaveVideoComboInput): Promise<VideoComboResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    const combo = saveVideoCombo(deps.videoLibraryRepo, input);
    refreshModule();
    return { ok: true, combo };
  } catch (error) {
    return toErrorResult(error, "Could not save the combo.");
  }
}

export async function deleteVideoComboAction(id: number): Promise<VideoComboResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    deleteVideoCombo(deps.videoLibraryRepo, id);
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not delete the combo.");
  }
}

export async function saveVideoComboGroupAction(input: SaveVideoComboGroupInput): Promise<VideoComboResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    const group = saveVideoComboGroup(deps.videoLibraryRepo, input);
    refreshModule();
    return { ok: true, group };
  } catch (error) {
    return toErrorResult(error, "Could not save the group.");
  }
}

/** Deletes a group; its combos move to Ungrouped. */
export async function deleteVideoComboGroupAction(id: number): Promise<VideoComboResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    deleteVideoComboGroup(deps.videoLibraryRepo, id);
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not delete the group.");
  }
}

/** Base64 as a plain argument, like the taxonomy icon actions: capped at 128 KB. */
export async function saveVideoComboGroupIconAction(
  id: number,
  mimeType: string,
  base64Data: string,
): Promise<VideoComboResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    setVideoComboGroupIcon(deps.videoLibraryRepo, id, { mimeType, base64Data } as ImageUploadInput);
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not save the group icon.");
  }
}

export async function clearVideoComboGroupIconAction(id: number): Promise<VideoComboResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    clearVideoComboGroupIcon(deps.videoLibraryRepo, id);
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not remove the group icon.");
  }
}
