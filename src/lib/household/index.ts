// The Household module's front door. Everything outside imports from here.

export {
  RECIPE_RATING_MAX,
  RECIPE_RATING_MIN,
  RECIPE_TAG_EDIT_MODES,
  type Recipe,
  type RecipeImage,
  type RecipeCategoryCount,
  type RecipeSummary,
  type RecipeTagCount,
  type RecipeTagEditMode,
} from "./types";
export {
  MAX_RECIPE_PICTURE_BYTES,
  bulkDeleteRecipesSchema,
  bulkUpdateRecipesSchema,
  createRecipeSchema,
  recipeIdSchema,
  recipeIdsSchema,
  recipePictureSchema,
  recipeQuerySchema,
  setRecipePictureSchema,
  updateRecipeSchema,
  type BulkDeleteRecipesInput,
  type BulkUpdateRecipesData,
  type BulkUpdateRecipesInput,
  type CreateRecipeInput,
  type RecipePictureInput,
  type RecipeQuery,
  type RecipeQueryInput,
  type RecipeWriteData,
  type SetRecipePictureInput,
  type UpdateRecipeInput,
} from "./schema";
export type { HouseholdRepository } from "./ports";
export {
  bulkUpdateRecipes,
  clearRecipeImage,
  createRecipe,
  deleteRecipe,
  deleteRecipes,
  getRecipe,
  getRecipeImage,
  incrementMadeCount,
  listRecipeCategories,
  listRecipeTags,
  listRecipes,
  pickRandomRecipes,
  setRecipeImage,
  toLines,
  updateRecipe,
} from "./household";
export {
  RECIPE_PICTURE_MAX_EDGE,
  RECIPE_PICTURE_WEBP_QUALITY,
  resizeRecipePicture,
} from "./resize-recipe-picture";
export {
  RECIPE_IMPORT_FIELDS,
  RECIPE_LIST_FIELDS,
  autoMapRecipeHeaders,
  defaultRecipeFieldOptions,
  importRecipesCsv,
  planRecipeImport,
  testRecipeImport,
  type RecipeTestField,
  type RecipeTestRow,
  type RecipeImportAction,
  type RecipeImportOptions,
  type RecipeImportPlan,
  type RecipeImportPlanRow,
} from "./csv-import";
export { SqliteHouseholdRepository } from "./repository";
export {
  HSA_TYPES,
  type HsaCard,
  type HsaExpense,
  type HsaReceipt,
  type HsaType,
} from "./hsa-types";
export {
  HSA_RECEIPT_MIME_TYPES,
  HSA_RECEIPT_PICKABLE_MIME_TYPES,
  MAX_HSA_RECEIPT_BYTES,
  bulkDeleteHsaExpensesSchema,
  bulkSetReimbursedSchema,
  hsaExpenseSchema,
  hsaReceiptMetaSchema,
  type HsaExpenseData,
  type HsaExpenseInput,
  type HsaReceiptMimeType,
  type HsaReceiptUploadInput,
} from "./hsa-schema";
export type { HsaRepository } from "./hsa-ports";
export {
  clearHsaReceipt,
  createHsaCard,
  createHsaExpense,
  deleteHsaCard,
  deleteHsaExpenses,
  getHsaExpense,
  getHsaReceipt,
  listHsaCards,
  listHsaExpenses,
  listHsaPayees,
  listHsaProductServices,
  renameHsaCard,
  setHsaCardActive,
  setHsaReceipt,
  setHsaReimbursed,
  updateHsaExpense,
  type DeleteHsaExpensesResult,
  type HsaReceiptFiles,
  type SetHsaReceiptResult,
} from "./hsa";
export {
  buildReceiptPath,
  receiptExtension,
  receiptMimeTypeFor,
  sanitizeNameSegment,
  withCollisionSuffix,
  type ReceiptPathInput,
} from "./receipt-path";
export {
  NodeReceiptFileStore,
  resolveInside,
  type FolderListing,
  type ReceiptFileStore,
  type ReceiptRootCheck,
} from "./receipt-store";
export {
  HOUSEHOLD_MODULE_SLUG,
  HOUSEHOLD_SETTING_KEYS,
  describeReceiptRootCheck,
  getHouseholdSettings,
  hsaReceiptRootSchema,
  resolveHouseholdSettings,
  setHsaReceiptRoot,
  type HouseholdSettings,
} from "./settings";
export {
  UNDATED_YEAR_LABEL,
  groupHsaExpensesByType,
  groupHsaExpensesByYear,
  yearOf,
  type HsaExpenseGroup,
  type HsaYearGroup,
} from "./hsa-grouping";
export { SqliteHsaRepository } from "./hsa-repository";
// Home Products (migration 0211).
export {
  MAX_PRODUCT_BRAND_LOGO_BYTES,
  PRODUCT_LIST_KINDS,
  PRODUCT_STATUSES,
  PRODUCT_STATUS_LABELS,
  PRODUCT_RATING_MAX,
  PRODUCT_RATING_MIN,
  type Product,
  type ProductListItem,
  type ProductImageSlot,
  type ProductListKind,
  type ProductStatus,
  type ProductPickLists,
  type ProductSummary,
} from "./product-types";
export {
  PRODUCT_STATUS_FILTERS,
  filterProductsByStatus,
  parseProductStatus,
  readProductStatusFilter,
  type ProductStatusFilter,
} from "./product-status";
export {
  MAX_PRODUCT_IMAGE_BYTES,
  productSchema,
  type ProductInput,
  type ProductListEntryInput,
  type ProductWriteData,
} from "./product-schema";
export type { ProductRepository } from "./product-ports";
export {
  PRODUCT_IMAGE_LOG_SOURCE,
  applyProductImageChanges,
  type ProductImageChange,
  type ProductImageLog,
  clearProductBrandLogo,
  clearProductImage,
  createProduct,
  deleteProductListEntry,
  deleteProducts,
  getProduct,
  getProductBrandLogo,
  getProductImage,
  listProductBrands,
  listProductPickLists,
  listProducts,
  saveProductListEntry,
  setProductBrandLogo,
  setProductImage,
  setProductsStatus,
  updateProduct,
} from "./products";
export {
  PRODUCT_DATE_FIELDS,
  PRODUCT_IMPORT_FIELDS,
  PRODUCT_LIST_FIELDS,
  PRODUCT_ZERO_BLANK_FIELDS,
  autoMapProductHeaders,
  defaultProductFieldOptions,
  importProductsCsv,
  planProductImport,
  testProductImport,
  type ProductImportAction,
  type ProductImportOptions,
  type ProductImportPlan,
  type ProductImportPlanRow,
  type ProductTestField,
  type ProductTestRow,
} from "./product-csv-import";
export { SqliteProductRepository } from "./product-repository";
// Home Products ↔ Document Library (migration 0216).
export {
  DEFAULT_PRODUCT_DOCUMENT_CATEGORY,
  type ProductDocumentLink,
} from "./product-types";
export {
  defaultProductDocumentTags,
  defaultProductDocumentTitle,
} from "./product-document-defaults";
export {
  documentLibraryFor,
  fileProductDocument,
  fileProductDocumentSchema,
  linkProductDocument,
  listProductDocuments,
  productDocumentLinkSchema,
  unlinkProductDocument,
  type FileProductDocumentInput,
  type FileProductDocumentResult,
  type ProductDocumentLibrary,
  type ProductDocumentLinkInput,
} from "./product-documents";
