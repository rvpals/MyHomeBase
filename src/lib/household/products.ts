/**
 * Home Products' use-cases: functions that take data and return data.
 *
 * Every one receives its repository as a parameter, so the same call runs under the web
 * app, the CLI and a unit test.
 */

import { decodeImageUpload, type DecodedImage, type ImageUploadInput } from "@/lib/shared/image-upload";
import type { CarouselImageProcessor } from "@/lib/modules";
import type { ProductRepository } from "./product-ports";
import {
  MAX_PRODUCT_IMAGE_BYTES,
  bulkDeleteProductsSchema,
  bulkSetProductStatusSchema,
  productIdSchema,
  productImageSlotSchema,
  productListEntrySchema,
  productListKindSchema,
  productSchema,
  type ProductInput,
  type ProductListEntryInput,
  type ProductWriteData,
} from "./product-schema";
import {
  MAX_PRODUCT_BRAND_LOGO_BYTES,
  type Product,
  type ProductImageSlot,
  type ProductListKind,
  type ProductPickLists,
  type ProductStatus,
  type ProductSummary,
} from "./product-types";
import { resizeRecipePicture } from "./resize-recipe-picture";

/** Every product, by name. Summaries only. */
export function listProducts(repo: ProductRepository): ProductSummary[] {
  return repo.listProducts();
}

/** One whole product. `undefined` rather than a throw: a deleted id is ordinary. */
export function getProduct(repo: ProductRepository, id: number): Product | undefined {
  return repo.getProductById(productIdSchema.parse(id));
}

/**
 * Validates the input and lines its pick-list names up with the lists.
 *
 * A Type, vendor or tag typed in a different case from one already listed takes the
 * listed spelling, so "costco" doesn't sit beside "Costco". A name not yet listed is
 * added to its list, which is how "+ Create" in the editor and a new name in a CSV both
 * reach the Types, Brands, Vendors & Tags screen without a separate step.
 */
function prepareWrite(
  repo: ProductRepository,
  input: ProductInput,
  storedStatus: ProductStatus = "in-use",
): ProductWriteData {
  const { purchasePrice, status, ...rest } = productSchema.parse(input);
  const canonical = (kind: ProductListKind, name: string): string => {
    if (name === "") return name;
    const stored = repo.findPickListName(kind, name);
    if (stored !== undefined) return stored;
    repo.savePickListEntry(kind, name, "");
    return name;
  };

  return {
    ...rest,
    brand: canonical("brand", rest.brand),
    productType: canonical("type", rest.productType),
    purchasedFrom: canonical("vendor", rest.purchasedFrom),
    // Re-deduplicated: two spellings of one tag can fold into the same stored one.
    tags: [...new Set(rest.tags.map((tag) => canonical("tag", tag)))].sort(),
    purchasePriceCents: purchasePrice,
    // No status given: a new product is in use, an updated one keeps what it had.
    status: status ?? storedStatus,
  };
}

export function createProduct(repo: ProductRepository, input: ProductInput): Product {
  return repo.createProduct(prepareWrite(repo, input));
}

/** Marks several products In use or Not in use. Returns how many were changed. */
export function setProductsStatus(repo: ProductRepository, ids: number[], status: ProductStatus): number {
  const parsed = bulkSetProductStatusSchema.parse({ ids, status });
  return repo.setProductsStatus(parsed.ids, parsed.status);
}

/**
 * Replaces a product. Throws on an unknown id: the caller has an edit form open on a
 * record it believes exists, so silence would read as a save that vanished.
 */
export function updateProduct(repo: ProductRepository, id: number, input: ProductInput): Product {
  const productId = productIdSchema.parse(id);
  const existing = repo.getProductById(productId);
  if (!existing) throw new Error(`No product with id ${productId}.`);
  const updated = repo.updateProduct(productId, prepareWrite(repo, input, existing.status));
  if (!updated) throw new Error(`No product with id ${productId}.`);
  return updated;
}

/** Returns how many were actually removed, so the caller can say "3 deleted". */
export function deleteProducts(repo: ProductRepository, ids: number[]): number {
  return repo.deleteProducts(bulkDeleteProductsSchema.parse({ ids }).ids);
}

/** Picture 1's or Product Image 2's bytes. Only the serving route calls this. */
export function getProductImage(
  repo: ProductRepository,
  id: number,
  slot: ProductImageSlot = 1,
): DecodedImage | undefined {
  return repo.getProductImage(productIdSchema.parse(id), productImageSlotSchema.parse(slot));
}

/**
 * Decodes, shrinks and stores a picture, refusing anything over the cap.
 *
 * `processor` is optional so the tests can store bytes verbatim; the web upload always
 * passes it. The shrink is a recipe picture's (800px WebP), reused rather than
 * re-decided: both are a photograph shown at a few hundred pixels.
 *
 * The cap is checked on the incoming file, not the result, so shrinking cannot become a
 * way past it. `slot` 2 is Product Image 2 (0213), under the same rules.
 */
export async function setProductImage(
  repo: ProductRepository,
  id: number,
  image: ImageUploadInput,
  processor?: CarouselImageProcessor,
  slot: ProductImageSlot = 1,
): Promise<void> {
  const productId = productIdSchema.parse(id);
  const imageSlot = productImageSlotSchema.parse(slot);
  if (!repo.getProductById(productId)) throw new Error(`No product with id ${productId}.`);
  const decoded = decodeImageUpload(image, MAX_PRODUCT_IMAGE_BYTES);
  const stored = processor ? await resizeRecipePicture(processor, decoded) : decoded;
  repo.setProductImage(productId, imageSlot, { data: stored.data, mimeType: stored.mimeType });
}

export function clearProductImage(repo: ProductRepository, id: number, slot: ProductImageSlot = 1): void {
  repo.clearProductImage(productIdSchema.parse(id), productImageSlotSchema.parse(slot));
}

/** One picture's change for `applyProductImageChanges`: a new picture, or removal. */
export type ProductImageChange =
  | { slot: ProductImageSlot; kind: "set"; image: ImageUploadInput }
  | { slot: ProductImageSlot; kind: "clear" };

/** The System Log `source` the picture timings are written under. */
export const PRODUCT_IMAGE_LOG_SOURCE = "household/product-images";

/** The slice of `SystemLogger` this writes to. Optional: the CLI and tests omit it. */
export interface ProductImageLog {
  debug(source: string, message: string | (() => string)): void;
}

/**
 * Applies the editor's picture changes (Product Image and Product Image 2) in one call.
 *
 * One call so the web app makes one round trip and one page refresh for both pictures,
 * instead of one each: saving two pictures could take long enough to look hung.
 *
 * All-or-nothing on input: every picture is checked and shrunk BEFORE any is written,
 * so a bad second picture doesn't leave the first one saved. Each step writes a DEBUG
 * line with its time, so a slow save shows where the time went.
 */
export async function applyProductImageChanges(
  repo: ProductRepository,
  id: number,
  changes: ProductImageChange[],
  processor?: CarouselImageProcessor,
  log?: ProductImageLog,
): Promise<void> {
  const productId = productIdSchema.parse(id);
  const slots = changes.map((change) => productImageSlotSchema.parse(change.slot));
  if (new Set(slots).size !== slots.length) throw new Error("Each picture can be changed only once per save.");
  if (changes.length === 0) return;
  if (!repo.getProductById(productId)) throw new Error(`No product with id ${productId}.`);

  const debug = (message: () => string) => log?.debug(PRODUCT_IMAGE_LOG_SOURCE, message);
  const started = performance.now();
  debug(() => `product ${productId}: applying ${changes.map((c) => `slot ${c.slot} ${c.kind}`).join(", ")}`);

  const prepared: Array<{ slot: ProductImageSlot; stored?: DecodedImage }> = [];
  for (const change of changes) {
    if (change.kind === "clear") {
      prepared.push({ slot: change.slot });
      continue;
    }
    const decoded = decodeImageUpload(change.image, MAX_PRODUCT_IMAGE_BYTES);
    const resizeStart = performance.now();
    debug(() => `product ${productId}: slot ${change.slot} resize starting (${formatKb(decoded.data.length)} ${decoded.mimeType})`);
    const stored = processor ? await resizeRecipePicture(processor, decoded) : decoded;
    debug(
      () =>
        `product ${productId}: slot ${change.slot} resized in ${formatMs(performance.now() - resizeStart)} → ${formatKb(stored.data.length)} ${stored.mimeType}`,
    );
    prepared.push({ slot: change.slot, stored: { data: stored.data, mimeType: stored.mimeType } });
  }

  const writeStart = performance.now();
  for (const { slot, stored } of prepared) {
    if (stored) repo.setProductImage(productId, slot, stored);
    else repo.clearProductImage(productId, slot);
  }
  debug(
    () =>
      `product ${productId}: written in ${formatMs(performance.now() - writeStart)}; pictures done in ${formatMs(performance.now() - started)}`,
  );
}

function formatMs(ms: number): string {
  return `${Math.round(ms)} ms`;
}

function formatKb(bytes: number): string {
  return `${Math.round(bytes / 1024)} KB`;
}

/** Every brand already entered, for the editor's suggestions. */
export function listProductBrands(repo: ProductRepository): string[] {
  return repo.listBrands();
}

/** A brand logo's bytes, by the brand row's id. Only the serving route calls this. */
export function getProductBrandLogo(repo: ProductRepository, id: number): DecodedImage | undefined {
  return repo.getBrandLogo(productIdSchema.parse(id));
}

/**
 * Stores a brand's logo, by the brand's name. Kept as uploaded (no resize): a logo is
 * small, and shrinking a transparent PNG to WebP gains nothing at badge size. Throws for
 * a name not on the Brands list, so a stale screen doesn't read as a saved logo.
 */
export function setProductBrandLogo(repo: ProductRepository, name: string, image: ImageUploadInput): void {
  const brand = name.trim();
  if (brand === "") throw new Error("A brand name cannot be blank.");
  const decoded = decodeImageUpload(image, MAX_PRODUCT_BRAND_LOGO_BYTES);
  if (!repo.setBrandLogo(brand, decoded)) throw new Error(`No brand named "${brand}".`);
}

export function clearProductBrandLogo(repo: ProductRepository, name: string): void {
  const brand = name.trim();
  if (brand === "") throw new Error("A brand name cannot be blank.");
  if (!repo.clearBrandLogo(brand)) throw new Error(`No brand named "${brand}".`);
}

/** The four pick lists, alphabetical. */
export function listProductPickLists(repo: ProductRepository): ProductPickLists {
  return {
    types: repo.listPickList("type"),
    brands: repo.listPickList("brand"),
    vendors: repo.listPickList("vendor"),
    tags: repo.listPickList("tag"),
  };
}

/**
 * Adds a name to a pick list, or updates its description when it is already listed.
 * A tag is lower-cased, matching how a product's tags are stored.
 */
export function saveProductListEntry(repo: ProductRepository, input: ProductListEntryInput): void {
  const { kind, name, description } = productListEntrySchema.parse(input);
  const stored = repo.findPickListName(kind, name);
  const spelling = stored ?? (kind === "tag" ? name.toLowerCase() : name);
  repo.savePickListEntry(kind, spelling, description);
}

/**
 * Removes a name from its pick list. Products that carry it keep their text: they store
 * the name, not a reference to this row (Min, 2026-12-19).
 */
export function deleteProductListEntry(
  repo: ProductRepository,
  kind: ProductListKind,
  name: string,
): void {
  const parsedKind = productListKindSchema.parse(kind);
  const trimmed = name.trim();
  if (trimmed === "") throw new Error("A name cannot be blank.");
  repo.deletePickListEntry(parsedKind, trimmed);
}
