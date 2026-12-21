// Home Products CSV import: turns a mapped CSV record into a createProduct call.
// The generic machinery (parsing, applyMapping, delimiters, date formats) lives in
// @/lib/csv-import; this adapter knows what each product field means.
//
// Same shape as the recipe adapter (./csv-import.ts), which coding-guide.md names as
// the reference: one private walk shared by plan and import, skipDuplicates +
// overwrite, and the shared saved-mappings table. What differs is the field list and
// the match key: a product is the same one when its serial number matches, or, with no
// serial number, when brand + product name + model number match. Case-insensitive.
import {
  applyMapping,
  parseCsvRecords,
  parseDateWithFormat,
  splitDelimited,
  summarizeImportResults,
} from "@/lib/csv-import";
import type {
  ColumnMapping,
  FieldOptions,
  FieldOptionsMap,
  ImportRowResult,
  ImportSummary,
} from "@/lib/csv-import";
import { ZodError } from "zod";
import type { ProductRepository } from "./product-ports";
import { productSchema, type ProductInput } from "./product-schema";
import { createProduct, updateProduct } from "./products";
import { parseProductStatus } from "./product-status";
import { PRODUCT_STATUS_LABELS, type ProductStatus } from "./product-types";

/**
 * The product fields a CSV column can be mapped to.
 *
 * The picture is absent: a CSV cell cannot carry one. It is attached in the editor.
 */
export const PRODUCT_IMPORT_FIELDS = [
  { value: "brand", label: "Brand" },
  { value: "productName", label: "Product Name" },
  { value: "modelNumber", label: "Model Number" },
  { value: "serialNumber", label: "Serial Number" },
  { value: "productType", label: "Type" },
  { value: "linkUrl", label: "Link" },
  { value: "tags", label: "Tags" },
  { value: "description", label: "Description" },
  { value: "features", label: "Features" },
  { value: "specification", label: "Specification" },
  { value: "purchasedFrom", label: "Purchased From" },
  { value: "purchaseDate", label: "Purchase Date" },
  { value: "purchasePrice", label: "Purchase Price" },
  { value: "personalNote", label: "Note" },
  { value: "myRating", label: "My Rating (1-10)" },
  { value: "status", label: "Status (In use / Not in use)" },
] as const;

/** Fields whose cell holds several values, so they get a delimiter control. */
export const PRODUCT_LIST_FIELDS = ["tags"] as const;

/** Fields that hold a date, so they get a date-format box. */
export const PRODUCT_DATE_FIELDS = ["purchaseDate"] as const;

/** Fields whose column offers the "0 is blank" checkbox: My Rating runs 1-10. */
export const PRODUCT_ZERO_BLANK_FIELDS = ["myRating"] as const;

/** A whole-number zero, after trimming: "0", "00". Not "0.0" (Min, 2026-12-20). */
const WHOLE_ZERO = /^0+$/;

const DEFAULT_TAG_DELIMITER = ",";
const DEFAULT_DATE_FORMAT = "M/D/YYYY";

/** A one-line cell's literal `\n`, which a flattened export writes for "next line". */
const ESCAPED_NEWLINE = /\\n/g;

/**
 * The options a freshly-mapped column starts with. Written into the field options by
 * the panel, not merely displayed, so the import sees what the reader sees.
 */
export function defaultProductFieldOptions(field: string): FieldOptions | undefined {
  switch (field) {
    case "tags":
      return { delimiter: DEFAULT_TAG_DELIMITER };
    case "purchaseDate":
      return { dateFormat: DEFAULT_DATE_FORMAT };
    default:
      return undefined;
  }
}

// Header (lower-cased) -> product field. Unknown headers stay unmapped: never guess.
const PRODUCT_HEADER_RULES: Record<string, string> = {
  brand: "brand",
  manufacturer: "brand",
  make: "brand",
  "product name": "productName",
  product_name: "productName",
  product: "productName",
  name: "productName",
  "model number": "modelNumber",
  model_number: "modelNumber",
  model: "modelNumber",
  "serial number": "serialNumber",
  serial_number: "serialNumber",
  serial: "serialNumber",
  type: "productType",
  "product type": "productType",
  category: "productType",
  link: "linkUrl",
  url: "linkUrl",
  "product url": "linkUrl",
  tag: "tags",
  tags: "tags",
  description: "description",
  features: "features",
  feature: "features",
  specification: "specification",
  specifications: "specification",
  specs: "specification",
  "purchased from": "purchasedFrom",
  purchased_from: "purchasedFrom",
  vendor: "purchasedFrom",
  store: "purchasedFrom",
  retailer: "purchasedFrom",
  "purchase date": "purchaseDate",
  purchase_date: "purchaseDate",
  "date purchased": "purchaseDate",
  "purchase price": "purchasePrice",
  purchase_price: "purchasePrice",
  price: "purchasePrice",
  cost: "purchasePrice",
  note: "personalNote",
  notes: "personalNote",
  rating: "myRating",
  "my rating": "myRating",
};

/** Best-effort auto-mapping from recognised headers. Unknown headers are skipped. */
export function autoMapProductHeaders(headers: string[]): {
  columnMapping: ColumnMapping;
  fieldOptions: FieldOptionsMap;
} {
  const columnMapping: ColumnMapping = {};
  const fieldOptions: FieldOptionsMap = {};
  headers.forEach((header, index) => {
    const field = PRODUCT_HEADER_RULES[header.trim().toLowerCase()];
    if (!field) return;
    columnMapping[String(index)] = field;
    const options = defaultProductFieldOptions(field);
    if (options) fieldOptions[String(index)] = options;
  });
  return { columnMapping, fieldOptions };
}

/**
 * Builds a createProduct input from one CSV record.
 *
 * Several columns may target one field: tags are concatenated, the long text fields
 * joined by a newline, and for every other field the last non-blank cell wins. Throws
 * when no product name resolves (it is required), or when a date cell does not fit its
 * format. Values are passed through as typed otherwise; the schema rejects a bad price,
 * rating or link, and that message names the row in the summary.
 */
function recordToProductInput(
  record: string[],
  columnMapping: ColumnMapping,
  fieldOptions: FieldOptionsMap,
): ProductInput {
  const scalars: Record<string, string> = {};
  const blocks: Record<string, string[]> = { description: [], features: [], specification: [], personalNote: [] };
  const tags: string[] = [];
  // Left undefined when no Status cell is filled: a new product is then in use, and an
  // overwritten one keeps its stored status (resolved in updateProduct).
  let status: ProductStatus | undefined;

  for (const cell of applyMapping(record, columnMapping, fieldOptions)) {
    const value = cell.rawValue.trim();
    if (value === "") continue;
    switch (cell.field) {
      case "tags": {
        const delimiter = cell.options.delimiter ?? DEFAULT_TAG_DELIMITER;
        tags.push(...splitDelimited(value, delimiter).filter((tag) => tag !== ""));
        break;
      }
      case "description":
      case "features":
      case "specification":
      case "personalNote":
        blocks[cell.field].push(value.replace(ESCAPED_NEWLINE, "\n"));
        break;
      case "purchaseDate":
        scalars.purchaseDate = parseDateWithFormat(value, cell.options.dateFormat ?? DEFAULT_DATE_FORMAT);
        break;
      case "status":
        // Throws on an unknown word, which names the row in the summary.
        status = parseProductStatus(value) ?? status;
        break;
      case "brand":
      case "productName":
      case "modelNumber":
      case "serialNumber":
      case "productType":
      case "linkUrl":
      case "purchasedFrom":
      case "purchasePrice":
        scalars[cell.field] = value;
        break;
      case "myRating":
        // "0 is blank" (the mapping's checkbox): a whole-number 0 means unrated, so it
        // is dropped like an empty cell. Anything else, "0.0" included, goes to the
        // 1-10 check as typed.
        if (cell.options.zeroIsBlank && WHOLE_ZERO.test(value)) delete scalars.myRating;
        else scalars.myRating = value;
        break;
      default:
        break; // unknown field name: ignore
    }
  }

  if (!scalars.productName) throw new Error("no Product Name column mapped, or its cell was empty");

  return {
    brand: scalars.brand ?? "",
    productName: scalars.productName,
    modelNumber: scalars.modelNumber ?? "",
    serialNumber: scalars.serialNumber ?? "",
    productType: scalars.productType ?? "",
    linkUrl: scalars.linkUrl ?? "",
    description: blocks.description.join("\n"),
    features: blocks.features.join("\n"),
    specification: blocks.specification.join("\n"),
    purchasedFrom: scalars.purchasedFrom ?? "",
    purchaseDate: scalars.purchaseDate ?? null,
    purchasePrice: scalars.purchasePrice ?? null,
    personalNote: blocks.personalNote.join("\n"),
    myRating: scalars.myRating ?? null,
    tags,
    status,
  };
}

/**
 * A row's failure, in words. A validation error names its first problem ("Enter the
 * price in dollars…") rather than the whole issue list as JSON.
 */
function describeError(error: unknown): string {
  if (error instanceof ZodError) return error.issues[0]?.message ?? "invalid row";
  return error instanceof Error ? error.message : "unknown error";
}

/** How the reader recognises a row: "Brand Product (Model)". */
function rowLabel(input: ProductInput): string {
  const model = input.modelNumber ? ` (${input.modelNumber})` : "";
  return `${input.brand ? `${input.brand} ` : ""}${input.productName}${model}`;
}

/** How a CSV row will be resolved against what is already stored. */
export type ProductImportAction = "create" | "update" | "skip";

/** One row's resolution, as shown in the overwrite confirmation dialog. */
export interface ProductImportPlanRow {
  /** 1-based row number in the file, counting the header as row 1. */
  rowNumber: number;
  action: ProductImportAction;
  /** The product this row will overwrite. Set only when `action` is "update". */
  productId?: number;
  /** Brand, name and model, for display. Empty when the row failed to parse. */
  label: string;
  /** Why the row will be skipped. Set only when `action` is "skip". */
  blockedReason?: string;
}

export interface ProductImportPlan {
  rows: ProductImportPlanRow[];
  createCount: number;
  updateCount: number;
  skipCount: number;
}

export interface ProductImportOptions {
  /** Rows the reader unticked, as 0-based data-row indexes. Dropped, not reported. */
  excludedRowIndexes?: readonly number[];
  /** Skip a row matching a stored product. Default true. Ignored when `overwrite` is on. */
  skipDuplicates?: boolean;
  /**
   * Update the matched product in place. Replaces every field (a blank cell clears it)
   * except the picture, which `updateProduct` never writes.
   */
  overwrite?: boolean;
}

/** The match key as one cache string. Serial when there is one, else the triple. */
function matchCacheKey(input: ProductInput): string {
  const serial = (input.serialNumber ?? "").trim().toLowerCase();
  if (serial !== "") return `serial:${serial}`;
  return [input.brand ?? "", input.productName, input.modelNumber ?? ""]
    .map((part) => part.trim().toLowerCase())
    .join("\u001f");
}

/**
 * Walks the file once and decides what each row does, writing nothing.
 * `planProductImport` and `importProductsCsv` both drive it, so the confirmation dialog
 * cannot disagree with what the import then does.
 */
function walkProductCsv(
  repo: ProductRepository,
  fileText: string,
  columnMapping: ColumnMapping,
  fieldOptions: FieldOptionsMap,
  options: ProductImportOptions,
  onRow: (row: ProductImportPlanRow, input?: ProductInput) => void,
): void {
  const overwrite = options.overwrite ?? false;
  const skipDuplicates = options.skipDuplicates ?? true;
  const excluded = new Set(options.excludedRowIndexes ?? []);
  const dataRecords = parseCsvRecords(fileText).slice(1); // drop the header row

  // The ids stored BEFORE the run, read once per key, and how many copies of each key
  // this file has produced so far. Rows this run inserts must not inflate the baseline,
  // or a second legitimate identical row would look like a duplicate of the first.
  const seenByKey = new Map<string, number>();
  const storedIdsByKey = new Map<string, number[]>();

  dataRecords.forEach((record, index) => {
    const rowNumber = index + 2; // 1-based, +1 for the header row
    if (excluded.has(index)) return;
    if (record.every((cell) => cell.trim() === "")) return;

    let input: ProductInput;
    try {
      input = recordToProductInput(record, columnMapping, fieldOptions);
    } catch (error) {
      onRow({
        rowNumber,
        action: "skip",
        label: "",
        blockedReason: error instanceof Error ? error.message : "unknown error",
      });
      return;
    }

    const base = { rowNumber, label: rowLabel(input) };

    // Validated here as well as on write, so the confirmation dialog shows a bad price
    // or rating as a skip up front rather than promising a create that then fails.
    const validation = productSchema.safeParse(input);
    if (!validation.success) {
      onRow({ ...base, action: "skip", blockedReason: describeError(validation.error) });
      return;
    }

    if (!overwrite && !skipDuplicates) {
      onRow({ ...base, action: "create" }, input);
      return;
    }

    const cacheKey = matchCacheKey(input);
    let storedIds = storedIdsByKey.get(cacheKey);
    if (storedIds === undefined) {
      storedIds = repo.findProductIdsByMatchKey({
        serialNumber: (input.serialNumber ?? "").trim(),
        brand: (input.brand ?? "").trim(),
        productName: input.productName.trim(),
        modelNumber: (input.modelNumber ?? "").trim(),
      });
      storedIdsByKey.set(cacheKey, storedIds);
    }
    const seen = seenByKey.get(cacheKey) ?? 0;
    seenByKey.set(cacheKey, seen + 1);

    if (seen >= storedIds.length) {
      onRow({ ...base, action: "create" }, input);
      return;
    }

    if (!overwrite) {
      onRow({
        ...base,
        action: "skip",
        blockedReason: input.serialNumber
          ? "A product with this serial number already exists"
          : "A product with this brand, name and model already exists",
      });
      return;
    }

    onRow({ ...base, action: "update", productId: storedIds[seen] }, input);
  });
}

/** Works out what an import would do, without writing anything. */
export function planProductImport(
  repo: ProductRepository,
  fileText: string,
  columnMapping: ColumnMapping,
  fieldOptions: FieldOptionsMap = {},
  options: ProductImportOptions = {},
): ProductImportPlan {
  const rows: ProductImportPlanRow[] = [];
  walkProductCsv(repo, fileText, columnMapping, fieldOptions, options, (row) => {
    rows.push(row);
  });
  return {
    rows,
    createCount: rows.filter((row) => row.action === "create").length,
    updateCount: rows.filter((row) => row.action === "update").length,
    skipCount: rows.filter((row) => row.action === "skip").length,
  };
}

/** One parsed field, as the Test dialog lists it. */
export interface ProductTestField {
  label: string;
  rawValue: string;
  value: string;
}

/** One selected row, parsed but not written. */
export interface ProductTestRow {
  rowNumber: number;
  label: string;
  fields: ProductTestField[];
  error?: string;
}

const FIELD_LABELS = new Map<string, string>(
  PRODUCT_IMPORT_FIELDS.map((field) => [field.value, field.label]),
);

/** How a parsed value reads in the Test dialog. */
function displayValue(input: ProductInput, field: string): string {
  const value = (input as unknown as Record<string, unknown>)[field];
  if (field === "tags") return (input.tags ?? []).join(", ");
  if (field === "status") return input.status ? PRODUCT_STATUS_LABELS[input.status] : "(unchanged / In use)";
  if (value === null || value === undefined || value === "") {
    if (field === "myRating") return "(unrated)";
    return "";
  }
  return String(value);
}

/**
 * Parses the selected rows and reports what WOULD be stored, writing nothing. Built on
 * the same `recordToProductInput` the import uses, so it cannot disagree with it.
 */
export function testProductImport(
  fileText: string,
  columnMapping: ColumnMapping,
  fieldOptions: FieldOptionsMap = {},
  excludedRowIndexes: readonly number[] = [],
): ProductTestRow[] {
  const excluded = new Set(excludedRowIndexes);
  const dataRecords = parseCsvRecords(fileText).slice(1);
  const rows: ProductTestRow[] = [];

  dataRecords.forEach((record, index) => {
    if (excluded.has(index)) return;
    if (record.every((cell) => cell.trim() === "")) return;
    const rowNumber = index + 2;

    const rawByField = new Map<string, string[]>();
    for (const cell of applyMapping(record, columnMapping, fieldOptions)) {
      const existing = rawByField.get(cell.field) ?? [];
      existing.push(cell.rawValue.trim());
      rawByField.set(cell.field, existing);
    }

    let input: ProductInput;
    try {
      input = recordToProductInput(record, columnMapping, fieldOptions);
    } catch (error) {
      rows.push({
        rowNumber,
        label: "",
        fields: [],
        error: error instanceof Error ? error.message : "unknown error",
      });
      return;
    }

    const fields: ProductTestField[] = PRODUCT_IMPORT_FIELDS.filter((field) =>
      rawByField.has(field.value),
    ).map((field) => ({
      label: FIELD_LABELS.get(field.value) ?? field.value,
      rawValue: (rawByField.get(field.value) ?? []).join(" | "),
      value: displayValue(input, field.value),
    }));

    rows.push({ rowNumber, label: rowLabel(input), fields });
  });

  return rows;
}

/**
 * Imports products from CSV text. Best-effort: every parseable row is imported, and each
 * failing row is recorded in the summary with its file row number, never dropped.
 *
 * Idempotent by default: a row matching a stored product is skipped. `overwrite` updates
 * the match instead; it is destructive, so the web screen plans and confirms first.
 */
export function importProductsCsv(
  repo: ProductRepository,
  fileText: string,
  columnMapping: ColumnMapping,
  fieldOptions: FieldOptionsMap = {},
  options: ProductImportOptions = {},
): ImportSummary {
  const results: ImportRowResult[] = [];

  walkProductCsv(repo, fileText, columnMapping, fieldOptions, options, (row, input) => {
    if (row.action === "skip" || !input) {
      results.push({ rowNumber: row.rowNumber, status: "skipped", reason: row.blockedReason });
      return;
    }
    try {
      if (row.action === "update" && row.productId !== undefined) {
        updateProduct(repo, row.productId, input);
        results.push({ rowNumber: row.rowNumber, status: "updated" });
      } else {
        createProduct(repo, input);
        results.push({ rowNumber: row.rowNumber, status: "imported" });
      }
    } catch (error) {
      results.push({
        rowNumber: row.rowNumber,
        status: "skipped",
        reason: describeError(error),
      });
    }
  });

  return summarizeImportResults(results);
}
