// The Document Library's taxonomy-combo use-cases (migration 0199), under this module's
// names. The bodies are the shared ones in `@/lib/taxonomy-combo-store` — identical to
// the Video Library's, which is why they live there — so the barrel, the actions and the
// CLI keep the names they already use. Types, schema and the apply rule are `combos.ts`.

export {
  clearTaxonomyComboGroupIcon as clearDocumentComboGroupIcon,
  deleteTaxonomyCombo as deleteDocumentCombo,
  deleteTaxonomyComboGroup as deleteDocumentComboGroup,
  getTaxonomyComboByName as getDocumentComboByName,
  getTaxonomyComboGroupByName as getDocumentComboGroupByName,
  getTaxonomyComboGroupIcon as getDocumentComboGroupIcon,
  listTaxonomyComboGroups as listDocumentComboGroups,
  listTaxonomyCombos as listDocumentCombos,
  saveTaxonomyCombo as saveDocumentCombo,
  saveTaxonomyComboGroup as saveDocumentComboGroup,
  setTaxonomyComboGroupIcon as setDocumentComboGroupIcon,
} from "@/lib/taxonomy-combo-store/use-cases";
