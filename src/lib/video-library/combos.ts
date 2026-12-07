// The Video Library's taxonomy combos (migration 0198), under this module's names. The
// types, schema and rules are the shared ones in `@/lib/shared/taxonomy-combos` — this
// file only re-exports them, so the barrel, the repository, the use-cases and the CLI
// keep the names they already use. No Node imports: client components may import it.

export {
  MAX_COMBO_GROUP_ICON_BYTES as MAX_VIDEO_COMBO_GROUP_ICON_BYTES,
  UNGROUPED_COMBO_LABEL as UNGROUPED_VIDEO_COMBO_LABEL,
  applyTaxonomyCombo as applyVideoCombo,
  comboPickerNeedsGroupStep as videoComboPickerNeedsGroupStep,
  describeTaxonomyCombo as describeVideoCombo,
  groupTaxonomyCombos as groupVideoCombos,
  parseStoredComboNames,
  saveTaxonomyComboGroupSchema as saveVideoComboGroupSchema,
  saveTaxonomyComboSchema as saveVideoComboSchema,
  searchTaxonomyCombos as searchVideoCombos,
  withoutComboName,
} from "@/lib/shared/taxonomy-combos";

export type {
  SaveTaxonomyComboGroupInput as SaveVideoComboGroupInput,
  SaveTaxonomyComboInput as SaveVideoComboInput,
  TaxonomyCombo as VideoTaxonomyCombo,
  TaxonomyComboGroup as VideoComboGroup,
  TaxonomyComboGroupRef as VideoComboGroupRef,
  TaxonomyComboGroupWriteData as VideoComboGroupWriteData,
  TaxonomyComboSection as VideoComboSection,
  TaxonomyComboWriteData as VideoComboWriteData,
} from "@/lib/shared/taxonomy-combos";
