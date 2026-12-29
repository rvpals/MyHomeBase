"use server";

import { revalidatePath } from "next/cache";
import {
  createNamedMapping,
  deleteNamedMapping,
  listNamedMappings,
  previewCsv,
  toAccountNameMapping,
  updateNamedMapping,
  type ColumnMapping,
  type CsvPreview,
  type FieldOptionsMap,
  type ImportSummary,
  type NamedMapping,
} from "@/lib/csv-import";
import {
  CARD_BALANCE_IMPORT_TYPE,
  autoMapCardBalanceHeaders,
  cardMatchesSchema,
  deleteCardBalances,
  importCardBalancesCsv,
  listAccounts,
  saveCardBalance,
  testCardBalanceImport,
  type CardBalanceTestRow,
  type SaveCardBalanceInput,
} from "@/lib/expense";
import { deps } from "@/lib/wiring";
import { requireModuleAccess } from "../../require-access";

// Expense → Credit Card Usage: save and delete an entry, and the CSV import's preview,
// saved-mapping, run and test actions. Every one authorises on its first line: each is
// its own POST endpoint, so no page check protects it.

/** The module these actions belong to, matched exactly by `requireModuleAccess`. */
const ACCESS_MODULE_SLUG = "expense";

const EXPENSE_MODULE_PATH = "/modules/expense";

export interface ActionResult {
  ok: boolean;
  error?: string;
}

function toErrorResult(error: unknown, fallback: string): ActionResult {
  return { ok: false, error: error instanceof Error ? error.message : fallback };
}

// --- entries ------------------------------------------------------------------------

export interface SaveCardBalanceActionResult extends ActionResult {
  /** How many entries for the same card and month this save replaced. */
  replacedCount?: number;
}

export async function saveCardBalanceAction(
  id: number | undefined,
  input: SaveCardBalanceInput,
): Promise<SaveCardBalanceActionResult> {
  await requireModuleAccess(ACCESS_MODULE_SLUG);
  let replacedCount = 0;
  try {
    const result = saveCardBalance(deps.cardBalanceRepo, listAccounts(deps.expenseRepo), id, input);
    replacedCount = result.replacedIds.length;
  } catch (error) {
    return toErrorResult(error, "Failed to save the balance.");
  }
  revalidatePath(EXPENSE_MODULE_PATH, "layout");
  return { ok: true, replacedCount };
}

export async function deleteCardBalancesAction(ids: number[]): Promise<ActionResult> {
  await requireModuleAccess(ACCESS_MODULE_SLUG);
  try {
    deleteCardBalances(deps.cardBalanceRepo, ids);
  } catch (error) {
    return toErrorResult(error, "Failed to delete.");
  }
  revalidatePath(EXPENSE_MODULE_PATH, "layout");
  return { ok: true };
}

// --- CSV import ---------------------------------------------------------------------

export interface CardBalancePreviewResult extends ActionResult {
  preview?: CsvPreview;
  autoMapping?: ColumnMapping;
  autoFieldOptions?: FieldOptionsMap;
  namedMappings?: NamedMapping[];
}

export async function previewCardBalanceCsvAction(fileText: string): Promise<CardBalancePreviewResult> {
  await requireModuleAccess(ACCESS_MODULE_SLUG);
  try {
    const preview = previewCsv(fileText);
    const { columnMapping, fieldOptions } = autoMapCardBalanceHeaders(preview.headers);
    return {
      ok: true,
      preview,
      autoMapping: columnMapping,
      autoFieldOptions: fieldOptions,
      namedMappings: listNamedMappings(deps.csvImportMappingRepo, CARD_BALANCE_IMPORT_TYPE),
    };
  } catch (error) {
    return toErrorResult(error, "Failed to preview CSV.");
  }
}

/**
 * The Match cards choices in their savable form: each card id paired with the card's
 * current name, so a saved match survives a rename or a delete-and-recreate. Done here
 * because only this side can read the cards (see `toAccountNameMapping`).
 */
function savableCardMatches(cardMatches: Record<string, number>) {
  return toAccountNameMapping(cardMatchesSchema.parse(cardMatches), listAccounts(deps.expenseRepo));
}

export async function saveCardBalanceMappingAction(
  name: string,
  columnMapping: ColumnMapping,
  fieldOptions: FieldOptionsMap,
  cardMatches: Record<string, number> = {},
): Promise<ActionResult> {
  await requireModuleAccess(ACCESS_MODULE_SLUG);
  try {
    createNamedMapping(deps.csvImportMappingRepo, {
      name,
      importType: CARD_BALANCE_IMPORT_TYPE,
      columnMapping,
      fieldOptions,
      accountNameMapping: savableCardMatches(cardMatches),
    });
  } catch (error) {
    return toErrorResult(error, "Failed to save mapping.");
  }
  return { ok: true };
}

export async function updateCardBalanceMappingAction(
  id: number,
  name: string,
  columnMapping: ColumnMapping,
  fieldOptions: FieldOptionsMap,
  cardMatches: Record<string, number> = {},
): Promise<ActionResult> {
  await requireModuleAccess(ACCESS_MODULE_SLUG);
  try {
    updateNamedMapping(deps.csvImportMappingRepo, id, {
      name,
      columnMapping,
      fieldOptions,
      accountNameMapping: savableCardMatches(cardMatches),
    });
  } catch (error) {
    return toErrorResult(error, "Failed to update mapping.");
  }
  return { ok: true };
}

export async function deleteCardBalanceMappingAction(id: number): Promise<ActionResult> {
  await requireModuleAccess(ACCESS_MODULE_SLUG);
  try {
    deleteNamedMapping(deps.csvImportMappingRepo, id);
  } catch (error) {
    return toErrorResult(error, "Failed to delete mapping.");
  }
  return { ok: true };
}

export interface CardBalanceImportResult extends ActionResult {
  summary?: ImportSummary;
}

/**
 * Runs the import. The panel's skip/overwrite flags are accepted for its call shape
 * and ignored: this importer always replaces the card's entry for the month.
 */
export async function runCardBalanceImportAction(
  fileText: string,
  columnMapping: ColumnMapping,
  fieldOptions: FieldOptionsMap,
  _skipDuplicates: boolean,
  _overwrite: boolean,
  excludedRowIndexes: number[] = [],
  cardMatches: Record<string, number> = {},
): Promise<CardBalanceImportResult> {
  await requireModuleAccess(ACCESS_MODULE_SLUG);
  try {
    const summary = importCardBalancesCsv(
      deps.cardBalanceRepo,
      listAccounts(deps.expenseRepo),
      fileText,
      columnMapping,
      fieldOptions,
      { excludedRowIndexes, cardMatches },
    );
    revalidatePath(EXPENSE_MODULE_PATH, "layout");
    return { ok: true, summary };
  } catch (error) {
    return toErrorResult(error, "Failed to import CSV.");
  }
}

export interface CardBalanceTestResult extends ActionResult {
  rows?: CardBalanceTestRow[];
}

/** Parses the ticked rows and returns what would be stored. Writes nothing. */
export async function testCardBalanceImportAction(
  fileText: string,
  columnMapping: ColumnMapping,
  fieldOptions: FieldOptionsMap,
  excludedRowIndexes: number[] = [],
  cardMatches: Record<string, number> = {},
): Promise<CardBalanceTestResult> {
  await requireModuleAccess(ACCESS_MODULE_SLUG);
  try {
    return {
      ok: true,
      rows: testCardBalanceImport(
        listAccounts(deps.expenseRepo),
        fileText,
        columnMapping,
        fieldOptions,
        excludedRowIndexes,
        cardMatches,
      ),
    };
  } catch (error) {
    return toErrorResult(error, "Failed to parse the selected rows.");
  }
}
