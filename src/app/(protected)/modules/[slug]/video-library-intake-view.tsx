"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ViewModeSwitch, type ViewModeOption } from "@/components/view-mode-switch";
import { PAGE_CONTAINER } from "../../page-container";
import { VideoLibraryIntakeFolder } from "./video-library-intake-folder";
import { VideoLibraryIntakeInstructions } from "./video-library-intake-instructions";
import type { VideoTaxonomyCombo } from "@/lib/video-library/combos";
import type { VideoTaxonomyItem } from "@/lib/video-library/types";
import { VideoLibraryIntakePick } from "./video-library-intake-pick";
import { VideoLibraryIntakeQueue } from "./video-library-intake-queue";
import { VideoLibraryServerAutopilot } from "./video-library-intake-server-autopilot";
import { VideoLibraryIntakeShorts } from "./video-library-intake-shorts";
import { VideoLibraryIntakeUpload } from "./video-library-intake-upload";
import { VideoLibraryIntakeUploadMany } from "./video-library-intake-upload-many";
import { videoLibraryNewHref } from "./video-library-sections";

// Video Library → Intake: where new videos come from.
//
// - "Intake from a folder" (first, the default): pick a folder anywhere on the NAS; its
//   video file(s), <ID>.nfo and fanart.jpg fill the New Video form (2026-12-07).
// - "Pick files on the NAS" (2026-12-10): browse inside the intake folder and tick video
//   file(s); their <ID>.nfo and <ID>.jpg are found by ID.
// - "Upload a file": send a video from this device into the intake folder, then open the
//   New Video form for it.
// - "Upload several files" (2026-12-29): send many videos from this device, then file
//   them all at once under one category (Short Video by default) and one set of tags.
//
// Each panel opens with its own Instruction card (Min, 2026-12-10).
//
// The intake queue (2026-12-17) shows under "Intake from a folder" and "Pick files on
// the NAS": one queue for both, filed one after another through the New Video form.
//
// The "NAS intake folder" list was removed (Min, 2026-12-09): the folder browser starts
// in the intake folder, so it covers the same files.
//
// Narrow: the Source switch becomes a dropdown; each panel is full width.

/**
 * A `ViewModeSwitch`, not tabs: each is just a way to the same form — except "shorts"
 * (2026-12-11), which files many clips with no form at all.
 */
type IntakeSource = "folder" | "pick" | "shorts" | "upload" | "upload-many";

const SOURCE_OPTIONS: readonly ViewModeOption<IntakeSource>[] = [
  {
    key: "folder",
    label: "Intake from a folder",
    hint: "Pick a release folder on the NAS: its video file(s), <ID>.nfo and <ID>.jpg (or fanart.jpg) fill the form",
  },
  {
    key: "pick",
    label: "Pick files on the NAS",
    hint: "Tick video file(s) inside the intake folder: their <ID>.nfo and <ID>.jpg are found by the video ID",
  },
  {
    key: "shorts",
    label: "Short videos (several at once)",
    hint: "Tick many clips inside the intake folder: each becomes its own video, titled by its file name, with the tags you set",
  },
  { key: "upload", label: "Upload a file", hint: "Send a video from this device into the intake folder" },
  {
    key: "upload-many",
    label: "Upload several files",
    hint: "Send many videos from this device, then file them all under one category and one set of tags",
  },
];

export function VideoLibraryIntakeView({
  intakeFolder,
  isLibraryConfigured,
  categories,
  tags,
  combos,
  eraseSourceFolder,
  autoEraseSourceFolder,
  intakeQueueLimit,
  autopilotPauseSeconds,
  previewAutoplay,
}: {
  intakeFolder: string;
  isLibraryConfigured: boolean;
  /** For the short-video batch's pickers. */
  categories: VideoTaxonomyItem[];
  tags: VideoTaxonomyItem[];
  combos: VideoTaxonomyCombo[];
  /** The intake queue (2026-12-17): whether Start asks about erasing, and its limit. */
  eraseSourceFolder: boolean;
  /** "Automatic Delete source folder" (2026-12-21): Start erases with no question. */
  autoEraseSourceFolder: boolean;
  intakeQueueLimit: number;
  /** Configuration → Intake → Autopilot pause, handed to Autopilot start. */
  autopilotPauseSeconds: number;
  /** "Autoplay when preview video file": the short-video list's ▶ previews. */
  previewAutoplay: boolean;
}) {
  const router = useRouter();
  const [source, setSource] = useState<IntakeSource>("folder");

  if (intakeFolder === "") {
    return (
      <div className={PAGE_CONTAINER}>
        <p className="rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink">
          No intake folder is set. An administrator can set one in Video Library → Configuration.
        </p>
      </div>
    );
  }

  return (
    <div className={PAGE_CONTAINER}>
      <div className="flex flex-col gap-4">
        <ViewModeSwitch
          options={SOURCE_OPTIONS}
          value={source}
          onChange={setSource}
          label="Source"
          // A dropdown on a phone rather than cramped segments (the desktop keeps the
          // segmented row).
          compact="select"
        />

        {source === "folder" && (
          <div className="flex flex-col gap-3">
            <VideoLibraryIntakeInstructions source="folder" />
            <VideoLibraryIntakeFolder
              startFolder={intakeFolder}
              isLibraryConfigured={isLibraryConfigured}
              queueLimit={intakeQueueLimit}
            />
          </div>
        )}
        {source === "pick" && <VideoLibraryIntakePick
            intakeFolder={intakeFolder}
            isLibraryConfigured={isLibraryConfigured}
            queueLimit={intakeQueueLimit}
          />}
        {(source === "folder" || source === "pick") && (
          <VideoLibraryIntakeQueue
            eraseSourceFolder={eraseSourceFolder}
            autoEraseSourceFolder={autoEraseSourceFolder}
            limit={intakeQueueLimit}
            autopilotPauseSeconds={autopilotPauseSeconds}
            isLibraryConfigured={isLibraryConfigured}
            categories={categories}
          />
        )}
        {/* The server's run (2026-12-22): on every Intake source, since it runs whatever is on screen. */}
        <VideoLibraryServerAutopilot queueLimit={intakeQueueLimit} />
        {source === "shorts" && (
          <VideoLibraryIntakeShorts
            intakeFolder={intakeFolder}
            previewAutoplay={previewAutoplay}
            isLibraryConfigured={isLibraryConfigured}
            categories={categories}
            tags={tags}
            combos={combos}
          />
        )}
        {source === "upload" && (
          <div className="flex flex-col gap-3">
            <VideoLibraryIntakeInstructions source="upload" />
            <VideoLibraryIntakeUpload
              onUploaded={(fileName) => {
                if (isLibraryConfigured) router.push(videoLibraryNewHref([fileName]));
                else router.refresh();
              }}
            />
          </div>
        )}
        {source === "upload-many" && (
          <VideoLibraryIntakeUploadMany
            isLibraryConfigured={isLibraryConfigured}
            categories={categories}
            tags={tags}
            combos={combos}
          />
        )}
      </div>
    </div>
  );
}
