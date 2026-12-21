import type { ProductListItem } from "@/lib/household/product-types";

/**
 * Where a brand's logo is served from, or undefined when it has none. `?v=` busts the
 * route's short cache when a logo is replaced (the row's updated_at moves with it).
 */
export function productBrandLogoUrl(item: ProductListItem): string | undefined {
  if (!item.hasIcon) return undefined;
  return `/api/household/product-brands/${item.id}/logo?v=${encodeURIComponent(item.updatedAt ?? "")}`;
}
