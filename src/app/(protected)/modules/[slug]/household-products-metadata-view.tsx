"use client";

// Types, Brands, Vendors & Tags: the four lists a product's Type, Brand, Purchased From
// and Tags pick from. Each list is the shared `TaxonomyManager`, once per list, the way
// Clips lays out its Categories & Tags. Brands (migration 0212) is the one with per-row
// icons: each brand's logo, shown as the badge on the Home Products views.
//
// No usage counts are passed: `TaxonomyManager` quotes them in its delete warning as
// "which will lose it", and here nothing does. A product stores the name itself (Min,
// 2026-12-19), so deleting a name only stops it being offered (and, for a brand, drops
// its logo from the badge).
//
// Narrow: the cards stack, and each list's add row wraps (TaxonomyManager's own layout).

import { CollapsibleCard } from "@/components/collapsible-card";
import { TaxonomyManager, type TaxonomyManagerIcons } from "@/components/taxonomy-manager";
import type { ProductListItem, ProductListKind, ProductPickLists } from "@/lib/household/product-types";
import { IMAGE_UPLOAD_MIME_TYPES } from "@/lib/shared/image-upload";
import { PAGE_CONTAINER } from "../../page-container";
import {
  clearProductBrandLogoAction,
  deleteProductListEntryAction,
  saveProductBrandLogoAction,
  saveProductListEntryAction,
} from "./household-products-actions";
import { productBrandLogoUrl } from "./household-product-brand";

const RECORD_NOUN = { one: "product", many: "products" };

const BRAND_LOGOS: TaxonomyManagerIcons<ProductListItem> = {
  urlFor: productBrandLogoUrl,
  onSave: saveProductBrandLogoAction,
  onClear: clearProductBrandLogoAction,
  accept: IMAGE_UPLOAD_MIME_TYPES.join(","),
  hint: "PNG, JPEG, WebP or GIF, up to 256 KB. Shown small beside the brand name, so a logo with a transparent background reads best.",
};

/** One list's card: its title, the noun its messages use, and which list it writes. */
const LISTS: { kind: ProductListKind; title: string; noun: string; key: keyof ProductPickLists }[] = [
  { kind: "type", title: "Types", noun: "type", key: "types" },
  { kind: "brand", title: "Brands", noun: "brand", key: "brands" },
  { kind: "vendor", title: "Vendors", noun: "vendor", key: "vendors" },
  { kind: "tag", title: "Tags", noun: "tag", key: "tags" },
];

export function HouseholdProductsMetadataView({ lists }: { lists: ProductPickLists }) {
  return (
    <div className={`${PAGE_CONTAINER} space-y-4`}>
      {LISTS.map((list) => (
        <CollapsibleCard key={list.kind} title={list.title}>
          <TaxonomyManager
            items={lists[list.key]}
            noun={list.noun}
            recordNoun={RECORD_NOUN}
            onSave={(name, description) => saveProductListEntryAction(list.kind, name, description)}
            onDelete={(name) => deleteProductListEntryAction(list.kind, name)}
            icons={list.kind === "brand" ? BRAND_LOGOS : undefined}
            iconSize={list.kind === "brand" ? "lg" : undefined}
            emptyText="None yet. Add one here, or type a new one in a product's editor."
          />
        </CollapsibleCard>
      ))}
    </div>
  );
}
