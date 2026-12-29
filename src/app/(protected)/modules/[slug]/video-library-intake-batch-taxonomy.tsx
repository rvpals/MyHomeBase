"use client";

import { useState } from "react";
import { Button } from "@/components/button";
import { TaxonomyComboPicker } from "@/components/taxonomy-combo-picker";
import { TokenPicker } from "@/components/token-picker";
// Pure leaves, not the barrel — see the note in video-library-main-view.tsx.
import { applyVideoCombo, type VideoTaxonomyCombo } from "@/lib/video-library/combos";
import { SHORT_VIDEO_CATEGORY } from "@/lib/video-library/short-videos";
import type { VideoTaxonomyItem } from "@/lib/video-library/types";
import { videoComboGroupIconUrl } from "./video-library-sections";

// Video Library → Intake: the batch's one category list and one tag list, with the
// "Prefill Category/Tags Combo" button — shared by "Short videos (several at once)" and
// "Upload several files" (2026-12-29), which file a whole batch under the same pair.
//
// Controlled: the caller owns both lists. A combo REPLACES both, as on the File a video
// form; an empty combo category falls back to Short Video.
//
// Route-local: it knows this module's combo icons.
//
// Narrow: the pickers stack full width; the combo button stretches.

export function VideoLibraryIntakeBatchTaxonomy({
  categories,
  tags,
  combos,
  chosenCategories,
  onCategoriesChange,
  chosenTags,
  onTagsChange,
  noun,
}: {
  categories: VideoTaxonomyItem[];
  tags: VideoTaxonomyItem[];
  combos: VideoTaxonomyCombo[];
  chosenCategories: string[];
  onCategoriesChange: (next: string[]) => void;
  chosenTags: string[];
  onTagsChange: (next: string[]) => void;
  /** How the hints name the batch's files: "ticked file", "uploaded file". */
  noun: string;
}) {
  const [isComboPickerOpen, setIsComboPickerOpen] = useState(false);

  function pickCombo(combo: VideoTaxonomyCombo) {
    const next = applyVideoCombo(combo);
    onCategoriesChange(next.categories.length > 0 ? next.categories : [SHORT_VIDEO_CATEGORY]);
    onTagsChange(next.tags);
    setIsComboPickerOpen(false);
  }

  return (
    <>
      {combos.length > 0 && (
        <div className="flex flex-col items-start gap-1 max-lg:items-stretch">
          <Button size="sm" variant="secondary" onClick={() => setIsComboPickerOpen(true)}>
            Prefill Category/Tags Combo
          </Button>
          <span className="text-xs text-muted">Replaces both fields with a saved combo.</span>
        </div>
      )}
      <TokenPicker
        label="Categories"
        kind="category"
        hint={`Every ${noun} gets these. Left empty, they are filed as ${SHORT_VIDEO_CATEGORY}. The first one is the folder they are filed into.`}
        value={chosenCategories}
        onChange={onCategoriesChange}
        options={categories.map((item) => item.name)}
        allowCreate
        createPlaceholder="Filter or add a category…"
      />
      <TokenPicker
        label="Tags"
        kind="tag"
        hint={`Every ${noun} gets these. For different tags, file the files in groups.`}
        value={chosenTags}
        onChange={onTagsChange}
        options={tags.map((item) => item.name)}
        allowCreate
        createPlaceholder="Filter or add a tag…"
      />
      {isComboPickerOpen && (
        <TaxonomyComboPicker
          combos={combos}
          onPick={pickCombo}
          onClose={() => setIsComboPickerOpen(false)}
          groupIconUrl={videoComboGroupIconUrl}
          recordNoun="video"
        />
      )}
    </>
  );
}
