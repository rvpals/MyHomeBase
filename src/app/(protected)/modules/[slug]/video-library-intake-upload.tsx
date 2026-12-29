"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/button";
import { FileDropzone } from "@/components/file-dropzone";
import { notifyResult } from "@/components/toast-notify";
import { formatBytes } from "@/lib/system-info/format-bytes";
import { isVideoFileName, VIDEO_EXTENSIONS_TEXT, VIDEO_FILE_ACCEPT } from "@/lib/video/formats";
import { VIDEO_INTAKE_MAX_UPLOAD_BYTES } from "@/lib/video-library/schema";

// Video Library → Intake → "Upload a file": one video (.mp4, .m4v, .mov, .mkv, .webm, .avi) from this device into the NAS
// intake folder; the Intake view then opens the New Video form for it.
//
// XMLHttpRequest, not fetch: fetch still reports no UPLOAD progress, and a 500 MB file
// over Wi-Fi needs a bar. The raw file is the body (no multipart) so the route can
// stream it; the name and size ride in headers. The 500 MB cap is checked here first,
// so an oversized file is refused without sending a byte — the route enforces it again.
//
// Narrow: the same panel, full width; the dropzone's click opens the phone's picker.

const UPLOAD_URL = "/api/video-library/intake/upload";

export const INTAKE_UPLOAD_MAX_MB = Math.round(VIDEO_INTAKE_MAX_UPLOAD_BYTES / (1024 * 1024));
const MAX_MB = INTAKE_UPLOAD_MAX_MB;

/** Why a file can't be sent at all — checked before a byte goes out. `undefined` = fine. */
export function intakeUploadRefusal(file: File): string | undefined {
  if (!isVideoFileName(file.name)) return `Only ${VIDEO_EXTENSIONS_TEXT} files can be uploaded.`;
  if (file.size > VIDEO_INTAKE_MAX_UPLOAD_BYTES) {
    return `“${file.name}” is ${formatBytes(file.size)} — over the ${MAX_MB} MB limit. Copy it into the NAS intake folder instead.`;
  }
  return undefined;
}

/**
 * Sends one file to the intake-upload route. Resolves `{ ok }` or `{ ok: false, error }`,
 * never rejects. `onStart` hands back the request so the caller can abort it; an abort
 * resolves with `cancelled: true`. Shared by "Upload a file" and "Upload several files".
 */
export function uploadIntakeFile(
  file: File,
  onProgress: (sent: number, total: number) => void,
  onStart?: (request: XMLHttpRequest) => void,
): Promise<{ ok: boolean; error?: string; cancelled?: boolean }> {
  return new Promise((resolve) => {
    const request = new XMLHttpRequest();
    request.open("POST", UPLOAD_URL);
    request.setRequestHeader("content-type", "application/octet-stream");
    request.setRequestHeader("x-upload-filename", encodeURIComponent(file.name));
    request.setRequestHeader("x-upload-size", String(file.size));
    request.upload.onprogress = (event) => onProgress(event.loaded, event.lengthComputable ? event.total : file.size);
    request.onload = () => {
      let body: { ok?: boolean; error?: string } = {};
      try {
        body = JSON.parse(request.responseText) as typeof body;
      } catch {
        // A non-JSON answer is something in front of the app (a NAS proxy's own 413 page).
      }
      if (request.status >= 200 && request.status < 300 && body.ok) resolve({ ok: true });
      else if (request.status === 413 && !body.error)
        resolve({ ok: false, error: "Something in front of the app refused a file this size. See the note below." });
      else resolve({ ok: false, error: body.error ?? `The upload failed (HTTP ${request.status}).` });
    };
    request.onerror = () => resolve({ ok: false, error: "The upload was cut off. Check the connection and try again." });
    request.onabort = () => resolve({ ok: false, error: "Upload cancelled.", cancelled: true });
    onStart?.(request);
    onProgress(0, file.size);
    request.send(file);
  });
}

export function VideoLibraryIntakeUpload({ onUploaded }: { onUploaded: (fileName: string) => void }) {
  const [progress, setProgress] = useState<{ fileName: string; sent: number; total: number }>();
  const [error, setError] = useState<string>();
  const requestRef = useRef<XMLHttpRequest | undefined>(undefined);

  async function upload(file: File) {
    setError(undefined);
    const refusal = intakeUploadRefusal(file);
    if (refusal) {
      setError(refusal);
      return;
    }
    const outcome = await uploadIntakeFile(
      file,
      (sent, total) => setProgress({ fileName: file.name, sent, total }),
      (request) => (requestRef.current = request),
    );
    requestRef.current = undefined;
    setProgress(undefined);
    notifyResult({ ok: outcome.ok, error: outcome.error }, "Uploaded to the intake folder", "upload the file");
    if (outcome.ok) onUploaded(file.name);
    else setError(outcome.error);
  }

  const percent = progress && progress.total > 0 ? Math.min(100, Math.round((progress.sent / progress.total) * 100)) : 0;

  return (
    <div className="flex flex-col gap-3">
      {progress ? (
        <div className="flex flex-col gap-2 rounded-xl border border-line bg-paper px-4 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="break-all text-ink">{progress.fileName}</span>
            <span className="tabular-nums text-muted">
              {formatBytes(progress.sent)} / {formatBytes(progress.total)} · {percent}%
            </span>
          </div>
          <div
            role="progressbar"
            aria-label={`Uploading ${progress.fileName}`}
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
        <FileDropzone accept={VIDEO_FILE_ACCEPT} label="Drag a video here, or click to browse" onFile={(file) => void upload(file)} />
      )}

      <ul className="flex flex-col gap-1 text-xs text-muted">
        <li>Upload file does not exceed {MAX_MB}MB. Larger files go into the NAS intake folder directly.</li>
        <li>
          Warning: if the NAS serves the app through a reverse proxy (Synology&apos;s, for example), the proxy may have
          its own upload size limit below {MAX_MB}MB. If a large upload fails on the NAS but works elsewhere, raise
          that limit or copy the file into the intake folder instead.
        </li>
      </ul>

      {error && (
        <p role="alert" className="rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink">
          {error}
        </p>
      )}
    </div>
  );
}
