import type { DecodedImage } from "@/lib/shared/image-upload";
import type { ProductWriteData } from "./product-schema";
import type {
  Product,
  ProductImageSlot,
  ProductListItem,
  ProductListKind,
  ProductStatus,
  ProductSummary,
} from "./product-types";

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

  /**
   * Deletes the rows, their tag links and their document links (0216) in one
   * transaction; returns how many products went. The documents themselves stay.
   */
  deleteProducts(ids: number[]): number;

  /** The ids of the documents linked to a product, oldest link first. */
  listProductDocumentIds(productId: number): number[];

  /** Links a document. Linking one already linked is a no-op; returns whether a row was added. */
  linkProductDocument(productId: number, documentId: number): boolean;

  /** Removes a link; returns whether there was one. */
  unlinkProductDocument(productId: number, documentId: number): boolean;

  /** Sets the status of several products; returns how many rows changed. */
  setProductsStatus(ids: number[], status: ProductStatus): number;

  /** The bytes of picture 1 or 2, read only by the route that serves them. */
  getProductImage(id: number, slot: ProductImageSlot): DecodedImage | undefined;
  setProductImage(id: number, slot: ProductImageSlot, image: DecodedImage): void;
  clearProductImage(id: number, slot: ProductImageSlot): void;

  /**
   * Every brand, one spelling each, for the editor's suggestions: the Brands list
   * (0212) together with any brand text on a product that the list doesn't hold.
   */
  listBrands(): string[];

  /** A brand's logo bytes, by the brand row's id. Read only by the serving route. */
  getBrandLogo(id: number): DecodedImage | undefined;

  /** Stores a brand's logo, matched by name (case-insensitive). `false` when unlisted. */
  setBrandLogo(name: string, image: DecodedImage): boolean;

  /** Removes a brand's logo, matched by name. `false` when unlisted. */
  clearBrandLogo(name: string): boolean;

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
