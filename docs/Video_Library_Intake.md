# Video Library — Intake

How a video file on the NAS becomes a catalogued, filed video. This is distilled from the
code as of 2026-12-13; where this and `docs/Video_library.md` §3 disagree, **this follows
the code** (that section predates the 12-09/12-10 changes).

Code: `src/lib/video-library/folder-intake.ts` (pure name/`.nfo` rules),
`library-layout.ts` (pure path rules), `short-videos.ts` (pure batch rules),
`video-library.ts` (the use-cases that touch the share), `file-store.ts` (the share).

---

## 1. The big idea

- **The database never holds video or picture bytes.** An entry is an index to files on
  the share: the parts, the thumbnail (`<ID>.jpg`) and the screenshots (`<ID>-0N.jpg`),
  all in one folder.
  Intake therefore means *moving a file* from where it was dropped into a managed
  library folder, then writing a row that points at it.
- **Two folders, both admin-set** module settings: `intake_folder` (the drop zone) and
  `video_library_folder` (the managed tree). Every stored path is **relative to the
  library folder**, with forward slashes, so re-pointing the setting at a copy keeps working.
- **A move, not a copy.** With both folders on one volume a move is a rename: instant,
  whatever the size. Across volumes it falls back to copy → verify size → delete, and the
  original is kept if the sizes differ.
- **Prefill, then confirm.** Everything read from names, headers and `.nfo` files is a
  *suggestion* on the File a video form. A wrong guess costs one edit; nothing is applied
  silently (except in the short-video batch, which has no form).

---

## 2. The four sources

The Intake screen's **Source** switch (a dropdown on a phone):

| Source | Where the files may be | Granularity | Form? |
|---|---|---|---|
| **Intake from a folder** (default) | **Any folder on the NAS**, by full path | One release folder = one video | Yes |
| **Pick files on the NAS** | A folder **inside** the intake folder | Tick one video's part(s) among many | Yes |
| **Short videos (several at once)** | A folder **inside** the intake folder | Each ticked file = its own video | No |
| **Upload a file** | This device → top of the intake folder | One file, ≤ 500 MB | Yes |

Accepted containers everywhere: `.mp4 .m4v .mov .mkv .webm` (playable) and `.avi`
(catalogue only). Dotfiles are never listed.

**Why four:** the files arrive in different shapes. Scrapers produce one folder per
release, bulk downloads land many releases side by side in one folder, phone clips come in
hundreds with no metadata, and a file on a laptop isn't on the NAS at all. Each source
fits one shape rather than forcing a reshuffle on the NAS first. The plain "list the
intake folder" source was removed on 2026-12-09: the pick browser starts in the intake
folder, so it covered the same files.

---

## 3. Source A: Intake from a folder (a release folder)

### What the source looks like

```
/volume1/drop/ABP-073 [Prestige] - Summer story/
    ABP-073.mp4            (or several parts: ABP-073-1.mp4, ABP-073-2.mp4 …)
    ABP-073.nfo            Kodi-style XML
    ABP-073.jpg            the release's cover  (else fanart.jpg)
    …anything else         ignored, left alone
```

Only the folder's **top level** is read.

### How each piece is read

| Source piece | Becomes | Rule |
|---|---|---|
| Folder name, first word | **Video ID** | Must look like `ABC-123` (`[A-Za-z0-9]{1,12}-[A-Za-z0-9]{1,12}`), upper-cased. Otherwise guessed from the whole name (§7), then from the first video file's name. |
| `[...]` | nothing | The studio. Parsed, deliberately unused. |
| Text after ` - ` (or `–`, `—`) | **Title** | Else the `.nfo`'s `<title>`, else a tidy of the first file name. |
| Every top-level video file | **Parts** | Sorted by name, numeric-aware (`-2` before `-10`). At most 20. None → refused. |
| `<ID>.nfo` (any case), else the folder's **only** `.nfo` | **Description**, **Tags**, **Actors** | See §6. |
| `<ID>.jpg`/`.jpeg`, else `fanart.jpg`/`.jpeg` (any case) | **Thumbnail** | Read up to 30 MB, shrunk to 640 px JPEG on the server. |
| Headers of the parts | **Length**, **VR** | Length is the parts' total. VR if any header carries stereo/FOV metadata or any name looks VR. |

A missing or unreadable `.nfo` or picture is **not an error**. The form opens with that
part blank and a note saying why.

**Refused:** a relative path, and the library folder or anything inside it (those files
are already filed; moving them would orphan their entries).

**Why:** this is the layout metadata scrapers write. The folder name is the most
human-curated part, so it outranks the `.nfo` for the title. `<ID>.jpg` beats `fanart.jpg`
because it is the release's own cover (Min, 2026-12-09). In a one-release folder,
`fanart.jpg` can only belong to that release, so it is a safe fallback here (unlike §4).

### What happens on filing

- The video file(s) **move** to `<library>/<Category>/<Prefix>/<ID>.<ext>` (§8).
- The `.nfo` **moves too**, beside the first part, renamed like the video
  (`ABP-073.nfo`; a multi-part video gets one `.nfo` with `-part1` dropped). It's renamed
  because that's the name media players look for.
- The pictures and everything else **stay in the folder**.
- On any failure every moved file, the `.nfo` included, goes back.

---

## 4. Source B: Pick files on the NAS (many releases in one folder)

### What the source looks like

```
<intake>/Drop/
    ABP-4444 (my description for this video file).mp4
    ABP-4444.nfo
    ABP-4444.jpg
    ABP-4445 (another video).mkv
    ABP-4445.nfo
    ABP-4445.jpg
```

A browser starts at the intake folder and can open sub-folders, but **can never climb
out**. The path is relative, with no `..` and no drive letter, and `parent` is `null` at
the top. A library folder nested inside intake is hidden. Only video files are listed;
each shows the `.nfo`/`.jpg` its ID finds. Tick one file, or several when they are the
**parts of one video**; they play in tick order.

### How related files are found: by ID alone

The ID is guessed from the **first picked part's** file name (§7). Then, among the
folder's files, the best `.nfo` and the best `.jpg`/`.jpeg` are chosen by rank:

| Rank | Meaning | Example for `ABP-073` |
|---|---|---|
| 0 | Stem **is** the ID | `ABP-073.jpg` |
| 1 | Stem **starts with** the ID | `ABP-073-poster.jpg`, `ABP-073 (text).nfo` |
| 2 | ID appears **somewhere** | `[HD] ABP-073.jpg` |

Ties go A–Z. The match ignores case and the separator (`ABP-073` = `abp073` = `ABP_073` =
`ABP 073`), but the ID must **stand alone**: `ABP-0730.jpg` and `XABP-073.jpg` never match.

**No `fanart.jpg` fallback.** In a folder of many releases it belongs to none of them.
**No ID in the name → nothing is looked for**, with a note saying so.

### What fills the form

| Field | From |
|---|---|
| Video ID | the first part's file name |
| Title | `.nfo` `<title>`, else the name's `( … )` text, else the tidied name |
| Description | the name's `( … )` text, then a blank line, then the `.nfo`'s `key = value` lines; cut at 5,000 chars with `…` |
| Tags / Actors | the `.nfo`'s genres / actors (§6) |
| Thumbnail | the ranked `.jpg`, shrunk to 640 px |
| Length / VR | headers + names, as in §3 |

### What happens on filing

- Parts and the `.nfo` move exactly as in §3, and go back together on failure.
- **After** the entry is written, the `<ID>.jpg` is **deleted for good** (no recycle
  bin). Its picture is already the thumbnail, saved as the library's own 640 px
  `<ID>.jpg` beside the video (Min, 2026-12-10; a file since 2026-12-13). A failed delete does
  **not** undo the filing; it comes back as a warning naming the file.
- Every other file in the folder (the other releases) is untouched.
- **The server re-finds the `.nfo` and `.jpg` itself** from the first part's name; it
  never takes them from the request. So a crafted request can't move or delete any other file.

**Why the `.jpg` is deleted here but kept in §3:** a shared drop folder is a queue that
should drain. A leftover cover would sit there forever with nothing to say it was done.
A release folder is self-contained, and whatever's left there is the user's to clear.

---

## 5. Source C: Short videos (batch, no form)

### What the source looks like

```
<intake>/Shorts/
    IMG_0001.mp4
    IMG_0002.mp4
    beach day.mp4
```

Same in-intake browser as §4, plus a filter and **Tick all shown**. You choose categories
(**Short Video** preselected) and tags once for the batch, or apply a Category/Tags Combo.

### What each file becomes

| Field | Value |
|---|---|
| Video ID | none |
| Title | file name without extension (`shortVideoTitle`) |
| Description, thumbnail, `.nfo` | none |
| Length | header |
| VR | **header only**: a name's `180`/`360` is ignored |
| Categories / Tags | the batch's (empty categories → `Short Video`) |
| Duplicate check | **none** |

**Lands at:** `<library>/Short Video/MISC/<original file name>`, because no ID means a MISC
prefix and the original name. A clash gets `-2`.

**Mechanics:** the screen sends 25 files per call (≤ 500 per call server-side). Each file
is filed on its own through the normal filing path, so one failure leaves **that** file in
intake with its reason, and the rest go on. Only a bad request as a whole throws.

**Why:** clips have no meaningful ID or metadata, and Min said "the title does not
matter". The VR flag comes from the header only because one wrongly flagged clip would
stop *Play selected* from playing the batch as one run. There's no duplicate check
because the same size and length is no proof of a duplicate among phone clips. Short
videos are hidden from the Home screen by default so hundreds of thumbnail-less clips
don't bury the rest.

---

## 6. The `.nfo` (Sources A and B)

A forgiving tag reader, not a full XML parser: a malformed file yields what it can.
CDATA is unwrapped, inner tags dropped, entities decoded, whitespace collapsed.

```xml
<movie>
  <title>Summer story</title>
  <tagline>…</tagline>
  <plot>…</plot>
  <genre>Drama, Romance</genre>
  <genre>Drama</genre>
  <actor><name>Jane Doe</name><role>…</role></actor>
  <artist>Someone Else</artist>
</movie>
```

| Read | Rule |
|---|---|
| `title`, `tagline`, `plot` | First of each **outside** any `<actor>` block (an actor can carry its own `<title>`). |
| `genre` | All of them, each split on `,` `，` `、`, de-duplicated ignoring case. |
| actors | Each `<actor>`'s first `<name>`, then every `<artist>`, de-duplicated. |

Becomes:

- **Description:** `key = value` lines in a fixed order, blanks omitted, cut at 5,000 chars:
  ```
  Title = Summer story
  Tagline = …
  Plot = …
  Genre = Drama, Romance
  Actor = Jane Doe, Someone Else
  ```
- **Tags** = the genres (Min, 2026-12-09, reversing 12-07). Unknown tags are created on save.
- **Actors** = the actor list, in the field as well as the `Actor =` line (2026-12-08).

**Why both text and fields:** the text keeps the full original metadata searchable and
visible even after tags are edited. The fields make it filterable.

---

## 7. Guesses from a file name (Upload, and fallbacks everywhere)

| Guess | Rule | Example |
|---|---|---|
| **Video ID** | First `letters(2–8, optional leading digit)` + optional `-`/`_`/space + `digits(2–6)` anywhere, dash put back, upper-cased. Rejects resolutions, frame rates and camera counters (`8K`, `FPS`, `HD`, `VR`, `IMG`, `VID`, `DSC`, `PXL`, `GOPR`, `MVI`, …). | `[HD] 3dvr-344 (8K).mp4` → `3DVR-344`; `SIVR00123.mp4` → `SIVR-00123`; `IMG_1360.mp4` → none |
| **Title** | Stem, `_` → space, whitespace collapsed, ≤ 200 chars | |
| **Description** | Text in the first **round** brackets. Square brackets are quality tags (`[HD]`). | `EBODY-0495 (hotel room).mp4` → *hotel room* |
| **VR** | Header stereo/FOV metadata, or the name carries `180`/`360` or a standalone `vr sbs lr tb 3dh ou`, or starts `…vr` | `abp-073 180.mp4` → VR |
| **Sibling parts** | Other intake files with the same guessed ID | `3DVR-344A.mp4`, `3dvr-344_2.mp4`, `3DVR-344 part3.mp4` |

**Why the description guess exists:** a filed file is renamed to its ID, so any words in
the original name would otherwise survive only as the part's stored original file name.

### Upload specifics

- Max **500 MB**: checked in the browser (a courtesy) and enforced by **counting bytes as
  they stream** on the server. `Content-Length` is never trusted.
- Written to a dot-named temp file (`.<name>.<pid>-<ts>.uploading`) and renamed when
  complete, so a half-written upload is never listed. It's removed on any failure. Empty
  files are refused.
- A name already in intake is refused (checked before and after the upload). Names may
  not start with a dot.
- Then the form opens for that top-level intake file, with name guesses only.
- Bigger files: copy them to the NAS and use Source B.

---

## 8. The target: where a filed file lands

```
<library>/<CATEGORY>/<PREFIX>/<NAME>

<library>/Drama/ABP/ABP-073.mp4           one part, first category Drama
<library>/Drama/ABP/ABP-073.nfo           its .nfo, renamed like the video
<library>/Drama/3DVR/3DVR-344-part1.mkv   part 1 of a multi-part video
<library>/Drama/3DVR/3DVR-344-part2.mkv
<library>/Drama/3DVR/3DVR-344.nfo         one .nfo for the whole video
<library>/Family/MISC/holiday.mp4         no ID → MISC prefix, original name
<library>/MISC/ABP/ABP-073.mp4            no category chosen → MISC category
<library>/Short Video/MISC/IMG_0001.mp4   a short video
<library>/Drama/ABP/ABP-073.jpg           its thumbnail (640 px), beside the video
<library>/Drama/ABP/ABP-073-01.jpg        screenshots, beside the video, -01 to -03
<library>/Short Video/MISC/17.jpg         no ID → the entry's internal id
<library>/Short Video/MISC/17-01.jpg      no ID → the entry's internal id
```

| Piece | Rule | Why |
|---|---|---|
| **CATEGORY** | The video's **first** category (chip order). None → `MISC`, on the row too. Made folder-safe: `\ / : * ? " < > \|` and control chars → `_`, trailing dots and spaces trimmed, empty → `MISC`, `images` (any case) → `images_`. | Every video has a category, so the top level is browsable by kind in File Station. SMB refuses or strips those characters. `images` is reserved for screenshots. |
| **PREFIX** | ID text before the first `-`, upper-cased, 2–10 alphanumerics with ≥ 1 letter. Otherwise (no ID, no dash, letterless, or `IMAGES`) → `MISC`. | Commercial IDs already group by prefix, and a folder of thousands of files is slow to browse. |
| **NAME** | `<ID><ext>`, ID upper-cased, the extension **lower-cased and kept** (`.mkv` stays Matroska: renaming a container never converts it). No ID → the original file name. | Predictable names, and the ID is unique among live videos. |
| **Parts** | One part: `<ID>.ext`. Several: `<ID>-part1.ext`, `-part2`… No ID → each part keeps its own name. | `-partN`, never a bare `-2`, so a part can't be mistaken for a clash suffix. |
| **Thumbnail** | In the **first part's** folder, named `<ID>.jpg`; no ID → `<entry id>.jpg`. A 640 px JPEG. Replacing it overwrites its own file; removing it deletes the file. A name already on disk (shouldn't happen, the folder is the video's own) gets `-2`, `-3`… so nothing is overwritten. The database keeps only the path (`vid_videos.thumbnail_relative_path`, migration 0208). | Same as the screenshots: one video, one folder. |
| **Screenshots** | In the **first part's** folder, named `<ID>-01.jpg`, `-02`, `-03` (the slot number); no ID → `<entry id>-01.jpg`. A name already on disk, or held by another of the video's screenshots, quietly takes the next number (up to `-99`); nothing is overwritten. Like the video, a screenshot never moves when the ID changes later. | Everything about one video sits in one folder in File Station. The ID, not the filed file name, so a several-part video's screenshots don't carry `-part1`. |
| **Clash** | A taken name gets `-2`, `-3`… (up to 100). Taken = held by a **live or binned** part row, exists on disk, or chosen by an earlier part of the same filing. The `.nfo` clash checks the disk only (up to 99). | Nothing is ever overwritten, and a binned video can be restored to its own path. |

### Rules that keep it safe

- **Editing the ID never moves a file.** Changing the **first category** does: every
  part, the thumbnail, the screenshots and the `.nfo` move to the new category folder,
  same prefix folder and names (`MISC/ABP/ABP-073.mp4` → `JAV/ABP/ABP-073.mp4`). A taken
  destination or a missing part refuses the save before anything moves; a failed move or
  save moves everything back. The row and the new paths are written in one transaction.
- **Parts added later** (Edit → Add parts, top-level intake files only) join the folder of
  the video's **first part**, never a recomputed one. A one-part `ID.mp4` keeps its name;
  new parts are `ID-part2…`. So one video's parts never split across folders.
- **Order of operations (two stores, no shared transaction):**
  1. Validate input (zod), check the ID is free among live videos, default the category.
  2. Read **every** header first, so a vanished file stops the filing before anything moves.
  3. Choose all target paths.
  4. Move parts (and the `.nfo`). If one move fails, the already-moved files go back.
  5. Write the row. If that fails, **every** moved file goes back to where it came from.
  6. (Source B only) delete the `<ID>.jpg`. A failure here is a warning, not a rollback.
  7. The browser then saves the thumbnail (`<ID>.jpg`) and screenshots (`<ID>-0N.jpg`)
     one by one, as files beside the video. A refused picture
     doesn't undo the filing; the form lands on Edit.

  If a move-back itself fails, the error **names each stranded file's library path**
  rather than losing it.
- **The share refuses to overwrite** at move time, even after the path was chosen as
  free. A race loses the filing, never a video.
- **Every relative path is resolved inside its root** and refused if it escapes.

---

## 9. Source vs target at a glance

| | Source (before) | Target (after) |
|---|---|---|
| Video file | `…/ABP-073 [Prestige] - Summer story/ABP-073.mp4` | `<library>/Drama/ABP/ABP-073.mp4` |
| Multi-part | `ABP-073-1.mp4`, `ABP-073-2.mp4` | `ABP-073-part1.mp4`, `ABP-073-part2.mp4` |
| `.nfo` | `ABP-073.nfo` (A, B) | `<library>/Drama/ABP/ABP-073.nfo`, moved and renamed |
| `<ID>.jpg` | A: stays · B: **deleted** after save | thumbnail file `<library>/Drama/ABP/ABP-073.jpg` (640 px JPEG); its path in `vid_videos.thumbnail_relative_path` |
| Screenshots | chosen on the form | `<library>/Drama/ABP/ABP-073-01.jpg` … `-03` (1280 px JPEG) |
| `fanart.jpg` | A: used if no `<ID>.jpg`, stays · B: ignored | as above |
| Other files | untouched | — |
| Metadata | folder name, `.nfo`, file name, headers | `vid_videos` row + categories, tags, actors, and `vid_video_files` rows (`relative_path`, `original_file_name`, size, length per part) |

---

## 10. Decisions log (Min)

- **2026-12-04:** move from intake, don't upload into the DB; group by ID prefix; the
  path is fixed at filing.
- **2026-12-05:** several parts per video, named `-partN`.
- **2026-12-06:** browser upload capped at 500 MB.
- **2026-12-07:** a category is mandatory (MISC default) and is the top folder.
  *Intake from a folder*: any NAS folder; folder name → ID and title; `.nfo` → description;
  the `.nfo` moves beside the video.
- **2026-12-08:** `.nfo` actors fill the Actors field too.
- **2026-12-09:** genres prefill Tags (reversing 12-07); `<ID>.jpg` is preferred over
  `fanart.jpg`; the plain intake-folder list is removed.
- **2026-12-10:** *Pick files on the NAS*: related files by ID; `<ID>.jpg` deleted after
  filing; `<artist>` counts as an actor.
- **2026-12-11:** *Short videos* batch: no ID, title from the file name, header-only VR,
  no thumbnail, no duplicate check, `Short Video` category, hidden from Home by default.
- **2026-12-12:** screenshots move from `images/vid_<id>/screenshot-N.jpg` to beside the
  video as `<ID>-0N.jpg` (no ID → the entry's id); a taken name quietly takes the next
  number. Existing ones are moved by `video-library relocate-screenshots`, which also
  removes the emptied `images/vid_<id>` folders. Binned videos' screenshots stay where
  they are (their stored paths still work after a restore).
- **2026-12-13:** the thumbnail moves out of the database (`thumbnail_image` BLOB) to a
  file beside the video, `<ID>.jpg` (no ID → `<entry id>.jpg`), still 640 px; migration
  0208 stores its path. Old BLOB thumbnails still show until
  `video-library relocate-thumbnails` writes them out (and clears the BLOB). Binned
  videos keep their BLOB. Deleting a video for good deletes its thumbnail file too.
