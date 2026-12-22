"use server";

import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import {
  PRODUCT_IMAGE_LOG_SOURCE,
  applyProductImageChanges,
  clearProductBrandLogo,
  createProduct,
  setProductBrandLogo,
  deleteProductListEntry,
  deleteProducts,
  getProduct,
  saveProductListEntry,
  setProductsStatus,
  updateProduct,
  type Product,
  type ProductImageChange,
  type ProductInput,
  type ProductListKind,
  type ProductStatus,
  linkProductDocument,
  listProductDocuments,
  unlinkProductDocument,
  type ProductDocumentLink,
  type ProductDocumentLinkInput,
} from "@/lib/household";
import { listDocuments } from "@/lib/documents";
import { deps } from "@/lib/wiring";
import { requireModuleAccess } from "../../require-access";
import {
  canUseDocuments,
  productDocumentLibrary,
  requireDocumentsToo,
} from "./household-product-documents-access";

// Home Products' actions. Every export authorises on its first line, inside the try so
// a denial renders as an inline error. A server action is its own POST endpoint, so no
// layout or page check protects it.

/** The module these actions belong to, matched exactly by `requireModuleAccess`. */
const ACCESS_MODULE_SLUG = "household";

const PRODUCTS_PATH = "/modules/household/products";
const METADATA_PATH = "/modules/household/products-metadata";
/** Household's Home screen, whose Home Products tile counts in-use products. */
const HOME_PATH = "/modules/household";

export interface ActionResult {
  ok: boolean;
  error?: string;
}

/** A validation error names its first problem, not the whole issue list as JSON. */
function toErrorResult(error: unknown, fallback: string): ActionResult {
  if (error instanceof ZodError) return { ok: false, error: error.issues[0]?.message ?? fallback };
  return { ok: false, error: error instanceof Error ? error.message : fallback };
}

export interface GetProductResult extends ActionResult {
  product?: Product;
}

/**
 * The whole product, read on demand. The list holds summaries, which carry none of the
 * long text, so the editor and the viewer must fetch rather than fill from a grid row.
 */
export async function getProductAction(id: number): Promise<GetProductResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    const product = getProduct(deps.productRepo, id);
    if (!product) return { ok: false, error: `No product with id ${id}.` };
    return { ok: true, product };
  } catch (error) {
    return toErrorResult(error, "Could not load that product.");
  }
}

/** Carries the new row's id, which the editor needs to attach a held picture. */
export interface SaveProductResult extends ActionResult {
  id?: number;
}

export async function createProductAction(input: ProductInput): Promise<SaveProductResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    const product = createProduct(deps.productRepo, input);
    revalidatePath(PRODUCTS_PATH);
    return { ok: true, id: product.id };
  } catch (error) {
    return toErrorResult(error, "Could not save that product.");
  }
}

export async function updateProductAction(id: number, input: ProductInput): Promise<SaveProductResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    updateProduct(deps.productRepo, id, input);
    revalidatePath(PRODUCTS_PATH);
    return { ok: true, id };
  } catch (error) {
    return toErrorResult(error, "Could not save that product.");
  }
}

export interface DeleteProductsResult extends ActionResult {
  deleted?: number;
}

export async function deleteProductsAction(ids: number[]): Promise<DeleteProductsResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    const deleted = deleteProducts(deps.productRepo, ids);
    revalidatePath(PRODUCTS_PATH);
    return { ok: true, deleted };
  } catch (error) {
    return toErrorResult(error, "Could not delete those products.");
  }
}

export interface SetProductsStatusResult extends ActionResult {
  changed?: number;
}

/** Marks the ticked products In use or Not in use, from the List's selection bar. */
export async function setProductsStatusAction(
  ids: number[],
  status: ProductStatus,
): Promise<SetProductsStatusResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    const changed = setProductsStatus(deps.productRepo, ids, status);
    revalidatePath(PRODUCTS_PATH);
    revalidatePath(HOME_PATH);
    return { ok: true, changed };
  } catch (error) {
    return toErrorResult(error, "Could not change those products' status.");
  }
}

/**
 * The editor's Save. The files arrive as `File`s in `FormData`, not as base64 arguments
 * (coding-guide.md, "Uploading one: send a File"), and are shrunk to 800px WebP before
 * they are stored. Product Image and Product Image 2 go together, in ONE request and one
 * page refresh: a request per picture, each revalidating the page, made a save with
 * both pictures slow enough to look hung.
 *
 * FormData fields: `id`; `image1` / `image2` a `File` to store; `clear1` / `clear2` "1"
 * to remove; `formSaveMs`, the browser's measured time for the product save before this,
 * logged only. Two 4 MB files fit the 16 MB `bodySizeLimit`. Every step's time goes to
 * the System Log as DEBUG under `household/product-images`.
 */
export async function saveProductImagesAction(formData: FormData): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    const started = performance.now();
    const log = deps.systemLogger;
    const id = Number(formData.get("id"));
    const formSaveMs = Number(formData.get("formSaveMs"));
    if (Number.isFinite(formSaveMs)) {
      log.debug(PRODUCT_IMAGE_LOG_SOURCE, () => `product ${id}: product details saved in ${Math.round(formSaveMs)} ms (browser round trip)`);
    }

    const changes: ProductImageChange[] = [];
    for (const slot of [1, 2] as const) {
      const file = formData.get(`image${slot}`);
      if (file instanceof File) {
        const readStart = performance.now();
        const base64Data = Buffer.from(await file.arrayBuffer()).toString("base64");
        log.debug(
          PRODUCT_IMAGE_LOG_SOURCE,
          () => `product ${id}: slot ${slot} received ${Math.round(file.size / 1024)} KB "${file.name}", read in ${Math.round(performance.now() - readStart)} ms`,
        );
        // Cast because the value came off a File and is unvalidated until the lib's
        // schema narrows it to the allowed set.
        changes.push({ slot, kind: "set", image: { mimeType: file.type as never, base64Data } });
      } else if (formData.get(`clear${slot}`) === "1") {
        changes.push({ slot, kind: "clear" });
      }
    }

    await applyProductImageChanges(deps.productRepo, id, changes, deps.carouselImageProcessor, log);
    const revalidateStart = performance.now();
    revalidatePath(PRODUCTS_PATH);
    log.debug(
      PRODUCT_IMAGE_LOG_SOURCE,
      () =>
        `product ${id}: revalidate ${Math.round(performance.now() - revalidateStart)} ms; action total ${Math.round(performance.now() - started)} ms (the page re-render after this is not counted)`,
    );
    return { ok: true };
  } catch (error) {
    deps.systemLogger.debug(
      PRODUCT_IMAGE_LOG_SOURCE,
      () => `saveProductImagesAction failed: ${error instanceof Error ? error.message : String(error)}`,
    );
    return toErrorResult(error, "Could not save the pictures.");
  }
}

/** Adds a name to a pick list, or updates its description. `TaxonomyManager`'s onSave. */
export async function saveProductListEntryAction(
  kind: ProductListKind,
  name: string,
  description: string,
): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    saveProductListEntry(deps.productRepo, { kind, name, description });
    revalidatePath(METADATA_PATH);
    revalidatePath(PRODUCTS_PATH);
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not save that name.");
  }
}

/**
 * Stores a brand's logo. `TaxonomyManager`'s icon onSave, which hands over base64, the
 * same shape the Documents category icons take; a logo is capped at 256 KB, so the
 * argument stays small.
 */
export async function saveProductBrandLogoAction(
  name: string,
  mimeType: string,
  base64Data: string,
): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    // Cast: unvalidated until the lib's schema narrows it to the allowed set.
    setProductBrandLogo(deps.productRepo, name, { mimeType: mimeType as never, base64Data });
    revalidatePath(METADATA_PATH);
    revalidatePath(PRODUCTS_PATH);
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not save that logo.");
  }
}

export async function clearProductBrandLogoAction(name: string): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    clearProductBrandLogo(deps.productRepo, name);
    revalidatePath(METADATA_PATH);
    revalidatePath(PRODUCTS_PATH);
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not remove that logo.");
  }
}

/** Removes a name from a pick list. Products keep their text. `TaxonomyManager`'s onDelete. */
export async function deleteProductListEntryAction(
  kind: ProductListKind,
  name: string,
): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    deleteProductListEntry(deps.productRepo, kind, name);
    revalidatePath(METADATA_PATH);
    revalidatePath(PRODUCTS_PATH);
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not delete that name.");
  }
}

// ---------------------------------------------------------------------------
// Linked documents (migration 0216). Household first, then the Document Library too:
// a link reads and changes both modules' data.
// ---------------------------------------------------------------------------

export interface ProductDocumentsResult extends ActionResult {
  /** `false` when the reader lacks the Document Library: the screen hides the feature. */
  canUseDocuments?: boolean;
  documents?: ProductDocumentLink[];
}

/** A product's linked documents, for the editor's Documents row and the book button. */
export async function listProductDocumentsAction(productId: number): Promise<ProductDocumentsResult> {
  try {
    const reader = await requireModuleAccess(ACCESS_MODULE_SLUG);
    if (!canUseDocuments(reader)) return { ok: true, canUseDocuments: false, documents: [] };
    const documents = listProductDocuments(deps.productRepo, productDocumentLibrary(reader.id), productId);
    return { ok: true, canUseDocuments: true, documents };
  } catch (error) {
    return toErrorResult(error, "Could not load this product's documents.");
  }
}

/** Library documents matching a search, for "Link existing…". At most 30. */
export async function searchLinkableDocumentsAction(
  search: string,
): Promise<ActionResult & { documents?: { id: number; title: string; categories: string[] }[] }> {
  try {
    const reader = await requireModuleAccess(ACCESS_MODULE_SLUG);
    requireDocumentsToo(reader);
    const documents = listDocuments(deps.documentsRepo, { search })
      .slice(0, 30)
      .map((doc) => ({ id: doc.id, title: doc.title, categories: doc.categories }));
    return { ok: true, documents };
  } catch (error) {
    return toErrorResult(error, "Could not search the Document Library.");
  }
}

export async function linkProductDocumentAction(input: ProductDocumentLinkInput): Promise<ActionResult> {
  try {
    const reader = await requireModuleAccess(ACCESS_MODULE_SLUG);
    requireDocumentsToo(reader);
    linkProductDocument(deps.productRepo, productDocumentLibrary(reader.id), input);
    revalidatePath(PRODUCTS_PATH);
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not link that document.");
  }
}

/** Removes the link only. The document stays in the library. */
export async function unlinkProductDocumentAction(input: ProductDocumentLinkInput): Promise<ActionResult> {
  try {
    const reader = await requireModuleAccess(ACCESS_MODULE_SLUG);
    requireDocumentsToo(reader);
    unlinkProductDocument(deps.productRepo, input);
    revalidatePath(PRODUCTS_PATH);
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not unlink that document.");
  }
}
