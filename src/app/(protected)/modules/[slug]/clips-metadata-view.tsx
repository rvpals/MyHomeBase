"use client";

// Categories & Tags: the two managed lists a clip is filed under.
//
// Two lists, not one, mirroring the Journal — a category says what KIND of thing a
// clip is, a tag says what it is ABOUT. Each list is the shared `TaxonomyManager`,
// without icons (clip taxonomy has none) and with each name's clip count.
//
// Narrow: the cards stack, and each list's add row wraps.

import { CollapsibleCard } from "@/components/collapsible-card";
import { TaxonomyManager } from "@/components/taxonomy-manager";
import type { ClipTaxonomyItem } from "@/lib/clips";
import {
  deleteClipCategoryAction,
  deleteClipTagAction,
  saveClipCategoryAction,
  saveClipTagAction,
} from "./clips-actions";

const RECORD_NOUN = { one: "clip", many: "clips" };

export function ClipsMetadataView({
  categories,
  tags,
}: {
  categories: ClipTaxonomyItem[];
  tags: ClipTaxonomyItem[];
}) {
  return (
    <div className="space-y-4">
      <CollapsibleCard title="Categories">
        <TaxonomyManager
          items={categories}
          noun="category"
          recordNoun={RECORD_NOUN}
          onSave={saveClipCategoryAction}
          onDelete={deleteClipCategoryAction}
          emptyText="None yet."
        />
      </CollapsibleCard>

      <CollapsibleCard title="Tags">
        <TaxonomyManager
          items={tags}
          noun="tag"
          recordNoun={RECORD_NOUN}
          onSave={saveClipTagAction}
          onDelete={deleteClipTagAction}
          emptyText="None yet."
        />
      </CollapsibleCard>
    </div>
  );
}
