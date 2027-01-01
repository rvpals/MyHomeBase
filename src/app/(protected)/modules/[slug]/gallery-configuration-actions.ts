"use server";

// Picture Gallery → Configuration's server actions. Thin adapters: authorise, call
// `@/lib/picture-browser`, revalidate.
//
// Both are ADMIN-ONLY. The starting folder is household-wide and it decides which part
// of the NAS everyone with Picture Gallery can browse and download from -- not a reader
// preference. Checking a folder is admin-only too, since it reads an arbitrary path the
// caller typed.

import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import { FileCenterError } from "@/lib/file-center";
import {
  checkPictureBrowserRoot,
  setPictureBrowserRoot,
  type PictureBrowserRootCheck,
} from "@/lib/picture-browser";
import { deps } from "@/lib/wiring";
import { requireAdmin } from "../../require-access";

const GALLERY_PATH = "/modules/picture-gallery";

export interface ActionResult {
  ok: boolean;
  error?: string;
}

/** Words for the file-system failures an admin can actually act on. */
function describeReadFailure(error: unknown): string | undefined {
  const code = (error as { code?: unknown } | null)?.code;
  if (code === "ENOENT") return "That folder does not exist, or the server cannot see it.";
  if (code === "EACCES" || code === "EPERM") return "The server is not allowed to read that folder.";
  if (code === "ENOTDIR") return "That path is a file, not a folder.";
  return undefined;
}

function toErrorResult(error: unknown, fallback: string): ActionResult {
  if (error instanceof ZodError) return { ok: false, error: error.issues[0]?.message ?? fallback };
  if (error instanceof FileCenterError) return { ok: false, error: error.message };
  const known = describeReadFailure(error);
  if (known) return { ok: false, error: known };
  console.error(`[gallery-configuration] ${fallback}`, error);
  return { ok: false, error: `${fallback} ${error instanceof Error ? error.message : ""}`.trim() };
}

export interface SaveBrowseRootResult extends ActionResult {
  /** The stored value after the save; `""` when cleared. */
  browseRoot?: string;
}

/** Sets the Picture Browser's starting folder, or clears it with `""`. */
export async function setPictureBrowserRootAction(value: string): Promise<SaveBrowseRootResult> {
  try {
    await requireAdmin();
    if (typeof value !== "string") return { ok: false, error: "That path is not valid." };
    const settings = setPictureBrowserRoot(deps.moduleRepo, deps.moduleSettingsRepo, value);
    revalidatePath(`${GALLERY_PATH}/picture-browser`);
    revalidatePath(`${GALLERY_PATH}/configuration`);
    return { ok: true, browseRoot: settings.browseRoot };
  } catch (error) {
    return toErrorResult(error, "Could not save the starting folder.");
  }
}

export interface CheckBrowseRootResult extends ActionResult {
  check?: PictureBrowserRootCheck;
}

/** Reads the top of a typed (not necessarily saved) folder, to prove the server can open it. */
export async function checkPictureBrowserRootAction(value: string): Promise<CheckBrowseRootResult> {
  try {
    await requireAdmin();
    if (typeof value !== "string") return { ok: false, error: "That path is not valid." };
    return { ok: true, check: await checkPictureBrowserRoot(value, deps.fileCenterFiles) };
  } catch (error) {
    return toErrorResult(error, "Could not read that folder.");
  }
}
