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
  productIdSchema,
  productListEntrySchema,
  productListKindSchema,
  productSchema,
  type ProductInput,
  type ProductListEntryInput,
  type ProductWriteData,
} from "./product-schema";
import type {
  Product,
  ProductListKind,
  ProductPickLists,
  ProductSummary,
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
 * reach the Types, Vendors & Tags screen without a separate step.
 */
function prepareWrite(repo: ProductRepository, input: ProductInput): ProductWriteData {
  const { purchasePrice, ...rest } = productSchema.parse(input);
  const canonical = (kind: ProductListKind, name: string): string => {
    if (name === "") return name;
    const stored = repo.findPickListName(kind, name);
    if (stored !== undefined) return stored;
    repo.savePickListEntry(kind, name, "");
    return name;
  };

  return {
    ...rest,
    productType: canonical("type", rest.productType),
    purchasedFrom: canonical("vendor", rest.purchasedFrom),
    // Re-deduplicated: two spellings of one tag can fold into the same stored one.
    tags: [...new Set(rest.tags.map((tag) => canonical("tag", tag)))].sort(),
    purchasePriceCents: purchasePrice,
  };
}

export function createProduct(repo: ProductRepository, input: ProductInput): Product {
  return repo.createProduct(prepareWrite(repo, input));
}

/**
 * Replaces a product. Throws on an unknown id: the caller has an edit form open on a
 * record it believes exists, so silence would read as a save that vanished.
 */
export function updateProduct(repo: ProductRepository, id: number, input: ProductInput): Product {
  const productId = productIdSchema.parse(id);
  if (!repo.getProductById(productId)) throw new Error(`No product with id ${productId}.`);
  const updated = repo.updateProduct(productId, prepareWrite(repo, input));
  if (!updated) throw new Error(`No product with id ${productId}.`);
  return updated;
}

/** Returns how many were actually removed, so the caller can say "3 deleted". */
export function deleteProducts(repo: ProductRepository, ids: number[]): number {
  return repo.deleteProducts(bulkDeleteProductsSchema.parse({ ids }).ids);
}

/** The picture bytes. Only the serving route calls this. */
export function getProductImage(repo: ProductRepository, id: number): DecodedImage | undefined {
  return repo.getProductImage(productIdSchema.parse(id));
}

/**
 * Decodes, shrinks and stores a picture, refusing anything over the cap.
 *
 * `processor` is optional so the tests can store bytes verbatim; the web upload always
 * passes it. The shrink is a recipe picture's (800px WebP), reused rather than
 * re-decided: both are a photograph shown at a few hundred pixels.
 *
 * The cap is checked on the incoming file, not the result, so shrinking cannot become a
 * way past it.
 */
export async function setProductImage(
  repo: ProductRepository,
  id: number,
  image: ImageUploadInput,
  processor?: CarouselImageProcessor,
): Promise<void> {
  const productId = productIdSchema.parse(id);
  if (!repo.getProductById(productId)) throw new Error(`No product with id ${productId}.`);
  const decoded = decodeImageUpload(image, MAX_PRODUCT_IMAGE_BYTES);
  const stored = processor ? await resizeRecipePicture(processor, decoded) : decoded;
  repo.setProductImage(productId, { data: stored.data, mimeType: stored.mimeType });
}

export function clearProductImage(repo: ProductRepository, id: number): void {
  repo.clearProductImage(productIdSchema.parse(id));
}

/** Every brand already entered, for the editor's suggestions. */
export function listProductBrands(repo: ProductRepository): string[] {
  return repo.listBrands();
}

/** The three pick lists, alphabetical. */
export function listProductPickLists(repo: ProductRepository): ProductPickLists {
  return {
    types: repo.listPickList("type"),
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
