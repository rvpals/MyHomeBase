"use server";

import { revalidatePath } from "next/cache";
import {
  createNamedMapping,
  deleteNamedMapping,
  listNamedMappings,
  previewCsv,
  updateNamedMapping,
  type ColumnMapping,
  type CsvPreview,
  type FieldOptionsMap,
  type ImportSummary,
  type NamedMapping,
} from "@/lib/csv-import";
import {
  autoMapProductHeaders,
  importProductsCsv,
  planProductImport,
  testProductImport,
  type ProductImportPlan,
  type ProductTestRow,
} from "@/lib/household";
import { deps } from "@/lib/wiring";
import { requireModuleAccess } from "../../require-access";

// Home Products' CSV import actions: preview, the three saved-mapping actions, plan,
// run and test. The same set the Recipes importer has (household-import-actions.ts).
// Every one authorises on its first line: each is its own POST endpoint.

/** The module these actions belong to, matched exactly by `requireModuleAccess`. */
const ACCESS_MODULE_SLUG = "household";

const PRODUCTS_PATH = "/modules/household/products";

/**
 * The value that ties a saved mapping to this importer in the shared
 * `csv_named_mappings` table. Permanent: renaming it orphans saved mappings.
 */
const PRODUCT_IMPORT_TYPE = "HomeProduct" as const;

export interface ActionResult {
  ok: boolean;
  error?: string;
}

function toErrorResult(error: unknown, fallback: string): ActionResult {
  return { ok: false, error: error instanceof Error ? error.message : fallback };
}

export interface ProductPreviewResult extends ActionResult {
  preview?: CsvPreview;
  autoMapping?: ColumnMapping;
  autoFieldOptions?: FieldOptionsMap;
  namedMappings?: NamedMapping[];
}

export async function previewProductCsvAction(fileText: string): Promise<ProductPreviewResult> {
  await requireModuleAccess(ACCESS_MODULE_SLUG);
  try {
    const preview = previewCsv(fileText);
    const { columnMapping, fieldOptions } = autoMapProductHeaders(preview.headers);
    return {
      ok: true,
      preview,
      autoMapping: columnMapping,
      autoFieldOptions: fieldOptions,
      namedMappings: listNamedMappings(deps.csvImportMappingRepo, PRODUCT_IMPORT_TYPE),
    };
  } catch (error) {
    return toErrorResult(error, "Failed to preview CSV.");
  }
}

export async function saveProductMappingAction(
  name: string,
  columnMapping: ColumnMapping,
  fieldOptions: FieldOptionsMap,
): Promise<ActionResult> {
  await requireModuleAccess(ACCESS_MODULE_SLUG);
  try {
    createNamedMapping(deps.csvImportMappingRepo, {
      name,
      importType: PRODUCT_IMPORT_TYPE,
      columnMapping,
      fieldOptions,
    });
  } catch (error) {
    return toErrorResult(error, "Failed to save mapping.");
  }
  return { ok: true };
}

export async function updateProductMappingAction(
  id: number,
  name: string,
  columnMapping: ColumnMapping,
  fieldOptions: FieldOptionsMap,
): Promise<ActionResult> {
  await requireModuleAccess(ACCESS_MODULE_SLUG);
  try {
    updateNamedMapping(deps.csvImportMappingRepo, id, { name, columnMapping, fieldOptions });
  } catch (error) {
    return toErrorResult(error, "Failed to update mapping.");
  }
  return { ok: true };
}

export async function deleteProductMappingAction(id: number): Promise<ActionResult> {
  await requireModuleAccess(ACCESS_MODULE_SLUG);
  try {
    deleteNamedMapping(deps.csvImportMappingRepo, id);
  } catch (error) {
    return toErrorResult(error, "Failed to delete mapping.");
  }
  return { ok: true };
}

export interface ProductImportPlanResult extends ActionResult {
  plan?: ProductImportPlan;
}

/** What an import would do, without writing: the overwrite confirmation's list. */
export async function planProductImportAction(
  fileText: string,
  columnMapping: ColumnMapping,
  fieldOptions: FieldOptionsMap,
  skipDuplicates = true,
  overwrite = false,
  excludedRowIndexes: number[] = [],
): Promise<ProductImportPlanResult> {
  await requireModuleAccess(ACCESS_MODULE_SLUG);
  try {
    const plan = planProductImport(deps.productRepo, fileText, columnMapping, fieldOptions, {
      skipDuplicates,
      overwrite,
      excludedRowIndexes,
    });
    return { ok: true, plan };
  } catch (error) {
    return toErrorResult(error, "Failed to inspect CSV.");
  }
}

export interface ProductImportResult extends ActionResult {
  summary?: ImportSummary;
}

export async function runProductImportAction(
  fileText: string,
  columnMapping: ColumnMapping,
  fieldOptions: FieldOptionsMap,
  skipDuplicates = true,
  overwrite = false,
  excludedRowIndexes: number[] = [],
): Promise<ProductImportResult> {
  await requireModuleAccess(ACCESS_MODULE_SLUG);
  try {
    const summary = importProductsCsv(deps.productRepo, fileText, columnMapping, fieldOptions, {
      skipDuplicates,
      overwrite,
      excludedRowIndexes,
    });
    revalidatePath(PRODUCTS_PATH);
    return { ok: true, summary };
  } catch (error) {
    return toErrorResult(error, "Failed to import CSV.");
  }
}

export interface ProductTestResult extends ActionResult {
  rows?: ProductTestRow[];
}

/** Parses the selected rows and returns what would be stored. Writes nothing. */
export async function testProductImportAction(
  fileText: string,
  columnMapping: ColumnMapping,
  fieldOptions: FieldOptionsMap,
  excludedRowIndexes: number[] = [],
): Promise<ProductTestResult> {
  await requireModuleAccess(ACCESS_MODULE_SLUG);
  try {
    return { ok: true, rows: testProductImport(fileText, columnMapping, fieldOptions, excludedRowIndexes) };
  } catch (error) {
    return toErrorResult(error, "Failed to parse the selected rows.");
  }
}
