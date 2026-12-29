// Credit Card Usage CSV import: one mapped row becomes one `saveCardBalance` call. The
// generic machinery (parsing, applyMapping, date formats, saved mappings) lives in
// @/lib/csv-import; this adapter knows what a balance field means.
//
// A file may hold several cards and several months (Min, 2026-12-28), so the card is a
// column, matched against the card names under Meta Data. There is no skip/overwrite
// choice: a row for a card and month that already has an entry replaces it, as the
// form does, and a later row in the same file replaces an earlier one.
//
// A Card cell rarely reads like the card's name ("CHASE ...4421"), so the import takes
// card matches (Min, 2026-12-28): cell text -> card id, chosen in the dialog's Match
// cards table and saved with the mapping. A match wins; a cell with none still matches
// a card by exact name; anything else is skipped with its reason.
import {
  applyMapping,
  parseCsvRecords,
  parseDateWithFormat,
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
import { saveCardBalance } from "./card-usage";
import { parseMoneyToCents } from "./csv-import";
import type { CardBalanceRepository } from "./ports";
import {
  cardMatchesSchema,
  saveCardBalanceSchema,
  type CardBalanceWriteData,
  type CardMatches,
} from "./schema";
import type { CreditCardAccount } from "./types";

/** The value tying a saved mapping to this importer. Permanent: see `ImportType`. */
export const CARD_BALANCE_IMPORT_TYPE = "CardBalance" as const;

/** The fields a CSV column can be mapped to. */
export const CARD_BALANCE_IMPORT_FIELDS = [
  { value: "recordDate", label: "Date" },
  { value: "card", label: "Card" },
  { value: "balance", label: "Balance Amount" },
  { value: "note", label: "Note" },
] as const;

/** Fields that hold a date, so they get a date-format box. */
export const CARD_BALANCE_DATE_FIELDS = ["recordDate"] as const;

const DEFAULT_DATE_FORMAT = "MM/DD/YYYY";

/** The options a freshly-mapped column starts with. */
export function defaultCardBalanceFieldOptions(field: string): FieldOptions | undefined {
  return field === "recordDate" ? { dateFormat: DEFAULT_DATE_FORMAT } : undefined;
}

// Header (lower-cased) -> field. Unknown headers stay unmapped: never guess.
const HEADER_RULES: Record<string, string> = {
  date: "recordDate",
  "record date": "recordDate",
  "recorded date": "recordDate",
  "statement date": "recordDate",
  "due date": "recordDate",
  card: "card",
  "card name": "card",
  "credit card": "card",
  account: "card",
  balance: "balance",
  "balance amount": "balance",
  "statement balance": "balance",
  "amount due": "balance",
  amount: "balance",
  note: "note",
  notes: "note",
};

/** Best-effort auto-mapping from recognised headers. Unknown headers are skipped. */
export function autoMapCardBalanceHeaders(headers: string[]): {
  columnMapping: ColumnMapping;
  fieldOptions: FieldOptionsMap;
} {
  const columnMapping: ColumnMapping = {};
  const fieldOptions: FieldOptionsMap = {};
  headers.forEach((header, index) => {
    const field = HEADER_RULES[header.trim().toLowerCase()];
    if (!field) return;
    columnMapping[String(index)] = field;
    const options = defaultCardBalanceFieldOptions(field);
    if (options) fieldOptions[String(index)] = options;
  });
  return { columnMapping, fieldOptions };
}

/**
 * The card a CSV cell names: trimmed, case-insensitive, against the card names. Throws
 * on no match or on two cards sharing the name, so the row is skipped with a reason
 * rather than filed under a guess. Never creates a card.
 */
export function resolveCardByName(
  accounts: readonly CreditCardAccount[],
  cell: string,
): CreditCardAccount {
  const wanted = cell.trim().toLowerCase();
  const matches = accounts.filter((account) => account.name.trim().toLowerCase() === wanted);
  if (matches.length === 1) return matches[0];
  if (matches.length > 1) {
    throw new Error(`Two cards are named "${cell.trim()}". Rename one under Meta Data.`);
  }
  throw new Error(`No card named "${cell.trim()}". Add it under Meta Data, or fix the name in the file.`);
}

/**
 * The card a CSV cell means: its card match first (keys compared trimmed and
 * case-insensitively), then `resolveCardByName`. A match naming a card that no longer
 * exists is ignored, not trusted. Throws, as `resolveCardByName` does, when neither
 * finds one card.
 */
export function resolveCard(
  accounts: readonly CreditCardAccount[],
  cell: string,
  cardMatches: CardMatches = {},
): CreditCardAccount {
  const wanted = cell.trim().toLowerCase();
  for (const [csvValue, accountId] of Object.entries(cardMatches)) {
    if (csvValue.trim().toLowerCase() !== wanted) continue;
    const account = accounts.find((candidate) => candidate.id === accountId);
    if (account) return account;
  }
  try {
    return resolveCardByName(accounts, cell);
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("No card named")) {
      throw new Error(
        `"${cell.trim()}" is not matched to a card. Pick one under Match cards, or add the card under Meta Data.`,
      );
    }
    throw error;
  }
}

interface ParsedRow {
  input: CardBalanceWriteData;
  cardName: string;
}

/** One CSV record → a validated entry. Throws with a reason the summary shows. */
function recordToEntry(
  record: string[],
  columnMapping: ColumnMapping,
  fieldOptions: FieldOptionsMap,
  accounts: readonly CreditCardAccount[],
  cardMatches: CardMatches,
): ParsedRow {
  let recordDate: string | undefined;
  let cardCell: string | undefined;
  let balanceCents: number | undefined;
  let balanceCell = "";
  const notes: string[] = [];

  for (const cell of applyMapping(record, columnMapping, fieldOptions)) {
    const value = cell.rawValue.trim();
    if (value === "") continue;
    switch (cell.field) {
      case "recordDate":
        recordDate = parseDateWithFormat(value, cell.options.dateFormat ?? DEFAULT_DATE_FORMAT);
        break;
      case "card":
        cardCell = value;
        break;
      case "balance":
        balanceCell = value;
        balanceCents = parseMoneyToCents(value);
        break;
      case "note":
        notes.push(value);
        break;
      default:
        break;
    }
  }

  if (!recordDate) throw new Error("no Date column mapped, or its cell was empty");
  if (!cardCell) throw new Error("no Card column mapped, or its cell was empty");
  if (balanceCents === undefined) {
    throw new Error(
      balanceCell === ""
        ? "no Balance Amount column mapped, or its cell was empty"
        : `"${balanceCell}" is not an amount`,
    );
  }
  const card = resolveCard(accounts, cardCell, cardMatches);
  const input = saveCardBalanceSchema.parse({
    recordDate,
    accountId: card.id,
    balanceCents,
    note: notes.join(" "),
  });
  return { input, cardName: card.name };
}

function describeError(error: unknown): string {
  if (error instanceof ZodError) return error.issues[0]?.message ?? "invalid row";
  return error instanceof Error ? error.message : "unknown error";
}

/** Data rows with their 1-based file row numbers, minus unticked and blank rows. */
function selectedRecords(
  fileText: string,
  excludedRowIndexes: readonly number[],
): { record: string[]; rowNumber: number }[] {
  const excluded = new Set(excludedRowIndexes);
  return parseCsvRecords(fileText)
    .slice(1) // the header row
    .map((record, index) => ({ record, index, rowNumber: index + 2 }))
    .filter(({ record, index }) => !excluded.has(index) && !record.every((cell) => cell.trim() === ""));
}

function formatDollars(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  return `${sign}$${(Math.abs(cents) / 100).toFixed(2)}`;
}

/** One parsed field, as the Test dialog lists it. */
export interface CardBalanceTestField {
  label: string;
  rawValue: string;
  value: string;
}

/** One ticked row, parsed but not written. */
export interface CardBalanceTestRow {
  rowNumber: number;
  label: string;
  fields: CardBalanceTestField[];
  error?: string;
}

/**
 * Parses the ticked rows and reports what WOULD be stored, writing nothing. Built on
 * the same `recordToEntry` the import uses, so the two cannot disagree.
 */
export function testCardBalanceImport(
  accounts: readonly CreditCardAccount[],
  fileText: string,
  columnMapping: ColumnMapping,
  fieldOptions: FieldOptionsMap = {},
  excludedRowIndexes: readonly number[] = [],
  cardMatches: CardMatches = {},
): CardBalanceTestRow[] {
  const matches = cardMatchesSchema.parse(cardMatches);
  return selectedRecords(fileText, excludedRowIndexes).map(({ record, rowNumber }) => {
    const raw = new Map<string, string>();
    for (const cell of applyMapping(record, columnMapping, fieldOptions)) {
      raw.set(cell.field, [raw.get(cell.field), cell.rawValue.trim()].filter(Boolean).join(" | "));
    }
    try {
      const { input, cardName } = recordToEntry(record, columnMapping, fieldOptions, accounts, matches);
      const values: Record<string, string> = {
        recordDate: input.recordDate,
        card: cardName,
        balance: formatDollars(input.balanceCents),
        note: input.note,
      };
      return {
        rowNumber,
        label: `${cardName}, ${input.recordDate.slice(0, 7)}`,
        fields: CARD_BALANCE_IMPORT_FIELDS.filter((field) => raw.has(field.value)).map((field) => ({
          label: field.label,
          rawValue: raw.get(field.value) ?? "",
          value: values[field.value] ?? "",
        })),
      };
    } catch (error) {
      return { rowNumber, label: "", fields: [], error: describeError(error) };
    }
  });
}

export interface CardBalanceImportOptions {
  /** Rows the reader unticked, as 0-based data-row indexes. Dropped, not reported. */
  excludedRowIndexes?: readonly number[];
  /** Card cell text -> card id, checked before the exact-name match. */
  cardMatches?: CardMatches;
}

/**
 * Imports balance entries from CSV text. Best-effort: each row is handled on its own
 * and a failing row is reported with its file row number, never dropped silently.
 *
 * A row is `updated` when it replaced an entry the card already had that month, and
 * `imported` otherwise. Re-importing the same file is therefore safe: every row comes
 * back `updated` and nothing doubles.
 */
export function importCardBalancesCsv(
  repo: CardBalanceRepository,
  accounts: readonly CreditCardAccount[],
  fileText: string,
  columnMapping: ColumnMapping,
  fieldOptions: FieldOptionsMap = {},
  options: CardBalanceImportOptions = {},
): ImportSummary {
  const matches = cardMatchesSchema.parse(options.cardMatches ?? {});
  const results: ImportRowResult[] = [];
  for (const { record, rowNumber } of selectedRecords(fileText, options.excludedRowIndexes ?? [])) {
    try {
      const { input } = recordToEntry(record, columnMapping, fieldOptions, accounts, matches);
      const { replacedIds } = saveCardBalance(repo, accounts, undefined, input);
      results.push({ rowNumber, status: replacedIds.length > 0 ? "updated" : "imported" });
    } catch (error) {
      results.push({ rowNumber, status: "skipped", reason: describeError(error) });
    }
  }
  return summarizeImportResults(results);
}
