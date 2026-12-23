"use client";

import { CollapsibleCard } from "@/components/collapsible-card";
import { Tabs } from "@/components/tabs";
import { TaxonomyComboManager, type TaxonomyComboManagerActions } from "@/components/taxonomy-combo-manager";
import { TaxonomyManager } from "@/components/taxonomy-manager";
import { IMAGE_UPLOAD_MIME_TYPES } from "@/lib/shared/image-upload";
import type { VideoComboGroup, VideoTaxonomyCombo } from "@/lib/video-library/combos";
import type { IntakeTagRule } from "@/lib/video-library/intake-tag-rules";
import type { VideoActor, VideoTaxonomyItem } from "@/lib/video-library/types";
import { PAGE_CONTAINER } from "../../page-container";
import { VideoLibraryActorsCard } from "./video-library-actors-card";
import { VideoLibraryIntakeTagRulesCard } from "./video-library-intake-tag-rules-card";
import {
  clearVideoComboGroupIconAction,
  deleteVideoComboAction,
  deleteVideoComboGroupAction,
  saveVideoComboAction,
  saveVideoComboGroupAction,
  saveVideoComboGroupIconAction,
} from "./video-library-combo-actions";
import { videoComboGroupIconUrl, videoLibraryEntriesForName } from "./video-library-sections";
import {
  clearCategoryIconAction,
  clearTagIconAction,
  deleteCategoryAction,
  deleteTagAction,
  mergeTagsAction,
  renameCategoryAction,
  renameTagAction,
  saveCategoryAction,
  saveCategoryIconAction,
  saveTagAction,
  saveTagIconAction,
} from "./video-library-actions";

// Video Library → Meta Data, in four tabs:
//   - Categories & Tags: the two lists a video is filed under, each row with its own
//     icon picker — the shared `TaxonomyManager`, laid out as Documents lays it.
//   - Performers (its own tab since Min, 2026-12-22; it was a full-width card under the
//     two lists): the Actors card (migrations 0205, 0206) — headshots, descriptions and
//     each actor's works, `video-library-actors-card.tsx`.
//   - Prefill Tags & Category Combo (migration 0198): the shared `TaxonomyComboManager`,
//     handed this module's actions.
//   - Intake Tag parsing (migration 0215): rules rewriting the tags intake parses from a
//     metadata folder's .nfo — `video-library-intake-tag-rules-card.tsx`.
//
// Narrow: the two cards stack, and each list's add row wraps; the other tabs stack too.

const ICON_HINT = "PNG, JPEG, WebP or GIF, up to 128 KB. It is shown at 32–40px and never cropped, so a square, simple glyph (about 128×128) reads best.";

/** The combo tab's writes: this module's server actions, each authorising itself. */
const COMBO_ACTIONS: TaxonomyComboManagerActions = {
  saveCombo: saveVideoComboAction,
  deleteCombo: deleteVideoComboAction,
  saveGroup: saveVideoComboGroupAction,
  deleteGroup: deleteVideoComboGroupAction,
  saveGroupIcon: saveVideoComboGroupIconAction,
  clearGroupIcon: clearVideoComboGroupIconAction,
};

/** Where an item's icon is served from; `?v=` busts the route's five-minute cache. */
function iconUrl(segment: "categories" | "tags", item: VideoTaxonomyItem): string | undefined {
  if (!item.hasIcon) return undefined;
  return `/api/video-library/${segment}/${encodeURIComponent(item.name)}/icon?v=${encodeURIComponent(item.updatedAt)}`;
}

export function VideoLibraryMetadataView({
  categories,
  tags,
  actors,
  combos,
  comboGroups,
  intakeTagRules,
}: {
  categories: VideoTaxonomyItem[];
  tags: VideoTaxonomyItem[];
  /** Every actor: names on videos and saved profiles (migrations 0205, 0206). */
  actors: VideoActor[];
  /** Taxonomy combos (migration 0198) — the third tab. */
  combos: VideoTaxonomyCombo[];
  /** Every combo group, empty ones included. */
  comboGroups: VideoComboGroup[];
  /** Intake Tag parsing (migration 0215) — the fourth tab. */
  intakeTagRules: IntakeTagRule[];
}) {
  const tagNames = tags.map((item) => item.name);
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
            key: "performers",
            label: "Performers",
            content: (
              <CollapsibleCard title="Performers" defaultOpen>
                <VideoLibraryActorsCard actors={actors} />
              </CollapsibleCard>
            ),
          },
          {
            key: "combo",
            label: "Prefill Tags & Category Combo",
            content: (
              <TaxonomyComboManager
                combos={combos}
                groups={comboGroups}
                categoryOptions={categories.map((item) => item.name)}
                tagOptions={tagNames}
                actions={COMBO_ACTIONS}
                groupIconUrl={videoComboGroupIconUrl}
                recordNoun="video"
                examples={{ group: "Travel", combo: "Beach trip" }}
                introNote="Deleting a category or tag also removes it from every combo."
              />
            ),
          },
          {
            key: "intake-tags",
            label: "Intake Tag parsing",
            content: <VideoLibraryIntakeTagRulesCard rules={intakeTagRules} tagOptions={tagNames} />,
          },
        ]}
      />
    </div>
  );
}

function TaxonomyCards({ categories, tags }: { categories: VideoTaxonomyItem[]; tags: VideoTaxonomyItem[] }) {
  const recordNoun = { one: "video", many: "videos" };
  return (
    <div className="grid grid-cols-2 gap-4 max-lg:grid-cols-1">
      <CollapsibleCard title="Categories" defaultOpen>
        <TaxonomyManager
          iconSize="lg"
          items={categories}
          noun="category"
          recordNoun={recordNoun}
          onSave={saveCategoryAction}
          onDelete={deleteCategoryAction}
          onRename={renameCategoryAction}
          itemLink={{ hrefFor: (item) => videoLibraryEntriesForName("category", item.name), label: "Videos" }}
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
          iconSize="lg"
          items={tags}
          noun="tag"
          recordNoun={recordNoun}
          onSave={saveTagAction}
          onDelete={deleteTagAction}
          onRename={renameTagAction}
          onMerge={mergeTagsAction}
          itemLink={{ hrefFor: (item) => videoLibraryEntriesForName("tag", item.name), label: "Videos" }}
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
