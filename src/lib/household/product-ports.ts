import type { DecodedImage } from "@/lib/shared/image-upload";
import type { ProductWriteData } from "./product-schema";
import type { Product, ProductListItem, ProductListKind, ProductSummary } from "./product-types";

/**
 * What Home Products' use-cases need from storage.
 *
 * Its own port, as the HSA Tracker has: the recipe box, the HSA and home products share
 * a table prefix, not behaviour, and a separate interface keeps each half's test double
 * to the methods it actually uses.
 */
export interface ProductRepository {
  /** Every product, by name. Summaries: no picture bytes, no long text. */
  listProducts(): ProductSummary[];

  /** The whole record, or `undefined` when the id is unknown. */
  getProductById(id: number): Product | undefined;

  createProduct(input: ProductWriteData): Product;

  /** Replaces every field, tags included, but never the picture. `undefined` when unknown. */
  updateProduct(id: number, input: ProductWriteData): Product | undefined;

  /** Deletes the rows and their tag links in one transaction; returns how many went. */
  deleteProducts(ids: number[]): number;

  /** The bytes, read only by the route that serves them. */
  getProductImage(id: number): DecodedImage | undefined;
  setProductImage(id: number, image: DecodedImage): void;
  clearProductImage(id: number): void;

  /**
   * Every brand already entered, one spelling each, for the editor's suggestions.
   * `SELECT DISTINCT` over the products, with no catalog table.
   */
  listBrands(): string[];

  /**
   * Ids of the stored products a CSV row would duplicate, ordered by id.
   *
   * With a serial number, the products with that serial. Without one, the products
   * matching brand + product name + model number. Case-insensitive either way.
   */
  findProductIdsByMatchKey(key: {
    serialNumber: string;
    brand: string;
    productName: string;
    modelNumber: string;
  }): number[];

  /** One pick list, alphabetical. */
  listPickList(kind: ProductListKind): ProductListItem[];

  /** The stored spelling of `name` in that list (case-insensitive), or `undefined`. */
  findPickListName(kind: ProductListKind, name: string): string | undefined;

  /** Adds a name, or updates its description when it is already there. */
  savePickListEntry(kind: ProductListKind, name: string, description: string): void;

  /** Removes a name from the list. Products that carry it keep their text. */
  deletePickListEntry(kind: ProductListKind, name: string): void;
}
