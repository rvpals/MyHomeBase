# Video Library

A catalogue of the `.mp4` videos on the NAS. Videos arrive in an **intake folder**, are
**filed** — moved into the **library folder** and given an entry — and are then browsed,
played (VR in a headset), collected into favourites and albums, and looked after.

The video bytes never enter the database. Each entry is an index to files on the share.

- **Module:** slug `video-library`, *My Video Library*, sequence 15, icon `video`
  (migration 0194, mirrored in `DEFAULT_MODULES`).
- **Access:** holding the module. The folders are the exception: only an admin can set them.
- **Table prefix:** `vid_`.

---

## 1. Sections

Eleven sections in three groups. On desktop they're rows in the navigation tree; on a
phone they're the two-tier bottom bar. Section slugs are permanent, because each one
derives an icon slot `video_library_section_<slug>`.

| Group | Section (slug) | What it is |
|---|---|---|
| **Watch** | Home screen (`main`) | Every video, with filters, a List/Cards view, and Play (short videos hidden unless asked for) |
| | Short Videos (`shorts`) | The Short Video category as a plain list, filtered by tags or a combo, played back to back |
| | Favorites (`favorites`) | The household's favourite videos, each with a note |
| | Albums (`albums`) | Named, ordered sets of videos |
| | Video Tree (`tree`) | Browse by category, narrow by tag |
| | Keywords (`keywords`) | The words titles and descriptions use, ranked |
| **Manage** | Intake (`intake`) | The files waiting in the intake folder, plus upload (was the File group's only row; File removed 2026-12-17) |
| | Categories & Tags (`metadata`) | The two lists, and the combos |
| | Custom View (`templates`) | Named field sets a new video can start from (was Prefill Templates, under the old File group) |
| | Video Review (`review`) | Possible duplicates and missing files |
| | Recycled Videos (`recycled`) | The bin |
| | Configuration (`configuration`) | The two folders (admin only) |

Two editor routes sit outside the nav: **`new`** (`new?file=<a>&file=<b>`, *File a video*)
and **`edit`** (`edit?edit=<id>`).

---

## 2. The two folders

Both are module settings, set on Configuration with **Browse** and **Check access**. Each
check looks for the folder and probes that it accepts a write.

| Setting key | What |
|---|---|
| `intake_folder` | Where new `.mp4` files are dropped. Only the **top level** is listed. |
| `video_library_folder` | Where filed videos live. |
| `ignored_keywords` | Words the Keywords screen stops ranking, comma-joined in one row. |

Every path stored in the database is **relative to the library folder**, with forward
slashes. Re-pointing the setting at a copy of the folder therefore keeps working. Every
relative path is resolved inside its root and refused if it would land outside it.

---

## 3. Intake

- **Source switch** (three segments on desktop; a dropdown on a phone):
  - **NAS intake folder:** the list of `.mp4` files at the top of the folder.
  - **Intake from a folder that contains meta data:** see §3a.
  - **Short videos (several at once):** tick many clips in a folder inside intake; each
    becomes its own one-part video titled by its file name, no ID, no thumbnail, no
    duplicate check, filed into `Short Video/MISC/` with the batch's categories and tags.
    Sent in chunks of 25; a failed file stays in intake and the rest go on.
  - **Upload a file:** sends one `.mp4` of at most **500 MB** from the device into the
    intake folder, with a progress bar and Cancel. The cap is checked before sending and
    enforced again by the server as the bytes arrive (`/api/video-library/intake/upload`).
    A name already in the folder is refused. A half-written upload is never listed: it's
    written under a dot name and renamed when complete, and removed on any failure.
    A NAS reverse proxy may impose a lower limit of its own.
- **Preview** plays a file where it sits.
- **File it** opens the form, already filled in from the file:
  - **length**, read from the mp4 header;
  - **video ID**, guessed from the name;
  - **title**: the name tidied;
  - **description**: the text in the name's first round brackets, so
    `EBODY-0495 (hotel room).mp4` gives *hotel room*. Square brackets are ignored, since
    they're quality tags;
  - **VR flag**, from the header or the name.
- **Several files as one video:** tick them all and press **File selected**, or use
  **File with its other parts** on a file whose name shares a video ID with others
  (`3DVR-344A.mp4`, `3dvr-344_2.mp4`, `3DVR-344 part3.mp4`).
- **Two cards** sit above the list. **Instruction** is the short version. **How filing
  works** gives the full path rules (§4), with examples.

### 3a. Intake from a folder that contains meta data

A release often arrives as a folder:

```
ABP-073 [Prestige] - some text description/
  ABP-073.mp4          (or several .mp4 parts)
  ABP-073.nfo          Kodi-style XML
  fanart.jpg
```

- **Picking the folder:** *Choose a folder…* opens the server's folder browser. Any
  folder on the NAS can be picked by anyone with the module (Min's call; the
  Configuration browser stays admin-only). The screen shows what the folder holds:
  video ID, title, the `.nfo`, the thumbnail and the `.mp4` parts. *File it* opens the
  form (`new?folder=<full path>`).
- **What fills the form:**

  | From | Field |
  |---|---|
  | Folder name before `[` | **Video ID**. Must look like `ABC-123`, otherwise it's guessed as for an intake file. |
  | `[...]` | Ignored (the studio). |
  | Folder name after ` - ` | **Title**. If there isn't one, the `.nfo`'s `<title>`, then a guess. |
  | `<ID>.nfo` (any case), or the folder's only `.nfo` | **Description**, as `key = value` lines: `Title`, `Tagline`, `Plot`, `Genre` (comma-joined), `Actor` (every `<actor><name>`, comma-joined). Missing fields are left out; it's cut at 5,000 characters. **Genres are not made into tags or categories**: you decide from the text. |
  | Every top-level `.mp4` | The **parts**, in name order (`-2` before `-10`). At most 20. |
  | `fanart.jpg` / `fanart.jpeg` | The **thumbnail**: shrunk to 640 px on the server and shown on the form as a chosen thumbnail; saved after filing. At most 30 MB is read. |

- **A missing or unreadable `.nfo` or fanart isn't an error.** The form opens with that
  part blank and a note saying why. A folder with no `.mp4` is refused.
- **What moves:** only the `.mp4` file(s), into `CATEGORY/PREFIX/NAME.mp4` exactly as
  any filing (§4). **The `.nfo`, `fanart.jpg` and everything else stay in the folder**
  (Min's call). If the entry can't be written, the `.mp4`s go back into the folder.
- **Refused:** a relative path, or the library folder or anything inside it, since those
  videos are already filed.
- **No preview or frame grab** for these files: the stream route only serves the
  configured video folders.
- The rules are `src/lib/video-library/folder-intake.ts` (pure). The use-cases are
  `inspectIntakeFolder` and `prefillFromIntakeFolder`, and filing takes the folder as
  `fileVideoFromIntake`'s `sourceFolder`.
- **CLI:** `video-library intake --folder "<path>"` and `video-library file --folder "<path>"`.

---

## 4. Filing: where a file goes

Filing **moves** the intake file into the library folder. On one volume that's a rename,
instant whatever the size. Across volumes it's a copy and then a delete, and a busy
overlay says so.

### The layout

```
<library>/CATEGORY/PREFIX/NAME.mp4

<library>/Drama/3DVR/3DVR-344.mp4         first category Drama, ID 3DVR-344
<library>/Drama/3DVR/3DVR-344-part2.mp4   part 2 of a several-part video
<library>/Family/MISC/holiday.mp4         no ID: MISC prefix, original file name
<library>/MISC/3DVR/3DVR-344.mp4          no category chosen: the MISC category
<library>/Drama/3DVR/3DVR-344.jpg         its thumbnail, beside the video
<library>/Drama/3DVR/3DVR-344-01.jpg      screenshots, beside the video (-01 to -03)
<library>/Family/MISC/17-01.jpg           no ID: the entry's id
```

| Piece | Rule |
|---|---|
| **CATEGORY** | The video's **first** category, in chip order. **A category is required**: a video filed *or saved* with none gets **MISC** (`DEFAULT_VIDEO_CATEGORY`). The name is made safe as a folder: `\ / : * ? " < > \|` and control characters become `_`; trailing dots and spaces are trimmed; an empty result is `MISC`; `images` (any case) becomes `images_`, so a video never lands among the screenshots. |
| **PREFIX** | The video ID's text before its first `-`, upper-cased: 2–10 letters and digits with at least one letter (`3DVR-344` → `3DVR`). No ID, no dash, a letterless prefix, or a prefix of `IMAGES` gives `MISC`. |
| **NAME** | `<ID>.mp4`, upper-cased. With no ID, the intake file's own name. |
| **Parts** | One part: `<ID>.mp4`. Several: `<ID>-part1.mp4`, `-part2`… (`-part`, so it's never mistaken for a clash suffix). With no ID, each part keeps its own intake name. |
| **Clash** | A taken name gets `-2`, `-3`… (`3DVR-344-2.mp4`). It's taken if a live part *or a binned one* holds the path, if the file exists on disk, or if an earlier part of the same filing chose it. Nothing is ever overwritten. |

### Rules

- **Editing the ID never moves a file.** Changing the **first category** moves the
  video's parts, thumbnail, screenshots and `.nfo` to the new category folder, same
  prefix folder and names (`MISC/ABP/ABP-073.mp4` → `JAV/ABP/ABP-073.mp4`). A name
  already taken there refuses the save with nothing moved; a failed move puts everything back.
- **Parts added later** go into the folder the video's **first part** is in, so one
  video's parts never split across folders, even after its ID or categories change.
- **Order of operations:** every header is read before anything moves, so a vanished file
  stops the filing early. The files are moved, then the entry is written. If the entry
  can't be written, the files are **moved back** to intake. If one move of several fails,
  the ones already moved go back first.
- The form's **File** panel shows where each part will land, and updates as the ID or the
  first category changes.
- Pictures chosen before filing (thumbnail, screenshots) are held in the browser. They're
  saved one by one **after** the entry exists. A refused picture doesn't undo the filing:
  the form lands on Edit, where it can be added again.

The rules live in `src/lib/video-library/library-layout.ts` (pure, tested without a
disk). The moves are done in `fileVideoFromIntake` and `addVideoPartsFromIntake` in
`video-library.ts`.

---

## 5. A video's fields

| Field | Notes |
|---|---|
| **Video ID** | Optional. Upper-cased. Unique among live videos (case-insensitive); blanks are exempt. At most 40 characters. |
| **Title** | Required, at most 200 characters. |
| **Description** | At most 5,000 characters. |
| **Length** | Typed as `1:30:05`, `90:05` or seconds. Prefilled with the parts' total, and follows the total as parts are added or dropped until you type your own. |
| **VR** | Flat or VR. The player works out a VR file's layout from its name (§10). |
| **Language** | Japanese, Chinese or English (default Japanese). |
| **Captions** | Whether captions are available. |
| **Categories** | What kind of video. **Required** (left empty: MISC). The first one is the filing folder. |
| **Tags** | What it's about. |
| **Parts** | 1 to 20 files, in play order (§6). |
| **Thumbnail** | One JPEG, shrunk to 640 px, saved beside the first part as `<ID>.jpg` (no ID → `<entry id>.jpg`); the row keeps its path (`thumbnail_relative_path`, migration 0208). Before 2026-12-13 it was a BLOB in the row (`thumbnail_image`); such a thumbnail still shows, and `video-library relocate-thumbnails` writes it out as a file. |
| **Screenshots** | Up to three, each shrunk to 1280 px, saved beside the first part as `<ID>-<slot, 2 digits>.jpg` (no ID → the entry's id; a taken name takes the next number). Before 2026-12-12 they went under `images/vid_<id>/screenshot-<slot>.jpg`; `video-library relocate-screenshots` moves those. |

Categories and tags are created as you type them (the `TokenPicker` combobox). Saving a
video registers any new name.

**Thumbnail and screenshots** can be uploaded (at most 10 MB before shrinking), or
**grabbed** from a paused frame of any part. The frame grabber plays the intake parts
before filing and the library parts after. A frame is drawn at most 1920 px before upload.

---

## 6. Parts

Most VR releases ship as 3–4 files, so a video has **parts** (migration 0195), one row
each in `vid_video_files`, with play order `part_number` 1..n.

- **On New:** tick other intake files to add them as the next parts, drop one with ✕, and
  reorder with ↑ ↓. Nothing moves until **File video**.
- **On Edit:**
  - **Reorder:** saved at once.
  - **Add parts from intake:** next parts, beside part 1 (§4). A one-part `CODE.mp4`
    keeps its name; new parts are `CODE-part2.mp4` and on.
  - **Remove a part:** **deletes its file**, after a warning that names it. The row goes
    first, then the file, so a failed delete leaves an orphan file rather than an entry
    pointing at nothing. A video's only part can't be removed; delete the video instead.
- Each part has its own Play button, and playback runs on into the next part by itself.

---

## 7. Browsing and collections

- **Home screen.** Every video, most recently changed first. Filter by text, VR/flat,
  category and tag. A **View** switch (remembered per device) shows a **List** or
  **Cards**: thumbnail with length, VR and favourite marks, then title, ID, description,
  categories, tags and Play. Bulk actions (tick several, then Favorite or Add to album)
  are on the List only.
- **Video Tree.** Browse by category, narrow by tag. The picked video shows below the
  list with its pictures and Play. Counts come from an unfiltered read, so they don't
  shrink as you narrow.
- **Keywords.** Ranks the words titles and descriptions use. Pick one to list its videos;
  ✕ stops ranking a noise word (saved in `ignored_keywords`).
- **Favorites.** One list for the **household** (no per-user rows). ♡ a video on Home,
  the Tree or Edit, or on a ticked selection; each favourite can carry a short note.
  Newest first.
- **Short Videos.** Every video in the Short Video category, title/tags/length only.
  Narrow by text, tags or a combo; tick some or all and **Play selected** back to back,
  in order or shuffled. The Home screen leaves them off unless **Show short videos**
  (`?shorts=1`) or its category filter is Short Video. Rules: `short-videos.ts`.
- **Albums.** Named, ordered sets, shared by the household. Add with **Add to album…**
  (one video or a selection, or create an album on the spot). Open an album to reorder,
  take videos out, or **Play album** back to back, when every video in it plays the same
  way (all flat, or all the same VR layout).
- Albums and favourites point at **entries**, not files: a three-part video is in an album
  once and plays all three. A **binned** video drops out of its albums and favourites
  while binned and comes back on restore, because a restore reuses the same id. A
  **permanent** delete removes those rows.

---

## 8. Filling the form faster

### Custom View (was Prefill Templates; migration 0193)

Named sets of description, categories, tags, language, VR and captions, managed on
**Manage → Custom View** (slug `templates`; the code still calls them prefill templates).
Applying one on **File a video** **fills blanks**: it never replaces what you typed, but it
does set the language and the two flags. A view can be disabled without being deleted
(that only hides it from the form). Names are unique ignoring case. Stored as
`vid_prefill_templates.fields_json`.

**As a filter** (2026-12-17): the Home screen's **Custom View** dropdown (`?customView=<id>`,
every view, disabled ones too) keeps the videos holding the view's values —
`custom-view-filter.ts`. Categories and tags: the video has **all** of them (case ignored);
language, VR, captions: equal; rating: **at least** that many stars; description and
personal note: ignored. A view naming none of those matches every video.

### Prefill Category/Tags Combo (migration 0198)

A **combo** is a named set of categories **and** tags. The button above Categories, on
File a video **and** Edit, opens the picker: group tiles first, then the open group's
combos. Typing searches every combo in every group, matching names, groups, categories and
tags; with every combo Ungrouped the list is flat.

- Picking one **replaces** both lists **at once, without asking**, even when the video
  already has some. Nothing is saved until Save.
- A combo with an empty list **clears** that field: a real value, not "unset".
- **Groups** are optional, one per combo, each with a description and an uploaded icon
  (128 KB). Groups sort by name. Deleting a group moves its combos to *Ungrouped*.
- Managed on Categories & Tags → *Prefill Tags & Category Combo*.
- **Deleting a category or tag also strips it from every combo**, in the same
  transaction. Otherwise applying the combo and saving would quietly re-create it.

The combo UI is shared with My Journal and Documents (`TaxonomyComboPicker`,
`TaxonomyComboManager`, `ComboGroupTile`), and so are the rules
(`@/lib/shared/taxonomy-combos`, re-exported under video names by
`src/lib/video-library/combos.ts`). The tables are the Video Library's own.

---

## 9. Looking after the library

- **Categories & Tags** has two tabs:
  - **Categories & Tags:** the shared `TaxonomyManager`, one card per list; each name
    can have a description and an icon (PNG/JPEG/WebP/GIF, 128 KB, shown at about 20 px).
  - **Prefill Tags & Category Combo:** see §8.

  Deleting a category or tag never deletes a video: videos just stop being filed under
  it. There's no rename or merge.
- **Video Review** has two checks:
  - **possible duplicates:** the same total file size and the same length;
  - **missing files:** a part whose file is gone from the library folder, naming its
    video.

  It stats every file, so it runs only on its own screen. With no library folder set,
  the file check is skipped and the screen says so.
- **Delete** asks whether to also delete the files:
  - **Unticked:** the entry goes to **Recycled Videos**, row, taxonomy, part rows,
    screenshot rows and thumbnail together; the **files stay where they are**, so a
    restore needs nothing moved.
  - **Ticked:** the entry, every part's file, the screenshots and the thumbnail file are
    removed for good.
- **Recycled Videos** restores a video at its original id (refused if that video ID has
  since been taken), or deletes for good with the same files question. A newly filed
  video never takes a binned video's path.

---

## 10. Playing

The shared `VideoPlayer` (also used by Admin → Code Tester) streams from
`/api/video/stream?file=<full server path>`.

- **The stream route honours HTTP Range** (needed for seeking, multi-GB files and iOS) and
  HEAD.
- **Access:** the path must sit inside a configured video root, and the caller must pass
  *that root's* access check (the module grant, for the library and intake folders)
  before the file is even stat'ed. Anything else is a 404.
- **Flat:** full screen with one toolbar: back 10 s, play/pause, forward 10 s,
  previous/next part, seek, time, exit. It hides a few seconds after playback starts and
  comes back when the pointer (or a tap) reaches the lower-right corner. Escape or ✕
  leaves.
- **VR (WebXR, immersive):** the layout comes from the file name, defaulting to 180°
  side-by-side:

  | Name marks | Layout |
  |---|---|
  | `180` / `LR` / `SBS` / `3DH` | 180° side-by-side (the default) |
  | `360` + `TB` / `OU` / `over-under` | 360° top-bottom |
  | `360` + `SBS` / `LR` | 360° side-by-side |
  | `360` alone, or `360` + `mono` | 360° mono |
  | `mono` / `2D` without 360 | 180° mono |

- **In the headset:**
  - the trigger pauses, and pausing stands a **seek bar** for the current file in front
    of you, with the time and a one-line hint and a ray from each controller;
  - aim at the bar and pull the trigger to jump (playback stays paused), or pull it
    anywhere else to play on;
  - a thumbstick flick skips ±10 s;
  - the grip exits.

  Proven on the headset, 8K included.
- **On a phone** (Compact layout) the module works as everywhere else and flat videos
  play; VR videos say to use the Full layout.

---

## 11. Data model

No DB-level foreign keys (project convention); cascades are done in transactions in the
repository. Lists name their columns, so picture bytes are never read by a list query.

| Migration | Tables |
|---|---|
| 0193 | `vid_videos`, `vid_video_screenshots`, `vid_categories`, `vid_tags`, `vid_video_categories`, `vid_video_tags`, the bin (`vid_recycled_videos`, `vid_recycled_video_screenshots`, `vid_recycled_video_categories`, `vid_recycled_video_tags`), `vid_prefill_templates` |
| 0194 | Seeds the module row in `sys_modules` |
| 0195 | `vid_video_files`, `vid_recycled_video_files`; rebuilds `vid_videos` / `vid_recycled_videos` without their file columns. `duration_seconds` stays on the video: the editable length, prefilled from the parts' total. |
| 0196 | `vid_albums`, `vid_album_videos` (ordered, a video at most once per album), `vid_favorite_videos` (keyed on `video_id`, with a note) |
| 0198 | `vid_taxonomy_combo_groups` (with icon), `vid_taxonomy_combos` (`categories_json`, `tags_json`, `group_id`) |
| 0205 | `vid_video_actors`, `vid_recycled_video_actors`: `(video_id, actor_name NOCASE, sort_order)`, a free list with no master table. Backfills from each description's `Actor = …` line. |
| 0206 | `vid_actors`: an actor's optional profile, `name` (PK, NOCASE), `description`, `headshot_image` BLOB + type. Delete removes only this row; names on videos stay. |
| 0207 | `vid_saved_filters`: Library Entries' saved filters, `name` (unique NOCASE), `category_name`, `description`, `filter_json` (the condition tree, matched in memory by `entry-filter.ts`, never by SQL). |
| 0208 | `thumbnail_relative_path` on `vid_videos` and `vid_recycled_videos`: the thumbnail as a `<ID>.jpg` file beside the video. The old `thumbnail_image` BLOB stays for thumbnails not yet written out (`video-library relocate-thumbnails`). |
| 0209 | `vid_favorite_actors`: the household's favourite performers, `name` (PK, NOCASE), `created_at`. Separate from `vid_actors` so a heart needs no profile; Delete profile keeps it, Rename moves it. |

Notable constraints:
- `idx_vid_videos_code`: one live video per ID, ignoring case, blanks excluded.
- `idx_vid_video_files_relative_path`: two rows can never claim one file.
- Category, tag, album, template, combo and group names are unique ignoring case.

---

## 12. Routes, actions and the CLI

**API routes** (each checks the module grant):
- `/api/video-library/[id]/thumbnail`
- `/api/video-library/[id]/screenshots/[screenshotId]`
- `/api/video-library/categories/[name]/icon`, `/tags/[name]/icon`
- `/api/video-library/combo-groups/[id]/icon`
- `/api/video-library/intake/upload`
- the shared `/api/video/stream`

Picture responses are `private, max-age=300` with `nosniff`, and callers add a `?v=`
cache-buster.

**Server actions:**
- `video-library-actions.ts` and `video-library-combo-actions.ts`.
- Every action opens with `requireModuleAccess("video-library")`. Setting the folders
  uses `requireAdmin()`.
- No logic lives there; every action calls a use-case from `@/lib/video-library`.

**CLI:**
- `npm run cli -- video-library …`: `list` (with the Home filters), `show --id`,
  `intake`, `file-shorts`, `shorts`, `file` (moves files exactly as the browser does, with the same category-folder
  and MISC rules), `favorites`, `albums [--id]`, `keywords [--word]`, `review`,
  `templates`.
- `npm run cli -- video-library-combos …`: combos and groups.
- Full flags are in `CLI_registry.md`.

---

## 13. Where the code is

| Layer | Files |
|---|---|
| Rules and use-cases | `src/lib/video-library/`: `video-library.ts` (filing, parts, edit, delete, bin, pictures, taxonomy), `library-layout.ts` (paths, guesses from names), `albums.ts`, `favorites.ts`, `keywords.ts`, `review.ts`, `prefill.ts` + `templates.ts`, `combos.ts` + `taxonomy-combos.ts`, `settings.ts`, `schema.ts`, `ports.ts`, `repository.ts` (the only SQL), `file-store.ts` (the share), `image-processor.ts` (sharp) |
| Shared video | `src/lib/video/` (formats and the VR guess, mp4 header inspection, roots, stream URL) |
| Screens | `src/app/(protected)/modules/[slug]/video-library-*.tsx`. `video-library-section.tsx` composes each screen and reads only what that screen renders. |
| Navigation | `video-library-sections.ts` (sections, groups, hrefs, icon URLs), `video-library-shell.tsx` |
| Tests | Colocated `*.test.ts` against the in-memory fakes in `test-fakes.ts` |

---

## 14. Decisions (Min)

- **2026-12-04:** files move from intake rather than being uploaded into the DB; grouped
  by ID prefix; the path is fixed at filing.
- **2026-12-05:** several parts per video, named `-partN`; the video's length is stored
  and editable; removing a part deletes its file after a warning; favourites and albums
  are shared by the household.
- **2026-12-06:** taxonomy combos with groups; deleting a category or tag strips it from
  combos; combos apply without asking; the combo UI is shared with Journal and Documents.
- **2026-12-07:** a category is mandatory, defaulting to MISC, on filing and on edit; the
  first category is the top folder (`CATEGORY/PREFIX/NAME.mp4`); parts added later join
  the first part's folder.
- **2026-12-07:** *Intake from a folder that contains meta data*: any NAS folder, picked
  by any module user; the folder name gives the ID and title, the `.nfo` the description
  (genres stay text), `fanart.jpg` the thumbnail; only the `.mp4`s move, the rest is left.
- **2026-12-11:** short videos: batch-filed under a **Short Video** category (no ID,
  title from the file name, no thumbnail, no duplicate check), watched from their own
  screen, and hidden from the Home screen by default.
