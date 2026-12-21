import type { ProductStatus } from "./product-types";

/**
 * Home Products' status rules (migration 0213), in a leaf file with only a type import
 * so the client view can use them without pulling the repository along.
 */

/** The Products screen's Show filter. Default `in-use` (Min, 2026-12-20). */
export const PRODUCT_STATUS_FILTERS = ["in-use", "not-in-use", "all"] as const;
export type ProductStatusFilter = (typeof PRODUCT_STATUS_FILTERS)[number];

/** The rows the Show filter lets through, in their original order. */
export function filterProductsByStatus<T extends { status: ProductStatus }>(
  rows: readonly T[],
  filter: ProductStatusFilter,
): T[] {
  return filter === "all" ? [...rows] : rows.filter((row) => row.status === filter);
}

/** A stored filter value, or the default when it is missing or stale. */
export function readProductStatusFilter(stored: string | null | undefined): ProductStatusFilter {
  return (PRODUCT_STATUS_FILTERS as readonly string[]).includes(stored ?? "")
    ? (stored as ProductStatusFilter)
    : "in-use";
}

/**
 * Reads a status as people write it in a CSV cell: "In-Use", "in use", "Not in-Use",
 * "not in use", "yes", "no", "active", "inactive", any case. Blank is `undefined` (the
 * caller decides the default). Throws on anything else, so a typo is a row error rather
 * than a silent "in use".
 */
export function parseProductStatus(text: string): ProductStatus | undefined {
  const key = text.trim().toLowerCase().replace(/[\s_-]+/g, " ");
  if (key === "") return undefined;
  if (["in use", "inuse", "yes", "y", "active", "true", "1"].includes(key)) return "in-use";
  if (["not in use", "notinuse", "no", "n", "inactive", "retired", "false", "0"].includes(key)) {
    return "not-in-use";
  }
  throw new Error(`"${text.trim()}" is not a status: use In use or Not in use.`);
}
