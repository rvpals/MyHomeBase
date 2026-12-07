// The Document Library's taxonomy combos (migration 0199), under this module's names.
// The types, schema and rules are the shared ones in `@/lib/shared/taxonomy-combos` —
// this file only re-exports them, so the barrel, the repository, the use-cases and the
// CLI keep the names they already use. No Node imports: client components may import it.

export {
  MAX_COMBO_GROUP_ICON_BYTES as MAX_DOCUMENT_COMBO_GROUP_ICON_BYTES,
  UNGROUPED_COMBO_LABEL as UNGROUPED_DOCUMENT_COMBO_LABEL,
  applyTaxonomyCombo as applyDocumentCombo,
  comboPickerNeedsGroupStep as documentComboPickerNeedsGroupStep,
  describeTaxonomyCombo as describeDocumentCombo,
  groupTaxonomyCombos as groupDocumentCombos,
  parseStoredComboNames,
  saveTaxonomyComboGroupSchema as saveDocumentComboGroupSchema,
  saveTaxonomyComboSchema as saveDocumentComboSchema,
  searchTaxonomyCombos as searchDocumentCombos,
  withoutComboName,
} from "@/lib/shared/taxonomy-combos";

export type {
  SaveTaxonomyComboGroupInput as SaveDocumentComboGroupInput,
  SaveTaxonomyComboInput as SaveDocumentComboInput,
  TaxonomyCombo as DocumentTaxonomyCombo,
  TaxonomyComboGroup as DocumentComboGroup,
  TaxonomyComboGroupRef as DocumentComboGroupRef,
  TaxonomyComboGroupWriteData as DocumentComboGroupWriteData,
  TaxonomyComboSection as DocumentComboSection,
  TaxonomyComboWriteData as DocumentComboWriteData,
} from "@/lib/shared/taxonomy-combos";
