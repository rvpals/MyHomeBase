import { z } from "zod";
// Type-only: `defaults.ts` imports this file, and the settings index re-exports the
// SQLite repository.
import type { SettingsRepository } from "@/lib/settings/ports";
import { isMp4FileName } from "@/lib/video/formats";
import type { VrVideoFileStore } from "./vr-video";

// Code Tester -> VR Video's one setting: the folder it may browse and stream from.
//
// An APP setting (sys_app_settings), not a module setting: the Code Tester belongs to
// Administration, which is no module, so there is no module row to hang it off -- the
// same reasoning as the system log's switches (migrations/0168). Edited at
// Administration -> Configuration -> Application; seeded blank by migrations/0192.
//
// Read on every request rather than once at boot, so a changed folder applies at once.

export const VR_VIDEO_ROOT_SETTING_KEY = "code_tester_vr_video_root";

export const VR_VIDEO_ROOT_DESCRIPTION =
  "The folder Administration → Code Tester → VR Video may browse and stream .mp4 files from (read-only; nothing outside it is reachable). Blank switches the card off.";

/** What the Save button posts: a server path, or blank for off. */
export const vrVideoRootSchema = z
  .string()
  .trim()
  .max(1024, "That path is too long.")
  .refine((value) => !value.includes("\0"), "Not a valid path.");

/** The stored folder, trimmed; `""` when unset -- the card is then off. */
export function resolveVrVideoRoot(settings: readonly { key: string; value: string }[]): string {
  return settings.find((setting) => setting.key === VR_VIDEO_ROOT_SETTING_KEY)?.value.trim() ?? "";
}

export interface VrVideoRootDeps {
  settingsRepo: Pick<SettingsRepository, "listSettings" | "setValue">;
  /** Builds the read-only store over one root. The Node one in wiring. */
  storeFor: (root: string) => VrVideoFileStore;
}

/** The store over whatever folder is configured right now. */
export function vrVideoStoreFrom(deps: VrVideoRootDeps): VrVideoFileStore {
  return deps.storeFor(resolveVrVideoRoot(deps.settingsRepo.listSettings()));
}

export type SaveVrVideoRootResult =
  | { ok: true; root: string; mp4Count?: number }
  | { ok: false; error: string };

/**
 * Saves the folder. A non-blank path must be a folder the server can open, or nothing
 * is stored: a wrong path saved silently would surface later as a card that "can't
 * read" every folder, with no hint that the setting is the cause. Blank is saved as off.
 */
export async function saveVrVideoRoot(deps: VrVideoRootDeps, input: unknown): Promise<SaveVrVideoRootResult> {
  const parsed = vrVideoRootSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Not a valid path." };
  const root = parsed.data;

  if (root === "") {
    deps.settingsRepo.setValue(VR_VIDEO_ROOT_SETTING_KEY, "");
    return { ok: true, root };
  }

  const store = deps.storeFor(root);
  if (!(await store.isRootAvailable())) {
    return { ok: false, error: `The server can't open ${root} as a folder. Check the path and the share's permissions.` };
  }
  const contents = await store.listFolder("");
  deps.settingsRepo.setValue(VR_VIDEO_ROOT_SETTING_KEY, root);
  return { ok: true, root, mp4Count: contents?.files.filter((file) => isMp4FileName(file.name)).length };
}
