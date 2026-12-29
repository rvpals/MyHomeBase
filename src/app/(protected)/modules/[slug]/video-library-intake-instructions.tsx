"use client";

import type { ReactNode } from "react";
import { CollapsibleCard } from "@/components/collapsible-card";
import { VIDEO_EXTENSIONS_TEXT } from "@/lib/video/formats";

// Video Library → Intake: one "Instruction" card per source (Min, 2026-12-10) — what
// the source is for, the steps, the naming it expects, what fills the form, what happens
// to the files, and a worked example. Closed by default; the card remembers being opened.
//
// The rules described here are the library's (`folder-intake.ts`, `prefillFromIntake*`,
// `fileVideoFrom*`). When one of those changes, change its card too.
//
// Route-local: the text belongs to this screen only.
//
// Narrow: the card is full width; the example trees scroll sideways inside their box
// rather than widening the page.

export type IntakeInstructionSource = "folder" | "upload" | "upload-many" | "pick" | "shorts";

function Heading({ children }: { children: ReactNode }) {
  return <h3 className="mt-2 text-sm font-medium text-ink first:mt-0">{children}</h3>;
}

function Example({ children }: { children: string }) {
  return (
    <pre className="overflow-x-auto rounded-md border border-line bg-paper px-3 py-2 text-xs leading-relaxed text-ink">
      {children}
    </pre>
  );
}

const LIST_CLASS = "flex list-disc flex-col gap-1 pl-5";
const STEPS_CLASS = "flex list-decimal flex-col gap-1 pl-5";

function FolderInstructions() {
  return (
    <>
      <p>
        For a <strong>release folder</strong>: one folder holding one video — its video file(s), an <code>.nfo</code> and a
        cover picture. The folder can be anywhere on the NAS.
      </p>

      <Heading>Steps</Heading>
      <ol className={STEPS_CLASS}>
        <li>
          <strong>Choose a folder…</strong>, open the release folder itself, then <strong>Use this folder</strong>.
        </li>
        <li>Check what was found: the video ID, the title, the .nfo, the thumbnail and the video files.</li>
        <li>
          <strong>File it</strong> opens the File a video form, already filled in. Change anything, pick a category, then
          save.
        </li>
      </ol>

      <Heading>What the folder should look like</Heading>
      <ul className={LIST_CLASS}>
        <li>
          Folder name: <code>&lt;ID&gt; [Studio] - &lt;title&gt;</code>. The <code>[Studio]</code> part is ignored; both it
          and the <code> - title</code> are optional.
        </li>
        <li>
          Every video file ({VIDEO_EXTENSIONS_TEXT}) at the top of the folder becomes a part, in name order (2 before 10).
        </li>
        <li>
          <code>&lt;ID&gt;.nfo</code> — or the folder&apos;s only .nfo.
        </li>
        <li>
          <code>&lt;ID&gt;.jpg</code> for the thumbnail — or <code>fanart.jpg</code> when there is none.
        </li>
      </ul>

      <Heading>What fills the form</Heading>
      <ul className={LIST_CLASS}>
        <li>Video ID: from the folder name (else guessed from the first video file&apos;s name).</li>
        <li>Title: the folder name&apos;s text after &quot; - &quot;, else the .nfo&apos;s title.</li>
        <li>
          Description: the .nfo&apos;s title, tagline, plot, genres and actors as <code>key = value</code> lines.
        </li>
        <li>Tags: the .nfo&apos;s genres. Actors: its actor names and artists.</li>
        <li>Thumbnail: the picture, shrunk.</li>
      </ul>

      <Heading>What happens to the files</Heading>
      <ul className={LIST_CLASS}>
        <li>
          The video file(s) move into the library, to <code>&lt;Category&gt;/&lt;ID prefix&gt;/&lt;ID&gt;.mp4</code> (no
          category picked = MISC).
        </li>
        <li>The .nfo moves beside them, renamed like the video.</li>
        <li>The pictures and anything else stay in the folder.</li>
        <li>If the save fails, every moved file goes back.</li>
      </ul>

      <QueueInstructions source="folder" />

      <Heading>Example</Heading>
      <Example>{`/volume1/drop/ABP-073 [Prestige] - Summer story/
    ABP-073.mp4
    ABP-073.nfo
    ABP-073.jpg`}</Example>
      <p>
        Video ID <code>ABP-073</code>, title <em>Summer story</em>, thumbnail from ABP-073.jpg. Filed under the category
        Drama it becomes <code>Drama/ABP/ABP-073.mp4</code> and <code>Drama/ABP/ABP-073.nfo</code>; ABP-073.jpg stays in the
        folder.
      </p>
      <Example>{`ABP-073 - Two parts/
    ABP-073-1.mp4
    ABP-073-2.mp4
    ABP-073.nfo`}</Example>
      <p>
        One video with two parts: <code>ABP-073-part1.mp4</code>, <code>ABP-073-part2.mp4</code> and one{" "}
        <code>ABP-073.nfo</code>.
      </p>
    </>
  );
}

/** The queue (2026-12-17): the same for both screens it lives on, bar how items are added. */
function QueueInstructions({ source }: { source: "folder" | "pick" }) {
  return (
    <>
      <Heading>Several videos: the queue</Heading>
      <ol className={STEPS_CLASS}>
        {source === "folder" ? (
          <li>
            <strong>Queue several folders…</strong>: open the folder holding the release folders, tick each one (the
            filter and <em>Tick all shown</em> help), then <strong>Add to queue</strong>. Or choose one folder and press{" "}
            <strong>Add to queue</strong> instead of File it.
          </li>
        ) : (
          <li>
            Press <strong>Queue several files</strong>, tick the video files (<em>Tick all shown</em> helps), then{" "}
            <strong>Add to queue</strong> — each ticked file goes in as its own video. The ticks clear, ready for the next.
            A video in parts is filed on its own with <strong>Choose files for single entry</strong>.
          </li>
        )}
        <li>
          The <strong>Queue</strong> card below lists everything waiting on its <strong>Queue Items</strong> tab, each
          marked #1 of N — folders and picked files together, up to the limit set in Configuration.{" "}
          <strong>Remove</strong> takes one out; a folder or file already queued is refused.
        </li>
        <li>
          <strong>Start queue</strong> opens the File a video form for the first one. Save it and the next one&apos;s form
          opens straight away; <strong>Skip</strong> leaves one unfiled, <strong>Stop queue</strong> keeps the rest for later.
        </li>
        <li>
          <strong>Autopilot start</strong> runs the same queue with no clicks. Each form fills from what was parsed, takes
          two sample screenshots (plus a thumbnail from the 5th frame when the folder had none), waits the{" "}
          <em>Autopilot pause</em> set in Configuration, then files itself. A video that can&apos;t be filed is logged and
          skipped. <strong>Stop autopilot</strong> ends it, and at the end you see{" "}
          <em>&ldquo;Autopilot is done for N entries.&rdquo;</em>
        </li>
        <li>
          <strong>Autopilot on server</strong> does the same on the app server, so you can minimise or close this page.
          The queued videos move to the server, and the <strong>Autopilot on server</strong> card below shows its log —
          from any tab or device. Its screenshots come from ffmpeg (set in Configuration if it isn&apos;t found).
        </li>
        <li>
          With <em>Erase source folder after intake</em> on, Start (or Autopilot start) asks once whether to erase each
          folder after its video is filed. Picked files are never erased.
        </li>
        <li>
          While it runs, messages go to the Queue card&apos;s <strong>Log</strong> tab instead of popping up. After the last
          one you are back here, with the Log tab showing the whole run. The queue lives in this browser tab only.
        </li>
      </ol>
    </>
  );
}

function UploadInstructions() {
  return (
    <>
      <p>
        For a video on <strong>this device</strong> (a phone, a laptop) rather than on the NAS. It is copied into the
        intake folder, then filed like any other intake file.
      </p>

      <Heading>Steps</Heading>
      <ol className={STEPS_CLASS}>
        <li>Drag a video onto the box, or click it to choose one. One file at a time, {VIDEO_EXTENSIONS_TEXT}.</li>
        <li>Wait for the bar to finish. The file lands in the intake folder under its own name.</li>
        <li>The File a video form opens for it. Check the guesses, pick a category, then save.</li>
      </ol>

      <Heading>What fills the form (all guesses from the file name)</Heading>
      <ul className={LIST_CLASS}>
        <li>
          Video ID: letters then digits anywhere in the name, with the dash put back — <code>abp073</code> →{" "}
          <code>ABP-073</code>.
        </li>
        <li>Title: the name without its extension.</li>
        <li>
          Description: the text in the first <code>( … )</code>.
        </li>
        <li>
          VR: ticked when the file&apos;s header says so, or the name carries 180, 360, VR, SBS, LR, TB, 3DH or OU.
        </li>
        <li>Length: read from the file&apos;s header.</li>
      </ul>

      <Heading>What happens to the file</Heading>
      <ul className={LIST_CLASS}>
        <li>Saving moves it from the intake folder into the library, renamed to the video ID.</li>
        <li>A file already in the intake folder with the same name is refused — rename yours and upload again.</li>
        <li>Bigger files: copy them into the NAS intake folder and use Pick files on the NAS instead.</li>
      </ul>

      <Heading>Example</Heading>
      <Example>{`[HD] abp-073 (hotel room) 180.mp4`}</Example>
      <p>
        Video ID <code>ABP-073</code>, description <em>hotel room</em>, VR ticked (the 180). Filed under Drama it becomes{" "}
        <code>Drama/ABP/ABP-073.mp4</code>.
      </p>
    </>
  );
}

function PickInstructions() {
  return (
    <>
      <p>
        For a folder holding <strong>many videos side by side</strong>, each with its own .nfo and picture. You pick the
        video file; its related files are found by its video ID. Only folders inside the intake folder can be opened.
      </p>

      <Heading>Steps</Heading>
      <ol className={STEPS_CLASS}>
        <li>Open folders from the list (Up and the path above it go back). Only video files are listed.</li>
        <li>
          Type in the filter to narrow a long list — every word must appear in the name: <code>abp 4444</code>.
        </li>
        <li>
          Press <strong>Choose files for single entry</strong> and tick the video file. Tick several only when they are
          the <strong>parts of one video</strong> — they play in the order ticked (1., 2., …).
        </li>
        <li>Check the .nfo and picture found for it, then <strong>File it</strong>. Check the form, pick a category, save.</li>
      </ol>

      <Heading>How the files must be named</Heading>
      <ul className={LIST_CLASS}>
        <li>
          Video: <code>&lt;ID&gt; (description).mp4</code> — or .mkv, .avi and the other types the app plays.
        </li>
        <li>
          Related files: <code>&lt;ID&gt;.nfo</code> and <code>&lt;ID&gt;.jpg</code> (or .jpeg) in the same folder.
        </li>
        <li>
          The match ignores case and the separator (<code>ABP-4444</code>, <code>abp4444</code>, <code>ABP_4444</code>), and
          prefers the exact name over a longer one like <code>ABP-4444-poster.jpg</code>. A longer ID never matches —{" "}
          <code>ABP-44440.jpg</code> is not ABP-4444&apos;s.
        </li>
        <li>
          <code>fanart.jpg</code> is never used here: in a shared folder it belongs to no one video.
        </li>
      </ul>

      <Heading>What fills the form</Heading>
      <ul className={LIST_CLASS}>
        <li>Video ID: from the file name.</li>
        <li>
          Description: the <code>( … )</code> text first, then the .nfo&apos;s <code>key = value</code> lines after a blank
          line.
        </li>
        <li>Title: the .nfo&apos;s title, else the ( … ) text.</li>
        <li>Tags: the .nfo&apos;s genres. Actors: its actor names and artists.</li>
        <li>Thumbnail: the &lt;ID&gt;.jpg, shrunk.</li>
      </ul>

      <Heading>What happens to the files</Heading>
      <ul className={LIST_CLASS}>
        <li>The video file(s) move into the library, renamed to the video ID.</li>
        <li>The .nfo moves beside them, renamed like the video.</li>
        <li>
          The <code>&lt;ID&gt;.jpg</code> is <strong>deleted</strong> once the video is saved — for good, not to a recycle
          bin. Its picture is already the thumbnail.
        </li>
        <li>Every other file in the folder — the other videos and their files — is not touched.</li>
        <li>If the save fails, nothing is deleted and every moved file goes back.</li>
      </ul>

      <QueueInstructions source="pick" />

      <Heading>Example</Heading>
      <Example>{`Intake folder / Drop /
    ABP-4444 (my description for this video file).mp4
    ABP-4444.nfo
    ABP-4444.jpg
    ABP-4445 (another video).mkv
    ABP-4445.nfo
    ABP-4445.jpg`}</Example>
      <p>
        Tick <code>ABP-4444 (my description for this video file).mp4</code>: video ID <code>ABP-4444</code>, description
        starting <em>my description for this video file</em>, then the lines from ABP-4444.nfo, thumbnail from
        ABP-4444.jpg. Filed under Drama it becomes <code>Drama/ABP/ABP-4444.mp4</code> and{" "}
        <code>Drama/ABP/ABP-4444.nfo</code>; ABP-4444.jpg is deleted; the three ABP-4445 files stay where they are.
      </p>
    </>
  );
}

function ShortsInstructions() {
  return (
    <>
      <p>
        For <strong>many short clips</strong> at once. Every ticked file becomes its own video, all sharing one category
        and one set of tags. There is no form, no video ID and no thumbnail. Only folders inside the intake folder can be
        opened.
      </p>

      <Heading>Steps</Heading>
      <ol className={STEPS_CLASS}>
        <li>Open the folder holding the clips (Up and the path above it go back). Only video files are listed.</li>
        <li>
          Narrow the list with the filter if you like, then tick files — <strong>Tick all shown</strong> ticks every file
          the filter lets through.
        </li>
        <li>
          Check the category (<strong>Short Video</strong> is already chosen) and add the tags these files share — or use{" "}
          <strong>Prefill Category/Tags Combo</strong>.
        </li>
        <li>
          <strong>File them.</strong> The filed files leave the list; tick the next group and give it its own tags.
        </li>
      </ol>

      <Heading>What each video gets</Heading>
      <ul className={LIST_CLASS}>
        <li>Title: the file name without its extension. No video ID, no description.</li>
        <li>Length: read from the file. VR: only when the file says so itself.</li>
        <li>Categories and tags: the ones chosen here. A new tag or category is created.</li>
        <li>No thumbnail and no screenshots — add one later on Edit if you want.</li>
      </ul>

      <Heading>What happens to the files</Heading>
      <ul className={LIST_CLASS}>
        <li>
          Each file moves into the library under its own name: <code>Short Video/MISC/&lt;file name&gt;</code>. A name
          already taken there gets <code>-2</code>.
        </li>
        <li>Files are filed one by one: one that fails stays in the intake folder and is listed with the reason.</li>
        <li>Nothing is checked for duplicates.</li>
      </ul>

      <Heading>Example</Heading>
      <Example>{`Intake folder / Shorts /
    IMG_0001.mp4
    IMG_0002.mp4
    beach day.mp4`}</Example>
      <p>
        Tick all three, add the tag <em>Holiday</em>, File 3 videos: three videos titled <em>IMG_0001</em>,{" "}
        <em>IMG_0002</em> and <em>beach day</em>, in <code>Short Video/MISC/</code>, each tagged Holiday. Watch them from
        Watch → Short Videos.
      </p>
    </>
  );
}

function UploadManyInstructions() {
  return (
    <>
      <p>
        For <strong>many videos on this device</strong> that should all share one category and one set of tags — phone
        clips, for example. They are copied into the intake folder, then filed in one go, each as its own video.
      </p>

      <Heading>Steps</Heading>
      <ol className={STEPS_CLASS}>
        <li>
          Drag videos onto the box, or click it to choose several ({VIDEO_EXTENSIONS_TEXT}). Remove a wrong one with ×.
        </li>
        <li>
          <strong>Upload</strong>. They go one at a time; <strong>Cancel after this file</strong> stops once the file in
          flight is done, and the rest stay on the list to upload later.
        </li>
        <li>
          Look over the uploaded list. × on a row <strong>deletes</strong> that file from the intake folder.
        </li>
        <li>
          Check the category (<strong>Short Video</strong> is already chosen) and add the tags — or use{" "}
          <strong>Prefill Category/Tags Combo</strong>. Then <strong>File</strong>.
        </li>
      </ol>

      <Heading>What each video gets</Heading>
      <ul className={LIST_CLASS}>
        <li>Title: the file name without its extension. No video ID, no description.</li>
        <li>Length: read from the file. VR: only when the file says so itself.</li>
        <li>Categories and tags: the ones chosen here. A new tag or category is created.</li>
        <li>No thumbnail and no screenshots — add one later on Edit if you want.</li>
      </ul>

      <Heading>What happens to the files</Heading>
      <ul className={LIST_CLASS}>
        <li>
          Each one lands at the top of the intake folder under its own name; a name already there is refused — rename yours
          and add it again.
        </li>
        <li>
          Filing moves it into the library under its own name, e.g. <code>Short Video/MISC/&lt;file name&gt;</code>. A name
          already taken there gets <code>-2</code>.
        </li>
        <li>
          A file that <strong>fails to file is deleted</strong> from the intake folder — for good, not to a recycle bin —
          and listed with the reason.
        </li>
        <li>
          Leave the page before filing and the uploads wait in the intake folder; file them later from Short videos
          (several at once).
        </li>
      </ul>

      <Heading>Example</Heading>
      <Example>{`IMG_0001.mp4
IMG_0002.mp4
beach day.mov`}</Example>
      <p>
        Upload all three, add the tag <em>Holiday</em>, File 3 videos: three videos titled <em>IMG_0001</em>,{" "}
        <em>IMG_0002</em> and <em>beach day</em>, in <code>Short Video/MISC/</code>, each tagged Holiday.
      </p>
    </>
  );
}

const TITLES: Record<IntakeInstructionSource, string> = {
  folder: "Instruction: Intake from a folder",
  upload: "Instruction: Upload a file",
  "upload-many": "Instruction: Upload several files",
  pick: "Instruction: Pick files on the NAS",
  shorts: "Instruction: Short videos (several at once)",
};

/**
 * The Instruction card for one intake source, closed until opened. Named after its source,
 * since the screen's own "Instruction" card (all of Intake, in `video-library-section.tsx`)
 * sits above it.
 */
export function VideoLibraryIntakeInstructions({ source }: { source: IntakeInstructionSource }) {
  return (
    <CollapsibleCard title={TITLES[source]}>
      <div className="flex flex-col gap-2 text-sm text-muted [&_code]:text-ink">
        {source === "folder" && <FolderInstructions />}
        {source === "upload" && <UploadInstructions />}
        {source === "upload-many" && <UploadManyInstructions />}
        {source === "pick" && <PickInstructions />}
        {source === "shorts" && <ShortsInstructions />}
      </div>
    </CollapsibleCard>
  );
}
