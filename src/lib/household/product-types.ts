/**
 * Home Products' domain types (migration 0211).
 *
 * Two shapes, like a recipe's. `ProductSummary` is a list row: no picture bytes and no
 * long text. `Product` is the whole record, read one at a time for the editor and the
 * viewer. A list of 300 products must never carry 300 pictures or 300 spec sheets.
 */

/** The bounds of My Rating. Enforced in zod, not by a CHECK constraint. */
export const PRODUCT_RATING_MIN = 1;
export const PRODUCT_RATING_MAX = 10;

/** A product as a list row. */
export interface ProductSummary {
  id: number;
  brand: string;
  productName: string;
  modelNumber: string;
  serialNumber: string;
  /** The type's name as it was picked. Empty when none. */
  productType: string;
  linkUrl: string;
  /** The vendor's name as it was picked. Empty when none. */
  purchasedFrom: string;
  /** YYYY-MM-DD, or `null` when not recorded. */
  purchaseDate: string | null;
  /** Whole cents, or `null` when not recorded (0 is a real, free, price). */
  purchasePriceCents: number | null;
  /** 1-10, or `null` when unrated. */
  myRating: number | null;
  /** Whether a picture exists, derived in SQL so no bytes are read. */
  hasImage: boolean;
  /** Tag names, ascending. */
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

/** The whole product, as the editor and the viewer need it. */
export interface Product extends ProductSummary {
  description: string;
  features: string;
  specification: string;
  personalNote: string;
}

/** Which of the three pick lists a name belongs to. */
export const PRODUCT_LIST_KINDS = ["type", "vendor", "tag"] as const;
export type ProductListKind = (typeof PRODUCT_LIST_KINDS)[number];

/** One name in a pick list, as `TaxonomyManager` renders it. */
export interface ProductListItem {
  id: number;
  name: string;
  description: string;
}

/** The three pick lists together, as the editor and the list screen use them. */
export interface ProductPickLists {
  types: ProductListItem[];
  vendors: ProductListItem[];
  tags: ProductListItem[];
}
