import { readFileSync } from "node:fs";
import { parseCsv, listNamedMappings } from "@/lib/csv-import";
import { autoMapProductHeaders, importProductsCsv } from "@/lib/household";
import { deps } from "@/lib/wiring";
import { parseFlags } from "./parse-flags";

// Thin adapter: read a CSV, resolve a mapping (a saved one by name, or an auto-map from
// the file's headers), run the import, print the summary. The same use-case and the
// same saved mappings as Household → Home Products → Import: they live in
// `csv_named_mappings` under the "HomeProduct" import type. Mirrors import-recipes-csv.ts.
export async function importProductsCsvCommand(args: string[]): Promise<void> {
  const flags = parseFlags(args);
  const filePath = flags.file;

  if (!filePath) {
    console.error(
      "Usage: import-products-csv --file <path> [--mapping <saved-mapping-name>] "
        + "[--allow-duplicates] [--overwrite]",
    );
    process.exitCode = 1;
    return;
  }

  // Duplicates are skipped unless asked for, matching the import screen's default.
  const skipDuplicates = !("allow-duplicates" in flags);
  // Updates a matched product in place. The flag is the confirmation here; the web
  // screen confirms against a plan first.
  const overwrite = "overwrite" in flags;

  try {
    const fileText = readFileSync(filePath, "utf8");

    let columnMapping;
    let fieldOptions;
    if (flags.mapping) {
      const named = listNamedMappings(deps.csvImportMappingRepo, "HomeProduct").find(
        (mapping) => mapping.name === flags.mapping,
      );
      if (!named) {
        console.error(`No saved HomeProduct mapping named "${flags.mapping}".`);
        process.exitCode = 1;
        return;
      }
      columnMapping = named.columnMapping;
      fieldOptions = named.fieldOptions;
    } else {
      ({ columnMapping, fieldOptions } = autoMapProductHeaders(parseCsv(fileText).headers));
    }

    const summary = importProductsCsv(deps.productRepo, fileText, columnMapping, fieldOptions, {
      skipDuplicates,
      overwrite,
    });
    console.log(
      `Imported ${summary.importedCount}, updated ${summary.updatedCount}, ` +
        `skipped ${summary.skippedCount}.`,
    );
    for (const result of summary.results) {
      if (result.status === "skipped") console.log(`  Row ${result.rowNumber}: ${result.reason}`);
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Failed to import products CSV.");
    process.exitCode = 1;
  }
}
