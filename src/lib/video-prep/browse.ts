import path from "node:path";
import { resolveInsideRoot } from "@/lib/shared/file-root";
import type { VideoPrepFileStore } from "./ports";

// One level of the folders under the root, for the screen's Browse dialog.
//
// Same shape as `FolderBrowserListing` in src/components/folder-browser.tsx. `parent` is
// `null` AT THE ROOT, which greys out "Up one level" there — the dialog cannot walk a
// Tools user out of the root. A requested path outside it opens the root instead of
// failing, so a stale path still gives the reader somewhere to start.

export interface VideoPrepFolderListing {
  path: string;
  parent: string | null;
  folders: string[];
}

export async function browseVideoPrepFolders(
  root: string,
  requested: string,
  files: VideoPrepFileStore,
): Promise<VideoPrepFolderListing> {
  if (root.trim() === "") throw new Error("No root folder is set up for Video Library Preparation yet.");
  const rootPath = path.resolve(root.trim());
  let folder: string;
  try {
    folder = resolveInsideRoot(rootPath, requested.trim() === "" ? "." : requested.trim(), { outside: "outside" });
  } catch {
    folder = rootPath;
  }
  const folders = await files.listFolders(folder);
  return { path: folder, parent: folder === rootPath ? null : path.dirname(folder), folders };
}
