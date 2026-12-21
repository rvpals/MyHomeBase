import { z } from "zod";
import { isRealIsoDate } from "@/lib/shared/date";
import {
  PRODUCT_LIST_KINDS,
  PRODUCT_RATING_MAX,
  PRODUCT_RATING_MIN,
  PRODUCT_STATUSES,
  type ProductStatus,
} from "./product-types";

/**
 * The largest product picture accepted, measured on the incoming file.
 *
 * 4 MB: a phone photo of a product box or a picture saved off a shop's page. It is
 * shrunk to 800px WebP before it is stored (`resizeRecipePicture`, reused), so this
 * only stops a huge request body; what lands in the column is far smaller.
 */
export const MAX_PRODUCT_IMAGE_BYTES = 4 * 1024 * 1024;

export const productIdSchema = z.number().int().positive();

export const productIdsSchema = z.array(productIdSchema).min(1, "Select at least one product.");

/** A short one-line text field. Blank is allowed and stored as `""`. */
function shortText(label: string, max = 200) {
  return z.string().trim().max(max, `Keep ${label} under ${max} characters.`).default("");
}

/**
 * A pick-list name as stored on a product (Type, Purchased From).
 *
 * Kept as typed, not lower-cased: these are display labels. Matching against the list
 * is case-insensitive, in the use-case.
 */
const listNameOnProductSchema = shortText("the name", 100);

/**
 * A tag name. Lower-cased and trimmed, the way a recipe's tags are, so "Kitchen" and
 * "kitchen" are one tag.
 */
const tagNameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "A tag cannot be blank.")
  .max(40, "Keep a tag under 40 characters.");

/** Drops duplicates and sorts, so the repository never writes a dead row. */
const tagListSchema = z
  .array(tagNameSchema)
  .default([])
  .transform((tags) => [...new Set(tags)].sort());

/**
 * The product's web page. Blank, or an http(s) URL: the editor opens it in a new tab,
 * and a `javascript:` link opened from this app's own origin is not something to store.
 */
const linkUrlSchema = z
  .string()
  .trim()
  .refine(
    (value) => value === "" || /^https?:\/\/\S+$/i.test(value),
    "Enter a web address starting with http:// or https://, or leave it blank.",
  )
  .default("");

/** Blank or null means not recorded. */
const purchaseDateSchema = z
  .union([z.literal(""), z.null(), z.string().trim()])
  .optional()
  .transform((value) => (value === undefined || value === null || value === "" ? null : value))
  .refine((value) => value === null || isRealIsoDate(value), "Enter the purchase date as YYYY-MM-DD.");

/**
 * Dollars as typed ("12.50", "$1,200") into integer cents. Blank means not recorded.
 *
 * Zero is allowed, unlike an HSA amount: a free product is a real purchase price. A
 * third decimal is refused rather than rounded, since it means a typo.
 */
const purchasePriceSchema = z
  .union([z.string(), z.number(), z.null()])
  .optional()
  .transform((value, ctx) => {
    if (value === undefined || value === null) return null;
    const text = String(value).trim().replace(/[$,\s]/g, "");
    if (text === "") return null;
    if (!/^\d+(\.\d{1,2})?$/.test(text)) {
      ctx.addIssue({ code: "custom", message: "Enter the price in dollars, like 249.99." });
      return z.NEVER;
    }
    return Math.round(Number(text) * 100);
  });

/** 1-10, or blank / null for unrated. */
const ratingSchema = z
  .union([z.literal(""), z.null(), z.coerce.number()])
  .optional()
  .transform((value) => (value === undefined || value === "" || value === null ? null : value))
  .refine(
    (value) =>
      value === null ||
      (Number.isInteger(value) && value >= PRODUCT_RATING_MIN && value <= PRODUCT_RATING_MAX),
    `My Rating must be a whole number from ${PRODUCT_RATING_MIN} to ${PRODUCT_RATING_MAX}, or blank.`,
  );

/**
 * Creating or replacing a product. The picture is attached separately.
 *
 * Every text field defaults to `""`, matching the NOT NULL DEFAULT '' columns. Only the
 * purchase date, the price and the rating are genuinely nullable.
 */
export const productSchema = z.object({
  brand: shortText("the brand", 100),
  productName: z.string().trim().min(1, "A product needs a name.").max(200, "Keep the product name under 200 characters."),
  modelNumber: shortText("the model number", 100),
  serialNumber: shortText("the serial number", 100),
  productType: listNameOnProductSchema,
  linkUrl: linkUrlSchema,
  description: z.string().trim().default(""),
  features: z.string().trim().default(""),
  specification: z.string().trim().default(""),
  purchasedFrom: listNameOnProductSchema,
  purchaseDate: purchaseDateSchema,
  purchasePrice: purchasePriceSchema,
  personalNote: z.string().trim().default(""),
  myRating: ratingSchema,
  tags: tagListSchema,
  /**
   * Optional on purpose: a create without one is `in-use`, and an update without one
   * keeps the stored status (so a CSV with no Status column can't reset it). Resolved in
   * the use-case.
   */
  status: z.enum(PRODUCT_STATUSES).optional(),
});

export type ProductInput = z.input<typeof productSchema>;

/** What the repository writes: `purchasePrice` has become `purchasePriceCents`, and the status is settled. */
export type ProductWriteData = Omit<z.output<typeof productSchema>, "purchasePrice" | "status"> & {
  purchasePriceCents: number | null;
  status: ProductStatus;
};

export const bulkDeleteProductsSchema = z.object({ ids: productIdsSchema });

/** Marking several products In use or Not in use from the List's selection bar. */
export const bulkSetProductStatusSchema = z.object({
  ids: productIdsSchema,
  status: z.enum(PRODUCT_STATUSES, { message: "Pick In use or Not in use." }),
});

export const productImageSlotSchema = z.union([z.literal(1), z.literal(2)]);

export const productListKindSchema = z.enum(PRODUCT_LIST_KINDS);

/** A name being added to one of the three pick lists. */
export const productListEntrySchema = z.object({
  kind: productListKindSchema,
  name: z.string().trim().min(1, "A name cannot be blank.").max(100, "Keep a name under 100 characters."),
  description: z.string().trim().max(500, "Keep the description under 500 characters.").default(""),
});

export type ProductListEntryInput = z.input<typeof productListEntrySchema>;
