"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/button";
import { CollapsibleCard } from "@/components/collapsible-card";
import { Modal } from "@/components/modal";
import { Progress3D } from "@/components/progress-3d";
import { formatBytes } from "@/lib/system-info/format-bytes";
import type { DuplicateRemoval } from "@/lib/video-library/review";
import { cleanUpDuplicateAction, finishDuplicateCleanupAction } from "./video-library-actions";

// Video Review's "Clean up automatically now" (2026-12-17). Route-local. The plan
// (which spare copies go) was worked out on the server; this asks once, then deletes
// them ONE action call at a time so the log card can say "removing <file>..." as each
// goes. The server re-checks every file, so a stale plan only produces a logged refusal.
//
// Narrow: the button goes full width; the log card stacks below and its lines wrap.

interface LogLine {
  fileId: number;
  name: string;
  status: "removing" | "done" | "failed";
  detail?: string;
}

function fileNameOf(relativePath: string): string {
  return relativePath.split("/").pop() ?? relativePath;
}

export function VideoLibraryReviewCleanup({ removals }: { removals: DuplicateRemoval[] }) {
  const router = useRouter();
  const [isConfirming, setIsConfirming] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [log, setLog] = useState<LogLine[]>([]);
  // The run's own count: `removals` shrinks when the page refreshes at the end.
  const [runTotal, setRunTotal] = useState(0);

  const totalBytes = removals.reduce((sum, entry) => sum + entry.fileSizeBytes, 0);
  const finished = log.filter((line) => line.status !== "removing").length;

  async function run() {
    setIsConfirming(false);
    setIsRunning(true);
    setLog([]);
    setRunTotal(removals.length);
    for (const removal of removals) {
      const name = fileNameOf(removal.relativePath);
      setLog((lines) => [...lines, { fileId: removal.fileId, name, status: "removing" }]);
      const result = await cleanUpDuplicateAction(removal.fileId).catch((error: unknown) => ({
        ok: false,
        error: error instanceof Error ? error.message : "Could not reach the server.",
        message: undefined,
      }));
      setLog((lines) =>
        lines.map((line) =>
          line.fileId === removal.fileId
            ? { ...line, status: result.ok ? "done" : "failed", detail: result.ok ? result.message : result.error }
            : line,
        ),
      );
    }
    await finishDuplicateCleanupAction().catch(() => undefined);
    setIsRunning(false);
    router.refresh();
  }

  return (
    <>
      {removals.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Button variant="danger" onClick={() => setIsConfirming(true)} disabled={isRunning} className="max-lg:w-full">
            Clean up automatically now
          </Button>
          <p className="text-xs text-muted">
            Keeps the first-filed copy in each group; skips multi-part videos.
          </p>
        </div>
      )}

      {isConfirming && (
        <Modal
          title="Clean up duplicates?"
          onClose={() => setIsConfirming(false)}
          footer={
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setIsConfirming(false)}>
                Cancel
              </Button>
              <Button variant="danger" onClick={run}>
                Yes, delete
              </Button>
            </div>
          }
        >
          <div className="flex flex-col gap-2 text-sm">
            <p className="text-ink">
              <strong>
                {removals.length} {removals.length === 1 ? "file" : "files"}
              </strong>{" "}
              will be deleted ({formatBytes(totalBytes)}). Are you sure?
            </p>
            <p className="text-xs text-muted">
              Each one is removed for good — its entry, its file and its screenshots — keeping the copy filed first.
              This cannot be undone.
            </p>
          </div>
        </Modal>
      )}

      {log.length > 0 && (
        <CollapsibleCard title="Clean-up log" defaultOpen>
          <div className="flex flex-col gap-2">
            <Progress3D
              value={finished}
              max={runTotal}
              showValue
              formatValue={(value, max) => `${value} of ${max}`}
              ariaLabel="Clean-up progress"
            />
            <ul className="flex flex-col gap-0.5 font-mono text-xs">
              {log.map((line) => (
                <li key={line.fileId} className="break-all">
                  <span className="text-ink">removing {line.name}...</span>{" "}
                  {line.status === "done" && <span className="text-muted">{line.detail ?? "removed"}</span>}
                  {line.status === "failed" && <span className="text-ink">failed: {line.detail}</span>}
                </li>
              ))}
            </ul>
            {!isRunning && (
              <p className="text-xs text-muted">
                Finished: {log.filter((line) => line.status === "done").length} removed,{" "}
                {log.filter((line) => line.status === "failed").length} failed.
              </p>
            )}
          </div>
        </CollapsibleCard>
      )}
    </>
  );
}
