"use client";

// Types, Vendors & Tags: the three lists a product's Type, Purchased From and Tags pick
// from. Each list is the shared `TaxonomyManager`, once per list, the way Clips lays
// out its Categories & Tags.
//
// No usage counts are passed: `TaxonomyManager` quotes them in its delete warning as
// "which will lose it", and here nothing does. A product stores the name itself (Min,
// 2026-12-19), so deleting a name only stops it being offered.
//
// Narrow: the cards stack, and each list's add row wraps (TaxonomyManager's own layout).

import { CollapsibleCard } from "@/components/collapsible-card";
import { TaxonomyManager } from "@/components/taxonomy-manager";
import type { ProductListKind, ProductPickLists } from "@/lib/household/product-types";
import { PAGE_CONTAINER } from "../../page-container";
import { deleteProductListEntryAction, saveProductListEntryAction } from "./household-products-actions";

const RECORD_NOUN = { one: "product", many: "products" };

/** One list's card: its title, the noun its messages use, and which list it writes. */
const LISTS: { kind: ProductListKind; title: string; noun: string; key: keyof ProductPickLists }[] = [
  { kind: "type", title: "Types", noun: "type", key: "types" },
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
            emptyText="None yet. Add one here, or type a new one in a product's editor."
          />
        </CollapsibleCard>
      ))}
    </div>
  );
}
