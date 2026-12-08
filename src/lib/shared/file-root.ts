// Node filesystem helpers shared by the stores that keep files under a folder the
// reader configures: Documents, the HSA receipts, Video Library and Backup.
//
// Server-only: it imports `node:fs`. Never import it from a module a client
// component reaches; each store imports it directly, as the stores themselves are.
//
// What stays with each caller, on purpose: its error wording, its probe file's
// name, and its set of NAS housekeeping folders to skip (Video Library adds
// `#snapshot`, for instance).

import { constants } from "node:fs";
import { access, readdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";

/** A Node error's `code` (`ENOENT`, `EACCES`...), or `undefined` for anything else. */
export function errorCode(error: unknown): string | undefined {
  return (error as NodeJS.ErrnoException)?.code;
}

export interface ResolveInsideRootMessages {
  /**
   * Thrown for a blank root. Leave it out to skip the blank check, which is how the
   * backup store has always behaved: a blank root there resolves to the working
   * folder, and its callers never pass one.
   */
  notSet?: string;
  /** Thrown when the path would land outside the root. */
  outside: string;
}

/**
 * Resolves a relative path inside `root`, refusing one that escapes it.
 *
 * This is the guard between a stored or crafted relative path and the rest of the
 * share: `..`, an absolute path and a sibling folder sharing the root's prefix
 * (`/docs-old` beside `/docs`) all throw.
 */
export function resolveInsideRoot(
  root: string,
  relativePath: string,
  messages: ResolveInsideRootMessages,
): string {
  if (messages.notSet !== undefined && root.trim() === "") throw new Error(messages.notSet);
  const base = path.resolve(root);
  const target = path.resolve(base, relativePath);
  if (target !== base && !target.startsWith(base + path.sep)) {
    throw new Error(messages.outside);
  }
  return target;
}

/** What a configured folder turned out to be. */
export type WritableFolderCheck =
  | { kind: "ok"; path: string }
  | { kind: "missing"; path: string }
  | { kind: "not-a-directory"; path: string }
  | { kind: "not-writable"; path: string; reason: string };

/** `WritableFolderCheck`, plus the answer for a root nobody has set. */
export type WritableRootCheck = WritableFolderCheck | { kind: "not-configured" };

/**
 * Whether `folder` exists, is a folder, and really accepts a write.
 *
 * `access(W_OK)` alone is not trusted: on an SMB share or a Synology ACL it can
 * report writable for a folder that then refuses the write. Writing and removing a
 * probe file named `<probePrefix><pid>-<time>` is the only honest answer.
 *
 * `folder` is used as given -- trim it first. No blank check: see `checkWritableRoot`.
 */
export async function probeWritableFolder(
  folder: string,
  probePrefix: string,
): Promise<WritableFolderCheck> {
  try {
    const stats = await stat(folder);
    if (!stats.isDirectory()) return { kind: "not-a-directory", path: folder };
  } catch (error) {
    if (errorCode(error) === "ENOENT") return { kind: "missing", path: folder };
    return { kind: "not-writable", path: folder, reason: errorCode(error) ?? String(error) };
  }

  const probe = path.join(folder, `${probePrefix}${process.pid}-${Date.now()}`);
  try {
    await access(folder, constants.W_OK);
    await writeFile(probe, "ok");
    await rm(probe, { force: true });
    return { kind: "ok", path: folder };
  } catch (error) {
    return { kind: "not-writable", path: folder, reason: errorCode(error) ?? String(error) };
  }
}

/** `probeWritableFolder` for a configured root: blank means `not-configured`. */
export async function checkWritableRoot(root: string, probePrefix: string): Promise<WritableRootCheck> {
  const trimmed = root.trim();
  if (trimmed === "") return { kind: "not-configured" };
  return probeWritableFolder(trimmed, probePrefix);
}

/** One folder's sub-folders, for a folder picker. */
export interface ChildFolderListing {
  /** The folder being shown, as the server resolved it. */
  path: string;
  /** Its parent, or `null` at a filesystem root. */
  parent: string | null;
  /** Sub-folder names, alphabetical. Hidden and skipped folders are left out. */
  folders: string[];
}

/**
 * The sub-folders of `absolutePath`, for a server-side folder picker. A blank path
 * starts at the filesystem root of the working folder's drive.
 *
 * Leaves out dot-folders and any name in `skipped` (compared lower-cased), and sorts
 * case-insensitively. Throws a sentence the picker shows as-is when the folder
 * can't be opened.
 */
export async function listChildFolders(
  absolutePath: string,
  skipped: ReadonlySet<string>,
): Promise<ChildFolderListing> {
  const start = absolutePath.trim() === "" ? path.parse(process.cwd()).root : absolutePath.trim();
  const resolved = path.resolve(start);
  let entries;
  try {
    entries = await readdir(resolved, { withFileTypes: true });
  } catch (error) {
    const code = errorCode(error);
    throw new Error(
      code === "ENOENT"
        ? `There is no folder at ${resolved}.`
        : code === "ENOTDIR"
          ? `${resolved} is a file, not a folder.`
          : `The server cannot open ${resolved} (${code ?? "unknown error"}).`,
    );
  }
  const folders = entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .filter((name) => !name.startsWith(".") && !skipped.has(name.toLowerCase()))
    .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
  const parent = path.dirname(resolved);
  return { path: resolved, parent: parent === resolved ? null : parent, folders };
}
