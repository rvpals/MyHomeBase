"use client";

import { useEffect, useImperativeHandle, useRef, useState, useTransition, type Ref } from "react";
import { useRouter } from "next/navigation";
import { BusyOverlay } from "@/components/busy-overlay";
import { Button } from "@/components/button";
import { CollapsibleCard } from "@/components/collapsible-card";
import { FileDropzone } from "@/components/file-dropzone";
import { Modal } from "@/components/modal";
import { useModuleTabs } from "@/components/module-tab-bar";
import { StarRating } from "@/components/star-rating";
import { Tabs } from "@/components/tabs";
import { isPlayableVideoFileName, UNPLAYABLE_VIDEO_NOTE, videoContainerOf } from "@/lib/video/formats";
import { notifyResult, notifySuccess, notifyWarning } from "@/components/toast-notify";
import { TaxonomyComboPicker } from "@/components/taxonomy-combo-picker";
import { TokenPicker } from "@/components/token-picker";
import { TreeIcon } from "@/components/tree-icons";
import { IMAGE_UPLOAD_MIME_TYPES, type ImageUploadInput } from "@/lib/shared/image-upload";
import { formatBytes } from "@/lib/system-info/format-bytes";
import { videoStreamUrl } from "@/lib/video/stream";
// Pure leaves, not the barrel — see the note in video-library-main-view.tsx.
import { applyVideoCombo, type VideoTaxonomyCombo } from "@/lib/video-library/combos";
import { DEFAULT_NEW_VIDEO_CATEGORY } from "@/lib/video-library/library-layout";
import { applyVideoPrefillTemplate, type VideoPrefillTemplate } from "@/lib/video-library/prefill";
import {
  VIDEO_LANGUAGES,
  VIDEO_LANGUAGE_LABELS,
  VIDEO_MAX_SCREENSHOTS,
  VIDEO_PERSONAL_NOTE_MAX,
  formatDuration,
  parseDuration,
  type VideoLanguage,
} from "@/lib/video-library/schema";
import type {
  IntakeFile,
  IntakePartPrefill,
  IntakePrefill,
  MissingVideoPart,
  Video,
  VideoAlbumSummary,
  VideoBookmarkEntry,
  VideoScreenshot,
  VideoTaxonomyItem,
} from "@/lib/video-library/types";
import { PAGE_CONTAINER } from "../../page-container";
import {
  addScreenshotAction,
  clearThumbnailAction,
  deleteVideoAction,
  eraseIntakeFolderAction,
  fileVideoAction,
  filePickedVideoAction,
  findExistingVideoForIntakeAction,
  findMissingPartsAction,
  inspectIntakePartsAction,
  setFavoriteAction,
  removeScreenshotAction,
  setThumbnailAction,
  updateVideoAction,
  type ActionResult,
} from "./video-library-actions";
import { VideoLibraryAlbumDialog } from "./video-library-album-dialog";
import { NewPartsPanel, VideoPartsPanel } from "./video-library-parts-panel";
import { VideoBookmarkList } from "./video-library-bookmark-list";
import { VideoPersonalPanel } from "./video-library-personal-panel";
import { videoComboGroupIconUrl, videoLibraryEditHref, videoLibrarySectionHref } from "./video-library-sections";
import type { ExistingVideoForIntake } from "@/lib/video-library/video-library";
import { readFileAsBase64 } from "@/components/read-file";
import {
  appendIntakeQueueLog,
  finishCurrentIntakeQueueItem,
  intakeQueueItemOnPage,
  type IntakeQueueLogTone,
  type IntakeQueueTarget,
} from "@/lib/video-library/intake-queue";
import {
  NEW_VIDEO_HAS_CAPTIONS,
  NEW_VIDEO_LANGUAGE,
  autopilotCategories,
  autopilotLog,
  autopilotSkipReason,
  savedVideoName,
} from "@/lib/video-library/autopilot-filing";
import {
  AUTOPILOT_THUMBNAIL_FRAME,
  SAMPLE_SCREENSHOT_COUNT,
  frameNumberTime,
  sampleFrameTimes,
} from "@/lib/video-library/frame-sample";
import {
  announceAutopilotDone,
  intakeQueueNextHref,
  readIntakeQueue,
  useIntakeQueue,
} from "./video-library-intake-queue-store";

// The Video Library's form, in two modes:
//
// - **New** (`new?file=<a>&file=<b>`): files one or more intake videos as one video —
//   several files are its parts, reorderable before filing. Starts from what the server
//   could work out (lengths from the headers; code, title and VR from the names), shows
//   where each part will land, and takes the thumbnail and up to three screenshots
//   (uploaded, or grabbed from an intake part). Those are held in the browser: on save
//   the files are moved and the entry written first, then the pictures are saved to it
//   — they need an entry to hang from — and Edit opens.
// - **Edit** (`edit?edit=<id>`): the same fields; the parts (reorder, remove — which
//   deletes the file — and add from intake); the thumbnail, up to three screenshots, and
//   a frame grabber that turns a paused frame of any part into either — or captures two
//   sample screenshots from random points by itself (both modes, 2026-12-22).
// - **Autopilot** (New, in an Autopilot queue run, 2026-12-22): the form captures its
//   screenshots, waits the configured pause and files itself — see the effect after save().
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

/** How long a seek on the NAS may take before a capture gives up. */
const SEEK_TIMEOUT_MS = 30_000;

/** Resolves on the video's next `event`; rejects on a media error or after the timeout. */
function waitForMediaEvent(element: HTMLVideoElement, event: "loadedmetadata" | "seeked"): Promise<void> {
  return new Promise((resolve, reject) => {
    const onEvent = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error("The browser could not read this video."));
    };
    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error("The video took too long to answer — the NAS may be busy or the file unreadable."));
    }, SEEK_TIMEOUT_MS);
    function cleanup() {
      window.clearTimeout(timer);
      element.removeEventListener(event, onEvent);
      element.removeEventListener("error", onError);
    }
    element.addEventListener(event, onEvent);
    element.addEventListener("error", onError);
  });
}

/** Waits until the video knows its length and size. */
async function whenMetadataLoaded(element: HTMLVideoElement): Promise<void> {
  if (element.error) throw new Error("The browser could not read this video.");
  if (element.readyState >= HTMLMediaElement.HAVE_METADATA) return;
  await waitForMediaEvent(element, "loadedmetadata");
}

/** Pauses the video at `time` and waits for that frame to be shown. */
async function seekVideoTo(element: HTMLVideoElement, time: number): Promise<void> {
  await whenMetadataLoaded(element);
  element.pause();
  const seeked = waitForMediaEvent(element, "seeked");
  element.currentTime = Math.max(0, Math.min(time, element.duration));
  await seeked;
  // One frame for the browser to paint the new picture before it is drawn.
  await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));
}

/** Seeks to each time in turn and grabs the frame there. Throws when a seek fails. */
async function captureFramesAt(element: HTMLVideoElement, times: number[]): Promise<ImageUploadInput[] | { error: string }> {
  const images: ImageUploadInput[] = [];
  for (const time of times) {
    await seekVideoTo(element, time);
    const grabbed = grabVideoFrame(element);
    if ("error" in grabbed) return grabbed;
    images.push(grabbed);
  }
  return images;
}

function messageOf(caught: unknown, fallback: string): string {
  return caught instanceof Error ? caught.message : fallback;
}

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}

/**
 * The duplicate-ID prompt's answers, per browser tab: an ID already answered isn't asked
 * again when the New form renders afresh (back from the existing video's tab). Storage
 * that throws (private mode) just means asking again.
 */
const DUPLICATE_PROMPT_STORAGE_KEY = "video-library:duplicate-id-answered";

function answeredDuplicateIds(): string[] {
  try {
    const parsed: unknown = JSON.parse(window.sessionStorage.getItem(DUPLICATE_PROMPT_STORAGE_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((entry): entry is string => typeof entry === "string") : [];
  } catch {
    return [];
  }
}

function wasDuplicatePromptAnswered(videoCode: string): boolean {
  return answeredDuplicateIds().includes(videoCode);
}

function rememberDuplicatePromptAnswered(videoCode: string): void {
  try {
    const next = [...answeredDuplicateIds().filter((entry) => entry !== videoCode), videoCode].slice(-50);
    window.sessionStorage.setItem(DUPLICATE_PROMPT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Nothing to do: the prompt simply comes back next time.
  }
}

/** A picture held in the browser until the video is filed, as a data URL for its preview. */
function previewUrlOf(image: ImageUploadInput): string {
  return `data:${image.mimeType};base64,${image.base64Data}`;
}

export function VideoLibraryEditorView({
  prefill,
  prefillTemplates = [],
  intakePaths = {},
  video,
  screenshots = [],
  partPaths = [],
  intakeFiles = [],
  albums = [],
  libraryFolder,
  categories,
  tags,
  actorNames = [],
  combos = [],
  bookmarks = [],
  showBookmarkNote = true,
  eraseSourceFolder = false,
  autoEraseSourceFolder = false,
  checkDuplicateVideoId = false,
  duplicateOf,
}: {
  /** New mode: what the server worked out about the intake file(s). */
  prefill?: IntakePrefill;
  /** New mode: the enabled prefill templates, for the picker at the top. */
  prefillTemplates?: VideoPrefillTemplate[];
  /** New mode: each intake part's full server path, by file name, for the frame grabber. */
  intakePaths?: Record<string, string>;
  /** Edit mode: the filed video. */
  video?: Video;
  screenshots?: VideoScreenshot[];
  /** Edit mode: each part's full server path, in play order. Empty when unplayable. */
  partPaths?: string[];
  /**
   * The files waiting in the intake folder: on New, the "other files" a reader can tick
   * as more parts; on Edit, "Add parts from intake".
   */
  intakeFiles?: IntakeFile[];
  /** Edit mode: every album, for "Add to album…". */
  albums?: VideoAlbumSummary[];
  libraryFolder: string;
  categories: VideoTaxonomyItem[];
  tags: VideoTaxonomyItem[];
  /** Every actor name already on a video (migration 0205), for the Actors suggestions. */
  actorNames?: string[];
  /** Saved taxonomy combos (migration 0198), for the "Prefill Category/Tags Combo" button. */
  combos?: VideoTaxonomyCombo[];
  /** Edit mode: this video's bookmarks (migration 0203), for the Bookmarks tab. */
  bookmarks?: VideoBookmarkEntry[];
  /** The module's "Show note on bookmark when playing bookmarked video". */
  showBookmarkNote?: boolean;
  /**
   * The module's "Erase source folder after intake": filing from a metadata folder ends
   * by asking whether to erase that folder.
   */
  eraseSourceFolder?: boolean;
  /**
   * "Automatic Delete source folder after intake is completed." (2026-12-21): the folder
   * is erased with no question, alone or in a queue.
   */
  autoEraseSourceFolder?: boolean;
  /**
   * "Check for duplicate video ID before saving" (2026-12-27), New mode: on, a video ID
   * typed over is checked again when the field is left.
   */
  checkDuplicateVideoId?: boolean;
  /** New mode: the video already holding the ID intake parsed — the server's check. */
  duplicateOf?: ExistingVideoForIntake;
}) {
  const router = useRouter();
  // On the one-screen shell the editor is a tab: leaving it (Save, File, Cancel) closes
  // the tab and returns to the one that opened it. Outside that shell, to `fallback`.
  const moduleTabs = useModuleTabs();
  function leaveEditor(fallback: string) {
    if (moduleTabs) moduleTabs.closeCurrentTab();
    else router.push(fallback);
  }
  /**
   * The intake queue's next step: the next item's form, in this same tab, or out of the
   * editor once the queue is done (its tab closes back to Intake, which opened it).
   */
  function goToQueueNext(next: Parameters<typeof intakeQueueNextHref>[0]) {
    const href = intakeQueueNextHref(next);
    if (href === videoLibrarySectionHref("intake")) leaveEditor(href);
    else router.push(href);
  }
  const [isPending, startTransition] = useTransition();
  const isEditing = video !== undefined;
  // The intake queue (2026-12-17): when this New form is the running queue's current
  // item, Save logs instead of toasting and opens the next item instead of Home.
  const [queue, updateQueue] = useIntakeQueue();
  const queueTarget: IntakeQueueTarget | undefined =
    !isEditing && prefill
      ? prefill.pickFolder !== undefined
        ? { kind: "pick", pickFolder: prefill.pickFolder, fileNames: prefill.parts.map((part) => part.fileName) }
        : prefill.sourceFolder !== undefined
          ? { kind: "folder", folder: prefill.sourceFolder }
          : undefined
      : undefined;
  const queueItem = queueTarget ? intakeQueueItemOnPage(queue, queueTarget) : undefined;
  // Autopilot (2026-12-22): this form fills, captures and files itself.
  const isAutopilot = queueItem !== undefined && queue.autopilot;
  /** The frame grabber's capture controls, for Autopilot. */
  const frameControl = useRef<FrameGrabberControl>(null);

  const [videoCode, setVideoCode] = useState(video?.videoCode ?? prefill?.videoCode ?? "");
  const [title, setTitle] = useState(video?.title ?? prefill?.title ?? "");
  const [description, setDescription] = useState(video?.description ?? prefill?.description ?? "");
  const [durationText, setDurationText] = useState(
    formatDuration(video?.durationSeconds ?? prefill?.durationSeconds ?? 0).replace("—", ""),
  );
  const [isVr, setIsVr] = useState(video?.isVr ?? prefill?.isVr ?? false);
  // New mode's starting values are the shared ones Autopilot on server files with.
  const [language, setLanguage] = useState<VideoLanguage>(video?.language ?? NEW_VIDEO_LANGUAGE);
  const [hasCaptions, setHasCaptions] = useState(video?.hasCaptions ?? NEW_VIDEO_HAS_CAPTIONS);
  // New mode starts with JAV (Min, 2026-12-14); Edit shows the video's own.
  const startingCategories = video ? video.categories : [DEFAULT_NEW_VIDEO_CATEGORY];
  const [chosenCategories, setChosenCategories] = useState<string[]>(startingCategories);
  // A metadata folder's .nfo genres arrive as tags (Min, 2026-12-09).
  const [chosenTags, setChosenTags] = useState<string[]>(video?.tags ?? prefill?.tags ?? []);
  // A metadata folder's .nfo actors arrive prefilled (Min, 2026-12-08).
  const [chosenActors, setChosenActors] = useState<string[]>(video?.actors ?? prefill?.actors ?? []);
  // New mode only (Min, 2026-12-10): saved with the filing, not on their own. On Edit
  // they live on the Personal tab, which saves each as it changes.
  const [personalRating, setPersonalRating] = useState(0);
  // A metadata folder's .nfo `<personal_note>` arrives prefilled (Min, 2026-12-22).
  const [personalNote, setPersonalNote] = useState(video ? "" : (prefill?.personalNote ?? ""));
  const [error, setError] = useState<string>();
  const [busyMessage, setBusyMessage] = useState<string>();

  const [templateId, setTemplateId] = useState("");
  const [isComboPickerOpen, setIsComboPickerOpen] = useState(false);
  // New mode: pictures chosen before the video exists, saved right after it is filed.
  // A metadata folder's fanart.jpg arrives already shrunk, as if it had been chosen here.
  const [pendingThumbnail, setPendingThumbnail] = useState<ImageUploadInput | undefined>(
    prefill?.thumbnail as ImageUploadInput | undefined,
  );
  // A metadata folder's `<ID>_SS_##.jpg` arrive the same way (Min, 2026-12-27).
  const [pendingScreenshots, setPendingScreenshots] = useState<ImageUploadInput[]>(
    (prefill?.screenshots ?? []) as ImageUploadInput[],
  );
  // New mode: the parts the reader has picked (with what their headers said), and their
  // play order — both changeable before filing, without leaving the form.
  const [parts, setParts] = useState<IntakePartPrefill[]>(prefill?.parts ?? []);
  const [partOrder, setPartOrder] = useState<string[]>(prefill?.parts.map((part) => part.fileName) ?? []);
  /** Whether the reader typed a length — then adding or dropping a part leaves it alone. */
  const [isLengthEdited, setIsLengthEdited] = useState(false);
  const [isReadingPart, setIsReadingPart] = useState(false);

  /** The length box follows the parts' total until the reader types their own. */
  function followTotal(nextParts: IntakePartPrefill[], nextOrder: string[]) {
    if (isLengthEdited) return;
    const total = nextParts
      .filter((part) => nextOrder.includes(part.fileName))
      .reduce((sum, part) => sum + part.durationSeconds, 0);
    setDurationText(formatDuration(total).replace("—", ""));
  }

  /** Ticks another intake file as the next part: reads its header, then appends it. */
  async function addPart(fileName: string) {
    if (partOrder.includes(fileName)) return;
    setError(undefined);
    setIsReadingPart(true);
    const result = await inspectIntakePartsAction([fileName], prefill?.sourceFolder);
    setIsReadingPart(false);
    if (!result.ok || !result.parts) {
      setError(result.error ?? `Could not read ${fileName}.`);
      return;
    }
    const nextParts = [...parts.filter((part) => part.fileName !== fileName), ...result.parts];
    const nextOrder = [...partOrder, fileName];
    setParts(nextParts);
    setPartOrder(nextOrder);
    followTotal(nextParts, nextOrder);
  }

  /** Drops a picked part from this filing. The file stays in the intake folder. */
  function dropPart(fileName: string) {
    const nextOrder = partOrder.filter((name) => name !== fileName);
    setPartOrder(nextOrder);
    followTotal(parts, nextOrder);
  }

  const durationSeconds = parseDuration(durationText);
  const trimmedCode = videoCode.trim().toUpperCase();

  // "Check for duplicate video ID before saving" (Min, 2026-12-27). `duplicate` is the
  // video holding the ID in the field now (the server's check of the parsed ID, then the
  // field's own on leaving it); `duplicatePrompt` is the one the dialog is asking about.
  // Autopilot never gets the dialog — it would stall the run; Save refuses and it logs.
  const [duplicate, setDuplicate] = useState<ExistingVideoForIntake | undefined>(duplicateOf);
  const [duplicatePrompt, setDuplicatePrompt] = useState<ExistingVideoForIntake>();
  const lastCheckedCode = useRef((prefill?.videoCode ?? "").trim().toUpperCase());
  // Opened after mount, not in the initial state: whether this ID was already answered
  // lives in sessionStorage, so coming back from the existing video's tab (which renders
  // this form afresh from its URL) doesn't ask the same question again.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncing state to browser-only data (sessionStorage) that is unknowable during render; runs on mount or when the server's match changes, not in a loop.
    if (duplicateOf && !wasDuplicatePromptAnswered(duplicateOf.videoCode)) setDuplicatePrompt(duplicateOf);
  }, [duplicateOf]);

  function answerDuplicatePrompt(openExisting: boolean) {
    if (!duplicatePrompt) return;
    rememberDuplicatePromptAnswered(duplicatePrompt.videoCode);
    setDuplicatePrompt(undefined);
    // A link to the editor route: on the one-screen shell it opens as its own tab beside
    // this one, which stays in the bar with its intake URL.
    if (openExisting) router.push(videoLibraryEditHref(duplicatePrompt.id));
  }

  /** Leaving the Video ID field: check a changed ID by Save's rule. */
  async function recheckDuplicate() {
    if (isEditing || !checkDuplicateVideoId) return;
    if (trimmedCode === lastCheckedCode.current) return;
    lastCheckedCode.current = trimmedCode;
    if (trimmedCode === "") {
      setDuplicate(undefined);
      return;
    }
    const result = await findExistingVideoForIntakeAction(trimmedCode);
    // A newer ID was typed while this one was being checked: its own blur decides.
    if (lastCheckedCode.current !== trimmedCode || !result.ok) return;
    setDuplicate(result.existing);
    if (result.existing && !isAutopilot) setDuplicatePrompt(result.existing);
  }

  // What the frame grabber can play: the intake parts before filing, the library parts after.
  const frameSources: FrameSource[] = video
    ? partPaths.map((path, index) => ({ label: video.files.length > 1 ? `Part ${index + 1}` : "The video", path }))
    : partOrder
        .map((fileName, index) => ({
          label: partOrder.length > 1 ? `Part ${index + 1} — ${fileName}` : fileName,
          path: intakePaths[fileName] ?? "",
        }))
        .filter((source) => source.path !== "");

  /** Applies a template by the library's own rule: fill blanks, set language and flags. */
  function applyTemplate(id: string) {
    setTemplateId(id);
    const template = prefillTemplates.find((entry) => String(entry.id) === id);
    if (!template) return;
    // An untouched JAV counts as blank: the template's categories replace it.
    const next = applyVideoPrefillTemplate(
      template,
      {
        description,
        categories: chosenCategories,
        tags: chosenTags,
        language,
        isVr,
        hasCaptions,
        personalRating,
        personalNote,
      },
      video ? [] : [DEFAULT_NEW_VIDEO_CATEGORY],
    );
    setDescription(next.description);
    setChosenCategories(next.categories);
    setChosenTags(next.tags);
    setLanguage(next.language);
    setIsVr(next.isVr);
    setHasCaptions(next.hasCaptions);
    setPersonalRating(next.personalRating);
    setPersonalNote(next.personalNote);
  }

  /**
   * Applies a combo by the library's rule: REPLACE both lists, straight away and without
   * asking (Min, 2026-12-06) — nothing is saved until Save, so a wrong pick is undone by
   * picking again or leaving the form.
   */
  function pickCombo(combo: VideoTaxonomyCombo) {
    const next = applyVideoCombo(combo);
    setChosenCategories(next.categories);
    setChosenTags(next.tags);
    setIsComboPickerOpen(false);
  }

  /**
   * Saves the form. `pictures` stands in for the pending thumbnail and screenshots: Autopilot
   * passes what it just captured, which this render's state does not hold yet — and the
   * Queue card's categories (2026-12-27), for the same reason.
   */
  function save(pictures?: { thumbnail?: ImageUploadInput; screenshots: ImageUploadInput[]; categories?: string[] }) {
    const thumbnailToSave = pictures ? pictures.thumbnail : pendingThumbnail;
    const screenshotsToSave = pictures ? pictures.screenshots : pendingScreenshots;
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
      categories: pictures?.categories ?? chosenCategories,
      tags: chosenTags,
      actors: chosenActors,
    };
    startTransition(async () => {
      if (video) {
        const result = await updateVideoAction({ id: video.id, ...fields });
        notifyResult(result, "Video saved", "save the video");
        if (!result.ok) {
          setError(result.error ?? "Could not save that video.");
          return;
        }
        // Allowed — a file is replaced by removing it first — but never silently (Min, 2026-12-29).
        if (video.files.length === 0) {
          notifyWarning(`“${fields.title}” has no video file. Open it again and add one in the File card.`);
        }
        // Saved: the editor's tab closes back to the tab that opened it (Min, 2026-12-24;
        // was always the home screen, 2026-12-15).
        leaveEditor(videoLibrarySectionHref("main"));
        return;
      }
      if (!prefill) return;
      // Moving a multi-GB file is a rename on one volume — instant — but a copy across
      // volumes is not, so the overlay says what is happening rather than freezing.
      setBusyMessage(partOrder.length > 1 ? `Moving ${partOrder.length} files into the library…` : "Moving the file into the library…");
      // Picked files file through their own action: the server finds their .nfo and
      // <ID>.jpg again by ID, moves the .nfo and deletes the .jpg (2026-12-10).
      const result: Awaited<ReturnType<typeof filePickedVideoAction>> =
        prefill.pickFolder !== undefined
          ? await filePickedVideoAction({
              intakeFileNames: partOrder,
              pickFolder: prefill.pickFolder,
              ...fields,
              personalRating,
              personalNote,
            })
          : await fileVideoAction({
              intakeFileNames: partOrder,
              sourceFolder: prefill.sourceFolder,
              ...fields,
              personalRating,
              personalNote,
            });
      if (!result.ok || result.id === undefined) {
        setBusyMessage(undefined);
        // In a queue run the log says it (Min, 2026-12-17); the form keeps its error either way.
        if (queueItem) updateQueue((state) => appendIntakeQueueLog(state, "warning", autopilotLog.failed(queueItem.label, result.error ?? "could not be filed")));
        else notifyResult(result, "Video filed", "file the video");
        setError(result.error ?? "Could not file that video.");
        // Autopilot (2026-12-22): nobody is here to fix it, so the video is skipped and the run goes on.
        if (queueItem && queue.autopilot) skipThisQueueItem(autopilotLog.skipped(queueItem.label), "info");
        return;
      }
      const newId = result.id;
      // The pictures go after the entry exists, one action each. A refused picture does
      // not undo the filing: the video is in, and its Edit screen can take it again.
      const failed: string[] = [];
      if (thumbnailToSave) {
        setBusyMessage("Saving the thumbnail…");
        const saved = await setThumbnailAction(newId, thumbnailToSave);
        if (!saved.ok) failed.push(`thumbnail (${saved.error ?? "refused"})`);
      }
      for (const [index, shot] of screenshotsToSave.entries()) {
        setBusyMessage(`Saving screenshot ${index + 1} of ${screenshotsToSave.length}…`);
        const saved = await addScreenshotAction(newId, shot);
        if (!saved.ok) failed.push(`screenshot ${index + 1} (${saved.error ?? "refused"})`);
      }
      setBusyMessage(undefined);
      // In a queue run every message goes to the queue's log instead of a toast (Min,
      // 2026-12-17); otherwise the toasts as before.
      const report = (tone: "success" | "warning", text: string) => {
        if (queueItem) updateQueue((state) => appendIntakeQueueLog(state, tone, text));
        else if (tone === "success") notifySuccess(text);
        else notifyWarning(text);
      };
      // "<Video ID> - <Title> is saved." then back to the module's home screen (Min, 2026-12-10).
      const savedName = savedVideoName(fields);
      if (failed.length === 0) report("success", autopilotLog.saved(savedName));
      else report("warning", autopilotLog.savedWithoutPictures(savedName, failed));
      // A related .jpg that could not be deleted: the filing stands, the file is named.
      for (const warning of result.warnings ?? []) report("warning", warning);
      // Intake from a folder, with "Erase source folder after intake" on (Min,
      // 2026-12-15): the very last step. No leaves the folder as it is; a refused erase
      // only warns — the video is filed either way. In a queue run the answer was given
      // once, at Start (Min, 2026-12-17), so nothing is asked here. "Automatic Delete
      // source folder" on (2026-12-21): erased with no question, alone or queued.
      const sourceFolder = prefill.sourceFolder;
      const shouldErase =
        (eraseSourceFolder || autoEraseSourceFolder) &&
        prefill.pickFolder === undefined &&
        sourceFolder !== undefined &&
        (autoEraseSourceFolder ||
          (queueItem
            ? queue.eraseAfterFiling
            : window.confirm(`The Video record is filed. Erase the selected folder "${sourceFolder}"?`)));
      if (shouldErase && sourceFolder !== undefined) {
        setBusyMessage("Erasing the folder…");
        const erased = await eraseIntakeFolderAction(sourceFolder);
        setBusyMessage(undefined);
        if (erased.ok) report("success", autopilotLog.erased(erased.folder ?? sourceFolder));
        else report("warning", autopilotLog.notErased(erased.error ?? "refused"));
      }
      if (queueItem) {
        // On to the next item's form, or back to Intake with the tally when it was the last.
        const before = readIntakeQueue();
        const next = updateQueue((state) => finishCurrentIntakeQueueItem(state, "filed"));
        announceAutopilotDone(before, next);
        goToQueueNext(next);
        return;
      }
      leaveEditor(videoLibrarySectionHref("main"));
    });
  }

  /** Autopilot: logs why, skips this queue item and opens the next (or Intake when it was the last). */
  function skipThisQueueItem(text: string, tone: IntakeQueueLogTone) {
    const before = readIntakeQueue();
    const next = updateQueue((state) => finishCurrentIntakeQueueItem(appendIntakeQueueLog(state, tone, text), "skipped"));
    announceAutopilotDone(before, next);
    goToQueueNext(next);
  }

  // Autopilot (Min, 2026-12-22): once this form has filled from the parsed data, take two
  // sample screenshots (and a thumbnail from the 5th frame when the folder had none),
  // wait the Configuration pause so the filled form can be seen, then file it — exactly
  // what pressing the buttons would do. Every step is logged; anything that stops the
  // filing skips the video. Stop, Skip or leaving the page ends it at the next step.
  useEffect(() => {
    if (!isAutopilot || !queueItem || !queueTarget) return;
    let cancelled = false;
    const label = queueItem.label;
    const target = queueTarget;
    // The shared wording (`autopilot-filing.ts`), so "Autopilot on server" logs the same lines.
    const log = (tone: IntakeQueueLogTone, text: string) => updateQueue((state) => appendIntakeQueueLog(state, tone, text));
    // Still this page's turn: not unmounted, and the run neither stopped nor moved on.
    const isStillOn = () => {
      if (cancelled) return false;
      const stored = readIntakeQueue();
      return stored.autopilot && intakeQueueItemOnPage(stored, target) !== undefined;
    };

    void (async () => {
      // A tick first, so the filled form paints — and a dev double-mount's first run stops here.
      await delay(0);
      if (!isStillOn()) return;
      // The Queue card's categories (2026-12-27), read from the stored queue rather than
      // this render's copy, shown on the form and handed to Save.
      const categories = autopilotCategories(readIntakeQueue().autopilotCategories);
      setChosenCategories(categories);
      log("info", autopilotLog.filled(label));
      const reason = autopilotSkipReason({ title, durationSeconds }, partOrder.length);
      if (reason) return skipThisQueueItem(autopilotLog.skipped(label, reason), "warning");

      let screenshots = pendingScreenshots;
      let thumbnail = pendingThumbnail;
      const control = frameControl.current;
      if (!control) {
        log("warning", autopilotLog.noPlayablePart(label));
      } else {
        // The folder brought its own `<ID>_SS_##.jpg` (Min, 2026-12-27): those are the
        // screenshots, and no frame is grabbed.
        const fromFolder = prefill?.screenshots?.length ?? 0;
        if (fromFolder > 0) log("info", autopilotLog.screenshotsFromFolder(label, fromFolder));
        const room = fromFolder > 0 ? 0 : Math.min(SAMPLE_SCREENSHOT_COUNT, VIDEO_MAX_SCREENSHOTS - screenshots.length);
        if (room > 0) {
          const shots = await control.captureSamples(room);
          if (!isStillOn()) return;
          if ("error" in shots) {
            log("warning", autopilotLog.screenshotsNotTaken(label, shots.error));
          } else {
            screenshots = [...screenshots, ...shots];
            setPendingScreenshots(screenshots);
            log("info", autopilotLog.screenshotsCaptured(label, shots.length));
          }
        }
        if (!thumbnail) {
          const frame = await control.captureFrameNumber(AUTOPILOT_THUMBNAIL_FRAME);
          if (!isStillOn()) return;
          if ("error" in frame) {
            log("warning", autopilotLog.thumbnailNotTaken(label, frame.error));
          } else {
            thumbnail = frame;
            setPendingThumbnail(frame);
            log("info", autopilotLog.thumbnailTaken(label, AUTOPILOT_THUMBNAIL_FRAME));
          }
        }
      }

      await delay(queue.autopilotPauseSeconds * 1000);
      if (!isStillOn()) return;
      save({ thumbnail, screenshots, categories });
    })();

    return () => {
      cancelled = true;
    };
    // Once per form: the form is keyed by its queue item, and this run reads the parsed
    // fields as they first arrived. Re-running on every change would capture and file twice.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAutopilot]);

  // The form itself. On Edit it is the Details tab, beside Personal (migration 0202); on
  // File a video it is the whole screen, and carries the personal rating and note itself
  // (saved with the filing, since there is no video yet to save them to one by one).
  // Its state lives up here, so switching tabs loses no unsaved change.
  const details = (
    <>
      <div className="grid grid-cols-2 gap-6 max-lg:grid-cols-1">
        <div className="flex flex-col gap-4">
          {/* Intake from a folder that contains meta data: where the files come from, and
              what the folder lacked. */}
          {!isEditing && prefill?.sourceFolder && (
            <div className="rounded-md border border-line bg-paper px-3 py-2 text-sm">
              {prefill.pickFolder !== undefined ? (
                <p className="text-ink">
                  Filing from <code className="break-all">{prefill.sourceFolder}</code>. The video file(s) move into the
                  library
                  {prefill.relatedFiles?.nfoFileName ? (
                    <>
                      , with <code className="break-all">{prefill.relatedFiles.nfoFileName}</code> beside them (renamed
                      like the video)
                    </>
                  ) : null}
                  .
                  {prefill.relatedFiles?.thumbnailFileName ? (
                    <>
                      {" "}
                      <code className="break-all">{prefill.relatedFiles.thumbnailFileName}</code> is{" "}
                      <strong>deleted</strong> once the video is saved — its picture is the thumbnail.
                    </>
                  ) : null}
                  {(prefill.relatedFiles?.sameNameFileNames ?? []).length > 0 ? (
                    <>
                      {" "}
                      Also moving, beside the video and renamed like it:{" "}
                      {(prefill.relatedFiles?.sameNameFileNames ?? []).map((name, index) => (
                        <span key={name}>
                          {index > 0 && ", "}
                          <code className="break-all">{name}</code>
                        </span>
                      ))}
                      .
                    </>
                  ) : null}{" "}
                  Other files in the folder are not touched.
                </p>
              ) : (
                <p className="text-ink">
                  Filing from <code className="break-all">{prefill.sourceFolder}</code>. Its video file(s) move into the
                  library with the .nfo beside them (named like the video); the pictures and anything else stay in the folder
                  {autoEraseSourceFolder ? (
                    <>, and once it is saved the folder is <strong>erased</strong> automatically</>
                  ) : eraseSourceFolder ? (
                    queueItem ? (
                      queue.eraseAfterFiling ? (
                        <>, and once it is saved the folder is <strong>erased</strong> (as chosen when the queue started)</>
                      ) : (
                        <>; the folder is kept (as chosen when the queue started)</>
                      )
                    ) : (
                      <>, and once it is saved you are asked whether to <strong>erase</strong> the folder</>
                    )
                  ) : null}
                  .
                </p>
              )}
              {(prefill.notes ?? []).length > 0 && (
                <ul className="mt-1 list-disc pl-5 text-xs text-muted">
                  {(prefill.notes ?? []).map((note) => (
                    <li key={note}>{note}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Only when filing, and only when there is something to pick — the Templates
              screen is where they are made. */}
          {!isEditing && prefillTemplates.length > 0 && (
            <label className="flex flex-col gap-1">
              <span className={LABEL_CLASS}>Custom view</span>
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
                onBlur={() => void recheckDuplicate()}
              />
              {!isEditing && duplicate && duplicate.videoCode === trimmedCode && (
                <span className="text-xs text-danger">
                  {duplicate.videoCode} is already in the library (“{duplicate.title}”) — Save will refuse it.{" "}
                  <button
                    type="button"
                    className="underline"
                    onClick={(event) => {
                      // Inside the label: keep the click from focusing the input.
                      event.preventDefault();
                      setDuplicatePrompt(duplicate);
                    }}
                  >
                    Open it…
                  </button>
                </span>
              )}
            </label>
            {duplicatePrompt && !isAutopilot && (
              <Modal
                title="Video ID already exists"
                onClose={() => answerDuplicatePrompt(false)}
                footer={
                  <div className="flex justify-end gap-2">
                    <Button variant="secondary" onClick={() => answerDuplicatePrompt(false)}>
                      No
                    </Button>
                    <Button onClick={() => answerDuplicatePrompt(true)}>Yes</Button>
                  </div>
                }
              >
                <div className="flex flex-col gap-3 text-sm text-ink">
                  <p>
                    <strong>{duplicatePrompt.videoCode}</strong> is already in the library as “{duplicatePrompt.title}”.
                  </p>
                  <p>Would you like to open the existing {duplicatePrompt.videoCode} in separate tab to check it?</p>
                </div>
              </Modal>
            )}
            <label className="flex flex-col gap-1">
              <span className={LABEL_CLASS}>Length</span>
              <input
                className={INPUT_CLASS}
                value={durationText}
                placeholder="1:30:05"
                onChange={(event) => {
                  setDurationText(event.target.value);
                  setIsLengthEdited(true);
                }}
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

          {/* Above the two fields it rewrites. Hidden when there are no combos — Meta Data
              is where they are made. On File a video and on Edit alike. */}
          {combos.length > 0 && (
            <div className="flex flex-col items-start gap-1">
              <Button size="sm" variant="secondary" onClick={() => setIsComboPickerOpen(true)}>
                Prefill Category/Tags Combo
              </Button>
              <span className="text-xs text-muted">
                Replaces both fields with a saved combo. Unlike a custom view, this overwrites what is there.
              </span>
            </div>
          )}

          <TokenPicker
            label="Categories"
            kind="category"
            hint={
              isEditing
                ? "What kind of video this is. Required — left empty, it is saved as MISC. Changing the first one moves the video's files to that category's folder."
                : "What kind of video this is. Required — left empty, it is filed as MISC. The first one is the folder it is filed into."
            }
            value={chosenCategories}
            onChange={setChosenCategories}
            options={categories.map((item) => item.name)}
            allowCreate
            createPlaceholder="Filter or add a category…"
          />
          <TokenPicker
            label="Tags"
            kind="tag"
            hint="What it is about."
            value={chosenTags}
            onChange={setChosenTags}
            options={tags.map((item) => item.name)}
            allowCreate
            createPlaceholder="Filter or add a tag…"
          />
          <TokenPicker
            label="Actors"
            kind="tag"
            hint="Who is in it, lead first. Pick a name already used or type a new one."
            value={chosenActors}
            onChange={setChosenActors}
            options={actorNames}
            allowCreate
            createPlaceholder="Filter or add an actor…"
          />

          {/* Filing only: saved with File video. On Edit these are the Personal tab. */}
          {!isEditing && (
            <>
              <div className="flex flex-col gap-1">
                <span className={LABEL_CLASS}>Personal rating</span>
                <StarRating
                  value={personalRating}
                  onChange={setPersonalRating}
                  disabled={isPending}
                  label="Personal rating for this video"
                />
                <span className="text-xs text-muted">Optional. Click the current star again to clear it.</span>
              </div>
              <label className="flex flex-col gap-1">
                <span className={LABEL_CLASS}>Personal note</span>
                <textarea
                  className={`${INPUT_CLASS} min-h-20`}
                  value={personalNote}
                  maxLength={VIDEO_PERSONAL_NOTE_MAX}
                  placeholder="Anything worth remembering about this video."
                  onChange={(event) => setPersonalNote(event.target.value)}
                />
                <span className="self-end text-xs text-muted tabular-nums">
                  {personalNote.length} / {VIDEO_PERSONAL_NOTE_MAX}
                </span>
              </label>
            </>
          )}
        </div>

        <div className="flex flex-col gap-4">
          {prefill && !video && (
            <NewPartsPanel
              parts={parts}
              order={partOrder}
              onOrderChange={setPartOrder}
              intakeFiles={intakeFiles}
              onAdd={(fileName) => void addPart(fileName)}
              onDrop={dropPart}
              videoCode={trimmedCode}
              categories={chosenCategories}
              libraryFolder={libraryFolder}
              disabled={isPending || isReadingPart}
            />
          )}
          {video && <EditCollections video={video} albums={albums} disabled={isPending} />}
          {video && (
            <VideoPartsPanel video={video} intakeFiles={intakeFiles} disabled={isPending} />
          )}
          {/* On Edit the pictures live on the Art tab (Min, 2026-12-28). */}
          {!video && prefill && (
            <PendingImages
              thumbnail={pendingThumbnail}
              screenshots={pendingScreenshots}
              frameSources={frameSources}
              isVr={isVr}
              disabled={isPending}
              onThumbnailChange={setPendingThumbnail}
              onScreenshotsChange={setPendingScreenshots}
              frameControl={frameControl}
            />
          )}
        </div>
      </div>

      {video && (
        <div className="mt-6 flex flex-wrap gap-2">
          <DeleteVideoButton video={video} disabled={isPending} />
        </div>
      )}
    </>
  );

  // Save and Back stay in reach on every tab and at any scroll (Min, 2026-12-28): a
  // sticky toolbar pinned to the page's top-right, not a floating-layer surface. It sticks
  // at `--shell-sticky-top` so the floating Home + bell + profile pill never covers it.
  const actions = (
    <div className="pointer-events-none sticky top-[var(--shell-sticky-top,0px)] z-20 mb-2 flex justify-end">
      <div className="pointer-events-auto flex flex-wrap gap-2 rounded-md border border-line bg-paper p-1.5 shadow-md">
        <Button
          variant="primary"
          disabled={
            isPending || isReadingPart || title.trim() === "" || durationSeconds === undefined || (!isEditing && partOrder.length === 0)
          }
          onClick={() => save()}
        >
          {isEditing ? "Save changes" : "File video"}
        </Button>
        <Button
          variant="secondary"
          disabled={isPending}
          onClick={() => leaveEditor(isEditing ? videoLibrarySectionHref("main") : videoLibrarySectionHref("intake"))}
        >
          {isEditing ? "Back to videos" : "Cancel"}
        </Button>
      </div>
    </div>
  );

  return (
    <div className={PAGE_CONTAINER}>
      {actions}
      {error && (
        <p role="alert" className="mb-4 rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink">
          {error}
        </p>
      )}
      {video !== undefined ? (
        <Tabs
          items={[
            { key: "details", label: "Details", content: details },
            {
              key: "art",
              label: "Art",
              content: (
                <div className="max-w-3xl pt-2">
                  <VideoImages
                    video={video}
                    screenshots={screenshots}
                    frameSources={frameSources}
                    disabled={isPending}
                  />
                </div>
              ),
            },
            {
              key: "personal",
              label: "Personal",
              content: (
                <div className="max-w-2xl pt-2">
                  <VideoPersonalPanel video={video} />
                </div>
              ),
            },
            {
              key: "bookmarks",
              label: `Bookmarks (${bookmarks.length})`,
              content: (
                <div className="pt-2">
                  <VideoBookmarkList
                    entries={bookmarks}
                    playPaths={{ [video.id]: partPaths }}
                    showNote={showBookmarkNote}
                  />
                </div>
              ),
            },
          ]}
        />
      ) : (
        details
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
  frameSources,
  isVr,
  disabled,
  onThumbnailChange,
  onScreenshotsChange,
  frameControl,
}: {
  thumbnail?: ImageUploadInput;
  screenshots: ImageUploadInput[];
  /** The intake parts the frame grabber can play. Empty when none is playable. */
  frameSources: FrameSource[];
  isVr: boolean;
  disabled: boolean;
  onThumbnailChange: (image: ImageUploadInput | undefined) => void;
  onScreenshotsChange: (images: ImageUploadInput[]) => void;
  /** Handed to the frame grabber, so Autopilot can capture without a click. */
  frameControl?: Ref<FrameGrabberControl>;
}) {
  const [error, setError] = useState<string>();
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

  return (
    <div className="flex flex-col gap-4">
      {/* One card, two tabs (Min, 2026-12-21): Thumbnail shows first; Screenshots is the second tab. */}
      <CollapsibleCard title="Thumbnail & screenshots" defaultOpen>
        <Tabs
          defaultActiveKey="thumbnail"
          items={[
            {
              key: "thumbnail",
              label: "Thumbnail",
              content: (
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
              ),
            },
            {
              key: "screenshots",
              label: `Screenshots (${screenshots.length} of ${VIDEO_MAX_SCREENSHOTS})`,
              content: (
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
              ),
            },
          ]}
        />
      </CollapsibleCard>

      <FrameGrabber
        sources={frameSources}
        isVr={isVr}
        disabled={disabled}
        screenshotsRemaining={VIDEO_MAX_SCREENSHOTS - screenshots.length}
        onError={setError}
        onUseAsThumbnail={(image) => onThumbnailChange(image)}
        onAddAsScreenshot={(image) => onScreenshotsChange([...screenshots, image])}
        onAddScreenshots={(images) => onScreenshotsChange([...screenshots, ...images])}
        controlRef={frameControl}
      />

      {(thumbnail || screenshots.length > 0) && (
        <p className="text-xs text-muted">These are saved when you press File video, after the files are moved.</p>
      )}
      {error && (
        <p role="alert" className="rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink">
          {error}
        </p>
      )}
    </div>
  );
}

/** Edit's ♡ toggle and "Add to album…" (migration 0196), saved at once like the pictures. */
function EditCollections({
  video,
  albums,
  disabled,
}: {
  video: Video;
  albums: VideoAlbumSummary[];
  disabled: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [isAlbumDialogOpen, setIsAlbumDialogOpen] = useState(false);

  function toggleFavorite() {
    startTransition(async () => {
      const result = await setFavoriteAction([video.id], !video.isFavorite);
      notifyResult(result, video.isFavorite ? "Removed from Favorites" : "Added to Favorites", "change the favourites");
      if (result.ok) router.refresh();
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm" variant="secondary" disabled={disabled || isPending} onClick={toggleFavorite}>
        {/* A state glyph: a bare TreeIcon, outline vs solid. */}
        <TreeIcon name={video.isFavorite ? "heart-filled" : "heart"} className={`mr-1.5 h-4 w-4 ${video.isFavorite ? "text-brass-dark" : ""}`} />
        {video.isFavorite ? "In Favorites" : "Add to Favorites"}
      </Button>
      <Button size="sm" variant="secondary" disabled={disabled} onClick={() => setIsAlbumDialogOpen(true)}>
        Add to album…
      </Button>
      {isAlbumDialogOpen && (
        <VideoLibraryAlbumDialog
          videoIds={[video.id]}
          subject={video.title}
          albums={albums}
          onClose={() => setIsAlbumDialogOpen(false)}
        />
      )}
    </div>
  );
}

/**
 * Edit's Delete, with the same confirmation as the list's row action (Home and Library
 * Entries): unticked moves the entry to Recycled Videos and leaves the files; ticked
 * removes the entry, every part and its screenshots for good. Either way the form is
 * gone afterwards, so its tab closes back to the one that opened it (the module's home
 * screen outside the one-screen shell).
 */
function DeleteVideoButton({ video, disabled }: { video: Video; disabled: boolean }) {
  const router = useRouter();
  const moduleTabs = useModuleTabs();
  const [isPending, startTransition] = useTransition();
  const [isOpen, setIsOpen] = useState(false);
  const [alsoDeleteFile, setAlsoDeleteFile] = useState(false);
  const [error, setError] = useState<string>();

  function confirmDelete() {
    setError(undefined);
    startTransition(async () => {
      const result = await deleteVideoAction(video.id, alsoDeleteFile);
      notifyResult(result, alsoDeleteFile ? "Video deleted" : "Video moved to the bin", "delete the video");
      if (!result.ok) {
        setError(result.error ?? "Could not delete that video.");
        return;
      }
      // Files that could not be removed: the entry is gone, so say which stayed behind.
      if (result.message?.startsWith("Deleted, but")) notifyWarning(result.message);
      if (moduleTabs) moduleTabs.closeCurrentTab();
      else router.push(videoLibrarySectionHref("main"));
    });
  }

  return (
    <>
      <Button
        variant="danger"
        className="ml-auto"
        disabled={disabled || isPending}
        onClick={() => {
          setAlsoDeleteFile(false);
          setError(undefined);
          setIsOpen(true);
        }}
      >
        Delete
      </Button>
      {isOpen && (
        <Modal
          title="Delete this video?"
          onClose={() => {
            if (!isPending) setIsOpen(false);
          }}
          footer={
            <div className="flex justify-end gap-2">
              <Button variant="secondary" disabled={isPending} onClick={() => setIsOpen(false)}>
                Cancel
              </Button>
              <Button variant="danger" disabled={isPending} onClick={confirmDelete}>
                {isPending ? "Deleting…" : alsoDeleteFile ? "Delete for good" : "Move to bin"}
              </Button>
            </div>
          }
        >
          <div className="flex flex-col gap-3 text-sm">
            <p className="text-ink">
              <strong>{video.title}</strong>
              {video.videoCode !== "" && ` (${video.videoCode})`}
            </p>

            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                checked={alsoDeleteFile}
                disabled={isPending}
                onChange={(event) => setAlsoDeleteFile(event.target.checked)}
                className="mt-0.5 size-4 accent-[var(--brass)]"
              />
              <span className="text-ink">
                {video.files.length === 1 ? (
                  <>
                    Also delete the file <code className="break-all">{video.files[0].relativePath}</code>
                  </>
                ) : (
                  <>Also delete the {video.files.length} files</>
                )}
              </span>
            </label>
            {video.files.length > 1 && (
              <ul className="ml-6 list-disc text-xs text-muted">
                {video.files.map((file) => (
                  <li key={file.id}>
                    <code className="break-all">{file.relativePath}</code>
                  </li>
                ))}
              </ul>
            )}

            <p className="text-xs text-muted">
              {alsoDeleteFile
                ? `The entry, ${video.files.length === 1 ? "the video file" : `all ${video.files.length} video files`} (${formatBytes(video.fileSizeBytes)}) and its screenshots are removed permanently. This cannot be undone.`
                : "The entry moves to Recycled Videos and the files stay where they are, so it can be restored."}
            </p>

            {error && (
              <p role="alert" className="rounded-md border border-line bg-paper px-3 py-2 text-ink">
                {error}
              </p>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}

/** One file the frame grabber can play. */
export interface FrameSource {
  label: string;
  /** Full server path. */
  path: string;
}

/**
 * What the frame grabber can do without a click, for Autopilot. Each resolves to the
 * picture(s), or the reason there are none.
 */
export interface FrameGrabberControl {
  /** `count` frames from random points of the shown part (`sampleFrameTimes`). */
  captureSamples(count: number): Promise<ImageUploadInput[] | { error: string }>;
  /** The frame with this number from the start (`frameNumberTime`). */
  captureFrameNumber(frameNumber: number): Promise<ImageUploadInput | { error: string }>;
}

const NO_PLAYABLE_PART = "No part of this video plays in the browser, so no frame can be captured.";

/**
 * "Use a frame from the video": a plain `<video>` of one part (a picker when there are
 * several), and buttons that turn the paused frame into the thumbnail or a screenshot —
 * or, with "Capture 2 sample screenshots automatically" (Min, 2026-12-22), seek to two
 * random points themselves and add both. Shared by New (intake parts) and Edit (library
 * parts); what happens to the grabbed pictures is the caller's.
 */
function FrameGrabber({
  sources: allSources,
  isVr,
  disabled,
  screenshotsRemaining,
  onError,
  onUseAsThumbnail,
  onAddAsScreenshot,
  onAddScreenshots,
  controlRef,
}: {
  sources: FrameSource[];
  isVr: boolean;
  disabled: boolean;
  /** Screenshot slots still free. */
  screenshotsRemaining: number;
  onError: (message: string | undefined) => void;
  onUseAsThumbnail: (image: ImageUploadInput) => void;
  onAddAsScreenshot: (image: ImageUploadInput) => void;
  /** The sample screenshots, all at once. */
  onAddScreenshots: (images: ImageUploadInput[]) => void;
  controlRef?: Ref<FrameGrabberControl>;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [sourceIndex, setSourceIndex] = useState(0);
  const [isCapturing, setIsCapturing] = useState(false);
  const screenshotsFull = screenshotsRemaining <= 0;
  // Only parts a browser can play: an AVI (2026-12-07) has no frame to grab here.
  const sources = allSources.filter((source) => isPlayableVideoFileName(source.path));

  async function captureSamples(count: number): Promise<ImageUploadInput[] | { error: string }> {
    const element = videoRef.current;
    if (!element) return { error: NO_PLAYABLE_PART };
    try {
      await whenMetadataLoaded(element);
      return await captureFramesAt(element, sampleFrameTimes(element.duration, count));
    } catch (caught) {
      return { error: messageOf(caught, "The frames could not be captured.") };
    }
  }

  async function captureFrameNumber(frameNumber: number): Promise<ImageUploadInput | { error: string }> {
    const element = videoRef.current;
    if (!element) return { error: NO_PLAYABLE_PART };
    try {
      await whenMetadataLoaded(element);
      const captured = await captureFramesAt(element, [frameNumberTime(frameNumber, element.duration)]);
      if ("error" in captured) return captured;
      return captured[0] ?? { error: "The frame could not be captured." };
    } catch (caught) {
      return { error: messageOf(caught, "The frame could not be captured.") };
    }
  }

  useImperativeHandle(controlRef, () => ({ captureSamples, captureFrameNumber }));

  async function captureSampleScreenshots() {
    onError(undefined);
    setIsCapturing(true);
    const captured = await captureSamples(Math.min(SAMPLE_SCREENSHOT_COUNT, screenshotsRemaining));
    setIsCapturing(false);
    if ("error" in captured) onError(captured.error);
    else onAddScreenshots(captured);
  }
  if (allSources.length > 0 && sources.length === 0) {
    return (
      <p className="text-xs text-muted">
        No frame can be grabbed: {videoContainerOf(allSources[0].path)?.label ?? "this"} files {UNPLAYABLE_VIDEO_NOTE}.
        Upload a thumbnail or screenshots instead.
      </p>
    );
  }
  if (sources.length === 0) return null;
  const source = sources[Math.min(sourceIndex, sources.length - 1)];

  function grab(): ImageUploadInput | undefined {
    onError(undefined);
    const grabbed = grabVideoFrame(videoRef.current);
    if ("error" in grabbed) {
      onError(grabbed.error);
      return undefined;
    }
    return grabbed;
  }

  return (
    <CollapsibleCard title="Use a frame from the video" defaultOpen>
      <div className="flex flex-col gap-3">
        <p className="text-xs text-muted">
          Play or scrub to the frame you want, pause, then use it.
          {isVr && " A VR video shows its raw frame here — both eyes, unwarped."}
        </p>
        {sources.length > 1 && (
          <select
            className={INPUT_CLASS}
            value={String(sourceIndex)}
            aria-label="Which part to take a frame from"
            onChange={(event) => setSourceIndex(Number(event.target.value))}
          >
            {sources.map((entry, index) => (
              <option key={entry.path} value={String(index)}>
                {entry.label}
              </option>
            ))}
          </select>
        )}
        <video
          key={source.path}
          ref={videoRef}
          src={videoStreamUrl(source.path)}
          controls
          preload="metadata"
          playsInline
          className="w-full rounded border border-line bg-black"
        />
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="secondary"
            disabled={disabled || isCapturing}
            onClick={() => {
              const image = grab();
              if (image) onUseAsThumbnail(image);
            }}
          >
            Use frame as thumbnail
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={disabled || isCapturing || screenshotsFull}
            onClick={() => {
              const image = grab();
              if (image) onAddAsScreenshot(image);
            }}
          >
            Add frame as screenshot
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={disabled || isCapturing || screenshotsFull}
            onClick={() => void captureSampleScreenshots()}
          >
            {isCapturing ? "Capturing…" : `Capture ${SAMPLE_SCREENSHOT_COUNT} sample screenshots automatically`}
          </Button>
        </div>
        {screenshotsRemaining === 1 && (
          <p className="text-xs text-muted">Only one screenshot slot is free, so the sample takes one frame.</p>
        )}
      </div>
    </CollapsibleCard>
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
  frameSources,
  disabled,
}: {
  video: Video;
  screenshots: VideoScreenshot[];
  /** The library parts the frame grabber can play. Empty when unplayable. */
  frameSources: FrameSource[];
  disabled: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const busy = disabled || isPending;
  const screenshotsFull = screenshots.length >= VIDEO_MAX_SCREENSHOTS;
  // The Art tab mounts on click, so this asks the library folder each time it is opened:
  // a file deleted or moved outside the app is named here, and never handed to the frame
  // grabber's player. `undefined` while the check is out.
  const [missing, setMissing] = useState<MissingVideoPart[]>();
  useEffect(() => {
    let isCurrent = true;
    void findMissingPartsAction(video.id).then((result) => {
      if (!isCurrent) return;
      if (result.ok) setMissing(result.missing ?? []);
      else {
        setMissing([]);
        setError(result.error ?? "Could not check the video's files.");
      }
    });
    return () => {
      isCurrent = false;
    };
  }, [video.id, video.updatedAt]);
  const missingIds = new Set((missing ?? []).map((part) => part.fileId));
  // `frameSources` are the parts in play order, one per `video.files` entry.
  const presentSources = frameSources.filter((_, index) => !missingIds.has(video.files[index]?.id ?? -1));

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

  /** The sample screenshots, saved one after another; the first refusal stops the rest. */
  function addScreenshots(images: ImageUploadInput[]) {
    setError(undefined);
    startTransition(async () => {
      let added = 0;
      for (const image of images) {
        const result = await addScreenshotAction(video.id, image);
        if (!result.ok) {
          notifyResult(result, "Screenshot added", "add the screenshot");
          setError(result.error ?? "Could not add the screenshot.");
          break;
        }
        added += 1;
      }
      if (added > 0) notifySuccess(`${added} sample screenshot${added === 1 ? "" : "s"} added`);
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

  return (
    <div className="flex flex-col gap-4">
      {/* One card, two tabs, as on New (Min, 2026-12-21): Thumbnail shows first. */}
      <CollapsibleCard title="Thumbnail & screenshots" defaultOpen>
        <Tabs
          defaultActiveKey="thumbnail"
          items={[
            {
              key: "thumbnail",
              label: "Thumbnail",
              content: (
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
              ),
            },
            {
              key: "screenshots",
              label: `Screenshots (${screenshots.length} of ${VIDEO_MAX_SCREENSHOTS})`,
              content: (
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
              ),
            },
          ]}
        />
      </CollapsibleCard>

      {missing === undefined ? (
        video.files.length > 0 && <p className="text-xs text-muted">Checking the video file…</p>
      ) : (
        <>
          {missing.length > 0 && (
            <ul role="alert" className="flex flex-col gap-1 rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink">
              {missing.map((part) => (
                <li key={part.fileId} className="break-all">
                  <code>{part.relativePath}</code> file no longer there.
                </li>
              ))}
            </ul>
          )}
          {video.files.length === 0 && (
            <p className="text-sm text-muted">This video has no file, so no frame can be taken. Add one in the File card.</p>
          )}
        </>
      )}

      {missing !== undefined && (
      <FrameGrabber
        sources={presentSources}
        isVr={video.isVr}
        disabled={busy}
        screenshotsRemaining={VIDEO_MAX_SCREENSHOTS - screenshots.length}
        onError={setError}
        onUseAsThumbnail={(image) => run(() => setThumbnailAction(video.id, image), "Thumbnail saved", "save the thumbnail")}
        onAddAsScreenshot={(image) => run(() => addScreenshotAction(video.id, image), "Screenshot added", "add the screenshot")}
        onAddScreenshots={addScreenshots}
      />
      )}

      {error && (
        <p role="alert" className="rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink">
          {error}
        </p>
      )}
    </div>
  );
}
