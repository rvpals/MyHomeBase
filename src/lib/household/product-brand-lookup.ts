import type { ProductListItem } from "./product-types";

/**
 * Finds a product's brand row on the Brands list (migration 0212).
 *
 * A product stores its brand as text, not an id, so the badge finds the logo by name:
 * trimmed and case-insensitive, the same rule the Brands table's unique index uses.
 * Built once per list render, so each row's lookup is a map read.
 *
 * Its own file, with only a type import, so a client view can import it without pulling
 * the repository code along.
 */
export function indexProductBrands(
  brands: readonly ProductListItem[],
): (brand: string) => ProductListItem | undefined {
  const byKey = new Map<string, ProductListItem>();
  for (const item of brands) byKey.set(brandKey(item.name), item);
  return (brand) => {
    const key = brandKey(brand);
    return key === "" ? undefined : byKey.get(key);
  };
}

function brandKey(name: string): string {
  return name.trim().toLowerCase();
}
