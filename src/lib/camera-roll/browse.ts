import path from "node:path";
import { resolveWithinRoot } from "./paths";
import type { CameraRollFileStore } from "./ports";

// One level of the folders under the root, for the screen's Browse dialog.
//
// Same shape as `FolderBrowserListing` in src/components/folder-browser.tsx. `parent` is
// `null` AT THE ROOT, which greys out "Up one level" there — the dialog cannot walk a
// Tools user out of the root. A requested path outside it opens the root instead of
// failing, so a stale favorite still gives the reader somewhere to start.

export interface CameraRollFolderListing {
  path: string;
  parent: string | null;
  folders: string[];
}

export async function browseCameraRollFolders(
  root: string,
  requested: string,
  files: CameraRollFileStore,
): Promise<CameraRollFolderListing> {
  if (root.trim() === "") throw new Error("No root folder is set up for the Camera Roll Sorter yet.");
  const rootPath = path.resolve(root.trim());
  const folder = resolveWithinRoot(rootPath, requested) ?? rootPath;
  const folders = await files.listFolders(folder);
  return { path: folder, parent: folder === rootPath ? null : path.dirname(folder), folders };
}
