// What a product document upload starts with (migration 0216).
//
// Its own file, free of any import, because the product editor (a client component)
// prefills its upload form from these. `product-documents.ts` imports the Document
// Library, whose content hashing needs `node:crypto`, so the editor must not import it.

import type { Product } from "./product-types";

/** The title an upload starts with: "Bosch Dishwasher SHX878 manual". */
export function defaultProductDocumentTitle(
  product: Pick<Product, "brand" | "productName" | "modelNumber">,
): string {
  return [product.brand, product.productName, product.modelNumber, "manual"]
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .join(" ");
}

/** The tags an upload starts with: the product's type, when it has one. */
export function defaultProductDocumentTags(product: Pick<Product, "productType">): string[] {
  const type = product.productType.trim();
  return type ? [type] : [];
}
