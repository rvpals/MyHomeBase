import type { VideoLibrarySection } from "./video-library-sections";

// Per-section guidance for the Video Library — each section gets only its own text.

const LIST_CLASS = "list-disc space-y-1 pl-5 text-sm text-muted";

export function VideoLibraryInstructions({ section }: { section: VideoLibrarySection }) {
  switch (section) {
    case "main":
      return (
        <ul className={LIST_CLASS}>
          <li>Every filed video, most recently changed first. Filter by text, VR or flat, category or tag.</li>
          <li>
            Play opens the video full screen; a VR video opens in the headset when the browser offers it. A video in
            several parts shows a button per part, and plays on into the next part by itself.
          </li>
          <li>
            While playing, the toolbar hides after a few seconds — move the pointer (or tap) in the lower-right corner to
            bring it back. ✕ or Escape leaves. On a phone, flat videos play; VR videos need the Full layout.
          </li>
          <li>Point at a row for Edit and Delete. Delete asks whether to delete the file too — unticked, the entry goes to Recycled Videos and the file stays put.</li>
        </ul>
      );
    case "shorts":
      return (
        <ul className={LIST_CLASS}>
          <li>
            Every video in the <strong>Short Video</strong> category, as a plain list. File them from Intake → Short videos
            (several at once). They are left off the Home screen unless its <em>Show short videos</em> box is ticked.
          </li>
          <li>
            Narrow the list by text, or by tags — each tag picked narrows it (two tags mean both).{" "}
            <strong>Filter by combo</strong> uses a saved combo&apos;s tags as the filter.
          </li>
          <li>
            Press <strong>Select</strong> in the list&apos;s toolbar, then tick rows — or the box in the header for every row
            shown. <strong>▶ Play selected</strong> plays them one after another, in list order, until the last one ends.
            Tick <strong>Shuffle</strong> for a random order, drawn afresh each time.
          </li>
          <li>While playing, ✕ or Escape stops. ⏮ / ⏭ on the player&apos;s toolbar skip back and forward.</li>
          <li>Click a title to edit that video.</li>
        </ul>
      );
    case "entries":
      return (
        <ul className={LIST_CLASS}>
          <li>
            Every video through a filter. <strong>New filter</strong> builds one: rows of field, test and value, in groups
            that match all or any of their rows. <strong>Apply without saving</strong> shows it now;{" "}
            <strong>Save</strong> names it so it can be picked from the Saved filter box later.
          </li>
          <li>
            Fields: title, video ID, description, any text, personal note, category, tag, actor, language, VR, captions,
            favorite, thumbnail, rating, length (in minutes), filed and updated (dates like 2026-01-31). Lists take
            comma-separated names, e.g. <code>Drama, Comedy</code>.
          </li>
          <li>
            Other screens open this one already filtered. Meta Data&apos;s categories, tags and actors each link here. A link
            can also be typed: <code>/modules/video-library/entries?filter=category = Drama and vr = yes</code>.{" "}
            <code>~</code> means contains, <code>!=</code> none of, <code>length = 30..60</code> a range, and{" "}
            <code>(a or b) and c</code> groups.
          </li>
          <li>The list itself works as on the Home screen: Play, Favorite, Add to album, Edit and Delete, and List, Cards or CoverFlow.</li>
        </ul>
      );
    case "intake":
      return (
        <ul className={LIST_CLASS}>
          <li>
            <strong>Intake from a folder</strong>: pick a release folder anywhere on the NAS (
            <code>ABP-073 [Prestige] - title</code>) and its video file(s), <code>ABP-073.nfo</code>{" "}
            and <code>ABP-073.jpg</code> (or <code>fanart.jpg</code>) fill the form — ID and title from the folder name, the
            description from the .nfo, the tags from its genres, the thumbnail from ABP-073.jpg, else fanart.jpg. The video
            files and the .nfo move (the .nfo renamed to match the video, e.g. ABP-073.nfo beside ABP-073.mp4); the pictures
            and the rest stay in the folder.
          </li>
          <li>
            <strong>Pick files on the NAS</strong>: browse inside the intake folder, filter, and tick a video file named{" "}
            <code>ABP-4444 (description).mp4</code> — or several, as one video&apos;s parts. Its <code>ABP-4444.nfo</code>{" "}
            and <code>ABP-4444.jpg</code> are found by the video ID; the .nfo moves beside the video and the .jpg is deleted
            once it is saved.
          </li>
          <li>
            <strong>Upload a file</strong>: send a video (.mp4, .m4v, .mov, .mkv, .webm or .avi) from this device into the
            intake folder; the form opens for it once the upload finishes.
          </li>
          <li>Each source has its own Instruction card, with the details and examples.</li>
          <li>
            Filing moves the files into the library folder, under the video&apos;s first category:{" "}
            <code>CATEGORY/PREFIX/CODE.mp4</code>. The form starts with JAV; a category is required — left empty, it is
            MISC. The{" "}
            <strong>How filing works</strong> card below has the details.
          </li>
        </ul>
      );
    case "intake-with-metadata":
      return (
        <div className="flex flex-col gap-3 text-sm text-muted">
          <p>
            Video Library Preparation and Intake in one background run. Each queued video is looked up by its ID, given
            its .nfo, cover and two screenshots, and filed into the library — on the server, so this page can be closed.
          </p>
          <div>
            <p className="font-medium text-ink">What the input folder should look like</p>
            <p>
              Each video is either one <code>.mp4</code> file or one sub-folder, directly inside the input folder. The
              name starts with the video ID; text in <code>( … )</code> after it becomes the personal note.
            </p>
            <pre className="mt-2 overflow-x-auto rounded-md border border-line bg-paper px-3 py-2 font-mono text-xs text-ink">
              {[
                "<input folder>/",
                "  NSIS-0449 (watch the ending).mp4     one file = one video",
                "  ABP-073.mp4                          a note is optional",
                "  DEVR-066 (VR, 2 parts)/              one sub-folder = one video",
                "    DEVR-066 part1.mp4                 every .mp4 in it is a part,",
                "    DEVR-066 part2.mp4                 in name order",
                "  holiday.mp4                          no ID: listed, not queued",
                "  readme.txt                           not an .mp4: left alone",
              ].join("\n")}
            </pre>
          </div>
          <div>
            <p className="font-medium text-ink">What each video becomes, in a hidden working folder, before it is filed</p>
            <pre className="mt-2 overflow-x-auto rounded-md border border-line bg-paper px-3 py-2 font-mono text-xs text-ink">
              {[
                "<input>/.intake-work/run-…/file-NSIS-0449 (note).mp4/NSIS-0449/",
                "  NSIS-0449.mp4          the video, moved in and renamed (a folder's parts keep their names)",
                "  NSIS-0449.nfo          what the sources know, with <personal_note>",
                "  fanart.jpg             the cover: the video's thumbnail",
                "  NSIS-0449_SS_01.jpg    two screenshots: the video's screenshots",
                "  NSIS-0449_SS_02.jpg",
              ].join("\n")}
            </pre>
          </div>
          <ul className={LIST_CLASS}>
            <li>
              Choose the <strong>Input folder</strong> with Browse (inside the Video Library Preparation root folder),
              press <strong>Read input folder</strong>, tick the videos and{" "}
              <strong>Add to queue</strong>.
            </li>
            <li>
              Pick the <strong>Autopilot categories</strong> for the whole queue (the first is the library folder it is
              filed into; empty means JAV), then <strong>Start Autopilot on server</strong>.
            </li>
            <li>
              For each video, in order: look the ID up (r18.dev, then libredmm, JavBus, Jav321), build{" "}
              its <code>&lt;ID&gt;/</code> folder in <code>.intake-work</code> inside the input, move the video in,
              clean up the input, then file the folder exactly as Intake does — with its cover and screenshots, so no
              frames are grabbed.
            </li>
            <li>
              <strong>No source knows the ID</strong>: nothing is done for that video. The input is left as it was, the
              Log says why, and the run goes on.
            </li>
            <li>
              <strong>Clean up input</strong> on (the default) moves each video out of the input; off copies it and
              leaves the input untouched. An emptied input sub-folder is removed.
            </li>
            <li>
              When the run ends — finished, stopped or failed — <code>.intake-work</code> is removed. A video that was
              built but not filed (already in the library, Stop, an error) is put back in the input under its own name;
              its downloaded .nfo, cover and screenshots go. If the server restarted mid-run, the next run in that input
              folder puts the videos back first.
            </li>
            <li>The Intake screen and Video Library Preparation are separate and work as before.</li>
          </ul>
        </div>
      );
    case "favorites":
      return (
        <ul className={LIST_CLASS}>
          <li>The household&apos;s favourite videos, newest first. Press ♡ on a video (Home, Tree or Edit) to add it.</li>
          <li>Add a note on why it was kept — it saves when you leave the box. ♥ takes it off the list.</li>
          <li>A deleted video drops off and comes back if it is restored from the bin.</li>
        </ul>
      );
    case "albums":
      return (
        <ul className={LIST_CLASS}>
          <li>An album is a named, ordered set of videos. Add videos with “Add to album…” on the Home screen or in Edit.</li>
          <li>Open an album to rearrange it, take videos out, or play it. Deleting an album never deletes its videos.</li>
          <li>
            “Play album” plays every video back to back — offered when they all play the same way (all flat, or all VR
            with the same layout).
          </li>
        </ul>
      );
    case "performers":
      return (
        <ul className={LIST_CLASS}>
          <li>
            Every performer, A–Z, as a card. Drag, scroll sideways or use ← / → to flip through; click the centre card to
            see their videos. Add or change a headshot on Meta Data → Performers.
          </li>
          <li>Their videos come up below as a cover flow. Hover a cover for its title, details and screenshots.</li>
          <li>Click the centre cover to play it; click a side cover to bring it to the centre.</li>
        </ul>
      );
    case "library-view":
      return (
        <ul className={LIST_CLASS}>
          <li>
            Three rooms in a row: <strong>Performers</strong>, <strong>Category</strong> and <strong>Video ID</strong>{" "}
            (the code&apos;s prefix, e.g. NISS; videos with no code are under MISC). Favourite performers stand on the
            first bookcase.
          </li>
          <li>
            The shelves stand in aisles off the walkway down the middle. The label on top of each bookcase, and the sign
            on each stack&apos;s end, give the first and last name on it, as in a library. There&apos;s a reading corner
            by every entrance.
          </li>
          <li>
            Drag to look around and click or tap the floor to walk there (the walk goes round shelves and furniture); W
            A S D or the arrow keys also move you. The
            room buttons at the top right jump straight to a room.
          </li>
          <li>
            Click a card on a shelf to open its book: the contents list its videos. Click one to turn the page to its
            screenshots and Play; Previous and Next turn through the book. Escape goes back a page, then closes it.
          </li>
          <li>
            <strong>Go to VR</strong> (when a headset is available) puts you in the library in VR: left stick walks,
            right stick turns, the trigger on a card opens its book in front of you. Play in the book starts the VR
            player from where you left off.
          </li>
          <li>
            <strong>Library settings</strong> (the card above the building) dresses each room: its size, a wooden or
            carpeted floor, the wall colour and texture, and whether furniture and potted plants stand in it. Carpet
            and wall pictures come from the texture library under Administration → App Texture. Save room rebuilds it.
          </li>
        </ul>
      );
    case "bookmarks":
      return (
        <ul className={LIST_CLASS}>
          <li>
            Bookmark a moment while watching: 🔖 on the player&apos;s toolbar pauses and asks for an optional note; in a
            headset, A or X bookmarks at once without one.
          </li>
          <li>
            <strong>All</strong> lists every bookmark, newest first. <strong>By category</strong> and{" "}
            <strong>By tag</strong> list the groups — pick one to see its bookmarks. A video in two categories shows
            under both.
          </li>
          <li>
            Open plays from the bookmarked moment and shows the note for 5 seconds (Configuration → Playback can turn
            the note off). Edit changes the note or the time; Delete removes the bookmark, never the video.
          </li>
          <li>The Home screen&apos;s search also finds videos by their bookmark notes.</li>
        </ul>
      );
    case "tree":
      return (
        <ul className={LIST_CLASS}>
          <li>Pick a category to list its videos, then a tag under it to narrow further.</li>
          <li>Pick a video to see it below the list — its thumbnail, screenshots and a Play button.</li>
          <li>A video filed under several categories appears under each.</li>
        </ul>
      );
    case "keywords":
      return (
        <ul className={LIST_CLASS}>
          <li>The words your titles and descriptions use most, ranked by how many videos use them.</li>
          <li>Pick a word to list its videos. ✕ stops ranking a word that is just noise; it can be brought back below.</li>
          <li>Ignoring a word only declutters this list — the search box still finds it.</li>
        </ul>
      );
    case "templates":
      return (
        <ul className={LIST_CLASS}>
          <li>A custom view is a named set of values — description, categories, tags, language, VR, captions.</li>
          <li>Pick one at the top of the File a video form. It fills empty text and lists without replacing what you typed, and sets the language and the two flags.</li>
          <li>Disable a custom view to hide it from the form without deleting it.</li>
        </ul>
      );
    case "review":
      return (
        <ul className={LIST_CLASS}>
          <li>Possible duplicates: videos with the same file size and the same length — almost always the same file filed twice.</li>
          <li>Missing files: entries whose file is no longer where the library says. It was moved or deleted on the NAS.</li>
          <li>Nothing here changes anything by itself; open a video to fix or delete it.</li>
        </ul>
      );
    case "metadata":
      return (
        <ul className={LIST_CLASS}>
          <li>Categories say what kind of video it is; tags say what it is about.</li>
          <li>New names typed into a video&apos;s form are added here automatically.</li>
          <li>Deleting a category or tag never deletes a video, and removes it from every combo.</li>
          <li>Performers has its own tab: each actor&apos;s headshot, description and videos.</li>
          <li>
            Prefill Tags &amp; Category Combo holds the combos: named sets of categories and tags that the video
            form&apos;s Prefill Category/Tags Combo button applies in one pick, replacing both fields.
          </li>
          <li>
            Intake Tag parsing rewrites the tags intake reads from a metadata folder&apos;s .nfo genres: map one to
            one or more other tags, or tick Do not add to drop it. The File a video form opens with the result.
          </li>
        </ul>
      );
    case "recycled":
      return (
        <ul className={LIST_CLASS}>
          <li>Deleted videos wait here with their files still in the library folder.</li>
          <li>Restore puts the entry back as it was. It is refused if another video has taken its video ID since.</li>
          <li>Delete for good asks whether to delete the files as well.</li>
        </ul>
      );
    case "configuration":
      return (
        <ul className={LIST_CLASS}>
          <li>Set the intake folder (where new files are dropped) and the library folder (where filed videos live).</li>
          <li>Both must be writable by the server. Keep them on one volume, so filing a large video is an instant move.</li>
          <li>Only an administrator can change them.</li>
        </ul>
      );
  }
}

const CODE_CLASS = "rounded bg-paper px-1 py-0.5 text-xs text-ink";

/**
 * The Intake screen's second card, "How filing works": exactly where filing moves a file
 * and what it is named. The rules themselves are `src/lib/video-library/library-layout.ts`
 * (category folder: Min, 2026-12-07); this card describes them and must follow any change.
 */
export function VideoLibraryFilingGuide({ libraryFolder }: { libraryFolder: string }) {
  const root = libraryFolder === "" ? "<library folder>" : libraryFolder;
  return (
    <div className="flex flex-col gap-3 text-sm text-muted">
      <p>
        Filing <strong className="text-ink">moves</strong> each video file out of the intake folder (or out of a metadata folder) into the library folder
        {libraryFolder === "" ? " (not set yet — Configuration)" : ""}:{" "}
        <code className={`${CODE_CLASS} break-all`}>{root}</code>. On one volume that is instant whatever the size;
        across volumes it is a copy, then the intake file is deleted.
      </p>

      <div>
        <p className="mb-1 font-medium text-ink">The path</p>
        <p>
          <code className={`${CODE_CLASS} break-all`}>CATEGORY / PREFIX / NAME.mp4</code>
        </p>
        <ul className={`${LIST_CLASS} mt-1`}>
          <li>
            <strong className="text-ink">CATEGORY</strong> — the video&apos;s <em>first</em> category. A category is
            required: left empty, the video gets <strong className="text-ink">MISC</strong>. Characters a Windows share
            refuses (<code className={CODE_CLASS}>\ / : * ? &quot; &lt; &gt; |</code>) become <code className={CODE_CLASS}>_</code>,
            and a category called <code className={CODE_CLASS}>images</code> files as <code className={CODE_CLASS}>images_</code>,
            because <code className={CODE_CLASS}>images/</code> holds the screenshots.
          </li>
          <li>
            <strong className="text-ink">PREFIX</strong> — the video ID before its first dash (<code className={CODE_CLASS}>3DVR-344</code>{" "}
            → <code className={CODE_CLASS}>3DVR</code>): 2–10 letters and digits with at least one letter. No ID, or no
            clear prefix, gives <code className={CODE_CLASS}>MISC</code>.
          </li>
          <li>
            <strong className="text-ink">NAME</strong> — the video ID (<code className={CODE_CLASS}>3DVR-344.mp4</code>), or the
            intake file&apos;s own name when there is no ID. The extension is the file&apos;s own:{" "}
            <code className={CODE_CLASS}>ABP-073.mkv</code> stays a .mkv — a container is never converted.
          </li>
        </ul>
      </div>

      <div>
        <p className="mb-1 font-medium text-ink">Examples</p>
        <ul className={LIST_CLASS}>
          <li>
            ID <code className={CODE_CLASS}>3DVR-344</code>, categories Drama, Sea →{" "}
            <code className={`${CODE_CLASS} break-all`}>Drama/3DVR/3DVR-344.mp4</code>
          </li>
          <li>
            Same, in three parts → <code className={`${CODE_CLASS} break-all`}>Drama/3DVR/3DVR-344-part1.mp4</code>,{" "}
            <code className={CODE_CLASS}>-part2</code>, <code className={CODE_CLASS}>-part3</code>
          </li>
          <li>
            No ID, file <code className={CODE_CLASS}>holiday.mp4</code>, category Family →{" "}
            <code className={`${CODE_CLASS} break-all`}>Family/MISC/holiday.mp4</code>
          </li>
          <li>
            ID <code className={CODE_CLASS}>3DVR-344</code>, no category →{" "}
            <code className={`${CODE_CLASS} break-all`}>MISC/3DVR/3DVR-344.mp4</code> (and the video is saved with MISC)
          </li>
        </ul>
      </div>

      <div>
        <p className="mb-1 font-medium text-ink">Rules</p>
        <ul className={LIST_CLASS}>
          <li>
            A name already taken gets <code className={CODE_CLASS}>-2</code>, <code className={CODE_CLASS}>-3</code>… (
            <code className={CODE_CLASS}>3DVR-344-2.mp4</code>) — nothing is ever overwritten.
          </li>
          <li>
            The form shows where each part will land, and updates as you change the ID or the first category.
          </li>
          <li>
            <strong className="text-ink">Changing the first category moves the video.</strong> Its parts, thumbnail,
            screenshots and .nfo go to the new category&apos;s folder, same prefix folder and same names (
            <code className={`${CODE_CLASS} break-all`}>MISC/ABP/ABP-073.mp4</code> →{" "}
            <code className={`${CODE_CLASS} break-all`}>JAV/ABP/ABP-073.mp4</code>). If a file of that name is already
            there, nothing moves and nothing is saved. Editing the ID never moves or renames anything. Parts added later
            go into the folder the first part is in.
          </li>
          <li>
            If the entry cannot be saved after the move, the files are moved back to the intake folder.
          </li>
          <li>
            Screenshots are kept apart, in <code className={CODE_CLASS}>images/vid_&lt;id&gt;/</code>.
          </li>
        </ul>
      </div>
    </div>
  );
}
