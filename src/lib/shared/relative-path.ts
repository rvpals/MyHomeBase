// Relative-path handling shared by every module that turns a stored or requested
// relative path into a file under a configured root: the music catalog, the photo
// archive, video roots and the code-test probes.
//
// Pure string logic on purpose -- no `node:path`, no filesystem. That makes the
// traversal rules testable directly, which matters because this is the code that
// stands between a database value or a request parameter and an arbitrary file read.
//
// A SPACE IS LEGAL in a segment. The photo archive's event folders are named
// `2019-06-09 Von Thun Farm Strawberry Festival`, so rejecting spaces would reject
// the archive.

/**
 * Normalises a path to the stored form: forward slashes, no leading or trailing
 * slash, no `.` segments, no repeated slashes.
 *
 * `..` segments are NOT resolved here -- they are rejected by `isSafeRelativePath`.
 * Resolving them would silently turn a traversal attempt into a valid-looking
 * path, which is exactly the failure this pair of functions exists to prevent.
 */
export function normaliseRelativePath(relativePath: string): string {
  return relativePath
    .replace(/\\/g, "/")
    .split("/")
    .filter((segment) => segment !== "" && segment !== ".")
    .join("/");
}

/**
 * Whether a relative path is safe to join onto a root.
 *
 * Rejects anything that could escape the root or address something other than a
 * plain relative file:
 *
 * - `..` in any segment -- the traversal case.
 * - An absolute POSIX path (`/etc/passwd`).
 * - A Windows drive or UNC path (`C:/...`, `//server/share`) -- a hand-edited or
 *   restored row must not be trusted.
 * - A NUL byte, which can truncate a path inside a native filesystem call.
 */
export function isSafeRelativePath(relativePath: string): boolean {
  if (relativePath.trim() === "") return false;
  if (relativePath.includes("\0")) return false;

  const withForwardSlashes = relativePath.replace(/\\/g, "/");
  if (withForwardSlashes.startsWith("/")) return false;
  // A drive letter (`C:`) or any other scheme-ish prefix.
  if (/^[a-zA-Z]:/.test(withForwardSlashes)) return false;

  return normaliseRelativePath(withForwardSlashes)
    .split("/")
    .every((segment) => segment !== "..");
}

/**
 * The root with backslashes folded to forward slashes and any trailing slash
 * removed, so joining always produces exactly one separator.
 *
 * A leading `//` is preserved -- that is a UNC host, not a redundant slash.
 *
 * Does NOT trim: callers that treat a whitespace-only root as "not configured"
 * trim before calling (the photo archive does; the music catalog never has).
 */
export function normaliseRoot(root: string): string {
  return root.replace(/\\/g, "/").replace(/[/]+$/, "");
}

/**
 * Joins a relative path onto a root, or returns `undefined` when the path is not
 * safe or the root is blank.
 *
 * `undefined` rather than a thrown error: the callers are routes serving a file,
 * and an unsafe path is a 404, not a 500. They must treat `undefined` as "no such
 * file" and never fall back to an unchecked join.
 *
 * The root keeps its own separators, so a Windows UNC root (`//NAS_DS223/MEDIA`)
 * and a POSIX root (`/volume1/MEDIA`) both work -- Node accepts forward slashes on
 * both platforms.
 */
export function resolveUnderRoot(root: string, relativePath: string): string | undefined {
  if (!isSafeRelativePath(relativePath)) return undefined;

  const normalisedRoot = normaliseRoot(root);
  if (normalisedRoot === "") return undefined;

  return `${normalisedRoot}/${normaliseRelativePath(relativePath)}`;
}
