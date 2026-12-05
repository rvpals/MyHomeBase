"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BusyOverlay } from "@/components/busy-overlay";
import { Button } from "@/components/button";
import { CollapsibleCard } from "@/components/collapsible-card";
import { FileDropzone } from "@/components/file-dropzone";
import { notifyResult, notifySuccess, notifyWarning } from "@/components/toast-notify";
import { TokenPicker } from "@/components/token-picker";
import { IMAGE_UPLOAD_MIME_TYPES, type ImageUploadInput } from "@/lib/shared/image-upload";
import { formatBytes } from "@/lib/system-info/format-bytes";
import { videoStreamUrl } from "@/lib/video/stream";
// Pure leaves, not the barrel — see the note in video-library-main-view.tsx.
import { libraryPathFor } from "@/lib/video-library/library-layout";
import { applyVideoPrefillTemplate, type VideoPrefillTemplate } from "@/lib/video-library/prefill";
import {
  VIDEO_LANGUAGES,
  VIDEO_LANGUAGE_LABELS,
  VIDEO_MAX_SCREENSHOTS,
  formatDuration,
  parseDuration,
  type VideoLanguage,
} from "@/lib/video-library/schema";
import type { IntakePrefill, Video, VideoScreenshot, VideoTaxonomyItem } from "@/lib/video-library/types";
import { PAGE_CONTAINER } from "../../page-container";
import {
  addScreenshotAction,
  clearThumbnailAction,
  fileVideoAction,
  removeScreenshotAction,
  setThumbnailAction,
  updateVideoAction,
  type ActionResult,
} from "./video-library-actions";
import { videoLibraryEditHref, videoLibrarySectionHref } from "./video-library-sections";

// The Video Library's form, in two modes:
//
// - **New** (`new?file=<intake name>`): files one intake .mp4. Starts from what the
//   server could work out (length from the header; code, title and VR from the name),
//   shows where the file will land, and takes the thumbnail and up to three
//   screenshots (uploaded, or grabbed from the intake file). Those are held in the
//   browser: on save the file is moved and the entry written first, then the pictures
//   are saved to it — they need an entry to hang from — and Edit opens.
// - **Edit** (`edit?edit=<id>`): the same fields, plus the thumbnail, up to three
//   screenshots, and a frame grabber that turns the paused frame into either.
//
// Narrow: the two columns stack (`max-lg:grid-cols-1`); nothing else changes.

const INPUT_CLASS =
  "rounded-md border border-line bg-paper px-3 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass";
const LABEL_CLASS = "text-xs font-medium uppercase tracking-wide text-muted";

/**
 * The longest edge a grabbed frame is drawn at before it is encoded. The server shrinks
 * it again (640 / 1280); this only keeps an 8K VR frame from becoming a 10 MB upload.
 */
const FRAME_GRAB_MAX_EDGE = 1920;

/**
 * The paused frame of a `<video>`, drawn no larger than FRAME_GRAB_MAX_EDGE and encoded
 * as JPEG — or the reason it could not be. Works because the stream route is this site's
 * own, so the canvas is not tainted by a cross-origin source.
 */
function grabVideoFrame(element: HTMLVideoElement | null): ImageUploadInput | { error: string } {
  if (!element || element.videoWidth === 0) return { error: "Play the video to the frame you want first." };
  const scale = Math.min(1, FRAME_GRAB_MAX_EDGE / Math.max(element.videoWidth, element.videoHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(element.videoWidth * scale);
  canvas.height = Math.round(element.videoHeight * scale);
  const context = canvas.getContext("2d");
  if (!context) return { error: "This browser cannot capture a frame." };
  context.drawImage(element, 0, 0, canvas.width, canvas.height);
  const dataUrl = canvas.toDataURL("image/jpeg", 0.9);
  return { mimeType: "image/jpeg", base64Data: dataUrl.slice(dataUrl.indexOf(",") + 1) };
}

/** A picture held in the browser until the video is filed, as a data URL for its preview. */
function previewUrlOf(image: ImageUploadInput): string {
  return `data:${image.mimeType};base64,${image.base64Data}`;
}

/** Reads a File as bare base64 (no data-URL prefix), which the actions want. */
function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      resolve(result.slice(result.indexOf(",") + 1));
    };
    reader.onerror = () => reject(reader.error ?? new Error("Failed to read the image."));
    reader.readAsDataURL(file);
  });
}

export function VideoLibraryEditorView({
  prefill,
  prefillTemplates = [],
  video,
  screenshots = [],
  playPath,
  libraryFolder,
  categories,
  tags,
}: {
  /** New mode: what the server worked out about the intake file. */
  prefill?: IntakePrefill;
  /** New mode: the enabled prefill templates, for the picker at the top. */
  prefillTemplates?: VideoPrefillTemplate[];
  /** Edit mode: the filed video. */
  video?: Video;
  screenshots?: VideoScreenshot[];
  /**
   * The file's full server path, for the frame grabber: the library file on Edit, the
   * intake file on New. `""` when unplayable.
   */
  playPath?: string;
  libraryFolder: string;
  categories: VideoTaxonomyItem[];
  tags: VideoTaxonomyItem[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const isEditing = video !== undefined;

  const [videoCode, setVideoCode] = useState(video?.videoCode ?? prefill?.videoCode ?? "");
  const [title, setTitle] = useState(video?.title ?? prefill?.title ?? "");
  const [description, setDescription] = useState(video?.description ?? "");
  const [durationText, setDurationText] = useState(
    formatDuration(video?.durationSeconds ?? prefill?.durationSeconds ?? 0).replace("—", ""),
  );
  const [isVr, setIsVr] = useState(video?.isVr ?? prefill?.isVr ?? false);
  const [language, setLanguage] = useState<VideoLanguage>(video?.language ?? "japanese");
  const [hasCaptions, setHasCaptions] = useState(video?.hasCaptions ?? false);
  const [chosenCategories, setChosenCategories] = useState<string[]>(video?.categories ?? []);
  const [chosenTags, setChosenTags] = useState<string[]>(video?.tags ?? []);
  const [error, setError] = useState<string>();
  const [busyMessage, setBusyMessage] = useState<string>();

  const [templateId, setTemplateId] = useState("");
  // New mode: pictures chosen before the video exists, saved right after it is filed.
  const [pendingThumbnail, setPendingThumbnail] = useState<ImageUploadInput>();
  const [pendingScreenshots, setPendingScreenshots] = useState<ImageUploadInput[]>([]);

  const durationSeconds = parseDuration(durationText);
  const trimmedCode = videoCode.trim().toUpperCase();

  /** Applies a template by the library's own rule: fill blanks, set language and flags. */
  function applyTemplate(id: string) {
    setTemplateId(id);
    const template = prefillTemplates.find((entry) => String(entry.id) === id);
    if (!template) return;
    const next = applyVideoPrefillTemplate(template, {
      description,
      categories: chosenCategories,
      tags: chosenTags,
      language,
      isVr,
      hasCaptions,
    });
    setDescription(next.description);
    setChosenCategories(next.categories);
    setChosenTags(next.tags);
    setLanguage(next.language);
    setIsVr(next.isVr);
    setHasCaptions(next.hasCaptions);
  }

  function save() {
    if (durationSeconds === undefined) {
      setError("Type the length as 1:30:05, 90:05 or a number of seconds.");
      return;
    }
    setError(undefined);
    const fields = {
      videoCode: trimmedCode,
      title,
      description,
      durationSeconds,
      isVr,
      language,
      hasCaptions,
      categories: chosenCategories,
      tags: chosenTags,
    };
    startTransition(async () => {
      if (video) {
        const result = await updateVideoAction({ id: video.id, ...fields });
        notifyResult(result, "Video saved", "save the video");
        if (!result.ok) {
          setError(result.error ?? "Could not save that video.");
          return;
        }
        router.refresh();
        return;
      }
      if (!prefill) return;
      // Moving a multi-GB file is a rename on one volume — instant — but a copy across
      // volumes is not, so the overlay says what is happening rather than freezing.
      setBusyMessage("Moving the file into the library…");
      const result = await fileVideoAction({ intakeFileName: prefill.fileName, ...fields });
      if (!result.ok || result.id === undefined) {
        setBusyMessage(undefined);
        notifyResult(result, "Video filed", "file the video");
        setError(result.error ?? "Could not file that video.");
        return;
      }
      const newId = result.id;
      // The pictures go after the entry exists, one action each. A refused picture does
      // not undo the filing: the video is in, and Edit (where this lands) can take it again.
      const failed: string[] = [];
      if (pendingThumbnail) {
        setBusyMessage("Saving the thumbnail…");
        const saved = await setThumbnailAction(newId, pendingThumbnail);
        if (!saved.ok) failed.push(`thumbnail (${saved.error ?? "refused"})`);
      }
      for (const [index, shot] of pendingScreenshots.entries()) {
        setBusyMessage(`Saving screenshot ${index + 1} of ${pendingScreenshots.length}…`);
        const saved = await addScreenshotAction(newId, shot);
        if (!saved.ok) failed.push(`screenshot ${index + 1} (${saved.error ?? "refused"})`);
      }
      setBusyMessage(undefined);
      if (failed.length === 0) notifySuccess("Video filed");
      else notifyWarning(`Video filed, but these pictures were not saved — add them again here: ${failed.join("; ")}`);
      router.push(videoLibraryEditHref(newId));
    });
  }

  return (
    <div className={PAGE_CONTAINER}>
      <div className="grid grid-cols-2 gap-6 max-lg:grid-cols-1">
        <div className="flex flex-col gap-4">
          {/* Only when filing, and only when there is something to pick — the Templates
              screen is where they are made. */}
          {!isEditing && prefillTemplates.length > 0 && (
            <label className="flex flex-col gap-1">
              <span className={LABEL_CLASS}>Prefill template</span>
              <select className={INPUT_CLASS} value={templateId} onChange={(event) => applyTemplate(event.target.value)}>
                <option value="">Start from blank</option>
                {prefillTemplates.map((template) => (
                  <option key={template.id} value={String(template.id)}>
                    {template.name}
                  </option>
                ))}
              </select>
              <span className="text-xs text-muted">
                Fills an empty description, categories and tags without replacing what you typed, and sets the language
                and the VR and captions flags.
              </span>
            </label>
          )}

          <div className="grid grid-cols-2 gap-3 max-lg:grid-cols-1">
            <label className="flex flex-col gap-1">
              <span className={LABEL_CLASS}>Video ID</span>
              <input
                className={INPUT_CLASS}
                value={videoCode}
                placeholder="3DVR-344 (optional)"
                onChange={(event) => setVideoCode(event.target.value)}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className={LABEL_CLASS}>Length</span>
              <input
                className={INPUT_CLASS}
                value={durationText}
                placeholder="1:30:05"
                onChange={(event) => setDurationText(event.target.value)}
              />
              {durationSeconds === undefined && <span className="text-xs text-ink">Not a length this can read.</span>}
            </label>
          </div>

          <label className="flex flex-col gap-1">
            <span className={LABEL_CLASS}>Title</span>
            <input className={INPUT_CLASS} value={title} onChange={(event) => setTitle(event.target.value)} />
          </label>

          <label className="flex flex-col gap-1">
            <span className={LABEL_CLASS}>Description</span>
            <textarea
              className={`${INPUT_CLASS} min-h-28`}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </label>

          <div className="flex flex-wrap items-end gap-4">
            <label className="flex flex-col gap-1">
              <span className={LABEL_CLASS}>Language</span>
              <select
                className={INPUT_CLASS}
                value={language}
                onChange={(event) => setLanguage(event.target.value as VideoLanguage)}
              >
                {VIDEO_LANGUAGES.map((option) => (
                  <option key={option} value={option}>
                    {VIDEO_LANGUAGE_LABELS[option]}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2 pb-2">
              <input
                type="checkbox"
                checked={isVr}
                onChange={(event) => setIsVr(event.target.checked)}
                className="size-4 accent-[var(--brass)]"
              />
              <span className="text-sm text-ink">VR video</span>
            </label>
            <label className="flex items-center gap-2 pb-2">
              <input
                type="checkbox"
                checked={hasCaptions}
                onChange={(event) => setHasCaptions(event.target.checked)}
                className="size-4 accent-[var(--brass)]"
              />
              <span className="text-sm text-ink">Captions available</span>
            </label>
          </div>

          <TokenPicker
            label="Categories"
            hint="What kind of video this is."
            value={chosenCategories}
            onChange={setChosenCategories}
            options={categories.map((item) => item.name)}
            allowCreate
            createPlaceholder="Filter or add a category…"
          />
          <TokenPicker
            label="Tags"
            hint="What it is about."
            value={chosenTags}
            onChange={setChosenTags}
            options={tags.map((item) => item.name)}
            allowCreate
            createPlaceholder="Filter or add a tag…"
          />
        </div>

        <div className="flex flex-col gap-4">
          <FileFacts
            prefill={prefill}
            video={video}
            libraryFolder={libraryFolder}
            destination={prefill ? libraryPathFor(trimmedCode, prefill.fileName) : undefined}
          />
          {video && (
            <VideoImages video={video} screenshots={screenshots} playPath={playPath ?? ""} disabled={isPending} />
          )}
          {!video && prefill && (
            <PendingImages
              thumbnail={pendingThumbnail}
              screenshots={pendingScreenshots}
              playPath={playPath ?? ""}
              isVr={isVr}
              disabled={isPending}
              onThumbnailChange={setPendingThumbnail}
              onScreenshotsChange={setPendingScreenshots}
            />
          )}
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-4 rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink">
          {error}
        </p>
      )}

      <div className="mt-6 flex flex-wrap gap-2">
        <Button
          variant="primary"
          disabled={isPending || title.trim() === "" || durationSeconds === undefined}
          onClick={save}
        >
          {isEditing ? "Save changes" : "File video"}
        </Button>
        <Button
          variant="secondary"
          disabled={isPending}
          href={isEditing ? videoLibrarySectionHref("main") : videoLibrarySectionHref("intake")}
        >
          {isEditing ? "Back to videos" : "Cancel"}
        </Button>
      </div>

      <BusyOverlay isBusy={busyMessage !== undefined} message={busyMessage ?? ""} progress="indeterminate" />
    </div>
  );
}

/**
 * New mode's pictures: a thumbnail and up to three screenshots, chosen before the video
 * exists and held here in the browser until File video saves them. Uploaded files and
 * frames grabbed from the intake file both land in the same two slots. The server
 * shrinks them when they are saved, exactly as on Edit.
 */
function PendingImages({
  thumbnail,
  screenshots,
  playPath,
  isVr,
  disabled,
  onThumbnailChange,
  onScreenshotsChange,
}: {
  thumbnail?: ImageUploadInput;
  screenshots: ImageUploadInput[];
  /** The intake file's full server path, for the frame grabber. `""` when unplayable. */
  playPath: string;
  isVr: boolean;
  disabled: boolean;
  onThumbnailChange: (image: ImageUploadInput | undefined) => void;
  onScreenshotsChange: (images: ImageUploadInput[]) => void;
}) {
  const [error, setError] = useState<string>();
  const videoRef = useRef<HTMLVideoElement>(null);
  const screenshotsFull = screenshots.length >= VIDEO_MAX_SCREENSHOTS;

  async function fromFile(file: File): Promise<ImageUploadInput | undefined> {
    setError(undefined);
    try {
      return { mimeType: file.type as ImageUploadInput["mimeType"], base64Data: await readFileAsBase64(file) };
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not read that image.");
      return undefined;
    }
  }

  function grab(): ImageUploadInput | undefined {
    setError(undefined);
    const grabbed = grabVideoFrame(videoRef.current);
    if ("error" in grabbed) {
      setError(grabbed.error);
      return undefined;
    }
    return grabbed;
  }

  return (
    <div className="flex flex-col gap-4">
      <CollapsibleCard title="Thumbnail" defaultOpen>
        <div className="flex flex-col gap-3">
          {thumbnail ? (
            <div className="flex items-start gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element -- a local data URL preview. */}
              <img src={previewUrlOf(thumbnail)} alt="Chosen thumbnail" className="max-h-40 rounded border border-line object-contain" />
              <button
                type="button"
                disabled={disabled}
                onClick={() => onThumbnailChange(undefined)}
                className="text-xs text-muted hover:text-red-400"
              >
                Remove
              </button>
            </div>
          ) : (
            <p className="text-sm text-muted">No thumbnail chosen.</p>
          )}
          <FileDropzone
            accept={IMAGE_UPLOAD_MIME_TYPES.join(",")}
            disabled={disabled}
            label={thumbnail ? "Drop a different thumbnail, or click to browse" : "Drop a thumbnail, or click to browse"}
            onFile={async (file) => {
              const image = await fromFile(file);
              if (image) onThumbnailChange(image);
            }}
          />
          <span className="text-xs text-muted">PNG, JPEG, WebP or GIF up to 10 MB — shrunk to 640px when saved.</span>
        </div>
      </CollapsibleCard>

      <CollapsibleCard title={`Screenshots (${screenshots.length} of ${VIDEO_MAX_SCREENSHOTS})`} defaultOpen>
        <div className="flex flex-col gap-3">
          {screenshots.length > 0 && (
            <ul className="grid grid-cols-3 gap-2 max-lg:grid-cols-2">
              {screenshots.map((shot, index) => (
                <li key={`${index}-${shot.base64Data.length}`} className="flex flex-col gap-1">
                  {/* eslint-disable-next-line @next/next/no-img-element -- a local data URL preview. */}
                  <img
                    src={previewUrlOf(shot)}
                    alt={`Screenshot ${index + 1}`}
                    className="aspect-video w-full rounded border border-line object-cover"
                  />
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onScreenshotsChange(screenshots.filter((_, at) => at !== index))}
                    className="self-start text-xs text-muted hover:text-red-400"
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
          {screenshotsFull ? (
            <p className="text-xs text-muted">All three screenshots are chosen. Remove one to add another.</p>
          ) : (
            <>
              <FileDropzone
                accept={IMAGE_UPLOAD_MIME_TYPES.join(",")}
                disabled={disabled}
                label="Drop a screenshot, or click to browse"
                onFile={async (file) => {
                  const image = await fromFile(file);
                  if (image) onScreenshotsChange([...screenshots, image]);
                }}
              />
              <span className="text-xs text-muted">Up to 10 MB each — shrunk to 1280px when saved.</span>
            </>
          )}
        </div>
      </CollapsibleCard>

      {playPath !== "" && (
        <CollapsibleCard title="Use a frame from the video" defaultOpen>
          <div className="flex flex-col gap-3">
            <p className="text-xs text-muted">
              Play or scrub to the frame you want, pause, then use it.
              {isVr && " A VR video shows its raw frame here — both eyes, unwarped."}
            </p>
            <video
              ref={videoRef}
              src={videoStreamUrl(playPath)}
              controls
              preload="metadata"
              playsInline
              className="w-full rounded border border-line bg-black"
            />
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={disabled}
                onClick={() => {
                  const image = grab();
                  if (image) onThumbnailChange(image);
                }}
              >
                Use frame as thumbnail
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={disabled || screenshotsFull}
                onClick={() => {
                  const image = grab();
                  if (image) onScreenshotsChange([...screenshots, image]);
                }}
              >
                Add frame as screenshot
              </Button>
            </div>
          </div>
        </CollapsibleCard>
      )}

      {(thumbnail || screenshots.length > 0) && (
        <p className="text-xs text-muted">These are saved when you press File video, after the file is moved.</p>
      )}
      {error && (
        <p role="alert" className="rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink">
          {error}
        </p>
      )}
    </div>
  );
}

/** The read-only facts about the file: where it is (or will go), its size and name. */
function FileFacts({
  prefill,
  video,
  libraryFolder,
  destination,
}: {
  prefill?: IntakePrefill;
  video?: Video;
  libraryFolder: string;
  destination?: string;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-md border border-line bg-paper px-3 py-2 text-sm">
      {prefill && (
        <>
          <Fact label="Intake file" value={prefill.fileName} />
          <Fact label="Size" value={formatBytes(prefill.byteSize)} />
          <Fact
            label="Will be filed as"
            value={libraryFolder === "" ? "— no library folder is set" : destination ?? ""}
          />
          <p className="text-xs text-muted">
            Grouped by the video ID&apos;s prefix and named after it; no ID (or no clear prefix) files to MISC under
            the original name. The location is fixed once filed — changing the ID later does not move the file.
          </p>
          {prefill.problems.length > 0 && (
            <p className="text-xs text-ink">
              The length could not be read from the file ({prefill.problems.join(" ")}). Type it in if you know it.
            </p>
          )}
        </>
      )}
      {video && (
        <>
          <Fact label="File" value={video.relativePath} />
          <Fact label="Original name" value={video.originalFileName} />
          <Fact label="Size" value={formatBytes(video.fileSizeBytes)} />
          <Fact label="Filed" value={video.createdAt.slice(0, 16)} />
        </>
      )}
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col">
      <span className={LABEL_CLASS}>{label}</span>
      <span className="break-all text-ink">{value}</span>
    </div>
  );
}

/**
 * The thumbnail, the screenshots and the frame grabber, for a filed video.
 *
 * Each picture is saved as soon as it is chosen — its own action, like an attachment
 * in the Document Library — so the form's Save only ever writes the fields.
 */
function VideoImages({
  video,
  screenshots,
  playPath,
  disabled,
}: {
  video: Video;
  screenshots: VideoScreenshot[];
  playPath: string;
  disabled: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const videoRef = useRef<HTMLVideoElement>(null);
  const busy = disabled || isPending;
  const screenshotsFull = screenshots.length >= VIDEO_MAX_SCREENSHOTS;

  function run(work: () => Promise<ActionResult>, success: string, failure: string) {
    setError(undefined);
    startTransition(async () => {
      const result = await work();
      notifyResult(result, success, failure);
      if (!result.ok) {
        setError(result.error ?? `Could not ${failure}.`);
        return;
      }
      router.refresh();
    });
  }

  async function fromFile(file: File): Promise<ImageUploadInput | undefined> {
    try {
      return { mimeType: file.type as ImageUploadInput["mimeType"], base64Data: await readFileAsBase64(file) };
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not read that image.");
      return undefined;
    }
  }

  function grabFrame(): ImageUploadInput | undefined {
    const grabbed = grabVideoFrame(videoRef.current);
    if ("error" in grabbed) {
      setError(grabbed.error);
      return undefined;
    }
    return grabbed;
  }

  return (
    <div className="flex flex-col gap-4">
      <CollapsibleCard title="Thumbnail" defaultOpen>
        <div className="flex flex-col gap-3">
          {video.hasThumbnail ? (
            // eslint-disable-next-line @next/next/no-img-element -- a private, session-guarded route.
            <img
              src={`/api/video-library/${video.id}/thumbnail?v=${encodeURIComponent(video.updatedAt)}`}
              alt={`Thumbnail for ${video.title}`}
              className="max-h-48 self-start rounded border border-line object-contain"
            />
          ) : (
            <p className="text-sm text-muted">No thumbnail yet.</p>
          )}
          <FileDropzone
            accept={IMAGE_UPLOAD_MIME_TYPES.join(",")}
            disabled={busy}
            label={video.hasThumbnail ? "Drop a new thumbnail, or click to browse" : "Drop a thumbnail, or click to browse"}
            onFile={async (file) => {
              const image = await fromFile(file);
              if (image) run(() => setThumbnailAction(video.id, image), "Thumbnail saved", "save the thumbnail");
            }}
          />
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs text-muted">PNG, JPEG, WebP or GIF up to 10 MB — shrunk to 640px.</span>
            {video.hasThumbnail && (
              <button
                type="button"
                disabled={busy}
                onClick={() => run(() => clearThumbnailAction(video.id), "Thumbnail removed", "remove the thumbnail")}
                className="text-xs text-muted hover:text-red-400"
              >
                Remove thumbnail
              </button>
            )}
          </div>
        </div>
      </CollapsibleCard>

      <CollapsibleCard title={`Screenshots (${screenshots.length} of ${VIDEO_MAX_SCREENSHOTS})`} defaultOpen>
        <div className="flex flex-col gap-3">
          {screenshots.length > 0 && (
            <ul className="grid grid-cols-3 gap-2 max-lg:grid-cols-2">
              {screenshots.map((shot) => (
                <li key={shot.id} className="flex flex-col gap-1">
                  <a
                    href={`/api/video-library/${video.id}/screenshots/${shot.id}`}
                    target="_blank"
                    rel="noreferrer"
                    title={`Open screenshot ${shot.sortOrder} (${shot.width}×${shot.height})`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- a private, session-guarded route. */}
                    <img
                      src={`/api/video-library/${video.id}/screenshots/${shot.id}`}
                      alt={`Screenshot ${shot.sortOrder}`}
                      loading="lazy"
                      className="aspect-video w-full rounded border border-line object-cover"
                    />
                  </a>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (window.confirm(`Remove screenshot ${shot.sortOrder}? Its file is deleted.`)) {
                        run(() => removeScreenshotAction(shot.id), "Screenshot removed", "remove the screenshot");
                      }
                    }}
                    className="self-start text-xs text-muted hover:text-red-400"
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
          {screenshotsFull ? (
            <p className="text-xs text-muted">All three screenshots are used. Remove one to add another.</p>
          ) : (
            <>
              <FileDropzone
                accept={IMAGE_UPLOAD_MIME_TYPES.join(",")}
                disabled={busy}
                label="Drop a screenshot, or click to browse"
                onFile={async (file) => {
                  const image = await fromFile(file);
                  if (image) run(() => addScreenshotAction(video.id, image), "Screenshot added", "add the screenshot");
                }}
              />
              <span className="text-xs text-muted">Up to 10 MB each — shrunk to 1280px.</span>
            </>
          )}
        </div>
      </CollapsibleCard>

      {playPath !== "" && (
        <CollapsibleCard title="Use a frame from the video" defaultOpen>
          <div className="flex flex-col gap-3">
            <p className="text-xs text-muted">
              Play or scrub to the frame you want, pause, then use it.
              {video.isVr && " A VR video shows its raw frame here — both eyes, unwarped."}
            </p>
            <video
              ref={videoRef}
              src={videoStreamUrl(playPath)}
              controls
              preload="metadata"
              playsInline
              className="w-full rounded border border-line bg-black"
            />
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={busy}
                onClick={() => {
                  const image = grabFrame();
                  if (image) run(() => setThumbnailAction(video.id, image), "Thumbnail saved", "save the thumbnail");
                }}
              >
                Use frame as thumbnail
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={busy || screenshotsFull}
                onClick={() => {
                  const image = grabFrame();
                  if (image) run(() => addScreenshotAction(video.id, image), "Screenshot added", "add the screenshot");
                }}
              >
                Add frame as screenshot
              </Button>
            </div>
          </div>
        </CollapsibleCard>
      )}

      {error && (
        <p role="alert" className="rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink">
          {error}
        </p>
      )}
    </div>
  );
}
