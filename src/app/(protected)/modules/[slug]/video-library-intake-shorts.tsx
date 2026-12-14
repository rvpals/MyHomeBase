"use client";

import { useState } from "react";
import { BusyOverlay } from "@/components/busy-overlay";
import { Button } from "@/components/button";
import { ServerFileBrowser } from "@/components/server-file-browser";
import { TaxonomyComboPicker } from "@/components/taxonomy-combo-picker";
import { notifySuccess, notifyWarning } from "@/components/toast-notify";
import { TokenPicker } from "@/components/token-picker";
import { formatBytes } from "@/lib/system-info/format-bytes";
// Pure leaves, not the barrel — see the note in video-library-main-view.tsx.
import { applyVideoCombo, type VideoTaxonomyCombo } from "@/lib/video-library/combos";
import { SHORT_VIDEO_BATCH_CHUNK, SHORT_VIDEO_CATEGORY } from "@/lib/video-library/short-videos";
import type { IntakeBrowseFile, VideoTaxonomyItem } from "@/lib/video-library/types";
import { browseIntakeFilesAction, fileShortVideosAction } from "./video-library-actions";
import { VideoLibraryIntakeInstructions } from "./video-library-intake-instructions";
import { videoComboGroupIconUrl, videoLibrarySectionHref } from "./video-library-sections";

// Video Library → Intake → "Short videos (several at once)" (Min, 2026-12-11).
//
// Browse inside the intake folder, tick any number of video files (Tick all shown helps),
// set the batch's category (Short Video already chosen) and tags, and File them: each
// file becomes its own video, titled by its file name, with no ID and no thumbnail
// (`fileShortVideos`). The selection goes up in chunks so the bar counts real work; the
// filed files then leave the browser's list, ready for the next group.
//
// Route-local: it knows this module's actions and hrefs.
//
// Narrow: the browser's rows are full width with large tap targets; the pickers stack;
// the File button goes full width.

interface Failure {
  fileName: string;
  error: string;
}

export function VideoLibraryIntakeShorts({
  isLibraryConfigured,
  categories,
  tags,
  combos,
}: {
  isLibraryConfigured: boolean;
  categories: VideoTaxonomyItem[];
  tags: VideoTaxonomyItem[];
  combos: VideoTaxonomyCombo[];
}) {
  const [folder, setFolder] = useState("");
  const [picked, setPicked] = useState<IntakeBrowseFile[]>([]);
  const [chosenCategories, setChosenCategories] = useState<string[]>([SHORT_VIDEO_CATEGORY]);
  const [chosenTags, setChosenTags] = useState<string[]>([]);
  const [isComboPickerOpen, setIsComboPickerOpen] = useState(false);
  const [progress, setProgress] = useState<{ value: number; max: number }>();
  const [lastRun, setLastRun] = useState<{ filed: number; failures: Failure[]; error?: string }>();
  const [reloadKey, setReloadKey] = useState(0);

  const canFile = isLibraryConfigured && picked.length > 0 && progress === undefined;

  /** By the library's rule: REPLACE both lists, as on the File a video form. */
  function pickCombo(combo: VideoTaxonomyCombo) {
    const next = applyVideoCombo(combo);
    setChosenCategories(next.categories.length > 0 ? next.categories : [SHORT_VIDEO_CATEGORY]);
    setChosenTags(next.tags);
    setIsComboPickerOpen(false);
  }

  async function fileAll() {
    const names = picked.map((file) => file.fileName);
    let filed = 0;
    const failures: Failure[] = [];
    let error: string | undefined;
    setLastRun(undefined);
    setProgress({ value: 0, max: names.length });
    for (let start = 0; start < names.length; start += SHORT_VIDEO_BATCH_CHUNK) {
      const chunk = names.slice(start, start + SHORT_VIDEO_BATCH_CHUNK);
      const response = await fileShortVideosAction({
        pickFolder: folder,
        intakeFileNames: chunk,
        categories: chosenCategories,
        tags: chosenTags,
      });
      if (!response.ok || !response.result) {
        // The request as a whole was refused (no access, no library folder…): stop here.
        error = response.error ?? "Could not file those videos.";
        break;
      }
      filed += response.result.filed.length;
      failures.push(...response.result.failed);
      setProgress({ value: Math.min(start + chunk.length, names.length), max: names.length });
    }
    setProgress(undefined);
    setLastRun({ filed, failures, error });
    // The filed files have left the folder: re-read it, which also clears the ticks.
    setReloadKey((key) => key + 1);
    if (filed > 0 && failures.length === 0 && !error) notifySuccess(`Filed ${filed} short video${filed === 1 ? "" : "s"}`);
    else if (filed > 0 || failures.length > 0) notifyWarning(`Filed ${filed}, ${failures.length} not filed`);
  }

  return (
    <div className="flex flex-col gap-3">
      <VideoLibraryIntakeInstructions source="shorts" />

      <ServerFileBrowser<IntakeBrowseFile>
        startPath=""
        rootLabel="Intake folder"
        onBrowse={browseIntakeFilesAction}
        onSelectionChange={(path, files) => {
          setFolder(path);
          setPicked(files);
        }}
        selectAll
        numberTicks={false}
        reloadKey={reloadKey}
        emptyText="No video files and no sub-folders here."
        renderDetail={(file) => formatBytes(file.byteSize)}
      />

      <div className="flex flex-col gap-3 rounded-md border border-line bg-paper px-3 py-3 text-sm">
        <p className="text-ink">
          {picked.length === 0
            ? "Tick the files to file. Each becomes its own video, titled by its file name."
            : `${picked.length} file${picked.length === 1 ? "" : "s"} ticked — each becomes its own video, titled by its file name.`}
        </p>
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
          hint={`Every ticked file gets these. Left empty, they are filed as ${SHORT_VIDEO_CATEGORY}. The first one is the folder they are filed into.`}
          value={chosenCategories}
          onChange={setChosenCategories}
          options={categories.map((item) => item.name)}
          allowCreate
          createPlaceholder="Filter or add a category…"
        />
        <TokenPicker
          label="Tags"
          kind="tag"
          hint="Every ticked file gets these. For different tags, file the files in groups."
          value={chosenTags}
          onChange={setChosenTags}
          options={tags.map((item) => item.name)}
          allowCreate
          createPlaceholder="Filter or add a tag…"
        />
        <div className="flex flex-wrap items-center gap-2 max-lg:[&>*]:w-full">
          <Button variant="primary" disabled={!canFile} onClick={() => void fileAll()}>
            {picked.length > 1 ? `File ${picked.length} videos` : "File it"}
          </Button>
          {!isLibraryConfigured && <span className="text-xs text-muted">No library folder is set — see Configuration.</span>}
        </div>
      </div>

      {lastRun && (
        <div role="status" className="flex flex-col gap-2 rounded-md border border-line bg-paper px-3 py-3 text-sm">
          <p className="text-ink">
            Filed {lastRun.filed} video{lastRun.filed === 1 ? "" : "s"}.
            {lastRun.filed > 0 && (
              <>
                {" "}
                <Button size="sm" variant="secondary" href={videoLibrarySectionHref("shorts")}>
                  Open Short Videos
                </Button>
              </>
            )}
          </p>
          {lastRun.error && (
            <p role="alert" className="text-ink">
              Stopped: {lastRun.error}
            </p>
          )}
          {lastRun.failures.length > 0 && (
            <div className="flex flex-col gap-1">
              <p className="text-ink">Not filed — these are still in the intake folder:</p>
              <ul className="flex flex-col gap-0.5">
                {lastRun.failures.map((failure) => (
                  <li key={failure.fileName} className="break-all text-muted">
                    <span className="text-ink">{failure.fileName}</span> — {failure.error}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {isComboPickerOpen && (
        <TaxonomyComboPicker
          combos={combos}
          onPick={pickCombo}
          onClose={() => setIsComboPickerOpen(false)}
          groupIconUrl={videoComboGroupIconUrl}
          recordNoun="video"
        />
      )}
      <BusyOverlay
        isBusy={progress !== undefined}
        message="Filing short videos…"
        detail={progress ? `${progress.value} of ${progress.max}` : undefined}
        progress={progress}
      />
    </div>
  );
}
