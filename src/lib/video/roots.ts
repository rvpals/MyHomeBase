// The folders video may be played from, and who may play from each.
//
// The `VideoPlayer` component names a file by its FULL server path, so the stream route
// cannot trust the path to stay anywhere. Instead the path must sit inside one of the
// roots listed here, and the caller must pass that root's access check, before a single
// byte is read. A path inside none of them is a 404.
//
// Each feature that plays video adds its root here, resolved from its own setting:
// the Code Tester's folder (admins), and the Video Library's library and intake
// folders (`{ kind: "module", slug: "video-library" }`).

// Pure leaves only: these are reached from the client-safe parts of the module.
import { isSafeRelativePath, normaliseRelativePath } from "@/lib/shared/relative-path";
import { resolveVrVideoRoot } from "@/lib/code-test/vr-video-settings";

export type VideoRootAccess = { kind: "admin" } | { kind: "module"; slug: string };

export interface VideoRoot {
  /** Stable id, for logs. */
  id: string;
  /** The folder, as the server reaches it (`/volume1/...`, or `//NAS/...` from Windows). */
  path: string;
  access: VideoRootAccess;
}

/**
 * The Video Library's two folders, resolved by the caller from that module's own
 * settings (`sys_module_settings`, not the app settings passed beside them). Passed in
 * rather than read here so this module never imports the Video Library, which imports it.
 */
export interface VideoLibraryFolders {
  /** Where filed videos live. */
  libraryFolder: string;
  /** Where source files are dropped, so one can be previewed before it is filed. */
  intakeFolder: string;
}

/** The module slug the Video Library's folders are guarded by. */
export const VIDEO_LIBRARY_ACCESS_SLUG = "video-library";

/** Every configured root. A blank setting contributes nothing. */
export function resolveVideoRoots(
  settings: readonly { key: string; value: string }[],
  videoLibrary?: VideoLibraryFolders,
): VideoRoot[] {
  const roots: VideoRoot[] = [];
  const codeTester = resolveVrVideoRoot(settings);
  if (codeTester !== "") roots.push({ id: "code-tester", path: codeTester, access: { kind: "admin" } });
  const libraryAccess: VideoRootAccess = { kind: "module", slug: VIDEO_LIBRARY_ACCESS_SLUG };
  const libraryFolder = videoLibrary?.libraryFolder.trim() ?? "";
  if (libraryFolder !== "") roots.push({ id: "video-library", path: libraryFolder, access: libraryAccess });
  const intakeFolder = videoLibrary?.intakeFolder.trim() ?? "";
  if (intakeFolder !== "") roots.push({ id: "video-intake", path: intakeFolder, access: libraryAccess });
  return roots;
}

/** Forward slashes, no trailing slash. Keeps a leading `//` (a UNC share). */
function normaliseRootPath(path: string): string {
  return path.trim().replace(/\\/g, "/").replace(/\/+$/, "");
}

/**
 * Which root holds `fullPath`, and the path inside it -- or undefined when it sits in
 * none of them or tries to climb out (`..`, NUL). The innermost root wins when roots
 * nest. Case-insensitive, because the dev box reaches the NAS over SMB.
 */
export function locateVideo(
  fullPath: string,
  roots: readonly VideoRoot[],
): { root: VideoRoot; relative: string } | undefined {
  const path = fullPath.trim().replace(/\\/g, "/");
  const lowerPath = path.toLowerCase();
  let best: { root: VideoRoot; relative: string; length: number } | undefined;

  for (const root of roots) {
    const rootPath = normaliseRootPath(root.path);
    if (rootPath === "") continue;
    const prefix = `${rootPath}/`.toLowerCase();
    if (!lowerPath.startsWith(prefix)) continue;
    const rest = path.slice(prefix.length);
    if (!isSafeRelativePath(rest)) continue;
    const relative = normaliseRelativePath(rest);
    if (relative === "") continue;
    if (best === undefined || rootPath.length > best.length) best = { root, relative, length: rootPath.length };
  }
  return best === undefined ? undefined : { root: best.root, relative: best.relative };
}

/** A root and a path inside it, joined back into the full form `locateVideo` accepts. */
export function joinVideoPath(rootPath: string, relative: string): string {
  return relative === "" ? normaliseRootPath(rootPath) : `${normaliseRootPath(rootPath)}/${normaliseRelativePath(relative)}`;
}
