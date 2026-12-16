import path from "node:path";
import { createConcurrencyLimit } from "../shared/concurrency";
import { isHiddenName, kindOf } from "./kinds";
import { confineFolder, joinRelative, parentOf, resolveRoot } from "./paths";
import type { FileCenterFileStore, FolderItem } from "./ports";
import type { FileCenterEntry, FolderListing } from "./types";

/**
 * `stat` calls in flight at once. Over SMB each one is a round trip, so a folder of
 * 20,000 photos is dominated by latency, not by disk; 16 hides most of it without
 * flooding the NAS's four-thread I/O pool for every other reader.
 */
export const STAT_CONCURRENCY = 16;

/**
 * One folder item made into an entry, with its size and date.
 *
 * A broken link (or a file deleted between `readdir` and `stat`) still lists, with no
 * size or date, rather than failing the whole folder over one name.
 */
export async function describeItem(
  folderAbsolute: string,
  folderRelative: string,
  item: FolderItem,
  store: FileCenterFileStore,
): Promise<FileCenterEntry> {
  let isFolder = item.isFolder;
  let size: number | null = null;
  let modifiedAt: string | null = null;
  try {
    const facts = await store.stat(path.join(folderAbsolute, item.name));
    isFolder = facts.isFolder;
    size = facts.isFolder ? null : facts.size;
    modifiedAt = facts.modifiedAt.toISOString();
  } catch {
    // Listed without facts; see above.
  }
  return {
    name: item.name,
    path: joinRelative(folderRelative, item.name),
    isFolder,
    kind: kindOf(item.name, isFolder),
    size,
    modifiedAt,
    hidden: isHiddenName(item.name),
  };
}

/**
 * Every entry in one folder, hidden ones included (flagged — the screen decides whether
 * to show them, so toggling "Show hidden" needs no round trip). Unsorted: the screen
 * sorts by whichever column the reader picks.
 */
export async function listFolder(root: string, relative: string, store: FileCenterFileStore): Promise<FolderListing> {
  const folder = await confineFolder(root, relative, store);
  const items = await store.readFolder(folder.absolute);
  const limit = createConcurrencyLimit(STAT_CONCURRENCY);
  const entries = await Promise.all(
    items.map((item) => limit(() => describeItem(folder.absolute, folder.relative, item, store))),
  );
  return {
    path: folder.relative,
    parent: parentOf(folder.relative),
    rootName: path.basename(resolveRoot(root)) || resolveRoot(root),
    entries,
  };
}

/**
 * One level of sub-folders, in the shape `FolderBrowser` expects, for the copy / move /
 * zip destination picker.
 *
 * The dialog shows and sends back `path`, so paths here are written `/Movies` — readable
 * as "inside the File Center folder" — and `normalizeRelativePath` strips the slash on
 * the way back in. `parent` is `null` at the root, which greys out "Up" there.
 */
export async function browseFolders(
  root: string,
  relative: string,
  store: FileCenterFileStore,
): Promise<{ path: string; parent: string | null; folders: string[] }> {
  const folder = await confineFolder(root, relative, store);
  const items = await store.readFolder(folder.absolute);
  const folders = items
    .filter((item) => item.isFolder && !item.isSymbolicLink && !isHiddenName(item.name))
    .map((item) => item.name)
    .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base", numeric: true }));
  const parent = parentOf(folder.relative);
  return { path: `/${folder.relative}`, parent: parent === null ? null : `/${parent}`, folders };
}
