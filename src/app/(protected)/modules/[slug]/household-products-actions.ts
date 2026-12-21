"use server";

import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import {
  clearProductBrandLogo,
  clearProductImage,
  createProduct,
  setProductBrandLogo,
  deleteProductListEntry,
  deleteProducts,
  getProduct,
  saveProductListEntry,
  setProductImage,
  setProductsStatus,
  updateProduct,
  type Product,
  type ProductImageSlot,
  type ProductInput,
  type ProductListKind,
  type ProductStatus,
} from "@/lib/household";
import { deps } from "@/lib/wiring";
import { requireModuleAccess } from "../../require-access";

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
 * Attaches a picture. The file arrives as a `File` in `FormData`, not as a base64
 * argument (coding-guide.md, "Uploading one: send a File"), and is shrunk to 800px WebP
 * before it is stored.
 */
export async function setProductImageAction(formData: FormData): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    const id = Number(formData.get("id"));
    // "2" is Product Image 2 (0213); absent or anything else, the first picture.
    const slot = formData.get("slot") === "2" ? 2 : 1;
    const file = formData.get("image");
    if (!(file instanceof File)) return { ok: false, error: "No picture was received." };

    await setProductImage(
      deps.productRepo,
      id,
      {
        // Cast because the value came off a File and is unvalidated until the lib's
        // schema narrows it to the allowed set.
        mimeType: file.type as never,
        base64Data: Buffer.from(await file.arrayBuffer()).toString("base64"),
      },
      deps.carouselImageProcessor,
      slot,
    );
    revalidatePath(PRODUCTS_PATH);
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not save that picture.");
  }
}

export async function clearProductImageAction(id: number, slot: ProductImageSlot = 1): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    clearProductImage(deps.productRepo, id, slot);
    revalidatePath(PRODUCTS_PATH);
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not remove that picture.");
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
