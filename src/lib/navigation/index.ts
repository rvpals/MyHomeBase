// The navigation tree — the app's whole navigation as data.
//
// The barrel every consumer imports from, so `@/lib/navigation` is the one path
// that appears in a shell or a component. Same shape as `src/lib/floating/index.ts`.

export {
  collapseAllModules,
  expandAllModules,
  parseExpandedModules,
  resolveInitialExpanded,
  serializeExpandedModules,
  toggleExpandedModule,
} from "./collapse";
export { filterTree, groupHitsByModule, type FilterHit } from "./filter";
export {
  arrangeModules,
  buildFolders,
  folderExpandKey,
  folderOfModule,
  MODULE_FOLDERS,
  type ArrangedEntry,
  type ModuleFolderDefinition,
} from "./folders";
export { splitTabs, type TabCandidate, type TabSplit } from "./tab-overflow";
export type { SectionSource } from "./ports";
export {
  buildNavigationTree,
  findActiveModule,
  findActiveSection,
  flattenTree,
  HOME_SECTION,
  type NavigationModuleInput,
} from "./tree";
export type { NavigationTree, TreeFolder, TreeModule, TreeSection } from "./types";
