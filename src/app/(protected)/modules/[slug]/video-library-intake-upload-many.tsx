"use client";

import { useRef, useState } from "react";
import { BusyOverlay } from "@/components/busy-overlay";
import { Button } from "@/components/button";
import { MultiFileDropzone } from "@/components/multi-file-dropzone";
import { notifySuccess, notifyWarning } from "@/components/toast-notify";
import { formatBytes } from "@/lib/system-info/format-bytes";
import { VIDEO_FILE_ACCEPT } from "@/lib/video/formats";
// Pure leaves, not the barrel — see the note in video-library-main-view.tsx.
import type { VideoTaxonomyCombo } from "@/lib/video-library/combos";
import { SHORT_VIDEO_BATCH_CHUNK, SHORT_VIDEO_CATEGORY } from "@/lib/video-library/short-videos";
import type { VideoTaxonomyItem } from "@/lib/video-library/types";
import { discardIntakeUploadsAction, fileShortVideosAction } from "./video-library-actions";
import { VideoLibraryIntakeBatchTaxonomy } from "./video-library-intake-batch-taxonomy";
import { VideoLibraryIntakeInstructions } from "./video-library-intake-instructions";
import { INTAKE_UPLOAD_MAX_MB, intakeUploadRefusal, uploadIntakeFile } from "./video-library-intake-upload";
import { videoLibrarySectionHref } from "./video-library-sections";

// Video Library → Intake → "Upload several files" (Min, 2026-12-29).
//
// Two steps. (1) Choose videos on this device and Upload: they go one at a time into the
// top of the intake folder, through the same route as "Upload a file". Cancel stops once
// the file in flight has finished. (2) Look over what arrived, set the batch's category
// (Short Video already chosen) and tags, and File: each upload becomes its own video,
// titled by its file name, exactly as "Short videos (several at once)" files them
// (`fileShortVideos`). An upload that fails to file is DELETED from the intake folder
// (Min's call), as is one removed from the list with ×.
//
// The uploaded list lives in this tab only: leave before filing and the files simply wait
// in the intake folder, where "Short videos" can file them.
//
// Route-local: it knows this module's actions and hrefs.
//
// Narrow: the dropzone opens the phone's picker (several files allowed); the pickers
// stack; the buttons go full width.

interface Uploaded {
  fileName: string;
  byteSize: number;
}

interface Failure {
  fileName: string;
  error: string;
}

interface UploadProgress {
  index: number;
  count: number;
  fileName: string;
  sent: number;
  total: number;
}

export function VideoLibraryIntakeUploadMany({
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
  const [pending, setPending] = useState<File[]>([]);
  const [uploaded, setUploaded] = useState<Uploaded[]>([]);
  const [uploadFailures, setUploadFailures] = useState<Failure[]>([]);
  const [uploadProgress, setUploadProgress] = useState<UploadProgress>();
  const [isCancelling, setIsCancelling] = useState(false);
  const cancelRef = useRef(false);

  const [chosenCategories, setChosenCategories] = useState<string[]>([SHORT_VIDEO_CATEGORY]);
  const [chosenTags, setChosenTags] = useState<string[]>([]);
  const [fileProgress, setFileProgress] = useState<{ value: number; max: number }>();
  const [lastRun, setLastRun] = useState<{
    filed: number;
    failures: Failure[];
    /** Failed files that could not be deleted either — still in the intake folder. */
    notDeleted: string[];
    error?: string;
  }>();

  const isBusy = uploadProgress !== undefined || fileProgress !== undefined;

  async function uploadAll() {
    const queue = [...pending];
    cancelRef.current = false;
    setIsCancelling(false);
    setUploadFailures([]);
    setLastRun(undefined);
    const failures: Failure[] = [];
    let sentCount = 0;
    for (let index = 0; index < queue.length; index += 1) {
      if (cancelRef.current) break;
      const file = queue[index];
      const refusal = intakeUploadRefusal(file);
      const outcome = refusal
        ? { ok: false, error: refusal }
        : await uploadIntakeFile(file, (sent, total) =>
            setUploadProgress({ index, count: queue.length, fileName: file.name, sent, total }),
          );
      if (outcome.ok) {
        sentCount += 1;
        setUploaded((list) => [...list, { fileName: file.name, byteSize: file.size }]);
      } else {
        failures.push({ fileName: file.name, error: outcome.error ?? "The upload failed." });
      }
      // Settled either way: it leaves the "to upload" list. A cancel keeps the rest there.
      setPending((list) => list.filter((candidate) => candidate !== file));
    }
    setUploadProgress(undefined);
    setIsCancelling(false);
    setUploadFailures(failures);
    if (sentCount > 0 && failures.length === 0)
      notifySuccess(`Uploaded ${sentCount} file${sentCount === 1 ? "" : "s"} — now pick the category and tags`);
    else if (failures.length > 0) notifyWarning(`Uploaded ${sentCount}, ${failures.length} not uploaded`);
  }

  function cancelUpload() {
    cancelRef.current = true;
    setIsCancelling(true);
  }

  /** × on an uploaded row: deletes that file from the intake folder, for good. */
  async function removeUploaded(fileName: string) {
    if (!window.confirm(`Delete “${fileName}” from the intake folder? It is not filed, and this cannot be undone.`)) return;
    const response = await discardIntakeUploadsAction({ fileNames: [fileName] });
    const failure = response.result?.failed[0];
    if (!response.ok || failure) {
      notifyWarning(`Could not delete “${fileName}”: ${failure?.error ?? response.error ?? "unknown error"}`);
      return;
    }
    setUploaded((list) => list.filter((item) => item.fileName !== fileName));
  }

  async function fileAll() {
    const names = uploaded.map((item) => item.fileName);
    let filed = 0;
    const failures: Failure[] = [];
    let error: string | undefined;
    const settled = new Set<string>();
    setLastRun(undefined);
    setFileProgress({ value: 0, max: names.length });
    for (let start = 0; start < names.length; start += SHORT_VIDEO_BATCH_CHUNK) {
      const chunk = names.slice(start, start + SHORT_VIDEO_BATCH_CHUNK);
      const response = await fileShortVideosAction({
        pickFolder: "",
        intakeFileNames: chunk,
        categories: chosenCategories,
        tags: chosenTags,
      });
      if (!response.ok || !response.result) {
        // The request as a whole was refused (no access, no library folder…): stop, and
        // keep every unfiled upload on the list — nothing is deleted for a refusal.
        error = response.error ?? "Could not file those videos.";
        break;
      }
      filed += response.result.filed.length;
      failures.push(...response.result.failed);
      for (const name of chunk) settled.add(name);
      setFileProgress({ value: Math.min(start + chunk.length, names.length), max: names.length });
    }

    // Min, 2026-12-29: an upload that fails to file is deleted, not left in the intake folder.
    let notDeleted: string[] = [];
    if (failures.length > 0) {
      const response = await discardIntakeUploadsAction({ fileNames: failures.map((failure) => failure.fileName) });
      notDeleted = response.ok && response.result
        ? response.result.failed.map((failure) => failure.fileName)
        : failures.map((failure) => failure.fileName);
    }

    setFileProgress(undefined);
    // Filed and deleted ones leave the list; anything not reached (a refusal) stays.
    setUploaded((list) => list.filter((item) => !settled.has(item.fileName)));
    setLastRun({ filed, failures, notDeleted, error });
    if (filed > 0 && failures.length === 0 && !error) notifySuccess(`Filed ${filed} video${filed === 1 ? "" : "s"}`);
    else if (filed > 0 || failures.length > 0) notifyWarning(`Filed ${filed}, ${failures.length} not filed`);
  }

  const percent =
    uploadProgress && uploadProgress.total > 0
      ? Math.min(100, Math.round((uploadProgress.sent / uploadProgress.total) * 100))
      : 0;

  return (
    <div className="flex flex-col gap-3">
      <VideoLibraryIntakeInstructions source="upload-many" />

      {/* Step 1: choose and upload. */}
      <div className="flex flex-col gap-3 rounded-md border border-line bg-paper px-3 py-3 text-sm">
        <p className="font-medium text-ink">1. Upload</p>
        <MultiFileDropzone
          files={pending}
          onFilesChange={setPending}
          accept={VIDEO_FILE_ACCEPT}
          label="Drag videos here, or click to choose several"
          disabled={isBusy}
        />
        <div className="flex flex-wrap items-center gap-2 max-lg:[&>*]:w-full">
          <Button variant="primary" disabled={pending.length === 0 || isBusy} onClick={() => void uploadAll()}>
            {pending.length > 1 ? `Upload ${pending.length} files` : "Upload"}
          </Button>
        </div>
        <p className="text-xs text-muted">
          Each file up to {INTAKE_UPLOAD_MAX_MB}MB; larger files go into the NAS intake folder directly. A name already in
          the intake folder is refused — rename it and add it again.
        </p>
        {uploadFailures.length > 0 && (
          <div role="alert" className="flex flex-col gap-1">
            <p className="text-ink">Not uploaded:</p>
            <ul className="flex flex-col gap-0.5">
              {uploadFailures.map((failure) => (
                <li key={failure.fileName} className="break-all text-muted">
                  <span className="text-ink">{failure.fileName}</span> — {failure.error}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Step 2: look over, set category and tags, file. */}
      <div className="flex flex-col gap-3 rounded-md border border-line bg-paper px-3 py-3 text-sm">
        <p className="font-medium text-ink">2. File</p>
        {uploaded.length === 0 ? (
          <p className="text-muted">Uploaded files appear here, waiting to be filed.</p>
        ) : (
          <>
            <p className="text-ink">
              {uploaded.length} uploaded file{uploaded.length === 1 ? "" : "s"} in the intake folder — each becomes its
              own video, titled by its file name.
            </p>
            <ul className="flex flex-col divide-y divide-line rounded-md border border-line">
              {uploaded.map((item) => (
                <li key={item.fileName} className="flex items-center gap-2 px-3 py-1.5 max-lg:py-2.5">
                  <span className="min-w-0 flex-1 break-all text-ink">{item.fileName}</span>
                  <span className="shrink-0 tabular-nums text-xs text-muted">{formatBytes(item.byteSize)}</span>
                  <Button
                    size="sm"
                    variant="secondary"
                    ariaLabel={`Delete ${item.fileName} from the intake folder`}
                    title="Delete from the intake folder"
                    disabled={isBusy}
                    onClick={() => void removeUploaded(item.fileName)}
                  >
                    ×
                  </Button>
                </li>
              ))}
            </ul>
          </>
        )}
        <VideoLibraryIntakeBatchTaxonomy
          categories={categories}
          tags={tags}
          combos={combos}
          chosenCategories={chosenCategories}
          onCategoriesChange={setChosenCategories}
          chosenTags={chosenTags}
          onTagsChange={setChosenTags}
          noun="uploaded file"
        />
        <div className="flex flex-wrap items-center gap-2 max-lg:[&>*]:w-full">
          <Button
            variant="primary"
            disabled={!isLibraryConfigured || uploaded.length === 0 || isBusy}
            onClick={() => void fileAll()}
          >
            {uploaded.length > 1 ? `File ${uploaded.length} videos` : "File it"}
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
              Stopped: {lastRun.error} The files not reached are still listed above.
            </p>
          )}
          {lastRun.failures.length > 0 && (
            <div className="flex flex-col gap-1">
              <p className="text-ink">Not filed — deleted from the intake folder:</p>
              <ul className="flex flex-col gap-0.5">
                {lastRun.failures.map((failure) => (
                  <li key={failure.fileName} className="break-all text-muted">
                    <span className="text-ink">{failure.fileName}</span> — {failure.error}
                    {lastRun.notDeleted.includes(failure.fileName) && (
                      <span className="text-ink"> (could not be deleted either — it is still in the intake folder)</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <BusyOverlay
        isBusy={uploadProgress !== undefined}
        message={isCancelling ? "Finishing this file, then stopping…" : "Uploading…"}
        detail={
          uploadProgress
            ? `${uploadProgress.index + 1} of ${uploadProgress.count}: ${uploadProgress.fileName} — ${formatBytes(uploadProgress.sent)} / ${formatBytes(uploadProgress.total)} · ${percent}%`
            : undefined
        }
        progress={uploadProgress ? { value: uploadProgress.sent, max: Math.max(1, uploadProgress.total) } : undefined}
      >
        <Button size="sm" variant="secondary" disabled={isCancelling} onClick={cancelUpload}>
          {isCancelling ? "Cancelling…" : "Cancel after this file"}
        </Button>
      </BusyOverlay>
      <BusyOverlay
        isBusy={fileProgress !== undefined}
        message="Filing videos…"
        detail={fileProgress ? `${fileProgress.value} of ${fileProgress.max}` : undefined}
        progress={fileProgress}
      />
    </div>
  );
}
