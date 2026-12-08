// Taxonomy combos and their groups, stored per module — the public surface.
//
// The pure rules (types, schemas, apply/search/group) are `@/lib/shared/taxonomy-combos`.
// This module adds what needs a repository: the port, the use-cases, the SQLite store
// and its fake. Used by the Document Library (`doc_`) and the Video Library (`vid_`);
// each re-exports the use-cases under its own names, so import those from the module
// barrel (`@/lib/documents`, `@/lib/video-library`) in app and CLI code.
//
// Journal's combos (`jrn_`, migrations 0177/0197) are NOT on this yet: its use-cases
// differ (it does not trim a combo's description), and folding it in would change what
// it saves.

export type { ComboNameField, TaxonomyComboRepository } from "./ports";
export {
  clearTaxonomyComboGroupIcon,
  deleteTaxonomyCombo,
  deleteTaxonomyComboGroup,
  getTaxonomyComboByName,
  getTaxonomyComboGroupByName,
  getTaxonomyComboGroupIcon,
  listTaxonomyComboGroups,
  listTaxonomyCombos,
  saveTaxonomyCombo,
  saveTaxonomyComboGroup,
  setTaxonomyComboGroupIcon,
} from "./use-cases";
export { SqliteTaxonomyComboStore, type TaxonomyComboTablePrefix } from "./repository";
export { FakeTaxonomyComboStore } from "./fakes";
