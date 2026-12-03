import path from "node:path";

// Keeping every folder this tool touches inside the root an admin configured.
//
// Any Tools user may run the sorter (Min, 2026-12-02), and it copies, moves and renames
// files on the server — so neither the folder browser nor a run may reach outside the
// configured root, whatever path a client posts. `path.resolve` first, so `..` segments
// and a trailing slash can't smuggle a path out.
//
// Limitation, stated rather than hidden: a symbolic link INSIDE the root that points
// outside it is followed. Synology shares don't create those on their own.

/** `candidate`, resolved, when it is the root or inside it; otherwise `undefined`. */
export function resolveWithinRoot(root: string, candidate: string): string | undefined {
  if (root.trim() === "") return undefined;
  const resolvedRoot = path.resolve(root.trim());
  const resolved = path.resolve(resolvedRoot, candidate.trim() === "" ? "." : candidate.trim());
  const relative = path.relative(resolvedRoot, resolved);
  if (relative === "") return resolved;
  if (relative.startsWith("..") || path.isAbsolute(relative)) return undefined;
  return resolved;
}

/** Whether one folder is the other or sits inside it. */
export function isSameOrInside(parent: string, child: string): boolean {
  const relative = path.relative(path.resolve(parent), path.resolve(child));
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}
