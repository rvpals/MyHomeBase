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
    case "intake":
      return (
        <ul className={LIST_CLASS}>
          <li>Drop .mp4 files into the intake folder on the NAS; they appear here. Only the top level is listed.</li>
          <li>Preview plays a file where it sits. File it opens the form, already filled with its length and a guessed video ID, title and VR flag.</li>
          <li>
            A release split into several files: tick them all and press File selected — or use “File with its other
            parts” on a file whose name shares a video ID with others. They become one video&apos;s parts, in an order
            you can change on the form.
          </li>
          <li>
            Filing moves the files into the library folder: <code>PREFIX/CODE.mp4</code> (or <code>CODE-part1.mp4</code>,
            <code>-part2</code>… for several), or <code>MISC/</code> when there is no clear prefix.
          </li>
        </ul>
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
          <li>A template is a named set of values — description, categories, tags, language, VR, captions.</li>
          <li>Pick one at the top of the File a video form. It fills empty text and lists without replacing what you typed, and sets the language and the two flags.</li>
          <li>Disable a template to hide it from the form without deleting it.</li>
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
          <li>
            The second tab holds the combos: named sets of categories and tags that the video form&apos;s Prefill
            Category/Tags Combo button applies in one pick, replacing both fields.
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
