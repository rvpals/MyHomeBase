// Navigation folders: a heading that groups several modules (2026-12-09).
//
// Navigation only. A module in a folder keeps its slug, routes, access grant, icon and
// sections; `tree.modules` stays flat, so the filter, the breadcrumb, the active-module
// lookup and My Shortcuts never see folders. Only the four surfaces that list modules
// (side tree, top tabs, phone module list, Home carousel) group them, through
// `arrangeModules`.
//
// Fixed in code rather than admin-editable: one folder does not earn a management
// screen. A folder's id is persisted (as `folder:<id>` in the reader's expanded set)
// and its icon slot id is permanent, so neither is renamed once shipped.

import type { TreeFolder } from "./types";

/** A folder as declared: every member it may hold, whoever is reading. */
export interface ModuleFolderDefinition {
  id: string;
  label: string;
  hint?: string;
  iconSlot: string;
  moduleSlugs: readonly string[];
}

export const MODULE_FOLDERS: readonly ModuleFolderDefinition[] = [
  {
    id: "media-center",
    label: "Media Center",
    hint: "Music, pictures and videos.",
    iconSlot: "nav_folder_media_center",
    moduleSlugs: ["music-library", "picture-gallery", "video-library"],
  },
  {
    id: "knowledge-center",
    label: "Knowledge Center",
    hint: "Notes, documents and code snippets.",
    iconSlot: "nav_folder_knowledge_center",
    moduleSlugs: ["clips", "documents", "code-library"],
  },
];

/** The key a folder's open/closed state is stored under, beside module slugs. */
export function folderExpandKey(folderId: string): string {
  return `folder:${folderId}`;
}

/**
 * The folders one reader sees: each keeps only the members in `moduleSlugs` (the
 * modules this reader can reach), in that order, and a folder left with none is
 * dropped. A module named by two folders belongs to the first.
 */
export function buildFolders(
  definitions: readonly ModuleFolderDefinition[],
  moduleSlugs: readonly string[],
): TreeFolder[] {
  const claimed = new Set<string>();
  const folders: TreeFolder[] = [];
  for (const definition of definitions) {
    const members = moduleSlugs.filter((slug) => definition.moduleSlugs.includes(slug) && !claimed.has(slug));
    if (members.length === 0) continue;
    for (const slug of members) claimed.add(slug);
    folders.push({
      id: definition.id,
      label: definition.label,
      hint: definition.hint,
      iconSlot: definition.iconSlot,
      moduleSlugs: members,
    });
  }
  return folders;
}

/** The folder holding a module, or `undefined` for a module in none. */
export function folderOfModule(folders: readonly TreeFolder[] | undefined, slug: string | undefined): TreeFolder | undefined {
  if (!folders || slug === undefined) return undefined;
  return folders.find((folder) => folder.moduleSlugs.includes(slug));
}

/** One top-level entry of a module list: a module on its own, or a folder of them. */
export type ArrangedEntry<T> =
  | { kind: "module"; module: T }
  | { kind: "folder"; folder: TreeFolder; modules: T[] };

/**
 * A module list grouped into folders, for drawing.
 *
 * The folder takes the place of its **first** member in the caller's order (the
 * admin's module sequence), and its members follow that same order inside it, so
 * reordering modules still moves things where the reader expects. Members missing
 * from `modules` are skipped; a folder none of whose members is present is not drawn.
 * Anything without a folder (Administration, a module in no folder) stays as it is.
 */
export function arrangeModules<T extends { slug: string }>(
  modules: readonly T[],
  folders: readonly TreeFolder[] | undefined,
): ArrangedEntry<T>[] {
  const entries: ArrangedEntry<T>[] = [];
  const placed = new Set<string>();
  for (const appModule of modules) {
    const folder = folderOfModule(folders, appModule.slug);
    if (!folder) {
      entries.push({ kind: "module", module: appModule });
      continue;
    }
    if (placed.has(folder.id)) continue;
    placed.add(folder.id);
    entries.push({
      kind: "folder",
      folder,
      modules: modules.filter((candidate) => folder.moduleSlugs.includes(candidate.slug)),
    });
  }
  return entries;
}
