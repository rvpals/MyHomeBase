"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/button";
import { CollapsibleCard } from "@/components/collapsible-card";
import { notifyResult } from "@/components/toast-notify";
import { formatBytes } from "@/lib/system-info/format-bytes";
// Pure leaves, not the barrel.
import { libraryPartPathFor, videoFolderFor } from "@/lib/video-library/library-layout";
import { VIDEO_MAX_PARTS, formatDuration } from "@/lib/video-library/schema";
import type { IntakeFile, IntakePartPrefill, Video } from "@/lib/video-library/types";
import { addPartsAction, removePartAction, reorderPartsAction } from "./video-library-actions";

// The Video Library's parts panels (migration 0195): a video may be several video files,
// played in order. Two panels, one per editor mode:
//
// - `NewPartsPanel` — before filing: the picked intake files, reorderable, with where
//   each will land. Order is local until File video sends it.
// - `VideoPartsPanel` — a filed video: reorder (saved at once), remove (deletes the
//   file, after a warning that names it), and add more from the intake folder.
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

/** A filed video's parts: reorder, remove (deleting the file), and add from intake. */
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
  const [isAdding, setIsAdding] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const busy = disabled || isPending;
  const files = video.files;
  const room = VIDEO_MAX_PARTS - files.length;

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
    const ok = window.confirm(
      `Remove part ${file.partNumber} from “${video.title}”?\n\n` +
        `The file ${file.relativePath} (${formatBytes(file.fileSizeBytes)}) is DELETED from the library folder. ` +
        "This cannot be undone.",
    );
    if (ok) run(() => removePartAction(file.id), "Part removed", "remove the part");
  }

  return (
    <CollapsibleCard title={files.length > 1 ? `Parts (${files.length})` : "File"} defaultOpen>
      <div className="flex flex-col gap-2 text-sm">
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
                </span>
              </span>
              {files.length > 1 && (
                <>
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
                  <Button size="sm" variant="danger" disabled={busy} title="Remove this part and delete its file" onClick={() => confirmRemove(index)}>
                    Remove
                  </Button>
                </>
              )}
            </li>
          ))}
        </ol>
        <p className="text-xs text-muted">
          {formatBytes(video.fileSizeBytes)} in all · filed {video.createdAt.slice(0, 16)}
          {files.length > 1 && " · parts play in this order, the next one starting by itself"}
        </p>

        {isAdding ? (
          <div className="flex flex-col gap-2 rounded-md border border-line px-3 py-2">
            <span className="text-xs font-medium uppercase tracking-wide text-muted">Add parts from the intake folder</span>
            {intakeFiles.length === 0 ? (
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
            <p className="text-xs text-muted">Ticked files are added after the last part, in the order ticked.</p>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="primary"
                disabled={busy || picked.length === 0}
                onClick={() =>
                  run(() => addPartsAction(video.id, picked), "Parts added", "add the parts", () => {
                    setPicked([]);
                    setIsAdding(false);
                  })
                }
              >
                {picked.length > 1 ? `Add ${picked.length} parts` : "Add part"}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={busy}
                onClick={() => {
                  setIsAdding(false);
                  setPicked([]);
                }}
              >
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          room > 0 && (
            <Button size="sm" variant="secondary" disabled={busy} className="self-start" onClick={() => setIsAdding(true)}>
              Add parts from intake
            </Button>
          )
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
