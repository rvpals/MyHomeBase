import path from "node:path";
import { resolveInsideRoot } from "../shared/file-root";
import { codeOf, FileCenterError } from "./errors";
import type { FileCenterFileStore } from "./ports";

// Keeping every path File Center touches inside the root an admin configured.
//
// Any Tools user may copy, move and delete here (Min, 2026-12-15), so no path a client
// posts may reach outside the root. Three layers, each catching what the last can't:
//
//   1. `normalizeRelativePath` refuses `..` outright — a relative path that climbs is
//      never legitimate from this screen, so it is an error rather than "clamped".
//   2. `resolveInsideRoot` (shared) refuses anything that still resolves outside.
//   3. `confine` resolves LINKS and checks again, so a symbolic link inside the root
//      that points elsewhere cannot be followed out. Camera Roll accepts that gap; a
//      tool that deletes cannot.

const NOT_SET = "No folder is set up for File Center yet. An administrator can set one at Administration → Configuration → Application.";
const OUTSIDE = "That path is outside the File Center folder.";

/**
 * A client's path made canonical: forward slashes, no leading or trailing slash, no
 * `.` segments, `""` for the root. Throws on `..`.
 */
export function normalizeRelativePath(input: string): string {
  const segments = input
    .replace(/\\/g, "/")
    .split("/")
    .filter((segment) => segment !== "" && segment !== ".");
  if (segments.includes("..")) throw new FileCenterError(OUTSIDE);
  return segments.join("/");
}

export function joinRelative(parent: string, name: string): string {
  return parent === "" ? name : `${parent}/${name}`;
}

/** The folder a relative path sits in; the root's parent is `null`. */
export function parentOf(relative: string): string | null {
  if (relative === "") return null;
  const slash = relative.lastIndexOf("/");
  return slash === -1 ? "" : relative.slice(0, slash);
}

/** The last segment of a relative path; the root's is `""`. */
export function baseNameOf(relative: string): string {
  return relative.slice(relative.lastIndexOf("/") + 1);
}

/** The root, resolved. Throws when none is set. */
export function resolveRoot(root: string): string {
  if (root.trim() === "") throw new FileCenterError(NOT_SET);
  return path.resolve(root.trim());
}

/** A relative path made absolute inside the root. No disk access. */
export function toAbsolute(root: string, relative: string): string {
  return resolveInsideRoot(resolveRoot(root), normalizeRelativePath(relative), { notSet: NOT_SET, outside: OUTSIDE });
}

/** An absolute path inside the root, made relative with forward slashes. */
export function toRelative(root: string, absolute: string): string {
  return path.relative(resolveRoot(root), absolute).split(path.sep).join("/");
}

/** Whether `child` is `parent` or inside it. Both absolute. */
export function isSameOrInside(parent: string, child: string): boolean {
  const relative = path.relative(parent, child);
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

export interface ConfinedPath {
  /** Canonical relative path. */
  relative: string;
  /** Absolute path inside the root (links NOT resolved, so it reads like the share). */
  absolute: string;
}

/**
 * A relative path, checked to exist and to really live inside the root once every link
 * on the way is resolved. Throws `FileCenterError` otherwise.
 *
 * For a path that doesn't exist yet (a new folder, an upload), confine its parent and
 * join the validated name.
 */
export async function confine(root: string, relative: string, store: FileCenterFileStore): Promise<ConfinedPath> {
  const canonical = normalizeRelativePath(relative);
  const absolute = toAbsolute(root, canonical);
  let realRoot: string;
  try {
    realRoot = await store.realPath(resolveRoot(root));
  } catch (error) {
    throw new FileCenterError(
      `The File Center folder ${resolveRoot(root)} can't be opened (${codeOf(error) ?? String(error)}). Check it at Administration → Configuration → Application.`,
    );
  }
  let real: string;
  try {
    real = await store.realPath(absolute);
  } catch (error) {
    if (codeOf(error) === "ENOENT") throw new FileCenterError(`/${canonical} no longer exists.`);
    throw error;
  }
  if (!isSameOrInside(realRoot, real)) throw new FileCenterError(OUTSIDE);
  return { relative: canonical, absolute };
}

/** `confine`, and it must be a folder. */
export async function confineFolder(root: string, relative: string, store: FileCenterFileStore): Promise<ConfinedPath> {
  const confined = await confine(root, relative, store);
  if (!(await store.stat(confined.absolute)).isFolder) {
    throw new FileCenterError(`/${confined.relative} is not a folder.`);
  }
  return confined;
}
