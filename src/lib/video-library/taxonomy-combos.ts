// The Video Library's taxonomy-combo use-cases (migration 0198), under this module's
// names. The bodies are the shared ones in `@/lib/taxonomy-combo-store` — identical to
// the Document Library's, which is why they live there — so the barrel, the actions and
// the CLI keep the names they already use. Types, schema and the apply rule are
// `combos.ts`.

export {
  clearTaxonomyComboGroupIcon as clearVideoComboGroupIcon,
  deleteTaxonomyCombo as deleteVideoCombo,
  deleteTaxonomyComboGroup as deleteVideoComboGroup,
  getTaxonomyComboByName as getVideoComboByName,
  getTaxonomyComboGroupByName as getVideoComboGroupByName,
  getTaxonomyComboGroupIcon as getVideoComboGroupIcon,
  listTaxonomyComboGroups as listVideoComboGroups,
  listTaxonomyCombos as listVideoCombos,
  saveTaxonomyCombo as saveVideoCombo,
  saveTaxonomyComboGroup as saveVideoComboGroup,
  setTaxonomyComboGroupIcon as setVideoComboGroupIcon,
} from "@/lib/taxonomy-combo-store/use-cases";
