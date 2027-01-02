"use client";

import { useState } from "react";
import { BusyOverlay } from "@/components/busy-overlay";
import { Button } from "@/components/button";
import { PopUpVideoPlayer } from "@/components/pop-up-video-player";
import { ServerFileBrowser } from "@/components/server-file-browser";
import { notifySuccess, notifyWarning } from "@/components/toast-notify";
import { formatBytes } from "@/lib/system-info/format-bytes";
// Pure leaves, not the barrel — see the note in video-library-main-view.tsx.
import type { VideoTaxonomyCombo } from "@/lib/video-library/combos";
import { SHORT_VIDEO_BATCH_CHUNK, SHORT_VIDEO_CATEGORY } from "@/lib/video-library/short-videos";
import type { IntakeBrowseFile, VideoTaxonomyItem } from "@/lib/video-library/types";
import { joinVideoPath } from "@/lib/video/roots";
import { browseIntakeFilesAction, fileShortVideosAction } from "./video-library-actions";
import { VideoLibraryIntakeBatchTaxonomy } from "./video-library-intake-batch-taxonomy";
import { VideoLibraryIntakeInstructions } from "./video-library-intake-instructions";
import { videoLibrarySectionHref } from "./video-library-sections";

// Video Library → Intake → "Short videos (several at once)" (Min, 2026-12-11).
//
// Browse inside the intake folder, tick any number of video files (Tick all shown helps),
// set the batch's category (Short Video already chosen) and tags, and File them: each
// file becomes its own video, titled by its file name, with no ID and no thumbnail
// (`fileShortVideos`). The selection goes up in chunks so the bar counts real work; the
// filed files then leave the browser's list, ready for the next group.
//
// Each row's ▶ previews that file in a small `PopUpVideoPlayer` (Min, 2027-01-01),
// streamed from the intake folder; Configuration's "Autoplay when preview video file"
// decides whether it starts on its own.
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
  intakeFolder,
  previewAutoplay,
  isLibraryConfigured,
  categories,
  tags,
  combos,
}: {
  /** The intake folder's full server path — what a preview streams from. */
  intakeFolder: string;
  /** "Autoplay when preview video file". */
  previewAutoplay: boolean;
  isLibraryConfigured: boolean;
  categories: VideoTaxonomyItem[];
  tags: VideoTaxonomyItem[];
  combos: VideoTaxonomyCombo[];
}) {
  const [folder, setFolder] = useState("");
  const [picked, setPicked] = useState<IntakeBrowseFile[]>([]);
  const [chosenCategories, setChosenCategories] = useState<string[]>([SHORT_VIDEO_CATEGORY]);
  const [chosenTags, setChosenTags] = useState<string[]>([]);
  const [progress, setProgress] = useState<{ value: number; max: number }>();
  const [lastRun, setLastRun] = useState<{ filed: number; failures: Failure[]; error?: string }>();
  const [reloadKey, setReloadKey] = useState(0);
  /** The file being previewed, as a full server path. */
  const [previewFile, setPreviewFile] = useState<string>();

  const canFile = isLibraryConfigured && picked.length > 0 && progress === undefined;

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
        renderAction={(file, path) => (
          <button
            type="button"
            onClick={() => setPreviewFile(joinVideoPath(intakeFolder, path === "" ? file.fileName : `${path}/${file.fileName}`))}
            aria-label={`Preview ${file.fileName}`}
            title="Preview"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-brass-dark transition-colors hover:bg-brass-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass max-lg:h-10 max-lg:w-10"
          >
            <svg viewBox="0 0 24 24" fill="currentColor" className="h-3.5 w-3.5 max-lg:h-4 max-lg:w-4" aria-hidden="true">
              <path d="M7 5v14l12-7L7 5z" />
            </svg>
          </button>
        )}
      />

      {previewFile && (
        <PopUpVideoPlayer file={previewFile} size="small" autoPlay={previewAutoplay} onClose={() => setPreviewFile(undefined)} />
      )}

      <div className="flex flex-col gap-3 rounded-md border border-line bg-paper px-3 py-3 text-sm">
        <p className="text-ink">
          {picked.length === 0
            ? "Tick the files to file. Each becomes its own video, titled by its file name."
            : `${picked.length} file${picked.length === 1 ? "" : "s"} ticked — each becomes its own video, titled by its file name.`}
        </p>
        <VideoLibraryIntakeBatchTaxonomy
          categories={categories}
          tags={tags}
          combos={combos}
          chosenCategories={chosenCategories}
          onCategoriesChange={setChosenCategories}
          chosenTags={chosenTags}
          onTagsChange={setChosenTags}
          noun="ticked file"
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

      <BusyOverlay
        isBusy={progress !== undefined}
        message="Filing short videos…"
        detail={progress ? `${progress.value} of ${progress.max}` : undefined}
        progress={progress}
      />
    </div>
  );
}
