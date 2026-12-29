import { z } from "zod";
import {
  IMAGE_UPLOAD_MIME_TYPES,
  imageUploadSchema,
  type ImageUploadInput,
} from "@/lib/shared/image-upload";
import { isRealIsoDate } from "@/lib/shared/date";
import {
  DEFAULT_STATEMENT_CLOSE_DAY,
  MAX_STATEMENT_CLOSE_DAY,
  MIN_STATEMENT_CLOSE_DAY,
} from "./billing-cycle";
import { AMOUNT_SIGN_MODES, RULE_ACTION_FIELDS, TRANSACTION_STATUSES } from "./types";
import { ANALYSIS_TIMEFRAMES } from "./analysis-types";

// zod is the single source of truth for every shape crossing a boundary (server
// actions, CLI, CSV import).

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be formatted as YYYY-MM-DD");

export const transactionStatusSchema = z.enum(TRANSACTION_STATUSES);

/** Category names excluded from statistics: trimmed, non-blank, de-duplicated. */
export const excludedCategoriesSchema = z
  .array(z.string())
  .transform((names) => [...new Set(names.map((name) => name.trim()).filter((n) => n !== ""))]);

export const creditCardAccountSchema = z.object({
  id: z.number().int().positive(),
  name: z.string().min(1),
  description: z.string(),
  creditLineCents: z.number().int(),
  // 0 is allowed on the way *out* of the database but not on the way in (see
  // saveAccountSchema): it is the "never set" state migration 0070 leaves on an
  // existing row, and refusing it here would make an un-editable account
  // un-readable too.
  statementCloseDay: z.number().int().min(0).max(MAX_STATEMENT_CLOSE_DAY),
  imageMimeType: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

/** Cap for card art — enough for readable card artwork, not for a photo. */
export const MAX_CARD_IMAGE_BYTES = 512 * 1024;
/** Cap for a category icon: a quarter of the card cap, since it renders tiny. */
export const MAX_CATEGORY_ICON_BYTES = 128 * 1024;
/** Cap for a vendor icon. Same cap as a category icon — it renders at the same size. */
export const MAX_VENDOR_ICON_BYTES = 128 * 1024;

// The upload shape and its type allowlist live in @/lib/shared/image-upload, which
// every module storing image bytes shares. Re-exported under the old names so this
// module's public surface is unchanged; only the size caps above are expense's own.
export const EXPENSE_IMAGE_MIME_TYPES = IMAGE_UPLOAD_MIME_TYPES;
export const expenseImageUploadSchema = imageUploadSchema;
export type ExpenseImageUploadInput = ImageUploadInput;

export const saveAccountSchema = z.object({
  name: z.string().trim().min(1, "Account name is required."),
  description: z.string().trim().default(""),
  creditLineCents: z.number().int().nonnegative().default(0),
  // A saved card always carries a real day: the form defaults it, so there is no
  // reason to let 0 back in. Defaulted rather than required so an existing caller
  // (the CLI, a test) that omits it still saves a usable card.
  statementCloseDay: z
    .number()
    .int()
    .min(MIN_STATEMENT_CLOSE_DAY, "Statement close day must be between 1 and 31.")
    .max(MAX_STATEMENT_CLOSE_DAY, "Statement close day must be between 1 and 31.")
    .default(DEFAULT_STATEMENT_CLOSE_DAY),
});

export type SaveAccountInput = z.input<typeof saveAccountSchema>;
export type AccountWriteData = z.output<typeof saveAccountSchema>;

export const expenseCategorySchema = z.object({
  name: z.string().min(1),
  description: z.string(),
  iconMimeType: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const saveCategorySchema = z.object({
  name: z.string().trim().min(1, "Category name is required."),
  description: z.string().trim().default(""),
});

export type SaveCategoryInput = z.input<typeof saveCategorySchema>;
export type CategoryWriteData = z.output<typeof saveCategorySchema>;

export const expenseVendorSchema = z.object({
  name: z.string().min(1),
  description: z.string(),
  iconMimeType: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const saveVendorSchema = z.object({
  name: z.string().trim().min(1, "Vendor name is required."),
  description: z.string().trim().default(""),
});

export type SaveVendorInput = z.input<typeof saveVendorSchema>;
export type VendorWriteData = z.output<typeof saveVendorSchema>;

export const expenseTransactionSchema = z.object({
  id: z.number().int().positive(),
  transactionDate: z.string().min(1),
  postingDate: z.string(),
  transactionAccountId: z.number().int().positive(),
  transactionDescription: z.string(),
  categoryName: z.string(),
  vendor: z.string(),
  amountCents: z.number().int(),
  note: z.string(),
  status: transactionStatusSchema,
  processed: z.boolean(),
  createdByUserId: z.number().int(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const saveTransactionSchema = z.object({
  transactionDate: isoDate,
  // Optional on the way in: not every statement carries a posting date.
  postingDate: z.union([isoDate, z.literal("")]).default(""),
  transactionAccountId: z.number().int().positive("Pick the card this belongs to."),
  transactionDescription: z.string().trim().default(""),
  categoryName: z.string().trim().default(""),
  vendor: z.string().trim().default(""),
  // Negative is legitimate — refunds and payments are credits.
  amountCents: z.number().int(),
  note: z.string().trim().default(""),
  status: transactionStatusSchema.default("new"),
  processed: z.boolean().default(false),
});

export type SaveTransactionInput = z.input<typeof saveTransactionSchema>;
export type TransactionWriteData = z.output<typeof saveTransactionSchema>;

/** A Credit Card Usage row as read back from the database. */
export const cardBalanceEntrySchema = z.object({
  id: z.number().int().positive(),
  recordDate: z.string().min(1),
  accountId: z.number().int(),
  balanceCents: z.number().int(),
  note: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

/** One Credit Card Usage entry on its way in, from the form, the CSV import or the CLI. */
export const saveCardBalanceSchema = z.object({
  recordDate: isoDate.refine(isRealIsoDate, "Enter a real date."),
  accountId: z.number().int().positive("Pick the card this balance is for."),
  // Negative is legitimate: an overpaid card carries a credit balance.
  balanceCents: z.number().int("Enter the balance in dollars and cents."),
  note: z.string().trim().default(""),
});

/**
 * The CSV import's card matches: a Card cell's text -> the card it means, e.g.
 * `"CHASE ...4421"` -> Chase Sapphire's id. Chosen in the import dialog's Match cards
 * table, or resolved from a saved mapping.
 */
export const cardMatchesSchema = z.record(z.string(), z.number().int().positive());

export type CardMatches = z.output<typeof cardMatchesSchema>;

export type SaveCardBalanceInput = z.input<typeof saveCardBalanceSchema>;
export type CardBalanceWriteData = z.output<typeof saveCardBalanceSchema>;

/**
 * The fields a bulk edit may set, and the only ones. Transaction date and amount
 * are absent on purpose: they identify a transaction against the statement it
 * came from, so applying one value across a selection could only ever corrupt
 * the ledger. Leaving them out of the schema means no caller — web, CLI or
 * test — can reach them, rather than relying on the UI to hide them.
 *
 * Every field is optional; an omitted field is left untouched. A field that *is*
 * present is written verbatim, so passing an empty string clears it.
 */
export const bulkTransactionEditSchema = z
  .object({
    transactionAccountId: z.number().int().positive("Pick the card this belongs to.").optional(),
    transactionDescription: z.string().trim().optional(),
    categoryName: z.string().trim().optional(),
    vendor: z.string().trim().optional(),
    note: z.string().trim().optional(),
    status: transactionStatusSchema.optional(),
    processed: z.boolean().optional(),
  })
  .refine((changes) => Object.values(changes).some((value) => value !== undefined), {
    message: "Enable at least one field to change.",
  });

export type BulkTransactionEditInput = z.input<typeof bulkTransactionEditSchema>;
export type BulkTransactionEditData = z.output<typeof bulkTransactionEditSchema>;

/** The ids a bulk delete or bulk edit applies to. */
export const transactionIdsSchema = z
  .array(z.number().int().positive())
  .min(1, "Select at least one transaction.");

/**
 * Which way to drive the sign of a selection's amounts. Validated here rather
 * than trusted from the caller, so the CLI and a server action get the same
 * guarantee — see AMOUNT_SIGN_MODES for why the sign carries real meaning.
 */
export const amountSignModeSchema = z.enum(AMOUNT_SIGN_MODES);

export const ruleActionFieldSchema = z.enum(RULE_ACTION_FIELDS);

export const expenseRuleTypeSchema = z.object({
  name: z.string().min(1),
  description: z.string(),
  sortOrder: z.number().int(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const saveRuleTypeSchema = z.object({
  name: z.string().trim().min(1, "Rule type name is required."),
  description: z.string().trim().default(""),
  sortOrder: z.number().int().default(0),
});

export type SaveRuleTypeInput = z.input<typeof saveRuleTypeSchema>;
export type RuleTypeWriteData = z.output<typeof saveRuleTypeSchema>;

export const ruleActionSchema = z.object({
  id: z.number().int().positive(),
  ruleId: z.number().int().positive(),
  fieldName: ruleActionFieldSchema,
  fieldValue: z.string(),
  sortOrder: z.number().int().nonnegative(),
});

// One assignment as the editor supplies it. A `status` action is checked against
// the real status list here, so a typo is refused at save time instead of
// writing a value nothing else understands.
export const saveRuleActionSchema = z
  .object({
    fieldName: ruleActionFieldSchema,
    fieldValue: z.string().trim().default(""),
  })
  .refine(
    (action) =>
      action.fieldName !== "status" ||
      (TRANSACTION_STATUSES as readonly string[]).includes(action.fieldValue),
    { message: `A status action must be one of: ${TRANSACTION_STATUSES.join(", ")}.` },
  )
  .refine((action) => action.fieldName === "note" || action.fieldValue !== "", {
    message: "Give the value this rule should set (only a note may be blank).",
  });

export const savePostImportRuleSchema = z.object({
  name: z.string().trim().min(1, "A rule name is required."),
  description: z.string().trim().default(""),
  // Optional, unlike the rule's own name: a rule with no type is Untyped,
  // which is a real group in the filter strip rather than an error.
  typeName: z.string().trim().default(""),
  pattern: z.string().trim().min(1, "A pattern is required."),
  priority: z.number().int().default(0),
  isEnabled: z.boolean().default(true),
  actions: z
    .array(saveRuleActionSchema)
    .min(1, "Add at least one field for this rule to set."),
});

export type SavePostImportRuleInput = z.input<typeof savePostImportRuleSchema>;
export type PostImportRuleWriteData = z.output<typeof savePostImportRuleSchema>;

export const postImportRuleSchema = z.object({
  id: z.number().int().positive(),
  // Not `.min(1)` like the save schema: a rule stored before migration 0065 whose
  // pattern was whitespace-only kept a blank name, and reading it must not throw.
  name: z.string(),
  description: z.string(),
  /** '' = Untyped, which is every rule predating migration 0107. */
  typeName: z.string(),
  pattern: z.string().min(1),
  priority: z.number().int(),
  isEnabled: z.boolean(),
  actions: z.array(ruleActionSchema),
  createdAt: z.string(),
  updatedAt: z.string(),
});

// --- Analysis -------------------------------------------------------------

/** One of the Analysis section's lookbacks (`1M`, `3M`, `6M`, `12M`, `YTD`). */
export const analysisTimeframeSchema = z.enum(ANALYSIS_TIMEFRAMES);

/** A YYYY-MM calendar month with a real month number. */
export const analysisMonthSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Expected a month as YYYY-MM");

/**
 * The strict shape of an Analysis request, for callers that want a hard error.
 * The web screen and the CLI go through `parseAnalysisRequest` instead, which
 * falls back to defaults per field rather than rejecting a stale link.
 */
export const analysisRequestSchema = z.object({
  timeframe: analysisTimeframeSchema.default("1M"),
  anchorMonth: analysisMonthSchema.optional(),
});
