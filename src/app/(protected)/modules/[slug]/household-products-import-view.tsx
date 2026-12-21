"use client";

import { useRouter } from "next/navigation";
import { CsvImportPanel, type CsvImportPlan } from "@/components/csv-import-panel";
import type { NamedMapping } from "@/lib/csv-import";
// The leaf module, not the `@/lib/household` barrel: the barrel re-exports the SQLite
// repositories, which would drag better-sqlite3 into this client bundle.
import {
  PRODUCT_DATE_FIELDS,
  PRODUCT_IMPORT_FIELDS,
  PRODUCT_LIST_FIELDS,
  PRODUCT_ZERO_BLANK_FIELDS,
  defaultProductFieldOptions,
  type ProductImportPlan,
} from "@/lib/household/product-csv-import";
import {
  deleteProductMappingAction,
  planProductImportAction,
  previewProductCsvAction,
  runProductImportAction,
  saveProductMappingAction,
  testProductImportAction,
  updateProductMappingAction,
} from "./household-products-import-actions";
import { PAGE_CONTAINER } from "../../page-container";

/** Maps the module's own plan onto the panel's module-agnostic row shape. */
function toPanelPlan(plan: ProductImportPlan): CsvImportPlan {
  return {
    createCount: plan.createCount,
    updateCount: plan.updateCount,
    skipCount: plan.skipCount,
    rows: plan.rows.map((row) => ({
      rowNumber: row.rowNumber,
      action: row.action,
      label: row.label,
      blockedReason: row.blockedReason,
    })),
  };
}

/**
 * Home Products' import screen: a thin wrapper over the shared `CsvImportPanel`, like the
 * Recipes importer. File reading, column mapping, saved mappings, the date format, the
 * overwrite confirmation and the summary all live in the panel.
 */
export function HouseholdProductsImportView({ namedMappings }: { namedMappings: NamedMapping[] }) {
  const router = useRouter();

  return (
    <div className={PAGE_CONTAINER}>
      <CsvImportPanel
        fields={PRODUCT_IMPORT_FIELDS}
        listFields={PRODUCT_LIST_FIELDS}
        dateFields={PRODUCT_DATE_FIELDS}
        zeroBlankFields={PRODUCT_ZERO_BLANK_FIELDS}
        defaultFieldOptions={defaultProductFieldOptions}
        namedMappings={namedMappings}
        onPreview={previewProductCsvAction}
        onSaveMapping={saveProductMappingAction}
        onUpdateMapping={updateProductMappingAction}
        onDeleteMapping={deleteProductMappingAction}
        onPlan={async (fileText, mapping, fieldOptions, skipDuplicates, overwrite, excluded) => {
          const result = await planProductImportAction(
            fileText,
            mapping,
            fieldOptions,
            skipDuplicates,
            overwrite,
            excluded,
          );
          return { ...result, plan: result.plan ? toPanelPlan(result.plan) : undefined };
        }}
        onImport={runProductImportAction}
        onTest={testProductImportAction}
        onImported={() => router.refresh()}
        recordNoun="product"
        recordNounPlural="products"
        duplicateHint="A product counts as existing when its serial number matches, or, with no serial number, when its brand, product name and model number all match. Case is ignored."
        dropzoneLabel="Drag a products CSV here, or click to browse"
      >
        <p className="text-sm text-muted">
          One product per row. The only column you must map is{" "}
          <strong>Product Name</strong>. Tags are split on the delimiter you choose, and the
          purchase date is read with the format you set. A Type, vendor or tag that is not in
          your lists yet is added to them. Pictures cannot come from a CSV; add them to a
          product afterwards.
        </p>
      </CsvImportPanel>
    </div>
  );
}
