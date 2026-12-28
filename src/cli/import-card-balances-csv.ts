import { readFileSync } from "node:fs";
import { listNamedMappings, parseCsv } from "@/lib/csv-import";
import {
  CARD_BALANCE_IMPORT_TYPE,
  autoMapCardBalanceHeaders,
  importCardBalancesCsv,
  listAccounts,
} from "@/lib/expense";
import { deps } from "@/lib/wiring";
import { parseFlags } from "./parse-flags";

// Thin adapter: read a CSV, resolve a mapping (a saved one by name, or an auto-map from
// the file's headers), run the import, print the summary. The same use-case and the
// same saved mappings as Expense → Credit Card Usage → Import CSV, which live in
// `csv_named_mappings` under the "CardBalance" import type. A row for a card and month
// that already has an entry replaces it, exactly as on the screen.
export async function importCardBalancesCsvCommand(args: string[]): Promise<void> {
  const flags = parseFlags(args);
  const filePath = flags.file;

  if (!filePath) {
    console.error("Usage: import-card-balances-csv --file <path> [--mapping <saved-mapping-name>]");
    process.exitCode = 1;
    return;
  }

  try {
    const fileText = readFileSync(filePath, "utf8");

    let columnMapping;
    let fieldOptions;
    if (flags.mapping) {
      const named = listNamedMappings(deps.csvImportMappingRepo, CARD_BALANCE_IMPORT_TYPE).find(
        (mapping) => mapping.name === flags.mapping,
      );
      if (!named) {
        console.error(`No saved ${CARD_BALANCE_IMPORT_TYPE} mapping named "${flags.mapping}".`);
        process.exitCode = 1;
        return;
      }
      columnMapping = named.columnMapping;
      fieldOptions = named.fieldOptions;
    } else {
      ({ columnMapping, fieldOptions } = autoMapCardBalanceHeaders(parseCsv(fileText).headers));
    }

    const summary = importCardBalancesCsv(
      deps.cardBalanceRepo,
      listAccounts(deps.expenseRepo),
      fileText,
      columnMapping,
      fieldOptions,
    );
    console.log(
      `Imported ${summary.importedCount}, replaced ${summary.updatedCount}, ` +
        `skipped ${summary.skippedCount}.`,
    );
    for (const result of summary.results) {
      if (result.status === "skipped") console.log(`  Row ${result.rowNumber}: ${result.reason}`);
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Failed to import card balances CSV.");
    process.exitCode = 1;
  }
}
