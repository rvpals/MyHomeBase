// The Document Library's tree: categories at the top level, the tags actually in use
// beneath each one.
//
// The shaping itself now lives in `@/lib/shared/taxonomy-tree`, promoted when the Video
// Library became its second caller. These are its Document Library names, kept so no
// caller here had to change — the functions are the same functions.

export {
  UNCATEGORIZED_ID,
  UNCATEGORIZED_LABEL,
  attachTagIcons,
  buildTaxonomyTree as buildDocumentTree,
  isInTreeSelection,
  treeSelectionFilter,
  type TaxonomyTreeCategory as DocumentTreeCategory,
  type TaxonomyTreeTag as DocumentTreeTag,
} from "@/lib/shared/taxonomy-tree";
