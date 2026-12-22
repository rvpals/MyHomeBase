import Link from "next/link";
import { CollapsibleCard } from "@/components/collapsible-card";
import { formatBytes } from "@/lib/system-info/format-bytes";
import { formatDuration } from "@/lib/video-library/schema";
import type { DuplicateRemoval, ReviewedFile, SameIdGroup } from "@/lib/video-library/review";
import { PAGE_CONTAINER } from "../../page-container";
import { VideoLibraryReviewCleanup } from "./video-library-review-cleanup";
import { VideoLibraryReviewRowActions } from "./video-library-review-row-actions";
import { videoLibraryEditHref } from "./video-library-sections";

// Video Review: the library-wide checks (duplicates, same video ID, missing files), file by file — a video may have several
// parts. Each line links to its video's editor, and carries ▶ (preview this file) and
// ✕ (delete the whole video for good, after a confirm) — see
// video-library-review-row-actions.tsx. A server component; only those buttons are client.
//
// Narrow: the cards stack; each row wraps, the buttons staying together at its end.

function FileLine({
  entry,
  playPath,
  showSize = false,
}: {
  entry: ReviewedFile;
  playPath: string;
  /** Same-ID rows differ in size and length, so each row says its own. */
  showSize?: boolean;
}) {
  const { video, file } = entry;
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-md border border-line bg-paper px-3 py-1.5 text-sm">
      <div className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <Link href={videoLibraryEditHref(video.id)} className="text-ink hover:text-brass">
          {video.title}
          {video.videoCode !== "" && <span className="ml-2 text-xs text-muted">{video.videoCode}</span>}
          {video.files.length > 1 && <span className="ml-2 text-xs text-muted">part {file.partNumber}</span>}
        </Link>
        <span className="flex flex-wrap items-baseline gap-x-2 text-xs text-muted">
          {showSize && (
            <span>
              {formatBytes(file.fileSizeBytes)} · {file.durationSeconds > 0 ? formatDuration(file.durationSeconds) : "length unknown"}
            </span>
          )}
          <code className="break-all">{file.relativePath}</code>
        </span>
      </div>
      <VideoLibraryReviewRowActions
        video={{
          id: video.id,
          title: video.title,
          videoCode: video.videoCode,
          isVr: video.isVr,
          fileSizeBytes: video.fileSizeBytes,
          partCount: video.files.length,
        }}
        playPath={playPath}
        originalFileName={file.originalFileName}
      />
    </li>
  );
}

export function VideoLibraryReviewView({
  duplicateGroups,
  sameIdGroups,
  missingFiles,
  isLibraryConfigured,
  playPaths,
  removals,
}: {
  duplicateGroups: ReviewedFile[][];
  sameIdGroups: SameIdGroup[];
  missingFiles: ReviewedFile[];
  isLibraryConfigured: boolean;
  /** Full server path by file id, for ▶. Holds the duplicate and same-ID rows — a missing file can't play. */
  playPaths: Record<number, string>;
  /** The automatic clean-up's plan: the spare copies it would delete. */
  removals: DuplicateRemoval[];
}) {
  return (
    <div className={PAGE_CONTAINER}>
      <div className="flex flex-col gap-4">
        <VideoLibraryReviewCleanup removals={removals} />
        <CollapsibleCard title={`Possible duplicates (${duplicateGroups.length})`} defaultOpen>
          {duplicateGroups.length === 0 ? (
            <p className="text-sm text-muted">No two files share both a size and a length.</p>
          ) : (
            <div className="flex flex-col gap-3">
              {duplicateGroups.map((group) => (
                <div key={`${group[0].file.fileSizeBytes}:${group[0].file.durationSeconds}`} className="flex flex-col gap-1">
                  <p className="text-xs text-muted">
                    {group.length} files · {formatBytes(group[0].file.fileSizeBytes)} ·{" "}
                    {formatDuration(group[0].file.durationSeconds)}
                  </p>
                  <ul className="flex flex-col gap-1">
                    {group.map((entry) => (
                      <FileLine key={entry.file.id} entry={entry} playPath={playPaths[entry.file.id] ?? ""} />
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </CollapsibleCard>

        <CollapsibleCard title={`Same video ID (${sameIdGroups.length})`} defaultOpen>
          {sameIdGroups.length === 0 ? (
            <p className="text-sm text-muted">No two videos carry the same video ID.</p>
          ) : (
            <div className="flex flex-col gap-3">
              <p className="text-xs text-muted">
                Different videos whose ID — or, for a video with none, the ID in its file name — is the same. The files
                may differ, so the automatic clean-up leaves these to you.
              </p>
              {sameIdGroups.map((group) => (
                <div key={group.videoCode} className="flex flex-col gap-1">
                  <p className="text-xs text-muted">
                    <span className="text-ink">{group.videoCode}</span> · {group.files.length} files
                  </p>
                  <ul className="flex flex-col gap-1">
                    {group.files.map((entry) => (
                      <FileLine key={entry.file.id} entry={entry} playPath={playPaths[entry.file.id] ?? ""} showSize />
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </CollapsibleCard>

        <CollapsibleCard title={`Missing files (${missingFiles.length})`} defaultOpen>
          {!isLibraryConfigured ? (
            <p className="text-sm text-ink">No library folder is set, so the files could not be checked.</p>
          ) : missingFiles.length === 0 ? (
            <p className="text-sm text-muted">Every part&apos;s file is where the library says it is.</p>
          ) : (
            <div className="flex flex-col gap-2">
              <p className="text-xs text-muted">
                These parts point at a file that is not in the library folder — moved or deleted on the NAS. Put the file
                back at the path shown, or remove the part (or the video).
              </p>
              <ul className="flex flex-col gap-1">
                {missingFiles.map((entry) => (
                  <FileLine key={entry.file.id} entry={entry} playPath="" />
                ))}
              </ul>
            </div>
          )}
        </CollapsibleCard>
      </div>
    </div>
  );
}
