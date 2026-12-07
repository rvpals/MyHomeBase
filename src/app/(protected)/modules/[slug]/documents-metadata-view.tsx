"use client";

import { CollapsibleCard } from "@/components/collapsible-card";
import { Tabs } from "@/components/tabs";
import { TaxonomyComboManager, type TaxonomyComboManagerActions } from "@/components/taxonomy-combo-manager";
import { TaxonomyManager } from "@/components/taxonomy-manager";
import { IMAGE_UPLOAD_MIME_TYPES } from "@/lib/shared/image-upload";
import type { DocumentComboGroup, DocumentTaxonomyCombo } from "@/lib/documents/combos";
import type { DocumentTaxonomyItem } from "@/lib/documents/types";
import { PAGE_CONTAINER } from "../../page-container";
import {
  clearDocumentComboGroupIconAction,
  deleteDocumentComboAction,
  deleteDocumentComboGroupAction,
  saveDocumentComboAction,
  saveDocumentComboGroupAction,
  saveDocumentComboGroupIconAction,
} from "./documents-combo-actions";
import { documentComboGroupIconUrl } from "./documents-sections";
import {
  clearCategoryIconAction,
  clearTagIconAction,
  deleteCategoryAction,
  deleteTagAction,
  saveCategoryAction,
  saveCategoryIconAction,
  saveTagAction,
  saveTagIconAction,
} from "./documents-actions";

// Documents → Meta Data, in two tabs:
//   - Categories & Tags: the two lists a document is filed under, each row carrying its
//     own icon picker. The list itself is the shared `TaxonomyManager`; this screen only
//     lays the two side by side and hands each its actions.
//   - Prefill Tags & Category Combo (migration 0199): the shared `TaxonomyComboManager`,
//     handed this module's actions.
//
// Narrow: the two cards stack, and each list's add row wraps; the combo tab stacks too.

const ICON_HINT = "PNG, JPEG, WebP or GIF, up to 128 KB. It is shown at about 20px, so a simple glyph reads better than a photograph.";

/** The combo tab's writes: this module's server actions, each authorising itself. */
const COMBO_ACTIONS: TaxonomyComboManagerActions = {
  saveCombo: saveDocumentComboAction,
  deleteCombo: deleteDocumentComboAction,
  saveGroup: saveDocumentComboGroupAction,
  deleteGroup: deleteDocumentComboGroupAction,
  saveGroupIcon: saveDocumentComboGroupIconAction,
  clearGroupIcon: clearDocumentComboGroupIconAction,
};

/**
 * Where an item's icon is served from. `?v=` busts the route's five-minute cache when
 * an icon is replaced; the name is encoded because it is the key and may hold a slash.
 */
function iconUrl(segment: "categories" | "tags", item: DocumentTaxonomyItem): string | undefined {
  if (!item.hasIcon) return undefined;
  return `/api/documents/${segment}/${encodeURIComponent(item.name)}/icon?v=${encodeURIComponent(item.updatedAt)}`;
}

export function DocumentsMetadataView({
  categories,
  tags,
  combos,
  comboGroups,
}: {
  categories: DocumentTaxonomyItem[];
  tags: DocumentTaxonomyItem[];
  /** Taxonomy combos (migration 0199) — the second tab. */
  combos: DocumentTaxonomyCombo[];
  /** Every combo group, empty ones included. */
  comboGroups: DocumentComboGroup[];
}) {
  return (
    <div className={PAGE_CONTAINER}>
      <Tabs
        items={[
          {
            key: "taxonomy",
            label: "Categories & Tags",
            content: <TaxonomyCards categories={categories} tags={tags} />,
          },
          {
            key: "combo",
            label: "Prefill Tags & Category Combo",
            content: (
              <TaxonomyComboManager
                combos={combos}
                groups={comboGroups}
                categoryOptions={categories.map((item) => item.name)}
                tagOptions={tags.map((item) => item.name)}
                actions={COMBO_ACTIONS}
                groupIconUrl={documentComboGroupIconUrl}
                recordNoun="document"
                examples={{ group: "Finance", combo: "Tax return" }}
                introNote="Deleting a category or tag also removes it from every combo."
              />
            ),
          },
        ]}
      />
    </div>
  );
}

function TaxonomyCards({ categories, tags }: { categories: DocumentTaxonomyItem[]; tags: DocumentTaxonomyItem[] }) {
  const recordNoun = { one: "document", many: "documents" };
  return (
    <div className="grid grid-cols-2 gap-4 max-lg:grid-cols-1">
      <CollapsibleCard title="Categories" defaultOpen>
        <TaxonomyManager
          items={categories}
          noun="category"
          recordNoun={recordNoun}
          onSave={saveCategoryAction}
          onDelete={deleteCategoryAction}
          icons={{
            urlFor: (item) => iconUrl("categories", item),
            onSave: saveCategoryIconAction,
            onClear: clearCategoryIconAction,
            accept: IMAGE_UPLOAD_MIME_TYPES.join(","),
            hint: ICON_HINT,
          }}
        />
      </CollapsibleCard>

      <CollapsibleCard title="Tags" defaultOpen>
        <TaxonomyManager
          items={tags}
          noun="tag"
          recordNoun={recordNoun}
          onSave={saveTagAction}
          onDelete={deleteTagAction}
          icons={{
            urlFor: (item) => iconUrl("tags", item),
            onSave: saveTagIconAction,
            onClear: clearTagIconAction,
            accept: IMAGE_UPLOAD_MIME_TYPES.join(","),
            hint: ICON_HINT,
          }}
        />
      </CollapsibleCard>
    </div>
  );
}
