// Per-section reference for the Tools module. Each section shows only the part that
// applies to it; the Dashboard carries the module-wide overview. Pure content, no
// state, rendered inside a collapsed CollapsibleCard so it's there when wanted and
// out of the way when not. Mirrors games-instructions.tsx.

// From the leaf module, not the barrel: the barrel re-exports the repository
// and file store, which pull in `better-sqlite3`/`node:fs` and cannot be
// bundled for a browser. `errors.ts` is pure.
import { formatCap } from "@/lib/sqlite-browser/errors";
import type { ToolsSection } from "./tools-sections";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="font-display text-base text-ink">{title}</h3>
      <div className="mt-1 flex flex-col gap-2 text-sm text-muted">{children}</div>
    </section>
  );
}

function DashboardInstructions() {
  return (
    <>
      <p className="text-sm text-muted">
        A home for small standalone utilities — the things that don&apos;t belong to any
        other module.
      </p>
      <Section title="What is here">
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            <strong className="text-ink">SQLite File Browser</strong> — upload a{" "}
            <code className="font-mono text-xs">.db</code> file and look inside it: browse
            its tables, filter and sort the rows, and delete the ones you don&apos;t want.
          </li>
          <li>
            <strong className="text-ink">CSV File Browser</strong> — upload a{" "}
            <code className="font-mono text-xs">.csv</code> or{" "}
            <code className="font-mono text-xs">.txt</code> file and work on it as a table:
            browse, filter and sort it, edit cells one row or many at a time, delete rows,
            then export the result.
          </li>
          <li>
            <strong className="text-ink">Camera Roll Sorter</strong> — sort a folder of files
            copied from a camera into PHOTO, VIDEO and MISC folders, renaming the photos and
            videos by when they were taken.
          </li>
          <li>
            <strong className="text-ink">File Center</strong> — browse the NAS folder an
            administrator set up, filter it, and copy, move, delete, zip, upload or download
            files there.
          </li>
        </ul>
      </Section>
    </>
  );
}

function SqliteBrowserInstructions({ maxUploadBytes }: { maxUploadBytes: number }) {
  return (
    <>
      <p className="text-sm text-muted">
        Opens a SQLite file you upload. Nothing here touches MyHomeBase&apos;s own
        database — only the file you brought.
      </p>
      <Section title="Uploading a file">
        <p>
          Drop a <code className="font-mono text-xs">.db</code>,{" "}
          <code className="font-mono text-xs">.sqlite</code>,{" "}
          <code className="font-mono text-xs">.sqlite3</code> or{" "}
          <code className="font-mono text-xs">.db3</code> file onto the dropzone, up to{" "}
          {formatCap(maxUploadBytes)} (an administrator sets this, under Configuration →
          Application). The file is checked to really be a SQLite database before it is
          accepted, so a mis-picked spreadsheet is rejected straight away rather than
          failing later.
        </p>
        <p>
          Uploads are <strong className="text-ink">shared</strong> — everyone who can see
          this module sees every uploaded file, and the list records who brought each one.
        </p>
      </Section>
      <Section title="Browsing a table">
        <p>
          Pick a file, then a table. Tables and views are both listed, with their row
          counts. The grid gives you a search box, per-column filters, sortable headers,
          show/hide columns and CSV export.
        </p>
        <p>
          A read is capped at the newest 500 rows — the grid is handed already-fetched
          data, so the cap is what stands between your browser and a million-row table.
          The panel says so when there is more.
        </p>
      </Section>
      <Section title="Deleting rows">
        <p>
          <strong className="text-ink">These deletes are real and permanent.</strong> They
          are written straight into the uploaded file, and there is no undo — the uploaded
          copy is a workspace, so work on a copy of anything you care about.
        </p>
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            <strong className="text-ink">One row</strong> — the Delete button at the end of
            the row.
          </li>
          <li>
            <strong className="text-ink">Several rows</strong> — tick their checkboxes and
            use <em>Delete selected</em> in the toolbar. Ticking the header checkbox selects
            everything the current filter matches, not just the page you can see.
          </li>
        </ul>
        <p>
          Both ask for confirmation first. Rows are addressed by their SQLite{" "}
          <code className="font-mono text-xs">rowid</code>, so sorting or filtering the grid
          never deletes the wrong one.
        </p>
        <p>
          <strong className="text-ink">Views cannot be deleted from</strong>, and neither
          can a <code className="font-mono text-xs">WITHOUT ROWID</code> table — there is no
          single address for a row. The delete controls are hidden for those rather than
          offered and then refused.
        </p>
      </Section>
      <Section title="Removing a file">
        <p>
          <em>Remove</em> on an uploaded file forgets it and deletes it from the server.
          That does not touch your original — this only ever held a copy.
        </p>
      </Section>
    </>
  );
}

function CsvBrowserInstructions({ maxUploadBytes }: { maxUploadBytes: number }) {
  return (
    <>
      <p className="text-sm text-muted">
        Opens a delimited text file you upload — a spreadsheet export, a log, anything with
        one record per line — and lets you work on it as a table. Nothing here touches
        MyHomeBase&apos;s own database, only the file you brought.
      </p>
      <Section title="Uploading a file">
        <p>
          Drop a <code className="font-mono text-xs">.csv</code>,{" "}
          <code className="font-mono text-xs">.txt</code>,{" "}
          <code className="font-mono text-xs">.tsv</code>,{" "}
          <code className="font-mono text-xs">.tab</code> or{" "}
          <code className="font-mono text-xs">.psv</code> file onto the dropzone, up to{" "}
          {formatCap(maxUploadBytes)} (an administrator sets this, under Configuration →
          Application — it is the same limit the SQLite browser uses).
        </p>
        <p>
          <strong className="text-ink">The separator is worked out for you.</strong> Commas,
          tabs, semicolons and pipes are all recognised, and the guess is made by looking at
          which one splits every line the same way — so a tab-separated file whose values
          contain commas is read correctly. Set <em>Separator</em> yourself before uploading
          if you would rather say. Untick <em>First row holds the column names</em> for a
          file with no header, and the columns are named{" "}
          <code className="font-mono text-xs">Column 1</code> onwards instead.
        </p>
        <p>
          Uploads are <strong className="text-ink">shared</strong> — everyone who can see
          this module sees every uploaded file, and the list records who brought each one.
        </p>
      </Section>
      <Section title="Browsing">
        <p>
          Pick a file and its rows open in the grid, with a search box, per-column filters,
          sortable headers, show/hide columns and CSV export. A dash means the row was
          shorter than the header and that cell is genuinely missing;{" "}
          <em>(empty)</em> means the cell is there and blank.
        </p>
        <p>
          A read returns 1,000 rows at a time. The grid pages within those; for a bigger
          file, <em>Next 1,000</em> under the grid moves to the following slice.
        </p>
      </Section>
      <Section title="Editing rows">
        <p>
          <strong className="text-ink">Edit</strong> at the end of a row opens every column
          of that one record. Only the fields you actually change are written, so two people
          editing different columns of the same row will not overwrite each other.
        </p>
        <p>
          <strong className="text-ink">Several rows at once</strong> — tick their checkboxes
          and use <em>Bulk edit</em> in the toolbar. Tick a column to apply its value to
          every selected row; untick it to leave that column alone. A ticked column left{" "}
          <strong className="text-ink">blank clears it</strong> on every selected row.
        </p>
        <p>
          Every value is stored and written as text, which is what a delimited file holds —
          nothing is silently converted to a number or a date behind your back.
        </p>
      </Section>
      <Section title="Deleting rows">
        <p>
          <strong className="text-ink">These deletes are real and permanent.</strong> There
          is no undo — the uploaded copy is a workspace, so work on a copy of anything you
          care about. One row at a time with <em>Delete</em>, or tick checkboxes and use{" "}
          <em>Delete selected</em>. Both ask for confirmation first.
        </p>
        <p>
          Rows are addressed by an internal id rather than by position, so sorting or
          filtering the grid never deletes the wrong one.
        </p>
      </Section>
      <Section title="Getting your edits out">
        <p>
          <strong className="text-ink">
            Your uploaded file is never rewritten — use Export.
          </strong>{" "}
          Rows are loaded into a working copy the moment the file is uploaded, and every
          edit and delete goes there. <em>Export</em> on a file in the list downloads it
          with all your changes applied, written back out with the separator it came in
          with.
        </p>
      </Section>
      <Section title="Removing a file">
        <p>
          <em>Remove</em> on an uploaded file forgets it and deletes both it and its working
          copy from the server, along with every edit made to it. That does not touch your
          original — this only ever held a copy. Export first if you want the changes.
        </p>
      </Section>
    </>
  );
}

function CameraRollInstructions() {
  return (
    <>
      <p className="text-sm text-muted">
        This tool allows you to do some batch processing for the photo and video files that
        are copied from your camera.
      </p>
      <Section title="Choosing the folders">
        <p>
          Pick the <strong className="text-ink">camera roll folder</strong> (the files copied
          from the camera) and a <strong className="text-ink">target folder</strong> with{" "}
          <em>Browse…</em>. Both have to be inside the folder an administrator set up for this
          tool. Only the top level of the camera roll folder is read — sub-folders are left
          alone.
        </p>
        <p>
          <em>☆ Save as favorite</em> remembers a folder. Favorites are{" "}
          <strong className="text-ink">shared</strong> with everyone who can open Tools, and
          both pickers offer the same list.
        </p>
      </Section>
      <Section title="What Start Processing does">
        <ol className="flex list-decimal flex-col gap-1 pl-5">
          <li>
            Sorts every file into <code className="font-mono text-xs">PHOTO</code>,{" "}
            <code className="font-mono text-xs">VIDEO</code> or{" "}
            <code className="font-mono text-xs">MISC</code> inside the target. With{" "}
            <em>Keep the original files intact</em> on (the default) the files are copied;
            off, they are moved.
          </li>
          <li>
            Renames each photo after the moment it was taken, from its EXIF data. A photo
            with no EXIF date (a PNG, a screenshot) is named from its file date instead.
          </li>
          <li>
            Renames each video from the recording date stored inside MP4/MOV files, or from
            its file date when there is none.
          </li>
        </ol>
        <p>
          Five files are worked on at a time. When two files would get the same name, the
          later ones get <code className="font-mono text-xs">_2</code>,{" "}
          <code className="font-mono text-xs">_3</code> and so on. Nothing already in the
          target is ever overwritten, and only files this run placed are renamed.
        </p>
        <p>
          <strong className="text-ink">HEIC and RAW photos</strong> (.heic, .dng, .cr2, .nef,
          …) are sorted into PHOTO but keep their names. Files in MISC are never renamed.
          Hidden and system files (.DS_Store, Thumbs.db) are not touched.
        </p>
      </Section>
      <Section title="While it works">
        <p>
          The <em>Log</em> card records every step. A small gallery of random photos from
          the roll is shown while you wait, and stays on the page under{" "}
          <em>Photos from this run</em> when the run is done, until you start the next one.
          It is made in memory and never written anywhere
          (from the copies on a real run, read-only from the originals on a dry run).
        </p>
      </Section>
      <Section title="Verify the files after processing">
        <p>
          With <em>Verify the files after processing</em> on, the tool checks its own work
          once the renaming is done. Each renamed photo and video is compared with the
          original it was copied from: first the sizes, then a SHA-256 hash of each file.
          It only works with <em>Keep the original files intact</em> on, because a move
          leaves no original to compare against. Files in MISC and photos that keep their
          name (HEIC, RAW) are not checked.
        </p>
        <p>
          A copy that doesn&apos;t match shows up as a{" "}
          <strong className="text-ink">MISMATCH</strong> line in the Log and in the message
          at the end. It stays where it is, so you can look at it, and the original is still
          in the camera roll folder. Verifying reads every file twice, so a big roll takes
          noticeably longer. A Dry Run skips it.
        </p>
      </Section>
      <Section title="Dry Run">
        <p>
          <em>Dry Run</em> does everything Start Processing does except change anything: it
          reads every file&apos;s date and writes the full log — &ldquo;Would rename file
          IMG_1.jpg to 20261006_135030.jpg&rdquo; — but creates no folder and copies, moves
          and renames nothing. The names it shows, <code className="font-mono text-xs">_2</code>{" "}
          suffixes included, are the ones a real run would give, so it is the safe way to
          check a new format or a big roll first.
        </p>
      </Section>
    </>
  );
}

function FileCenterInstructions({ maxUploadBytes }: { maxUploadBytes: number }) {
  return (
    <>
      <p className="text-sm text-muted">
        A file manager for one folder on the NAS, chosen by an administrator at Administration →
        Configuration → Application. Nothing outside that folder can be reached, and anyone who
        can open Tools can use it.
      </p>
      <Section title="Finding files">
        <p>
          Double-click a folder to open it (on a phone, tap its name); use the path at the top or{" "}
          <em>↑ Up</em> to go back. Double-clicking a file opens photos, PDFs, text and videos in a
          new tab and downloads anything else.
        </p>
        <p>
          The filter box narrows the folder as you type. Words match anywhere in the name;{" "}
          <code className="font-mono text-xs">*.mkv</code> is a wildcard;{" "}
          <code className="font-mono text-xs">size:&gt;1gb</code> and{" "}
          <code className="font-mono text-xs">size:&lt;500kb</code> filter by size;{" "}
          <code className="font-mono text-xs">mod:&lt;30d</code> (changed in the last 30 days) and{" "}
          <code className="font-mono text-xs">mod:&gt;1y</code> by date; the chips filter by type.
          Tick <em>Include subfolders</em> to search every folder below this one — that search
          stops after 5,000 matches and says so.
        </p>
        <p>
          NAS housekeeping folders (<code className="font-mono text-xs">@eaDir</code>,{" "}
          <code className="font-mono text-xs">#recycle</code>) and dot-files are hidden until you
          tick <em>Show hidden</em>.
        </p>
      </Section>
      <Section title="Selecting">
        <p>
          Click a row to select it, Ctrl-click (⌘ on a Mac) to add one, Shift-click for a range, or
          use the tick boxes. The keyboard works too: arrows, Space, Enter, Ctrl+A, Delete and Esc.
        </p>
      </Section>
      <Section title="Copy, move, delete and zip">
        <p>
          These run on the server in the background — the <em>Jobs</em> box shows progress and a{" "}
          <em>Cancel</em> button, and you can keep browsing or leave the page. Only one runs at a
          time. A file that fails is listed under <em>Problems</em> and the rest carry on.
        </p>
        <p>
          When something with the same name is already there you choose once: keep both (the new
          one gets a <code className="font-mono text-xs">(2)</code>), skip it, or replace it
          (folders are merged). Files are written under a temporary name and renamed when
          complete, and a move to another disk removes the original only once its copy is
          complete.
        </p>
        <p>
          <strong className="text-ink">Delete</strong> moves items to the{" "}
          <code className="font-mono text-xs">#recycle</code> folder at the top, keeping their
          folders, unless you tick <em>Delete permanently</em>. Deleting something already in{" "}
          <code className="font-mono text-xs">#recycle</code> is always permanent.
        </p>
        <p>
          <strong className="text-ink">Zip</strong> writes the archive on the NAS. Photos, videos
          and music are stored as they are (they are already compressed); everything else is
          compressed.
        </p>
      </Section>
      <Section title="Upload and download">
        <p>
          <em>Upload</em> (or drop files on the list) sends files into the folder shown, one at a
          time, up to {formatCap(maxUploadBytes)} each — the Tools upload limit. A name that is
          taken gets a <code className="font-mono text-xs">(2)</code>; an upload never replaces a
          file. <em>Download</em> sends one file as it is, and several items or a folder as a zip.
        </p>
      </Section>
    </>
  );
}

function TodoInstructions() {
  return (
    <>
      <p className="text-sm text-muted">
        The household&apos;s lists of things to do. Pick a list on the left to see only
        that one, or leave <strong className="text-ink">All lists</strong> selected to see
        every card at once.
      </p>
      <Section title="Everything here is shared">
        <p>
          Lists and items both belong to the household, not to whoever typed them —
          everyone who can open Tools sees the same lists and can tick off, edit or delete
          any item. That is deliberate: an errand list only works if whoever is next out
          of the house can act on it. For something private, use the Scratchpad instead.
        </p>
      </Section>
      <Section title="Ticking is not deleting">
        <p>
          A ticked item moves into that list&apos;s{" "}
          <strong className="text-ink">Completed</strong> group and stays there, so you can
          still see what was done. Open the group and hover an item to get the{" "}
          <strong className="text-ink">✕</strong> that removes it for good, or use{" "}
          <strong className="text-ink">Clear all</strong> to empty the group in one go.
        </p>
        <p>
          Un-ticking an item puts it back on the list and forgets when it was completed.
        </p>
      </Section>
      <Section title="Lists">
        <p>
          The number beside a list is how many items are still{" "}
          <strong className="text-ink">to do</strong> — completed ones aren&apos;t counted,
          so it reads as how much is left. Add a list with the box at the bottom of the
          panel; names are case-insensitively unique, so there can&apos;t be both
          &ldquo;Work&rdquo; and &ldquo;work&rdquo;.
        </p>
        <p>
          A list can only be deleted once it is <strong className="text-ink">empty</strong>
          , completed items included. That is the guard against someone tidying the panel
          and taking the rest of the household&apos;s commitments with it — clear the list
          first if you really mean it.
        </p>
      </Section>
      <Section title="On the home screen">
        <p>
          The same lists appear as a card of tabs on the home screen, if an admin has
          switched it on under Administration → Display Settings → Dashboard Widgets. It
          shows the outstanding items and lets you tick them off; adding, editing and
          deleting happen here.
        </p>
      </Section>
    </>
  );
}

function VideoPrepInstructions() {
  return (
    <>
      <p className="text-sm text-muted">
        This tool gets a folder of videos ready for the Video Library: it looks each one up on
        r18.dev and builds a folder per video, the shape the Video Library&apos;s{" "}
        <em>Intake from a folder that contains meta data</em> reads.
      </p>
      <Section title="Naming the input files">
        <p>
          Name each file after its video ID, with your own note in brackets:{" "}
          <code className="font-mono text-xs">NSIS-0449 (some note).mp4</code>. The note is
          optional. Only <code className="font-mono text-xs">.mp4</code> files at the top level
          of the input folder are read.
        </p>
      </Section>
      <Section title="VR videos (the VR Video switch)">
        <p>
          A VR video usually comes as several <code className="font-mono text-xs">.mp4</code>{" "}
          files. Turn on <em>VR Video</em> and give each video its own sub-folder in the input
          folder, named after its video ID (a note in brackets works here too):{" "}
          <code className="font-mono text-xs">DEVR-066 (some note)\</code>. Every{" "}
          <code className="font-mono text-xs">.mp4</code> in that folder is a part of the video:
          they are moved or copied together into{" "}
          <code className="font-mono text-xs">DEVR-066\</code> in the output folder, under their
          own names (the Video Library&apos;s intake names the parts when it files them).
        </p>
        <p>
          It is all or nothing per video: if one part can&apos;t be moved, the ones already moved
          go back. With clean-up on, the emptied input sub-folder is removed; a folder still
          holding other files is kept. With <em>VR Video</em> on, loose{" "}
          <code className="font-mono text-xs">.mp4</code> files at the top of the input folder
          are left alone. A folder with more than 20 <code className="font-mono text-xs">.mp4</code>{" "}
          files is skipped: the Video Library takes at most 20 parts.
        </p>
      </Section>
      <Section title="What Start Processing does">
        <ol className="flex list-decimal flex-col gap-1 pl-5">
          <li>
            Looks the video ID up on r18.dev. When r18.dev doesn&apos;t have it, or doesn&apos;t answer,
            it asks the next source: libredmm, then JavBus, then Jav321. The first that finds it
            wins. libredmm and Jav321 give Japanese titles.
          </li>
          <li>
            Creates <code className="font-mono text-xs">NSIS-0449/</code> in the output folder and
            puts the video in it as <code className="font-mono text-xs">NSIS-0449.mp4</code>. With
            clean-up on, the video is <strong className="text-ink">moved</strong> — instant when
            both folders are on the same NAS volume, whatever its size. With clean-up off, it is
            copied, which takes as long as the disks need. The Log says which, and how long it
            took.
          </li>
          <li>
            Saves the cover as <code className="font-mono text-xs">fanart.jpg</code>. When the
            source that found the video has no usable cover, the other sources are asked for
            theirs.
          </li>
          <li>
            With <em>Download screenshots</em> on (the default), saves two screenshots as{" "}
            <code className="font-mono text-xs">NSIS-0449_SS_01.jpg</code> and{" "}
            <code className="font-mono text-xs">NSIS-0449_SS_02.jpg</code>. The Video
            Library&apos;s intake takes them as the video&apos;s screenshots, and grabs no frames
            from the video when they are there.
          </li>
          <li>
            Writes <code className="font-mono text-xs">NSIS-0449.nfo</code> with what r18.dev
            knows, plus <code className="font-mono text-xs">&lt;personal_note&gt;</code> holding
            the note from the file name.
          </li>
          <li>
            With <em>Clean up input after each item being process</em> on, the input file is gone
            from the input folder once its folder is complete (it was moved). If anything fails
            while the folder is built, the video is moved back. Off, the input files are never
            touched.
          </li>
        </ol>
        <p>
          A file is <strong className="text-ink">skipped</strong>, and left as it is, when its
          name has no video ID, when an earlier file had the same ID, when its folder already
          exists in the output folder, or when no source knows it. If anything goes
          wrong while its folder is being built, the half-built folder is removed. The Log
          says what happened to each file.
        </p>
        <p>
          <em>Stop</em> finishes the file being worked on, then stops. Each source is asked at
          most once a second. A source that fails 3 times in a row is left out for the rest of
          the run; the run only gives up when every source has been left out.
          Administration → Code Tester → <em>Video source check</em> tests any source from the
          server.
        </p>
      </Section>
    </>
  );
}

export function ToolsInstructions({
  section,
  maxUploadBytes,
}: {
  section: ToolsSection;
  maxUploadBytes: number;
}) {
  return (
    <div className="flex flex-col gap-4">
      {section === "main" && <DashboardInstructions />}
      {section === "todo" && <TodoInstructions />}
      {section === "sqlite-browser" && (
        <SqliteBrowserInstructions maxUploadBytes={maxUploadBytes} />
      )}
      {section === "csv-browser" && <CsvBrowserInstructions maxUploadBytes={maxUploadBytes} />}
      {section === "camera-roll-sorter" && <CameraRollInstructions />}
      {section === "file-center" && <FileCenterInstructions maxUploadBytes={maxUploadBytes} />}
      {section === "video-library-prep" && <VideoPrepInstructions />}
    </div>
  );
}
