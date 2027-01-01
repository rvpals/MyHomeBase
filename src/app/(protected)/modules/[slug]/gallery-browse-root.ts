import { effectivePictureBrowserRoot, getPictureBrowserSettings } from "@/lib/picture-browser";
import { deps } from "@/lib/wiring";
import { configuredPhotoRoot } from "./journal-photo-root";

// Where Picture Gallery → Picture Browser starts, for every server-side caller that
// needs it (the section page, its actions, the download and thumbnail routes).
//
// A plain module rather than part of a `"use server"` file, which may only export async
// functions -- the same reason `journal-photo-root.ts` is one. One answer to "which
// folder is the browser confined to", whoever asks.
//
// Read per call, so a change on the Configuration section takes effect on the next
// click with no restart.

/**
 * The Picture Browser's starting folder: the gallery's `picture_browser_root` setting,
 * else the Journal archive, else `""` (not configured).
 */
export function pictureBrowserRoot(): string {
  const { browseRoot } = getPictureBrowserSettings(deps.moduleRepo, deps.moduleSettingsRepo);
  return effectivePictureBrowserRoot(browseRoot, browseRoot === "" ? configuredPhotoRoot() : "");
}
