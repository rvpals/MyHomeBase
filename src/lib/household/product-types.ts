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

/** A product's status (migration 0213). Every product starts `in-use`. */
export const PRODUCT_STATUSES = ["in-use", "not-in-use"] as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];

export const PRODUCT_STATUS_LABELS: Record<ProductStatus, string> = {
  "in-use": "In use",
  "not-in-use": "Not in use",
};

/** Which picture of a product: the first (0211) or Product Image 2 (0213). */
export type ProductImageSlot = 1 | 2;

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
  /** In use or not. */
  status: ProductStatus;
  /** Whether a picture exists, derived in SQL so no bytes are read. */
  hasImage: boolean;
  /** Whether Product Image 2 exists, derived the same way. */
  hasImage2: boolean;
  /** Tag names, ascending. */
  tags: string[];
  /** How many documents are linked (migration 0216), counted in SQL. */
  documentCount: number;
  createdAt: string;
  updatedAt: string;
}

/** The category an uploaded product document is filed under unless the reader changes it. */
export const DEFAULT_PRODUCT_DOCUMENT_CATEGORY = "Manuals";

/**
 * One document linked to a product (migration 0216), as the book button lists it.
 *
 * `missing` when the link points at a document that is no longer in the library
 * (recycled, purged, or restored at a new id): the row still shows, so it can be
 * unlinked, but there is nothing to open.
 */
export interface ProductDocumentLink {
  documentId: number;
  /** The document's title, or `""` when missing. */
  title: string;
  categories: string[];
  missing: boolean;
  /** The first file, which the book button opens. `null` when the document has none. */
  firstFile: { attachmentId: number; name: string; inline: boolean } | null;
  fileCount: number;
}

/** The whole product, as the editor and the viewer need it. */
export interface Product extends ProductSummary {
  description: string;
  features: string;
  specification: string;
  personalNote: string;
}

/**
 * Which of the four pick lists a name belongs to. `brand` (migration 0212) is the one
 * whose rows carry a picture: the brand's logo.
 */
export const PRODUCT_LIST_KINDS = ["type", "brand", "vendor", "tag"] as const;
export type ProductListKind = (typeof PRODUCT_LIST_KINDS)[number];

/** One name in a pick list, as `TaxonomyManager` renders it. */
export interface ProductListItem {
  id: number;
  name: string;
  description: string;
  /** Brands only: whether a logo has been uploaded. Derived in SQL, no bytes read. */
  hasIcon?: boolean;
  /** Brands only: when the row last changed, the logo URL's cache-buster. */
  updatedAt?: string;
}

/** The four pick lists together, as the editor and the list screen use them. */
export interface ProductPickLists {
  types: ProductListItem[];
  brands: ProductListItem[];
  vendors: ProductListItem[];
  tags: ProductListItem[];
}

/** The most a brand logo may weigh. Stored as uploaded, so the cap is the stored size. */
export const MAX_PRODUCT_BRAND_LOGO_BYTES = 256 * 1024;
