"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/button";
import { CollapsibleCard } from "@/components/collapsible-card";
import { FileDropzone } from "@/components/file-dropzone";
import { notifyResult } from "@/components/toast-notify";
import { formatBytes } from "@/lib/system-info/format-bytes";
import { VIDEO_FILE_ACCEPT } from "@/lib/video/formats";
// Pure leaves, not the barrel.
import { libraryPartPathFor, videoFolderFor } from "@/lib/video-library/library-layout";
import { VIDEO_MAX_PARTS, formatDuration } from "@/lib/video-library/schema";
import type { IntakeFile, IntakePartPrefill, Video } from "@/lib/video-library/types";
import { addPartsAction, removePartAction, reorderPartsAction } from "./video-library-actions";
import { INTAKE_UPLOAD_MAX_MB, intakeUploadRefusal, uploadIntakeFile } from "./video-library-intake-upload";

// The Video Library's parts panels (migration 0195): a video may be several video files,
// played in order. Two panels, one per editor mode:
//
// - `NewPartsPanel` — before filing: the picked intake files, reorderable, with where
//   each will land. Order is local until File video sends it.
// - `VideoPartsPanel` — a filed video: reorder (saved at once), remove (deletes the
//   file, after a warning that names it — the only one too, 2026-12-29), and add:
//   uploaded from this device or picked from the intake folder.
//
// Route-local: both know this module's actions and layout rule.
//
// Narrow: the rows wrap their buttons under the name; nothing else changes.

/** `items` with the entry at `index` moved by `delta` (−1 up, +1 down). */
function moved<T>(items: readonly T[], index: number, delta: number): T[] {
  const target = index + delta;
  if (target < 0 || target >= items.length) return [...items];
  const next = [...items];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

function MoveButtons({
  index,
  count,
  disabled,
  label,
  onMove,
}: {
  index: number;
  count: number;
  disabled: boolean;
  label: string;
  onMove: (delta: number) => void;
}) {
  return (
    <span className="flex shrink-0 gap-1">
      <Button size="sm" variant="secondary" disabled={disabled || index === 0} ariaLabel={`Move ${label} up`} title="Move up" onClick={() => onMove(-1)}>
        ↑
      </Button>
      <Button
        size="sm"
        variant="secondary"
        disabled={disabled || index === count - 1}
        ariaLabel={`Move ${label} down`}
        title="Move down"
        onClick={() => onMove(1)}
      >
        ↓
      </Button>
    </span>
  );
}

/**
 * Before filing: the picked intake files as parts, in an order the reader can change —
 * each droppable with ✕ — and below them every OTHER file in the intake folder, ticked
 * to add it as the next part. Nothing moves until File video.
 */
export function NewPartsPanel({
  parts,
  order,
  onOrderChange,
  intakeFiles,
  onAdd,
  onDrop,
  videoCode,
  categories,
  libraryFolder,
  disabled,
}: {
  /** What the headers said about every part read so far (picked, or picked then dropped). */
  parts: IntakePartPrefill[];
  /** The picked parts' file names, in play order. */
  order: string[];
  onOrderChange: (order: string[]) => void;
  /** Every video file at the top of the intake folder. */
  intakeFiles: IntakeFile[];
  /** Tick: add this intake file as the next part. */
  onAdd: (fileName: string) => void;
  /** ✕: drop this part from the filing; the file stays in intake. */
  onDrop: (fileName: string) => void;
  /** The code as typed, so the destinations update as the reader types. */
  videoCode: string;
  /** The categories as chosen — the first decides the folder (none: MISC). */
  categories: string[];
  libraryFolder: string;
  disabled: boolean;
}) {
  const byName = new Map(parts.map((part) => [part.fileName, part]));
  const isMultiPart = order.length > 1;
  const picked = parts.filter((part) => order.includes(part.fileName));
  const totalBytes = picked.reduce((total, part) => total + part.byteSize, 0);
  const problems = picked.filter((part) => part.problems.length > 0);
  const others = intakeFiles.filter((file) => !order.includes(file.fileName));
  const isFull = order.length >= VIDEO_MAX_PARTS;

  return (
    <CollapsibleCard title={isMultiPart ? `Parts (${order.length})` : "File"} defaultOpen>
      <div className="flex flex-col gap-2 text-sm">
        {order.length === 0 && (
          <p className="text-sm text-ink">No file is picked. Tick one below to file it as this video.</p>
        )}
        <ol className="flex flex-col gap-1.5">
          {order.map((fileName, index) => {
            const part = byName.get(fileName);
            const destination =
              libraryFolder === ""
                ? "— no library folder is set"
                : libraryPartPathFor(videoFolderFor(categories, videoCode), videoCode, fileName, index + 1, isMultiPart);
            return (
              <li key={fileName} className="flex flex-wrap items-center gap-2 rounded-md border border-line bg-paper px-3 py-1.5">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="break-all text-ink">
                    {isMultiPart && <span className="mr-1.5 text-muted">{index + 1}.</span>}
                    {fileName}
                  </span>
                  <span className="text-xs text-muted">
                    {part ? `${formatBytes(part.byteSize)} · ${formatDuration(part.durationSeconds)} · ` : ""}→{" "}
                    <code className="break-all">{destination}</code>
                  </span>
                </span>
                {isMultiPart && (
                  <MoveButtons
                    index={index}
                    count={order.length}
                    disabled={disabled}
                    label={fileName}
                    onMove={(delta) => onOrderChange(moved(order, index, delta))}
                  />
                )}
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={disabled}
                  ariaLabel={`Leave ${fileName} out of this video`}
                  title="Leave this file out — it stays in the intake folder"
                  onClick={() => onDrop(fileName)}
                >
                  ✕
                </Button>
              </li>
            );
          })}
        </ol>
        {isMultiPart && <p className="text-xs text-muted">Total {formatBytes(totalBytes)}. Parts play in this order.</p>}

        {others.length > 0 && (
          <div className="flex flex-col gap-1.5 rounded-md border border-line px-3 py-2">
            <span className="text-xs font-medium uppercase tracking-wide text-muted">
              Other files in the intake folder
            </span>
            <ul className="flex max-h-56 flex-col gap-1 overflow-y-auto">
              {others.map((file) => (
                <li key={file.fileName}>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      className="size-4 accent-[var(--brass)]"
                      checked={false}
                      disabled={disabled || isFull}
                      onChange={() => onAdd(file.fileName)}
                    />
                    <span className="min-w-0 flex-1 break-all text-ink">{file.fileName}</span>
                    <span className="shrink-0 text-xs text-muted">{formatBytes(file.byteSize)}</span>
                  </label>
                </li>
              ))}
            </ul>
            <p className="text-xs text-muted">
              {isFull
                ? `A video can have at most ${VIDEO_MAX_PARTS} parts.`
                : "Tick a file to add it as the next part — then move it with ↑ ↓."}
            </p>
          </div>
        )}
        <p className="text-xs text-muted">
          Grouped by the video ID&apos;s prefix and named after it; no ID (or no clear prefix) files to MISC under each
          file&apos;s own name. The location is fixed once filed — changing the ID later does not move the files.
        </p>
        {problems.length > 0 && (
          <p className="text-xs text-ink">
            The length could not be read from {problems.map((part) => part.fileName).join(", ")}. Type the total in if you
            know it.
          </p>
        )}
      </div>
    </CollapsibleCard>
  );
}

/**
 * A filed video's parts: reorder, remove (deleting the file — the last one too, which
 * leaves the video with none until one is added), and add — uploaded from this device
 * or picked from the intake folder.
 */
export function VideoPartsPanel({
  video,
  intakeFiles,
  disabled,
}: {
  video: Video;
  intakeFiles: IntakeFile[];
  disabled: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const [source, setSource] = useState<"upload" | "intake">("upload");
  const [picked, setPicked] = useState<string[]>([]);
  const [upload, setUpload] = useState<{ fileName: string; sent: number; total: number }>();
  const requestRef = useRef<XMLHttpRequest | undefined>(undefined);
  const busy = disabled || isPending || upload !== undefined;
  const files = video.files;
  // The parts the video had when the editor opened (kept across refreshes). Any other part
  // was added during this visit, so Remove puts it back in the intake folder instead of
  // deleting it (Min, 2026-12-29: adding then removing must not destroy the file).
  const [openedWith] = useState(() => new Set(video.files.map((file) => file.id)));
  const isAddedThisVisit = (fileId: number) => !openedWith.has(fileId);
  const room = VIDEO_MAX_PARTS - files.length;

  /**
   * Upload, then add: the file lands in the intake folder (the same route as Intake →
   * Upload) and is filed straight into this video. If the add fails the file stays in
   * intake, and the message says so.
   */
  async function uploadAndAdd(file: File) {
    setError(undefined);
    const refusal = intakeUploadRefusal(file);
    if (refusal) {
      setError(refusal);
      return;
    }
    const outcome = await uploadIntakeFile(
      file,
      (sent, total) => setUpload({ fileName: file.name, sent, total }),
      (request) => (requestRef.current = request),
    );
    requestRef.current = undefined;
    setUpload(undefined);
    if (!outcome.ok) {
      if (!outcome.cancelled) notifyResult({ ok: false, error: outcome.error }, "", "upload the file");
      setError(outcome.error);
      return;
    }
    run(
      async () => {
        const result = await addPartsAction(video.id, [file.name]);
        return result.ok
          ? result
          : { ...result, error: `${result.error ?? "Could not add it."} The upload is in the intake folder as ${file.name}.` };
      },
      files.length === 0 ? "File added" : "Part added",
      "add the uploaded file",
    );
  }
  const percent = upload && upload.total > 0 ? Math.min(100, Math.round((upload.sent / upload.total) * 100)) : 0;

  function run(work: () => Promise<{ ok: boolean; error?: string; message?: string }>, success: string, failure: string, after?: () => void) {
    setError(undefined);
    startTransition(async () => {
      const result = await work();
      notifyResult(result, result.message ?? success, failure);
      if (!result.ok) {
        setError(result.error ?? `Could not ${failure}.`);
        return;
      }
      after?.();
      router.refresh();
    });
  }

  function confirmRemove(index: number) {
    const file = files[index];
    // The same warning shape as deleting a video with its files: what goes, and that it
    // cannot be undone. There is no bin for a single part.
    const isLast = files.length === 1;
    const toIntake = isAddedThisVisit(file.id);
    // Says plainly which of the two happens: only a delete is permanent.
    const ok = window.confirm(
      `Remove ${isLast ? "the file" : `part ${file.partNumber}`} from “${video.title}”?\n\n` +
        (toIntake
          ? `It was added during this edit, so the file goes back to the intake folder as ${file.originalFileName}. Nothing is deleted.`
          : `WARNING: the file ${file.relativePath} (${formatBytes(file.fileSizeBytes)}) is DELETED from the library folder — ` +
            "whether or not you save the video. This cannot be undone.") +
        (isLast ? "\n\nThe video then has no file until you add one below." : ""),
    );
    if (ok) run(() => removePartAction(file.id, toIntake), isLast ? "File removed" : "Part removed", "remove the file");
  }

  return (
    <CollapsibleCard title={files.length > 1 ? `Parts (${files.length})` : "File"} defaultOpen>
      <div className="flex flex-col gap-2 text-sm">
        {files.length === 0 && (
          <p role="alert" className="rounded-md border border-line bg-paper px-3 py-2 text-ink">
            This video has no file. Add one below — upload it from this device, or pick it from the intake folder.
          </p>
        )}
        <ol className="flex flex-col gap-1.5">
          {files.map((file, index) => (
            <li key={file.id} className="flex flex-wrap items-center gap-2 rounded-md border border-line bg-paper px-3 py-1.5">
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="break-all text-ink">
                  {files.length > 1 && <span className="mr-1.5 text-muted">{file.partNumber}.</span>}
                  <code>{file.relativePath}</code>
                </span>
                <span className="text-xs text-muted">
                  {formatBytes(file.fileSizeBytes)} · {formatDuration(file.durationSeconds)} · was {file.originalFileName}
                  {isAddedThisVisit(file.id) && " · added during this edit"}
                </span>
              </span>
              {files.length > 1 && (
                <MoveButtons
                  index={index}
                  count={files.length}
                  disabled={busy}
                  label={`part ${file.partNumber}`}
                  onMove={(delta) =>
                    run(
                      () => reorderPartsAction(video.id, moved(files, index, delta).map((entry) => entry.id)),
                      "Parts reordered",
                      "reorder the parts",
                    )
                  }
                />
              )}
              <Button
                size="sm"
                variant={isAddedThisVisit(file.id) ? "secondary" : "danger"}
                disabled={busy}
                title={
                  isAddedThisVisit(file.id)
                    ? "Remove — added during this edit, so the file goes back to the intake folder"
                    : "Remove and DELETE the file from the library folder"
                }
                onClick={() => confirmRemove(index)}
              >
                Remove
              </Button>
            </li>
          ))}
        </ol>
        <p className="text-xs text-muted">
          {formatBytes(video.fileSizeBytes)} in all · filed {video.createdAt.slice(0, 16)}
          {files.length > 1 && " · parts play in this order, the next one starting by itself"}
        </p>

        {room <= 0 ? (
          <p className="text-xs text-muted">A video can have at most {VIDEO_MAX_PARTS} parts. Remove one to add another.</p>
        ) : (
          <div className="flex flex-col gap-2 rounded-md border border-line px-3 py-2">
            <span className="text-xs font-medium uppercase tracking-wide text-muted">
              {files.length === 0 ? "Add a file" : "Add a part"}
            </span>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Where the file comes from">
              <Button size="sm" variant={source === "upload" ? "primary" : "secondary"} disabled={busy} onClick={() => setSource("upload")}>
                Upload from this device
              </Button>
              <Button size="sm" variant={source === "intake" ? "primary" : "secondary"} disabled={busy} onClick={() => setSource("intake")}>
                From the intake folder{intakeFiles.length > 0 ? ` (${intakeFiles.length})` : ""}
              </Button>
            </div>

            {source === "upload" ? (
              upload ? (
                <div className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="break-all text-ink">{upload.fileName}</span>
                    <span className="tabular-nums text-xs text-muted">
                      {formatBytes(upload.sent)} / {formatBytes(upload.total)} · {percent}%
                    </span>
                  </div>
                  <div
                    role="progressbar"
                    aria-label={`Uploading ${upload.fileName}`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={percent}
                    className="h-2 overflow-hidden rounded-full bg-line"
                  >
                    <div className="h-full rounded-full bg-brass transition-[width]" style={{ width: `${percent}%` }} />
                  </div>
                  <Button size="sm" variant="secondary" className="self-start" onClick={() => requestRef.current?.abort()}>
                    Cancel
                  </Button>
                </div>
              ) : (
                <>
                  <FileDropzone
                    accept={VIDEO_FILE_ACCEPT}
                    disabled={busy}
                    label="Drag a video here, or click to browse"
                    onFile={(file) => void uploadAndAdd(file)}
                  />
                  <p className="text-xs text-muted">
                    Up to {INTAKE_UPLOAD_MAX_MB} MB. It is filed straight into this video
                    {files.length > 0 ? ", after the last part" : ""}. A larger file: copy it into the intake folder, then
                    pick it from there.
                  </p>
                </>
              )
            ) : intakeFiles.length === 0 ? (
              <p className="text-xs text-muted">The intake folder has no video files at its top level.</p>
            ) : (
              <ul className="flex max-h-48 flex-col gap-1 overflow-y-auto">
                {intakeFiles.map((file) => (
                  <li key={file.fileName}>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        className="size-4 accent-[var(--brass)]"
                        checked={picked.includes(file.fileName)}
                        disabled={busy || (!picked.includes(file.fileName) && picked.length >= room)}
                        onChange={(event) =>
                          setPicked((current) =>
                            event.target.checked ? [...current, file.fileName] : current.filter((name) => name !== file.fileName),
                          )
                        }
                      />
                      <span className="break-all text-ink">{file.fileName}</span>
                      <span className="shrink-0 text-xs text-muted">{formatBytes(file.byteSize)}</span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
            {source === "intake" && intakeFiles.length > 0 && (
              <>
                <p className="text-xs text-muted">Ticked files are added after the last part, in the order ticked.</p>
                <Button
                  size="sm"
                  variant="primary"
                  className="self-start"
                  disabled={busy || picked.length === 0}
                  onClick={() =>
                    run(() => addPartsAction(video.id, picked), picked.length > 1 ? "Parts added" : "File added", "add the files", () =>
                      setPicked([]),
                    )
                  }
                >
                  {picked.length > 1 ? `Add ${picked.length} files` : "Add file"}
                </Button>
              </>
            )}
          </div>
        )}

        {error && (
          <p role="alert" className="rounded-md border border-line bg-paper px-3 py-2 text-ink">
            {error}
          </p>
        )}
      </div>
    </CollapsibleCard>
  );
}
