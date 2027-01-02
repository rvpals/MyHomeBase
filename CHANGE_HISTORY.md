# Change History

## 2027-01-01 (night) — Share an exhibition by link; a HOME URL setting; the Control Center regrouped

**Migrations 0229** (`share_mode`, `share_token`, `share_password` on `pho_exhibitions`) **and 0230** (seeds the `home_url` setting). No `DEFAULT_MODULES` change, no new dependency.

- **Exhibitions → Settings → Exhibition Sharing Options**: **Private** (default), **Public** (anyone with the link walks it, no sign-in) or **Public with password** (generated, can be typed over). The link is the HOME URL + `/share/exhibition/<token>`, with Copy and **New link** (the old one stops working). Visitors get the walk-through, notes and full-size photos, never file names, paths, photo details or downloads; ten wrong passwords a minute lock a link for a minute. Shared exhibitions say so on their card. CLI: `exhibitions share`, `exhibitions new-link`.
- **Administration → Configuration → Application → HOME URL**: the NAS's outside address that shared links are built on; `http(s)` only, no query or fragment. CLI: `home-url`.
- **Control Center card** regrouped: Workbench retired; Code Library joins Journal & Notes, CSV Analysis joins a new **Tools** panel, and **Games** gets its own panel. The `homescreen_system_workbench` slot stays registered, now labelled "Tools system".
- Money panel shows **this month's spend** (the Expense dashboard's rule) and a T-Bill row.
- Home links open straight into things: Games card → `?game=<key>`, Household cards → `?add=1` opens Add product / Add HSA expense.
- Logic in `src/lib/exhibitions/sharing.ts`, `src/lib/settings/home-url.ts`, `src/lib/expense/month-spend.ts` and `src/lib/treasury-bills/` (with tests).
- `MyHomeBase_feature.md`, `CLI_registry.md` and `modules.md` updated.

## 2027-01-01 — Library View gets a movie projector; walk-throughs get graphics quality and richer rooms; a pop-up video player

**Migration 0228** (`show_projector` on `vid_library_rooms`, default off). No `DEFAULT_MODULES` change, no new dependency. Walk-through quality uses three `sys_module_settings` rows, so no migration.

- **Library View → Library settings** has **A movie projector** per room: a screen on the reading corner's wall and a projector on the ceiling. A video's page offers **▶ Project**, which seats you in front of the screen, dims the lights and plays the file with sound. VR videos keep Play in VR; a projection saves no position.
- **Graphics quality** for Exhibitions and Library View: Low / Standard / High for a screen and a headset, plus snap or smooth VR turning. Higher levels add reflections, warm room lights, bump detail, moulding, door casings and shadowed corners; walking eases in and out. F3 or `?stats` shows frame stats. CLI: `walk-quality`.
- Furniture is rounded and merged into one mesh per piece; the shared walk-through engine code was extended to match.
- **Pop-up video player** (`PopUpVideoPlayer`) gives a quick look at a file; the intake short-video list's ▶ previews use it, with an "Autoplay when preview video file" setting. Server file browser rows can carry an action.
- Exhibitions' list wraps each cover in a framed-picture style; Picture Browser gained small edits.
- Logic in `src/lib/walkthrough-quality/`, `src/lib/video/playback-clock.ts` and `src/lib/video-library/` (with tests).
- `MyHomeBase_feature.md`, `CLI_registry.md` and `components.md` updated.

## 2026-12-31 (night) — Administration goes one-screen; Library View and Exhibitions share one room dressing; Picture Browser gets a starting folder

**Migration 0227** (`carpet_pattern`, `carpet_color`, `wall_texture` on `vid_library_rooms`; defaults reproduce every room as it was). No `DEFAULT_MODULES` change, no new dependency.

- **Administration** is drawn like every other module: the name with a spin-out menu (an accordion on a phone) and each screen as a closable tab. The pinned Administration tab is an overview with one card per group and a status dot per screen (failed jobs, last backup, unread messages, counts). The hero shows user, module and unread counts and a **Save settings** button. Reset to defaults is a danger card on Configuration → Application. Daily Quotes opens Add quote and Import as tabs.
- **Library View** uses Exhibitions' drawn carpets (six patterns, theme colour or five named ones) and seven wall finishes; a texture-library picture still replaces what is drawn. The two modules now share `RoomDressingFields` and `src/lib/room-dressing`.
- **Exhibitions** walk-through shows a "Loading…" cover, offers **Go to VR**, and uses Library View's furniture; the shared walk-through engine, room and box code moved into `src/components/walkthrough-*.ts`.
- **Picture Gallery → Picture Browser** starts from a configurable folder (anywhere on the NAS, else the Journal archive) and can't go above it; a new **Configuration** screen sets it, with **Check access**. Thumbnails come from a new thumb route.
- Logic in `src/lib/admin/` and `src/lib/picture-browser/` (with tests).
- `MyHomeBase_feature.md`, `components.md`, `design.md`, `modules.md`, `new_module_ui.md` and `CLAUDE.md` updated.


## 2026-12-31 (afternoon) — Exhibitions rooms can use carpet and wall pictures from the texture library

**Migration 0226** (`carpet_texture_id`, `wall_texture_id` on `pho_exhibition_rooms` and `pho_exhibitions`). No `DEFAULT_MODULES` change, no new dependency, no new icon slot.

- **Picture Gallery → Exhibitions → Room settings** (and the exhibition's **Settings**) can pick a Carpet or Wall picture from the same grid Library View uses; admins upload them under Administration → Configuration → App Texture.
- A library picture replaces the drawn pattern and is shown exactly as uploaded (never tinted), repeating every 1.5 m. **None** keeps the drawn pattern and colours.
- A picture is checked when saved (right kind, still in the library); one deleted later reads as None, so no room points at a missing image. CLI: `exhibitions` extended.
- `MyHomeBase_feature.md`, `components.md` and the Exhibitions instructions updated.

## 2026-12-31 — Library View room settings, a typed texture library, and dressed Exhibitions rooms

**Migrations 0224** (Exhibitions room settings) **and 0225** (`sys_dashboard_textures.kind`, `vid_library_rooms`). No `DEFAULT_MODULES` change, no new dependency.

- **Video Library → Library View** gets a **Library settings** card that dresses each room: size, wood or carpet floor, wall colour and texture, and switches for furniture and plants. CLI: `video-library library-rooms`.
- **Admin → App Texture** is now the app's one texture library. Each picture is a **Background**, **Wall** or **Carpet** (20 of each); background pickers list backgrounds only.
- **Picture Gallery → Exhibitions** rooms get their own settings, frames, furniture and plants; the walk-through draws them. CLI: `exhibitions` extended.
- Journal entries (bulk overwrite, grid, calendar parts) and the Video Library main view carry small edits from the same working tree.
- Room-settings logic is in `src/lib/video-library/library-room-settings.ts` and `src/lib/exhibitions/` (with tests); texture kinds in `src/lib/dashboard-texture/`.
- `MyHomeBase_feature.md`, `CLI_registry.md`, `coding-guide.md` and `components.md` updated.

## 2026-12-30 (very late night) — Library View is arranged like a library, gets reading corners, and goes to VR

No migration, no `DEFAULT_MODULES` change, no new dependency, no new icon slot.

- **Video Library → Library View** rooms are laid out in aisles: double-sided stacks run off a central walkway and the walls stay clear. Every bookcase carries a range label of its first and last names in full, and each stack's end on the walkway shows the range of the whole stack.
- Each room has a **reading corner** by its entrance — couch, armchair and coffee table on a rug, floor lamps, a reading table with chairs, plants — arranged a little differently per room, the same on every visit.
- You can't walk through shelves or furniture; tap-to-walk finds the way round along the aisles. A "Loading the library in 3D…" cover shows until the building has drawn.
- **Go to VR** (shown when the browser offers a headset): left thumbstick walks, right turns, each controller casts a ray, and the trigger on a card opens its book as a two-page board in front of you. Play hands over to the VR video player, resuming from the saved spot; a flat video plays in the browser window.
- Floor plan and furniture footprints live in `src/lib/video-library/library-floor-plan.ts` (with tests); furniture models in `src/components/walkthrough-furniture.ts`.
- `MyHomeBase_feature.md` and the Library View instructions updated.

## 2026-12-30 (late night) — Video Library gets a 3D Library View; Exhibitions rooms get dressed

No migration, no `DEFAULT_MODULES` change, no new dependency. One new icon slot: `video_library_section_library_view`.

- **Video Library → Library View** (in the Watch group): the library as a 3D building to walk through. Three rooms in a row — **Performers** (favourites on the first bookcase, then A–Z), **Category** and **Video ID** (one card per code prefix, `MISC` last). Bookcases of four shelves hold portrait cards (headshot, category icon or cover, name, video count). Drag to look, click/tap the floor, W A S D or arrows; room buttons jump between rooms.
- Clicking a card opens a **book**: a contents spread of its videos with covers; clicking one turns to a spread with cover, details and **Play** (resume prompt included) beside the screenshots. Previous/Next and Escape turn pages. On a phone the book is one page.
- **Picture Gallery → Exhibitions** rooms look finished: plank floors, plaster walls, lit ceiling, skirting and door frames; each room's name is lettered in the script font above its doorway; pictures hang matted in moulded frames with shadow and a pool of light; a picture's note hangs as a wall label under it (up to five lines).
- The room surfaces are shared (`walkthrough-surfaces`), so both buildings match. Floor plan reuses the Exhibitions layout; list logic is in `src/lib/video-library/library-view.ts` with tests.
- `MyHomeBase_feature.md` updated.

## 2026-12-30 (night) — Picture Gallery gets a Picture Browser and 3D Exhibitions; Arrow Clearing zooms by pinch

**Migrations 0222** (`pho_picture_browser_favorites`) **and 0223** (`pho_exhibitions`, `pho_exhibition_rooms`, `pho_exhibition_pictures`). No `DEFAULT_MODULES` change, no new dependency. Two new icon slots: `gallery_section_picture_browser`, `gallery_section_exhibitions`.

- **Picture Gallery → Picture Browser**: the photo archive as a file list, one folder at a time, with File Center's filter, subfolder search, sorting, open in a tab, and download (several items as one zip). A thumbnail pops up when the pointer rests on a row, or when a finger holds it on a phone. It has its own household-shared favorite folders. Read-only.
- **Picture Gallery → Exhibitions**: walk-through 3D galleries. An exhibition is a line of named rooms joined by doorways; each room hangs up to 60 photos from anywhere in the archive, filled from an album or a folder. Pictures hang automatically in order; **pin** one to a wall and position to keep it there (pinning onto a pinned spot swaps the two). Each picture can carry a note, shown in the photo viewer's new **Note** panel beside EXIF. Walk with drag-to-look, click/tap the floor, W A S D or arrows. Paths only: deleting never touches a file. CLI: `exhibitions`.
- **Arrow Clearing**: pinch to zoom on a phone, anchored under the fingers so one gesture zooms and pans. The +/− buttons snap to the nearest level from wherever a pinch left it.
- New components `HoverThumbnail`; `VirtualFileList` gains `onItemPreview`; `PhotoViewer` gains `note`.
- `MyHomeBase_feature.md`, `components.md`, `coding-guide.md` and `menu_items.md` updated.

## 2026-12-29 (late night) — Removing a video file: only files that were there at open get deleted

No migration, no `DEFAULT_MODULES` change, no new dependency, no new icon slot.

- **Video edit → File card → Remove** now tells the two cases apart. A file the video had when Edit opened is deleted, and the warning says it goes whether or not you save. A file added during the same edit goes back to the intake folder under its original name (suffixed `-2`… if taken), so adding then removing never destroys it. Such a row is marked "added during this edit" and its Remove button is not red.
- If the row delete fails after the move, the file is moved back, so nothing is lost either way. CLI: `video-library remove-part --file ID [--to-intake]`.
- `MyHomeBase_feature.md` and `CLI_registry.md` updated.

## 2026-12-29 (night) — Arcade win celebration; Intake with metadata gets Autopilot tags and skips filed IDs; video files can be replaced

No migration, no `DEFAULT_MODULES` change, no new dependency, no new icon slot.

- **Arcade win celebration**: winning a game now lays a party over the board — a burst of glyphs, a shockwave ring, falling confetti and a big headline with a line of praise, fading after about 4 seconds or on tap — with the victory fanfare. The end panel glows brass and repeats the cheer. Covers Arrow Clearing, Sudoku, Minesweeper, Battleship, Chess, Bridge, Mahjong, Mahjong Match, Word Wizard, 2048 (reaching 2048), Make 24 (a Sprint that solved something) and Blackjack (cashing out ahead). Reduced motion keeps only the headline. New `WinCelebration` component and `useWinCelebration` hook; `GameOverPanel` gains `won` / `cheer`.
- **Video Library → Intake with metadata → Autopilot tags**: tags added to every video's own tags from its metadata (a repeat, any case, is kept once; empty adds none). CLI: `--tags "a,b"`.
- **An ID already in the library is skipped first**: no lookup, no download, nothing moved, and the log names the video that holds it.
- **Video edit → File card**: remove any part (even the only one), and add a file uploaded from this device or picked from intake — so a file is replaced by removing it and adding the new one. A video with no file says so, and Save warns.
- **Missing files**: the Art tab checks each part's file is still in the library folder and shows "file no longer there" instead of trying to grab a frame. CLI: `video-library missing-files --id N`.
- `MyHomeBase_feature.md`, `components.md` and `CLI_registry.md` updated.

## 2026-12-29 (evening) — Change history checklist; Intake with metadata needs no output folder; calendar import remembers when it last ran

**Migration 0221** (`sys_change_checks`). No `DEFAULT_MODULES` change, no new dependency, no new icon slot.

- **Administration → About → Change history** has a checklist: tick each logged change once it has been seen working after a deploy. One shared list, a plain tick, and **Mark all checked** per release to clear the backlog. Ticks live in the database; an item is keyed by its release heading and its own first line, so rewording a shipped item drops its tick. CLI: `change-checks` (`list`, `summary`, `check`, `uncheck`).
- **Video Library → Intake with metadata** no longer asks for an output folder. Each run builds its `<ID>/` folders in a hidden `.intake-work` folder inside the input folder and removes it when the run ends; a video that was not filed goes back to the input under its own name, and the next run in that folder recovers anything left by a crash or restart. The "Erase working folder" and "Automatic delete" settings are gone (the folders are always erased). CLI: `intake-with-metadata --in <folder> --all`, no `--out`.
- **My Journal → Calendar Import** now records the **date the import ran** (`journal.ics.last_import_date` in `sys_app_state`), not the latest event it wrote. A calendar holds future entries, so the old mark could sit in the future and push the next From date past events added in between. The screen reads "Last import: …"; From date still starts 7 days before it. CLI `--since-last` follows. Until the first import under the new rule, the old `journal.ics.last_event_date` is used only if it isn't in the future; it is no longer written.
- `MyHomeBase_feature.md` and `CLI_registry.md` updated.

## 2026-12-29 — Arrow Clearing fills every cell; phone lists get a preview line; Intake uploads several files

No migration, no `DEFAULT_MODULES` change, no new dependency, no new icon slot.

- **Arrow Clearing** boards now fill **every cell** with winding arrows up to 36 cells long, and every board is still solvable. Boards are tiled first, then peeled and repaired (a jammed piece is reversed or split), replacing reverse construction that stopped near 70% coverage. Each tier has its own scoreboard; scores and saved runs from the old boards stay listed as "(old boards)" and still resume.
- **Phone list rows get an optional preview line** (`compact: "preview"`, `compactOnly`): Journal entries show the start of the text, Documents and Household → Recipes show their description. `DataGrid` / `CompactDataGrid` gain the slot; mockup `docs/mockups/compact-data-grid-v2-mockup.html`.
- **Video Library → Intake → Upload several files**: pick many videos, each is uploaded to the intake folder in turn and filed under one shared category/tag set (with the combo prefill, now a shared `VideoLibraryIntakeBatchTaxonomy`). Uploads that fail or are removed can be deleted again. CLI: `discard-uploads --names A,B`.
- `MyHomeBase_feature.md`, `components.md`, `modules.md` updated.

## 2026-12-28 (night) — Home gets an optional one-screen layout

One migration (0220, data-only), no `DEFAULT_MODULES` change, no new dependency, no new icon slot.

- **Home screen layout** (Administration → Configuration → Application): one household switch, **Classic** (default, unchanged) or **One-screen**. Setting `home_screen_layout`, seeded by 0220; a missing or mistyped value reads as Classic.
- **One-screen Home** draws Home like a module: greeting, summary line, **+ Capture** (new journal entry, to-do, clip, expense or document) and a ≡ menu of the systems. Each system opens as a closable tab; the pinned **Today** tab holds review chips (failed sign-ins, suspicious visits), My Shortcuts, TODO, a systems grid with one live figure per system, and Moments. No tree, no phone bottom bar.
- New `AttentionStrip`, `CaptureMenu`, `SystemTile` components; library logic in `home-dashboard` (`attention`, `glance`) and `settings/home-screen-layout`, with tests. The old home page moved to `classic-home.tsx`.
- `MyHomeBase_feature.md`, `components.md`, `design.md`, `new_module_ui.md` updated. Mockup: `docs/mockups/home-one-screen.html`.

## 2026-12-28 (evening) — Card import gets a Match cards table; Video edit gets an Art tab

No migration, no `DEFAULT_MODULES` change, no new dependency, no new icon slot.

- **Match cards** (Expense → Credit Card Usage → Import CSV): each different Card value in the file gets a dropdown of the cards, pre-filled from the saved mapping, then by exact name. Matches are saved with the mapping (by card name, so a rename survives). A cell with no match still falls back to exact name; otherwise the row is skipped with its reason. CLI imports honour saved matches.
- `CsvImportPanel` gains `valueMatch`; `csv-import` gains `distinctMappedValues` and `suggestValueMatches`; `components.md` updated.
- **Video Library → Edit**: the pictures move to an **Art** tab, and Save / Back sit in a sticky toolbar top-right on every tab, with Delete below the form.
- `MyHomeBase_feature.md` updated.

## 2026-12-28 (midday) — Expense Credit Card Usage; My Journal drafts follow you between devices

Two migrations (0218, 0219), no `DEFAULT_MODULES` change, no new dependency. One new icon slot (`expense_section_credit_card_usage`, default concept `chart`). One new import type, `CardBalance` (permanent).

- **Credit Card Usage** (Expense, new section): once a month record what each card's statement says is due. One entry per card per month; a newer one replaces the older (form and CSV alike). Tiles for the latest month's total, change from the month before, monthly average and highest month; a Trend chart (total or one line per card); a By month table; editable entries list. Kept apart from transactions. Table `exp_card_balances` (0218).
- **Import CSV** for card balances: several cards and months in one file, cards matched by name to Meta Data, saved mappings. CLI: `import-card-balances-csv --file <path> [--mapping <name>]`. `CsvImportPanel` gains `hideDuplicateToggles`.
- **Journal drafts on the server** (My Journal → New Entry): the draft is also kept on the server, one per user, so it follows you across devices; the newer of the server and browser copies wins. Table `jrn_drafts` (0219). Plain text, even for an entry later encrypted.
- **"Continue your draft?"** asks on any other Journal screen while a draft waits; No then asks whether to remove it. **Preferences → New entry → Keep draft for new entry** (on by default) turns drafts off. CLI: `journal-draft --user <id> [--discard]`.
- `MyHomeBase_feature.md`, `components.md`, `CLI_registry.md` updated.

## 2026-12-28 — Video Library gets Intake with metadata

No migration, no `DEFAULT_MODULES` change, no new dependency. One new icon slot (`video_library_section_intake_with_metadata`, default concept `magic`).

- **Intake with metadata** (Video Library → Manage → Intake): Video Library Preparation and Intake's Autopilot on server in one background run, for videos that arrive with no `.nfo` or cover. Pick an input and an output folder, read the input (each `<ID> (note).mp4` or `<ID> (note)` folder of parts), tick videos, add them to a queue, then **Start Autopilot on server**.
- For each video it looks the ID up, builds `<output>/<ID>/` (`.nfo` with the note, `fanart.jpg`, two screenshots), moves or copies the video in, then files it as Autopilot does. When no source knows the ID, or the output folder exists, that video is left untouched and the log says why.
- Own Instruction card, run card, log, queue and Configuration settings; log also goes to the System Log as `video-library/intake-with-metadata`.
- CLI: `intake-with-metadata --in <folder>` lists; add `--out <folder> --all` (or `--names`) to run.
- `prepareOne` and `ItemOutcome` in `video-prep` are now exported for reuse.
- `JAVINIZER_ADOPTION.md` added; `MyHomeBase_feature.md`, `CLI_registry.md`, `modules.md` updated.

## 2026-12-27 (late night) — Intake Autopilot files under the categories picked on the Queue card

No migration, no `DEFAULT_MODULES` change, no new dependency, no new icon slot.

- **Autopilot categories** (Video Library → Intake → Queue card): a category picker, the same one as the New Video form and limited to existing categories. Both Autopilots (browser and server) file every video under the picked categories, **JAV** by default; the first one picked is the folder each video is filed into, and an empty pick files as JAV.
- The pick is kept with the queue in this tab (a queue stored before it existed reads as JAV). **Start queue** ignores it.
- The Autopilot start line in the log names the categories ("filing under JAV, Drama").
- CLI: `video-library autopilot --categories "JAV,Drama"` (default JAV).
- `MyHomeBase_feature.md` updated to match.

## 2026-12-27 (night) — One-screen hero module name shrinks

No migration, no `DEFAULT_MODULES` change, no new dependency, no new icon slot.

- The module name in the one-screen hero drops from 34px to 17px on desktop and from 24px to 12px on compact (`OneScreenFrame`).
- `new_module_ui.md` hero table updated to the new sizes.

## 2026-12-27 — Video Library Preparation gets screenshots and VR mode; intake warns early about a duplicate video ID

No migration, no `DEFAULT_MODULES` change, no new npm dependency, no new icon slot. One new Video Library setting row (`check_duplicate_video_id`, on when unset).

**Video Library Preparation (Tools)**

- **Download screenshots** (switch starts on; CLI `--screenshots`): two screenshots per video, saved as `<ID>_SS_01.jpg` and `<ID>_SS_02.jpg` beside `fanart.jpg`. A failing URL is skipped for the next (at most 6 tries). PNG and WebP pictures are converted to JPEG.
- **Cover fallback**: when the finding source's cover fails, the other sources are asked for theirs.
- **VR Video** (CLI `--vr true`): each sub-folder of the input is one video, named after its ID, and every `.mp4` in it is a part kept under its own name. Moved or copied all-or-nothing; a folder of more than 20 parts is skipped; loose top-level `.mp4` files are left alone.
- **Clean-up now moves** each video into its folder (instant on one volume) instead of copy-then-erase; the screen's switch starts on.

**Video Library**

- **Intake takes `<ID>_SS_##.jpg`** (up to 3) as the video's screenshots; with those, both Autopilots grab no frames. The pick-files path never takes an `_SS_` file as the thumbnail.
- **Check for duplicate video ID before saving** (Configuration → Intake, admin-only, on by default; CLI `check-duplicate-id [on|off]`): the New Video form asks to open the existing video in a separate tab as soon as intake reads a taken ID, and again when the ID is typed over. Autopilot is never asked.

**Docs**

- `MyHomeBase_feature.md`, `modules.md` and `CLI_registry.md` updated to match.


## 2026-12-26 (night) — Every one-screen module gets its hero search, at-a-glance line and primary action

No migration, no `DEFAULT_MODULES` change, no new npm dependency, no new icon slot (one missed registration added: `admin_section_display_settings_taxonomy_chips`).

**Shell**

- **`HeroSearch`** (`src/components/hero-search.tsx`): the Journal's hero search, generalised. A magnifier beside `≡` opens a field in place; Enter navigates to the section that shows results.
- **`src/lib/shared/glance.ts`**: shared count and recency wording ("1 entry", "yesterday", "N days ago"), so every module's summary reads the same.

**Modules**

- **Documents, Video Library, Clips, Code Library, Music Library, Expense, CSV Analysis, Investments, Attendance, Classroom and Picture Gallery** each gain a one-line summary in the hero, composed in the module's own `glance.ts` with tests (e.g. "312 documents · last filed 3 days ago").
- **Search** in the hero for Documents, Video Library, Clips, Code Library, Music Library and Investments (ticker search).
- **Primary action** in the hero: + File document, + File videos, + New clip, + New snippet, + Scan music, + Add transaction, + New entry (CSV Analysis).
- Repository ports gain small aggregate reads for the tallies (Video Library `getVideoTally`, and the Documents, Clips, Code Library and Expense equivalents).
- The Journal's own search view is replaced by the shared `HeroSearch`.

**Docs**

- `MyHomeBase_feature.md`, `components.md` and `new_module_ui.md` updated to match.


## 2026-12-26 — One-screen hero becomes one row; Home moves to the floating cluster; Journal gets search, a glance line and + New entry

No migration, no `DEFAULT_MODULES` change, no new npm dependency, no new icon slot (the Home button reuses `chrome_tree_home`; its `where` text changed).

**Shell (every one-screen module)**

- **The hero is one row.** Icon, name, the module's description behind a green hint dot titled "About <module>", the `≡` menu button, then optional hero actions; at the right end a one-line summary and a primary action. On a phone the summary drops under the name and an open hero search takes its own line.
- **Home moves into the floating cluster**, before the bell, replacing the blue dot before the tabs. `OnePageUiTab` and `ModuleTabBar` lose their `homeHref` prop.
- **Inactive tabs are greyed back** (sunken fill, fainter border, dimmed icon, theme tokens only) and return to full strength on hover.
- **`OneScreenShell`** takes three new optional props: `heroActions`, `heroSummary`, `heroPrimaryAction`.

**My Journal**

- **Search** beside the menu on every tab: the field opens in place and lands on Entries with the results.
- **At a glance**: "8,361 entries · last written today", composed in `src/lib/journal/glance.ts` (`getJournalGlance`, `describeJournalGlance`) with tests.
- **+ New entry** button at the hero's right end (the label hides on a phone).

**Docs**

- `CLAUDE.md`, `new_module_ui.md`, `modules.md`, `design.md`, `components.md`, `compact-screen-coding-guide.md` and `MyHomeBase_feature.md` updated to match: every module is one-screen, new modules are built that way from the start, compact screens render as tab body inside the frame.

## 2026-12-25 (evening) — The last eight modules move to the one-screen UI; tabs become a reusable strip you can drag

No migration, no `DEFAULT_MODULES` change, no new npm dependency, no new icon slot (the section slots keep their ids; only their `where` text changed).

**Modules**

- **Tools, Games, Clips, Code Library, CSV Analysis, Picture Gallery, Music Library and Classroom** now draw no tree and no bottom bar: a spin-out menu beside the module name and sections as closable tabs. Every module is on the one-screen UI; only Home and Admin keep the two-tier shell.
- **Flat or grouped as before.** Tools, Games, Clips, Code Library, CSV Analysis, Picture Gallery and Music Library are flat; Classroom keeps its Attendance and Exam groups, headings on the first row.
- **Games' hand-built shell is gone**, as is Classroom's, the last hand-built `TwoTierShell`. A game still plays in a full-size Modal; while any Modal is open the floating cluster and the hero step down to z-index 0 so they can't paint over its close button.
- **Music Library** opens on a small collapsed intro card now that its heading is gone.

**Tabs**

- **`OnePageUiTab` (1PAGE_UI_TAB)** is the tab strip pulled out of `ModuleTabBar` as a reusable, presentation-only component: the blue home dot plus raised-button tabs. Any one-page screen can use it.
- **Drag to reorder, desktop only.** Press a tab and drag it sideways; neighbours slide aside and the strip scrolls near its edges. The pinned tab never moves. A phone swipes the strip instead. The order is kept with the list, per browser window.
- **`moveTab`** in `@/lib/module-tabs` is the reorder rule (pinned tab fixed, index clamped), with tests.

**Docs**

- `components.md`, `design.md`, `new_module_ui.md`, `modules.md`, `CLAUDE.md` and `MyHomeBase_feature.md` updated to match; the "copy `tools-shell.tsx`" pointers now name `expense-shell.tsx` and `journal-shell.tsx`.

## 2026-12-25 — One-screen tabs become raised buttons; Home leaves the menu for a blue dot

No migration, no `DEFAULT_MODULES` change, no new npm dependency, no new icon slot. The `chrome_module_menu_home` slot is retired in its label and `where` text only; its id is kept so an uploaded icon isn't orphaned.

**Shell (every one-screen module)**

- **Home is a blue dot.** The spin-out menu no longer carries a Home item; a small blue dot before the tabs goes back to the application home screen. It stays put while the tabs scroll sideways on a phone.
- **Tabs are raised buttons.** Each tab is opaque, bordered all round and lifted like a card; the active one takes a brass border and tint. The rule under the row is the row's own border.
- **Menus without a lead.** With no ungrouped sections (Video Library, Investments) the group headings take the menu's first row instead of leaving a gap. `menuLayout` accepts a zero lead, with tests.

**Docs**

- `new_module_ui.md`, `design.md`, `components.md`, `MyHomeBase_feature.md` and the Document Library mockup updated to match.

## 2026-12-24 (evening) — My Journal, Investments and Expense move to the one-screen UI

No migration, no `DEFAULT_MODULES` change, no new npm dependency, no new icon slot (the Investments section slots keep their ids; only their `where` text changed).

**My Journal**

- **One screen, no tree, no bottom bar.** Home, then the six sections no group lists fill the two menu columns row by row, then Data Management and Configuration. An entry and a saved place's entries open as tabs that follow the reader record to record and close back to the tab that opened them; New Journal Entry's tab closes back to its opener too.

**Investments**

- **One screen, now in two groups.** Portfolio (Positions, Transactions, Accounts, Tax Lots, T-Bill, Import) and Research (Watch & Test, Charts, Heat Map, AI Export, Settings). `STOCK_SECTIONS` is reordered to group order, so the desktop tree on other modules shows the same two headings.

**Expense**

- **One screen, flat.** Home and seven sections in the spiral menu; links from Meta Data, Dashboard, Analysis and the Journal open the matching tab with their query string.

**Shell**

- `CompactDataGrid`'s sticky toolbar and header offset now respect `--shell-sticky-top`, so they clear the floating utility cluster on one-screen modules.
- `module-tabs` (`tabs.ts`, `menu-layout.ts`) extended for record tabs and ungrouped sections beside groups, with tests.

**Docs**

- `new_module_ui.md`, `design.md`, `components.md`, `modules.md`, `CLAUDE.md` and `MyHomeBase_feature.md` updated to match.

## 2026-12-24 (later) — Video Library joins the one-screen UI; the menu learns groups

No migration, no `DEFAULT_MODULES` change, no new npm dependency, no new icon slot (the Video Library section slots keep their ids; only their `where` text changed).

**Video Library**

- **One screen, no tree, no bottom bar.** The menu beside the module name spins out as two columns, **Watch** and **Manage**; a section opens as a closable tab. **File a video** and **Edit video** open as tabs too. On a phone the columns line up with the screen edges.

**Shell**

- **Grouped menus.** `ModuleMenuFan` takes `groups`: one column per group heading (a flat module keeps its spiral / straight drop). `OneScreenShell` now accepts grouped sections instead of dropping the headings.
- New pure `src/lib/module-tabs/menu-layout.ts` (`splitMenuNodes`, `menuLayout`) with a colocated test.

**Docs**

- `new_module_ui.md`, `design.md`, `components.md` and `MyHomeBase_feature.md` updated to match.

## 2026-12-24 — Document Library becomes the first one-screen module

No migration, no `DEFAULT_MODULES` change, no new npm dependency. **One new icon slot**, `chrome_module_menu_home` (shared chrome, "Home (module menu)"); the seven Documents section slots keep their ids and only their `where` text changed.

**Document Library**

- **One screen, no tree, no bottom bar.** The module name carries a menu that spins out beside it (Home first, then every section); choosing a section opens it as a **closable tab** under the description. The first tab is the module's own home list. Editor routes (new / edit a document) open in the tab area too. On a phone the same layout applies, with the tab row scrolling sideways.
- Open tabs are remembered per device (`src/lib/module-tabs/`), and the navigation tree on every *other* module still lists the Document Library's sections — following one opens its tab.

**Shell**

- **`OneScreenShell` / `OneScreenFrame`** (`ModuleMenuFan`, `ModuleTabBar`): the opt-in shell for converting a module; `ModuleShell` was reworked to share its inputs. `<html data-shell="one-screen">` reserves no side column and no bottom bar.
- **`FloatingUtilityCluster`**: a one-screen module has no header, so the bell and profile menu float as a small pill top-right. The one sanctioned exception to the closed floating list (deliberately not switchable, so a profile menu can't be hidden).
- `useStoredValue` extended for the tab state.

**Docs**

- New `new_module_ui.md` (coding guide and converted-modules list) and `docs/mockups/document-library-one-screen.html`; `CLAUDE.md`, `design.md`, `modules.md` and `components.md` updated to match.


## 2026-12-23 — Video Library Preparation: fallback sources, faster move/copy; Code Tester source check

No migration, no `DEFAULT_MODULES` change, no new icon slot. **One new npm dependency, `cheerio`** (free, MIT; HTML parsing for the JavBus and Jav321 pages) — run `npm install` / republish so the NAS build has it.

**Tools → Video Library Preparation**

- **Fallback sources.** A video ID is looked up on r18.dev first, then **libredmm**, **JavBus** (English pages) and **Jav321** — the first source that finds it wins. A source that fails 3 lookups in a row is left out for the rest of the run; the run only gives up when every source has been left out. The Log names each source tried and why it passed, and which one found the video.
- **Same-video checks** (ported from Javinizer's ID picker) stop a search hit for a different video being accepted, and Cloudflare / proxy block pages and JavBus's age wall are recognised and reported as such.
- **Clean up input** now **moves** the video into its folder (instant on one NAS volume) instead of copy-then-delete; a failure moves it back. With it off the video is copied, as a quick copy-on-write clone where the volume allows. The Log times each move or copy, with a MB/s rate for slow ones.

**Admin**

- **Code Tester → Video source check** (was "r18.dev check"): pick a **Source** — r18.dev, libredmm, JavBus or Jav321 — and walk the same timed steps against it, with a diagnosis that also knows JavBus's age wall. CLI: `check-r18 [--source javbus] [--id ADN-574]`. Still never part of Test all.

**Behind it**

- New `src/lib/video-metadata/` files: `fallback-source.ts`, `movie-id.ts`, `challenge.ts`, `text.ts`, `fake-http.ts`, `sources/libredmm*.ts`, `sources/javbus*.ts`, `sources/jav321*.ts`; extended `video-prep` (move/copy ports), `code-test/r18-check.ts` and `r18-diagnosis.ts`; colocated tests. `MyHomeBase_feature.md`, `CLI_registry.md`, `modules.md` and `JAVINIZER_PORTING_PLAN.md` updated to match.

## 2026-12-23 — Video Library: Random video, performer views, tag rename; Code Tester r18.dev check; security-warnings switch

**One migration, `0217_seed_show_security_alerts`** (data-only: a `show_security_alerts` row in `sys_app_settings`, default on; apply on the NAS with the publish). No `DEFAULT_MODULES` change, no new npm dependency, no new icon slot.

**Video Library**

- **🎲 Random video** on the list: draws one video from those shown (filters and the short-video rule apply), optionally narrowed by tags first. The pick shows as a card with Play and the usual actions; **Pick another** never repeats it. CLI: `video-library random [--tags "A,B"] [--shorts]`.
- **Performers** has a **View** switch — **CoverFlow** (default), **Cards** or **List**, remembered per device. Every view has Edit, **Rename** and the heart. Rename fixes a name on every video; onto an existing performer the two merge, and a merge also swaps the old tags in Intake Tag parsing rule targets.
- **Rename a category or tag** (Meta Data → Categories & Tags): changes it on every video, binned videos, saved combos and tag parsing rules in one transaction; onto an existing name it merges. A renamed category's files stay where they were filed. CLI: `video-library rename-tag|rename-category --name OLD --to NEW`.

**Admin**

- **Code Tester → r18.dev check** answers "why can't Video Library Preparation reach r18.dev from this server?": it walks DNS, TCP over IPv4 and IPv6, TLS, the home page, the API, the tool's own lookup and the cover download, carries on past a failure and ends with a one-line diagnosis. Never part of Test all. CLI: `check-r18 [--id ADN-574]`.
- **VR Video** length is now found in more places (fragmented and recorder-made mp4s that leave the movie header at zero) and says where it came from.
- **Application Configuration → Security warnings**: a switch for the admin Home banners about unreviewed failed sign-ins and suspicious visits. Off hides both and skips their counts; the events are still logged and listed under System Messages → Security.

**Home**

- The Household panel on Home also lists **Home Products** and the **HSA Tracker**.

**Behind it**

- New `src/lib/video-library/random-video.ts`, `src/lib/code-test/r18-check.ts`, `r18-diagnosis.ts`, `r18-network.ts`, `src/lib/settings/security-alerts.ts`; extended `mp4-inspect`; colocated tests. `MyHomeBase_feature.md`, `CLI_registry.md` and `components.md` updated to match.

## 2026-12-22 — Video Library: reads the Personal note; longer titles; intake log keeps everything

No migration, no `DEFAULT_MODULES` change, no new dependency, no new icon slot.

**Video Library — Intake**

- A metadata folder's `.nfo` `<personal_note>` (what Tools → Video Library Preparation writes) now fills the New Video form's **Personal note** — from a folder or a picked file — and both Autopilots file it. It is cut to 2,000 characters, with a note on the form when it was.
- A video **title** may now be up to **400 characters** (was 200). A longer title from a folder name or `.nfo` is simply cut to fit instead of refusing the filing.
- The Intake **Log** no longer stops at 200 lines: it keeps everything until **Clear**. If the browser tab's storage fills, the older half is dropped with a warning line, so the queue itself is always saved.

**Behind it**

- `parseVideoNfo` reads `personalNote`; new `fitVideoTitle` and `shedIntakeQueueLogForStorage`; colocated tests extended. `MyHomeBase_feature.md`, `modules.md` and `JAVINIZER_PORTING_PLAN.md` updated to match.

## 2026-12-22 — Home Products: linked documents; PopUpHint grows up

**One migration, `0216_create_household_product_documents`** (new table `hsh_product_documents`, apply on the NAS with the publish). No `DEFAULT_MODULES` change, no new npm dependency, no new icon slot.

**Household — Home Products**

- A product can link to **any number of Document Library documents** (manual, warranty, receipt). On the editor's Main tab, **Upload…** files a new document (title "Brand Product Model manual", category **Manuals**, the product type as a tag, all editable) and links it; **Link existing…** searches the library; **Unlink** drops the link and keeps the document.
- A small **book** button opens the linked documents from the editor, each card and a new Documents column in the List: one document opens straight away, several show a short list. A document that has left the library shows as missing.
- A product must be saved first. Deleting a product keeps its documents. Reading or changing links needs access to **both** Household and Documents; without Documents the feature is hidden.
- CLI: `products --documents`, `--attach-document`, `--link-document`, `--unlink-document`.

**Components**

- `PopUpHint` is portalled to `<body>` and placed from the dot's rect, so a scroller or frame can't clip it; it flips above when there's no room and stays inside the viewport. A hint too long for the bubble is capped and ends in **More…**, which opens the whole text in a dialog; the bubble stays open while the pointer crosses onto it. A scroll closes it on touch.
- DataGrid column hints now render as a `PopUpHint` dot instead of a `Comments` dialog; the Admin Locations, Attendance, Journal and Stock grids and the random-journal widget follow.

**Behind it**

- New `src/lib/household/product-documents.ts` (reaches the library only through a four-method port, `ProductDocumentLibrary`), `product-document-defaults.ts` (import-free, for the client editor), an upload route at `/api/household/products/[id]/documents` (a server action caps the body at 1 MB), and a colocated test.

## 2026-12-22 — Tools: Video Library Preparation

No migration, no `DEFAULT_MODULES` change, no new npm dependency. One new icon slot (`tools_section_video_library_prep`) and one new module setting (`tools_video_prep_root`, the new **Video Library Preparation root folder** under Administration → Configuration → Application; blank = off).

**Tools**

- New **Video Library Preparation** section (and Dashboard card). Pick an **Input folder** of `.mp4` files named `NSIS-0449 (some note).mp4` and an **Output folder**; **Start Processing** looks each video ID up on r18.dev and builds `<Output>/NSIS-0449/` holding the video copied as `NSIS-0449.mp4`, the cover as `fanart.jpg`, and `NSIS-0449.nfo` with what r18.dev knows plus a new `<personal_note>` element holding the note from the file name — the shape the Video Library's "Intake from a folder that contains meta data" reads.
- **Clean up input after each item being process** erases each input file once its folder is complete; off, the input files are never touched.
- A file is skipped and left alone when its name has no video ID, an earlier file (A–Z) had the same ID, its output folder already exists, or r18.dev doesn't know it. A failure while a folder is built removes the half-built folder. With no usable cover the folder is still built, without `fanart.jpg`. Three refusals from r18.dev in a row end the run.
- A progress bar, a timestamped Log of every step, and **Stop** (finishes the current file first). Runs live in memory, one at a time, polled every second, like the Camera Roll Sorter's. Both folders are confined to the admin's root.
- CLI: `video-prep --in <folder> --out <folder> [--clean-up true]`. Instruction card on the screen.
- The Video Library's `.nfo` reader does not read `<personal_note>` yet, so the note reaches a filed video's Personal note only once that follow-up lands.

**Behind it**

- New `src/lib/video-metadata` (r18.dev lookup with Javinizer's content-ID candidates and same-video guard, cover download that refuses DMM's NOW PRINTING placeholder, `.nfo` writer, one request per second with 429/503 retry and `Retry-After`) and `src/lib/video-prep` (the run), with tests. Ported in part from Javinizer-Go (MIT); its 24,271-row DMM prefix table is generated into a module by `scripts/gen-content-id-prefixes.mjs`, and its recorded r18.dev replies are the test fixtures.
- `JAVINIZER_PORTING_PLAN.md`: the evaluation of what to port from Javinizer-Go, and what not to.

## 2026-12-22 — Video Library: Autopilot on server

No migration, no `DEFAULT_MODULES` change, no new npm dependency, no new icon slot. Needs **ffmpeg** on the app server (the SynoCommunity package on the NAS) — a program, not a package.

**Video Library — Intake**

- **Autopilot (#) on server** (4th button on the Queue card) files the queue in the background on the app server, so the browser can be minimised or closed. The items move to the server and leave the tab's queue. Each video is filed as an untouched form would be (JAV, Japanese, the parsed fields), with 2 sample screenshots and, when the folder brought no picture, a thumbnail from the 5th frame. A video that can't be read or filed is logged and skipped. No pause between videos. One run at a time.
- New **Autopilot on server** card on Intake: status, **Stop autopilot** and the run's log, refreshed every 2 s, from any tab or device. A stopped or broken run offers **Back to the queue** for what it never reached; **Clear** forgets a finished run. The run lives in memory — a restart loses the live view, never a filed video — and every line is also written to the System Log (`video-library/autopilot`; DEBUG adds each frame grab's time and the server's memory).
- Browser Autopilot and the server run now share one set of log lines, the form's starting values and the skip rule (`autopilot-filing.ts`), so both say and file the same thing. Browser Autopilot also skips a video whose length reads as 0.
- **ffmpeg path** on Configuration → Intake (admin-only) with **Test**. Blank finds the SynoCommunity ffmpeg 8, then 7, then `/usr/bin/ffmpeg`, then the PATH.
- CLI: `video-library autopilot --folders "a|b" [--pick DIR --names "x.mp4,y.mp4"] [--erase-folder yes]`.
- New in `src/lib/video-library`: `intake-autopilot`, `autopilot-job-registry`, `autopilot-filing`, `ffmpeg-frame-grabber`, with tests (the ffmpeg adapter is untested). `INSTRUCTION_SETUP_SYNOLOGY.md` has an ffmpeg section.

## 2026-12-22 — Video Library: intake Autopilot, tag-parsing rules, sample screenshots; Journal save closes; faster Product pictures

Migration **0215** (`vid_intake_tag_rules`, `vid_intake_tag_rule_targets`). No `DEFAULT_MODULES` change, no new dependency, no new icon slot.

**Video Library — Intake**

- **Autopilot start** runs the intake queue with no clicks: each form fills from its parsed data, captures 2 sample screenshots, takes a thumbnail from the 5th frame when the folder brought none, waits the pause and files itself. A video that can't be filed is logged and skipped; the end is a toast and log line, "Autopilot is done for N entries." The bar reads "Autopilot · video n of N" with **Stop autopilot**.
- **Autopilot pause** on Configuration → Intake (admin-only, 0–60 s, default 1).
- **Capture 2 sample screenshots automatically** on the frame card (New and Edit): one frame from each half of the video's middle 15%–85%. New `frame-sample` in `src/lib/video-library`, with tests.

**Video Library — Meta Data**

- New **Intake Tag parsing** tab: rules rewrite the tags intake parses from a folder's `.nfo` genres (`AAA` → `BBB` + `CCC`, or **Do not add**). They run when File a video opens; typed, template and combo tags aren't rewritten. CLI: `tag-rules`, `tag-rule-save`, `tag-rule-delete`. New `intake-tag-rules` in `src/lib/video-library`, with tests.
- **Performers** is now its own tab (it was a card under Categories & Tags), so the tabs are Categories & Tags, Performers, Prefill Tags & Combos, Intake Tag parsing.

**Journal — New Entry**

- Saving now closes the screen and returns to the Journal home, as Close does; it used to apply only to clones. The kept draft is cleared first so the next New Entry doesn't offer the saved entry back.

**Household — Home Products**

- Saving a product with both pictures changed is one request (`applyProductImageChanges`, `saveProductImagesAction`) instead of one per picture, so it no longer looks hung. Nothing is written if either picture is refused; each step logs its time at DEBUG in the System Log.

## 2026-12-21 — Video Library: thumbnail and screenshots share one tabbed card

No migration, no `DEFAULT_MODULES` change, no new dependency, no new icon slot.

**Video Library — New (intake) and Edit**

- The separate Thumbnail and Screenshots cards are now one **Thumbnail & screenshots**
  card with two tabs, through the shared `Tabs`: **Thumbnail** first and shown by default,
  **Screenshots (n of 3)** second. What each tab does is unchanged; the frame grabber
  stays below the card.

## 2026-12-21 — Journal calendar shows category icons; Home Products row actions on hover

No migration, no `DEFAULT_MODULES` change, no new dependency, no new icon slot.

**Journal — Calendar**

- An entry's title in a day cell now starts with the icon of its first category that has
  one; entries with none keep the coloured dot. New `calendarEntryIconCategory` in
  `src/lib/journal`, with tests.
- Day cells are taller (month 8rem, week 13rem on desktop) and titles a touch larger.

**Household — Home Products**

- The List's Edit button and red × are gone: Edit (pen) and Remove (×) now float over the
  Product Name cell on hover, through the shared `RowActionBar`. The phone list is
  unchanged.

**Video Library — Performers**

- Under the centre card: the performer's name, then a pen (photo and description), then
  the heart.

**Platform**

- `PopUpHint`'s bubble is fully solid in every theme, so it reads over card text — the
  Glass theme gets an opaque background. `TaxonomyIcon` gains an `xs` (14px) size.

## 2026-12-21 — Video Library same-ID review and automatic folder delete; Home photo opens its folder

No migration, no `DEFAULT_MODULES` change, no new dependency, no new icon slot. One new
module setting row, `auto_erase_source_folder` (off when unset).

**Video Library**

- **Review → Same video ID**: a new card listing files of two or more videos that carry
  the same ID — including a video with no ID whose file name names another's ID, and the
  same ID written two ways (`SIVR-123` / `sivr0123`). Each row shows its size and length
  and plays with ▶. Never part of the automatic clean-up. The CLI `review` prints it too.
- **Configuration → Intake → Automatic Delete source folder after intake is completed.**
  On, a filed metadata folder is erased with no prompt, for a single intake and for every
  folder in a queue; it works without the existing erase switch. CLI:
  `video-library auto-erase-source-folder [on|off]`.
- **Performers** cover flow: an **Edit** button beside the heart opens the same photo and
  description dialog as Meta Data → Performers.

**Home**

- Control Center's "From the archive" photo now opens in its folder, with the rest of the
  folder in the strip, Browse, and the favourite heart.
- Today In History's About note is now a `PopUpHint` — a small green dot whose text shows
  on hover (tap on a phone). New reusable component, registered in `components.md`.

**Household — Home Products**

- The List's Delete button is now a small red **×** that appears while hovering the row
  (always shown on touch screens); it asks "Do you want to remove this entry?".
- Name-only brand badges are a size smaller (20px / 24px).

## 2026-12-21 — Games: 24; Expense rules warn on a repeated vendor; bigger brand badges

No migration, no `DEFAULT_MODULES` change, no new dependency. One new icon slot,
`games_card_24` (default glyph `game-24`).

**Games & Puzzles — 24**

- New game: make exactly 24 from four dealt cards with + − × ÷ and brackets, each card
  once. Every deal is solvable and rated **Easy**, **Medium** or **Hard** (1, 2 or 3
  points), from a **1–9** or **1–13** deck. Arithmetic is exact fractions, so answers
  like 8 ÷ (3 − 8 ÷ 3) are never marked wrong by rounding.
- Tap cards and operators or type the expression; a wrong answer says why (card left
  out or reused, cards joined into a bigger number, division by zero, the value it
  reached) and keeps the expression.
- Two-step **hints** (a last step to aim for, then a full answer that scores nothing).
- **Practice** (untimed), **Sprint** (60 seconds, posts to the shared scoreboard) and
  **2 players** buzz-in on one device (A / L or tap, 15 seconds to answer). Points,
  solved count and streaks are kept per device. Instructions added to the game's help.

**Expense — Transaction Rules**

- When a new rule's Vendor is set to one that other rules already set, the form lists
  those rules and asks whether to create another; No closes the form unsaved. Matching
  is the whole name, ignoring case and spaces (`rulesSettingVendor`).

**Household — Home Products**

- `BrandBadge` is larger and lifted: a logo now shows big in a rounded-square tile with
  the name under it; a name-only badge uses large text. Both carry a layered drop shadow.

## 2026-12-20 — CSV import flags the rows that failed

No migration, no `DEFAULT_MODULES` change, no new dependency, no new icon slot.

**Household — Home Products and Recipes import**

- After an import, every skipped row is marked with a small red **⚑** in the row table;
  hovering it (or tapping it on a phone) shows why the row was not imported.
- Row numbers in the skipped-row log, the Test dialog and the overwrite confirmation now
  match the table's **Row** column (they used to count the header as row 1). A failed row
  the table never showed, such as a too-short line, reads "File row N".
- `CsvMappingTable` gains `rowFlags`; `CsvPreview` gains `rowNumbers`, each table row's
  record number in the file.

## 2026-12-20 — Home Products brands, status and second picture; Pictionary words don't repeat

**Migrations 0212–0214.** 0212 adds `hsh_product_brands` (seeded from the brands already
on products); 0213 adds `status`, `product_image2` and `product_image2_mime_type` to
`hsh_products`; 0214 adds `gam_pictionary_seen`. No `DEFAULT_MODULES` change, no new
dependency, no new icon slot (`household_section_products_metadata` relabelled).

**Household — Home Products**

- **Brands** join Types, Vendors & Tags as a fourth list (the section is now **Types,
  Brands, Vendors & Tags**). Each brand can carry a logo (PNG/JPEG/WebP/GIF, up to
  256 KB), shown with the name as a badge in the List's Brand column, the top-left corner
  of each card and each CoverFlow cover; a brand without a logo shows a name-only pill.
  A brand typed in the editor joins the list.
- **Status**, In use or Not in use. A **Show** switch (In use by default, remembered per
  device) filters the List, Cards and CoverFlow; the List's selection bar gains **Mark in
  use / Mark not in use**; the Household Home tile counts in-use products.
- **Product Image 2**, swapped in on hover on the cards and the CoverFlow cover.
- **CSV import** takes a Status column (an update without one keeps the product's
  status), and My Rating offers a **0 is blank** option.
- The `products` CLI shows status and the second picture, lists brands, and takes
  `--status`.
- New reusable component `BrandBadge`; `CsvImportPanel` gains `zeroBlankFields`.

**Games — Pictionary**

- Every word dealt (swaps included) is remembered for the household, and new games draw
  unseen words first; when a tier's words have all come up, that tier starts a new cycle.
- **Configuration → Pictionary word history** shows "x of y used" per tier, with Reset per
  tier and Reset all.

## 2026-12-20 — Home Products views; Video Library intake pick modes and Queue card

No migration, no `DEFAULT_MODULES` change, no new dependency, no new icon slot.

**Household — Products**

- A **View** switch (remembered per device) redraws the products as a **List** (the grid,
  as before), **Cards** (a picture card per product with brand, name, rating, price, Edit
  and Delete) or **CoverFlow** (flip through the product pictures; the caption shows brand,
  name and rating, and clicking the centred cover opens the editor).
- Narrow: Cards isn't offered — a stored Cards choice shows the List on a phone; List and
  CoverFlow remain.

**Video Library — Intake → Pick files on the NAS**

- Two modes, chosen first: **Choose files for single entry** (tick one file, or several
  parts of one video in order, then File it) and **Queue several files** (every ticked
  file goes into the queue as its own video, with **Tick all shown**). The Add to queue
  button moved out of the single-entry summary into the queue mode.

**Video Library — Intake queue**

- The queue and its log are now one **Queue** card with two tabs, **Queue Items (n)** and
  **Log (n)**. Each item is marked **#1 of N**; adding anything brings Queue Items forward.
- The in-page instructions describe the new modes and tabs.
- `LogWindow` gains a `bare` prop, dropping its card chrome and heading when it sits inside
  a card the caller draws.

## 2026-12-19 — Household Home Products; Expense rules search and sort

**Migration 0211** adds `hsh_products`, `hsh_product_types`, `hsh_product_vendors`,
`hsh_product_tags` and `hsh_product_tag_links` (prefix `hsh_`, Household), and updates
Household's description in `sys_modules` (`DEFAULT_MODULES` carries the same text). No new
dependency. Four new icon slots: `household_section_products_group`,
`household_section_products`, `household_section_products_import`,
`household_section_products_metadata`.

**Household — Home Products** (new group: Products, Import, Types, Vendors & Tags)

- **Products** lists what the household has bought. A row opens a four-tab editor:
  **Main** (brand, suggested from brands already entered; product name, the only required
  field; model and serial numbers; type; link; tags), **Product information** (a picture,
  dropped or browsed, shrunk to 800px WebP; description, features, specification),
  **Purchase Info** (where from, date, price) and **Personal** (note, 1-10 star rating).
- **Types, Vendors & Tags** manages the three pick lists. Products store the names as
  text, so deleting a name from a list leaves existing products alone; a new name typed
  in the editor joins its list on save.
- **Import** brings products in from a CSV through the shared importer with saved column
  mappings. A row matches an existing product on serial number, otherwise on brand +
  name + model, ignoring case; rows with a bad price or rating show as skips.
- CLI: `npm run cli -- products` and `npm run cli -- import-products-csv --file <path>`.
- Narrow: the grid is the compact list, the editor's tabs wrap and its grids stack.

**Expense — Transaction Rules**

- A **search box** filters the rules by name, pattern, type or any value a rule sets
  (so "Restaurant" finds the rules assigning that category), with a "Showing n of m" line.
- **Order by** sorts by Priority (as before), Vendor or Category; rules that don't set
  the field go last.

## 2026-12-18 (late) — Journal Calendar: glass & reflection desktop look

No migration, no `DEFAULT_MODULES` change, no new dependency, no new icon slot.

**Journal — Calendar (desktop layout)**

- The month/week grid sits on a **frosted glass board** that tilts a few degrees toward
  the mouse, with a light that follows the pointer and a mirror reflection on the floor
  below (Chromium/Safari; Firefox shows no reflection). Flat on touch, narrow windows and
  reduced motion.
- Day cells are **glass tiles** with gaps instead of shared gridlines; the day number is
  centred, and the hover controls (`+` left, history/photos right) are pinned to the
  cell's top corners so they never push it off centre. Borrowed neighbour days dim.
- **Today** is a glossy accent orb; the entry count is a glossy pill.
- The weekday row is a thick raised slab in Space Grotesk, weekends in the accent.
- The toolbar is a frosted pane (frost on a backplate behind it, so the help dialog
  isn't trapped); the title carries a soft reflection.
- The **Week / Month / Year switch** gets a glossy thumb that slides to the pressed
  option.
- The Year view's mini-months are glass panes, their days glossy beads that grow on
  hover; the two busiest heat levels glow.
- A soft accent glow sits behind the screen (off under the Glass theme).
- All styling is the `.jcal-*` family in `globals.css`, registered in `design.md`; the
  mockup is `docs/mockups/journal-calendar-glass-mockup.html`.

## 2026-12-18 (evening) — File Center favorite folders; Journal drafts survive leaving the page

**Migration 0210** adds `tol_file_center_favorites` (prefix `tol_`, Tools). No
`DEFAULT_MODULES` change, no new dependency, no new icon slot.

**Tools — File Center**

- **Favorite folders**, shared by the household. **☆ Favorite** on the selection bar saves
  the selected folders, each with an optional description (files in the selection are
  skipped; re-saving a folder with a blank description keeps the old one). A **Favorite
  folders** card lists them: a click opens the folder, ✕ removes it after a confirmation.
- Tick boxes now appear only after **Select**; without them a click selects one row and a
  tap on a phone opens it.
- The selection bar is always shown, its buttons disabled until something is selected.
  It used to pop in on the first click, pushing the rows down so a double-click's second
  click landed on the row above.
- The `file-center` CLI gains `fav-ls`, `fav-add [--description]` and `fav-rm --id`.
- Logic in `src/lib/file-center/favorites.ts`, with tests.

**Journal — New Entry**

- The form keeps an **unsaved draft** in the browser about a second after typing stops,
  so clicking another module, closing the tab or a phone dropping the page loses nothing.
  The next visit fills it back in and says when it was saved.
- One draft per user per browser, no expiry; Save, Clear, Discard on Close or a new
  **Delete Draft** button (with a warning) ends it. Edit and Clone keep no draft.
- Rules in `src/lib/journal/draft.ts`, with tests; browser storage in the route-local
  `journal-draft-store.ts`.

**Shared components**

- `VirtualFileList` gains `showCheckboxes` (default off). `components.md` notes that
  nothing above the list may appear or resize when the selection changes.

## 2026-12-17 (evening) — Video Library: intake queue

No migration, no `DEFAULT_MODULES` change, no new dependency, no new icon slot. One new
module-settings row, `intake_queue_limit`, written on first save.

**Video Library — Intake**

- An **intake queue** files many videos one after another, each through the usual New
  Video form. **Add to queue** sits beside File it on both pickers; Intake from a folder
  also has **Queue several folders…** (the folder browser with tick boxes, ticks kept
  between levels, already-queued folders locked). A folder or file already queued is
  refused.
- **Start queue** opens the first item's form with a **"Queue · video n of N"** bar
  (**Skip**, **Stop queue**) and a **Queue log**. Saving moves to the next item; after the
  last, Intake shows the log and the tally. Save, picture, erase and failure messages go
  to the log instead of toasts.
- With **Erase source folder after intake** on, Start asks once for the whole queue
  instead of once per video.
- The queue lives in the tab's session storage: it survives a reload, not a closed tab,
  and no other device sees it.
- Logic in `src/lib/video-library/intake-queue.ts`, with tests; the screens are the
  route-local `video-library-intake-queue*.tsx`.

**Video Library — Configuration → Intake**

- **Queue limit** (admins only, 1–500, default 50): how many videos the queue holds.

**Shared components**

- `FolderBrowser` gains `multiple` (tick several folders, `onPickMany`, `lockedPaths`,
  `pickManyLabel`); existing callers are unchanged.
- New `LogWindow`: a card of timestamped, toned log lines with its own scroll and an
  optional Clear.

## 2026-12-17 (mid-afternoon) — Video Library: automatic duplicate clean-up, Performers filter

No migration, no `DEFAULT_MODULES` change, no new dependency, no new icon slot.

**Video Library — Review**

- **Clean up automatically now** deletes the spare copies in one go. After a warning naming
  how many files (and how much space) will go, it keeps the first-filed video (lowest id) in
  each possible-duplicate group and deletes every other single-part copy for good, one
  server call per file, while a **Clean-up log** card shows `removing <file name>...` and a
  progress bar. The page refreshes once at the end.
- Multi-part videos are never touched, and a group whose kept copy is missing on disk is
  skipped, so the last real copy can't be removed. The server re-plans and re-checks the
  kept copy on disk before each delete, so a stale screen only gets a logged refusal.
- Logic in `src/lib/video-library/review.ts` (`planDuplicateCleanup`,
  `cleanUpDuplicateFile`), with tests; the screen is the route-local
  `video-library-review-cleanup.tsx`.
- CLI: `video-library clean-duplicates [--dry-run]` does the same.

**Video Library — Performers**

- An **Only performers with videos** switch beside *Favourites only* hides any performer no
  video names. Like the other switch, it isn't remembered.

## 2026-12-17 (afternoon) — Video Library: screenshots in CoverFlow, File group folded into Manage

No migration, no `DEFAULT_MODULES` change, no new dependency, no new icon slot.

**Video Library — Home, CoverFlow view**

- Under the Play buttons, a smaller (220px) CoverFlow of the centred video's screenshots.
  Clicking the centre screenshot opens it full size in a new tab. Nothing is shown for a
  video without screenshots.
- The screenshot index rows for the listed videos are read in one query on Home load
  (`screenshotsByVideo` in `src/lib/video-library/screenshots-by-video.ts`, with its own
  test); the images load only when drawn.
- `CoverFlow` gains `coverWidth` (a smaller flow) and `activateVerb` (the clickable
  cover's accessible name, default "Play").

**Video Library — navigation**

- The **File** group, which held only Intake, is gone; **Intake** now heads the **Manage**
  group. The `video_library_section_file_group` icon slot is kept, marked retired, so an
  uploaded icon isn't orphaned.

## 2026-12-17 (late morning) — Video Library: Custom View, and a Home filter by it

No migration, no `DEFAULT_MODULES` change, no new dependency, no new icon slot (the slug and
slot id stay `templates` / `video_library_section_templates`; only the label changed).

**Video Library — Custom View (was Prefill Templates)**

- The section is renamed **Custom View** and moves from the File group to **Manage**, after
  Meta Data. File now holds only Intake.
- Its screen, the File a video picker, the instructions and the error messages say
  "custom view" instead of "template".

**Video Library — Home screen**

- A **Custom View** dropdown beside Actor narrows the list to the videos holding a view's
  values: every category and tag it names, the same language, VR and captions, and at least
  its rating. Description and personal note are ignored. Disabled views are offered too.
- In the URL as `?customView=<id>`, so it survives a refresh; Clear resets it. Shown only
  once a custom view exists.
- The rule is `filterVideosByCustomView` in `src/lib/video-library/custom-view-filter.ts`,
  with its own test.

## 2026-12-17 (morning) — Video Library: intake preview, Review preview/delete, Delete on Edit

No migration, no `DEFAULT_MODULES` change, no new dependency, no new icon slot (▶ and ✕ are
row actions).

**Video Library — Intake**

- Both **Intake from a folder** and **Pick files on the NAS** now show what they found in an
  **Intake Preview Summary** card, with **File it** underneath.
- Its nested **Video Preview** card, collapsed by default, plays the source video inline (a
  part picker when there are several parts). Nothing streams until it is opened. A folder
  outside the intake folder says it can't be previewed instead of showing a broken player.
- New reusable component `VideoIntakePreviewSummary` (registered in `components.md`).

**Video Library — Video Review**

- Each row gets **▶** to preview that file from the start (no resume spot saved; hidden for a
  missing file, an AVI, or VR on a phone) and **✕** to delete the whole video for good
  (entry, every part's file, screenshots) after one confirm.

**Video Library — Edit**

- A **Delete** button on the Edit form, with the same confirm as the list's row action
  (unticked → Recycled Videos, ticked → for good). Afterwards it returns to the Home screen.

## 2026-12-15 (late night) — Video Library: favourite performers

Migration **0209** adds `vid_favorite_actors` (run `migrate.cjs` on the NAS). No
`DEFAULT_MODULES` change, no new dependency, no new icon slot (the heart is a state glyph).

**Video Library — Performers**

- A **heart** marks a favourite performer, one shared set for the household. It sits on
  each row of Meta Data's Performers card and under the Performers cover flow; a
  favourite's card in the flow carries a heart badge.
- A **Favourites only** switch beside the cover flow's name filter (not remembered).
- The heart needs no profile, survives Delete profile, follows Rename (a merge keeps it if
  either side had it). The list stays A–Z.
- Meta Data's **Actors** card is now titled **Performers**.
- CLI: `video-library actor-favorite --name N [--off]`.

## 2026-12-15 (night) — Tools: File Center, a file manager for the NAS

No migration, no `DEFAULT_MODULES` change, no new dependency. One new icon slot,
`tools_section_file_center` (default concept `folder`, a new tree icon).

**Tools — File Center** (new section)

- A file manager confined to one NAS folder set at Administration → Configuration →
  Application → *File Center root* (blank = off). Module setting `tools_file_center_root`.
- Lists folders of tens of thousands of files smoothly via the new `VirtualFileList`
  component (only visible rows drawn; sortable columns; click / Ctrl / Shift / keyboard
  selection). Narrow: 48px rows, Modified and Type columns drop, tap toggles, tap the name
  opens.
- Filter as you type: words, wildcards, `size:>1gb`, `mod:<30d`, `type:video`, type chips;
  **Include subfolders** walks the tree (capped at 5,000 matches). `@eaDir`, `#recycle`
  and dot-files hidden unless asked.
- **Copy, Move, Delete, Zip** run as in-memory background jobs with progress and Cancel,
  one at a time. Conflicts: keep both `(2)`, skip, or replace (folders merge). Writes go
  to `.part` files renamed when complete; a cross-disk move deletes the original only
  after the copy is complete; Delete goes to `#recycle` unless permanent. Links pointing
  out of the root are refused.
- **Upload** (button or drag-and-drop, Tools upload cap) and **Download** (one file as is,
  several or a folder as a streamed zip) through `/api/tools/file-center/upload` and
  `/download`; inline view only for safe types (never HTML/SVG).
- New streaming zip writer `src/lib/zip/stream.ts` (data descriptors, ZIP64 where
  needed, stores already-compressed media); `crc32` now continues across chunks.
- CLI: `file-center ls|find|mkdir|cp|mv|rm|zip|upload|download`.

## 2026-12-15 (evening) — Intake: same-name files and erase the source folder; Attendance detail view options

No migration, no `DEFAULT_MODULES` change, no new dependency, no new icon slot.

**Video Library — Intake from a folder with metadata**

- **Same-name files move too:** picking `A123.mp4` also moves every `A123.<ext>` in that
  folder (`A123.srt`, `A123.txt`): exact name, any case. They land beside the video,
  renamed to match it (`-2` if the name is taken). Each part brings its own; other video
  files are never swept up. They move in the same step as the video, so a failure puts
  every file back. The form lists them. A delete for good removes them with the part;
  recycling leaves them.
- **Erase source folder after intake** (Configuration → new *Intake* card, admin-only,
  off by default): when it's on, filing ends by asking whether to erase the source folder
  with everything left in it. The intake and library folders, anything holding them, and
  drive/share roots are never erased.
- CLI: `video-library erase-source-folder [on|off]`, `file --folder … --erase-folder yes`;
  `file` lists the same-name files it will move.

**Classroom — Attendance detail report**

- New controls: **Sort by** first/last name and **Show name as** "First Last" / "Last,
  First" (both default to last name).
- "Tally the following additional action code": one checkbox per action code adds a
  per-student count column beside P / A (Extra Credit by default). A tally counts days,
  not marks.
- The CSV export uses the same sort, names and tally columns.
- `arrangeAttendanceDetailReport` (new `src/lib/attendance/detail-view.ts`) does the
  arranging, so the screen and the CSV share it.

## 2026-12-14 (night) — Performers as a cover flow; folder filter; dialogs over the chrome

No migration, no `DEFAULT_MODULES` change, no new dependency, no new icon slot.

**Video Library — Performers: a real carousel**

- The headshot strip is now a 3D cover flow of portrait cards (headshot, name, video
  count) with shadow and reflection — a swipeable card stack on a phone. Drag, scroll
  sideways or use ← / → to flip; click the centre card to open that performer.
- Cards are 300×400, the size headshots are stored at, so they stay sharp. The flow opens
  on the picked performer; the performer's description moves to the caption under the card.
- Picking a performer scrolls their videos into view below.

**Folder picker — filter box**

- `FolderBrowser` gains a filter box under ↑ Up that narrows the current level's folders
  (every word must match, any case), with an "N of M folder(s) match" count. It clears on
  every navigation. Used by Documents and Video Library configuration, backups, and more.

**Dialogs cover the desktop chrome**

- On the full layout, a dialog opened inside a module (e.g. a maximized Ticker Viewer) no
  longer sits under the top tab bands, tree column or header: the chrome steps down while
  a dialog is open.

**Components**

- `CoverFlow` gains `aspect="portrait"` (3:4, 300×400).
- `ServerFileBrowser` exports `matchesFilter`, shared with `FolderBrowser`.

## 2026-12-14 (evening) — Ticker Viewer header; Documents: export selected files

No migration, no `DEFAULT_MODULES` change, no new dependency, no new icon slot.

**Investments — Ticker Viewer: fixed header and key-figures strip**

- A header that never scrolls: logo, symbol, exchange/type and Held / Watch only chips,
  the company name, then the live price, a green/red ▲/▼ $/% pill and a freshness line
  ("Market open · as of …", "Market closed · as of …", or "Recorded price · updated …"
  when the quote failed). Favorite, Monitor, the alert marker and Ask AI sit on a labelled
  row beneath; on a phone the labels collapse to icons.
- A key-figures strip above the tabs: position, today's $ and unrealized for a held ticker;
  previous close, volume and since-watched otherwise; then the day and 52-week ranges.
  A figure the provider didn't send is left out. One row on desktop, two columns on a phone.
- The quote now loads when the viewer opens rather than on entering Market, and carries the
  company name, exchange, type, 52-week range, volume, market time and whether the regular
  session is open (read from the same Yahoo chart response, no extra call).

**Documents — Export all document files**

- A bulk action on the list screen: tick documents and download every attachment as one
  zip (`documents-<date>.zip`), one folder per document. Files missing from the share are
  skipped and named afterwards. Up to 500 documents per export.
- Same from the terminal: `list-documents --ids 3,7 --zip out.zip`.

**Components**

- `RangeBar` (new): where a value sits between a low and a high, with both ends labelled.
- `Modal` gains `header`, which replaces the title block for a dialog whose header is
  content; `title` stays as the hidden accessible name.

## 2026-12-14 (afternoon) — Video Library: Performers

No migration, no `DEFAULT_MODULES` change, no new dependency. One new icon slot
(`video_library_section_performers`) and one new section (`performers`, in the Watch group).

**Video Library — Performers**

- A new Watch section: a scrolling row of headshots, every actor A–Z, with a name filter.
  Headshots are never drawn larger than they are stored, so they stay sharp.
- Picking a performer shows their videos as a cover flow. Hovering a cover — side ones
  too — shows its title, details and screenshots below; clicking the centre cover plays it,
  with the usual resume prompt. `?actor=` opens the screen on one performer.

**Components — CoverFlow**

- `getHref` is now optional: `onActivate` turns the centre cover into a button that runs
  inside the click (so it can start playback).
- `captionFollowsHover` makes the caption follow the cover the mouse last rested on, and
  hold while the mouse moves down into it.

## 2026-12-14 — Video Library: changing the category moves the video; JAV by default

No migration, no `DEFAULT_MODULES` change, no new dependency, no new icon slot.

**Video Library — Edit: changing the first category moves the files**

- Saving a video whose first category changed moves its parts, thumbnail, screenshots and
  `.nfo` to the new category folder, keeping the prefix folder and the names
  (`MISC/ABP/ABP-073.mp4` → `JAV/ABP/ABP-073.mp4`). The row and the new paths are saved in
  one transaction.
- All or nothing: a name already taken at the destination, or a part missing from the
  share, refuses the save before anything moves; a failed move or save puts every file
  back. The old folders are removed only if the move left them empty.
- Changing the video ID still never moves or renames anything. The Edit form's hint and
  the **How filing works** card say so.

**Video Library — New Video starts with JAV**

- The New Video form opens with **JAV** as its category. A prefill template's categories
  replace that untouched JAV; a save with no category still gets MISC.

**Video Library — fixes**

- Short Videos: **▶ Play selected** now plays on a phone — the run moved out of the
  Actions sheet, which closed and took the player with it. Ticking Shuffle no longer
  closes the sheet.
- Filing from a metadata folder inside the intake folder now lets the frame grabber play
  its files; one elsewhere on the NAS still has no grabber.

## 2026-12-13 (night) — Tags & Categories chip styles; Knowledge Center folder

No migration, no `DEFAULT_MODULES` change, no new dependency. One new icon slot
(`nav_folder_knowledge_center`) and one new Admin section
(`display-settings-taxonomy-chips`).

**Admin — Display Settings → Tags & Categories**

- A new screen picks, per module, how category chips and tag chips are drawn: Classic,
  Tinted / hollow, Ledger stamp, Quiet or Icon-first, with a live preview. Categories
  and tags are chosen separately, and every non-Classic style keeps them visibly apart.
- Offered for Journal, Documents, Video Library, and the Clips editor's fields. A module
  with nothing chosen stays Classic, which is exactly how it looked before.
- Stored as two module-settings rows (`taxonomy_chip_category_style`,
  `taxonomy_chip_tag_style`), so no migration. An unknown value reads as Classic.

**Journal, Documents, Video Library, Clips — chips follow the module's style**

- Entry and video lists, cards, trees, the calendar, Top Tags / Categories, keyword
  and recycle-bin screens, editors, templates and short-video intake all draw their
  categories and tags through the one shared chip, so the chosen style reaches them.
- The tag pickers in forms and the big filter tiles use the same chip; Classic keeps
  their old look.
- A category's colour comes from its tint, falling back to the muted ink.
- Design reference: `docs/mockups/taxonomy-chip-mockup.html`.

**Navigation — Knowledge Center**

- Clips, Documents and Code Library are grouped under a **Knowledge Center** folder,
  the same way Media Center groups the media modules: one heading in the tree, one tab
  with a menu, one label on the phone, one Home card. Navigation only.

## 2026-12-13 — Video Library: Thumbnail saved beside the video

Migration **0208** (`thumbnail_relative_path` on `vid_videos` and `vid_recycled_videos`).
No `DEFAULT_MODULES` change, no new dependency, no new icon slot.

**Video Library — where the thumbnail is kept**

- A video's thumbnail is now a file in the same folder as its first part, named after
  its Video ID: `Drama/ABP/ABP-073.jpg`, next to the video and its `-01`…`-03`
  screenshots. A video with no ID uses its entry number: `Short Video/MISC/17.jpg`.
  Still the same 640 px JPEG; the database keeps only its path.
- Replacing a thumbnail overwrites its own file; removing it deletes the file; deleting
  a video for good deletes its thumbnail file too. Like the video and screenshots, the
  file isn't renamed when the Video ID changes later.
- Older thumbnails stored in the database keep showing. The new CLI command
  `video-library relocate-thumbnails [--dry-run]` writes each live video's stored
  thumbnail out as its `.jpg` and clears it from the database. Videos in the bin keep
  theirs. The old columns will be dropped in a later migration.
- `docs/Video_Library_Intake.md` and `docs/Video_library.md` describe the new layout.

**Admin — SQL Explorer**

- The table reference now groups the Household, Clips, Documents, Code Library and
  Video Library tables under their modules, and describes the tables it was missing
  (scheduled-run history, dashboard textures, card frames, IP lists, toolbars, saved
  places, journal people and reports, photo magic lists, and more).

## 2026-12-12 (night) — Video Library: Screenshots saved beside the video

No migration, no `DEFAULT_MODULES` change, no new dependency, no new icon slot.

**Video Library — where screenshots are kept**

- A new screenshot is saved in the same folder as the video's first part, named after
  its Video ID: `Drama/ABP/ABP-073-01.jpg`, `-02`, `-03`. A video with no ID (a short
  video, say) uses its entry number instead: `Family/MISC/17-01.jpg`. If the name is
  already taken, the next number is used.
- Screenshots used to go under `images/vid_<id>/screenshot-N.jpg`. The new CLI command
  `video-library relocate-screenshots [--dry-run]` moves those files beside their videos,
  updates each stored path and removes the emptied old folders. It moves one file at a
  time, so a failure is listed and the rest carry on. Videos in the bin are left as
  they are.
- New doc `docs/Video_Library_Intake.md` explains how a file on the NAS becomes a filed
  video, source by source, written from the code. `docs/Video_library.md` now
  describes the new screenshot naming.

## 2026-12-12 — Investments: Heat Map

No migration, no `DEFAULT_MODULES` change, no new dependency. One new icon slot:
`stock_section_heat_map` (default concept `grid`).

**Investments — Heat Map section** (after Chart & Analysis)

- Every held, watch-listed and favorite ticker as one row of a heat map, viewed **by
  hour** (last five trading days, New York session hours), **by month** (last twelve)
  or **by year** (last five).
- Colour by **move** (close against the previous period's close), by **volume** against
  that ticker's usual (hourly cells against the same hour on other days, so the open
  doesn't always look hot), or by **interest** — the two multiplied.
- Beside the map: **top gainers**, **top losers** and **most interest either way**.
  Cells that traded at least twice their usual volume are outlined; tap a cell to read
  its detail (works on a phone, where there's no hover).
- Mutual funds are left off the hourly view. Prices are fetched on open and on Refresh,
  behind a busy overlay, and never stored; tickers that fail to load are listed.
- New reusable component `HeatGrid` (rows × columns of shaded cells, pinned labels,
  grouped headers), registered in `components.md`. Library logic in
  `src/lib/ticker-heatmap/`, owning no table.

## 2026-12-11 (evening) — Video Library: Short videos (batch intake and a play-through screen)

No migration, no `DEFAULT_MODULES` change, no new dependency. One new icon slot:
`video_library_section_shorts` (default concept `flash`).

**Video Library — Intake → Short videos (several at once)**

- A new intake source for many small clips. Browse inside the intake folder, filter,
  tick files (**Tick all shown** ticks everything the filter shows), choose the batch's
  categories (**Short Video** preselected) and tags or a Prefill Category/Tags Combo,
  then **File N videos**.
- Each file becomes its own one-part video: title = file name without extension, no
  video ID, length and VR from the header, no thumbnail, no `.nfo`, no duplicate check.
  Files land under their own names in `Short Video/MISC/` (a taken name gets `-2`).
- Filed one by one, sent in chunks of 25 with a progress bar (at most 500 per call). A
  file that fails stays in intake and is listed with its reason; the rest carry on, and
  filed files drop out of the list ready for the next batch.
- CLI: `video-library file-shorts --pick DIR --names "a.mp4,b.mp4" | --all [--tags …] [--categories …]`.

**Video Library — Short Videos screen** (Watch group, under Home screen)

- Every video in the Short Video category as a plain list (title, tags, length). Narrow
  by text, by tags (each narrows) or **Filter by combo**.
- **Select**, tick some or all rows, and **▶ Play selected** plays them back to back, in
  list order or **Shuffle**d (redrawn each run). ✕ or Escape stops. Mixed flat/VR runs
  are refused and VR runs don't play on a phone, as with Play album.
- The **Home screen** now hides short videos unless **Show short videos** is ticked
  (`?shorts=1`) or the category filter is Short Video. Other screens list them as usual.
- CLI: `video-library shorts [--tags "Cat,Funny"] [--search …]`.

**Shared component — ServerFileBrowser**

- New props `selectAll` (Tick all shown / Untick all), `numberTicks` (turn off the
  1., 2., … order marks) and `reloadKey` (re-read the folder after the caller moved files).

## 2026-12-10 (late night) — Video Library: Library Entries with saved filters, merge tags

Migration **0207** (`vid_saved_filters`). No `DEFAULT_MODULES` change, no new dependency.
Two new icon slots: `video_library_section_entries`, `video_library_card_entry_filters`.

**Video Library — Library Entries** (Watch group, under Home screen)

- Every video through a filter, modelled on Journal → Entries. A **Filtering** card holds
  a **Saved filter** box grouped by category, **New filter** / **Edit** / **Delete**, and
  the filter in plain English.
- The builder makes groups of rows (field, test, value), each group matching all or any
  of its rows — title, video ID, description, any text, note, category, tag, actor,
  language, VR, captions, favorite, thumbnail, rating, length, filed and updated dates.
- **Apply without saving**, or **Save** with a name, optional category and description.
  Saved filters are shared by the household.
- Another screen can open it already filtered with `?filter=<query>` in Journal's grammar,
  or `?saved=<id>`. An unreadable filter or a deleted saved filter is reported above the
  list, which then shows every video.
- Meta Data's categories, tags and actors each get a **Videos** link here; an actor's
  works dialog gets **Show in Library Entries**.
- The list reuses the Home screen's views (List / Cards / CoverFlow) and actions, with
  its own remembered view and columns.
- CLI: `video-library entries --filter "…" | --saved ID`, `filters`, `filter-save`,
  `filter-delete`.

**Video Library — Merge tags**

- Meta Data → Tags card: tick two or more tags, **Merge…**, and type the replacement
  (new, existing or one of the ticked). Every video — binned ones and saved combos
  included — gets the new tag, and the old ones are deleted, all in one transaction.
- CLI: `video-library merge-tags --from "A,B" --to "C"`.

**Components**

- `TaxonomyManager` gains `onMerge` (tick-to-merge) and `itemLink` (a per-row link button).

## 2026-12-10 (night) — Phone: dialogs sit between the top and bottom bars

No migration, no `DEFAULT_MODULES` change, no new dependency, no new icon slot.

**Platform — compact layout**

- On a phone, a dialog no longer slides under the top bar (breadcrumb, bell, avatar) or
  the bottom section bar. The bars stay on top and the dialog now opens in the space
  between them, so a ticker's title, price and change row are readable again.
- A tall dialog is capped to that space and scrolls inside it. Desktop is unchanged.

## 2026-12-10 (evening) — Video Library intake: Pick files on the NAS

No migration, no `DEFAULT_MODULES` change, no new dependency, no new icon slot.

**Video Library — Intake**

- A third **Source**: **Pick files on the NAS**, for a folder holding many releases side
  by side. Browse inside the intake folder only, filter the list (every word must match),
  and tick a video file — or several, as one video's parts in tick order. Each row shows
  the `.nfo` and `.jpg` its video ID finds.
- Related files are matched by ID ignoring case and separator (`ABP-4444`, `abp4444`,
  `ABP_4444`), exact name before a longer one; a longer ID never matches and `fanart.jpg`
  is never used.
- The form opens filled: ID from the file name, description from the `( … )` text plus
  the `.nfo`'s `key = value` lines, title, tags (genres), actors and the `<ID>.jpg`
  thumbnail. Filing moves the video file(s) and the `.nfo`, then deletes `<ID>.jpg`. The
  related files are re-found on the server from the file name, never taken from the browser.
- Each intake source now has its own collapsible **Instruction** card.
- `.nfo` `<artist>` names now join the actors for every intake that reads a `.nfo`.
- CLI: `video-library intake --pick <folder>` lists a level; `video-library file --pick
  <folder> --name ...` files picked files.

**Components**

- New reusable `ServerFileBrowser` — ticks files on the server inside one root, with a
  filter and ticks kept in order.

## 2026-12-10 — Personal rating and note while filing a video; browser smoke test removed

No migration, no `DEFAULT_MODULES` change, no new icon slot. One dependency removed:
`@playwright/test`.

**Video Library — File a video**

- The File a video form now has **Personal rating** (stars) and **Personal note** under
  Actors. Unlike the Personal tab on Edit, they are saved **with File video**, in the same
  insert as the video. Clicking the current star clears it; the note is trimmed and
  capped at the usual length. A bad rating or an over-long note is refused before any
  file moves.
- CLI: `video-library file ... [--rating 1-5] [--note "..."]`.

**Video Library — Prefill Templates**

- A template can hold a **personal rating** (1–5 stars) and a **personal note**, making
  eight fields. Like the description, they fill only when blank: the rating when no star
  is picked, the note when it's empty. Stored in `fields_json` with the rest, so older
  templates keep working unchanged.

**Platform — verification gate**

- The Playwright browser smoke test is gone: the `e2e/` specs, `playwright.config.ts`,
  the smoke-database and preflight scripts, `npm run test:e2e`, and the `@playwright/test`
  dependency. `npm run verify`, `full_test.bat` (and its `-SkipE2e` flag) and
  `run_gates.bat` now stop at the migration dry-run. The UI is checked by eye.

## 2026-12-09 (late) — Video Library folder intake: genres as tags, `<ID>.jpg` thumbnail

No migration, no `DEFAULT_MODULES` change, no new dependency, no new icon slot.

**Video Library — Intake from a folder**

- The `.nfo` **genres now fill the form's Tags**. They are still written into the
  description's `Genre = …` line as well. A single genre holding a list (`Drama, Romance`)
  becomes one tag per item, and duplicates are dropped whatever their case. A tag that
  isn't in the list yet is created when the video is saved.
- The **thumbnail comes from `<ID>.jpg`** (or `<ID>.jpeg`), the release's own cover, in
  any letter case. When there's no such file it falls back to `fanart.jpg` as before. Both
  pictures stay in the folder.
- The folder summary's Thumbnail row shows which picture was picked. The intake text,
  the instructions card and the CLI's `file --folder` summary mention `<ID>.jpg`.

## 2026-12-09 (night) — Media Center navigation folder, Video Library tweaks

No migration, no `DEFAULT_MODULES` change, no new dependency. One new icon slot:
`nav_folder_media_center`.

**Platform — Media Center**

- **Media Center** groups **Music Library**, **Picture Gallery** and **Video Library**
  under one heading. It changes navigation only: each module keeps its own pages, URLs,
  access and icon.
  - **Desktop side tree:** a Media Center slab with the three module slabs nested inside.
    The heading opens and closes it and remembers your choice. It opens by itself when
    you're inside one of the three, and while filtering when a match is inside.
    Expand-all and collapse-all include it.
  - **Desktop top tabs:** one Media Center tab that opens a menu of the three, highlighted
    while you're in any of them. When the row overflows, it moves into **More ▾** as a
    label with the three indented under it.
  - **Phone bottom bar:** a Media Center label in the module list, with the three
    indented under it.
  - **Home:** one Media Center card instead of three, with the three modules as buttons on
    it, on both the desktop grid and the phone carousel.
- The folder takes the place of its first module in the module order. A reader who can
  open only some of the three sees the folder with just those inside.
- New icon slot **Media Center** (`nav_folder_media_center`), so the folder's mark can be
  replaced under Icons.

**Video Library**

- Manage → **Categories & Tags** is renamed **Meta Data**. The first tab inside it is
  still called Categories & Tags.
- On the Home List view, the row action bar is back at the upper right of the Title cell.
  The video ID pill still comes first and descriptions still stop at three lines.

## 2026-12-09 (evening) — Video Library Intake simplified, Home list Title column

No migration, no `DEFAULT_MODULES` change, no new dependency, no new icon slot.

**Video Library — Intake**

- The Source switch now has two options. **Intake from a folder** (renamed from "Intake
  from a folder that contains meta data") comes first and is the default. **Upload a
  file** is second.
- The **NAS intake folder** list is gone. The folder browser starts in the intake folder,
  so it reaches the same files.
- After an upload finishes, the New Video form opens for that file. Before, you went back
  to the list to file it.
- The Intake instructions card describes the two sources.

**Video Library — Home List view**

- The thumbnail column is now headed **Thumbnail**. Its column-picker entry used to be an
  unlabelled checkbox, so a hidden thumbnail column was hard to find and turn back on.
- In the Title cell, the **video ID pill** comes first, before the title.
- A long description wraps at a reading width and stops at three lines, with the full
  text on hover, so it no longer stretches the column. The record view shows it in full.
- The row action bar appears on hover just right of the video ID pill. Before, it was
  pinned to the cell's right edge. On a phone it stays under the title in the expanded row.

## 2026-12-09 — Video Library actor profiles, CoverFlow, and reuse bug fixes B1–B10

One migration: **0206** (new `vid_actors` table). No `DEFAULT_MODULES` change, no new
dependency, no new icon slot.

**Video Library — Actor profiles**

- Meta Data → Categories & Tags has an **Actors** card. It lists every actor named on a
  video, plus any added on the card. Each can have a **headshot** (shrunk to 400px and
  stored in the database) and a **description**.
- **Add** creates an actor before any video names them. **Edit** sets the description
  and headshot. **Rename** renames the actor on every video, and renaming onto an
  existing name merges the two: the target keeps its own profile and takes the old
  actor's only where its own is blank. **Delete profile** removes only the description
  and headshot. Videos keep the name.
- Clicking an actor opens their profile and works. Each work links to its Edit screen,
  and **Show on Home screen** opens the Home list filtered to them.
- CLI: `actor --name N`, `actor-save`, `actor-rename --name N --to M`,
  `actor-headshot --name N --file F | --clear`, `actor-delete`.

**Video Library — CoverFlow view**

- Home has a **CoverFlow** view: thumbnails as 3D covers on a mirror floor, with the
  centred one's title, video ID, rating, description, actors and Play underneath. On a
  desktop you drag it, scroll sideways, use the arrow keys or the slider. On a phone it's
  a stack of cards you swipe. Clicking the centre cover opens the editor. A phone offers
  List or CoverFlow.
- The view is built on a new reusable `CoverFlow` component.

**Reuse-list bug fixes**

- The Clips entry-clips overlay is now a proper modal.
- File uploaders with a file limit stop adding at that limit. A drop that goes over the
  limit is trimmed, and the uploader says so.
- Pressing Space on a file drop zone no longer scrolls the page.
- The CLI's bare switches (a flag followed by another flag, or by nothing) no longer
  swallow the next argument.
- Two pollers no longer start a request while one is still running. Three live previews
  ignore a reply that comes back after a newer request.
- The CLI's pooled CSV import takes its label column names from the import plan instead
  of working them out again.

## 2026-12-08 — Video Library actors, an outside-service timeout, and the rest of the reuse list

Two migrations: **0204** (seeds `http_request_timeout_seconds` = 0) and **0205** (two new
`vid_` tables, with a backfill). No `DEFAULT_MODULES` change, no new dependency, no new
icon slot.

**Video Library — Actors**

- A video lists any number of actors, lead first, in the order typed. The File a video
  and Edit forms have an **Actors** picker under Tags that suggests names already used
  and takes new ones. A name typed in different case joins the spelling already in use.
- Filing from a metadata folder fills Actors from the `.nfo`'s actors. The description
  still gets its `Actor = …` line.
- The Home list has an **Actor** filter and an Actors column, cards show an Actors line,
  and the search box matches actor names.
- A binned video keeps its actors through a restore.
- The list is free-form: there's no actor list to manage.
- Migration 0205 fills Actors for videos already filed, from their `Actor = …` line. It
  skips names the description cap cut short and names over 100 characters.
- CLI: `video-library file … --actors "A,B"`, `list --actor NAME`, `actors`, and `show`
  prints the actors.

**Administration — outside-service request timeout**

- Configuration → Application has a new **Outside services: request timeout** setting.
  It applies to Google sign-in, place search (Nominatim), lyrics, Songfacts, weather and
  YouTube, which had no timeout before. **The default, 0, means no timeout**, so nothing
  changes until an admin picks a number between 1 and 120 seconds. Services that already
  had their own timeout keep it.

**Small visible changes from the reuse work**

- The games' sound buttons, Minesweeper's flag mode, Sudoku's notes mode and the data
  grid's Select toggle now tell screen readers whether they are on. Five games share one
  game-over panel.
- On a phone, a list shown as cards now searches and sorts the same way as on desktop.
- Deleting or changing a ticked selection asks in the app's own confirm box instead of
  the browser's. This covers System Messages, Visits, Rosters, the Clips bin, Expense sign
  and delete, and Gallery favorites.
- Journal CSV import uses the shared column-mapping table. Two CSV columns with the same
  header no longer overwrite each other.
- A few switches (Daily Glance's Measure by, AI Export format, the Classroom register's
  List/Card) use the shared view-mode switch and look like it.
- If the browser blocks storage, remembered toggles still work for the visit.

**Internal**

- The whole Medium and Low lists in `REUSE_ANALYSIS.md` (M1–M19, L1–L9) replace copies
  with one shared version each. Already committed on the branch: folder-root helpers for
  the file stores (M2), the relative-path guard, local stamps and real-date check (M3–M5),
  `EmptyState` (M6), `TextureTileGrid` (M7), `ViewModeSwitch` reuse (M10), `gainToneClass`
  (M14), `requireModulePage` + `firstParam` (M16), and shared chart chrome (M19). New in
  this release: one image
  response for 20 image routes (17 of them now send `nosniff`), `messageOf` in the CLI,
  `useStoredValue`, `parseUtcStamp`, `useFloatingSlot` for the floating tools, the shared
  section icons for the tree and strip, shared coordinate and clock formatting, a lazy
  location map, one list of image upload types, `escapeHtml` and HTTP Range parsing in
  `lib/shared`, and one graph-canvas theme. M9 was closed with no change.
  New components: `SoundToggle`, `GameOverPanel`, `LazyLocationMap`, and the helpers in
  `components.md`.

## 2026-12-08 — Refactoring all H items: shared pieces in place of copies, one security fix

No migration, no `DEFAULT_MODULES` change, no new dependency, no new icon slot. Mostly
internal: seven high-priority proposals from `REUSE_ANALYSIS.md` (H1–H7) swap copied code
for one shared version each. The visible changes are listed first.

**Security — Reset to defaults now requires an administrator**

- The Administration screen's *Reset all administration settings* action did no check of
  its own. Because a server action is its own endpoint, anyone able to post to it could
  reset every module and setting. It now refuses anyone but an admin.

**Journal — place search works for every Journal user in bulk edit**

- Bulk edit and bulk overwrite used the Administration location picker, which searched
  with admin-only actions, so a non-admin saw "Administrators only." The picker now uses
  the Journal's own search on every Journal screen.

**Failed actions explain themselves, and are recorded**

- A screen action that fails for a reason the reader could not fix is now worded plainly.
  For a database, file, NAS or network failure that is the action's message plus one
  sentence, e.g. "Could not save the tag. Something with that name already exists." For a
  code bug it is the action's message plus "Something went wrong on the server
  (ref 7KQ2XA)."
- A validation failure shows its first message instead of a block of JSON.
- Messages written for the reader ("Name is required.") are unchanged.
- Converted so far: Journal, Documents and Administration → TODO Lists. Other screens
  follow.

**System Log — a third kind, ERROR, always on**

- Those failures are written to the System Log as **ERROR** lines even when DEBUG and
  OPERATIONAL are off, with the raw error and stack. A bug's line carries the same ref the
  reader was shown, so searching the log for it finds it.
- The System Log tab shows a red ERROR badge, an error count and **Clear ERROR**.
- The CLI takes `error` as a kind: `system-log tail 50 error`, `system-log find 7KQ2XA`.

**Sign-in and access messages**

- Refusals now read the same everywhere: "Administrators only." and "You must be signed
  in." A signed-in reader without the photo-archive grant is told "You don't have access
  to this module." instead of "Not signed in."

**Journal — ages for birthdays on the 29th–31st**

- A person's age on an entry now counts from their real month-anniversary, so it never
  shows negative days or counts backwards from one day to the next. A day the month
  doesn't have rolls to the 1st of the next: 31 Jan + 1 month is 1 Mar.

**Video Library — phones always get the list**

- On a phone the Videos screen always shows the compact list, with no Cards/List switch,
  so a "cards" choice saved on a desktop no longer turns a phone into a column of
  full-width cards.

**Internal — one shared version instead of copies**

- `ModuleShell`: Tools and Expense render the shared module chrome; the other modules
  follow.
- One taxonomy-combo store and CLI runner for Documents and Video Library.
- One set of access guards for every server action.
- One `LocationPickerField`, one pair of file readers, and one `useDismissable` hook for
  closing popovers, each replacing between 2 and 17 copies.

No migration, no `DEFAULT_MODULES` change, no new dependency, no new icon slot.

**Video Library — .avi joins the video formats**

- Intake, filing and upload now take **.avi** alongside .mp4, .m4v, .mov, .mkv and .webm.
- An AVI's length is read from its RIFF header (new `inspectAvi` in `src/lib/video`).
- No browser plays AVI, so it is **catalogue only**: wherever Play, Preview, a bookmark's
  Open or the frame grabber would be, it shows "AVI — can't play in a browser".
- An album holding an AVI offers no **Play album**.
- Thumbnails and screenshots for an AVI are uploaded rather than grabbed.
- The intake folder hint, Intake screen and upload text list .avi.

## 2026-12-07 — Video Library: filing from a metadata folder moves its .nfo too

No migration, no `DEFAULT_MODULES` change, no new dependency, no new icon slot.

**Video Library — intake from a folder that contains meta data**

- Filing now moves the folder's `.nfo` along with the video file(s), placed beside the
  video and named like it: `ABP-073.nfo` beside `ABP-073.mp4`, and one `ABP-073.nfo` for a
  video in parts (`ABP-073-part1.mp4`, …).
- An `.nfo` never overwrites a file already in the library; a taken name gets `-2`, `-3`….
- The `.nfo` moves in the same step as the video, so if anything fails every file goes
  back to the folder. `fanart.jpg` and everything else still stay in the folder.
- Filing from the plain intake folder never moves an `.nfo`.
- Deleting a video for good with its files deletes its `.nfo` too; recycling leaves it.
- The form, the folder screen and the Instructions now describe this.

## 2026-12-07 — Video Library: resume where you left off, bookmarks, personal rating and note, more video formats, VR zoom

Three migrations: **0201** `vid_watch_positions`, **0202** `personal_rating` /
`personal_note` on `vid_videos` and `vid_recycled_videos`, **0203** `vid_bookmarks` plus
`vid_recycled_video_files.file_id`. No `DEFAULT_MODULES` change, no new dependency. One new
icon slot, `video_library_section_bookmarks` (default `pin`).

**Video Library — resume where you left off**

- The player remembers, **per reader**, where they stopped in each video (part and time),
  flat or VR. Play then asks **Resume** or **Start over**.
- Cards, list rows, the Tree's picked video and Favorites show a thin progress bar and
  "Resume at 42:10 of 58:30".
- Nothing is saved in the first 10 s; the last 30 s (or 95%) of the last part counts as
  finished. Play album always starts from the beginning.
- Configuration → **Playback** gets *Resume video when playing again* (admin only, on by
  default). Off keeps the saved spots, hidden.
- CLI: `video-library positions --user NAME [--clear ID]` and `video-library resume [on|off]`.

**Video Library — bookmarks**

- **🔖** on the player's toolbar pauses and asks for an optional note, in a box inside the
  player; in a headset **A / X** bookmarks at once. Shared by the household.
- Listed on the Edit screen's new **Bookmarks** tab, the Video Tree's picked-video panel,
  and a new **Bookmarks** section under Watch: **All**, **By category**, **By tag**.
- Opening a bookmark plays from that moment and shows its note over the picture for 5 s
  (in a headset too). *Show note on bookmark when playing bookmarked video* on
  Configuration → Playback turns that off.
- Home search also matches bookmark notes. Removing a part deletes its bookmarks; the
  recycle bin keeps them, and now keeps each part's file id so a restore doesn't orphan
  bookmarks or saved spots.
- CLI: `bookmarks`, `bookmark-add`, `bookmark-edit`, `bookmark-delete`, `bookmark-note`.

**Video Library — personal rating and note**

- A 1–5 star **personal rating** and a **personal note** per video, one value for the
  household, on the Edit screen's new **Personal** tab and the Tree's picked-video panel.
  A star saves on click (click it again to clear); the note saves on leaving the box.
- Rated videos show small stars on Home cards and list rows. Both survive the recycle bin.
- New reusable **`StarRating`** component. CLI: `video-library personal --id N [--rating 0-5] [--note TEXT]`.

**Video Library — more video formats**

- Intake, filing, upload and playback take **.mp4, .m4v, .mov, .mkv and .webm**, from one
  list (`VIDEO_CONTAINERS` in `src/lib/video/formats.ts`). Filed files keep their extension.
- The length of `.mkv` / `.webm` is read by a new Matroska header reader
  (`src/lib/video/mkv-inspect.ts`). Intake marks a file this browser says it can't play.

**Video player — VR zoom**

- In a headset, thumbstick up/down zooms 1× to 1.5× around where you were looking, and a
  thumbstick press resets it. `VideoPlayer` also gains a `useVideoPlayback` hook for
  starting playback from your own buttons.

## 2026-12-07 — Video Library: intake from a metadata folder, bigger icons; Code Library: double-click to show a whole snippet

No migration, no `DEFAULT_MODULES` change, no new dependency.

**Video Library — Intake from a folder that contains meta data**

- **A third Intake source.** Pick a release folder anywhere on the NAS with the folder
  browser (`ABP-073 [Prestige] - some text`), see what it holds, and **File it**. Any
  module user may browse (the Configuration browser stays admin-only).
- **The form opens filled:** the **video ID** from the folder name before `[` (the
  `[company]` is ignored), the **title** from the text after ` - `, the **description**
  from `<ID>.nfo` as `key = value` lines (Title, Tagline, Plot, Genre, Actor; genres are
  not made into tags), every `.mp4` as the **parts** in name order, and `fanart.jpg` as
  the **thumbnail**.
- **A missing `.nfo` or fanart isn't an error.** That part stays blank and the form says
  why. A folder with no `.mp4`, a relative path, or a folder inside the library is refused.
- **Only the `.mp4` files move.** The `.nfo`, `fanart.jpg` and anything else stay in the
  folder, and the `.mp4`s go back if the entry can't be written. These files get no
  preview or frame grab, since the stream route only serves the configured folders.
- Rules in the new pure `src/lib/video-library/folder-intake.ts`, with tests. Use-cases
  `inspectIntakeFolder` and `prefillFromIntakeFolder`; `fileVideoFromIntake` takes a
  `sourceFolder`. CLI: `video-library intake --folder` and `video-library file --folder`.
- On a phone the Source switch is a dropdown.

**Video Library — bigger icons**

- Category and tag icons are drawn at **40px** in the Categories & Tags managers and the
  category tree, and chips in the list, cards and video detail at **32px**. The upload hint
  now asks for a square, simple glyph of about 128×128.
- `TaxonomyManager` takes a new **`iconSize`** prop (default `sm`, so other modules look
  the same as before).

**Code Library — double-click to show the whole snippet**

- When a card's preview is cut short, **double-clicking** the code box (or Enter / Space
  while it's focused) shows the whole snippet, highlighted. Doing it again folds it back.
  Cards whose preview already shows everything are unchanged.

## 2026-12-07 — Journal Calendar Import: fetch from Google directly; next import starts where the last stopped

**Migration `0200_create_app_state`** — new table `sys_app_state` (facts the app records
about itself, not settings), backfilled with the calendar import's mark. No
`DEFAULT_MODULES` change, no new dependency (Node's built-in `fetch`).

- **From Google Calendar tab.** Step 1 of Calendar Import now has two tabs: *From a
  file* (as before) and *From Google Calendar*, where you paste the calendar's **secret
  iCal address** and press Fetch. A numbered how-to explains where to find it. The
  address is used for that one fetch and never saved, logged or echoed back.
- **The fetch is fenced:** `https://calendar.google.com` only, no redirects followed,
  30 s timeout, 20 MB cap. The fetched text then goes through exactly the same preview,
  review and import as an uploaded file — one snapshot for every step.
- **The next import starts where the last stopped.** Every import records the latest
  event date it imported or refreshed (`journal.ics.last_event_date`, only ever moving
  forward), and the From date starts **7 days** before it. The migration backfills the
  mark from the calendar entries already imported.
- CLI: `import-journal-ics` takes `--url <secret address>` in place of `--file`, and
  `--since-last` to start from the recorded mark (an explicit `--from` wins).
- New reusable component **`StepsCard`** (numbered how-to), new `@/lib/app-state` with
  its *Settings vs state* rule in `coding-guide.md`; `sys_app_state` is described in
  Admin → SQL Explorer's table reference.

## 2026-12-07 — Video Library: files under a category folder; a category is required

No migration, no `DEFAULT_MODULES` change, no new dependency.

- **Filing now goes to `CATEGORY/PREFIX/CODE.mp4`** — the video's **first** category is
  the top folder, then the ID's prefix (`Drama/3DVR/3DVR-344.mp4`); no clear prefix gives
  `CATEGORY/MISC/<own name>`. Videos filed before this keep their old paths.
- **A category is required.** Filing or saving a video with none gives it **MISC**, in
  the browser form and the CLI alike. The Categories hint says so.
- **A category name is made safe as a folder**: characters SMB refuses become `_`,
  trailing dots/spaces are trimmed, and `images` (any case) becomes `images_` so a video
  never lands among the screenshots.
- **The location stays fixed once filed** — changing the ID or categories never moves a
  file, and parts added later join the first part's folder.
- **Intake has a "How filing works" card** (collapsed by default) that spells out the
  layout, and the parts panel previews each file's destination with the category folder.
- New `docs/Video_library.md`: the module's full reference (sections, filing layout,
  screens, CLI).

## 2026-12-06 — Category/Tags combos for Video Library and Documents; one shared combo component

**Migrations `0198_video_library_taxonomy_combos` and `0199_document_taxonomy_combos`** —
new tables `vid_taxonomy_combos`, `vid_taxonomy_combo_groups`, `doc_taxonomy_combos` and
`doc_taxonomy_combo_groups`. No `DEFAULT_MODULES` change, no new dependency.

### Video Library

- **Prefill Category/Tags Combo.** A button above Categories, on File a video and on Edit
  alike, opens the saved combos: pick a group's tile, then a combo (search spans every
  group). Picking one **replaces** the video's categories and tags at once.
- **Meta Data has two tabs:** *Categories & Tags* and *Prefill Tags & Category Combo*,
  where combos and their optional groups (each with an uploaded icon, 128 KB cap) are
  managed. Deleting a group moves its combos to *Ungrouped*.
- **Deleting a category or tag also removes it from every combo**, so applying a combo
  can no longer bring a deleted name back.
- CLI: new `video-library-combos` (list, show, apply, set, delete and the `group-…`
  commands; lists are comma-separated). Group icons are served by
  `/api/video-library/combo-groups/[id]/icon`.

### Documents

- **The same combos**, on New Document and on Edit, with the same Meta Data tab, groups
  and delete rule. Not offered in bulk edit.
- CLI: new `documents-combos`. Group icons are served by
  `/api/documents/combo-groups/[id]/icon`.

### My Journal, Video Library, Documents — one shared combo UI

- The combo picker and the Meta Data combo tab are now three shared components —
  `TaxonomyComboPicker`, `TaxonomyComboManager` and `ComboGroupTile` — used by all three
  modules, with the rules in `@/lib/shared/taxonomy-combos`. Journal's own copies are
  gone; its wording on the combo tab is now generic ("on a new entry or while editing
  one").
- **Picking a combo never asks first**, in any module, even when the record already has
  categories or tags — nothing is saved until Save.

## 2026-12-06 — Journal: combo groups; Video Library description from file name

**Migration `0197_journal_taxonomy_combo_groups`** — new table `jrn_taxonomy_combo_groups`
and a new column `jrn_taxonomy_combos.group_id`. No `DEFAULT_MODULES` change, no new
dependency.

### My Journal

- **Combos can be grouped.** On Meta Data → *Prefill Tags & Category Combo*, combos can be
  gathered into named groups (e.g. **Medical**), each with a description and an uploaded
  icon (128 KB cap, same shape as prefill-template icons). Groups are optional: one group
  per combo, existing combos start *Ungrouped*, groups sort by name, and deleting a group
  moves its combos to *Ungrouped* (the confirm says how many).
- **The entry editors' combo picker opens on the groups.** Pick a group's tile, then one
  of its combos; **← Groups** steps back. Search spans every group (and matches the group
  name), so typing skips the drill-down. With no groups at all the list stays flat.
- Saving a combo with a group that no longer exists is refused rather than stored as a
  dangling id.
- **The metadata backup carries the groups** (with icons) and each combo's group by name.
- CLI: `journal-combos` gains `groups`, `group-set`, `group-delete`, `group-set-icon` and
  `group-clear-icon`. Group icons are served by `/api/journal/combo-groups/[id]/icon`.

### Video Library

- **The description is guessed from the file name.** The text in the first round brackets
  (`EBODY-0495 (hotel room).mp4` → *hotel room*) prefills the description when filing from
  intake, on the form and in the CLI — the library file is renamed to the code, so those
  words would otherwise be lost. Square brackets are ignored (they're quality tags).

### Admin → About

- The **Server Log** tab is removed.

## 2026-12-06 — Video player: seek bar and skip inside the headset

No migration, no `DEFAULT_MODULES` change, no new dependency.

### Video Library / Code Tester (the shared player)

- **A seek bar in the headset.** The page can't be seen in a headset, so the controls are
  now drawn into the scene: pausing with the trigger stands a seek bar for the current
  file in front of you, showing the time and a one-line hint, with a ray from each
  controller. Aim at the bar and pull the trigger to jump there (it stays paused); pull it
  anywhere else to play on. A jump stops a second short of the end, so it never rolls a
  split video on to its next part.
- **Thumbstick skips ±10 s.** One flick of either stick (or the touchpad) skips once,
  however long it's held, and shows the bar for a moment. The grip still exits.
- The aim-to-time and flick logic are pure functions in `src/lib/code-test/vr-video.ts`,
  with tests.

## 2026-12-06 — Video Library: upload to intake, and a Cards view

No migration, no `DEFAULT_MODULES` change, no new dependency.

### Video Library

- **Upload a file on Intake.** A new **Source** switch offers **NAS intake folder** (the
  list) or **Upload a file**: one .mp4 of up to **500 MB** from this device goes into the
  intake folder, with a progress bar and Cancel, then you're back on the list to file it.
  The cap is checked before sending and enforced again by the server as the bytes arrive.
  A name that's already in the folder is refused, and a half-written upload is never listed.
  The upload streams through its own route rather than a server action, because a server
  action is capped at 16 MB.
- **List or Cards on Home.** A **View** switch, remembered per device, shows the videos
  as cards: thumbnail with length, VR and favourite marks, then title, ID, description,
  categories, tags and Play, with the row actions on each card. Bulk actions stay on the
  List.

### Docs

- `lessons_learned.md` records the Node 26 deploy outage and the rules it left.

## 2026-12-05 — NAS on Node 26

No migration, no `DEFAULT_MODULES` change. Dependency bump: `better-sqlite3` 12.9.0 →
12.11.1 (free, MIT).

### Platform

- **The NAS now runs Node 26.** After the Package Center upgrade the app couldn't open the
  database ("NODE_MODULE_VERSION 127 … requires 147"), and migrations stopped the start.
  The publish now ships the database driver built for Node 26 (ABI 147); 12.9.0 had no
  such build, hence the bump.
- The publish's Node/ABI table and messages cover Node 24 and 26, and the admin and setup
  guides explain that a Node upgrade can also need a newer `better-sqlite3`.

## 2026-12-05 — Video Library: parts, albums, favourites and a new player

Migrations `0195_video_library_parts` (schema: new `vid_video_files` and
`vid_recycled_video_files`; `vid_videos` and `vid_recycled_videos` rebuilt without their
file columns — every existing video becomes a one-part video) and
`0196_video_library_albums_favorites` (schema: new `vid_albums`, `vid_album_videos`,
`vid_favorite_videos`). No `DEFAULT_MODULES` change, no new dependency.

### Video Library

- **Several files per video.** A release split into parts is filed as one entry — tick the
  files on Intake, or "File with its other parts" — named `CODE-part1.mp4`, `-part2`….
  Edit reorders parts, adds more from intake and removes one. Playback runs on into the
  next part.
- **Favorites** — a household list with an optional note per video; ♡ from Home, the Tree,
  Edit or a selection.
- **Albums** — named, ordered sets of videos: add one or a selection, reorder, remove, and
  **Play album** when every video plays the same way. A binned video drops out of its
  albums and favourites and returns on restore.
- **The nav is grouped** into Watch, File and Manage, each heading with its own icon slot.
- **The player** opens full screen with one auto-hiding toolbar (±10 s, play/pause,
  previous/next part, seek, exit) that returns from the lower-right corner; in a headset
  the trigger pauses and the grip exits.
- **Available in Compact.** The module is no longer Full-only; flat videos play on a phone
  and VR videos ask for the Full layout. The Full-mode-only mechanism is removed.
- CLI: `file --names` files several parts as one video; new `favorites` and `albums`.

### Journal

- The Calendar's **Merge includes locked entries**; the merged entry is saved locked if any
  source was, and the locked originals are offered to the post-merge delete.
- Fixed the production build, which the change above broke: the review screen's merge
  now passes the lock flag too (always off there, so nothing visible changes).

## 2026-12-04 — Video Library: pictures while filing

No migration, no `DEFAULT_MODULES` change, no new dependency.

### Video Library

- **File it** now takes the **thumbnail** and up to **three screenshots** on the New form,
  before the video is filed — uploaded, or grabbed from a frame of the intake file, which
  plays in place. They are held in the browser and saved right after the file is moved and
  the entry written, then Edit opens.
- A picture that fails to save doesn't undo the filing: the video is in, and a warning
  names what to add again on Edit.

## 2026-12-04 — Video Library module

Migrations `0193_create_video_library` (schema: eleven new `vid_` tables) and
`0194_seed_video_library_module` (data-only: registers `video-library`, sequence 15, icon
`video`). `DEFAULT_MODULES` gains the same row. No new dependency. The module is granted to
nobody on seeding — admins see it by role.

### Video Library (new module)

- **A catalogue of the .mp4 videos on the NAS.** Nothing is uploaded: a video is dropped
  into the **intake folder**, and **File it** moves it into the **library folder** as
  `PREFIX/CODE.mp4` (`3DVR/3DVR-344.mp4`), or `MISC/` under its own name; a clash gets `-2`.
- **Intake** lists the folder with a Preview, and opens the form already filled with the
  length from the mp4 header and a guessed video ID, title and VR flag.
- Each video carries an optional unique **video ID**, title, description, length, VR flag,
  language, captions flag, categories and tags (with icons), a **thumbnail** and up to
  **three screenshots** — uploaded or grabbed from the paused video, then shrunk.
- **Home** lists and filters by text, VR/flat, category and tag, and plays in place (VR in
  the headset where offered). **Video Tree** browses by category and tag.
- **Keywords**, **Prefill Templates**, **Video Review** (possible duplicates and missing
  files), **Recycled Videos**, and **Configuration** for the two folders (admin only).
- **Delete** asks whether to also delete the file: unticked bins the entry and leaves the
  file; ticked removes entry, file and screenshots for good.
- New `video-library` CLI: `list`, `show`, `intake`, `file`, `keywords`, `review`,
  `templates`.
- **Full mode only.** In Compact it drops out of the bottom bar, the home carousel and the
  Systems card; opening it by link shows a notice with the switch to Full.

### Shared video player

- Code Tester's VR player became the shared **`VideoPlayer`** — one `.mp4` by server path,
  flat or any VR layout — streamed from the new `/api/video/stream`, which only serves files
  inside a configured video root the viewer may reach. Code Tester → VR Video gained a
  **Flat** mode. The old `/api/admin/code-test/vr-video` route is gone.

### Administration

- Configuration's tree entries are now **Application** and **Modules**, in that order.

### Under the hood

- New `src/lib/video/` (formats, roots, stream, schema; `mp4-inspect` moved here from
  `code-test`) and `src/lib/video-library/`, each with Vitest tests.
- **`TaxonomyManager`** component now runs the category/tag screens of Clips, Documents,
  Code Library and Video Library; the category→tag tree shaping moved to
  `src/lib/shared/taxonomy-tree.ts`, which `documents/tree.ts` re-exports.
- New `FullModeOnlyNotice` component and `src/lib/modules/full-mode-only.ts`.
- New `video` module icon (classic glyph, `MODULE_ICON_NAMES`, every generated set) and
  nine `video_library_section_*` icon slots.

## 2026-12-04 — Code Tester: VR video folder is an app setting

Migration `0192_seed_code_tester_vr_video_root` (data-only: seeds the blank
`code_tester_vr_video_root` row in `sys_app_settings`). No `DEFAULT_MODULES` change. The
`MYHOMEBASE_VR_VIDEO_ROOT` env var is retired, with no fallback.

### Administration → Configuration → Application

- **New VR video folder field** with its own Save, which checks that the server can open
  the folder and keeps the old value if it can't. Blank switches Code Tester → VR Video
  off.

### Administration → Code Tester → VR Video

- Browsing, inspecting and streaming now read that setting on every request, so a
  changed folder applies without a restart or an `.env` edit.

### Under the hood

- New `src/lib/code-test/vr-video-settings.ts` (`resolveVrVideoRoot`, `saveVrVideoRoot`,
  `vrVideoStoreFrom`) with a Vitest test; `wiring.ts` now builds the store per request
  (`codeTestVrVideoStoreFor`). The setting is mirrored in `DEFAULT_APP_SETTINGS`.
- `.env.example` and `INSTRUCTION_SETUP_SYNOLOGY.md` no longer list the env var.

## 2026-12-04 — Code Tester: VR Video

No migration, no `DEFAULT_MODULES` change. New dependency: `three` (and `@types/three`),
free and open source. New optional env var: `MYHOMEBASE_VR_VIDEO_ROOT`.

### Administration → Code Tester → VR Video

- **Browse the VR video folder on the NAS** and pick an `.mp4`. Confined to
  `MYHOMEBASE_VR_VIDEO_ROOT` (read-only; `..`, drive letters and NUL bytes are refused);
  unset, the card says "not configured".
- **Reads the file's header, never its media data** — codec, resolution, frame rate,
  bitrate, whether it is stream-optimised (`moov` before `mdat`), and any spherical /
  stereo metadata, which pre-selects the layout (otherwise guessed from the file name).
- **Asks this device whether it can play exactly that file** — `decodingInfo`,
  `canPlayType`, WebGL's maximum texture size and WebXR support — and lists pass / warn /
  fail checks: the 4K-vs-8K answer.
- **Play in VR** streams it into a WebXR headset session, or a full-window drag/tilt-to-look
  view without one, in 180°/360° mono, side-by-side or top-bottom. The playback log (time
  to first frame, buffering, dropped frames) copies as a text report.

### Under the hood

- New stream route `/api/admin/code-test/vr-video`, admin-only, honouring HTTP Range
  (206/416, and HEAD) so multi-GB files seek and play on iOS.
- New reusable component `VrVideoPlayer` (registered in `components.md`); `three` is
  imported by that file only.
- Library: `mp4-inspect.ts` (box parser), `vr-video.ts` (paths, browse, inspect, stream,
  verdicts, report) and `vr-video-store.ts` (the node:fs store), with Vitest tests.

### Docs

- `MyHomeBase_feature.md`, `components.md`, `.env.example` and
  `INSTRUCTION_SETUP_SYNOLOGY.md` (the NAS `.env`) cover the new card and env var.

## 2026-12-03 — Investments: faster, sturdier price refresh

No migration, no `DEFAULT_MODULES` change, no dependency changes.

### Refresh All

- **One quote per ticker, a few at a time.** A ticker held in several accounts is fetched
  once and applied to every account's row, and up to four tickers are fetched at once
  instead of one after another. The Refresh All button, the `refresh-positions` CLI and
  the scheduled refresh all use it.
- **A failing ticker is reported once**, not once per account that holds it.

### Yahoo requests

- **A 10-second limit on every request.** A stalled Yahoo request used to hold the
  refresh for about five minutes; it now fails that ticker with "Yahoo didn't answer
  within 10s." and the refresh moves on.
- **One polite retry on "too many requests" (HTTP 429)**, after a 2-second pause.
- **A quote with no price is a failed quote.** It used to come back as `NaN` and
  overwrite the last good price; now the position keeps its old price and the ticker is
  listed as failed.
- **A dividend rate of 0 is accepted as an answer** (`??` instead of `||`). Yahoo's price
  endpoint turned out not to send the rate at all, so the second lookup still runs on
  most quotes; fetching it less often is listed as a follow-up in
  `docs/new_enhancements.md`.

### Dashboard

- The dashboard reads positions and snapshots once per page load instead of twice, and
  counts transactions with a single `COUNT(*)` instead of loading every one.

### Docs

- `docs/new_enhancements.md`: the five items above are marked done, with what building
  them showed (the dividend-rate premise, and the overstated `listPositions` count).

## 2026-12-03 — Home: two-column cards stack without gaps

No migration, no `DEFAULT_MODULES` change, no dependency changes.

- **Two-column home screen: no more holes beside short cards.** The wide layout was a
  grid of rows, and a row is as tall as its tallest card, so a short card (the Daily
  Quote) beside a tall one (Today in History) left empty space under it. The two columns
  are now two independent stacks, so each card sits directly under the one above it in
  its own column.
- **Saved arrangements stay put.** Cards alternate left and right in the same order the
  grid used, and a full-width card (the module carousel) still spans both columns and
  starts a fresh pair below it. Drag-to-rearrange and the close `✕` are unchanged.
- **Below 1280px nothing changes:** one stack, in the reader's order.
- `design.md` → *Two columns on a wide screen* describes the stacks and how they collapse
  to one column.

## 2026-12-03 — Docs: testing list retired, catalogue and CLI registry caught up, backlog added

No code change, no migration, no `DEFAULT_MODULES` change, no dependency changes.

### The testing checklist is gone

- **`Testing_List.md` and the `/testing` command are removed.** The app is checked by eye
  instead, and nothing reads the list any more.

### A backlog of what to build next

- **New `docs/new_enhancements.md`** — an evaluation of the codebase grouped by module,
  with a top-ten list across the app. Every item cites the code it rests on, gives a size
  (S/M/L), and is flagged when it will need a migration, icon slots, a plan or a check
  that a service is free. `CLAUDE.md` now points to it ("to pick what's next") next to the
  feature catalogue ("to know what exists").

### Feature catalogue caught up

- **`MyHomeBase_feature.md`** now covers what shipped since 2026-11-23: phone-only
  screens, the Today in History card and calendar button, the two-line phone list,
  module checks on data routes, the phone Calendar and entry form, Persons, Keep check
  box state, the Expense Analysis findings, photo viewer Browse and Zoom, Camera Roll
  Sorter, Clips drawings, the Code Library module and the new Admin switches. The commit
  count and date range are updated.

### CLI registry caught up

- **`CLI_registry.md`** lists 89 commands, up from 83. It adds sections for
  `journal-persons`, `browse-photos`, `culling`, `game-saves`, `ip-lists`,
  `check-dependencies`, `table-usage` and `documents-duplicates`, and an index row for
  the existing `system-log` section. A note says the coverage figures and Part 2 were counted at 51
  commands and haven't been recounted.

### Smaller doc fixes

- `CLAUDE.md`: the `ModuleRail` note is corrected. It still has one JSX call site, but
  that site never renders because all fifteen shells pass a `tree`.
- `.claude/commands/release.md`: steps renumbered after the skipped ones, and a closing
  Summary step added.

## 2026-12-02 — Camera Roll Sorter: verify the copies; the gallery stays

No migration, no `DEFAULT_MODULES` change, no dependency changes (hashing uses Node's
built-in `crypto`), no paid or outside service.

### Verify the files after processing

- **A new switch next to *Keep the original files intact*.** Once the renaming is done,
  each renamed photo and video is compared with the original it was copied from: the
  sizes first, then a SHA-256 hash of each file, read in streamed chunks so a big video is
  never held in memory whole.
- **It only works when the originals are kept.** With *Keep* off the switch is greyed out,
  and both the schema and `checkCameraRollRun` refuse the combination. A Dry Run skips it.
  MISC files and photos that keep their name (HEIC, RAW) aren't checked.
- **A copy that doesn't match** gets a MISMATCH error line in the Log and is counted in the
  end-of-run message. The copy is left in place, and the original is still in the camera
  roll folder.
- The progress bar's total includes the verification steps from the start, so it doesn't
  jump when verification begins.
- Desktop shows the two switches side by side. On a phone they stack.

### The gallery stays after the run

- The random photos shown while a run works now stay on the page in a **Photos from this
  run** card once the overlay closes. Starting the next run or Dry Run clears them.

### CLI

- `camera-roll-sort … --verify true` does the same check, prints `Verified n, MISMATCHED n`,
  and exits 1 on any mismatch. `--verify true` with `--keep false` is refused.

## 2026-12-02 — Tools: Camera Roll Sorter

**Migration 0191** (`0191_create_camera_roll_favorites`, schema: new table
`tol_camera_roll_favorites`). No `DEFAULT_MODULES` change, no dependency changes (EXIF dates
use the existing reader, gallery thumbnails use the existing `sharp`), no paid or outside
service.

### A new Tools section: Camera Roll Sorter

- **Sorts a folder of files copied off a camera** into `PHOTO`, `VIDEO` and `MISC` folders
  under a target folder. Only the top level of the source is read. Hidden and system files
  (`.DS_Store`, `Thumbs.db`) are left alone.
- **Renames photos and videos by when they were taken**, using the photo's EXIF date or the
  MP4/MOV `mvhd` header, and the file date when neither has one. The name format is
  configurable (default `YYYYMMDD_HHMMSS`).
- **Keep the original files intact** is on by default and copies the files. Turn it off to
  move them instead.
- **Nothing is ever overwritten.** Names are planned before any file is touched, so two
  files with the same moment get `_2`, `_3` no matter which of the five workers finishes
  first. Only files this run placed are renamed.
- **HEIC and RAW photos are sorted but keep their names**, and MISC is never renamed.
- **Dry Run** goes through every step and logs the names a real run would give ("Would
  rename file IMG_1.jpg to 20261006_135030.jpg"), but creates, copies, moves and renames
  nothing.
- **While it runs**, a Log card records every step and the busy overlay shows a small
  gallery of random photos from the roll, made in memory. A reload picks the running job
  back up. One run at a time. Run state lives in memory, so a restart loses the log of a
  run in progress but none of the files it already sorted.
- **Shared favorites.** *☆ Save as favorite* remembers a folder for everyone with Tools
  access, and both the source and target pickers offer it.
- It has its own Dashboard card and section-panel entry (icon slot
  `tools_section_camera_roll_sorter`, default `photo-stack`) and its own Instructions page.
  On a phone the picker controls wrap and the gallery drops to three columns.

### Confined to a folder an admin sets

- **Administration → Configuration → Application → Camera Roll Sorter root folder** holds the module
  setting `tools_camera_roll_root`. Every source, target, favorite and folder browse is
  resolved inside it in `lib`, so a Tools user can't reach anything else on the NAS. While
  it's blank the tool is off.
- Every server action checks `requireModuleAccess` for Tools first.

### Shared component change

- `BusyOverlay` takes `children`: block content under the detail line, which widens the
  card to `max-w-lg`. Callers that don't pass it look the same as before.

### CLI

- `camera-roll-sort --source … --target …` with `--keep`, `--format` and `--dry-run true`.
  It runs the same use-case under the same root and prints a progress line every 10%. It
  exits 1 if any file fails.

## 2026-12-01 — Random Journal home card; configurable "substantial entry"

No migration, no `DEFAULT_MODULES` change, no dependency changes, no paid or outside service.

### Random Journal card on the home screen

- **A new home card shows one journal entry at random**, picked fresh on every visit: the
  date, categories, title, the body cut to 8 lines, and an **Open entry →** link.
- **A refresh button picks another** without reloading the page. It never repeats the
  entry on screen unless that's the only one.
- **Only substantial entries are picked**: longer than the word count set in Journal →
  Preferences. Log entries and encrypted entries never appear.
- **Only people who can open the Journal see it.** The page checks this, and the
  pick-another action checks it again with `requireModuleAccess("journal")`.
- It's listed in Admin → Display Settings → Dashboard Widgets as **Random Journal**, after
  Today in History. On a phone it fills the single home column.
- The pick is `pickRandomSubstantialEntry` (`src/lib/journal/random-entry.ts`), one
  `ORDER BY RANDOM()` query, tested against an in-memory database.
- CLI: `journal-random`, with `--min-words` and `--exclude`.

### "Substantial entry" is now a Journal preference

- **Journal → Preferences → Substantial entry** sets how many words a body must exceed
  (1–1000, default 10). It's stored as the module setting `substantial_min_words`.
- **The Entries browser's Substantial Entries tab uses the same number**, so the tab and
  the home card always agree. The tab's help text shows the current value. At the default
  of 10 the tab lists the same entries as before.

## 2026-12-01 — Public sign-up off by default; module checks on data routes

**Migration 0190** (`0190_seed_allow_public_signup`, data-only: seeds `allow_public_signup = false`).
No `DEFAULT_MODULES` change, no dependency changes, no paid or outside service.

These come from the 2026-12-01 security audit (finding C1): an account could be signed in
with no module grants, and a session alone was enough to reach several data routes.

### Public sign-up is an Admin switch, off by default

- **Admin → Configuration → Application → Public sign-up** decides whether a stranger can
  make an account. It is **off** after this release.
- **Off:** the sign-in page has no "Create account" button, `/login/register` sends you
  back to sign-in, and the register action refuses on its own (including the hidden
  admin-secret path). An unlinked Google address is refused with "There's no account for
  this Google address" instead of getting a new account. Linked Google accounts and
  existing users sign in as before.
- **Accounts made in User Management or with `create-user` are never affected.**
- The setting is read with `resolveAllowPublicSignup` (`src/lib/user/signup-settings.ts`),
  which **fails closed**: only `true` turns it on.
- **Admin recovery:** `OVERRIDE_TO_ALLOW_SIGNUP_ADMIN_ONLY=TRUE` in `.env` (plus
  `ADMIN_SIGNUP_SECRET`) reopens the register form for an **admin** signup only, without
  touching the database. Steps are in `ADMIN_MANUAL.md` → *Locked out of the NAS*. Remove
  the line and restart once you're back in.

### Data routes and actions now check the module, not just the session

- New `src/app/api/route-access.ts`: `routeModuleAccess(...slugs)` and `routeAdminAccess()`,
  the route-handler half of `require-access.ts`. They return 401/403 instead of throwing.
- **Photo archive** (`/api/journal/photos`, thumbnails, zip) and the gallery's favourite,
  culling and album actions need **Journal or Picture Gallery** (`PHOTO_ARCHIVE_MODULE_SLUGS`,
  `requireAnyModuleAccess`).
- **Journal** metadata export and person photos need Journal; **Music** album covers and
  track streams need Music Library; **the server log** needs an admin.
- **The message queue is admin-only.** Its actions use `requireAdmin`, and the bell is
  hidden from everyone else.
- **Monitor popups** on the home screen show only to Investments readers, and their OK
  button can only dismiss pending popups (`pendingPopupIdsAmong`), never an ordinary queue
  message.

### Smaller

- `TokenPicker` takes `visibleRows` to cap how many rows the open list shows; the journal
  entry forms (desktop and phone) use 4.

## 2026-12-01 — Journal Calendar on the phone; filter entries by person

No migration, no `DEFAULT_MODULES` change, no dependency changes, no paid or outside service.

### Journal → Calendar has its own phone layout

The desktop grid shrunk to 50px cells couldn't show a readable title or a button big
enough to tap, so the phone now gets a separate compact-only screen
([journal-calendar-view-compact.tsx](src/app/(protected)/modules/[slug]/journal-calendar-view-compact.tsx)),
mocked in `docs/mockups/journal-calendar-compact-mockup.html`:

- **The month shows day numbers and category dots.** Each entry gets one dot in its
  category's colour, up to three, then a `+`. The month can fold down to a single week strip.
- **The open day's entries sit underneath as a two-line list:** the title, then
  categories · tags · place, with names past three folded into `+N`.
- **Swipe left or right to change period.** A drag counts only if it's at least 50px and
  clearly sideways, so scrolling down past the grid never changes the month.
- **The phone offers Week, Month and Year, but not 5 Weeks.** A `?scope=weeks` link opened
  on a phone shows that month instead.
- **Jump to date, « », the month's photos and help** sit behind the title and the ⋯ menu.
- `JournalCalendarPanel` chooses the layout on the server from the viewport cookie, and
  passes the same props to both. The state moved into `use-journal-calendar.tsx`, and the
  day-selection handlers and dialogs moved into `journal-calendar-parts.tsx`. The desktop
  view uses both, so its markup and behaviour stay the same.
- The decisions behind the layout (dots, scopes, the row summary, the swipe test) are in
  `src/lib/journal/calendar-compact.ts`, with tests.

### Filter entries by person

- **New filter field: Person**, with "has any of" and "has none of". In the filter builder
  you pick people by name, and the filter saves their ids, so renaming someone doesn't
  break a saved filter.
- **Typed queries accept it too:** `person = 17`, or a name like `person = Alice`. A name
  is matched case-insensitively against the display name, and `persons`/`people` work as
  aliases.
- **Filter descriptions show names, not ids.** "Reads as", the saved-filter summary and
  the applied-query banner all say "Person is any of Alice" instead of an id. An id
  with no matching person shows as `#17`.
- **People chips in the entry viewer are links.** Clicking a person under Misc Info → People
  opens Entries filtered to that person (by id). The new `personHref` prop on `JournalViewer`
  controls this; without it the chips stay plain.

## 2026-12-01 — The two-line phone list across the app

No migration, no `DEFAULT_MODULES` change, no dependency changes, no paid or outside service.

### More screens on `compactLayout="list"`

Every screen below moved from phone cards to the two-line list, with `compact` roles on
its columns:

- **Journal:** Recent entries, Pinned and Recently edited on the home, Duplicates, Recycled
  entries, Review, Calendar import, Entries at a location, Search Results, the Today in
  history widget and its dialog. Only the home's SQL re-run results stay on cards, because
  their columns depend on the query.
- **Investments:** every grid except the Correlation matrix: Positions, Transactions,
  Watchlist, Accounts, Tax lots (single and multi), T-Bills, Dashboard history, Biggest
  changes, Next-day actions, Volatility, Sharpe details and Simulation.
- **Expense:** Transactions (flat and grouped) and all four Analysis grids.
- **Household:** HSA and Recipes.
- **Documents:** the main list, Keywords, the recycle bin and the folder tree's list.
- **Clips:** the recycle bin. **Games:** Scores. **Gallery:** Favourite photos.
- Admin and Attendance are left as they were.

### `CompactDataGrid` changes

- **New `leading` role:** a fixed 44px box at the row's left edge, with any image cropped
  to fill it. Used for Favourite photos' thumbnails. It's never guessed.
- **New column option `renderCompact`:** what a column draws on the summary row instead of
  `render`. The expansion still draws the full cell, and a row expands whenever a column
  uses it. Documents uses it to keep titles to one line, and Duplicates uses it to drop
  "1 of 3" from the group header.
- **Which column gets totalled:** the trailing column when it has an aggregate, otherwise
  the first column that does. The label now names the column ("Value total $…"). Only a
  `sum` gets the word "total", and a header that already ends in "total" doesn't get it
  twice.
- **The count-and-total line shows without a toolbar.** It follows `showStatusBar`, as the
  desktop footer does.
- **The meta line is a flex row**, so a cell that draws its own pill (Expense's category)
  no longer breaks onto a line of its own.
- **Library:** `CompactRole` gains `leading` and `resolveCompactRoles` assigns it, with
  tests in `src/lib/shared/table.test.ts`.

## 2026-11-30 — Journal on the phone: its own entry form and a two-line Entries list

No migration, no `DEFAULT_MODULES` change, no dependency changes, no paid or outside service.

### Journal → New Entry / Edit entry on compact

- **A phone-only layout for the entry form** (New Entry, Edit entry in the viewer, and
  Review Data's merge draft), chosen with `useIsCompact()` in `JournalEntryEditor`. The
  desktop form renders exactly as before.
- **Writing first:** Date and Time pills ("Add time" stamps now, then the native picker),
  the Title (focused on New, so the keyboard opens there), and Content filling the rest of
  the screen with the handwriting and fullscreen toggles.
- **Details as chips:** Categories, Tags, Location, Weather and People — plus Clips and
  Entry details when editing. An empty chip shows its name dashed; a filled one shows a
  summary ("beach · winter +1", "7°C Clear", "3 people"). Each opens a bottom sheet.
- **Weather is fetched only when asked**, from the buttons in the Location & Weather sheet;
  opening the form fetches nothing.
- **Bottom bar:** Close, Pin, a ⋯ More menu (Save locked, Save encrypted…) and Save, sticky
  above the shared section bar.
- **Same form underneath:** every field, save, fetch and unsaved-changes rule moved into
  the shared hook `use-journal-entry-form.tsx`; pieces both layouts draw are in
  `journal-entry-editor-parts.tsx`. `journal-entry-editor.tsx` is now just the switch plus
  the desktop layout.
- **Library:** `summarizeNames`, `summarizeLocations`, `summarizeWeather` and
  `summarizeCount` in the new `src/lib/journal/entry-summary.ts`, with a Vitest file.

### Journal → Entries on compact: the list layout

- **New `DataGrid` phone layout, `compactLayout="list"` (`CompactDataGrid`):** one two-line
  row per record — title and a right-aligned value on line one, a muted meta line two —
  about eight rows per screen instead of two. Tapping a row opens it; other columns can
  expand in place under a chevron.
- **It adds what the cards lacked:** sort in both directions, per-column filters in a
  bottom sheet, footer totals with group subtotals, removable chips for the active sort and
  filters, and a select mode.
- **Sticky group headers** over runs of rows sharing the `group` column, shown while the
  list is in its natural order or sorted by that column.
- **Columns choose their slot** with a new `compact` role (`title`, `trailing`, `meta`,
  `group`, `detail`, `hidden`); with none declared the list guesses. Journal's entry columns
  put Date as the group, Title and Time on line one, Categories and Tags on line two.
- **Opt-in:** only the four Entries tabs use it. Search Results and every other grid stay on
  the cards layout.
- **Library:** `resolveCompactRoles` and `groupConsecutive` in `src/lib/shared/table.ts`,
  with tests.

### Shared pieces

- **New component `DetailChip`:** a tappable pill standing for a group of fields on a
  compact form.
- **`Modal size="sheet"`:** a bottom sheet on compact (full width, bottom edge, max 85vh,
  clears the home indicator); an ordinary `"md"` dialog on full.
- **`isInteractiveTarget`** moved to `data-grid-select-help.tsx` so the list layout can use
  it without an import cycle; `data-grid` re-exports it.
- **Icons:** new slots `journal_group_location` (pin), `journal_group_weather` (cloud),
  `journal_group_people` (users), `journal_group_clips` (clip) and
  `journal_group_entry_details` (info), in Journal cards. New hand-drawn `cloud` concept.
- **Docs:** new `compact-screen-coding-guide.md` (how to give one screen its own phone
  layout); `design.md` → *Compact-only screens* lists the screens that have one; `CLAUDE.md`
  points at both. Mockups in `docs/mockups/`.

## 2026-11-29 — Expense: a new Analysis section; Journal: bulk overwrite no longer closes on a stray click

No migration, no `DEFAULT_MODULES` change, no dependency changes, no paid or outside service.

### Expense → Analysis

- **New section, Analysis**, between Charts and Import Transaction (`/modules/expense/analysis`).
  "Charts and Analysis" is renamed to **Charts**; its page, instructions and icon slot label
  follow.
- **Timeframe chips** `1M` / `3M` / `6M` / `12M` / `YTD` and a month picker with ‹ › steps.
  Both live in the URL (`?tab=`, `?anchor=`), so every view is bookmarkable. It opens on the
  **last complete month**, since the current one is usually still being imported.
- **Findings banner:** the top 5 ranked plain-English findings as cards (alert / warning /
  info), each linking to the transactions behind it; "Show all" reveals the rest.
- **Cards below:** spend over time (total plus the top 4 categories), categories this period
  vs their 3- and 6-month averages, recurring charges and subscriptions, biggest merchants,
  and unusually large single charges.
- **What counts as a finding:** a spike is a month more than 1.5σ (moderate) or 2σ (high)
  above the category's own last 12 months, once it has 3 months of history and the rise is
  $25 or more. A steady rise is a category climbing over $15/month across 6 months with spend
  in at least 4. A subscription is one merchant charging monthly, in 3+ months, within 4 days
  of the same date; a price increase is flagged only when earlier charges were a steady price.
- **Deterministic and local:** fixed rules over your own rows, one read of `exp_transactions`
  per page load, no cache table, no LLM. Statistics-excluded categories (Settings) are left
  out, as on Home and Charts.
- **Library:** `analyzeExpenses` in `src/lib/expense/analysis.ts`, with the steps in
  `analysis-period`, `-spend`, `-trends`, `-anomalies`, `-recurring` and `-digest`, each with
  a Vitest file. Generic `mean`, `sampleStandardDeviation`, `zScore` and
  `linearRegressionSlope` in the new `src/lib/shared/statistics.ts`.
- **CLI:** `expense-analysis [--timeframe 1M|3M|6M|12M|YTD] [--month YYYY-MM] [--json]`.
- **New component `InsightCard`:** one ranked finding with a coloured left edge, state glyph,
  sentence, optional metric and drill-down link.
- **Icons:** new icon slot `expense_section_analysis` ("Analysis", seeded on `search`).
- **Phone:** stat tiles and finding cards fall to one column, the chips wrap, and the grids
  use their compact card layout.

### Journal

- **Bulk overwrite** no longer closes when you click the dimmed area outside it, so a stray
  click can't throw away the fields you've filled in. Escape and ✕ still close it.
- **`Modal`:** new `closeOnOverlayClick` prop (default `true`) behind that.

## 2026-11-28 — Journal: "Show interesting person info" in the entry viewer

No migration, no `DEFAULT_MODULES` change, no dependency changes.

- **Entry viewer:** a new face button right after the $ button, with the hint "Show
  interesting person info". It opens a dialog listing every person in the app with their
  age on the entry's date as "7 years 3 months 12 days", oldest first, with each person's
  headshot and a *Birthday* badge when the date is their birthday. People with no date of
  birth, or not yet born on that date, are left out. A person born that very day shows
  "Born this day".
- **Entry viewer footer, reordered:** Edit, Lock/Unlock, Encrypt/Decrypt, Clone, Delete,
  Print — Print moved from first to last, and Clone from beside Edit to after Encrypt.
- **Library:** `personAgesOnDate` and `formatPersonAge` in `src/lib/journal/person-ages.ts`.
  A Feb 29 birthday turns over on 1 Mar in a non-leap year.
- **Icons:** new tree glyph `face` and icon slot `journal_entry_person_ages` ("Person info
  on this date").

## 2026-11-28 (late night) — Journal: Persons; location chips on entries; sharper archive photo on Home

**Migration 0189** (new tables `jrn_persons`, `jrn_entry_persons`, existing `jrn_` prefix).
No `DEFAULT_MODULES` change, no dependency changes, no paid or outside service.

### Persons

- **Configuration → Meta Data → Person**, a new card between the taxonomy and the restore
  card. Add, edit and delete people (first/last/display name, date of birth, description)
  and upload or clear a headshot. The browser downsizes the picture before upload.
- **Map existing tag → person:** preview, then link every entry that carries a tag to a
  person in one go.
- **Entry editor:** a People field on the Misc tab, on both New Entry and Edit. A clone
  carries its source's people.
- **Entry viewer:** a People row under Misc Info, each person with their headshot.
- **New component `PersonHeadshot`:** the headshot, or a circle with two initials.
  Served by the new `/api/journal/persons/[id]/photo` route.
- **Metadata backup:** carries persons and their entry links but not the headshots. On
  restore, a link is re-attached only when its id is a live entry on the same date.
  Skipped links are counted in the restore summary.
- **Recycle bin:** person links stay while an entry is binned and are hidden meanwhile.
  *Delete forever* and *Empty bin* remove them.
- **CLI:** `journal-persons list | add | delete | map`.

### Locations card: the library place's categories and tags

- A pin linked to a saved place now shows a second line in the entry viewer's Locations
  card: the place's categories and then its tags, as chips with their icons. Pins with no
  link, or whose place was deleted from the library, look as they did.
- New lib function `getSavedLocationsByIds` (`sys-locations`).

### Home: "From the archive" photo is sharper

- The photo thumbnail route takes an optional `size=strip|card`. `card` is 480px on the
  short side and uses a camera's embedded preview only when it's at least that big.
- The Home block now uses `card` in a 4:3 box instead of a 96px strip, so a landscape
  photo shows in full. A portrait photo is still cropped.

## 2026-11-28 (night) — Docs: lessons learned from the NAS OCR hunt

No code change, no migration, no new table, no `DEFAULT_MODULES` change, no dependency
changes, no paid or outside service.

- With the explicit `workerPath` deployed, the Dependency test's Tesseract check passes on
  the NAS: the worker starts and reads the built-in sample.
- **`lessons_learned.md`** has a new entry, "OCR worked on the dev box and hung on the NAS:
  the server loaded a different copy of tesseract.js". It covers the four layers (missing
  `gzip: false`, the crash on a failed worker start, worker files untraced, and the server
  loading the half copy under `.next/node_modules/tesseract.js-<hash>`), and five rules:
  - patch both copies of a package on the NAS;
  - mind the order of the publish's symlink step;
  - ship `new Worker(path)` dependencies by hand and pass the worker path;
  - wrap a worker you don't control with every listener;
  - diagnose on the box that fails.
- A matching pointer joins *Standing traps in this codebase*.

## 2026-11-28 — Fix: OCR worker start hung on the NAS (the server loaded a half copy of tesseract.js)

No migration, no new table, no `DEFAULT_MODULES` change, no dependency changes, no paid or
outside service.

- **What the worker smoke test showed:** on the NAS, the worker script started directly
  came online and answered `load` in 385 ms. tesseract.js's own `createWorker`, started
  right after it, got no message at all in 120 seconds.
- **Cause:** the server doesn't load `node_modules/tesseract.js`. It loads Turbopack's
  hashed alias `.next/node_modules/tesseract.js-<hash>`, a symlink in the build. The
  publish's "Materialising symlinks" step turned that into a copy of the traced half
  package, before the step that completes `node_modules/tesseract.js` ran. tesseract.js
  derives its worker path from its own `__dirname`, so it started the worker from the
  half copy. The worker failed on its first `require`, and with no `'error'` listener the
  start hung in silence.
- **Fix:** `startOcrWorker()` now passes tesseract.js an explicit `workerPath`: the worker
  script `checkOcrWorkerFiles()` has just verified in `node_modules/tesseract.js`. Whichever
  copy of the main code the server loads, the worker comes from the complete one.
- **Publish:** `scripts/publish-nas.mjs` also replaces every
  `.next/node_modules/tesseract.js-*` alias with the full package and checks its worker
  script, so the two copies stay identical.
- **Dependency test:** a new fact, **Server's tesseract.js copies**, lists each alias under
  `.next/node_modules` and whether it is complete. The worker log line now names the
  `workerPath` used.

## 2026-11-28 — Dependency test: see inside the OCR worker thread

No migration, no new table, no `DEFAULT_MODULES` change, no dependency changes, no paid or
outside service.

- **Why:** with the worker files now shipped, the NAS worker still sent no message at all
  for 120 seconds, not even its first "loading tesseract core". tesseract.js listens to its
  thread for messages only, so a thread that throws, exits or stalls is invisible.
- **WebAssembly SIMD probes:** a new step in the Tesseract check runs the two feature
  checks the worker awaits before its first message (`simd()`, `relaxedSimd()`) on the
  main thread, with a 10-second timeout, and reports which engine build they select.
- **Worker thread smoke test:** starts the same worker script directly, with listeners on
  online, error, exit, messageerror and every message. It captures the thread's own
  stdout/stderr with tesseract's internal logging on, and sends it the same `load` message.
  Each event goes to the System Log as it happens, with its time since spawn. If the
  thread stays silent for 45 seconds, errors or exits, the step fails with the whole
  timeline and the check stops there instead of waiting out the 120-second start.

## 2026-11-27 (night) — Control Center settings, renamed card, photo opens the viewer

Migration **0188** (data-only: seeds the `control_center_config` setting). No new table,
no `DEFAULT_MODULES` change, no dependency changes, no paid or outside service.

### Feature — Dashboard Widget Configuration (Admin → Display Settings → Dashboard Widgets)
- New card **Dashboard Widget Configuration** under *Home screen cards*, with a
  **MyHomeBase Control Center** group box:
  - Money: # of gainers and losers (1–10, default 5)
  - Journal & Notes: # of recent entries (1–10, default 5, previously a fixed 3)
  - Household: # of recipes to try (1–12, default 4; the re-roll draws the same number)
  - Media: # of most-played songs (1–10, default 3) and a **Display random pictures** toggle
  - Classroom: # of classes (1–10, default 3)
  - Misc (Workbench, Everything else): no settings yet
- Stored as one row, `control_center_config`, encoded and validated by
  `src/lib/home-dashboard/control-center.ts` (tested). Reading falls back per field;
  saving rejects out-of-range values. Mirrored in `DEFAULT_APP_SETTINGS`.
- New reusable components **`NumberField`** (bounded whole number with − / + steppers) and
  **`ToggleSwitch`** (`role="switch"` on/off), registered in `components.md`.

### Change — "Systems" card renamed "MyHomeBase Control Center"
- Card title, layout label and the Dashboard Widgets list. The id `systems` and the
  `homescreen_card_systems` icon slot are unchanged, so saved layouts and icons carry over.

### Change — Money panel: T-Bill is a row, not a button
- T-Bill now sits in the Money panel's list beside Investments and Expenses, with its
  icon (the existing `stock_section_t_bill` slot) and description, instead of a button
  above the list. Still shown only to readers who can open Investments.

### Fix — the Control Center's archive photo opens the viewer
- Clicking the Media panel's "From the archive" photo linked to Picture Gallery, whose
  landing card draws a different random photo. It now opens `PhotoViewer` on that one
  photo, with its capture details.

## 2026-11-27 (night) — Fix: OCR killed the server on the NAS (tesseract.js worker files missing from the package)

No migration, no new table, no `DEFAULT_MODULES` change, no dependency changes, no paid or
outside service.

### Fix — the OCR worker's files never reached the NAS
- **Symptom:** on the NAS, the Dependency test's Tesseract check showed "An unexpected
  response was received from the server". The System Log stopped at
  `step "Start worker" starting [RSS 196 MB]`: no worker stage, no error, no timeout.
- **Cause:** tesseract.js runs OCR in a worker thread started from a file path
  (`new Worker(".../worker-script/node/index.js")`), which Next's file tracing can't
  follow. The traced standalone build held only the main-thread half of the package (21
  of 42 files). It was missing `worker-script/index.js`, `getCore.js`, `gunzip.js`,
  `cache.js`, and the `wasm-feature-detect` and `bmp-js` packages. The worker's first
  `require` threw. tesseract.js puts no `'error'` listener on its Worker, so Node killed
  the whole server process.
- **Publish:** `scripts/publish-nas.mjs` has a new step that copies `tesseract.js` and its
  whole production dependency closure over the traced copy. It then checks that the
  worker's entry files are present, and fails the publish if they aren't.
- **Safety net:** new `checkOcrWorkerFiles()` (`src/lib/documents/ocr-worker-files.ts`,
  tested in `ocr-worker-files.test.ts`) walks the worker's static require graph before a
  worker is spawned. `startOcrWorker()` refuses to start with an error naming the missing
  files, so Documents' OCR reports a broken install instead of crashing the server. The
  Dependency test shows it as its own step, **Worker files present**, before
  **Start worker**.

## 2026-11-27 (evening) — Fix: OCR worker start-up no longer crashes or hangs the server; Dependency test debug output

No migration, no new table, no `DEFAULT_MODULES` change, no dependency changes, no paid or
outside service.

### Fix — an OCR worker that can't start no longer crashes or hangs the server
- On the NAS, the Dependency test's Tesseract check came back with only "An unexpected
  response was received from the server".
- In tesseract.js 7, a failure while loading the language model (missing file, CDN out of
  reach) is swallowed by `createWorker`'s own `.catch`. With no `errorHandler`, the worker
  then rethrows it uncaught and the server process dies mid-request. With a handler, the
  start never finishes and the request hangs until the proxy gives up.
- New `startOcrWorker()` in `src/lib/documents/text-engines.ts`, used by Documents' OCR
  and the dependency test: the first worker error rejects the start, and so does a
  120-second timeout (`OCR_WORKER_START_TIMEOUT_MS`). Every worker now gets an
  `errorHandler` through `ocrWorkerOptions()`.
- `check-dependencies` exits explicitly when done: a worker that failed to start can't be
  terminated, and its thread would otherwise keep the process alive.

### Dependency test — more detail when something breaks
- **System Log (DEBUG):** with DEBUG on, the test writes lines under source
  `code-test/dependencies`. There is a line before and after every step (with the
  process's memory), plus the tesseract worker's stages, any raw worker error with its
  full payload, the model path and settings used, and the start and finish of the run and
  of the server action. If the server dies mid-check, the last "starting" line names the
  step that did it.
- **Full error on screen:** a failed step keeps the whole error (every message line, the
  `cause` chain and the stack) under a **Full error** toggle. The copied report includes
  it too.
- If no result comes back at all, the card says so and points at the System Log.
- The tesseract check records **Worker errors** and how far the worker's stages got,
  even when the start fails.
- `INSTRUCTION_SETUP_SYNOLOGY.md`: the CLI isn't shipped to the NAS, so the guide now
  points at the card and the System Log instead.

## 2026-11-27 — Code Tester: Dependency test card; fix — OCR with a local model folder

No migration, no new table, no `DEFAULT_MODULES` change, no dependency changes, no paid or
outside service.

### Code Tester — Dependency test
- **New card on Admin → Code Tester**, below the resize experiment. One row per fragile
  dependency — **SQLite (better-sqlite3)**, **Tesseract OCR (tesseract.js)**, **sharp** and
  **@napi-rs/canvas** — each with its own **Test** button, plus **Test all** and **Copy
  report**.
- Each check loads its library the way the app does (lazy import) and gives it a small
  real job: SQLite writes and reads back rows in an in-memory database, checks JSON and
  FTS5, and runs WAL on a temp file; Tesseract reads a built-in sample image and checks
  the words and confidence; sharp creates, resizes and encodes an image; canvas draws,
  reads a pixel back and encodes a PNG. No app data is touched.
- **Detail output:** every result shows its timed steps (pass / warning / fail, with the
  error's code and first line) and facts — package and engine versions, the platform
  builds installed against this server's platform, the Node ABI, the native binding's
  path, sharp's libvips and formats, the OCR model's location and the worker's stage
  timings. A failed or warning row opens its details by itself. The header shows Node,
  platform, host and memory.
- **Tesseract with no `MYHOMEBASE_TESSDATA`** is a warning on the dev box and a **failure
  on the NAS** (Linux), where the CDN download is a hidden first-run network dependency.
- **CLI:** `npm run cli -- check-dependencies [sqlite|tesseract|sharp|canvas …]` prints the
  same report and exits 1 when any check fails.
- **Lib:** `src/lib/code-test/dependency-checks.ts` (use-case, recorder, text report, with
  tests in `dependency-checks.test.ts`), `dependency-probes.ts` (the four real probes) and
  `ocr-sample.ts` (the embedded sample PNG).

### Fix — OCR failed whenever `MYHOMEBASE_TESSDATA` was set
- tesseract.js defaults to `gzip: true` and so looked for `eng.traineddata.gz` in the model
  folder, but the folder the app vendors (`./tessdata`, shipped by `publish-nas.mjs`) holds
  the uncompressed `eng.traineddata`. Every OCR therefore failed with `ENOENT … .gz` once
  the variable was set, as the NAS setup guide says to. Found by the new dependency test.
- The worker options now live in one place, `ocrWorkerOptions()` in
  `src/lib/documents/text-engines.ts` (with `gzip: false`), used by Documents' OCR and by
  the dependency test, so the test checks exactly what OCR runs with.

## 2026-11-27 — Clips: Drawing and Checklist tabs; CollapsibleCard lifts above its siblings while a dropdown is open

No migration, no new table, no `DEFAULT_MODULES` change, no dependency changes, no paid or
outside service.

### Clips — Drawing and Checklist tabs
- **Two new tabs on the Clips home screen**, after Most Recent and All clips: **Drawing**
  lists clips that carry a drawing, **Checklist** lists clips with at least one tickable
  line (ticked or not). A clip with both shows in both. The search box and category/tag
  chips narrow all four tabs together; an empty tab says "No drawings yet." or "No
  drawings match those filters."
- **Encrypted clips:** a sealed clip's drawing is never on the summary, so it is not listed
  under Drawing. A sealed checklist still counts, since its items are carried regardless.
- `?tab=drawing` / `?tab=checklist` open straight on the tab; an unknown value falls back
  to Most Recent.
- **Lib:** `src/lib/clips/kinds.ts` holds `isDrawingClip` and `isChecklistClip`, exported
  from `@/lib/clips`, with tests in `kinds.test.ts`.
- The in-app instructions describe the four tabs.

### Fix — dropdowns hidden behind the next card
- **`CollapsibleCard`** now lifts itself to `relative z-10` while a `TokenPicker` or
  `IconSelect` inside it is open (`has-[[role=combobox][aria-expanded=true]]`). Under the
  Glass theme each card is a stacking context (`backdrop-filter`), so a picker's list was
  painted over by the card below it: Journal → New entry's Prefill Template, Category and
  Tag pickers, Calendar import, Taxonomy Combos. One fix in the shared card covers every
  module; the Prefill card's own one-off `relative z-10` is removed.
- `components.md` documents the lift; `lessons_learned.md` records this and the earlier
  `Modal` drag-to-backdrop fix.

## 2026-11-26 (night) — Photo viewer: Browse the archive tree, zoom and pan

No migration, no new table, no `DEFAULT_MODULES` change, no dependency changes, no paid or
outside service.

### Photo viewer — Browse
- **New `Browse` pill** in the viewer header (a text pill like `EXIF`, no icon slot). It opens
  the photo archive as a folder tree, already expanded to the folder of the photo on the
  stage. Click any JPEG and **its folder becomes the viewer's set** until the viewer closes,
  whatever the viewer was opened on. Culling is switched off and its verdicts dropped, since
  they judged the previous set. Escape closes the panel first, then the viewer.
- **Desktop:** a 288px column to the left of the stage. **Phone:** the panel covers the stage
  and closes itself when a photo is picked.
- **New reusable `PhotoFolderTree`** (`src/components/photo-folder-tree.tsx`): a lazy tree of
  folders and JPEGs at any depth. A folder is read only when it is opened, so the archive is
  never walked up front. Registered in `components.md`.
- **Wired in everywhere the viewer opens:** Gallery Albums, Favourite photos, Magic list,
  the random-photo widget, and the Journal's photos of the day (`PhotoOfTheDay` gained an
  `onBrowseFolder` pass-through).
- **Lib:** `src/lib/journal-photos/browse.ts` holds `listArchiveFolder` (one level, two
  directory listings, no file opened), `joinArchivePath` and `ancestorFolders`, with tests
  in `browse.test.ts`. `photoBrowseSchema` is the one boundary where a blank path (the
  archive root) is legal. Every other path goes through the same traversal guard as before.
- **Action:** `listArchiveFolderAction` in `photos-viewer-actions.ts`, authorised on its
  first line.
- **CLI:** `browse-photos [folder]` lists one level of the archive.

### Photo viewer — Zoom and pan
- **`−` / level / `+` controls** at the stage's bottom-right. Click the level to go back to
  fit. Keys `+`/`=`, `-` and `0`. Ctrl+wheel and trackpad pinch zoom the photo instead of the
  page. Double-click toggles. Range is 100–800%.
- **Drag to pan while zoomed**, with a mouse or a finger. The pan is clamped so no black
  stage shows beside the picture.
- **Zoom belongs to one photo:** moving to the next photo resets it to fit.
- **Lib:** `src/lib/journal-photos/zoom.ts` holds the zoom steps, clamping, wheel and pan
  arithmetic, with tests in `zoom.test.ts`.

## 2026-11-26 — Clips: drawings (DrawingPad, "Take a note…" bar); Journal: keep ticks after bulk actions, Recent entries card on the shared grid, calendar count badge moved

**Migration 0187** (`drawing_json` on `clp_clip_images` and `clp_recycled_clip_images`).
No new table, no `DEFAULT_MODULES` change, no dependency changes, no paid or outside service.

### Clips — drawings
- **New reusable `DrawingPad`** (`src/components/drawing-pad.tsx`): draw with a finger, pen
  or mouse on a white sheet, with an ink row, pen sizes, eraser, Undo and Clear. It returns
  both the PNG and the strokes. On a phone the sheet is full width with `touch-none`, so a drag
  draws instead of scrolling, and the toolbar wraps. Registered in `components.md`.
- **A drawing is an image that remembers its strokes.** The PNG is stored, served, capped and
  binned like any pasted image. The strokes go in the new `drawing_json` column so the editor
  can reopen and keep editing the drawing. The bin copies the column both ways, so a restored
  drawing can still be edited.
- **Editing stores a new image row and repoints the body's `<img>`**, then deletes the old
  row. Bytes are never rewritten because `/api/clips/images/<id>` is served `immutable`.
  This is all done in `saveClipDrawing`, so the web app and the CLI behave the same.
- **Lib:** `src/lib/clips/drawing.ts` holds `clipDrawingSchema`, the fixed inks, sizes and
  sheet (`CLIP_DRAWING_*`), plus `saveClipDrawing`, `getClipDrawing` and `listClipDrawings`,
  with tests in `drawing.test.ts`. Ink keys are permanent. The colours are fixed values, not
  theme tokens, because a drawing is content baked into a PNG.
- **Actions:** `saveClipDrawingAction` and `getClipDrawingAction`, both authorised on Clips.
- **CLI:** `clips drawings --id`, `clips drawing --image` (prints the strokes as JSON) and
  `clips draw --id --png --strokes [--replaces]`.
- **Home screen "Take a note…" bar:** the text opens the editor on the body, the list icon
  opens it checklist-first, and the pencil opens it on the drawing pad. Saving that first
  drawing saves the clip and closes the composer.
- **Cards** show a clip's first drawing as a picture. Sealed clips never do.

### Journal
- **Preferences → Bulk actions → "Keep check box state after bulk actions"** (off by
  default). When it's on, Bulk Edit, Overwrite, Lock, Unlock, Encrypt, Merge, Delete, Restore
  and Purge leave the ticks in place, so a second action can run on the same rows. Rows the
  action removed still drop out. It applies to every ticked list: Entries, On This Day,
  Calendar, Review and Correct. The setting is `keep_selection_after_bulk_action`, and it is
  carried in the metadata export and restore (older bundles default it to off).
- **Journal home → Recent entries** now uses the shared `JournalEntriesGrid`, so it gets the
  same columns, paperclip counts, tick boxes and bulk actions as the Entries list. It has a new
  `"recent"` refresh scope, and `RECENT_JOURNAL_ENTRY_LIMIT` (25) moved into `src/lib/journal`
  so the first read and the post-write refresh return the same slice.
- **Calendar:** a day's entry count moved from the day number's shoulder to the cell's
  lower-right corner.

## 2026-11-25 (night) — Home Systems card: recipes to try, most-played songs, a random archive photo, a T-Bill shortcut; Modal scrim-dismiss fix

**No migrations, no dependency changes, no paid or outside service.**

- **Household panel — "Recipes to try":** four recipes drawn at random (thumbnail, name,
  category), each linking to `/modules/household/recipes?recipe=<id>`, which opens that
  recipe's viewer once on arrival. A re-roll button draws four more via the new
  `drawRandomRecipesAction` (authorised on Household, count clamped to 0–12).
- **Media panel — "Most played":** the three most-played streamable tracks; a click plays
  that track in the shared player with the three as the queue. A fresh library shows nothing
  rather than three tracks at zero plays.
- **Media panel — "From the archive":** one random photo thumbnail, drawn *after mount* so the
  NAS walk never delays the home page, with a re-roll button. It links to Picture Gallery. If
  the archive is unset or can't be reached, nothing is shown.
- **Money panel — T-Bill button** to `/modules/investments/t-bill`, for readers who can open
  Investments.
- Each block appears only when the reader can open the module the data belongs to.
- **Lib:** `pickRandomRecipes` (household) and `listTopPlayedTracks` (music). New client file
  `src/app/(protected)/home-system-blocks.tsx`, whose only caller is `home-systems-widget.tsx`.
- **Fix — `Modal`:** dragging a text selection from an input and releasing it over the scrim
  no longer closes the dialog. The overlay now records where the press started and only
  dismisses when both the press and the release are on the scrim, which is what
  `components.md` already said it did.

## 2026-11-25 (evening) — Build: fix missing better-sqlite3 binding under npm 12; `install_dependencies_for_nas.bat`

**No migrations, no paid or outside service.** Dependency bumps: `next` ^16.4.6,
`react-dom` ^19.2.4, `vitest` ^5.1.2.

**No gate was run.** The full build was not re-run after the fix. What was checked: after
the rebuild, `better-sqlite3` loads and opens an in-memory database on Node 26.13.1.
`install_dependencies_for_nas.bat` itself has not been run.

- **Cause of `REBUILD_ONLY.bat` failing at "Collecting page data"** with `Could not locate
  the bindings file ... better_sqlite3.node`: npm 12 blocks dependency install scripts that
  `package.json` → `allowScripts` doesn't list, so `better-sqlite3` never built its binding.
  Fixed by approving it (`"better-sqlite3@12.9.0": true`) and running `npm rebuild better-sqlite3`.
- **New `install_dependencies_for_nas.bat`:** runs `npm install`, approves the install scripts
  for `better-sqlite3`, `esbuild` and `unrs-resolver`, denies `tesseract.js`'s donation-only
  script, rebuilds them, and checks that `better-sqlite3`, `esbuild`, `sharp` and
  `@napi-rs/canvas` all load. The approvals are pinned to the installed version, so re-run
  it after upgrading any of these packages. The arm64 NAS binaries are still fetched by
  `publish-nas.mjs`.
- Docs: `INSTRUCTION_SETUP_SYNOLOGY.md` Part 4 notes running the new script first.

## 2026-11-25 (later) — Investments: T-Bill section with a Stats card and gain-over-time chart; T-Bill CSV import

**Migration 0186** (`inv_tbill_purchases`) — it has never been applied to a real database, so
run it on the NAS (`node --env-file-if-exists=.env migrate.cjs`) or the T-Bill screen fails
with "no such table". No dependency changes, no paid or outside service.

**Not seen on screen.** Typecheck, lint, the lib-boundary check and the full unit suite were
run (9231 of 9232 pass; the one failure, `journal/calendar.test.ts:573` `maskJumpDate`, is
pre-existing and was reproduced with this work stashed). The migration dry-run could not
start (`MYHOMEBASE_DB` unset); the SQL was applied to a throwaway empty database instead.
Nothing below has been opened in a browser.

- **New Investments section "T-Bill"** (`/modules/investments/t-bill`) for US Treasury Bill
  purchases: Date Purchased, Share Purchased, Purchase Price (per $100 face), Symbol,
  Amount Spent, Description, Date Payout, Payout Amount, plus computed Gain Amount, Gain %,
  # of Days to Maturity and Yield. Add, Edit, Delete and a ticked bulk delete.
- **Gain, Gain %, days and Yield are computed on read, never stored.** Gain % and Yield read
  "—", not 0%, when there is nothing to divide by. Amount Spent is stored (auto-filled from
  shares × price, overwritable) because a broker's settled figure includes rounding.
  Payout date and amount are required: a bill's maturity is fixed at purchase.
- **T-Bill Stats card:** total invested, total gained, total return, average yield, average
  gain (plain unweighted means; yield averaged over rows that have one), and a **total gain
  over time** line plotted by payout date, so a bill counts from maturity, not purchase.
- **CSV Import** gains a fourth type, **T-Bill Purchases**, on the existing screen. Matches on
  symbol + purchase date, so re-importing is a no-op while two same-day buys both import.
  Unreadable dates are reported per row rather than defaulted to today. New import type
  `TBill` in both `ImportType` and `importTypeSchema`; no mapping table of its own.
- New library module `src/lib/treasury-bills` (48 new tests); CLI `t-bills` and
  `import-tbills-csv`. Two icon slots: `stock_section_t_bill`, `stock_card_tbill_stats`.
- Docs: `modules.md`, `menu_items.md`, `CLI_registry.md` (command count corrected to 83),
  `MyHomeBase_feature.md`, `coding-guide.md`, `Testing_List.md` (20 items), migration log 0186.

## 2026-11-25 — Journal: one full entry viewer everywhere; Jump-to-date mask, "Today in history" in the day list; Arrows Nightmare retuned

**No migrations, no dependency changes, no paid or outside service.**

**Not seen on screen, and no gate was run.** Nothing here has been typechecked, linted,
tested or opened in a browser, including the new and edited tests.

- **`JournalEntryFullViewer`** (route-local, replaces `entries/[id]/entry-screen.tsx`, moved
  to `[slug]/journal-entry-full-viewer.tsx`; `journal-photos-card.tsx` moved with it). One
  component for a whole entry — viewer, full toolbar (Edit, Clone, Lock, Encrypt, Print, maps,
  clips, photos, Delete) and edit form — in `mode="page"` or `mode="modal"`.
- **Opened from Review Data, Duplicate entries and Today in history, an entry is now fully
  actionable**, not read-only or a cut-down editor. An `onSaved` callback re-groups each
  list after an edit, since a changed date/title can move an entry out of it. Recycled
  entries keep the read-only `JournalViewer`. The Review, Duplicates and Calendar panels are
  now `async`/extended to supply `canSeeExpense` and taxonomy combos.
- **Calendar → Jump to date** masks typed digits into the chosen format (`11252026` →
  `11/25/2026`) via new `maskJumpDate` in `src/lib/journal/calendar.ts`, with tests.
- **Calendar day list** gets an icon-only **Today in history** button beside the others;
  the button row wraps on a narrow phone.
- **Games → Arrows:** Nightmare `seedCoverage` 0.2 → 0.06 so the tiers climb in arrow length
  (measured ~11.5 cells over ~163 pieces). Tests' floors/samples adjusted (twelve seeds,
  hard > 150 arrows, Nightmare holes < 45).
- Test fixes: Home dashboard order now includes `systems`; duplicates test asserts by id.
- `components.md` registers `JournalEntryFullViewer` and a second route-local ⚑ entry; stale
  `entry-screen.tsx` links repointed.


## 2026-11-24 (later) — Today in history: own column set with body excerpt and "Years ago"; Music albums: black vinyl, name on the sleeve

**No migrations, no dependency changes, no paid or outside service.**

**Not seen on screen, and no gate was run.** Nothing here has been typechecked, linted,
tested or opened in a browser, including the new tests.

- **Today in history dialog** now shows **Years ago**, Date, Time, Title and a **Content**
  column (first 100 words of the body, three lines clamped). Categories and Tags are dropped
  on this screen. The dialog is wider (`min(90rem, 95vw)`) and has its own grid layout key,
  `myhomebase:journal-on-this-day-grid`, so hiding a column here no longer touches the
  Entries list.
- **`JournalEntriesGrid` takes a `columns` prop** replacing `JOURNAL_ENTRY_COLUMNS`; callers
  must build it from that array (Date/Time/Title stay identical everywhere). All other
  screens omit it and are unchanged.
- **Library:** new `OnThisDayRow` (`content` blanked, `excerpt` in its place) and
  `ON_THIS_DAY_EXCERPT_WORDS`; an encrypted entry's excerpt is empty, never ciphertext.
  Tests added for cut, uncut and encrypted bodies.
- **Music → Albums:** the record peeking from the sleeve is now black vinyl with a sheen,
  grooves and track gaps (was red). A cover-less sleeve shows the album name large instead
  of a vinyl glyph; the track count moved to the sleeve's upper right and the artist to its
  lower right; the caption under the sleeve is the name plus year only.
- `components.md` documents the `columns` prop and the `OnThisDayRow` subtype.

## 2026-11-24 — Journal Calendar: entry count badge on the day number; "Today in history" button and dialog

**No migrations, no dependency changes, no paid or outside service.**

**Not seen on screen, and no gate was run.** Nothing here has been typechecked, linted,
tested or opened in a browser, including the tests written with it. One `npm run typecheck`
passed mid-build, before the last several edits, so it proves nothing about this tree.

- **Entry count is now a badge on the day number**, top right like a superscript: a filled
  `bg-brass` / `text-paper` pill with a `ring-paper` edge (so it stays legible on today's brass
  circle). Previously a faint `brass-soft` chip in the cell's control row. Also drawn in Display
  mode, larger. Desktop and phone; the year grid's mini squares are unchanged.
- **New per-cell "Today in history" button** (history glyph, no icon slot — it is a row action).
  Hover/focus-revealed on desktop, always visible on a phone, same as the photo button. Opens
  **"In history on November 24"**: every entry filed on that month and day in **any year**,
  rendered with `JournalEntriesGrid` (all seven bulk actions work inside it). A row click opens
  the entry in the viewer over the dialog instead of navigating away. Not drawn on the Display
  stage, which renders no controls.
- **Deliberately not the home card's rule:** unlike `listTodayInHistory`, this keeps the
  clicked date's own year and keeps Log entries, so the same date can show more rows here.
- **`Modal` stacking fix (`modal.tsx`):** a module-level stack means only the topmost dialog
  answers Escape and traps Tab. Before, one Escape closed every open dialog — nested dialogs
  inside the history dialog would have closed it. This touches every dialog in the app and is
  the riskiest part of the change.
- New `src/lib/journal/on-this-day.ts` (+ tests), `formatMonthDayHeading` in `calendar.ts`
  (+ test), `onThisDayEntriesAction`, and a `{ tab: "onThisDay"; monthDay }` arm on
  `BulkRefreshScope`. `components.md` documents the Modal stacking rule.

## 2026-11-24 — Journal: one `JournalEntriesGrid` for every list of entries; Duplicates card gets the full action bar

**No migrations, no dependency changes, no paid or outside service.**

**Not seen on screen, and no gate was run.** Nothing here has been typechecked, linted,
tested or opened in a browser, including the test changes. This entry was written from
reading the diff — the refactor itself was done in an earlier session and nobody has looked
at it this session.

- **New route-local `JournalEntriesGrid`** (`journal-entries-grid.tsx`, registered in
  `components.md` as the one ⚑ route-local entry). It owns the shared Date / Time / Title /
  Categories / Tags columns, the locked/encrypted/clip badges, tick-boxes, the seven bulk
  actions (Bulk edit, Bulk overwrite, Lock, Unlock, Encrypt, Merge, Delete) and every dialog
  behind them. The Entries tabs and Search Results (`journal-entries-view.tsx`, ~900 lines
  lighter) and Data Management → Duplicate entries all render it now.
- **Duplicate entries now has the same seven actions as the Entries list**, not a Delete of
  its own. `recycleJournalEntriesAction` is gone; the card deletes through the shared bulk
  actions under a new `{ tab: "duplicates" }` refresh scope. One behaviour change: a delete
  there refreshes the duplicate rows and not the bin list, which is invisible while the two
  cards are separate sections.
- **`DuplicateGroup` members are whole `JournalEntry` objects with `content` blanked** (the
  trimmed `DuplicateEntry` shape and its 100-word excerpt are gone from the card), so the
  grid can show the shared columns. `DuplicateRow`/`toDuplicateRows` carry the group
  identity. `excerptWords` stays, for Review Data.
- Tests: `duplicates.test.ts` updated for the new shape.
- Not in this entry: the Calendar work, which is its own commit.

## 2026-11-24 — Photo thumbnails: server-side resize becomes a switch; resize gate raised to four

**One migration, `0185_photo_thumbnail_resize_setting` (one `sys_app_settings` row,
`photo_thumbnail_resize`, default `'true'`). Apply it on the NAS.** The code tolerates the row
being absent (a missing or unparseable value reads as on), so the screen will not fail with
"no such column" without it — but the switch's description is only stored by the seed.
No dependency changes, no paid or outside service.

**Not seen on screen, and no gate was run.** Nothing here has been typechecked, linted,
tested or opened in a browser, including the tests written with it. This entry was written
from reading the diff and migration — the work itself was done outside this session.

- **New switch:** Administration → Configuration → Application Configuration, below the system
  log switches. It gates only the middle source in `readPhotoThumbnail` (shrink the original
  with `sharp`). The camera's embedded EXIF preview is always used when present, so in practice
  it affects only photos with no embedded preview — about 2 in 700 in this archive. Off, those
  fall back to the original as-is. Read per request, so it takes effect with no restart.
- **Resize gate 3 → 4** concurrent builds (`photoThumbnailLimit` in `wiring.ts`), from the
  Code Tester concurrency experiment. The comment there records that the 3.1x figure is
  confounded by warm-up and that this gate is rarely binding.
- New `src/lib/journal-photos/thumbnail-settings.ts` with tests; `thumbnail.test.ts` extended.
- Not in this entry: the Systems card work, which shipped as its own commit.

## 2026-11-24 — Systems card: Classroom buttons and classes, Money gainers/losers; new cards no longer land last

**No migrations, no dependency changes, no paid or outside service.**

**Not seen on screen, and no gate was run.** Nothing here has been typechecked, linted,
tested or opened in a browser, including the tests written with it.

- **Classroom panel:** **Take attendance** (primary) and **Report** buttons, and a bottom list
  of three classes, each linking to `/modules/classroom?classId=<id>`. "Top 3" is an assumption:
  classes meeting today first, then the rest by name — nothing records which class is used
  most. New `pickTopClasses` in `src/lib/attendance` (7 tests).
- **Money panel:** top 5 gainers and top 5 losers by dollar impact, ranked by the same
  `topGainers`/`topLosers` Daily Glance uses; an empty list reads "None today."
- **Fix — Systems appeared last for anyone who had dragged a home card.**
  `applyPersonalOrder` appended any card the saved order did not name; it now places it before
  its nearest later catalogue neighbour (appending only when none exists), the way
  `resolveHomeWidgets` does. A deliberate reorder is untouched. One old test asserted the
  append behaviour and was rewritten; three were added.
- Not in this entry: the unrelated photo-thumbnail work in the same tree ships separately.

## 2026-11-24 — Home screen: Systems card (modules grouped by system)

**No migrations, no dependency changes, no paid or outside service.** Adding a home card
needs no migration (`resolveHomeWidgets` inserts it at its catalogue position, visible).

**Not seen on screen, and no gate was run.** Nothing here has been typechecked, linted,
tested or opened in a browser, including the tests written with it. Treat it as unverified.

- New home-screen card `systems`, after the carousel, spanning both columns. One tinted panel
  per system: Money (ocean), Journal & Notes (rose), Household (sage), Media (indigo),
  **Classroom (amber, on its own)**, Workbench (slate), Everything else (untinted catch-all).
  Tints are keys from the shared palette mixed into theme tokens, not literal colours.
- Activity strips: Money shows today’s move, Household the TODO progress bar, Journal & Notes
  the three latest entries. Positions and the TODO board are read once and shared with the
  Daily Glance and TODO cards.
- New `src/lib/home-systems` (registry + `groupModulesBySystem`, tested); `summariseBoard` added
  to `src/lib/todo`. Eight new icon slots (`homescreen_card_systems`, `homescreen_system_*`).
- Not built: the spec’s Ask-AI button, entrance animation, whole-card hub links, and the
  signed-out view — each conflicts with this app’s theme, navigation or login rules.
- Docs: `modules.md` (Systems card; icon slot count corrected 86 → 233), `MyHomeBase_feature.md`.

## 2026-11-24 — `dash.bat`: batch-file launcher menu

**No migrations, no dependency changes, no paid or outside service.** One new root file,
`dash.bat`; nothing under `src/` or `migrations/` changed.

**Not seen on a real console, and no gate was run.** Listing, selection, argument
pass-through and exit-code reporting were exercised in isolation (including two dummy
scripts in a scratch folder), but a full menu → run → menu → quit session needs a keyboard.

- Lists every `*.bat` in the repo root (itself excluded), numbered, with a description
  read from each file's leading `REM` block — new scripts appear automatically.
- Pick a number, optionally add arguments, confirm `[Y/N]`, then it runs the script,
  reports the exit code and returns to the menu. `Q` quits; a bad pick redraws.
- Runs the target via `%~dp0` — a bare `call "name.bat"` fails where
  `NoDefaultCurrentDirectoryInExePath=1` is set, as it is on this machine.
- Three consecutive blank picks exit, so exhausted stdin can't spin the loop.

## 2026-11-24 — Code Library module; Journal: Duplicate entries section; Photo Albums card resized; lint-clean React patterns

**Seven migrations, `0178`–`0184`: `0178_create_code_library` (`cod_snippets`),
`0179_seed_code_library_module` (registers the module), `0180_create_code_library_taxonomy`
(categories + tags), `0181_add_pinned_to_code_snippets`, `0182_add_card_color_to_code_snippets`,
`0183_create_code_library_recycle_bin` (bin + mirror tables), `0184_code_snippet_encryption_and_source`.
All seven must be applied on the NAS before the Code Library opens.** Dependency changes:
`@types/node` ^20 → ^24, `vitest` ^5.0.1 → ^3.2.7 (lockfile regenerated). No paid or outside service.

**Not seen on screen, and no gate was run.** Nothing here has been typechecked, linted,
tested or opened in a browser as part of this release. Treat it as unverified and work
through the Testing List (it has Journal items for this release but none yet for the Code Library).

### Code Library (new module, slug `code-library`)

- **A shelf of code snippets** stored as plain text (not sanitized HTML like Clips), so a
  snippet round-trips byte for byte. Home screen of cards with a syntax-highlighted
  block, a **Copy** button (copies the whole snippet, not the visible lines), language,
  search and filters, and a list/card view mode remembered per reader.
- **Highlighting follows the running theme.** `deriveCodeTokens` rotates the theme's accent
  hue per token role and clamps each colour until it clears AA against that theme's paper;
  `layout.tsx` emits the six `--code-*` variables with the rest of the theme block. No fixed
  editor palette, so it works on light themes and admin-created ones.
- **Categories and tags** (AND-combined filters), a **Metadata** section, **pinning**,
  a **card tint** stored as a theme key never a hex, per-snippet **encryption** (shared
  with Journal/Clips), a **source URL** and **notes**.
- **Recycle Bin**: delete only ever moves a snippet to the bin (mirror tables); restore,
  purge and empty-bin live there. An **Instructions** panel documents the module.
- **CLI** `code-library`: list/show/labels/add/edit/pin/unpin/colour/delete/recycled/restore/
  purge/empty-bin. `show` prints the snippet verbatim. Sealing is deliberately not reachable
  from the CLI. Logic in `src/lib/code-library/` (+ tests); registered in `wiring.ts`,
  `defaults.ts`, `module-sections.ts`.
- **Icon slots:** `code_library_section_main`, `code_library_section_metadata` and the rest
  of the Code Library group in `src/lib/icons/slots.ts`; republish for the nav icons.
- **New shared pieces:** `CopyButton` (components.md), `useStoredValue` (an external-store
  read of localStorage, SSR-safe), `code-tokens.ts` and `hexToHsl` in colour-themes.

### Journal

- **Duplicate entries is its own section** under Data Management (nav order: CSV Import,
  Calendar Import, Duplicate entries, Review Data, Recycle Bin). The Correct tab is gone:
  CSV Import is one screen with no tab strip, the Duplicates card lives in the new section
  and the Recycled Entries card in **Recycle Bin**. Old `/modules/journal/import` bookmarks
  still work. New slot `journal_section_duplicate_entries`; the two card slots' `where` text
  updated. Files: journal-sections.ts, journal-section.tsx, journal-correct-view.tsx,
  journal-import-view.tsx, journal-review-view.tsx, journal-calendar-view.tsx, CLI
  `journal-same-date` / `journal-bulk-edit` wording.

### Home

- **Photo Albums card is small and sized to its picture** (capped at 18rem, 12rem image band)
  so the 160px thumbnail is no longer stretched ~3×. The album picker moved under the
  picture, and the card owns its ✕ (grid close confirmation unchanged).

### Under the hood

- React-compiler lint fixes with no intended behaviour change: `CollapsibleCard` /
  `CustomizableCard` read their stored open state through `useStoredValue` instead of an
  effect and claim their ordinal in a lazy `useState`; `usePuckDrag` exposes
  `consumeDidDrag()` instead of a raw ref; `PersonalToolbar` destructures its drag hook.
- Deleted the unused `src/lib/music/browse-icons.fixture.ts`; several test files adjusted
  (documents keywords, expense auto-import, pictionary import, icons slots, journal-reports
  render, journal metadata-export, music browse, scheduled-refresh settings, modules).
- Docs: modules.md, components.md, coding-guide.md (`cod_` prefix), CLI_registry.md,
  MyHomeBase_feature.md, Testing_List.md (Journal items only) updated alongside.

---

## 2026-11-23 — Chess: a clock, board help, post-game analysis and a record per level; Journal: tag/category combos and template icons

**Three migrations: `0175_create_chess_results` (new table `gam_chess_results`),
`0176_add_icon_to_journal_prefill_templates` (two columns on `jrn_prefill_templates`) and
`0177_create_journal_taxonomy_combos` (new table `jrn_taxonomy_combos`); all three must be
applied on the NAS before the record, the template icons and the combos work.** No new
package, no paid or outside service.

**Not seen on screen, and no gate was run.** Nothing here has been typechecked, linted,
tested or opened in a browser as part of this release. Most of it was written in earlier
sessions and carries no evidence it was ever looked at, so treat the whole entry as
unverified and work through the Testing List section.

### Chess

- **A clock, or none.** Six time controls — `untimed`, 1+0, 3+2, 5+0, 10+0, 15+10 — picked
  on the setup screen, with the Fischer increment added after a move when the mover had
  time left. Under ten seconds the display switches to tenths and turns red. A flag ends
  the game, but **not always as a win**: a flag against a side whose opponent could never
  deliver mate is a draw, and the clock is charged *before* the move is applied, so a move
  made after the flag falls cannot deliver mate. The computer rations its remaining time
  (roughly a thirtieth of the clock plus half the increment, capped by its level's budget)
  instead of spending a fixed amount, which is what stops Advanced flagging itself in a
  one-minute game. Takebacks are off in a timed game. Files: chess-clock.ts (+test),
  game-chess.ts, types.ts, game-chess-view.tsx.
- **Board help**, two switches remembered per reader: **Show valid moves** washes every
  square the player can move something to and outlines the pieces that can move;
  **Sphere of influence** draws who controls each square as opposite-corner wedges, so a
  contested square shows both. The influence map is built only while the switch is on.
  Files: chess-board.tsx, globals.css, game-chess-view.tsx, components.md.
- **Dragging**, as a second way to make the same move the two taps make, and a slide-in
  animation for the arriving piece (dropped under `prefers-reduced-motion`, which keeps
  the two marked squares). Files: chess-board.tsx, globals.css.
- **Walk the game back** — first / previous / next through the move list, with a *Back to
  the current position* button. Review is read-only; the influence overlay is suppressed
  while reviewing.
- **Analyse game** (`chess-analysis.ts`, `chess-analysis-view.tsx`): replays the finished
  game at one of three speeds and grades every move **Best / Good / Inaccuracy / Mistake /
  Blunder** against what the engine would have played, drawn as an evaluation graph that
  can be clicked into, with the board and move list below. Each position is searched once,
  not twice — a move's loss comes from the pair of scores either side of it — which halves
  an 80-move game from 160 searches to 81. Terminal positions are decided rather than
  searched, so a mating move is not scored as a blunder. The screen names the speed that
  produced the verdict rather than presenting it as fact.
- **Set up a position** (`chess-import.ts`): paste a FEN or a whole PGN game, or pick one
  of four built-in practice positions (back-rank mate, queen against a bare king, rook
  against a bare king, a pawn race). SAN is **resolved, not parsed** — each token is
  matched against the SAN the engine itself would write for every legal move in that
  position, so a token either names a legal move or is refused.
- **A record per level** (migration 0175, `chess-results.ts`): wins, losses and draws
  against each of the three levels, shown before a level is picked and refreshed when a
  game ends. Kept apart from `gam_scores` because the scoreboard cannot recover it — a
  loss, a draw and a sufficiently assisted win all post 0, and the level is not stored
  there at all. Nothing is backfilled and the screen says so.
- **Hints and takebacks now cost score.** Each charges a quarter of the level's base
  against a winning score (`CHESS_ASSIST_PENALTY_FRACTION`), so four uses cancel the win
  outright. Both were free, which made the board meaningless: Hint searches at Advanced
  strength whatever level is being played, and Undo was unlimited. They are counted, not
  forbidden.
- **A faster search:** the evaluation moved out of `chess-bot.ts` into `chess-evaluate.ts`
  (king safety, pawn structure, the bishop pair, rooks on open files, mobility, driving a
  bare king to the edge), and a Zobrist transposition key (`chess-zobrist.ts`) replaced
  what a FEN string would have cost per node. The key is 52 bits rather than 64, so the
  table's move is **re-checked for legality** before it is trusted — a collision costs a
  wasted entry, never an illegal move.
- **Arcade:** the chess card alone opens in a `max-w-6xl` container rather than `max-w-3xl`,
  because it draws a square board *and* a side panel. The other thirteen games are
  untouched (games-arcade-view.tsx).
- **Actions:** `listChessRecordsAction` and `recordChessResultAction` join the seven
  existing chess actions in games-actions.ts, each gated by `requireModuleAccess("games")`.
  New port `ChessResultRepository` + `SqliteChessResultRepository`, wired as
  `deps.chessResultsRepo`.

### Journal

- **Taxonomy combos** (migration 0177, `taxonomy-combos.ts`): a named, reusable pairing of
  categories **and** tags, created on Meta Data → *Prefill Tags & Category Combo* and
  applied from a **Prefill Category/Tags Combo** button inside the Categories & Tags group
  box of **both** entry editors — the new-entry form and an existing entry's. The thing
  that makes it not a prefill template: applying a combo **replaces** both lists wholesale
  where `applyPrefillTemplate` fills only blanks, which is exactly what makes it the tool
  for fixing an entry that is already tagged wrongly. An empty list is a real value and
  clears that field; the editors confirm first when the entry already carries either.
  Files: taxonomy-combos.ts (+test), schema.ts, types.ts, ports.ts, repository.ts,
  index.ts, journal-taxonomy-combos-view.tsx, journal-combo-actions.ts,
  journal-entry-editor.tsx, journal-taxonomy-view.tsx, migrations/0177.
- **An icon per prefill template** (migration 0176): uploaded on Configuration → Prefill
  Templates and shown beside each row there and beside each option in the New Entry
  picker. That forced the picker off a native `<select>` — neither it nor a `<datalist>`
  can render an image in an option — and onto the shared `IconSelect` combobox in strict
  mode. The bytes are a BLOB plus a mime column served by one route,
  `/api/journal/prefill-templates/<id>/icon`, **keyed by id rather than name** because a
  template's name is editable and a name-keyed URL would 404 after a rename.
  `PREFILL_TEMPLATE_COLUMNS` gains only the mime column, so no list read ships the bytes.
- **Icons on the entry form's two group boxes** — Date/Time and Categories & Tags — via two
  new permanent icon slots, `journal_group_date_time` (`calendar`) and
  `journal_group_categories_tags` (`shapes`, matching the Meta Data screen so the group and
  the screen that curates it read as one subject). Both editors render the same component,
  so one slot each covers both screens.
- **The metadata backup carries the new things:** prefill templates with their icons, and
  the combos. A restore reports the combo count, and the empty-bundle message now names
  combos too (metadata-export.ts +test, journal-metadata-transfer-view.tsx).
- **A category or tag rename/merge now follows into combos** as well as into saved filters
  and prefill templates — none of the three is a foreign key, so all three store names as
  text and all three must be rewritten. The merge plan names the affected combos before
  anything is written (taxonomy-merge.ts +test, cli/journal-taxonomy.ts).

### Elsewhere

- **Home → Photo Albums card:** the slide is no longer enlarged. The thumbnail is 160px on
  its short side, so the old full-width 4:3 frame blew it up about 2.5× and read as fuzzy.
  The frame is now a fixed 176px band with the picture inside it at its own size
  (`max-h`/`max-w` only), so it is downscaled at most, never upscaled, and the card's
  height stays stable as portrait and landscape slides alternate (photo-albums-widget.tsx).

### CLI

- **`journal-combos`** — `list` (with `--search`), `show`, `apply`, `set`, `delete`. `set`
  takes the whole combo at once, unlike `journal-templates set`; an omitted `--categories`
  keeps the stored list while `--categories ""` clears it, because those are different
  instructions.
- **`journal-templates set-icon` / `clear-icon`** — the same use-case the web form drives,
  with the bytes read off disk instead of out of the browser. The extension picks the mime
  type and an unknown one is refused rather than guessed.
- **`chess`** now refuses `--time`, and refuses to *play* a saved game that carries a clock
  (printing it with `--pgn` is still allowed): a command that loads, moves and exits has
  nothing watching the clock between runs.

### Docs

- Updated this release: **CLI_registry.md** (new `journal-combos` section, the two
  `journal-templates` icon subcommands, the chess timed-game note) and
  **MyHomeBase_feature.md** (a full Chess entry plus the Battleship and Word Wizard ones it
  was still missing, the Journal writing and data-management additions, and a refreshed
  commit count — 258 commits to 2026-11-23).
- Updated earlier in the work and shipping here: **modules.md**, **components.md**
  (`ChessBoard`'s `reachable` / `movable` / `influence` / `onDragMove` / `animate` props),
  **coding-guide.md** (`gam_chess_results`, the eleventh per-row-image table, and the rule
  that an icon route is keyed by `id` when the row's name is editable), **Testing_List.md**.
- Checked, nothing stale: **design.md**, **ARCHITECTURE.md**, **CLAUDE.md**,
  **START_HERE.md**, **menu_items.md**, **INSTRUCTION_SETUP_SYNOLOGY.md**.

## 2026-11-23 — Chess: Messages panel and machine log; Locations Visited reads pins; Code Tester suite; red vinyl

**One migration: `0174_locations_visited_uses_pins` (data change to a built-in journal report, no schema change); must be applied on the NAS before the Locations Visited report shows pinned places.** No new package, no paid or outside service.

**Not seen on screen, and no gate was run.** Nothing here has been typechecked, linted, tested or opened in a browser this session. The chess worker's progress messages are covered by no test.

- **Chess — Messages panel:** a collapsible card in the side panel (open on a desktop, closed on a phone, remembered) holding a **See machine log** switch, off by default. With it on, the computer narrates its search live: a heading per move, the legal-move count and depth, one line per finished depth (favoured move, score, positions, time), a "Chose … in 1.4s" line and a "Thinking… 0.8s" counter. Beginner/Intermediate add plain-English notes (one move ahead only, no recapture check, rolled the dice). Hint and Offer draw narrate too. With the switch off nothing is built. Clear empties the log. Files: chess-bot.ts (+test), chess-worker.ts, game-chess-view.tsx, games/index.ts, modules.md.
- **Journal → Locations Visited:** the built-in report now counts an entry's pinned locations (library name followed on rename, then the entry's own copy, then coordinates) instead of the free-text place. New `{{table.placeMentions}}` placeholder: one row per place on each entry. Migration 0174 rewrites the built-in only; copies keep their text. Files: render.ts (+test), fields.ts, journal-reports.ts, ports.ts, repository.ts, fake-report-repository.ts, migrations/0174.
- **Admin → Code Tester:** the server-resize card is now a four-experiment suite ("Run the suite"): a cheap whole-folder scan, size distribution, resizes to 160/1024/2048px, embedded-preview vs whole-file fallback, and resize throughput at 1–4 at once. Files: run-server-resize-suite.ts, pick-test-photos.ts, test-resize-concurrency.ts, test-thumbnail-paths.ts, report-format.ts, ports.ts, image-lib-probe.ts, index.ts, actions.ts, view.tsx (+ tests and a fake-archive fixture).
- **Music → Albums:** the vinyl behind each cover is now red with fine grooves and a red centre label. Presentation only (music-library-view.tsx).
- Docs: modules.md checked and updated; components.md, design.md, coding-guide.md, ARCHITECTURE.md, CLAUDE.md, START_HERE.md and INSTRUCTION_SETUP_SYNOLOGY.md checked, nothing stale.

## 2026-11-22 — Games: Chess against the computer, with saved games

**One migration: `0173_create_chess_saves` (new table `gam_chess_saves`); must be applied on the NAS before the Save/Load buttons work.** No new package, no paid or outside service.

**Not seen on screen, and no gate was run.** Typecheck and lint were run on the chess files part-way through and were clean for them; the unit tests (including the perft move-generator proof), the migration dry-run, the library-boundary check and the browser were **never run**. The computer's Web Worker is covered by no test at all. Work through the Testing List section.

- **Game:** a Chess card in Games → Arcade. Pick Beginner / Intermediate / Advanced and White / Black / Random, tap a piece to see its legal squares, tap to move. Castling, en passant, promotion (you choose the piece), check, checkmate, stalemate, fifty-move, threefold repetition and insufficient material. Undo (takes back your move and the reply), Hint (always searched at Advanced strength), Offer draw, Resign, captured-pieces rows, a move list, PGN export and sound.
- **Computer:** hand-written alpha-beta search, no dependency. The levels differ in search depth, whether it checks recaptures (Beginner does not), how often it plays a random move (Beginner 30%) and a little noise. It thinks in a Web Worker (`chess-worker.ts`), with a main-thread fallback.
- **Saving:** the game autosaves after every move (`gam_saved_runs`, key `chess`) and offers Resume on re-opening; Save keeps up to twenty named games (`gam_chess_saves`). A save is the starting FEN plus the moves, replayed through the rules on load, so a damaged one is refused. A damaged named save is listed as unreadable, never deleted.
- **Scoring:** a win is `(100 × 1/2/3) − full moves`, floored at 40% of the base; a loss or draw scores 0.
- **Lib:** `chess-board.ts`, `chess-moves.ts`, `game-chess.ts`, `chess-notation.ts`, `chess-bot.ts`, `chess-save.ts` (+ tests, including perft on the six standard positions), `ChessSaveRepository` port and `SqliteChessSaveRepository`, schemas, types.
- **UI:** `ChessBoard` / `ChessPieceGlyph` component (registered in components.md; SVG pieces, `--chess-*` board colours in globals.css), `game-chess-view.tsx`, seven server actions in games-actions.ts (each gated by `requireModuleAccess("games")`), icon slot `games_card_chess` with a hand-drawn knight glyph, rules text.
- **CLI:** `npm run cli -- chess` — `--new`, `--move`, `--reply`, `--undo`, `--list`, `--pgn`, `--delete`, plus `--best` and `--perft`.
- Docs: modules.md, components.md, coding-guide.md, CLI_registry.md, table-reference.ts, Testing_List.md.

## 2026-11-21 — Pictionary word auto-hides; Photo of the Day grid loads like the viewer strip

**No migration, no new package.** Presentation only.

**Not seen on screen, and no gate was run.** Work through the Testing List section.

- **Pictionary:** the drawer's word now shows for 2 seconds (`WORD_SHOW_MS`) when the turn starts, then hides itself; "Peek at the word" shows it again for another 2 seconds, and "New word" restarts the timer. The hand-over text was reworded to match. Files: game-pictionary-view.tsx.
- **Photo of the Day grid:** tiles use `thumbUrl` (falling back to `photoUrl`), at most 3 download at once in grid order, each tile shows a spinner until it loads, and a "Loading pictures… n of m" line is shown. Nothing new starts while the photo viewer is open. The folder lookup and folder read show a spinner too. Files: photo-of-the-day.tsx, components.md.

## 2026-11-21 — Word Wizard: tap a word to see what it means

**No migration, no new package.** Adds one free, keyless outside service: Wiktionary's definition API (only the word is sent).

**Not seen on screen, and no gate was run.** Work through the Testing List section.

- **Why:** the bot plays from the ENABLE word-game list, so it plays real but obscure words (QI, ZA, XU, AALII) that look made up.
- **View:** every word in the move lines (the side panel's Moves list and the pass-and-play hand-over line) is now a dotted-underlined button. Tapping it shows a definition card at the top of the side panel: up to 3 English meanings, or "No definition found — it's in the game's word list", or a retryable error. Works for every player's words, in bot and pass-and-play games.
- **Lib:** `src/lib/games/word-definitions.ts` validates the word (2–15 letters, zod schema `lookupWordDefinitionSchema`), calls Wiktionary with a 6 s timeout, strips the HTML to plain text and caches answers in memory (up to 500; errors aren't cached). Tests in `word-definitions.test.ts`.
- **Action:** `lookupWordAction` in games-actions.ts, gated by `requireModuleAccess("games")`.
- Files: word-definitions.ts (+test), schema.ts, index.ts, games-actions.ts, game-word-wizard-view.tsx.

## 2026-11-21 — Battleship: explosion, sinking ships and sound

**No migration, no new package, no paid service.** Presentation only, plus one small lib helper.

**Not seen or heard, and no gate was run.** Work through the Testing List section.

- **When a ship is sunk** (either side) its cells get a fireball that travels down the hull, a flash and a lurch as the hull drops out of the bottom of its cells (clipped, so it goes under), a puff of smoke, a short shake of that board and a "Enemy Destroyer sunk!" / "Your Destroyer sunk!" caption. CSS in globals.css (battleship-*), with a reduced-motion fallback that keeps the flash and the fade but drops the movement.
- **Sound:** a crack, a rolling blast, a second charge, the groan of the hull and rising bubbles, all synthesized; sinking the enemy adds a bell, losing your own is pitched lower with no bell.
- **Lib:** sunkShipPlacements() returns the position of ships already sunk, which sinking has made public; the radar animates from it and still gets nothing about unsunk ships. One test added.
- Files: game-battleship-view.tsx, game-battleship.ts (+test), index.ts, globals.css.

## 2026-11-20 22:00 — Games: Battleship against the computer

**No migration, no new package, no paid service.** A new Arcade card. The pasted brief asked for real-time multiplayer over a custom Socket.IO server; it was changed to single-player against the computer before any code was written, so there is no socket server, no rooms and no deployment change.

**Not seen on screen.** Work through the Testing List section.

- **Rules** in `src/lib/games/game-battleship.ts`: 10x10 board (A–J, 1–10), the five-ship fleet, placement validation (complete, on the board, no overlap; lengths come from the ship kind), Randomize Fleet, a placement → battle → game-over phase machine, turn order with repeat and out-of-turn shots refused, MISS / HIT / SUNK naming the ship, and the win on the 17th hit. The player fires first.
- **Computer** in `battleship-bot.ts`, choosing only from the *masked* player board: Easy fires at random, Normal hunts on a checkerboard and follows a hit along its line, Hard fires at the square most placements of the remaining ships would cover.
- **Score:** a win is (117 − shots fired) × 1 / 2 / 3 for Easy / Normal / Hard, so a perfect Normal game is 200; a loss is 0. One card, one scoreboard (`battleship`).
- **View** `game-battleship-view.tsx`: ship picker, Rotate (or R), Randomize Fleet, Clear, Ready; then your fleet and the enemy radar, side by side on desktop and stacked on a phone with the radar first. The two boards use a fixed dark radar palette in every theme (the mahjong-tile licence in design.md); everything around them is theme tokens.
- **Icon slot** `games_card_battleship` with a new `game-battleship` glyph. Rules text in `games-instructions.tsx`.
- The game state lives in the browser like every other Arcade game, so the computer's fleet is not hidden from someone reading the page's memory. The screen renders from a masked view regardless.

## 2026-11-20 20:56 — Recipes picture fix, Games Cards/List switch, Journal stat-tile icons and calendar tweaks

**No migration, no new package, no paid service.** One change-set, three bodies of work, committed separately.

**What was checked: only that `household-recipes-view.tsx` typechecks.** No lint, test, library-boundary check or browser run, and none of it has been seen on screen. The Recipes cause was **not reproduced**; the fix addresses the two likeliest suspects. **Treat all of it as untested** and work through the Testing List section.

### A. Household → Recipes: Add picture (`household-recipes-view.tsx`)
- The editor's Picture field is no longer wrapped in the shared `Field` `<label>`: a label around a hidden file input and a button lets the button's click also activate the label, which can open the picker twice or swallow it. It is now a plain `div` with the same heading.
- Editing a recipe that already has a picture now shows that picture in the thumbnail spot (previously only the "—" placeholder). A newly chosen file still previews immediately. `openEditor` keeps the recipe's `updatedAt` as the cache-buster.

### B. Games (`games-arcade-view.tsx`)
- A Cards/List switch on the arcade; List shows one game per row (`max-lg:` stacks stats and Play under the text). The choice is remembered per device in `localStorage`, read after mount.

### C. Journal
- **Statistics tiles** carry icons: four new slots `journal_stat_total_entries`, `journal_stat_locked_entries`, `journal_stat_log_entries`, `journal_stat_recycled_entries` (`src/lib/icons/slots.ts`).
- **Top tags** ranks 20 (`JOURNAL_STATS_TOP_TAGS_LIMIT`) while categories keep their own limit (`stats-tabs.ts`, test updated).
- **Entries list:** the eye (record view) column is off on every tab; the Place column was removed from one table; a locked entry shows a lock before its title.
- **Calendar:** clicking an entry opens it on its own screen instead of a dialog.

## 2026-11-19 11:47 — Journal Calendar: calmer grid, category colour dots, 5 Weeks, Display mode, hover controls, legend, pin/lock marks

**One migration (0172), no new npm package, no paid service.** Apply `migrations/0172_add_color_to_journal_categories.sql` on the NAS (`node --env-file-if-exists=.env migrate.cjs`) and **republish**; without it the Calendar and Categories screens fail with "no such column: color".

**What was checked: nothing, in this session.** No typecheck, lint, library-boundary check, test, migration dry-run or browser run was done, and none of it has been seen on screen. The new tests (`calendar.test.ts`, `tint.test.ts` and the "category colours" block in `journal.test.ts`) were written but **not run**. **Treat all of it as untested** and work through the Testing List section. Riskiest first: the repository change (every category read now selects `color`), the Clips colour picker (moved, not restyled), and Display mode.

### A. Journal Calendar (`journal-calendar-view.tsx`)
- **Calmer look.** Cell borders and row stripes are gone; days are separated by spacing. Day numbers are large and light, and today is a bigger filled circle (36px, 28px on a phone).
- **Dots.** Each title starts with a dot in the colour of the entry's first coloured category (in the entry's own category order), or the theme accent if none has one.
- **5 Weeks.** A new range between Week and Month: the anchor's week plus four more. ‹ › slide one week at a time, and the 1st of each month shows the month's short name in place of "1". URL value `?scope=weeks` (permanent).
- **Display.** A desktop-only **⛶ Display** button puts the grid on `FullscreenStage`: bigger type, up to 5 titles a day, no toolbar, `router.refresh()` every 15 minutes, Esc to leave. Read-only on the stage, because the entry viewer, day panel and photo dialog render outside the fullscreened element.
- **Hover controls (desktop).** The photo button now shows only on hover or focus (or on the open day); a **+** beside it starts a new entry dated to that day. Phones keep the photo button always visible and have no +.
- **Year legend.** "Less ▢▢▢▢▢ More · Busiest day: N entries". The shade level comes from `calendarHeatLevel` in the library, so the squares and the legend share one rule.
- **Markers.** A pushpin before pinned titles and a padlock before locked ones; the year view's tooltips use 📌/🔒.

### B. Category colours (migration 0172)
- `jrn_categories.color TEXT NOT NULL DEFAULT ''` holds a tint **key**, never a hex (design.md → *Tinted surfaces*). Existing categories start uncoloured.
- Set in **Categories → Edit** with a swatch row that saves as soon as you click (`setJournalCategoryColorAction`, guarded by `requireModuleAccess("journal")`), or from the terminal: `journal-taxonomy category --set-color Travel --to ocean` (`--to none` clears).
- **Library:** `setCategoryColor` and `categoryColorMap` in `journal.ts`; `setCategoryColor` on the repository port; `color` on `JournalCategory` (optional); `setCategoryColorSchema`. Tags carry no colour.

### C. Shared palette and `TintPicker`
- The six keys moved from `src/lib/clips/schema.ts` to **`src/lib/shared/tint.ts`**; Clips re-exports them under the old names, so stored clip colours are unchanged.
- Clips' `ClipsColorPicker` became the registered **`TintPicker`** (`src/components/tint-picker.tsx`); the Clips editor and board switched over and the old file is deleted. `components.md` has the entry.

### D. Library and command line
- `calendar.ts`: `weeks` scope, `buildRollingGrid`, `ROLLING_WEEK_COUNT`, `monthLabel` on a day, `color`/`isPinned`/`isLocked` on an entry label, `calendarHeatLevel`, `CALENDAR_CELL_TITLE_LIMIT_DISPLAY`. The week heading now handles a week that crosses a new year.
- CLI: `journal-calendar --scope weeks`, and `journal-taxonomy … --set-color`.
- **Docs:** `modules.md` (Journal → Calendar), `MyHomeBase_feature.md`, `components.md`.

### Not done
Metadata export/import does not carry category colours, merging categories does not carry a colour over, and the Categories list rows do not show the colour (only the Edit dialog does).

## 2026-11-18 21:58 — Games: Word Wizard, a crossword tile game against a bot or pass-and-play

**No migration, no new npm package, no paid service.** A **republish is required**, and it must include the new static file `public/games/word-wizard-words.txt` (1.6 MB).

**What was checked: nothing, in this session.** The game was written this session and no typecheck, lint, test, build or browser run was done for it; none of it has been seen on screen. The three new test files (`game-word-wizard`, `word-wizard-lexicon`, `word-wizard-bot`) were written but **not run**, and neither was `slots.test.ts`, which checks every catalogue game has an icon slot. **Treat all of it as untested** and work through the Testing List section.

A new Arcade card, **Word Wizard** (`word-wizard`): build crossing words from seven letter tiles on a 15×15 board. An original design in the crossword-tile genre, not a copy of any one game: its own bonus-square layout, letter values and tile counts, and a 40-point bonus for playing all seven tiles.

- **Two modes, chosen at the start.** *Against the bot* (Easy / Normal / Hard) or *pass and play* for 2–4 typed names. Pass-and-play hides the next player's tiles behind a "pass the device" screen.
- **Playing.** Tap a tile then a square (drag also works on desktop); tap a placed tile to take it back. While tiles are laid the game shows the words they make and the score, or what is wrong. Play checks every word against the list, so a bad word is refused before it scores and there is no challenge step. Blank tile asks for a letter; Swap (needs 7 tiles in the bag), Pass, Shuffle and Recall are there too.
- **Ending.** Someone uses their last tile with the bag empty, or every player swaps or passes twice in a row. Tiles left on a rack count against their owner; whoever went out gains them.
- **Scores.** Beating the bot puts your final total on the shared board; a loss or a tie records nothing (the Bridge and Mahjong rule). Pass-and-play posts nothing, for Pictionary's reason. No save/resume yet.
- **Library** (`src/lib/games`): `game-word-wizard.ts` (rules and scoring), `word-wizard-lexicon.ts` (the word list as a prefix tree built from text, so the library does no I/O), `word-wizard-bot.ts` (anchor squares, cross-checks and a prefix-tree walk; it scores with the same function a player is scored by); constants and types in `types.ts`; catalogue entry and exports added.
- **Word list:** the public-domain ENABLE list cut to 2–15 letters (168,551 words), served as a static file and fetched once per page load, only when the game is opened.
- **Icon:** slot `games_card_word_wizard` with a new three-tiles glyph (`game-word-wizard`). The slot id is permanent once an upload exists.
- **Docs:** `modules.md` (Games), the Arcade rules text and the in-game Rules panel.
- **Phone:** the board is full width with the rack and buttons below it; squares are about 23px, so the bonus labels are very small. Restyled with `max-lg:` variants only.

## 2026-11-18 21:51 — Journal: one entry form for New and Edit (JournalEntryEditor), page-scroll lock fix, map zoom on Ctrl+wheel

**No migration, no new package.** A **republish is required**.

**What was checked: nothing, in this session.** This work was written in an earlier session and is released here without a typecheck, lint, test, build or browser run; none of it has been seen on screen. The only checks made now were by search: the four `<JournalEntryEditor` call sites exist, and no source file still imports the two deleted forms. **Treat all of it as untested** and work through the Testing List section.

### A. One Journal entry form
`JournalEntryForm` (New) and `JournalEntryEditForm` (Edit) had drifted into two layouts for the same fields. Both are deleted and replaced by **`JournalEntryEditor`** (`journal-entry-editor.tsx`, `mode="new" | "edit"`); mock in `docs/mocks/journal-entry-mock.html`.

- **Three tabs over one state:** **Main** (Date, Time, Title, Categories, Tags, Content, plus the prefill template picker in New), **Location & Weather** (weather buttons and reading, Place name, the locations picker with its map) and **Misc** (Edit: clips and read-only entry details; New: empty).
- **A sticky strip** holds Save and Close (and Clear in New). Close asks before discarding unsaved changes. In New, Lock / Pin / Encrypt are in the header; in Edit only Pin is.
- **Call sites:** the New Entry section, the single-entry screen (`/entries/[id]`), the Review dialog's edit, and the merge flow (`mode="new"`, prefilled with the merge proposal). `entry-screen.tsx` and `page.tsx` changed to match.
- **Docs:** `modules.md` (Journal) and `components.md` (references and two example snippets).

### B. Page scroll could stay locked after closing stacked dialogs
`Modal` and `PhotoViewer` each saved and restored `document.body.style.overflow`. When a dialog and a dialog inside it closed together, the outer cleanup ran first and the inner one then restored "hidden", leaving the page with no scrollbar until a reload (seen on the Journal entry editor). New **`useBodyScrollLock`** (`src/components/body-scroll-lock.ts`) counts holders: scroll turns off for the first and back on only after the last leaves, in any order. Both overlays now use it; `components.md` says new overlays must too.

### C. Location map
The map no longer captures the mouse wheel: a plain wheel scrolls the page, and **Ctrl/⌘ + wheel** (or a trackpad pinch) zooms around the cursor (`ModifierWheelZoom` in `location-map.tsx`). A map in the middle of a long form had made the page feel stuck.

## 2026-11-18 08:05 — Documents: Document Review (duplicate attachments), plus two Journal form tweaks and a gates script

**No migration, no new package.** A **republish is required**. Relies on the content hashes from migration 0163; files uploaded before it must be hashed first (the screen offers this).

**What was checked: nothing, in this session.** No typecheck, lint, test, build or browser run was done for this release, and none of it has been seen on screen. `src/lib/documents/duplicates.test.ts` exists but was not run. **Treat all of it as untested** and work through the Testing List section.

### A. Documents → Document Review
A new eighth section of the Document Library (`review`, icon slot `documents_section_review`, just above Recycled Documents). Its first card, **Check for duplicate attachments**, lists every set of attachments that share their bytes (SHA-256) and nothing else; a file that occurs once never appears. Each copy links to its document, opens on its own, or can be removed from its document (the stored file moves to `_deleted/`, as the editor's own remove does). The card says how many attachments are still un-hashed, because an un-hashed file cannot take part and a silent list would read as "no duplicates".

- **Check these files now** hashes the un-hashed attachments in batches of 50 with a Stop button (`backfillContentHashesAction`); a file missing from the share stays unchecked and is named.
- **Library:** new `duplicates.ts` (`findDuplicateGroups`) and `backfill-hashes.ts` (the backfill, now shared by web and CLI) in `src/lib/documents`; repository gained `listDuplicateAttachments`, `countUnhashedAttachments` and an `afterId` cursor on `listUnhashedAttachments` so a batched run advances past unreadable files.
- **CLI:** new `documents-duplicates`; `documents-backfill-hashes` now calls the shared backfill.
- **Docs:** `modules.md` (Document Library: eight sections, new commands). Phone: copy rows wrap their actions below 1024px with `max-lg:` variants only.

### B. Journal
- **Bulk overwrite:** the *Ignore locked* box moved to the top of the dialog, above the warning and the fields, in its own bordered block.
- **Entry form:** the save bar is now `sticky` rather than in-flow, pinned above the compact section trigger and the music player so it stays visible on a tall form without covering the last field.

### C. Tooling
- New `run_gates.bat`: runs clean-next, typecheck, lint, lib-boundary, unit tests, migration dry-run and the browser smoke in order, stopping at the first failure; `--no-e2e` skips the smoke. Sibling of `full_test.bat`, which keeps going after a failure.

## 2026-11-17 20:25 — Games: Arrow Clearing saves your run (migration 0171)

**One migration (`0171_create_games_saved_runs`), no new package.** A **republish is required**, and **0171 must be applied on the NAS** (`node --env-file-if-exists=.env migrate.cjs`) or the Arrows board fails to save or load with "no such table: gam_saved_runs".

**What was checked: nothing, in this session.** This work was written in an earlier session and was released here without being run, linted, typechecked or seen on screen; no gate was run for it. The older Change History entry lists `games/game-arrows` ×2 among the unit-test failures that predate it, so that folder was already red. **Treat all of it as untested** and work through the Testing List section.

An Arrow Clearing run is now **saved a couple of seconds after each move**, one save per player per tier (`gam_saved_runs`, `UNIQUE (user_id, game_key)`). The next time that tier is opened the board asks **Resume** or **New board**, on any device. The save is deleted when the run is won or lost, and **New board** asks before throwing a run away. A save is the board as dealt plus a move log; restoring replays the moves with the game's own rules, so a damaged or edited row is rejected rather than shown (`arrow-save.ts`, `saved-runs.ts`). Chosen over `localStorage` (one browser only) and `sys_user_preferences` (read in full on every home visit). Details in `migrations/0171_create_games_saved_runs.md`.

- **Web:** `saveArrowRunAction`, `loadArrowRunAction`, `discardArrowRunAction` in `games-actions.ts`; `game-arrows-view.tsx` reworked around them; the Arrows instructions mention it.
- **CLI:** `game-saves` lists saved runs and `game-saves --discard --user N --game KEY` removes one.
- **Docs:** `coding-guide.md` (the `gam_` prefix row) and `modules.md` (Games now has three tables); `table-reference.ts` registers `gam_saved_runs` for the SQL Explorer.

## 2026-11-17 20:17 — Journal: "Ignore locked" in Bulk overwrite

**No migration, no new package.** A **republish is required**.

**What was checked.** `npm run typecheck` passes. `npx vitest run src/lib/journal` passes (64 files, 1,401 tests), including three new tests against a real in-memory SQLite. `check:lib-boundary` passes. The changed files lint clean (full-repo lint still has the 35 older React-compiler errors in files this change didn't touch). **The browser smoke was not run, and none of it has been seen on screen.** The CLI flag and the debug line in the log viewer were not exercised either.

The Bulk overwrite dialog has a new **Ignore locked** checkbox, unticked by default. Ticked, every locked entry in the selection is unlocked, overwritten and locked again; unticked, locked entries are skipped as before. All three steps happen inside the repository's one transaction (`bulkEditEntries` in `repository.ts`), so a failed write rolls the unlock back and an entry can never be left unlocked. Each such entry writes this line to the `bulk-edit` debug log: *entry #N was locked, before overwriting, it's unlocked, updated then locked again.* The result notice adds "N were locked; they were unlocked, updated and locked again."

- **Web: Bulk overwrite only.** Bulk edit has no such box.
- **Library rule:** `ignoreLocked` is refused with any add or remove change (`Ignore locked works only with an overwrite`), so only a replace can reach past the lock.
- **CLI:** `journal-bulk-edit --ignore-locked`, same rule: it works with `--set-*` and `--place`.
- New `bulkEntryEditOptionsSchema` and `relockedIds` on the bulk-edit outcome. New `bulk-edit-repository.test.ts` applies every migration that mentions `jrn_`, so later journal migrations are included automatically.

## 2026-11-17 19:45 — Photo Albums home card, viewer thumbnails, Code Tester, Journal stats card, and four smaller changes

**No migration, no new package.** A **republish is required**. Eight bodies of work from several sessions went out together, committed separately (one commit each, in the order below).

**What was checked.** `npm run typecheck` and `check:lib-boundary` pass. The full unit suite ran from `C:\git\MyHomeBase`: **8,426 of 8,436 pass**; this release fixed two of the failures (below) and the remaining 8 are older, in folders this release didn't touch (`documents/keywords`, `games/game-arrows` ×2, `games/pictionary-import`, `modules/modules`, `expense/auto-import` ×2, `scheduled-refresh/settings`). Lint reports **35 errors, all React-compiler rules in files this release didn't change** (the one in a changed file, `photo-viewer.tsx`, is code already at HEAD); files written for this release lint clean. **The browser smoke was not run** (no `MYHOMEBASE_DB` on this machine), **and none of it has been seen on screen.**

**Heads-up for the terminal:** from VS Code's `c:\git\...` (lower-case drive) every Vitest file fails with "Cannot read properties of undefined (reading 'config')". Run from `C:\git\MyHomeBase` and they pass.

### A. Viewer thumbnails — the photo strip no longer downloads originals
The viewer's strip now loads small thumbnails from `/api/journal/photos/thumb` (the EXIF preview when the file has one, else the original shrunk by `sharp`, else the original as-is), built in memory and never stored. The strip shows the current photo and two each side, with the rest folded into **`+n` tiles** (`strip-window.ts`) that reveal 10 more per click. Load order: main photo first, then the strip nearest-first three at a time, then (desktop only) the next and previous full-size photos. At most three originals are shrunk at once across all requests (`shared/concurrency.ts`). `PhotoViewer` and `PhotoOfTheDay` take an optional `thumbUrl`; Picture Gallery's Albums, Favorites and Magic screens, the Random Photo card and the Journal photo host pass it.

### B. Admin → Code Tester
A new admin section (`/admin/code-tester`, icon slot `admin_section_code_tester`) for timing experiments on the server. First one: resize a photo at several long-edge sizes and report load/read/resize times, using the same renderer as A. Admin only.

### C. Journal home: Interesting Journal Stats card
Top Tags & Categories, Count by Years and Top Words are now **one card with three tabs, each fetched the first time it's opened** (`journal-stats-actions.ts`, `stats-tabs.ts`), so the Journal home no longer tokenizes every entry on every visit. The three old home-widget ids are retired into `interestingStats`; **a reader who had hidden one of the old three gets the combined card back visible.** New slot `journal_card_interesting_stats`.

### D. Journal import: "clear all entries" removed
The import screen's Reset tab (count, then delete every entry) is gone, along with its two actions. The library functions are untouched.

### E. Household → HSA Receipts: "By type"
A third view beside All and By year, grouping by expense type in the editor's order (`groupHsaExpensesByType`); unknown types sort last rather than dropping.

### F. Picture Gallery → Albums: covers drawn as closed books
Spine, page edges, and the album name in the script font on a name plate (`design.md`'s second `--font-script` caller).

### G. Expense dashboard
The uncategorised count now links to just the uncategorised rows instead of the whole Transactions list.

### H. Home screen: Photo Albums card
A new Dashboard Widgets card: pick an album in its header and it cycles that album's photos every 5 seconds, wrapping at the end, in the album's own order, using thumbnails. Each reader's choice is stored as a user preference (`home_album_id`, no migration); a deleted album falls back to the newest. Shown only to people who can open Picture Gallery. No buttons by design; the timer stops while the tab is hidden. New slot `homescreen_card_photo_albums`. Library: `albums/slideshow.ts`, `saveHomeAlbum`. The card's thumbnails are only **160px on the short side**, so expect a soft picture; widening that is a one-line change to `THUMBNAIL_SIZE`. Two tests were corrected on the way: `home-dashboard.test.ts` (the last-card edge case) and `thumbnail.test.ts` (a `FakeStore` default swallowed the "unreadable photo" case, so it never tested it).

---

## 2026-11-17 07:54 — Journal Entries: all four tabs are now the same grid

**No migration, no new package.** A **republish is required**.

**No gate was run to a clean result, and none of it has been seen on screen.** A single
`tsc --noEmit` ran part-way through and came back red with five syntax errors in the new Log
blurb (a `

` written as real newlines by my own patch script). Those were fixed and
`tsc` was **not re-run**. Lint, unit tests, lib-boundary and the browser smoke were offered
and declined. What *is* checked, by grep only: `JournalLogView` and `journal-log-actions.ts`
had no JSX/import call site other than the Log tab, and nothing still imports either.

### A. The Log tab is `EntriesTab`, like the other three

The four tabs were three implementations. Unlocked, Substantial and All Entries were one
`EntriesTab`; **Log** was `JournalLogView`, the old `/modules/journal/log` section moved in
whole, so it drifted: its own columns (a merged *When*, plus *Source* and *Note*, and no
encrypted badge or paperclip), its own grid storage key, a bulk bar **without Lock, Unlock or
Encrypt**, and a row click that opened a read-only `JournalViewer` modal with no way through
to the editor. Log now renders `EntriesTab` with a new `logScope="only"`, so all four share
one column set, one bulk bar (Bulk edit, Bulk overwrite, Lock, Unlock, Encrypt, Merge, Delete),
the Filtering card, Show SQL for admins, the record-view eye, and a row click that opens
`/modules/journal/entries/[id]`. The saved filter now narrows Log too.

### B. One column set, one storage key

`SUBSTANTIAL_COLUMNS` is gone: Substantial lost its **Body Length** column and regains **Place**,
and its record-view eye. Log lost **Source**, **Note** and **When** (Date and Time again). All
tabs, and Search Results, use the one `myhomebase:journal-entries-grid` key, so a width or a
hidden column set on one holds on all. **Log's saved column layout resets once** (its old key,
`journal-log-grid`, is abandoned).

### C. Server side

`BulkRefreshScope`'s `log` arm gains a `filter`, and `refresh()` in `journal-bulk-actions.ts`
now sends Log through the same `findEntries(withLockedCondition(withLogCondition(...)))` path
as the rest, instead of `listLogEntries`. `journal-entries-panel.tsx` reads Log's first page the
same way, adds `initialLogSql`, and includes Log rows in the `clipCounts` read. The category/tag
icon maps it used to pass for the Log viewer modal are removed.

### D. Deleted

`journal-log-view.tsx` and `journal-log-actions.ts` (`deleteLogEntriesAction`,
`loadLogEntriesAction` — the latter already had no caller). Log's "Delete checked" is now the
shared Delete, with the locked-rows caveat in its confirm.

### E. Docs

`components.md` (DataGrid call sites, BusyOverlay call site) and `modules.md` (Entries is four
tabs, all one component; a new tab means a new scope, not a second component).

## 2026-11-16 19:10 — Account management from the command line, and a file-count pill in Documents

**No migration, no new package.** A **republish is required** for the Documents change; the
account scripts are developer tools and never ship to the NAS.

**No gates were run** — not for the change and not for this release step. Typecheck, lint and
the browser smoke were offered and declined. **None of it has been seen on screen.** The CLI
work arrived uncommitted from an earlier session with no record that it was ever executed, so
`set-password` has never been proven to run end to end. What *is* verified is that
`setUserPassword` exists and is exported (`src/lib/user/user.ts:177`) and that the command is
registered in the dispatch table — both read from the source, not exercised.

### A. `set-password` — reset a password without the admin screen

New CLI command, the 65th in `CLI_registry.md`. Looks the account up by username, so no id is
needed, and there is no old-password check: this is an admin-side reset, not a self-service
change. Calls `setUserPassword(user.id, input, deps.userRepo)` — the same library function
Admin → User Management calls, so neither validation nor hashing is duplicated. Exits 2 when
the username doesn't exist, 1 on a validation failure. `src/cli/set-password.ts`, registered in
`src/cli/index.ts`.

### B. `create_user.bat` and `update_password.bat` — the two cases the admin screen can't cover

A freshly migrated development database with no account in it yet, and a dev password you've
forgotten and so can't sign in to change. Both prompt interactively, read the password without
echoing it (PowerShell `Read-Host -AsSecureString`, falling back to a visible prompt if that
isn't available), and refuse anything under 8 characters before the CLI is invoked.
`update_password.bat` asks twice and compares the two, because a typo in a field you can't see
would otherwise lock the account out.

**Which database they write to is the thing to get right.** Both load an env file from the repo
root — `.env.dev` by default, or whichever file you name as the first argument — and print the
resolved `MYHOMEBASE_DB` before prompting for anything. With it unset they fall back to
`.\data\myhomebase.db`, the stale local copy. Neither can be run against the NAS: a publish
ships `migrate.cjs` and three bundles, not the CLI, and writing to a WAL-mode database over SMB
while the server holds it open invites exactly the corruption the backup rules exist to prevent.
Documented in `ADMIN_MANUAL.md` → *Managing user accounts*.

### C. `START_DEV.bat` takes an env file

Second optional argument, `.env.dev` by default. Its `KEY=VALUE` lines (`#` starts a comment)
are exported into the process before npm starts, so a real environment variable beats any
`.env`/`.env.local` Next.js would load itself. This is what lets the two account scripts above
write to the same database the dev server reads.

### D. Documents → Home: the file count is a pill

The Files column rendered `3 · 1.2 MB` as one run of plain ink text. The count is now a tinted
pill — `bg-brass-soft` / `text-brass-dark`, design.md's `brassSoft` chip role, the same
treatment `DataGrid`'s own record-count badge already wears — with the total size muted beside
it, so the figure reads at a glance down the column instead of competing with its own units.
`tabular-nums` keeps the digits aligned. Zero attachments keeps the plain em dash: a pill
reading "0" would draw the eye to exactly the rows that have nothing in them. Narrow screens
reuse the same `render` through `DataGridCompact`, and the wrapper wraps rather than overflowing
the card. `documents-main-view.tsx` only — no new component, no new token, nothing for
`components.md` to record.

### E. `.env.example`: `RENTCAST_API_KEY` removed

The property-lookup / watch-list feature it fed is gone — `grep -ri rentcast src/` returns
nothing. The key was documenting a third-party signup step for an API the app no longer calls.

## 2026-11-16 09:07 — Expenses around a date: Expense `?date=` landing, and `$` buttons in the Journal

**No migration, no new package.** A **republish is required**.

**Gates run, partially.** `typecheck` passed. `lint` reports 35 errors, all in files this change does not touch
(React-compiler rules in `collapsible-card`, `nav-tree`, `personal-toolbar`, etc.); the files changed here are lint-clean.
`check:lib-boundary` passed. **The Vitest suite could not run at all in this environment** — every test file, including
untouched ones, fails at import with `Cannot read properties of undefined (reading 'config')` (vitest 5.0.1 / vite 8.3.4 /
node 24). So the new tests (`expenses-on-date.test.ts`, the `shiftIsoDate` cases) **have never been executed**. The browser
smoke was not run. **None of it has been seen on screen.**

### A. Expense > Transactions: `?date=` opens a day dialog over the list

`/modules/expense/transactions?date=2026-11-16` opens `DayExpensesDialog` over the Transactions screen: every card,
a ±1 day window by default (`?days=` widens it, clamped 0–31), one row per transaction with its own date, a total, and a
note that refunds count down. Closing it strips `?date=`/`?days=` with `router.replace` and keeps `?groupBy=`/`?group=`.
A date the library refuses shows an error line in the dialog rather than a 500. `expenseDateHref(date, days?)` in
`expense-sections.ts` is the one place other modules build this URL.

### B. Journal: `$` button on the entry viewer and on the calendar's open-day panel

Both open the same dialog **in place** (the reader stays in the Journal) through a new `expensesOnDateAction`, which
authorises with `requireModuleAccess("expense")` and filters by date in SQL. The button is hidden for a reader without the
Expense module. Entry viewer: new `onOpenExpenses` prop on `JournalViewer`, right of the calendar shoe. Calendar: icon
button beside **New entry** / **Close**. The dialog's footer has **Open in Expense**.

### C. Library and icons

- `src/lib/expense/expenses-on-date.ts` (+ test): `resolveExpenseDateWindow`, `transactionsInDateWindow`,
  `buildExpensesOnDateView` — pure.
- `src/lib/shared/date.ts`: `shiftIsoDate` (calendar arithmetic via `setDate`, DST-safe) with tests.
- New `money` tree-icon concept (hand-drawn `$` in a coin; themed sets fall back to it) and two slots,
  `journal_entry_expenses` and `journal_calendar_day_expenses`. Slot ids are permanent once uploads exist.
- Shared component `DayExpensesDialog` registered in `components.md`; route-local wrapper `journal-day-expenses.tsx`.

## 2026-11-13 20:47 — Journal: Calendar popover and header polish, Statistics "Locked" tile fix

**No migration, no new package.** A **republish is required** (three TSX files).

**No gates were run** — not for the change and not for this release step. The auto-mode classifier denied
`npm run typecheck` and `npx tsc --noEmit`, and nothing was retried. **None of it has been seen on screen.**
Each change was traced through the source (tab keys, lock scopes, filter aliases, call sites), not exercised.

### A. Journal > Calendar: "Jump to a date" popover no longer truncated

The panel was anchored `absolute right-0`, but its button sits at the *left* end of the toolbar beside "Today", so
the 288px box grew leftwards off the screen edge. Now `left-0`. Compact keeps its fixed full-width panel, now with
explicit `max-lg:left-3 max-lg:right-3` (the old `inset-x-3` + `right-auto` pair only existed to cancel `right-0`).
`journal-calendar-view.tsx`.

### B. Journal > Calendar: weekday header (SUN, MON, ...) casts a drop shadow

The strip takes `.nav-raised-top` (design.md's registered class for a top-pinned bar) plus `relative z-10`, which is
what lets the cast show over the day cells that paint after it. No new shadow style. `journal-calendar-view.tsx`.

### C. Journal > Calendar: heading row removed

The shared title + description + divider is no longer drawn on the Calendar section; the toolbar already shows the
period and entry count. Gated by `hidesHeading` in `journal-section.tsx`, and the body drops its `mt-6` with it.
`JOURNAL_SECTION_INFO.calendar` is untouched because the nav tree, compact bar and breadcrumb read it.

### D. Journal > Home screen: "Total Locked Entries" tile now lists the locked entries

The tile linked to `?filter=locked = yes` with no tab, so it opened Unlocked Entries, whose server-side lock scope
is "unlocked" — the filter and the tab contradicted each other and matched nothing. Added `tab=main` (All Entries).
`journal-view.tsx`.

**Known and not changed:** the "Pinned" link in the same file has the same shape (`?filter=pinned = yes`, no tab), so
an entry that is both pinned and locked is missing from its list.

## 2026-11-13 11:30 — Toast notifications; Glass theme; lazy-loaded charts; route loading skeletons

**One migration: 0170 (Glass theme seed, data only).** **New package: `sonner`.** A **republish is required**.
Release commit order: toasts, Glass theme, charts, loading skeletons, a one-line escape fix, then these notes.

**No gates were run for the release itself** (this release step runs none). The toast work was built and
linted once on request: `npm run build` succeeded; full-repo lint reported the same pre-existing errors with
and without it, and the files touched had 0 errors. **None of it has been seen on screen.** The Glass theme,
chart renames and loading files predate this session and carry no verification.

### A. Toast notifications (Sonner)

Saves, deletes and failures now pop a brief toast instead of passing silently. Existing inline errors and
`BusyOverlay` are untouched; toasts are added alongside.

- `toast-provider.tsx` (new) mounted in `layout.tsx`; styled with theme tokens, bottom-right, lifted by
  `--section-trigger-height` + `--music-player-height` (CSS `calc()` offset; not confirmed to render on screen).
- `toast-notify.ts` (new): `notifyResult`, `notifySuccess`, `notifyWarning`, `notifyError`. Success 3 s, warning/error 5 s.
- Wired into the Attendance, Documents, Exam, Gallery albums/favourites/magic and Journal metadata-transfer views.
  No `useServerAction` hook (call sites too varied). Admin screens, CSV/SQLite browsers, the music player and
  polling fetches were skipped. `photo-viewer` was not inspected.
- `npm install sonner` needed `--legacy-peer-deps` (existing vitest/`@types/node` peer conflict); this also
  rewrote part of `package-lock.json`.

### B. Glass theme (migration 0170)

A ninth built-in theme, id `glass` (the id is load-bearing: `layout.tsx` sets it as `data-color-theme` and
`globals.css` scopes the blur/orb styling on it). The row holds opaque fallback tokens; translucent surfaces live
in CSS. Files: `migrations/0170_seed_glass_theme.sql/.md`, `themes.ts`, `color-themes.test.ts`, `globals.css`, `layout.tsx`.
Needs 0170 applied on the NAS.

### C. Charts load lazily

`chart-{bar,line,pie,xy,candle}.tsx` are now thin `next/dynamic` wrappers over `chart-*-chart.tsx`, so Recharts
is fetched only when a chart first renders. Import the wrapper, never the `-chart` file (`components.md` updated).

### D. Route loading skeletons

New `loading.tsx` at `src/app`, `(protected)` and `(protected)/admin`, plus `.skeleton`/`.loading-spinner` CSS.

### E. Escape fix

`documents-instructions.tsx`: `last year's` -> `last year&apos;s` (react/no-unescaped-entities).

## 2026-11-11 12:35 — Journal Time field blank by default; NAS publish works through the proxy; small-icu date fix

**No migrations.** No tables added or altered. A **republish is required**; no new package.

**No gates were run this session.** Typecheck, lint, the unit suite and the build were not invoked.
Min runs the gates and tests the UI. None of this has been seen on screen.

### A. Journal: the Time field starts blank

On New Journal the Time field used to be stamped with the current time on every entry. It now starts
**blank**, and **double-clicking the field sets the current time**. A blank time is a legitimate value
(entries are allowed to have none), so nothing in lib or the schema changed.

- `journal-entry-form.tsx`: `seededForm` no longer stamps the time, the mount effect stamps only the
  date, and the Time input has an `onDoubleClick` plus a visible "Optional. Double-click to set the
  current time." hint (the gesture is otherwise undiscoverable).
- **Clear** now also leaves the time blank for the next entry.
- **Side effect:** prefill templates only fill blank fields, so a template's time (fixed or "current
  time") now applies, where it could never apply while the field was pre-filled.
- Clones and the Merge dialog are unchanged: seeded values still win.
- Not confirmed: that `onDoubleClick` fires on `<input type="time">` in a real browser.

### B. NAS publish: downloads go through the proxy

`npm run publish:nas` died after the build with `TypeError: fetch failed ... read ECONNRESET` on the
better-sqlite3 arm64 download. Cause: `https_proxy` is set on this machine and Node's `fetch` ignores it
(curl and npm do not), so it took a route the network resets. Setting `NODE_USE_ENV_PROXY` from inside
the script is too late (measured: still ECONNRESET), so:

- `scripts/publish-nas.mjs` re-runs itself once with `NODE_USE_ENV_PROXY=1` when a proxy is set
  (Node 24+); on older Node it warns instead.
- New `download()` helper for all three downloads (better-sqlite3, sharp + libvips, @napi-rs/canvas):
  four attempts with 2/4/8 s backoff on resets, timeouts, 5xx and 429; a 404/403 returns immediately.
  Bodies are cached in `node_modules/.cache/mhb-nas-downloads/` (`NAS_REDOWNLOAD=1` bypasses).
- `INSTRUCTION_SETUP_SYNOLOGY.md`: new troubleshooting entry.
- The four arm64 packages were pre-fetched into that cache; the better-sqlite3 binary was checked to be
  a real AArch64 ELF. The publish itself has not been re-run.

### C. Date helpers no longer depend on the en-CA locale (carried over from an earlier session)

Synology's Node is a small-icu build with only `en-US` data, so `Intl.DateTimeFormat("en-CA")` silently
fell back to en-US and `todayIsoInZone` returned "11/11/2026" instead of "2026-11-11".

- `src/lib/shared/date.ts`: `todayIsoInZone` assembles the date from `formatToParts` instead.
- `src/lib/shared/utc-display.ts`: `describeLocalInstant` now uses `todayIsoInZone` instead of
  `toLocaleDateString("en-CA")`, which made the date label appear on every stamp.
- `date.test.ts`: new cases that simulate an en-US-only runtime.
- This was uncommitted when this session began; it was not written or verified here.

---

## 2026-11-11 11:12 — Journal: Merge bulk action on every entry grid; NAS build no longer zips

**No migrations.** No tables added or altered. A **republish is required**; no new package.

**No gates were run this session.** Typecheck, lint, the unit suite and the build were not invoked.
Min runs the gates and tests the UI. None of this has been seen on screen.

### A. Journal Entries: Merge bulk action

The Review Data screen's "Merge checked" (draft one new entry from several, edit it, save, then offer
to delete the originals) is now also a **Merge** button in the bulk actions of the Entries grids: the
Unlocked, Substantial and All Entries tabs, the Search Results tab and the Log tab.

- The button needs two or more ticked rows. Nothing is written until the draft is saved; the originals
  are only moved to the recycle bin if you then choose to.
- **Locked entries are left out and counted** (the dialog says how many), because deleting the originals
  would otherwise bin a locked row. **Encrypted entries** make the merge refuse with the existing
  "remove encryption first" message.
- The merge dialogs are one shared component (`journal-merge-flow.tsx`) with a `useJournalMerge` hook
  holding the flow; each grid supplies how it redraws its rows. Review Data uses the same dialogs but
  keeps its own flow.
- `buildJournalMergeDraftAction` moved from `journal-review-actions.ts` to the shared
  `journal-bulk-actions.ts`, and now skips locked entries. A new `refreshJournalEntriesAction` re-reads a
  grid after the merge saves. New lib helper `splitMergeSources` (with tests) separates the locked ones.
- `JournalEntriesPanel` now also reads the entry-form options (preferences, textures, prefill templates)
  for the merge form.

### B. NAS build script no longer zips

`REBUILD_FOR_NAS.bat` stops after building into `dist-nas\` (no `NAS_DIST.zip`), and `EXTRACT_TO_NAS.bat`
is removed. `ADMIN_MANUAL.md` no longer describes the zip or the different-machine deploy.

## 2026-11-11 12:34 — Journal bulk edit/overwrite: debug logging via system log

**No migrations.** No tables added or altered.

**No gates were run this session.** Typecheck, lint, the unit suite and the build were not invoked.
Min runs the gates and tests the UI.

### A. Journal Entries: debug logging for bulk edit and bulk overwrite

Added debug logging to `bulkEditJournalEntriesAction` (the server action shared by both Bulk Edit and
Bulk Overwrite). When **DEBUG messages** is enabled in Admin → Application Configuration → System Log,
three log lines are written to the system log per bulk action:

1. **Before write** — the entry ids and each changed field with its mode and values (categories, tags,
   placeName, locations).
2. **After write** — updated count, skipped-locked count, and missing count.
3. **After refresh** — how many entries the server re-read, with the first three entries' ids and
   categories as a spot check.

This is diagnostic scaffolding to identify a reported bug where bulk overwrite appears to succeed
(dialog closes, success message shown) but entries are not visibly updated in the grid.

## 2026-11-09 21:10 — Journal search navigates to Entries; Search Results tab with full bulk actions

**No migrations.** Nothing in this release adds or alters a table. A **republish is required** for the
code; there is nothing to apply on the NAS and no new package.

**No gates were run this session.** Typecheck, lint, the unit suite and the build were not invoked.
Min runs the gates and tests the UI.

### A. Journal: home screen search navigates to the Entries section

Previously the search button on the Journal home screen ran a query inline and showed results in a
minimal 3-column grid with no checkboxes, no bulk actions and no column controls — a visually different
experience from every other entry list in the module.

The search button now reveals an input as before, but submitting navigates to
`/modules/journal/entries?search=<term>` instead of querying in place. All result rendering moved
into the Entries section.

### B. Journal Entries: new "Search Results" tab with identical DataGrid to Unlocked Entries

The Entries section gains a **Search Results** tab that appears first in the strip whenever a
`?search=` query is present. The tab uses exactly the same DataGrid configuration as Unlocked
Entries: same columns (Date, Time, Title with clip badge and encrypted placeholder, Categories, Tags,
Place), `enableSelection`, all six bulk actions (Bulk edit, Bulk overwrite, Lock, Unlock, Encrypt,
Delete), `enableRecordView`, `storageKey`, `enableExport`, and `compactLayout="record"` for phones.

The search input at the top of the tab lets the reader re-query without navigating away. After any
bulk action the grid re-runs the search so the results stay current.

The search limit was raised from 50 to 500 to match the other tabs.

All four existing tabs (Unlocked Entries, Substantial Entries, All Entries, Log) are unchanged.

### C. `copy_change_history.bat` — standalone doc-copy script

New batch file copies `CHANGE_HISTORY.md` and `MyHomeBase_feature.md` to the NAS independently of a
full `/release` session. The target path is a parameter at the top of the file. Steps 1 and 4 of the
`/release` command are now commented out — the backup and the doc copy are run separately.

---

## 2026-11-01 22:07 — Document Library hover actions, About → Code tab, Music columns, Games tiles

**No migrations.** Nothing in this release adds or alters a table. A **republish is required** for the
code; there is nothing to apply on the NAS and no new package.

**No gates were run this session.** Typecheck, lint, the unit suite and the build were not invoked by the
assistant. A and B were written this session and Min reported each one tested on screen; **the Vitest file
added in B has never been executed.** **C was written in earlier sessions and was read from its diff for
this entry — it is unverified on screen**, as is `parseLibraryColumns`' new test block. `Testing_List.md`
carries items for all of it.

### A. Documents: Home screen row actions are a hover bar

- **The four buttons are now icon-only** — Show files (folder and sheet), Download all (stack with a down
  arrow), Edit (pen) and Delete (✕) — in a bar that floats over the hovered row, docked at the right edge of
  the **Title** cell. Each carries a hint naming the document ("Edit “Lease 2024”"), which is also its
  accessible name.
- **The last column is gone.** The old column of four labelled buttons was dead weight on every row the
  pointer wasn't on, and the first thing to wrap on a phone.
- **All four show on every row.** Show files and Download all **disable** at zero files (the hint says
  "No files on …") rather than disappearing, so the bar stays the same width row to row.
- **Keyboard and touch.** Tabbing into a row reveals the bar. On a device that can't hover
  (`@media (hover: none)`) it is always visible. Below 1024px it stops floating and sits on its own line
  under the title, so it never covers the title it belongs to.
- **The OCR / Re-read button stays beside the title**, as before — it carries a busy state and a label that
  changes, which an icon in the bar could not show.
- **The record view stays free of controls.** `DataGridColumn` gained an optional **`renderRecord`**: the
  record modal uses it in place of `render`, so the title prints there without Edit and Delete.
  `excludeFromRecordView` drops a whole column; this is for one that carries content *and* a control.
- **New reusable `RowActionBar`** (`src/components/row-action-bar.tsx`) and four hand-drawn glyphs in
  `document-action-icons.tsx`. No icon slots: `coding-guide.md` keeps row actions hand-drawn. It is not a
  shell floating component — nothing to register in `FLOATING_COMPONENTS`.

### B. Admin → About: a Code tab

- **A new Code tab**, directly after Features, with a **Components** card (open by default) listing every
  registered reusable component: name, a **Client** badge where it is a client component, what it is for,
  and its source path. Today that is **97**.
- **The source is `components.md`'s Index table**, parsed on the server — not a scan of `src/components/`,
  which would give filenames without purposes. The card says so: page-local one-offs are deliberately
  unregistered and so are not listed.
- **Two empty states:** `components.md` missing, and present with no `## Index` table.
- **New `src/lib/component-list/`**, laid out like `feature-list` — `getComponentList`, a file repository
  wired as `deps.componentListRepo`, and a colocated Vitest file (8 cases: rows, stopping at the next
  heading, link/code stripping, escaped pipes, a malformed row, missing file, no table, the repository).
- **Docs:** the `RowActionBar` row that was missing from the Index table is added, and `renderRecord` is in
  the `DataGrid` column table.

### C. Earlier-session work shipped in the same tree (unverified on screen)

- **Music → Library: a Columns 1 / 2 / 3 switch** deals a track list into columns. It shows only where a track
  list is on screen (All Songs, Most Played, Playlists, or a picked group), rides in the URL as `?cols=`
  (1 is the default and stays out of it), and three columns fall back to two below 1024px.
  `parseLibraryColumns` reads the parameter and treats anything outside 1–3, or not a whole number, as one.
- **`ViewModeSwitch` gained `compact="segments"`**, which keeps the segmented row on a phone instead of
  swapping to a dropdown; the default is unchanged.
- **Music → Scan Music:** a subtle "Starting scan…" overlay covers only the hand-off to the server, then gives
  way to the progress panel.
- **Games: arcade cards are square tiles** — three across on a desktop, four on a wide screen, two on a phone
  (it was one) — with the description clipped rather than pushing Play out of the tile.
- **Documents → Keywords:** the ✕ that stops a word being ranked moves from its own column to beside the word,
  and no longer also selects the word.

## 2026-11-01 — Document Library Keywords, System Messages tabs, market-day refresh

**No migrations.** Nothing in this release adds or alters a table; every new setting is a
`sys_module_settings` row. A **republish is required** for the code, but there is nothing to apply
on the NAS and no new native package.

**No gates were run this session.** Typecheck, lint, the unit suite and the build were not
invoked by the assistant, and nothing was loaded in a browser. The Keywords section (A) was written
this session and Min reported it tested after each of its two builds. **B and C were written in earlier
sessions and were read from their diffs for this entry — they are unverified on screen.**
`Testing_List.md` carries items for all three.

### A. Documents: Keywords section

- **A new Keywords section** (`/modules/documents/keywords`) ranks the words the library contains — across every
  document's **title, description and extracted file text** — and clicking a word lists the documents that
  contain it. The default sort is **how many documents** use the word ("appears in 7 documents"), with total
  **uses** beside it, because 40 uses across 2 documents is a letterhead and 40 across 38 is a subject.
- **A filter box** narrows the ranked list as you type (client-side, no round trip). The selected word rides in the
  URL as `?keyword=`, so it survives a refresh and can be linked.
- **An ignored-words list**, like the Journal's: the ✕ beside a keyword stops it being ranked, and an **Ignored
  words (n)** strip above the list brings it back. Stored as one `ignored_keywords` module-setting row. It affects
  the ranking **only** — searching still finds an ignored word.
- **Computed on read, no table.** The ranking tokenizes every cached extraction (`doc_attachment_text`) rather than
  reading FTS5's vocabulary table: titles are not in the FTS index, and its raw vocabulary is `the`/`and`/`for`.
  The scan is capped at 5,000 files and the screen says so when the cap bites.
- **Shared tokenizer.** The stopword list, the three-letter floor and the comma-list parsing moved out of
  `journal/word-stats.ts` into `src/lib/shared/word-tokens.ts`; the Journal re-exports them, so its callers are unchanged.
- New icon slot `documents_section_keywords` (permanent once an icon is uploaded for it). The Documents section list
  is now seven, kept flat.

### B. Administration: System Messages (written earlier, read from the diff)

- **Security, System Log and Message Queue are now three tabs of one screen**, Administration → System Messages
  (`/admin/system-messages?tab=security|system-log|messages`), replacing three sibling nav entries.
- **The old routes redirect** into the matching tab, and the three old menu-item ids (`admin_section_security`,
  `_system_log`, `_messages`) are kept as aliases in `menu-item-source.ts`, so a personal toolbar row saved against one
  still resolves. In-app links (the bad-login alert, Background Tasks) were repointed at the tab URLs.
- New slots `admin_section_system_messages` and one per tab; `slots.ts`, `admin-tree-module.test.ts`,
  `menu-item-source.test.ts` and `e2e/smoke.spec.ts` were updated to match.

### C. Stock auto-refresh: market days only (written earlier, read from the diff)

- **A "Only run on US market days" checkbox** in Administration → Background Tasks makes the scheduled price refresh
  skip weekends and exchange holidays. **On by default** — only an explicit `false` turns it off — so an existing install
  needs no backfill. **Run now ignores it**, and the CLI's `run-scheduled-refresh` honours it unless `--force`.
- **Holidays are computed, not listed** (`src/lib/market-calendar`): each NYSE closure follows a rule (an nth weekday,
  a fixed date rolled off the weekend, Good Friday), so the calendar stays correct in future years without an edit.
  Early-close days are deliberately not modelled.
- **"Is today a market day" is answered in New York's calendar**, not the server's (`todayIsoInZone` in
  `shared/date.ts`), so a NAS on another timezone cannot disagree around midnight. The Active Tasks card rolls its
  next-run time forward past a closed day.

### Housekeeping

- `menu_items.md` **rebuilt from the live registries**: it had drifted to 10 modules / 53 section nodes while the code
  carried 12 / 80, missing Clips and the whole Document Library. It now also records each section's default icon.
- `components.md` states that `DataGridColumn.render` is **required** on every column and that `Button`'s `variant` is
  a closed set of three (no `ghost`).
- `modules.md` documents the Keywords decisions and the revisited nesting threshold.

## 2026-10-31 — Document Library text search and OCR, prefill templates, System Log, Pictionary word controls

**Five migrations: 0165, 0166, 0167, 0168, 0169.** All additive. Apply them on the NAS before
opening the affected screens:

- **0165** creates `doc_attachment_text` and the `doc_text_fts` FTS5 index (plus three triggers) behind
  searching *inside* filed documents.
- **0166** adds `doc_attachment_text.ocr_attempted` and backfills it, so the background job never
  re-OCRs a scan it has already failed to read.
- **0167** creates `sys_system_log`, the new System Log table.
- **0168** seeds `system_log_debug`, `system_log_operational` (both `false`) and
  `system_log_max_rows` (`5000`) in `sys_app_settings`.
- **0169** creates `doc_prefill_templates` for the Document Library's prefill templates.

**Deployment change to know about:** OCR needs three native/WASM packages and an English language
model on the NAS. `scripts/publish-nas.mjs` now ships the `linux-arm64-gnu` `@napi-rs/canvas`,
the whole of `tesseract.js-core` (~44 MB, which the bundler cannot trace) and `tessdata/eng.traineddata`
(~5 MB). A **republish is required** — copying only the markdown is not enough. Each step warns rather
than aborts, so read the publish output for `!` lines. `MYHOMEBASE_TESSDATA` must point at the
shipped `tessdata` folder, or the NAS tries to download the model on first OCR.

**No gates were run this session.** Typecheck, lint, the unit suite and the build were not
invoked, and nothing was loaded in a browser. Everything below is **unverified on screen** —
`Testing_List.md` carries items for each part. Most of this work was written in earlier sessions
and was read for this entry, not re-checked.

### Documents: search inside files (migrations 0165, 0166)

- **Text is recovered once per attachment and cached**, then indexed with SQLite FTS5. Two paths,
  cheap one first: an embedded PDF text layer (`unpdf`, ~170 ms, exact) and, only when a page
  comes back empty, **OCR** (`tesseract.js` at 300 DPI, ~3.7 s a page on the dev box). A scan
  OCR could not read is remembered and not retried until the file's bytes change.
- **An OCR / Re-read button beside each document's title** runs the expensive path for one
  document and opens a dialog with the recovered text, whether each file came from its text
  layer or OCR, and what it cost. A "Searchable" / "OCR" chip shows which documents are indexed.
- **A "Search inside files" toggle** on the Documents filter row makes the search box also
  consult the index (`?contents=1`). It never triggers an extraction — only reads what exists.
- **Document text indexing** is a new scheduled job in Admin → Background Tasks. **Off by
  default**; every 6 hours, up to 25 files a pass, with an optional "Read scans with OCR"
  switch. Settings are edited on the card, and **Run now** works whether or not it is armed.
- **`documents-index-text` CLI** fills the index and searches it (`--search`), with `--ocr`,
  `--limit`, `--dry-run` and `--scheduled`. Run it locally against the NAS database to keep the
  ~320 MB an OCR worker needs off a 2 GB NAS.
- `next.config.ts` lists `@napi-rs/canvas`, `tesseract.js` and `unpdf` as
  `serverExternalPackages` — a lazy `await import()` does not hide them from Turbopack, and
  without the entry the **build** fails. `.gitignore` guards against a stray `eng.traineddata`
  (tesseract caches it in the working directory); the deliberate copy is `tessdata/`.

### Documents: Prefill Templates (migration 0169)

- **A sixth section, Prefill Templates**, brings the Journal's templates to the Document
  Library: a named set of Title / Description / Categories / Tags that a new document can start
  from. The New Document form gains a picker; applying a template **fills only blank fields**,
  so the wrong pick cannot lose work. Templates can be disabled to hide them from the picker
  without deleting them. Edit is deliberately not offered a picker.
- Categories and tags in a template are picked with the shared `TokenPicker` and stored as
  comma-separated text; the CLI splits on commas only, so "Car insurance" stays one category.
- **`documents-templates` CLI** — `list`, `show`, `apply`, `set`, `enable`, `disable`, `delete`.
- New icon slot for the section (`templates`, glyph `copy`). The New / Edit document screen
  drops its hand-rolled `TaxonomyPicker` for `TokenPicker`.

### Admin: System Log (migrations 0167, 0168)

- **A new Administration → System Log screen** between Background Tasks and Message Queue,
  showing `sys_system_log`: timestamp, kind, source, message and detail, newest first, filterable.
- **Two independent switches, both off by default**, under Configuration → Application
  Configuration: **DEBUG** and **OPERATIONAL**, plus a row cap (5,000) the repository enforces on
  insert. They take effect within about five seconds, with no restart.
- **Every scheduled job's trigger and finish is logged OPERATIONAL** by one decorator,
  `withSystemLog`, wrapped around the run repository in `wiring.ts` — no per-runner changes.
- A line costs nothing when its switch is off (the message may be a thunk) and a logging call
  never throws. A third channel beside `sys_messages` and `sys_scheduled_run_history`; it never
  reaches the bell.
- **`system-log` CLI** — `tail`, `find`, `status`, `clear`, printing oldest-first. There is
  deliberately no `write` command and nothing that turns the switches on.
- Background Tasks learns the new job (`isJobArmed` / active tasks) so it doesn't read "Not Armed".

### Games: Pictionary word controls

- **The drawer can hide the word.** "Start guessing" blanks the prompt before the screen is turned
  round; "Peek at the word" brings it back. View state only — the library has no opinion on it.
- **"New word"** swaps the prompt for another and **keeps the turn and the clock** (`swapWord`;
  the rejected word is used up for the session). Allowed from the hand-over screen too.
- The old hand-over "Skip this word" is renamed **"Skip the turn"**, which is what it always did.
  The in-game instructions describe all three.

### Data grid

- **`searchValue` on a column** feeds extra text to the grid's search box only — never to sort,
  per-column filter, CSV or totals — so a title cell that also shows a description is found by
  either. Both the full and the compact grid honour it.

### Not verified

Nothing was run: no typecheck, lint, tests, build, or browser. The FTS triggers, the backfill and
the tesseract/canvas shipping steps in particular were not exercised against the NAS. Migrations
were **not** applied from this session.

## 2026-10-30 — Pictionary, Document Library tree/bulk/recycle bin, student record, expense stats exclusions

**Three migrations: 0162, 0163, 0164.** All additive. Apply them on the NAS before opening the
affected screens:

- **0162** seeds `backup_document_root` (`none`) in `sys_app_settings`.
- **0163** adds `doc_attachments.content_hash` (+ a partial index) and four `doc_recycled_*`
  tables behind the Documents bin. Without it, filing an attachment or deleting a document fails.
- **0164** creates `gam_pictionary_words`, the custom Pictionary word bank.

**Behaviour change to know about:** the Data backup now **refuses to run until a Document Library
backup folder is set** (0162's seed is `none`). An install whose backup worked yesterday reports
"No document backup folder is set." until an admin chooses one on Backup Data.

**No gates were run this session.** Typecheck, lint, the unit suite and the build were not
invoked, and nothing was loaded in a browser. Everything below is **unverified on screen** —
`Testing_List.md` carries items for each part. Most of this work was written in earlier sessions
and was read for this entry, not re-checked.

### Games: Pictionary (migration 0164)

- **A new pass-and-play game**, the arcade's eleventh. Several people share one device under
  **typed names** (no accounts needed), take turns drawing a word on a canvas while the others
  guess, and a summary screen shows standings. **Nothing is saved to `gam_scores`** — that table
  names a player by account, and a typed name has nowhere to live there. Rules are pure functions
  in `src/lib/games/game-pictionary.ts`; the drawing is view state and is never stored.
- **Custom word bank.** Games → Configuration imports words from a pasted list or a text/CSV
  file (one per line or comma-separated, with an optional per-row tier). Words are unique per tier
  ignoring case, so re-importing a file is a no-op. A session can draw from built-in + custom,
  built-in only, or custom only. The built-in 120-word bank stays in code.
- **`pictionary-words` CLI** lists, adds (`--add … --user <id>`) and clears custom words, and can
  print the built-in bank.
- New icon slot `games_card_pictionary`.

### Games: Arrow Clearing boards

- Arrows can now be up to **36 cells long** (was 12). The generator first lays short "seed" arrows
  until a tier-set share of the board is full, then draws the tier's long pieces with a **hug**
  bias so their tails curl around the seeded ones — denser, more tangled boards. Tuned per
  difficulty tier in `ARROW_DIFFICULTY_SETUP`.

### Document Library: tree, bulk edit, recycle bin, duplicate detection (migration 0163)

- **Document Tree** section: browse by category, narrow by tag, read a document beside the list.
  Built from the same summaries as the grid so the counts cannot disagree with the rows.
- **Bulk edit.** Tick several documents and add/remove categories and tags, or recycle them, in
  one transaction. There is deliberately no bulk edit of title or description.
- **Recycled Documents** section. Deleting a document moves its index rows to `doc_recycled_*`
  and its folder to `_deleted/doc_<id>_<stamp>/`, and records that folder name so a restore is not
  a guess. Restore at the original id if free; otherwise at a new id with every attachment path
  rewritten. Restore never merges. Delete-forever and empty-bin are there too.
- **Duplicate detection.** Every upload is SHA-256 hashed; the editor warns "already attached to
  *Lease 2026*" and proceeds — it never blocks. The attachments route now returns `duplicates`.
- **`documents-backfill-hashes` CLI** hashes files uploaded before 0163 (resumable, `--limit`,
  `--dry-run`). Un-hashed rows just do not take part in detection until it reaches them.
- `moveToDeleted` now returns where it put the folder; the file store gained `restoreFromDeleted`.
- New icon slots `documents_section_tree` and `documents_section_recycled`.

### Backup: Document Library files (migration 0162)

- Backup Data has a **Documents backed up to** folder; the backup copies the Document Library's
  files into it (source is the module's own `document_root`). It is **required**, like the
  attachment and database folders, and the Background Tasks precondition list shows it.

### Attendance: Individual Student Record, roster and report restyle

- **Rosters → Attendance Record** opens an *Individual Student Record* dialog: one section per
  current class, each listing only the days that class's registers name the student, newest first,
  with totals and any actions noted. A day the class met without them is **not** counted absent.
  Logic in `src/lib/attendance/student-record.ts`; icon slot `classroom_card_student_record`.
- The roster grid drops its Email and Note columns.
- **Report grid:** the header is now the inverted `bg-ink`/`text-paper` bar, the pinned name column
  shrinks to the longest name instead of reserving a fixed slab, and cells have column rules. The
  `.print-grid .truncate` print override was removed from `globals.css` since names no longer
  truncate.

### Expense: categories excluded from statistics

- Expense → Configuration can list categories to **leave out of the statistics** — dashboard totals,
  top vendors/categories and the charts. The Transactions list is untouched so an excluded row can
  still be found and reconciled. The `expense-top-spenders` CLI applies the same exclusion.
- The dashboard's top-spender cards now show **10** rows (was 5).

### Navigation and Admin

- **Top-tabs Home tab** now draws the `chrome_tree_home` slot instead of a bare glyph that resolved
  to nothing, so an uploaded Home icon appears in both navigation shapes. Slot label changed to
  "Home (navigation)"; the **id is unchanged**.
- Documents home slot relabelled "Home screen" (id unchanged).

### Docs

`CLI_registry.md`, `coding-guide.md`, `components.md` and `modules.md` were updated for the above
(Pictionary, `gam_pictionary_words`, `doc_recycled_*`, the Home tab note, the two new CLI commands).

## 2026-10-28 — Document Library module, Clips recycle bin, sticky section strip, grid Select mode

**Three migrations: 0159, 0160, 0161.** All additive. They must be applied on the NAS
before the affected screens are opened:

- **0159** creates the six `doc_` tables behind the Document Library.
- **0160** registers the module (`documents`, sequence 13). It is granted to nobody but
  administrators until someone grants it under Administration → User Management.
- **0161** creates the six `clp_recycled_*` tables behind the Clips bin. Without it,
  deleting a clip fails with "no such table".

**No gates were run this session.** Typecheck, lint, the unit suite and the build were not
invoked, and nothing was loaded in a browser. Everything below is **unverified on
screen** — `Testing_List.md` carries items for each part. Most of the Documents and Clips
work was written in earlier sessions and was read for this entry, not re-checked.

### Top-tabs navigation: the section strip now sticks

- **Under the Top tabs desktop shape** the module tab row already stayed at the top of the
  window, but the section chips beneath it scrolled away, so a long table left nothing on
  screen naming the section you were in. Both bands now dock together as one block.
- **One sticky wrapper, not two sticky bars.** `NavTabs` and `SectionStrip` sit inside
  `.shell-topnav` (`position: sticky; top: 0; z-index: 30`) in
  [two-tier-shell.tsx](src/components/two-tier-shell.tsx). Sticking the strip on its own
  would have meant hardcoding the tab row's height, which the admin's bevel, border width
  and font settings all move. `NavTabs` lost its own `sticky`.
- The wrapper has no `overflow`, so the `More ▾` and section-group menus are not clipped.
- Side-tree and phone layouts are separate branches and are unchanged.
- Documented in `design.md` under *The full layout's two shapes*.

### Document Library: a new module (migrations 0159, 0160)

- **Documents** is a shared module for filed paperwork: each document carries a title,
  description, categories, tags and one or more attached files. Sections are the **Home
  screen** (the list, with its filter box and the links into the editor), **Categories &
  Tags**, and **Configuration**. Filing and editing open at `/modules/documents/new` and
  `/edit`, which are routes, not nav destinations.
- **File bytes live on the NAS, not in the database.** `doc_attachments` is an index to a
  file under the folder set on Documents → Configuration, one folder per document
  (`doc_<id>/`). A file moved by hand is a normal state: the attachment still lists and the
  download answers 404.
- **Nothing is ever unlinked.** Deleting a document asks whether to delete its files too
  (default no), and even on yes the folder is moved to `_deleted/doc_<id>_<timestamp>/`.
- **The mime type comes from the stored extension, never from the upload**, and SVG is never
  rendered inline. Only images and PDFs display inline.
- **Per-file size and per-document count limits** are app settings, edited under Admin →
  Configuration → Application (`document-limits-control.tsx`). They parse forgivingly.
- **Download** routes under `/api/documents/` serve one attachment, a zip of all of them,
  and the category and tag icons.
- **`list-documents` CLI** — list, filter by text/category/tag, show one document with its
  attachment paths, and `--zip` it. No change to `src/lib/documents` was needed.
- Seeded on the `folder` glyph, which Clips and CSV Analysis also wear; a `document` glyph
  is a later migration (see 0160's note).
- Three icon slots were registered (`documents_section_main`, `_metadata`,
  `_configuration`). The `new`/`edit` routes have none.
- New reusable pieces: `FileUploaderZone` and `data-grid-select-help.tsx`
  (see `components.md`).

### Clips: a recycle bin (migration 0161)

- **Delete now moves a clip to a bin** instead of destroying it. The old "This cannot be
  undone" prompt was the only protection for the only copy of a pasted note.
- **New section: Clips → Recycled Clips**, with restore, delete-forever and empty-bin.
- **Six mirror tables, not a `deleted_at` flag.** A flag would make every existing read
  responsible for excluding binned rows, and one missed `WHERE` would serve a deleted clip.
  Categories, tags, images (bytes included), checklist items and links all travel with it.
- **Images are copied into the bin**, so a binned clip's screenshots stop being served from
  their old id. Purging reclaims the space.
- **A sealed clip is binned sealed and restored sealed** — the bin is not a way around the
  password.
- **Restore aims at the original id**, which keeps a journal link and its badge working. If
  the id was taken, the clip returns under a new one and the link shows "the linked record
  is gone".
- **CLI:** `clips delete` now bins; `--forever` skips the bin; `recycled`, `restore
  --recycled <n>`, `purge --recycled <n>` and `empty-bin` are new. They take the **bin id**,
  not the clip's.
- **No auto-purge** — the bin is emptied by hand.

### Clips: All Clips folded into the home screen

- **The `all` section is gone.** Writing, filtering and editing live on the Clips home
  screen under its two tabs (Most recent / All clips, seeded from `?tab=`), so a second
  route showing the same clips was the same screen twice. The icon slots were renumbered
  to match: `clips_section_all` is retired, `clips_section_recycled` is added.
- **The board uses fixed-width columns.** `MasonryBoard` gained `minColumnWidth` and
  `maxColumns`: a wider window shows more cards instead of bigger ones. Clips uses 280px on
  both boards. Below 1024px the board is still `columns.compact`.
- A clip viewer, card and instructions revision accompanies this; see `clips-viewer.tsx`
  and `clips-card.tsx`.

### Data grids: a Select mode

- **Any grid with `enableSelection` gets a "Select" toggle** in its toolbar (or in the
  standalone selection strip when there is no toolbar). While on, clicking anywhere on a row
  that is not a button, link or form control ticks its checkbox.
- It suspends `onRowClick` while on, and turning it off keeps the ticks. Clearing the
  selection turns it off. It is not persisted across reloads.
- The compact layout carries the same toggle in its selection bar.
- Columns can now take a **`hint`**, shown as a Comments mark beside the name. Expense
  Transactions uses it on Date, Posted, Description, Vendor, Category, Amount, Status,
  Processed, Card and Note.

### Expense: vendor and category pickers

- **Vendor** on the add-a-transaction form and in the bulk-edit dialog is now an icon
  picker over the saved vendors. Typing filters the list, but free text still commits —
  most statement vendors were never saved, so the list is a shortcut, not a constraint.
- **Category** gets the same "pick one, or type a new name" prompt.

### Not verified

All of the above. In particular: the three migrations have not been applied to any
database, the Documents module has never been loaded in a browser, and the sticky strip was
reported tested by Min for the Top-tabs shape only.

## 2026-10-28 — Journal entry content row, toolbar new-tab shortcuts, expense sign tools, location hand-off

**One migration: 0158** (`sys_toolbar_items.opens_new_tab`, an additive
`NOT NULL DEFAULT 0` column). It must be applied on the NAS before the Toolbars screen is
opened, or adding and listing shortcuts fails with "no such column".

**No gates were run this session.** Typecheck, lint, the unit suite and the build were not
invoked, and nothing was loaded in a browser. Everything below is **unverified on
screen** — `Testing_List.md` carries items for each part.

### Journal: the Content field's two buttons no longer sit on the text

- **A thin row above the Content box** now reads "Write the content below", with the two
  controls at its right end as small icon-only buttons: **Full screen** (a window glyph)
  and **Handwriting** (a quill). They used to float over the box's top-right corner, which
  put them on top of the first line or two of the entry — hidden, and unclickable.
- **Why not wrap the text around them.** The field is a plain `<textarea>`, whose value
  is one flat text node drawn by the browser's own editor; there is no inline layout to
  float a box into, so no CSS can carve a hole out of its text. Doing it for real would
  mean moving Content onto the rich-text editor and storing HTML, which touches search,
  Top Words, the topic graph and exports.
- **Handwriting is now announced as a toggle** (`aria-pressed`), and both buttons carry an
  accessible name, because with no visible word left the icon alone would give a screen
  reader nothing to read. No icon slots were added: these act on the box rather than mark
  a place, like the pin and lock buttons on the same form.
- Only [journal-entry-form.tsx](src/app/(protected)/modules/[slug]/journal-entry-form.tsx)
  changed for this.

### Toolbars: a shortcut that opens in a new tab (migration 0158)

- **Open in a new tab** checkbox when adding a shortcut, for a reference screen you want
  beside your work rather than instead of it. It renders with `target="_blank"` and
  `rel="noopener noreferrer"`, and is never marked as the current page. It appears only
  for a screen shortcut; a separator or a spacer has nowhere to open and the schema
  rejects the flag on them. The CLI's `add-item --new-tab` is the other way in.
- **The items list says so** — a shortcut that opens in a new tab is marked, since the
  bar itself is only a glyph and this list is the one place the setting is visible.
- **Remove is now a ✕ that is always visible.** It was revealed on hover, which left
  every control in the row unreachable on a phone — including the only way to remove a
  row. It is named after the row ("Remove Journal", "Remove separator") and still asks
  nothing, since re-adding is two clicks.
- The checkbox resets after each add rather than staying on, so a setting that is
  invisible on the bar cannot silently apply to the next shortcut.

### Expense: fix the sign of a selection

- **Flip sign / Make + / Make −** on the Transactions bulk bar. A charge is stored
  positive and a refund negative, and totals are a plain signed sum, so a wrong sign moves
  a category by twice the amount. *Flip* repairs a statement imported with the issuer's
  opposite convention; *Make +* and *Make −* force a direction on a mixed selection and
  leave rows that already agree alone, so the count reported can be smaller than the
  selection. Each asks first, naming the row count.
- The logic is `setTransactionAmountSigns` in `src/lib/expense/` with new tests; the
  server action authorises with `requireModuleAccess` like the other Expense actions.
  **No CLI command was added for it**, so this one is reachable from the web app only.
- **New rule / Edit rule is now a dialog** (`size="lg"`) instead of a form card, opened by
  **+ New Transaction Rule** on the list card and by each row's Edit, and open on arrival
  when Transactions → *Create a rule* seeded the query string. "+ New" always gives a
  blank form, never the last rule edited.

### Journal ⇄ Location Manager, and the calendar's New entry

- **Saved Locations → Open** hands a place to the Location Manager, which opens straight
  onto that place's editor (`?edit=<id>`) and drops the param on close, so a refresh or
  Back does not reopen it. For a non-administrator the button is shown disabled with a
  title saying why, rather than hidden, so two people describing the screen see the
  same thing.
- **Calendar → New entry now opens the New Entry form on the day being viewed.** It used
  to link to the Journal home screen, which ignores the date. The date is accepted only
  when it is a plain `YYYY-MM-DD`; anything else falls back to today.

## 2026-10-26 — Expense charts by month, import feedback, and a run of correctness fixes

**No migration.** Everything here reads tables that already exist; the release still
carries migration 0157 from the entry below, which is applied on the NAS.

**No gates were run this session.** Typecheck, lint, the unit suite and the build were
not invoked, and nothing was loaded in a browser. The clips work in the entry below was
gated in its own session; the changes described here are **unverified on screen** —
`Testing_List.md` carries items for them.

### Expense: a month's spend by category

- **New "Expense type By Month" tab** on Expense → Charts: one month's spend split by
  category as a donut, beside a table that prints every category and reconciles with the
  month's own total. Four categories are named and the rest pool into one slice, which
  drills exactly as the Vendor card's pooled slice does.
- **It opens on the real current month, not the newest month with data.** A deliberate
  difference from the Month Comparison card above it: that card compares the two months
  you actually have, where this one answers "where is this month's money going" — and
  "nothing yet" is a true answer, where showing August in October would be a misleading
  one. The steppers walk the calendar, so an empty month is reachable and says so.
- **A category in credit gets no slice.** A negative share has nowhere to sit in a
  part-to-whole form, so a net-negative category is returned flagged and printed in the
  table, but never charted — the same exclusion the category and vendor charts make.
- The rollup is [src/lib/expense/month-breakdown.ts](src/lib/expense/month-breakdown.ts),
  a sibling of `trends.ts` rather than part of it. It reuses that file's `monthOf` /
  `monthLabel`, so the two tabs cannot disagree about which rows belong to August, and it
  keeps the same rule about never constructing a `Date` from a `YYYY-MM` period — routing
  one through `new Date(...)` reinterprets it in the runtime's timezone and moves a
  purchase on the 1st into the previous month.
- **Spend Over Time now labels every month.** Twelve months is exactly
  `DEFAULT_MAX_POINT_LABELS`, so a desktop prints all twelve dollar amounts; a narrow
  viewport halves the cap and falls back to the high/low pair rather than collide twelve
  labels across 390px. The gear toolbar still overrides it, and that choice persists.

### Expense: importing a statement says what happened

- **The import summary leads with the outcome** — "12 transactions imported
  successfully!" — rather than opening on a run of counts. The counts stay, as a muted
  second line, and the card is announced to a screen reader.
- **A busy overlay covers the import.** A statement import writes for long enough that a
  changed button label is easy to miss. It runs off its own flag rather than the one the
  file-parse step uses, so dropping a CSV no longer flashes "Importing transactions…"
  over a preview, and the previous run's summary is cleared when a new import starts so a
  slow import can't show a stale success line beside the spinner.
- **Transactions get per-row Edit and Delete buttons**, both carrying an accessible name
  and a tooltip — without them the icon control is unlabelled for a screen reader.

### Correctness fixes

- **The journal entry form no longer blanks its Time field on arrival.** The form's state
  initialiser also runs on the server, so stamping it there put the *server's* instant
  into the initial HTML, which the client then hydrated over with its own — a value
  mismatch React does not repair on a controlled input, and which `<input type="time">`
  resolves by showing nothing at all. Both fields now start empty and an effect stamps
  them after mount, the same rule the fullscreen check already followed.
- **Journal → Meta Data's Home Screen row had no icon.** It asked for a `home` glyph,
  which is not in `TREE_ICON_NAMES` — and `TreeIcon` renders nothing at all for a name it
  does not know. It now wears `window`, a framed pane, borrowing an existing glyph the way
  migrations 0055 and 0085 did; adding a new concept would mean drawing it in all twelve
  generated sets.
- **Topic matching now reads punctuated acronyms.** "H.S.A." matches the term "hsa":
  `normalizeWords` splits on punctuation, so the text was three single-letter words
  against a one-word term, and three words never equal one. A second pass joins runs of
  adjacent *single-letter* words only — that restriction is what keeps it an acronym rule
  rather than a licence to ignore word boundaries, which would make "we made a start"
  match "art".
- **A wide dragged toolbar keeps the x it was dragged to**, overhanging whichever edge the
  reader pushed it past with a grabbable strip always left. The clamp range stays valid
  for a bar far wider than the screen; an earlier comment claimed the inversion was the
  normal wide-bar case, and it is not.
- **The photo viewer's loading indicator follows the reader.** It tracks which path has
  loaded rather than a bare `isLoading` flag: these are multi-megabyte reads off a NAS
  share, and paging to the next photo while one is in flight used to let whichever image
  finished first clear the spinner from a photo that was still blank.
- **Admin → About stopped shadowing `module`.** A local binding of that name shadows the
  CommonJS global, which Next flags in a file transpiled to CJS.

### Elsewhere

- **Journal → Calendar** gained a Today button and a jump control, with the period title
  centred between them, and banded alternate rows as a reading aid.
- **Gallery's random-photo widget** explains its measurements: which numbers are facts
  read from `CULLING_CONFIG` (a pixel at or below 5 really is crushed) and which are
  estimates of what you will usually see. There is no absolute cutoff for sharpness
  anywhere in this codebase — `score.ts` ranks a set against itself precisely because none
  exists — so the typical figures are labelled as estimates everywhere they appear.

## 2026-10-25 — The Clips board: pinning, card colour and checklists

**Migration 0157.** Two columns on `clp_clips` (`is_pinned`, `card_color`), one new table
(`clp_clip_items`), and `idx_clp_clips_pinned_updated` replacing `idx_clp_clips_updated`. No backfill —
both columns default to the right answer for every existing row, so an upgrading household sees the
same clips in the same order. The card excerpt length needed **no** migration: it is a
`sys_module_settings` key/value row, the storage the Journal's `photo_root` already uses.

**Gates run this session, at Min's request.** Typecheck clean; the full unit suite green at
7,673 passing across 322 files; `npm run build` succeeds; the library-boundary check passes.
Lint is down to 32 errors, all pre-existing React Compiler diagnostics in shared components
(see below). **Nothing was loaded in a browser** — the tints, the column balancing and the
phone layout are unverified, and `Testing_List.md` carries 17 items for them. The NAS database
was not touched: migration 0157 was rehearsed against a throwaway copy.

### All Clips is now a board or a list

- **Two shapes, one set of rows**, switched with the existing `ViewModeSwitch` and remembered per
  device in `localStorage` (`myhomebase:clips-view`), the way the Location Manager's two switches are.
  Board is the default. The choice is deliberately **not** a search param: it is how you want to look
  at the rows, not which rows, so a shared link shows the recipient their own preferred shape.
- **Both shapes draw the same `ClipsCard`** — one card, two layouts, so the two can't drift into
  different chips or a different pin.
- **Pinned clips get their own band in both**, because pinning is in the repository's single
  `ORDER BY` rather than in either view. They cannot disagree about what is pinned or in what order.

### Cards: colour, pin, checklist

- **Seven card tints** (default, rose, amber, sage, ocean, indigo, slate), set from the editor or the
  card's own Colour button. `card_color` stores a **key**, never a hex: the tint is `color-mix`ed from
  the running theme's `--paper-raised` and `--line`, so a coloured card recolours with the app instead
  of being the same pink in all eight themes — two of which are light. The keys are permanent, like an
  icon slot id. `design.md` gains *Tinted surfaces — a hue mixed into a token, never a stored colour*.
- **Pinning** reuses `JournalPinButton`, so the thumbtack means the same thing here as on an entry. A
  sealed clip can be pinned and coloured: neither reads plaintext, and the taxonomy of a sealed clip is
  already visible by the same reasoning.
- **Checklists are rows in `clp_clip_items`, not checkboxes in the body.** This is the load-bearing
  decision: `sanitizeClipHtml` removes `<input>` with its contents and refuses `style` outright,
  deliberately, because a clip body is pasted email. Storing checklists as markup would mean reopening
  that allowlist, and would also mean rewriting the whole `content_html` column — potentially hundreds
  of kilobytes — on every tick. An item is a row and a tick is one `UPDATE`.
- Completed items collapse into an openable "N completed items" group, most recently ticked first;
  outstanding ones keep the writer's arrangement. That split is a domain rule in
  `src/lib/clips/board.ts`, not a filter in a view.
- **Ticking does not revalidate the route.** A tick on a forty-card board would re-render the lot, so
  the card shows it optimistically and `toggleClipItemAction` deliberately skips `revalidatePath`.

### Card excerpt length is now configurable (Clips → Configuration)

- `clips_excerpt_chars`, default **300**, clamped 80–2000. The section was a placeholder with nothing
  in it; this is its first real setting. Admin-only, because it is module-wide — one reader changing it
  changes every reader's board.
- **The ceiling is pinned to the repository's bounded-prefix read.** `listClips` reads a bounded
  `substr` of `content_html` *in SQL* so a pasted email's bytes never leave the database; letting the
  setting exceed that prefix would silently re-introduce the full-column read it exists to avoid.
  `settings.ts` and `repository.ts` both carry the note.
- Out-of-range values are **clamped, not refused** — a reader typing 5000 meant "as much as possible",
  and an error message is a worse answer to that.

### Also in this release: the test suite is green again

The suite had **28 failures across 16 files** before this work, none of them caused by
the board. They are fixed here, and three were real defects rather than stale
assertions:

- **The paste sanitizer stopped reporting what it removed.** `sanitizeAttributes`
  returned early for any element with no entry in `ALLOWED_ATTRS` — which is most of
  them, `<p>` and `<div>` included — so the scan that records a dropped `style` or
  `onclick` never ran. The markup was always correctly stripped, so this was never a
  security hole; what broke was the explanation, on exactly the paste most likely to
  need one. **This affected Clips directly.**
- **A Journal nav row had no icon.** `journal-sections.ts` and `ICON_SLOTS` both named
  a `home` glyph that does not exist in `TREE_ICON_NAMES`, and `TreeIcon` renders
  `null` for a name it does not know — so Configuration → Home screen layout drew a
  blank where its icon should be. Now `window`, borrowing an existing glyph the way
  migrations 0055 and 0085 did rather than drawing a new concept across twelve sets.
- **Punctuated acronyms did not match in Topics.** `containsTermAsWords` splits on
  punctuation, so "H.S.A." became three words and could never equal the one-word term
  "hsa" — despite `fuzzy.ts` stating that keeping punctuated acronyms is the point.
  A second pass now joins runs of adjacent single-letter words. Restricted to single
  letters on purpose: joining whole words would make "we made a start" match "art".

The rest were tests that had drifted from correct code, and the fix was to correct the
test:

- **Culling fixtures were the same picture at different brightnesses.** dHash reads
  the gradient and is deliberately exposure-invariant, so the sharp and underexposed
  checkerboards hashed identically — and the 8px checkerboard hashed to *all zeros*,
  because it averages to flat grey at the 9×8 reduction. Nine tests were asking the
  grouper to separate images a perceptual hash is designed to call identical. The four
  fixtures are now four distinct coarse patterns, 32 bits apart.
- **`clampToolbarPosition`** was asserted against a premise its own comment stated and
  that is false: `minX > maxX` ("an empty range") does not occur for a wide bar on a
  narrow screen — 900px on 320px gives `[-852, 272]`. The expectation would have
  forced an onscreen bar to jump to the right edge, hiding the first shortcuts the
  test said it wanted reachable. Code and comment both corrected.
- **The graph simulation** was asserted to push unconnected nodes apart indefinitely.
  Repulsion falls off as 1/d² while centering pulls linearly, so a pair seeded ~205px
  apart correctly settles *inward* to a stable ~93px, near the 90px spring length. Now
  asserts separation and equilibrium instead of growth.
- **A timezone-flaky date test** compared `parseDateToIso` (local) against
  `toISOString()` (UTC). It passed in the morning and failed in the evening.
- **Four stale expectations**: the Journal fake could not evaluate `isLocked`, so four
  Unlocked-tab tests — including the one guarding against a locked entry leaking
  through an OR-joined filter — were passing a question the fake answered `true` to
  regardless. Plus `DEFAULT_MODULES` gaining Clips, two Topics preferences added to
  the metadata export, an over-literal assertion on generated SQL parentheses, and one
  on home-widget ordering that contradicted the documented insertion rule.

**Lint**: 64 errors → 32. Two apostrophes escaped, a local `module` binding renamed,
eslint's own `--fix` applied, and 25 React Compiler diagnostics suppressed with a
one-line reason each. Those 25 are legitimate patterns the rule has an escape hatch
for — syncing state to a prop, reading `localStorage` on mount — and the precedent is
the Location Manager, which already carries the same directive.

**The remaining 32 are deliberately untouched.** They sit in load-bearing shared
components — `CollapsibleCard` (128 call sites), `PersonalToolbar`, the graph views,
the music player, the photo viewer, the navigation. They arrived with a Next.js
upgrade that tightened the linter; the code did not change. Each wants reading on its
own, in a browser, which is not something this session can do.

**Still failing, and not a code problem:** `npm run db:migrate:dry-run` aborts at
migration 0094 (`no such table: stk_stock_transactions`), because `C:/webapp/MHB_DATA`
is a stale copy missing tables. A database built from scratch stops at 0111 for the
same kind of reason. Migration 0157 was therefore validated directly instead — applied
over 0155, with a pre-existing row present, and the repository driven against the
result.

### New reusable component: `MasonryBoard`

Variable-height cards dealt into balanced columns that read left to right. Registered in
`components.md`. The balancing function is a **prop**, because how tall a card will be is domain
knowledge the component can't have — Clips estimates from the clip's own excerpt, item count and chips
(`dealClipsIntoColumns`). Not CSS `columns`, which fills column one to the bottom first and so reads
top-to-bottom-then-across; and the estimate is computed server-side from data already in hand, so the
board is right on first paint rather than re-dealing after a layout pass.

On a phone it is one column and the dealt columns stack in order — every card present, each column's
order preserved. Accepted deliberately rather than re-dealing, which would mean reading the viewport
during render.

### Also

- **CLI parity**, as the architecture requires: `clips pin|unpin|colour|items|tick|untick`, plus
  `--colour` on `clips add`. Both spellings of colour are accepted.
- `getClipAction` now returns a clip's items alongside it, so the editor opens in one round trip.
- The Clips home screen's "Most recent" uses the same cards, two columns wide.
- Library: `src/lib/clips/board.ts` and `settings.ts`, both with colocated tests; `buildClipExcerpt`
  takes a length.
- **One pre-existing bug noticed, not fixed:** `text-danger` is used in 12 files across the app but has
  no colour token behind it, so it renders as nothing — error text in those places is invisible.
  `design.md` prescribes `text-red-400`, which is what the new Configuration view uses. Left alone
  because fixing it touches twelve files across several modules, which is its own change.

## 2026-10-24 — Top-tabs desktop navigation, clips on the journal entry screen and form

**No migration.** The new preference is a key/value row in `sys_user_preferences`, which needs no
schema change. The NAS database and its WAL/SHM files were backed up before this release
(`npm run backup:nas`, stamp `2026-10-24T22-14-55`). The desktop navigation was loaded and used on
screen before this release; **the clips and journal items below were not exercised in a browser this
session**, and none of it has been linted or unit-tested by the session that wrote it — the gates are
run separately.

### Desktop navigation: Side tree or Top tabs (Account → Desktop navigation)

- **A second shape for the desktop, chosen per reader.** *Side tree* is the existing 260px column and
  stays the default, so nothing changes until it is switched. *Top tabs* removes the side column
  entirely: modules become a tab row, the current module's sections become a chip strip beneath it, and
  the page gets the full window width (260px back, for about 90px of height). Saved with **Save
  preferences**; also `npm run cli -- user-preferences --user <name> --desktop-nav-style tree|horizontal`.
- **The tab row measures itself.** Twelve modules never fit one row, so a `ResizeObserver` works out how
  many tabs fit and the rest go behind **More ▾**. The deciding rule is a pure function
  (`splitTabs`, `src/lib/navigation/tab-overflow.ts`): order is the module `sequence`, and **the active
  module is always on the row** — swapped into the last slot, never prepended, so tabs don't shift as
  you navigate. The widths it assumes (`CHROME_RESERVE_PX` 190, `ASSUMED_TAB_WIDTH_PX` 132) are
  estimates in `nav-tabs.tsx`; tune them if **More ▾** appears too early or late.
- **Sections as chips; groups as dropdowns.** Journal's *Data Management* and *Configuration* (and
  Classroom's groups) each fold into one dropdown, which is what makes 23 sections fit one row. A
  dropdown holding the current page keeps the active styling. Sectionless modules (Clips, Games, Music,
  CSV Analysis) draw no strip.
- **The top bar is dropped under Top tabs** — the active tab and chip already name the module and
  section. The bell and the profile menu move to the right end of the tab row, so logout is never lost.
- **Phones and pinned-compact windows are untouched.** The shell reads `useIsCompact()`, not a media
  query, so a compact layout keeps its two-tier bottom bar and its header whatever is stored.
- **`data-shell` has a third value, `horizontal`**, which reserves no side column. The tree's collapse
  state is left alone so switching back restores it.
- **No icon slots added** — tabs reuse each module's own icon and chips reuse the existing section
  slots. The slot-namespace table (`investments→stock` and three others) moved to
  `src/components/nav-slot-namespaces.ts` so the tree and the strip share one copy.
- New reusable `NavTabs`, `SectionStrip`, `DesktopNavStylePreview`; `design.md` gains *The full layout's
  two shapes*. Library: `src/lib/user-preferences/desktop-nav-style.ts` and `tab-overflow.ts`, with
  colocated tests.

### Clips from the journal side

- **"+ Clip" on the journal entry form**, for a new entry and an existing one. Write a clip for the
  entry or search and attach an existing one. On a **new** entry the links wait for Save and are written
  once the entry has an id; on an **existing** entry a pick links immediately and a removal detaches
  immediately, so cancelling the edit does not undo them. Sealed clips can be attached (a link, not a
  read). This closes the *Not built yet* gap from the Clips release.
- **An "N clips" button on the single-entry screen** opens that entry's clips — straight to the clip
  when there is one. It reuses the `clips_linked_badge` slot, is hidden when printing, and re-reads its
  count after an edit or after the dialog closes.
- `createJournalEntryAction` and `createEncryptedJournalEntryAction` now return the new `entryId`
  (additive; existing callers ignore it). New `searchClipsForEntryAction`; `ClipsEditor` gains an
  optional `onSavedClip`.
- **The clip viewer is now the shared `Modal` (`size="window"`)** instead of a hand-rolled overlay: it
  gains Escape, the focus trap, scroll lock, maximize and a draggable header on a wide screen, sizes to
  its content (capped), and still fills the screen below 1024px.

### Journal filters: `>=` and `<=` are now inclusive

- `date >= 2026-03-01 and date <= 2026-03-31` compiled to a strict `>` / `<`, which silently dropped
  entries on the 1st and the 31st — a month link that looked dead whenever its entries sat on those
  days. Both now map to `between` and emit an inclusive one-sided comparison. `>` and `<` stay strict.
  Covered in `filter-query.test.ts`.

## 2026-10-23 — Clips module, Daily Quote disable, location icons in the entry picker

**Three migrations — 0154, 0155, 0156 — all must be applied on the NAS** (`node --env-file-if-exists=.env
migrate.cjs`), or Clips and the Daily Quote admin screen fail with "no such table / no such column".
The NAS database and its WAL/SHM files were backed up before this release (`npm run backup:nas`,
stamp `2026-10-23T22-28-08`). **None of this release has been typechecked, linted, tested or seen in
a browser** — the gates are run separately.

### Clips (new module, slug `clips`, prefix `clp_`)

- **Rich-text notes that stand on their own.** Write a clip, or paste an email: headings, lists,
  bold/italic, links and **tables** come across; the sender's fonts, colours and widths are dropped so
  the clip reads in the app's theme, and the editor lists what it removed. Pasted images are stored as
  separate rows (resized to 1600px, 5 MB and 20 per clip) and served by a route — never base64 in the
  body. A pasted Outlook `cid:` image cannot be captured and is dropped rather than left broken.
- **Categories and tags**, two lists as the Journal has, each creatable inline while writing and
  manageable under *Categories & Tags*, with per-name icons. Filtering by search, category and tag is
  carried in the URL, so a filtered list survives a refresh.
- **Per-clip encryption with a password hint.** Same format and implementation as a journal entry —
  `encryption.ts` was promoted to `src/lib/shared/` so both use one copy — but a clip is **shared**:
  anyone with the password opens it, and **forgetting it loses that clip for everyone**. Categories
  and tags stay readable on a sealed clip; its text is not searchable while sealed.
- **Attach a clip to a journal entry.** A clip's *Attached to* block searches the journal (recent
  entries on a blank search) and attaches or detaches; on Journal → Entries a **paperclip with a count**
  on the Title cell opens that entry's clips (straight to the clip when there is one). **Deleting an
  entry never deletes a clip** — a link to a deleted entry reads "The linked entry is gone". An
  encrypted entry may carry an unencrypted clip.
- **Not built yet:** attaching from the Journal side (the single-entry viewer has no *Attached clips*
  block), and the paperclip only appears on the Entries grid — not on Calendar, Search or Review.
- **Editor limit:** `contentEditable` with no dependency, so a pasted table is preserved but its rows
  and columns cannot be edited. CLI: `npm run cli -- clips <list|show|add|link|delete>`.
- Library `src/lib/clips` (colocated tests for the use-cases and the HTML allowlist sanitizer); new
  reusable `RichTextEditor`; icon slots `clips_section_{main,all,metadata,configuration}` and
  `clips_linked_badge`. Module icon is `folder` until a `clip` glyph is drawn in all twelve icon sets.
  **Grant the module to non-admin users** in User Management — it is visible to admins only until then.

### Daily Quote: take a quote out of rotation (migration 0154)

- **Disable a quote without deleting it.** New `is_enabled` column; the admin grid gains a Status
  column (disabled rows dimmed and struck through), a Disable/Enable action beside Edit and Delete,
  and a *Disabled* checkbox on the edit form. Only `getRandomQuote` filters on it, so the home widget
  and its refresh button agree and the admin list still shows everything.

### Journal: uploaded icons in the entry's saved-place picker

- The location library picker now shows each category's and tag's **uploaded icon** (it showed
  monograms), and lists places in **two columns on a desktop**, one on a phone.

## 2026-10-23 — Journal Bulk overwrite, configurable Top Words, zoomable topic graph

**No migration in this release** (0153 is still the last). The new `top_word_limit` preference is a
row in the module's settings table, written on first Save. The NAS database and its WAL/SHM files
were backed up before this release (`npm run backup:nas`, stamp `2026-10-23T13-22-01`).

### Journal → Entries: Bulk overwrite

- **A second bulk dialog beside Bulk edit**, on all four tabs (Unlocked, Substantial, All, Log). Tick
  Categories, Tags, Place and/or Locations, pick what you want, and each ticked field is **replaced
  outright** on every selected entry — what they held before is discarded, listed or not. CAR →
  CAR + FINANCE is one tick and two chips, not Add, Remove and Replace per field.
- **Same action underneath** (`bulkEditJournalEntriesAction`) with every mode pinned to `replace`, so
  no library change and no new test: `replace` and its empty-list behaviour already existed in
  `bulk-edit.ts`.
- **Warnings**: the dialog states that nothing is added to, a callout points at Bulk edit for
  add/remove, and each field's hint says what is discarded.
- **A ticked field with nothing picked clears it.** That case turns the hint red and Overwrite
  routes through a *Clear these fields?* confirmation (`BulkConfirm`). A populated overwrite applies
  straight away. Locked entries are skipped, as in Bulk edit.

### Journal → Preferences: Top Words count

- **How many words the home screen's Top Words card ranks is now a preference** (1–100, default 10,
  `top_word_limit`), set under a new *Top Words* group beside the excluded words. The card's heading
  names the chosen number instead of the fixed "Top 10 Words"; the home-card toggle label is now
  *Top Words*. The card's id (`topWords`) is unchanged, so saved layouts keep it.
- Library: `clampTopWordLimit`, `DEFAULT_/MIN_/MAX_TOP_WORD_LIMIT` in `preferences.ts`, with tests.

### Taxonomy graph: zoom, pan and fullscreen

- The shared force graph (Journal → Topics map) gains zoom in / out / fit buttons, wheel zoom, a
  two-finger pinch, and fullscreen through `FullscreenStage`. Zoom scales about the pointer, pinch
  midpoint or canvas centre. The canvas renders in one place at a time.

### Files

- New: `journal-entries-bulk-overwrite.tsx`.
- Changed: `journal-entries-view.tsx`, `journal-log-view.tsx`, `journal-preferences-view.tsx`,
  `journal-section.tsx`, `journal-view.tsx`, `taxonomy-graph-view.tsx`, `rank-bar.tsx`,
  `src/lib/journal/{preferences,types,index,home-widgets,word-stats}.ts` and their tests,
  `components.md`.
- Not verified when written: no typecheck, lint, tests or browser run were made for this release.

## 2026-10-22 — Journal Topics section, entry Clone, Show SQL, single-photo measurements, shared taxonomy graph

**No migration in this release** (0153 was the last, applied last release). The NAS database and its
WAL/SHM files were backed up before this release (`npm run backup:nas`, stamp
`2026-10-22T22-32-30`).

**Heads-up — the Journal section `views` was replaced by `topics`.** Its slot id changed from
`journal_section_views` to `journal_section_topics`, so any icon uploaded for the old *Views* row no
longer applies; re-upload it on the Topics row if one existed. A bookmark to `/modules/journal/views`
no longer resolves.

### Journal → Topics (new section, replaces Views)

- **Pick a subject and see the entries about it.** A topic is a *term*, not a stored row — the URL
  (`/topics?topic=HSA`) is the whole state of the screen. The term is fuzzy-matched, so `HSA` finds
  `H.S.A.` and `Health Savings Account`. A picker offers the top 50 tags and categories.
- **Episodes**: matching entries are grouped into runs separated by a quiet gap, with the tags and
  categories that travel with the topic listed as Related links.
- **A map** the screen opens on: every subject as a node, with pairings drawn between names that share
  entries, from the shared force-directed graph (below).
- **Two new preferences** on Configuration → Preferences: *match entry bodies* (`topic_match_body`)
  and *days before a new episode starts* (`topic_episode_gap_days`, 1–365). Encrypted entries match on
  their plaintext tags only and print as encrypted; their title and body are never read.
- Pressing *Show topic* raises a busy overlay for the server render (a `useTransition` around the
  push, since `NavPending` only works inside a `<Link>`).
- Library: new `src/lib/journal-topics/` (`fuzzy`, `match`, `episodes`, `cooccurrence`, `suggest`,
  `map`, `graph`), pure and tested; nothing in it touches the database or settings.
- CLI: `journal-topics list | map | show --term …` (read-only; `--match-body` and `--gap-days`
  override the stored preferences for one run).

### Journal → clone an entry

- **Clone button** in the entry viewer's footer, beside Edit. It opens New Entry seeded with the
  source's title, place name, categories, tags and locations; date, time, content, weather and
  pinned/locked state are left to fill in. The heading reads *New Journal — cloned from entry #N*, and
  after saving, the form returns to a blank one rather than sitting pre-filled one click from a duplicate.
- **Enabled on a locked entry** on purpose — a lock guards edits to that entry, and a clone only reads
  what is on screen and writes a separate one. An encrypted entry is refused.
- New icon slot `journal_clone_action` and a `copy` glyph; the Reports row's duplicate action now uses
  `copy` instead of a paperclip.
- Library: `src/lib/journal/clone.ts` (`cloneSeedFromEntry`), with tests. CLI: `journal-clone show|new`
  — `--date` is required on `new` and has no default, deliberately.

### Journal → Entries

- **Tab order changed**: Unlocked Entries, Substantial Entries, All Entries, Log. The screen now opens
  on **Unlocked Entries**; `?tab=main` still reaches All Entries, and an unknown `?tab=` opens the default.
- **Show SQL** (admin only) on each grid: shows the real statement the rows came from, and can re-run
  it; arbitrary result columns replace the grid behind a *Back to entries* button. The statement is built
  by `src/lib/journal/entries-sql.ts`, which `findEntries` also calls, so the dialog and the query
  cannot drift. The server withholds the text from non-admins and `runJournalSqlAction` re-checks the role.

### Picture Gallery → Random photo card

- **Cull button now measures the photograph on screen.** A set of one has nothing to rank against (the
  scorer would return the neutral 0.5 for any frame), so it reports absolute measurements instead:
  sharpness, centre sharpness, brightness, contrast, shadow and highlight clipping, and dimensions,
  each with a one-line note on what the number means. Clipping over the tolerance reads as under- or
  overexposed; no score and no keeper verdict is shown. Read-only; the panel clears when the photo changes.
- Library: `src/lib/culling/inspect.ts` (`inspectPhoto`), with tests. Action `inspectGalleryPhotoAction`
  needs a signed-in session only, as the bytes are already served to any signed-in reader.

### Shared taxonomy graph (internal + Location Manager)

- The force-directed physics moved from `sys-locations/location-graph.ts` to `lib/shared/taxonomy-graph.ts`
  (`buildTaxonomyGraph`, `stepSimulation`, `settleGraph`); the location file is now a thin wrapper that
  keeps `node.place`. New `TaxonomyGraphView` component draws any `GraphSubject`.
- **The integrator now has a speed limit (`maxVelocity`).** The Topics map (145 subjects seeded into a
  small disc) overflowed the old integrator to `Infinity`, every coordinate became `NaN`, and the canvas
  drew nothing. The clamp is on the velocity vector, so direction is kept. It changes how fast a node
  may move while settling, not where the layout ends up — worth a look at the Location Manager graph.

### Docs

`CLI_registry.md`, `components.md`, `design.md`, `modules.md`, `menu_items.md` and
`MyHomeBase_feature.md` were brought into line with the above.

## 2026-10-21 — Journal entry-screen preferences, photo culling, draggable floating toolbars and pucks, Features tab

**Migration 0153 must be applied on the NAS.** It rebuilds `sys_toolbars` (copy-rename-drop) to
widen the `edge` CHECK with a fifth value, `floating`. No rows are deleted or converted, and `id`
is carried across explicitly so every reader's hide list and saved position keeps pointing at the
same bar. Without it, choosing *Floating* for a toolbar fails on the CHECK. Everything else in
this release is code only. The NAS database and its WAL/SHM files were backed up before this
release (`npm run backup:nas`, stamp `2026-10-21T21-56-46`).

### Journal → Configuration → Preferences (no migration)

- **The screen is now three cards**: **Location Preference** (default location + temperature
  unit), **Preferences** (handwriting size, calendar import, photo folder + Check Access,
  excluded words) and a new **Journal Entry screen**. One *Save preferences* writes all three;
  the excluded-word ✕ buttons still save on their own.
- **Content background texture**: pick any picture from the app texture library as the backdrop
  of the entry form's Content field, with its own **Strength** slider and a live preview that
  also shows the chosen text colour. Draws with Handwriting on or off, and replaces the
  hand-drawn `.paper-texture` sheet rather than stacking on it. Default strength 0.10.
- **Colour for content text**: a `ColorField` plus a *Use the theme's text colour* button. Unset
  means the theme's `--ink`, not literal black, so a dark theme stays readable.
- Both apply to the in-card field **and** the fullscreen stage, from one resolved value.
- Stored as three module-settings rows on the journal module (`content_texture_id`,
  `content_texture_opacity`, `content_text_color`). The texture is a pointer into the library,
  never bytes; a pointer at a deleted picture falls back to the plain sheet. `"0"` is the
  "no texture" sentinel because settings values must be non-empty.
- **Metadata backups carry the text colour but not the texture or its strength** — the pointer
  is a row id in this install's library, and a strength means nothing without its picture.
- Library: `resolveJournalContentTexture`, `resolveJournalContentTextureOpacity`; tests in
  `preferences.test.ts` and `metadata-export.test.ts`. `ColorField` is now also used here.

### Picture Gallery and Journal → photo culling (no migration)

- **A Cull action ranks a folder's photographs** by sharpness, exposure and contrast, groups
  near-duplicates (a perceptual hash) so a burst contributes one keeper, and dims what was set
  aside. New library module `src/lib/culling/` with tests. **Read-only throughout** — nothing is
  deleted, moved or written into the archive.
- **Where it appears**: Picture Gallery → Magic List, Albums and Favorite Photos (through the new
  shared `CullControls` row), the photo viewer's own Culling toggle, and the journal photo
  dialog (inline, per folder). *Undim all* is a flag flip; no photograph is re-read.
- **Admin → Configuration → Application → culling ceiling** (`CullCapControl`): how many images
  one cull may read, default 300, between 10 and 2000. Stored as a `picture-gallery`
  module setting and saved with the page's existing Save button.
- **CLI**: `npm run cli -- culling "2019/2019-06" [--out results.json] [--keep N] [--distance N]`.
- Reads the photo root from the Journal's `photo_root`; uses the existing `sharp` dependency.

### Floating toolbars and draggable pucks (migration 0153)

- **A personal toolbar can be Floating** (Admin → Display Settings → Toolbars): it sits over the
  page, reserves no page space, and each reader drags it to where they want it. The position is
  per reader (`toolbar_positions` in `user_preferences`), never a column on `sys_toolbars`,
  because the table is the administrator's.
- **The floating-layer pucks (the clock, calculator and scratchpad, at least — the three components touched) are draggable too**,
  with a 4px threshold separating a tap (restores the window) from a drag. Clamping lives in
  `lib/floating/position.ts` and `lib/toolbars/position.ts`, both tested.
- **Account → reset buttons** put a dragged puck back in its corner and a floating bar back at
  its default — the recovery route for a bar left on a screen the reader no longer has.
- New server actions `saveToolbarPositionAction`, `resetToolbarPositionAction`,
  `saveFloatingPositionAction`, `resetFloatingPositionAction`, each authorised on its first line.
- A floating bar obeys *full mode only* like a docked one; on compact it stays draggable and
  parks above the section trigger and the music player.

### Admin → About → Features

- **New Features tab** renders `MyHomeBase_feature.md` — a catalogue of what exists, by module —
  through the change-history renderer. Read through the new `lib/feature-list` (a file-backed
  repository wired in `wiring.ts`); the tab says so when the file is absent.

### Smaller changes

- **Location filter chips are now square tiles** in one group box (`FilterTile`, a new
  component), so an uploaded category or tag icon is large enough to recognise. The pill chip
  stays in the Location Manager's Venn diagram and per-location editor.
- **`BusyOverlay` can show a progress bar** — indeterminate by default, or `{ value, max }` when
  something genuinely counts the work.
- `scripts/publish-nas.mjs` and `.claude/commands/release.md` were edited; `release.md` is the
  command that produced this entry.

### Not verified

No typecheck, lint, test, build or browser run was made for any of this.

- **Seen on screen and reported working** (by Min): the three Preferences cards, the content
  texture picker with its Strength slider, and the content text colour.
- **Written in earlier sessions and not re-inspected on screen when this entry was written**:
  photo culling (library, controls, ceiling, CLI), floating toolbars and draggable pucks, the
  Account reset buttons, the Features tab, the location filter tiles and the `BusyOverlay`
  progress bar. Their descriptions above come from the diff and its comments, not from use.
- **Migration 0153** has not been run against any copy of the database.

## 2026-10-20 — Journal home-screen cards, Substantial Entries tab, saved-filter categories, calendar Delete, SQL Explorer table suggestions

**Migration 0152 must be applied on the NAS.** It adds `category_name` and `description` to
`jrn_saved_filters` plus an index — two `ADD COLUMN`s with defaults, no rows rewritten.
Without it the Entries screen's Filtering card fails with "no such column". The NAS database
and its WAL/SHM files were backed up before this release (`npm run backup:nas`, stamp
`2026-10-20T00-05-04`).

### Journal → Calendar: Delete on the day list

- **Each entry in the clicked day's list now has a Delete button.** It opens a confirmation
  naming the entry, its date and time. Confirming **moves it to the recycle bin** — restorable
  from Data Management → Correct → Recycled Entries — rather than hard-deleting.
- **A locked entry can be deleted from here too**: the bin stores the lock, so a restore brings
  it back locked (the entry screen's own Delete still refuses locked entries and hard-deletes).
- New server action `recycleJournalEntryAction` (gated on the journal module) over the existing
  `recycleEntries` use-case; no new library logic. The row's clickable region and the button
  are siblings, because the old row was one `<button>` and nesting a second is invalid HTML.

### Journal → home screen cards (no migration)

- **New section, Home screen layout** (`/modules/journal/home-screen`, slug `home-screen`):
  choose which cards the Journal home screen draws and in what order. Stored per reader in
  `user_preferences` (`journal_home_widgets`); a layout saved before a card existed still loads.
- **New cards: Pinned and Recently Edited** (10 and 20 entries). `pinned-entries.ts` and
  `recently-edited.ts` are library modules with tests.
- **Pin toggle (`JournalPinButton`)** in the entry editor.
- **`DesktopWidgetsConfig`** is the shared drag-to-reorder list (pointer drag, plus arrow keys
  on the focused handle). Admin → Display Settings → Widgets now uses it too, replacing its
  up/down buttons. A move-to-another-card's-position helper was added to `lib/home-dashboard`.
- New icon slots: `journal_section_home_screen`, `journal_card_pinned_entries`,
  `journal_card_recently_edited_entries`, `journal_card_pinned_and_recently_edited`.

### Journal → Entries

- **Substantial Entries tab**: entries whose body runs past ten words, decided in SQL by
  `src/lib/journal/body-length.ts` and re-applied after every bulk write, so a row edited below
  the threshold leaves the list. It has a Body Length column in place of Place.
- **Saved filters get a category and a description** (migration 0152). The Filtering card has a
  "Show filters by: Filter name / category first" mode; the default is unchanged. Category is
  free text with a datalist of existing values — no catalog table, and **no rename**: changing
  `CAR` to `Vehicle` means editing each filter. Filter names stay globally unique. Taxonomy
  merge and metadata export/import carry both fields through, and a bundle exported before 0152
  still restores.
- Location picker: picking a library place that clashes with a pin already in the list now asks
  before overwriting, replacing the row in place.
- Entry viewer: external-map link for an entry's locations.

### Admin → SQL Explorer

- **Table-name suggestions** after `FROM` / `JOIN` as you type, with arrow-key selection. The
  matching is `suggestTableNames` in `lib/sql-explorer` (tested); the view only tracks the caret.

### Not verified

No typecheck, lint, test, build or browser run was made for any of this. Items in the
home-screen, Substantial and saved-filter groups were written in earlier sessions and were not
re-inspected on screen when this entry was written.

## 2026-10-17 — Journal Saved Locations, Location Manager Venn/Graph views, bulk location edit, navigation feedback, draggable dialogs

**Migration 0151 must be applied on the NAS.** It adds nullable
`jrn_entry_locations.saved_location_id` plus an index — an `ADD COLUMN`, no rows rewritten.
Without it the Journal entry screens fail with "no such column". The NAS database and its
WAL/SHM files were backed up before this release.

### Journal → Saved Locations (migration 0151)

- **New Journal section, Saved Locations** (`/modules/journal/saved-locations`): the
  application-wide location library with a count of entries written at each place; each
  count links to `/modules/journal/saved-locations/<id>`, a bookmarkable drill-down listing
  those entries. Read-only — the places stay Admin → Locations' to edit.
- **`saved_location_id` links an entry's pin back to its place.** Written only when a pin is
  picked from the library picker; the entry still stores its own copy of coordinates, name
  and street address, so renaming or deleting a place never rewrites an entry.
- **Counts start at 0 for everything** — nothing is backfilled, and the screen says so.
  Map-dropped pins, CSV and .ics imports link nothing. A deleted place leaves a dangling id
  by design (no foreign key); the drill-down lists those entries under a "no longer in your
  saved places" heading rather than 404ing.
- Counting is a journal-side query (`src/lib/journal/entry-locations.ts`), keeping
  `sys-locations` ignorant of the journal's tables.
- New icon slot `journal_section_saved_locations` (default `pin`) — deliberately not the
  retired `journal_section_locations` id, so an old upload cannot reappear.
- The library picker in the entry form gains `LocationFilterChips` (category/tag filters).

### Location Manager (Admin → Locations)

- **Venn and Graph views** join List and Card: Venn shows where places overlap by tag or
  category (2–3 sets; Tags/Categories basis switch), Graph is a force-directed graph joining
  places that share a tag. Set math and physics are pure `lib/sys-locations` modules
  (`venn-regions.ts`, `location-graph.ts`) with tests.
- **The Location Map section is gone** (`/admin/locations/map` deleted, nav entry removed).
  The map is now part of the Manager with a **Map size** control: Compact / Tall / Hidden.
- New reusable components: `SavedLocationRow`, `LocationFilterChips`, `LocationVenn`,
  `LocationGraphView` (registered in `components.md`).

### Journal bulk edit

- **Locations are now a bulk-editable field** (add / replace, explicitly enabled). Pins are
  folded to one per place with `isDuplicateLocation`; `add` leaves existing pins alone, and
  an empty add/remove is refused with a message. Tests extended in `bulk-edit.test.ts`.

### Shell

- **Navigation feedback** (`NavPending`): nav rows show a wait cursor and a spinner in place
  of their icon, and a progress bar sweeps the content area, while a server-rendered route
  loads. Wired into `NavTree` and `SectionPanel`.
- **Every `Modal` now drags by its header on desktop** (not just `size="window"`), except
  `full` and compact. Panels get a `.dialog-frame` window frame; non-modal floating panels
  take `.dialog-frame-floating`. Docs in `design.md` updated.
- Today in History: the About note moved beside the title, next to the launch button.
- Docs: `TO_TEST.md` removed (superseded by `Testing_List.md`); `components.md`,
  `design.md`, `modules.md`, `menu_items.md` brought in line.

## 2026-10-16 — Journal Entries: All Entries / Unlocked Entries / Log tabs and a Filtering card

**No migration.** `jrn_entries.is_locked` and the `isLocked` filter field already existed.
The NAS database and its WAL/SHM files were backed up before this release.

- **Entries is now three tabs:** **All Entries** (the old *Main*, renamed), **Unlocked
  Entries** (new, second) and **Log** (unchanged). Unlocked Entries is the same screen as
  All Entries — filter dropdown, bulk edit/lock/unlock/encrypt/delete, export — showing only
  entries that aren't locked. "Unlocked" means `is_locked = 0` only; an encrypted but
  unlocked entry still appears.
- **The restriction is applied on the server**, never by a client-side `.filter()`:
  new `withLockedCondition(filter, "all" | "locked" | "unlocked")` in `src/lib/journal`
  adds the condition as its **own AND group**, mirroring `withLogCondition`, so an
  OR-joined saved filter can't pull a locked entry in. It is applied on first load
  (`JournalEntriesPanel` reads the unlocked page separately, so the 500-row cap holds per
  tab), on every filter change (`findJournalEntriesAction` gains an optional `lockScope`),
  and after every bulk write (`BulkRefreshScope` gains a `{ tab: "unlocked" }` arm), so a row
  locked from the Unlocked tab leaves the list.
- **`MainTab` became `EntriesTab`**, rendered once per grid tab with a `lockScope` prop and
  its own state. Both tabs share one grid `storageKey`, so column layout carries across.
- **New "Filtering" collapsible card** holds every filter control — the saved-filter
  dropdown, New / Edit / Delete, and the conditions readout that used to be its own "Filter
  conditions" card. Errors and bulk-result notices stay outside it so they show while it is
  collapsed. The icon slot (`journal_card_entry_filters`) is unchanged.
- **`?tab=unlocked`** opens the Unlocked tab (nothing links to it yet).
- **`Tabs` strip now wraps** (`flex-wrap`) so three long labels fold onto a second row on a
  phone instead of overflowing.
- Tests: new `withLockedCondition` block in `journal.test.ts`.

## 2026-10-16 — Uploaded module icons, ticker-monitor Popup, Exam QR diagnostics, journal and texture polish

**Migrations 0149–0150 must be applied on the NAS, in order.** Both are `ADD COLUMN`s
with constant defaults, so no rows are rewritten and no table is rebuilt: 0149 adds
`is_popup` to `inv_ticker_monitors` and `sys_messages`; 0150 adds five nullable
`custom_icon*` columns to `sys_modules`. The NAS database and its WAL/SHM files were
backed up before this release.

### Uploaded module icons (migration 0150)

- Admin → Configuration → Module Configuration can now take **uploaded artwork** for a
  module, under an *"Or upload your own"* divider beneath the glyph grid. It replaces the
  glyph everywhere the module identifies itself: nav tree, module rail, breadcrumb,
  modules menu, compact section panel, home grid, carousel fallback, the Daily Glance and
  Today in History badges, and the SQL Explorer group header. **Remove** drops back to the
  picked glyph, which is never overwritten.
- **SVG is stored as sanitized inner markup and inlined**, so it still tints to the theme
  and to the brass of an active row. A **raster is normalised to a 256px PNG** (the slot
  overrides' `normalizeIconImage`), served from `/api/modules/<slug>/icon`, and keeps its
  own colours — the control says so before the upload.
- **Not an icon slot**, deliberately: a module's icon is one value drawn in nine places,
  and `slots.ts` rules that case out. It is also set-independent — switching icon sets
  leaves it alone. Reasoning is in `migrations/0150_module_custom_icon.md`.
- `sys_modules` is read on every page, so `MODULE_COLUMNS` reads only *presence*
  (`custom_icon IS NOT NULL`); the payload comes from `listCustomIcons()` (layout, no rows
  until something is uploaded) and `getCustomIcon(slug)` (the route).
- New `ModuleCustomIconProvider` / `useModuleCustomIcons` context, mounted in the
  `(protected)` layout; `ModuleIcon` takes an optional `slug` and resolves upload → set
  glyph → classic glyph. Eleven module shells and the nav components pass `slug`.
  Registered in `components.md`; the recipe is in `modules.md`.
- **Reset to Default does not clear an upload**, same as the carousel image.
- `scripts/gen-icon-glyphs.mjs` and the generated icon-set files were regenerated.

### Ticker monitors: Popup (migration 0149)

- A monitor can opt in to **Popup**: when it fires it still files a message and marks the
  ticker, and also interrupts the home screen with one dialog listing everything pending.
  Clicking **OK** marks those messages read, so the popup and the bell entry are one
  record. A re-fire files a fresh message and pops up again.
- It is a column, not a sixth monitor type — it changes *how* a monitor reports, not what
  it watches — and the flag is copied onto the message because a message outlives its
  monitor. No new index; the partial unread index from 0109 already covers it.
- Household-wide, like the queue. CLI: `ticker-monitors add … --popup`; `list` marks
  popup monitors `[popup]`.
- New `monitor-popup.tsx` and `monitor-popup-actions.ts` beside the home page.

### Exam Grader: QR diagnostics

- Each graded sheet now reports what the QR search found — *not printed*, *read and
  matched*, *read but not on this roster*, *not found*, or *unreadable* — and the batch
  summarises the **shape** of any failure, because all sheets failing points at the print
  or scan and a few failing points at individual pages. Silent when every code read.
- `identifiedBy` and the QR verdict are separate on purpose: a code can decode and still
  not match the roster. The verdict is not reset when a human picks the student by hand.

### Journal

- Calendar import card 3: Categories and Tags use the same **chip pickers** as the New
  Entry form instead of comma-separated text boxes, so a comma in a name can't split it.
- New Entry: the lock toggle and **Save entry encrypted** are stroked SVG glyphs (open /
  closed padlock, and a key for encryption) instead of an emoji.

### Other

- Dashboard textures can be **renamed in place** (click the name; Enter or blur saves,
  Escape discards, an unchanged name makes no round trip).
- `manifest.ts` is rendered per request instead of prerendered, so a build no longer
  depends on a reachable, migrated database.
- `messages` gained the repository support the popup needs; every new library path has
  colocated tests (`modules`, `messages`, `ticker-monitors`, `exam`).

## 2026-10-15 — Classroom module with Exam (Maker, Grader), IP blacklist, new ticker monitors, calendar-import duplicate handling

**Migrations 0143–0148 must be applied on the NAS, in order.** 0143 renames the Attendance
module and its seven `att_*` tables to Classroom / `cls_*` (renames only, no rows
rewritten); 0144 and 0145 each create tables; 0146–0148 add columns or widen a type. The
NAS database and its WAL/SHM files were backed up before this release.

### Attendance becomes Classroom, with an Exam group (migrations 0143, 0145–0147)

- The module slug is now `classroom` and its table prefix `cls_` (0143, with the
  `att_` → `cls_` renames in `LEGACY_TABLE_RENAMES` in `scripts/migrate.ts`). Attendance
  is one **section group** inside it; Exam is the second. They share the roster and
  classes, so Exam reaches no module boundary for its most basic input.
- A module cannot contain a module — the nav tree is two levels deep by design — so the
  groups are a rendering of `TreeSection.group`, the same shape Household uses for Recipes
  and HSA.
- **Exam** (0145): new `cls_exams` and `cls_exam_questions`. Screens: Exams (home), Exam
  Maker, Grader. Answer sheets print as bubble sheets with a QR code.
- 0146 adds the answer-sheet options (pre-printed student names, signature line,
  professor, declaration). It exists because 0145 was edited after it had been applied;
  the migration log records the lesson — a numbered migration is immutable once applied.
- 0147 adds the **student-ID bubble grid**, pre-shaded by the app, so a scanned sheet
  identifies itself instead of relying on the file name.
- `src/lib/exam/` holds the mark detection, grading, QR identity and sheet layout, each
  with tests. New dependencies `jsqr` and `qrcode`. `OMR_method.md` documents the
  bubble-reading method and its traps; `plan_exam.md` is the build plan.
- `npm run cli -- exams` lists exams and can set an answer key.

### Admin → Security: blocked addresses (migration 0144)

- New `sys_ip_blacklist`, the mirror of the allowlist. A blacklisted address always scores
  `suspicious`, and the reason is printed beside the visit.
- **It marks, it does not block.** The address comes from `x-forwarded-for` and can be
  forged, so real blocking belongs in the proxy on the NAS.
- A **Blocked addresses** card with a typed-in address field, and a **Block these IPs**
  bulk action on selected visits. An address cannot be on both lists; unblocking re-scores
  its past visits. `npm run cli -- ip-lists` manages both lists.
- `DataGrid`: the selection bar now renders when the toolbar is hidden, so ticking rows on
  the Visit grid finally offers actions. The header cell uses `chrome-slab` instead of a
  `shadow-[…]` value Tailwind could not parse, so it follows the Chrome Style setting.
- `Button` gains `ariaPressed` for toggle buttons.

### Investments: two more ticker monitors (migration 0148)

- `price_near_amount` ("tell me when BMY gets back to $45") and `day_move_pct` ("tell me
  when it moves 3% in a day, up or down"). Neither needs a new quote field — the previous
  close falls out of what `refreshPosition` already stores. One new column, `direction`.

### Journal calendar import

- Card 4 asks what to do with an already-imported event: **refresh** (the old behaviour
  and the default), **skip**, or **import again as a new entry**. The lock and encryption
  guards still win over any choice.
- The file picker is a real button plus a **drop zone** that only accepts `.ics`, and a
  "please wait" dialog covers the parse.

### Other

- `scripts/publish-nas.mjs` and `next.config.ts`: `dist-nas` no longer nests inside itself
  build after build until robocopy hit the 260-character path limit (the
  "ERROR 123" publish failure). New `scripts/clean-nested-dist-nas.mjs` clears an
  already-nested tree.
- Home-layout schema: `.catch([])` now sits before the duplicate check, so a duplicated
  card id is rejected instead of silently wiping the saved card order.
- Icon slots registered for the Classroom sections and the Security blocklist.
- Docs: `CLI_registry.md`, `coding-guide.md`, `components.md`, `design.md`, `modules.md`.

## 2026-10-12 — Message ownership and locking, journal filter sorting, Encrypted filter field

**Migration 0142 must be applied on the NAS.** It adds two columns to `sys_messages`
with constant defaults — no table rebuild, no dropped or rewritten rows — so it is
reversible by dropping the columns. The NAS database was backed up before this release.

### Messages gain an owning module and a delete lock (migration 0142)

- New `module` column on `sys_messages`, **beside `source` rather than replacing it**.
  `source` names the thing that filed the message (`Investments monitor`, `Investments
  watch list`); `module` names the module it belongs to. Two Investments producers file
  under two `source` strings, so grouping the admin grid by `source` split them and by
  `module` does not.
- Not a foreign key to `sys_modules`, deliberately: a message outlives the thing that
  wrote it, and a module deleted next week must not delete or orphan its own history.
  The slug is validated at the boundary by `MESSAGE_MODULES`, a fixed enum in
  `src/lib/messages/schema.ts`. **The cost is explicit — a new module cannot file a
  message until its slug is added there**, which `modules.md` step 7 now lists.
- Pre-0142 rows default to `''`, not `'system'`: `''` honestly encodes "nobody recorded
  this", where `system` is a positive claim the app filed it. The repository maps the
  legacy value on the way out so the domain type has one spelling.
- New `is_locked` column. **A locked message survives both the admin screen's bulk
  Delete and the age purge**, however old it gets — that immunity is the point, so
  `unlock` is the only route to removing one and there is no force-delete.
- Admin → Messages shows a Module column and Lock / Unlock buttons. Deleting a mixed
  selection keeps the locked rows and says so in the confirmation rather than failing.
- Two buttons stating an end state, not one toggle: a toggle over a mixed selection
  would invert each row independently and leave the admin with the same mixture.
- `npm run cli -- messages lock|unlock <ids>`, and `messages file` now records a module.
  Both report how many rows actually flipped — re-locking an already-locked message
  counts 0 rather than erroring.
- The watch list and ticker monitors stamp `investments`; the Hello, world! job stamps
  `system`. Each producer stamps its own, so nothing can file a message attributed to
  another module's screen.
- `npm run seed:messages` fills the queue with demo rows for working on the grid.

### Saved journal filters can order their results

- A filter now carries a **list** of sort terms, applied most significant first — "Place
  then Date" and "Date then Place" are different lists, so the editor numbers the rows
  and offers ↑/↓ to rearrange them.
- Sortable on Date, Time, Title, Place, Pinned, Created and Updated. Deliberately *not*
  the filterable fields: Category and Tag are multi-valued, so an entry carrying three
  tags has no single sort key, and ordering by Content means nothing.
- Directions are phrased per field — "oldest first", "A to Z", "pinned first" — rather
  than ascending/descending, which takes a beat to map onto a date. `is_pinned` is 0/1,
  so its direction is inverted internally to make "pinned first" true.
- Every ordering ends on `e.id` so it is total. Without it, entries sharing a date (or a
  blank title, which every encrypted entry has) can come back in either order between
  runs, and a list that reshuffles on reload reads as a bug.
- **No migration.** `sort` rides inside the existing `filter_json`, and a filter saved
  before this release reads back with no sort and keeps the order it always had.
- Sort fields index a literal allowlist, like the WHERE builder's columns — a
  hand-edited `filter_json` cannot reach the ORDER BY.
- The "Reads as" line now describes the ordering: `Locked is yes, sorted by Date (oldest
  first), then Title (A to Z)`.

### Journal filters can match encrypted entries

- New **Encrypted** filter field, and `encrypted = yes` in the typed query. It exposes
  *which* entries are sealed, never their contents — the ciphertext columns are not
  filterable and search still refuses to match them.
- Encrypted is its own flag, independent of Locked. The two were easy to confuse and an
  entry can be either without the other.
- A new `isBooleanField()` derives the yes/no fields from the column table instead of
  three hand-maintained lists, which is how a flag field ends up rendering a text box in
  one surface and a dropdown in another.

### Fixed: a boolean filter condition read back inverted

- Setting **Locked is yes** saved a filter that read "Locked is no" and returned
  *unlocked* entries. Switching a condition's field carried the previous field's value
  across, so the yes/no dropdown displayed its first option while the filter held an
  empty string and compiled to `is_locked = 0`.
- The builder now seeds the value when a field becomes a boolean, and both the
  description and the compiler treat anything that is not an explicit "no" as yes — so
  filters already saved with the empty value read and run the way they were displayed
  when they were saved.

### Fixed: the Home screen threw on every render

- Daily Quote passed a function to the client widget grid so its ✕ could sit in the
  scroll's bottom dowel rather than floating over the paper. The Home page is a server
  component, so React refused it: *"Functions cannot be passed directly to Client
  Components"*, three times per load.
- The grid now publishes the close callback through context and the card sets a boolean
  flag, so only serializable values cross the boundary. The ✕ stays where it was.

### Locations: a duplicate warning when saving a place

- Saving a place in the Location Manager now names the saved places already at that spot
  — "… as CVS Pharmacy (Beekman corner)" — using the same distance rule as the Merging &
  Dedup dialog, so the two cannot disagree about what a duplicate is.
- **A warning, never a block.** Two shops can share an address, and a reader who means to
  save both must be able to. The write actions do not consult it.
- Checked at save time rather than as the pin moves: a lookup per frame would read the
  whole library to answer a question nobody has asked yet.

### Investments: editing a performance record checks its date

- Moving a record onto a date the account already reported is now refused with a
  sentence instead of a `SQLITE_CONSTRAINT`, and the web form and the CLI refuse it
  identically. Saving a record onto its own unchanged date stays allowed.

## 2026-10-12 — Application-wide saved locations, street address on entry pins, journal location library retired

**Migrations 0139–0141 must be applied on the NAS, in order.** 0139 adds a column, 0140
creates five tables, and **0141 is destructive and irreversible**: it drops the journal's
saved places. The NAS database was backed up before this release.

### Saved places are application-wide now (migration 0140)

- New `sys_locations` family: `sys_locations`, `sys_location_categories`,
  `sys_location_tags`, and the two link tables. `sys_` rather than `jrn_` because places
  belong to no module and are meant to be picked from several.
- New library `src/lib/sys-locations`, grown out of the journal's own. It reads no module's
  tables: no importer, no "which entries use this?" list. `usageCount` is a constant 0 until
  a module references places.
- New screens under **Administration → Locations** (admin-only): Location Manager, Location
  Map, Location Meta Data at `/admin/locations/{manager,map,metadata}`, plus the Merging &
  Dedup dialog and icon routes at `/api/admin/locations/*`.
- Migration 0140 copied the category and tag lists across **with their uploaded icons**.
  The places themselves were not copied; the library starts empty by request.
- Four new icon slots, `admin_section_locations` and `..._manager`, `..._map`,
  `..._metadata`.

### The journal's own location library is gone (migration 0141)

- Dropped `jrn_locations`, `jrn_location_categories`, `jrn_location_tags` and both link
  tables, and rebuilt `jrn_entry_locations` without `saved_location_id`.
- Removed `src/lib/journal-locations` (18 files), the `journal-locations` CLI command, the
  eight Journal location screens, the three Locations sections and group from the Journal's
  navigation, and the four `journal_section_location*` icon slots.
- **Anything uploaded for those four slots is orphaned.** The new admin slots are different
  ids on purpose, so nothing reappears under a new screen.
- An entry keeps its own copy of each pin (coordinates, name, address) and nothing links it
  back to a library row, so retiring the library cannot change any entry.

### Street address on an entry's pin (migration 0139)

- `jrn_entry_locations.street_address`, nullable. NULL means no address was captured.
- The entry picker has a **Street address** box (hint "full street address"), filled by a
  map click or a search result and editable. Search accepts a street address.
- Editing an entry round-trips the address.
- **Recycle Bin does not carry it:** an entry deleted and restored comes back without
  street addresses, because `jrn_recycled_entry_locations` has no such column.

### Entry form ↔ library

- **"+" on each pin** copies it (coordinates, name, address) into `sys_locations`. It does
  not deduplicate; Merging & Dedup is where that call is made.
- **Add from the location database** now reads `sys_locations`, filtered by name, category
  and tag, and copies coordinates, name and address onto the entry.

### Build fixes found on the way

- A pure URL builder and a database read shared one file that a client component imported,
  pulling `better-sqlite3` and `sharp` into the browser bundle. Split into `shared.tsx`
  (pure) and `icon-map.ts` (server-only).
- `FilterChip` and `formatCoords` moved to `admin/locations/filter-chip.tsx` so the entry
  form no longer imports the whole Manager view for two helpers.

## 2026-10-11 — Flexible backup cadence, TaxonomyIcon, capped chip rows

**Migration 0138 must be applied on the NAS.** It seeds two `sys_app_settings` rows and
rewrites one description; the code reads defaults when they are absent, so a missed
migration degrades rather than breaks.

### Data backup cadence is a count plus a unit (migration 0138)

- The fixed interval enum (hourly, daily, weekly, monthly) is replaced by the same
  count-plus-unit cadence Hello, world! uses, so a backup can run every 6 hours or every
  3 days. Seeded as `backup_interval_count` = 1 and `backup_interval_unit` = `day`.
- `backup_interval` is superseded, not removed, and an existing choice is mapped onto the
  new pair. `backup_start_time` still anchors the first run.

### One component for uploaded icons

- New `TaxonomyIcon`, with `TaxonomyChip` and `TaxonomyChipRow`, replaces `<img>` markup
  copy-pasted in six places (journal tags and categories, expense categories and vendors).
  Registered in `components.md`.
- New `src/lib/shared/chip-overflow.ts`, a pure "shown vs. hidden" split with a colocated
  test, behind the `+N` marker on a capped chip row.
- The journal home's Top Tags and Top Categories are tile grids now; the rank bar remains
  for Top 10 Words.

## 2026-10-10 — Data backup, Hello world job, run history, scheduler fix, script fonts, UTC + local times

**Migrations 0134–0137 must be applied on the NAS.** 0135 creates `sys_scheduled_run_history`
(without it Background Tasks fails with "no such table"); 0134, 0136 and 0137 are seed rows
that the code reads as defaults when absent.

### The scheduler was never armed — fixed

- The Next hook was named `instrumentation-node.ts`, which Next never looks for, so
  `register()` was never called from 2026-08-26 and **no background job ran** while the
  admin screen still said "armed". New `src/instrumentation.ts` is the real hook; it
  guards on `NEXT_RUNTIME === "nodejs"` and dynamically imports `instrumentation-node.ts`.
  Do not rename it.

### Background tasks

- **Data backup** job and **Administration → Configuration → Backup Data**: copies changed
  attachment files into a backup folder (older copy set aside first), writes a gzip'd
  database archive, and prunes archives past the keep count. Preflight refuses a folder
  that has gone away, even on a forced run. `FolderBrowser` picks the folders.
- **Hello, world!** job — files a message into the queue each run, so the header badge
  proves the scheduler is alive. Configured on Background Tasks → Configuration.
- **Execution history** per job (start, finish, duration, outcome; kept per job and pruned on
  insert). A pass that started and never finished is shown as such.
- **Active Tasks** card: which jobs are truly armed (switch *and* folder *and* interval)
  and when each runs next.
- CLI: `run-data-backup` and `run-hello-world` (each with `--force` / `--status`);
  `journal-locations --entries <id>`.

### Journal

- **Location Manager:** a place's usage count opens the list of journal entries that use it,
  newest first, one row per entry.

### Display

- **Script Fonts** (Administration → Display Settings): pick the handwriting face for the Daily
  Quote and, separately, for the Journal Content field, from six faces. Resolved server-side
  so there is no flash of the wrong face.
- **`UtcTime`**: Security visits, User Management last sign-in and similar columns show the
  stored UTC stamp plus the reader's local time.

### Files

New: `src/instrumentation.ts`, `src/lib/backup/`, `src/lib/hello-world/`,
`src/lib/zip/gzip.ts`, `src/lib/scheduled-jobs/{active-tasks,history}.{ts,test.ts}`,
`src/lib/settings/script-fonts.{ts,test.ts}`, `src/lib/shared/utc-display.{ts,test.ts}`,
`src/lib/journal-locations/entries-using-location.{ts,test.ts}`,
`src/components/{folder-browser,utc-time}.tsx`, `src/cli/run-{data-backup,hello-world}.ts`,
`admin/configuration/backup/`, `admin/display-settings/script-fonts/`,
`journal-location-entries-view.tsx`, five `.woff2` fonts, migrations 0134–0137.
Changed: `src/instrumentation-node.ts`, `src/lib/scheduled-jobs/*`, `src/lib/settings/*`,
`src/lib/wiring.ts`, `src/lib/journal-locations/*`, `src/app/layout.tsx`, `globals.css`,
Background Tasks, Admin nav, Security, User Management, Daily Quote, Journal entry form,
Household configuration, and the docs (`CLI_registry.md`, `components.md`, `design.md`,
`modules.md`).

**Not verified:** nothing in this release was typechecked, linted, tested or run on screen
before shipping.

## 2026-10-09 — Pac-Man, Arrow Clearing tiers, navigation texture, tree expand/collapse all

**No migration.** The two new settings (`NAV_TEXTURE_ID`, `NAV_TEXTURE_OPACITY`) are
upserted on save and read as "off" when absent, so nothing needs applying on the NAS.

### Games & Puzzles

- **Pac-Man** — a tenth game. Tile-stepped maze with four ghosts that each target
  differently, a turn buffer, power pellets (200/400/800/1600 chain), and a **bazooka**
  pickup that arms one shot and destroys one ghost for a flat 300. Synthesized sound through
  `useGameSounds`. Posts to its own `pacman` leaderboard; icon slot `games_card_pacman`.
- **Arrow Clearing is now Hard / Harder / Nightmare** behind one Arcade card, picked inside
  the game. All 50x50; harder tiers mean longer, straighter arrows (up to 12 cells), not
  messier ones. Each tier keeps its own leaderboard, and the Scores table names the tier.
  An **unlimited lives** practice mode is available; a run that used it posts no score.
- **Rules button on the Bridge board** — a new `Modal` `titleAction` slot puts it in the
  header, and the games' steering keys are swallowed while the rules are open.
- Game instructions rewritten (`games-instructions.tsx`).

### Navigation

- **Navigation texture** — Administration → Configuration → App Texture has a new
  *Toolbar texture* card: pick a library picture and an opacity. One setting draws behind
  both the desktop tree and the compact bar. Off by default.
- **Collapse all / Expand all** buttons in the tree's filter row. Both persist, both are
  disabled while filtering, and collapse-all keeps the module being read open.

### Journal & Household

- **Journal → Review → same-date entries:** a red × badge on each row moves that entry to
  the recycle bin with no confirmation and no reload, so the list keeps its position.
- **HSA expense form:** the Time field is gone; "Use current date" fills the date only.

### Files

New: `src/lib/nav-texture/`, `src/lib/games/game-pacman.{ts,test.ts}`,
`game-pacman-view.tsx`, `admin/configuration/texture/nav-texture-control.tsx`.
Changed: `src/lib/games/*`, `src/lib/navigation/collapse.{ts,test.ts}`,
`src/lib/settings/defaults.ts`, `src/lib/icons/*`, `nav-tree.tsx`, `section-panel.tsx`,
`two-tier-shell.tsx`, `modal.tsx`, every module shell (threads `navTexture`),
`nav-tree-data.ts`, `globals.css`, `components.md`, `modules.md`, `design.md`.


## 2026-10-08 — Card Frames, and CustomizableCard

**Migration 0133 must be applied on the NAS** (`sys_card_frames`, `sys_card_frame`). Without
it Administration → Display Settings → Card Frames and the About → Application card fail
with "no such table". Applying it changes no screen: nothing is selected, so every card
keeps its current look.

### Card Frames

An admin can upload a picture and use it as the **border and background of a card**. It is
a nine-slice frame: four slice values (top/right/bottom/left, in the picture's own pixels)
cut it into nine pieces — corners placed untouched, edges running along the sides, middle
filling behind the content — so one PNG fits a card of any size.

- **Administration → Display Settings → Card Frames** — a gallery (up to 20 frames), upload,
  click-to-rename, Replace, Delete, and a **Slices** editor with a live preview that is a
  real card, not a mock. Edges can *stretch*, *repeat* or *round*; the picture's middle can
  be switched off to use it as a border only.
- **One setting for the whole application.** Selecting a frame restyles every
  `CustomizableCard` at once; selecting it again turns frames off. No call site passes
  anything — the layout publishes the selection as CSS variables.
- **The middle is seamless.** It is painted by the same nine-slice as the edges, so there is
  no hard seam where background meets border. The price: the opacity slider fades the whole
  frame, border included.
- A frame replaces the card's ring and shadow and uses an 8px corner radius.

### CustomizableCard

A behaviour-identical clone of `CollapsibleCard`, kept separate so its look can change
without touching the 128 call sites of the original. It shares the original's remembered
open/closed state. **Only one screen uses it so far:** the *Application & System Info* card
on Administration → About → Application. Every other card is unchanged.

### Files

New: `src/lib/card-frame/`, `src/components/customizable-card.tsx`,
`src/app/api/card-frame/route.ts`, `admin/display-settings/card-frames/`,
`migrations/0133_create_card_frames.{sql,md}`, and the source artwork in `misc/card/`.
Changed: `globals.css`, the protected `layout.tsx`, `admin/actions.ts`, `admin/nav.ts`,
`about/view.tsx`, `lib/wiring.ts`, `components.md`, `design.md`.

Nav slot id `display-settings-card-frames` is permanent once an icon is uploaded for it.

**Not covered by any automated run.** The unit tests were written but never executed, and
the final seam/radius CSS was changed after the last look at it on screen.

## 2026-10-07 — Journal Reports, Recycle Bin section, Daily Quote scroll, closable Home cards

**Migration 0132 must be applied on the NAS** (`jrn_reports`, `jrn_report_details`, six
seeded reports). Everything else is code only.

### Journal: Reports

The **Report** section now holds saved, printable reports over the journal. A report is
a header (name, description, which entries it selects) plus an HTML **template** of up to
three parts — header, per-entry row, footer — with `{{field}}`, `{{stat.*}}` and
`{{table.*}}` placeholders. The template is stored, not the output, so a report always
reflects the journal as it is today.

- **Six built-ins** (Year in Review, Writing Activity, Category & Tag Usage, Entry Log,
  Locations Visited, Word Trends): editable, not deletable. The three rollups carry no
  row part and use the prebuilt `{{table.*}}` placeholders.
- **Selecting entries:** the compact filter-query syntax for anyone with Journal access;
  a raw SQL `WHERE` fragment for **admins only**. The fragment is checked on save *and*
  on run, gated by `requireAdmin()` in the action (preview included), and parenthesised
  before anything is appended. Encrypted entries are excluded by the runner in both modes.
- Values are HTML-escaped on render; the template is sanitised on save.
- **CLI:** `journal-reports list | show | run` (`--document` for a full page). Registered
  in `CLI_registry.md`.
- New icon slots in a "Journal reports" group: `journal_report_list`, `_run`, `_edit`,
  `_field`.

### Journal: Recycle Bin section, linked stat tiles

**Recycle Bin** is a fourth Data Management section, rendering the same view as CSV
Import → Correct (which keeps its copy). It skips the whole-journal duplicate scan. The
Journal overview gains a fourth tile counting binned entries, and tiles link to their
filtered Entries screen. New slot `journal_section_recycle_bin`.

### Home: Daily Quote scroll, closable cards, per-reader hidden list

The Daily Quote widget is drawn as an unrolled scroll (`.scroll-sheet`, `.scroll-roll`)
with no card around it; its "new quote" controls moved onto the lower dowel. On desktop
(1280px+) every Home card has a hover-revealed `✕` that hides it for that reader, after a
confirmation. **Reset layout** brings them back. The list is the per-reader preference
`home_hidden_widgets` — subtractive only, it can never show a card an admin hid.

## 2026-10-07 — Encrypted Journal entries, bulk Lock/Unlock/Encrypt

**Migration 0131 must be applied on the NAS** (four columns and an index on
`jrn_entries`). Code only otherwise.

### Journal: per-entry encryption

An entry can be sealed with its own password. Encrypting blanks `title` and `content` and
stores each as an AES-256-GCM blob (`v1:salt:iv:tag:ciphertext`, scrypt key, fresh salt
and IV every time) in `title_encrypted` / `content_encrypted`. Date, time, place, weather,
categories, tags, locations and images stay plaintext so the entry still shows in lists,
the calendar and under its tags; lists show a placeholder in place of the title.

- **No recovery.** There is no verifier hash, reset or admin override — the GCM tag is the
  password check, and a forgotten password destroys that entry. The encrypt dialog says so
  and asks for the password twice. The optional **hint is stored in the clear**.
- **The unlock lives in the entry screen's component state only** — not a cookie, not
  storage, not the server. Leaving the page drops it; there is no idle timer, so an unlock
  never expires mid-edit. Editing an unlocked entry goes through its own action, and the
  use-case refuses to write plaintext over ciphertext.
- **Independent of Lock.** `is_locked` still only guards editing; an entry can be locked,
  encrypted, both or neither.
- **Excluded where blank text would mislead:** search, Top 10 Words, duplicate detection
  and the CSV/ICS importer's title match key (a re-import never targets an encrypted entry).
- New components: `EncryptionPrompt` (unlock / encrypt / confirm), `EntryEncryptionExplainer`
  (the one account of how it works, shown in three places), `BulkConfirm`. New icon slots
  `journal_entry_encrypted` and `journal_encrypt_action`.

### Journal → Entries: bulk Lock, Unlock and Encrypt

The selection bar gains **Lock**, **Unlock** and **Encrypt** beside Bulk edit and Delete.
Lock/Unlock write locked entries too (changing the lock *is* the operation) and report
"already in that state" separately from a write. Encrypt is the slowest write on the
screen — one scrypt derivation per entry — so it alone dims the page with `BusyOverlay`.

### Data grid

The footer's record count is now a `bg-brass-soft` badge, and the compact cards layout
gets the same status bar (count, or `50 of 1,234` while "Show more" is capped). Card
striping now emits exactly one background utility so the stripes actually show.

### Docs

`encryption-plans.md` now says Plan 1 is built and Plan 2 (secrets vault) is still not.

## 2026-10-05 — Journal bulk tools, toolbar textures, multi-file HSA receipts, and a printable attendance grid

**Migration 0130 must be applied on the NAS** (`sys_toolbars.texture_id`,
`sys_toolbars.texture_opacity`). Everything else is code only.

### Journal: bulk tools on Entries, Meta Data and Review Data

- **Entries → bulk select, edit and delete.** Both the Main and Log tabs get tick-boxes,
  select-all, and **Bulk edit** / **Delete** once anything is ticked. A bulk edit sets
  categories and tags each in its own mode — **Add**, **Remove** or **Replace** — and
  optionally a place. Tag matching is case-insensitive and an entry keeps its own
  spelling. Locked entries are *skipped* by an edit but still *moved* by a delete (the
  recycle bin keeps the lock, so the delete is recoverable). Map pins are untouched.
  CLI: `journal-bulk-edit`.
- **Meta Data → Clean up, bulk delete and Merge.** Categories and Tags get row ticks, a
  two-step **Clean up** that ticks unused names and deletes nothing, **Delete n
  selected** with a warning for in-use names, and **Merge n selected** into one name —
  rewriting entries, saved filters and prefill templates, and counting an entry that
  carried two merged names once. CLI: `journal-taxonomy`.
- **Review Data → Lock & exclude from review.** Reuses the entry lock rather than a new
  flag; locked entries are dropped before grouping, so a date left with fewer than two
  unlocked entries leaves the list. CLI: `journal-same-date --lock` / `--include-locked`.
- **`BusyOverlay`** (new, `src/components/busy-overlay.tsx`): a full-screen dim with a
  spinner and a message, wired into the long writes above. `JournalEntryForm` gained an
  optional `onSavingChange` so the merge dialog can report its busy state out.
- `TokenPicker` is now a single combobox (type to filter, pick, or create) instead of a
  dropdown beside a create box, so the `isCompactContainer`/`stackControls` workaround
  is gone.

### Personal toolbars: a background texture

A bar can draw a picture from the **existing** app texture library behind its shortcuts,
at an opacity of its own (**Admin → Display Settings → Toolbars**). It always tiles — a
44px strip would show one sliver of a `cover` picture — and draws on a `::before` layer
because the `emboss` chrome style already owns `background-image`. A picture deleted from
the library simply stops showing. See `migrations/0130_add_toolbar_texture.md`.

### Household: HSA receipts

- **Several files at once** are packed in the browser into one zip, so an expense still
  holds exactly one file and the rename/move/delete path is unchanged. A single file is
  still stored byte-for-byte.
- The receipt now travels as a binary `FormData` blob rather than base64, and the server
  action body limit rose from 4 MB to **16 MB** (`next.config.ts`) to fit the 15 MB cap.
- The editor's file area is a dropzone with a removable file list; **Payee** and
  **Product or Service** are real comboboxes fed by past values; Date and Time now start
  **empty**, with a **Use current date & time** button.

### Attendance: a printable term grid

The attendance report prints landscape with ruled, content-width cells, no scrollbox and
the header repeated per page, and gains an **Action codes** legend under the grid
decoding every code that appears (`actionLegend` on the report).

### Smaller

- **Admin → Configuration → Icons** has a filter box searching name, location, id and
  default concept across every group; the tabs step aside while it is in use.
- The `Comments` info mark is now a bare accent glyph with a 44px touch target on compact,
  and its "About"/"Instruction" labels are dropped from the call sites.

## 2026-10-04 — HSA Tracker, Foreign Currencies, and a Journal lock marker

### Household: the HSA Tracker is built

The Household module's second half stops being a placeholder. **HSA Tracker →
Receipts** is a ledger of health-account expenses and the receipts that back them —
not an account balance, and deliberately no yearly limit or contribution tracking.
The point is to hold receipts for as long as you like and know which are still
unreimbursed.

Each expense records the date and time (seeded from your clock, editable so a past
receipt is entered under its real date), the amount, the product or service, a type
(Pharmacy, Medical, Dental, Vision, Transportation, Dependent Care, Other), the
payee, an optional date of service, the card it was paid with, a note, and whether
it has been reimbursed. **Product or Service** is a pick-or-type box fed by what you
have already entered, so the vocabulary builds itself.

The list is one grid under a view switch: **All**, or **By year** — latest year
first, one year open at a time, each year's header carrying its count, how many
receipts it holds, what is still unreimbursed and the year's total. Clicking a row
opens a purpose-built viewer rather than a generic record modal, with the receipt in
its own block.

### HSA receipts are files on the NAS, not rows in the database

A receipt is filed as `<folder>/<YYYY>/<YYYY-MM-DD>_<Payee>_<$Amount>_<id>.<ext>` —
for example `2026/2026-10-03_CVS_$42.50_17.jpg` — under a folder you set once. The
stored path is **relative** to that folder, so moving the archive later is one
setting rather than a rewrite of every row.

- **The file's name follows the record.** Editing the Date, Payee or Amount renames
  the file; changing the year moves it into that year's folder. The move happens
  before the database write and is undone if that write fails, so the row and the
  folder can never disagree.
- **Deleting an expense or removing its receipt deletes the file**, after a warning
  that says so.
- **With no folder set, attaching a receipt is refused.** There is no fallback to the
  database, so receipts live in exactly one place. Expenses can still be recorded
  without one.
- **A large phone photo is shrunk in the browser** to 2000px of JPEG before it is
  sent — bigger than a recipe picture's 800px, because a receipt has to stay legible
  down to its line items.
- **Two file buttons, because one cannot be both.** *Take photo* opens the rear
  camera directly and is hidden on a desktop, where the browser would just show a
  second file dialog. *Attach receipt* offers the photo library and Files, and is the
  only one of the two that accepts a PDF.

### Household: a Configuration section

A new module-level **Configuration** section, **admin-only**, holds the receipt
folder and the **Cards** list that feeds an expense's *Paid with* box.

The folder is browsed **on the server**, one level at a time — a browser's own file
dialog never hands the page a real path, and the folder has to be one the server can
write to anyway. That is also why the section is admin-only: the browser lists every
folder the server can reach. Saving checks the folder **by writing a probe file and
deleting it** rather than trusting a permission flag, which lies on an SMB share and
under a Synology ACL; a folder that fails is refused rather than saved and discovered
on the first receipt.

A card stores as **its name, not an id**, so renaming or deleting one never rewrites
or orphans an old receipt. A card can be hidden instead of deleted, and the editor
still shows a no-longer-listed card as the selected value so opening an old expense
doesn't blank it.

### Investments: a Foreign Currencies card

A new card on the Investments dashboard shows **what one US dollar buys**, across
eleven currencies — yuan, euro, sterling, yen, the Canadian and Australian dollars,
the Swiss franc, won, Hong Kong dollar, rupee and Taiwan dollar. Flat rows: flag,
name, rate, today's move.

Like the Indexes card beside it, nothing is fetched on page load — expanding the card
fetches the board, and the Refresh button refetches it. A board younger than a minute
is reused when the card is reopened.

Rates are carried as **plain numbers, not cents**: EUR/USD quotes to four decimals,
and rounding that to integer cents would throw away the two digits that actually
move. The eleven flags are drawn as **inline SVG** rather than emoji, which have no
glyphs at all on Windows and render as bare letter pairs.

### Journal: the lock marker moved, and is a padlock

A locked entry's marker moves out of the **Time** column and onto the entry's
**title** in Review, and onto the **group** in Correct — where the thing it describes
actually is. The glyph is a **padlock** rather than the shield it was: a shield reads
as "protected by something", a padlock as "fastened shut by you", which is what the
lock is.

**A locked entry can no longer be silently unlocked by an edit.** The update path now
carries the stored lock flag rather than letting the form's default re-write it.
Toggling the lock stays the only way to change it.

### Home screen: the card move buttons are gone

The up/down buttons on the home screen's draggable cards were removed; dragging a
card by its frame is the way to reorder. Drag is mouse-only and the control only
renders at 1280px and up.

### New icon slots

| Slot | Where |
|---|---|
| `stock_card_currencies` | Investments → Dashboard → the Foreign Currencies card header |
| `household_section_configuration` | Household → section panel → Configuration |

The Household section formerly labelled *Cards* is now **Receipts**; Cards moved onto
the Configuration screen. `household_section_hsa_cards` never shipped, so retiring it
orphaned nothing.

### Under the hood

- Migration **0128** adds `hsh_hsa_expenses` and `hsh_hsa_cards` under the existing
  Household prefix — no new module row.
- Migration **0129** replaces the receipt BLOB with `receipt_path`.
- `npm run cli -- hsa` drives the whole tracker from a terminal — list, `--show`,
  `--add`, `--reimburse`, `--delete`, the card flags, and `--set-receipt-root`.
- A fourth market-data port, `ExchangeRateClient`, serves rates without going through
  the quote path that rounds to cents and fires an authenticated round-trip per
  symbol.


## 2026-10-02 (late) — Portfolio: Biggest Changes and Volatility, tabbed Icons, draggable toolbars

### Portfolio Summary: a "Biggest Changes" tab

The Portfolio Summary card on the Investments dashboard gains a **Biggest Changes**
tab between Summary and History. Pick **This Week**, **This Month** or **This Year**
and it lists your top gainers and top losers (up to ten each) for that period.

Each figure is shares × (current price − the price at the start of the period), using
real daily closes fetched per ticker, not an estimate from the day's move. A ticker
whose history can't be fetched is skipped rather than failing the whole table. The
numbers come from a new `POST /api/stocks/biggest-changes` route, signed-in users only.

### Portfolio Summary: new tiles, descriptions, and volatility

- **Volatility** replaces *Unassigned*: annualized portfolio volatility over the last
  30 days and the last 52 weeks, computed from the daily snapshots. It shows 0 until
  there are at least three snapshots in the window.
- **Annual Income** now also shows the dividend yield as a percentage of total value.
- Every tile has an **info icon**; hover it for a one-line explanation.

### Indexes card

- Opening the card **after 4 PM** reuses the board already fetched instead of
  refetching, since the market has closed.
- On a wide screen the groups sit in **two columns**; a phone keeps one.

### Icons configuration: two tabs, grouped positions

*Configuration → Icons* is split into **Icon Sets** and **Icon Positions** tabs. Inside
Icon Positions the slots are grouped under a tab per group instead of one long page.

### Attendance: card icons

Three new icon slots put an icon in the card headers of *Add a class*, *Add a student*
and *Import a roster (CSV)*: `attendance_card_add_class`, `attendance_card_add_student`,
`attendance_card_import_roster`. They can be replaced in Icon Positions like any other.

### Personal toolbars: drag to reorder

Items on a toolbar in *Display settings → Toolbars* can be **dragged** into a new order.
The up/down/Remove buttons now appear on hover (or keyboard focus) rather than always.

### Release process

`/release` no longer waits on a NAS publish step; it starts at the database backup. The
test checklist is now `Testing_List.md`, and a `/testing` command walks its unticked items.

## 2026-10-02 — Journal: Count by Years and Months

### "Count by Years" in the Statistics card

A new section in the *My Journal* Statistics card shows entry counts grouped by
year, with years sorted newest first. Click a year to expand and see the monthly
breakdown, with months sorted December to January. All months display their entry
count.

Both years and months are clickable links to the Entries screen — click a year to
see all entries from that year, or a month to narrow to just that month. The
dates filter automatically adjusts for month boundaries, so October always shows
the full 31 days even in the filter syntax.

The layout is a tree-navigation style, matching the Entries browser's own tree
nodes: chevron to expand/collapse, spine and elbow lines connecting parent to
children, and the same color scheme.

## 2026-10-01 — Merge cleanup, a Log-only lens, Table Usage, and chrome refinements

### An "L" badge on logged activities

Entries carrying the Log category now show a small circular **L** beside their
title in the *Review multiple entries on same date* list, so with the toggle off
you can still tell at a glance which of a date's entries are logged activities
and which are written. The terminal spells it `[log]`.

It uses the same test as the toggle below, so the badge and the filter can't
disagree about what counts as a log.

### "Review only Log entries"

A toggle in the *Review multiple entries on same date* card's title bar. Turn it
on and the card considers **only Log entries** — so a date appears when it holds
two or more logged activities, and the written-entry pile-ups drop out of the
list. Turn it off and the card is exactly as before.

The narrowing happens **before** the grouping, which is the part worth knowing: a
date with one Log entry beside two written ones does not appear at all, rather
than appearing with a single row reading "1 of 1". A date needs two or more *Log*
entries to be a pile of logged activities.

The toggle stays on while you work — deleting or merging under it re-reads the
list through the same lens rather than quietly widening back out. It's a lens for
this sitting, not a saved preference, so it starts off each visit.

The terminal has it as `npm run cli -- journal-same-date --log-only`.

### "Would you like to delete the originals?"

Saving a merged entry in *Journal → Review Data* used to leave you with the job
half done: the new entry existed, the entries it came from were still in the
list, and you had to tick them again and press Delete. Now a dialog follows the
save — **"Merged entry created successfully. Would you like to delete the
original 3 entries?"** — with **Delete 3** and **Keep them**.

Deleting moves them to the recycle bin, the same place the Delete button sends
things, so it is still undoable from *CSV Import → Correct*.

### Still never deletes before the merge is safe

The order is unchanged and deliberate: the merged entry is **written first**, and
only then is the cleanup offered. Abandoning the draft, or a save that fails,
still can't cost you any writing. If the cleanup itself fails, the message says
the merge succeeded and only the delete didn't — so it can't read as having lost
the new entry.

The prompt offers exactly the entries the merge actually read. If one of the
ticked entries had vanished before the merge ran, it is not in the offer — the
old behaviour of reusing the raw selection could have binned an entry whose words
never reached the merged entry.

### The terminal gets the same thing as a flag

`npm run cli -- journal-same-date --merge 41,42,43 --save --delete-originals`.
A terminal can't ask mid-command, so the answer is given up front; it is ignored
without `--save`, and it runs only after the merged entry is written.

### Administration → SQL Explorer: a new Table Usage tab

A fourth tab alongside SQL Query, Tables Explorer and Modules, ranking every table by
size on disk, largest first — **table bytes and index bytes counted separately**, so a
small-but-heavily-indexed table reads as a different problem from one that's simply
large, with the split visible on hover. Each row shows a `RankBar` against the biggest
table, its percentage of the whole database, its row count (a real `COUNT(*)`, not an
estimate), and an **Open** button that jumps straight to that table in Tables Explorer.

Measured on demand via a **Measure** button rather than on page load: the underlying
read walks SQLite's `dbstat` virtual table, which touches every page in the file, so
the other three tabs no longer pay for it just by being opened.

### Home screen: cards are now grabbed by their frame, not a handle row

The drag-to-reorder cards introduced on 2026-09-29 carried a permanent handle row above
each card. That row is gone — **the whole card frame is now the grab target**, and the
up/down keyboard buttons surface only on hover or keyboard focus, in the frame's
top-right corner, instead of sitting on screen at all times. A resting card now costs no
extra height at all; nothing else about the drag (mouse-only, 1280px and up, autosaved
order) changed.

### Desktop navigation tree: scroll position survives every click

The tree is remounted by every navigation (it lives under the route, not above it), so a
fresh scroll container used to start back at 0 — click a module near the bottom of a
long list and the column would visibly snap to the top while the page loaded. The tree
now remembers its own scroll offset in `localStorage` and restores it before the first
paint, so the column holds still across the whole session.

### Music player: the transport moves to a full-width panel

The seek bar, transport buttons, volume slider and sleep timer move out from under the
album cover into one panel spanning the full width of the screen, below the cover and
lyrics — a full-width seek bar is a meaningfully better scrub target than the ~20rem one
squeezed under the artwork. Narrow screens stack the same panel's three clusters
(volume, transport, extras) in reading order. The transport and lyrics-panel buttons
now share one set of glyphs so the two surfaces can't drift into two different play
icons, and a missing cover shows a subtle spinning-vinyl placeholder instead of a blank
tile while a track is playing.

## 2026-09-30 — TODO Lists, Chrome Style & Border Weight, and Journal review improvements

### TODO Lists: a new Tools section, and a home-screen card

The household's shared errand lists — **Tools → TODO Lists**, plus a home-screen card.
Lists and items are shared by everyone granted the Tools module (deliberately the
opposite of the Floating Scratchpad): "Pick up AML" has to be visible and tickable by
whoever is next out of the house, so there is no private item here — the Scratchpad is
still the place for one. Ticking moves an item into a readable "Completed (N)" group
rather than deleting it; removing it is a separate action behind a hover ✕, with
"Clear all" for the bulk case. Lists can be added and deleted from the Tools screen
itself; renaming, reordering and administrative removal live on their own screen at
**Administration → TODO Lists**. The home-screen card shows the lists as tabs with a
checkbox per item — adding, editing and the Completed group are one click away via the
card's title link. Also reachable from the CLI: `npm run cli -- todo`, with `--add`,
`--done`, `--delete`, `--new-list`, `--rename-list` and more (see `CLI_registry.md`).
Backed by two new tables, `tol_todo_categories` and `tol_todo_items` (migration 0123),
seeded with three starter lists.

### Administration → Display Settings: Chrome Style and Border Weight

Two new styling controls for the app's own frame — the utility header and the desktop
navigation tree — alongside the existing Color Themes and Icon Sets pickers.
**Chrome Style** (migration 0121) picks the bevel those two surfaces wear: Flat (the
existing look), Inset (pressed into the page), Outset (lifted off it, with the current
module inverted and pressed in), or Emboss (a bevel cut into the surface, no cast
shadow). **Border Weight** (migration 0122) is three independent 1–4px sliders — the
chrome's outer edges, the navigation tree's internal dividers, and every other border
in the app — so a reader can make the frame heavier or lighter without touching font or
color. Both previews live-render using the same CSS the real chrome uses, so what the
picker shows is what gets applied. Neither setting changes any layout: existing
installs render identically until a style is chosen.

### Journal: the Entries browser's Main tab now shows Log entries too

Previously, a tag or category whose entries were *all* logged activities (a phone-call
tag, say) would count correctly on the Statistics card but produce an empty list when
clicked from Main — the count and the destination disagreed. Main now shows every
entry regardless of the Log category; only the dedicated Log tab excludes non-Log
entries as before.

### Journal: calendar import review, reworked

The "review before importing" dialog (Preferences → "Review before calendar import")
now pages through reviewed dates ten at a time instead of rendering every one in a long
scroll, and tracks each date's decision explicitly rather than only recording the ones
declined — so a batch commit can never act on a date the reader hasn't actually looked
at. A reviewed entry can now be quick-edited from inside the dialog without leaving it,
and carries an "edited" badge once changed; a locked entry disables the quick-edit
instead of offering an edit that would be refused. A progress dialog now covers the
import itself, showing the event count (the bar is intentionally indeterminate — the
import is one server call, so there's no real "3 of 47" to report).

### Journal: a dismissible Top 10 Words list, and relative-size bars

The home screen's Top Tags, Top Categories and Top 10 Words lists now each draw a small
proportional bar (`RankBar`) beside every row, sized against that list's own top entry
— useful at a glance, hidden on a phone. A word in the Top 10 list can now be dismissed
with an ✕, which excludes it from the ranking everywhere (on top of, not instead of,
the fixed list of common English words already filtered); dismissed words can be
restored from Journal → Preferences → Excluded words.

### Smaller changes

- **`CollapsibleCard`** now remembers whether a reader left an uncontrolled card open or
  closed, per route, in `localStorage` — a card collapsed yesterday stays collapsed on
  the next visit. Controlled cards (`open`/`onOpenChange`) are unaffected.
- **My Shortcuts** fills its compact grid with full-width bars instead of a ragged 2x2
  when there are fewer than four shortcuts.

## 2026-09-29 — Household: Recipes, and a personal home-screen layout

### Household → Recipes: category tabs, a full record view, and pictures in the editor

The Recipes list is now tabs, not a Category dropdown: **All**, one tab per category
(with counts), then **Uncategorised**. Category tabs are a real `?category=` URL and
survive a refresh; Uncategorised is computed on the page itself and does not, which is
the one place this differs. The grid itself is down to Name, Description, Tags, Made
and Rating — Category, Source and the picture moved into a **record view**, opened by
a new **View** button or a row click, which shows every field the recipe has,
including ingredients, directions and notes (each in their own bordered, inset panel).

The recipe editor changed shape too: Ingredients and Directions are each their own
full-width row instead of sharing a two-column grid, Description grew to three lines,
and the footer lost its Cancel button (the modal's own close control and Escape still
work) — Save now reads **Save Recipe**. The editor can also attach a picture directly,
with a preview, rather than requiring a save-then-reopen trip. Every picture — from the
editor or from "Replace picture" in the record view — is now resized on the way in to
a WebP capped at 800px on the long edge, the same treatment a module's carousel
graphic already got; a 2 MB phone photo lands closer to 60–100 KB. Existing stored
pictures are untouched.

### A personal home-screen layout

The home screen's cards can now be dragged into your own order and, on a screen wide
enough for it, laid out in **one or two columns** — a control above the cards on the
full layout only. This is separate from *Administration → Display Settings → Dashboard
Widgets*, which still decides which cards exist at all and their household-wide default
order; your own drag only rearranges what that setting already shows you, and an admin
adding or hiding a card is still picked up correctly whether or not you've arranged
your own. Drag is mouse-only, so every draggable card also carries up/down buttons as
the keyboard path. Two columns only ever applies at 1280px and wider — a small laptop
still gets the single stack it always has.

## 2026-09-28 — Journal: Review Data

### Several entries on one day, in one place

*My Journal → Data Management → **Review Data*** is a new screen. One card,
**Review multiple entries on same date**, lists every date that carries more than
one entry — whatever those entries are called, and ignoring the time of day.
Each row shows the date (with "2 of 4"), the time, the title and the first 100
words of the content. Clicking a row opens the whole entry, with an **Edit**
button for fixing it on the spot; closing it comes back to the list with your
page, sort and ticks intact. Editing reuses the same reader and the same form as
the single-entry screen, so an entry is read and written identically whichever
way you reached it — including the Edit button disabling itself on a locked
entry.

This is a different question from the **Correct** tab beside it. Correct looks
for a repeated *title* on a date and calls what it finds a duplicate. Review Data
looks only at the *date* and calls what it finds nothing at all — several entries
on one day are perfectly normal, and the screen just puts them side by side so
you can decide. One visible consequence: untitled entries appear here, where
Correct has to leave them out.

### Tick several, then Delete or Merge

- **Delete** moves the ticked entries to the recycle bin — the same bin the
  Correct tab restores from, so it is undoable rather than final. It asks first.
- **Merge** drafts one new entry from the ticked ones and opens it in the normal
  entry form for you to edit: date and time from the earliest, the titles joined
  with `/`, and each entry's content under a `— 09:00 · Title` line so you can
  still see which paragraph came from where. Categories and tags are combined.

**Merging never deletes anything.** Saving the draft creates one new entry and
leaves all the originals exactly where they were — if you want them gone, tick
them and Delete afterwards. That is deliberate: a merge you change your mind
about half way through can't cost you any writing.

Locations and weather aren't carried into a merged draft. Both belong to one
moment in one entry, and a merged entry covering four moments of a day has no
single one of either — the form still lets you add them.

### Also from the terminal

`npm run cli -- journal-same-date` prints the same groups; `--merge 41,42,43`
prints the draft it would build and writes nothing, `--save` creates it, and
`--delete 41,42` fills the recycle bin.

## 2026-09-28 — Each module picks its own background

### A background picker on every module

*Administration → Configuration → Module Configuration* now has a **Background
texture** control on each module's card. Four choices:

- **Use the app background** — the default, and what every module did before.
- **Pick one from the library** — a thumbnail grid of the pictures already in
  *Configuration → App Texture*. No new upload; the module points at that
  picture and draws it with the opacity, blur and layout it was tuned with.
- **Its own uploaded picture** — offered only for a module that has one. Today
  that is the Music Library alone.
- **None — plain paper** — an explicit opt-out that wins even when the app has a
  background. A table-heavy screen can stay flat while everything else carries a
  picture.

Choosing saves immediately, like the icon and carousel controls beside it.

### A pointer, not a copy

A library choice stores the picture's id, not its bytes. Re-tuning a library
picture therefore updates every module using it, and nine modules sharing one
background cost one copy rather than nine. The trade: two modules can't show the
same picture at different opacities — that is what an own upload is still for.

Deleting a library picture a module was using drops that module back to the app
background rather than breaking its screen.

### The Music Library is untouched

The migration backfills every module that already has an uploaded picture to
`own`, so Music keeps drawing what it was drawing. Without that it would have
landed on the default and silently shown the app-wide picture instead — with its
own bytes still sitting in the row, which is the kind of regression nothing
errors on.

## 2026-09-27 — One background picture for the whole app

### The texture can now cover every screen

The uploaded background picture used to reach the home dashboard and nothing
else. A new tick box in *Administration → Configuration → App Texture* —
"Show on every screen" — puts it behind the modules, Administration and the
account screen as well, so the whole app shares one background.

**It ships off.** An existing install keeps the picture exactly where it was,
on the home dashboard alone, until somebody ticks the box. A background that
turns itself on across every screen at once during an upgrade is not a change
anyone chose.

Scope is stored on the *selection*, not on each picture, so auditioning a
different texture doesn't quietly switch eight modules back to flat paper.
Opacity, blur and cover-or-tile stay per picture, where they belong — those
describe the image.

### A module with its own picture keeps it

The Music Library's background is untouched, and any module that uploads one
later still overrides the app-wide picture on its own screens. The two never
stack: one photograph or the other, never both compositing at half the opacity
each was tuned for.

The admin screen now names the modules that are overriding, so a module that
looks different from the rest isn't a mystery to track down.

### Two texture systems became one rule

`[data-dashboard-texture]` and `[data-module-texture]` were near-identical CSS
rules with parallel `--dashboard-texture-*` / `--module-texture-*` property
sets, kept in step by hand. They are now one `[data-app-texture]` rule over one
namespace, fed by `src/lib/app-texture/` — the only place that knows which of
the two sources wins. Neither texture module learned about the other.

## 2026-09-27 — Nav groups that are places, playlist reordering, and a build fix

### Navigation: a group heading can be a page

A module's sections are grouped under headings — "Configuration", "Data
Management". Those headings were always pure labels. Now one can be a
destination in its own right: where a heading has its own page, the tree draws
it as a link with its own glyph, and clicking it goes there instead of doing
nothing.

Headings without a page are unchanged and stay plain labels, which is still the
common case. The grouping itself is unchanged too — sections of one group are
consecutive entries sharing a name, so a module's sections remain one flat list
and the nested box on screen is a *rendering* of that, not a second level of
data.

### Music: reorder a playlist from the track list

Playlist entries move up and down a place at a time. The move is computed over
entry ids rather than track ids, which matters for a playlist holding the same
track twice — the two copies move independently instead of jumping together.

A move that would fall off either end leaves the order alone. The buttons are
disabled at the ends anyway, so the only way to hit it is a second click landing
after a reload.

### Administration → About showed a build error instead of disk figures

`formatBytes` lived beside the database-file report, which imports `node:path`.
About is a client screen, so pulling one function through a module that reaches
for a Node builtin failed the webpack build outright with an unhandled-scheme
error.

The function is pure arithmetic and now sits in its own file. The barrel still
re-exports it, so nothing outside that folder changed.

### A route no longer imports another route

Google sign-in kept its OAuth state cookie's name and lifetime as exports on the
`/login/google` route, and the callback route imported them from there. Both now
read from a small shared module instead. No behavioural change — a route file is
an endpoint, not a place to hang shared constants.

## 2026-09-27 — Everyone keeps their own shortcuts on the home screen

### A new home card: My Shortcuts

A grid of tiles on the home screen, each one an icon, a name and a destination. A
shortcut points at either **a web address** or **a page inside this app** — and for the
second kind you pick a module, then a page within it, from a list that only ever offers
what you can already open. A module's own main page is a valid choice, so "take me to
Journal" is a shortcut like any other.

Add, edit, reorder and remove all happen on the card itself. A shortcut list you have to
go somewhere else to change is a list nobody curates, so the controls sit on each tile.
Twelve per person — enough to be useful, few enough that the card can't push everything
else off the screen.

### The card is the household's, the tiles inside it are yours

Whether My Shortcuts appears at all is still an administrator's call, in
**Administration → Display Settings → Dashboard Widgets**, beside every other card.
What's *in* it is private to whoever made it: two people looking at the same home screen
see the same card holding entirely different tiles.

That split is not new — it's the line migration 0096 already drew between the
scratchpad's shared tabs and its private notes. Which cards exist is a household
decision; what they contain needn't be.

### Why a shortcut stores coordinates, not a link

An in-app shortcut records *which module and which section*, never the path it resolves
to. Storing the path would have been simpler and wrong in three ways, the last of which
is the one that mattered:

- A saved path **rots silently** the day a route moves, leaving a tile that 404s with
  nothing left in the row to repair it from.
- A **deleted** destination can't be told apart from a working one — a dead path can
  only be clicked.
- **Access has to be re-checked on every render.** Someone who loses access to a module
  must stop being able to follow their shortcut into it, and that question can be asked
  of a module slug but never of a URL.

So every tile is resolved fresh against the navigation tree the reader would see anyway.
A moved page follows automatically. One that's gone, or that's no longer yours, is drawn
greyed out with the reason — shown rather than quietly removed, because a tile that
vanishes on its own looks like data loss to the only person who can fix it.

### An icon can be a glyph or your own picture

Each shortcut takes either a glyph from the app's own set — which follows whichever icon
set you've chosen — or **a picture you upload**. The upload wins when there is one, and
the glyph stays selected underneath it, so removing a picture reveals the glyph rather
than leaving a blank tile.

PNG, JPEG, WebP or GIF, up to 256 KB. SVG is refused on purpose: it can carry script,
and these are served back from the app's own origin. What lands in the database is a
small WebP, not your original — a tile draws the icon at about 28 pixels, so storing a
phone photograph whole would be the mistake the module carousel made in migration 0040.

**Your uploaded pictures are yours.** Every other image in this app — a vendor's logo, a
module's artwork — belongs to the household, so its route asks only whether you're
signed in. Shortcuts belong to one person, so that question isn't enough: the route
serving these looks the shortcut up against *your* id and returns a plain 404 for anyone
else's, which also means nobody can discover which ids exist by probing.

Neither the glyph nor the uploaded picture is an icon *slot*. Slots name fixed positions
and are registered in advance, which a list of tiles you invent at runtime can never be.
The card's own header icon and its Add button are slots, and both are replaceable from
**Administration → Display Settings → Icons**.

## 2026-09-26 — The dashboard keeps a library of textures, not one picture

### Up to 20 background pictures, one of them showing

**Administration → Configuration → Dashboard Texture** was a single upload slot: one
picture, replace it or remove it. It is now a gallery of up to **20**. Each one can be
renamed, replaced in place, or deleted, and clicking a picture is what puts it behind
the home dashboard — clicking the chosen one again clears it, so there is a way back to
plain paper that isn't "delete the picture".

Uploading does **not** select. Adding a picture to the library shouldn't silently change
what the dashboard draws; you pick it afterwards.

### Each picture keeps its own opacity, blur and layout

The three knobs used to be application-wide, which was right when there was one picture.
With twenty they belong to the *image*: a dark photograph needs a far lower opacity than
a pale seamless pattern, and a pattern wants **Tile** where a photograph wants **Cover**.
Sharing one set would have meant re-tuning all three on every switch, and switching back
would have lost the tuning.

So the knobs moved onto each row. Selecting a texture restores the way you tuned it.
Tuning is also separate from showing: **Tune** points the sliders and the preview at a
picture without committing the dashboard to it.

### Why the singleton table survived

`sys_dashboard_texture` was pinned to one row by a `CHECK (id = 1)`, and migration 0063
recorded that as deliberate — every write is an upsert against a constant key, so no
reader has to work out which row is live. Storing twenty pictures by dropping that CHECK
would have discarded exactly that property.

Instead the roles split. **`sys_dashboard_textures`** (new) holds the pictures;
`sys_dashboard_texture` keeps its single row and gains `selected_texture_id`, a pointer.
The dashboard still reads one row by a constant key, and that read still never touches a
BLOB — at 20 × 4 MB, a careless `SELECT *` here would be 80 MB through a page render, so
the explicit column lists are load-bearing rather than stylistic.

### Upgrading keeps your picture

If a texture was already uploaded, migration 0113 copies it into the library as
**"Texture 1"** carrying its current opacity, mode and blur, and selects it. The
dashboard looks identical afterwards. An install that never uploaded one starts with an
empty library and flat paper.

Deleting the selected picture falls back to flat paper rather than promoting a
neighbour — swapping in one nobody chose is a worse surprise than showing none.

## 2026-09-25 — Navigation becomes one tree, with a filter across every module

### The desktop's navigation is now a single column

The 48px module rail and the 240px section panel are gone from wide screens, replaced
by **one 260px tree**. Home sits at the top as a single row; under it every module you
can reach is a heading you click to expand, with its sections underneath. Administration
is the last heading, for admins.

The shape came from ServiceNow's favourites panel — a flat tree of collapsible headings
rather than two separate columns answering two separate questions. Three arrangements
were mocked up and compared side by side before this one was picked.

**The rail and the panel were two module switchers waiting to happen.** Keeping the rail
beside a tree that already lists every module would have been exactly the duplication
`TreeNav` was deleted for, so the rail no longer renders anywhere. It is still in the
repo for one release as a cheap revert, and is documented as having no call site —
restyling it will not change any screen.

### A filter box over all ~70 sections

Above the tree is a filter. It searches **section labels across every module at once**,
not just the one you're in, so typing `import` finds Journal's CSV Import, Investments'
CSV Import and Expense's Import Transaction together, each tagged with the module it
belongs to.

A filter over one module's seven sections would barely be worth the input. Over seventy
it becomes the main way to reach something you don't visit often, which is why it sits
above the whole tree instead of inside a module.

Matches that *start* with what you typed rank above matches in the middle — typing is
prefix-shaped, so "cal" means Calendar far more often than it means Technical Analysis.
Every matching module force-expands while you type, because a hit hidden behind a
collapsed heading is a filter that looks broken, and your own collapse state comes back
when you clear the box. Descriptions are deliberately *not* searched: "import" appears in
half of them, and the result reads like no filter ran at all.

### Collapse a module, and it stays collapsed

Which modules are expanded is remembered per person, so the tree looks the way you left
it on your next visit — including on another device. The module you are currently in is
always expanded regardless, because a tree whose current page is hidden inside a closed
heading has nothing highlighted and reads as lost.

No new table for this: `sys_user_preferences` is already key/value, so it is one new key.

### The whole tree collapses to a strip

`«` beside the filter folds the tree down to a 28px strip and hands the content 232px
back; the strip itself, or the `»` in the header, brings it back. It is the same control
and the same stored preference the old section panel used, so collapsing navigation
means collapsing navigation rather than collapsing one of two shapes of it.

**The strip is a handle, not a rail.** It is deliberately too narrow to navigate from: a
48px icon column for a list mixing modules *and* sections would be two ambiguous glyph
columns in one, which is the thing the two-tier shell was built to stop.

### Phones are untouched, on purpose

The compact bottom bar and its sheet are exactly as they were. A tree is a shape for a
pointer and a tall window — the seventy rows that make it worth having on a monitor are
what would make it useless in a sheet covering three quarters of a phone screen. The two
layouts now answer the same questions with genuinely different shapes, and the design
docs say so, so a later session doesn't "fix" the inconsistency.

### Under the hood

The tree's logic — building it, filtering it, ranking hits, encoding the collapsed set —
lives in `src/lib/navigation/` as plain functions with no React in sight, and ships with
its own tests. The nine per-module section lists stay next to the routes whose URLs they
build; the tree reaches them through a `SectionSource` port filled in at the composition
root, the same way repositories already arrive.

Two new icon slots (`chrome_tree_home`, `chrome_tree_filter`) are registered and
replaceable from Admin → Display Settings → Icons.

## 2026-09-25 — Saved SQL, an index board that opens up, and lyrics from the file itself

### [Admin] SQL Explorer: save a statement and load it back

The SQL Query tab now has a **Saved SQL** card. Name a statement, give it a description
and some tags, and it's there next time instead of being retyped or hunted for in
scrollback.

Saving under a name that already exists **replaces** that row — the dialog says so
before it happens. That's a deliberate trade: the list is addressed by name, and two
rows called "monthly totals" told apart only by a timestamp is a worse list than one
that got overwritten on purpose.

**Loading a saved query does not run it.** It fills the editor and stops; you press
Execute. This deliberately does *not* mirror the Tables tree's "Open in SQL", which
does run immediately — statements here aren't restricted to `SELECT`, since the tab
runs writes too, so a saved `DELETE` must not be able to fire on a single click from a
list.

Tags are stored as a comma-joined string rather than a table, because unlike the
Journal's tags these are never filtered on, renamed, or browsed — they're a label typed
into a dialog and drawn back as chips on one card.

Also from the terminal: `saved-sql list`, `show`, `save` and `delete`. There is no
`saved-sql run`, for the reason above.

**Needs migration 0112.**

### [Investments] The Indexes card opens up

Each row on the Indexes card now expands into a detail panel: the day range, the
52-week range drawn as a track with a marker showing where today sits in it, the 50-
and 200-day moving averages, the one-year change, the all-time high, and an intraday
sparkline.

These cost a second, more expensive provider call, so they're fetched only when the
card is expanded — the collapsed dashboard is as cheap as it was. Any symbol that can't
be enriched keeps the row it already had and draws an em-dash where the extras would
go; a failed second pass never costs you the first.

Coverage was measured rather than assumed across all eleven catalogue symbols: the
52-week range, both moving averages and the all-time high come back for all of them,
while the one-year change is missing for the three commodity futures. Two figures Yahoo
appears to offer are deliberately left out — `ytdReturn` is null on every symbol (it's
a fund field), and the all-time *low* is historically literal enough to read as a broken
row (the S&P's is 4.40, from the 1930s; crude oil's is -40.32, from April 2020).

**The sparklines are not comparable to each other.** Each scales to its own min and max,
and the windows differ — a 24/7 crypto series spans midnight to now, a US index spans
the opening bell. The card carries that caveat in a footnote.

### [Music] Lyrics from the file's own tags, before the internet

The player now reads embedded lyrics — ID3 `USLT`, FLAC `LYRICS`/`UNSYNCEDLYRICS`, M4A
`©lyr` — and prefers them over a lookup. Words already in the file are the better
answer: they're the ones whoever tagged this copy chose, they need no network, and they
can't match the wrong song.

Embedded tags are messier than "the words of a song" — plenty hold a full LRC document
with per-line timestamps and `[ar:…]` header metadata. Those are normalised away, while
section labels like `[Chorus]` and `[Verse 2]` are kept, since those are worth reading.

The panel now says where the words came from: *From this file's own tags* versus
*Matched on … from lrclib.net*. When both come up empty there's a Google search link —
a link rather than a fetch, deliberately.

### [Admin] Daily Quote: a way back to the list

**Administration → Daily Quote → All Quotes.** The listing screen existed but had no nav
entry: a group heading renders as a disclosure button and drops its own link, so the
only route in was the home dashboard's Daily Quote widget.

## 2026-09-24 — Clearing out the message queue, and a dedup rule that measures distance

### [Journal] Duplicate places: a real distance, not a grid square

The Merging & Dedup dialog decided two pins were the same place by rounding both to
three decimals and comparing the results for **exact equality**. That reads like a
110m tolerance and isn't one: it's a grid, and two pins either side of a rounding
boundary never matched however close they were. Measured over random pairs, it missed
**30% of pins 25m apart and 57% of pins 50m apart**.

That gap mattered more than the numbers suggest, because the entry importer groups on
*exact* coordinates — so near-but-not-equal pins are precisely the duplicates the
library actually accumulates, and precisely the ones the dialog couldn't see.

Distance is now measured between the two points. Coordinate cells are still used, but
only to decide which pairs are worth measuring, so a large library stays near-linear
rather than comparing every place against every other.

- **A "Within" slider**, 10m to 500m, defaulting to **75m** — under the old nominal
  110m, so the default scan is no looser than the old one claimed to be, only correct.
- **Blank-named places now pair on distance alone**, with each other or with a named
  place. These used to be skipped entirely, which hid the commonest duplicate in an
  imported library: a pin dropped by hand, then saved properly under a name. The cost
  is that several genuinely distinct address-only rows in one building can present as
  a group — visible in the dialog, where the reader declines it.
- Groups formed this way are labelled **"proximity"** rather than "name match", and
  head their group as *Unnamed places at one spot*.

### [Journal] The location picker refuses a place already on the entry

Adding a location to an entry now checks it against the ones already there, using the
same rule the dedup dialog uses — so two points the dialog would offer to merge are
two points the picker won't let you add. Coordinates decide it, not the name: the case
this stops is the same place arriving twice under two names, a pin dropped on the map
and then the library row for the same spot.

The refusal is a message above the tabs rather than a disabled button, because on the
library tab a row click *is* the add, so there is nothing to disable there. The draft
pin is left in place, so it's clear nothing was lost.

### [Journal] Map pins open a popup

A numbered pin on any journal map is now clickable, showing its number, name, address,
coordinates, and its category and tag chips — the same fields the list beside the map
shows. Pins that carry none of those stay inert, so single-pin maps behave as before.

### [Journal] An entry page has its navigation back

Opening a single entry rendered the screen with no module rail, no section panel and
no header — it had a "← Back to My Journal" text link instead. The page now renders
inside the same two-tier shell as every other journal screen, and the ad-hoc back link
is gone.

### [Admin] Message Queue: read the whole queue, and delete from it

**Administration → Message Queue** is a new screen listing every message the app has
filed — read and unread together, newest first, in a sortable grid with the source that
filed each one.

The bell in the header could only ever *mark* a message read, which keeps it forever. The
queue had no way to shrink, and nothing prunes it on a timer, so it grew for as long as
the monitors kept firing. This is the screen that clears it.

Two ways to remove messages, and both are permanent:

- **Tick rows and press Delete** — for the handful you've read and don't want kept.
- **Purge by age** — pick a window (older than 7 days, 30 days, 90 days, or a year) and
  clear everything behind it, keeping the recent ones.

Purging deletes read and unread alike: age is the only criterion. An unread message old
enough to fall inside the window goes with the rest — the purge is housekeeping, not an
inbox rule. The narrowest window is a day, so there's no setting that empties the table
outright.

**Deliberately no scheduled purge.** The sign-in log and the visit log each prune
themselves nightly on a fixed 90-day window; the queue doesn't. A notice you were meant
to read shouldn't delete itself on a timer, so clearing the queue stays something you do
on purpose — which is also why the window is a choice here rather than a number fixed in
code.

Also available from the terminal, as `messages list-all`, `messages delete <id…>` and
`messages prune <days>`.

## 2026-09-23 — A message queue for the whole app, and monitors that watch a ticker for you

### [Platform] Messages: the app can now tell you something after the fact

There is a **bell in the header on every screen**, with a count of what you haven't read.
Opening it gives you two tabs — **Unread**, and **Read message** for everything you've
already seen. Read one and it moves across; *Mark all read* empties the first tab.

Until now every notice the app produced was tied to a screen that happened to be open: a
progress line, a banner, a status message. Anything that happened while nobody was
looking was simply lost. That was fine until something started happening *on your behalf*
— which is what the monitors below do — and then it wasn't.

**It's one queue for the household**, not one each. Marking a message read marks it read
for everybody, the same way the holdings and the journal are shared rather than personal.

The bell is in the header on every screen because that's where this app puts anything
meaning the same thing everywhere. On the home screen, which hides its header, it moves
into the left rail rather than disappearing.

### [Investments] Monitors: tell me when this holding gets close to a number

Open any ticker and there's a **Monitor** button next to Consult AI. It opens a screen
where you set conditions on that holding, of three kinds:

- **Unrealized gain near an amount** — *tell me when I'm approaching $10,000 up on this.*
- **Unrealized loss near an amount** — and `0` is the one worth knowing about: *the bad
  one has nearly climbed back to break even.*
- **Unrealized gain near a percent of cost basis** — *tell me when I'm approaching 20% up
  on what I paid,* whatever that is in dollars.

"Near" means within 5% of the target by default, and you can tighten or widen that per
monitor. The percentage scales, which is why it's a percentage: 5% is sensible against a
$500 target and against a $100,000 one.

**Monitors run whenever prices refresh** — the dashboard's refresh button, the home
card's, the Positions grid's, and the overnight scheduled run. So one fires while you're
asleep and the message is waiting in the morning.

When a monitor comes true, two things happen: a **warning icon appears beside the ticker**
(click it to read what triggered, ✕ to close), and a message goes into the queue above.

**It won't nag.** A monitor that's true stays true on every refresh, so filing a message
each time would leave forty copies of one sentence in your queue. Instead a message is
filed once, when the value *crosses into* the band. The warning icon keeps showing for as
long as the condition holds, and the monitor re-arms itself when the value moves back out
— so the next crossing tells you again.

Two deliberate silences worth knowing. A ticker with **no recorded cost basis** never
fires anything: without knowing what you paid, an "unrealized gain" would be the entire
market value. And a holding deep in the red is **never treated as approaching a gain
target** it happens to be passing on the way back up from the wrong side.

Monitors are household-wide, like the holdings they watch, and both are also drivable
from the terminal (`npm run cli -- ticker-monitors`, `npm run cli -- messages`).

### [Investments] Watch lists: tell me when a ticker you *don't* own does something

Adding a ticker to a watch list now takes one more optional field — **"Watch ticker
for"** — beside Ticker, Shares and Added. Leave it on *Nothing* and a watch list behaves
exactly as it did. Pick one of six things and the app starts watching:

- **Price** — *tell me when it hits $100.*
- **Price range** — *tell me when it's between $10 and $15.*
- **Dividend** — *tell me when it pays one.* No value to fill in.
- **Split** — *tell me when it splits.* No value either.
- **Gain/loss %** — *tell me if it swings 20% either way* from what it cost when you
  added it.
- **Gain/loss price** — *tell me if it moves $10 a share* either way, same baseline.

The two swing kinds fire **in both directions**, because "gain or loss" is one question:
20% up and 20% down both get a message, and the message says which it was.

**Why this is separate from the monitors above.** A monitor watches something you own,
and measures against what you paid. A watch-list row is a ticker you're *considering* —
there's no cost basis, because you own none of it, so a price target is the only thing
there is to watch. Same bell, same no-nagging rule, different question.

A **Watching** column shows what each row is set to, and you can click it to change it in
place. Beside it, **Last Alert** keeps the sentence from the last time it fired. Changing
a watch resets it, so a new target's first crossing still reaches you.

**Dividends and splits only arrive on the scheduled refresh**, not when you press the
Refresh button — looking them up costs an extra lookup per ticker, and a press should
stay quick. If auto-refresh is off, those two kinds have nothing to run them.

Also drivable from the terminal (`npm run cli -- watch-lists`).

## 2026-09-23 — Stocks & ETFs becomes Investments, rules you can group, visits that explain themselves

### [Investments] The module formerly called Stocks & ETFs

**Stocks & ETFs is now Investments**, at `/modules/investments`.

The old name described the first two things the module tracked. It has since grown to
hold brokerage accounts, tax lots, dividend income and account performance — none of
which is a stock or an ETF — so the name had stopped covering its own contents.
"Investments" is the name that still fits whatever it gains next.

The rename went all the way down rather than stopping at the label. The URL, the
module's registry row, and the database prefix all moved: the seventeen `stk_` tables
are now `inv_`. That last part is the reason this is worth a release note rather than
a footnote — a prefix is a namespace, and leaving it reading `stk_` under a module
called Investments would have left the next person guessing which module owns a table.

**Old `/modules/stock-etfs` links now 404.** This was a deliberate choice over keeping
a redirect: a redirect is a second name for the same thing, and two names is what the
rename existed to end. Anyone with a bookmark or a home-screen shortcut needs a fresh
one.

Two things deliberately did *not* change. **Uploaded icons survive** — the module's
twenty-seven icon positions keep their internal ids, because those ids are what an
uploaded image is filed under and renaming them would have quietly orphaned every one.
And **nobody's access changed**: module grants are keyed to the module's row, not its
name, so the rename passed through them without touching a single permission.

The tables keep their own names under the new prefix — `inv_investment_accounts`
stutters, `inv_stock_positions` still says "stock". Renaming table bodies as well as
the prefix would have doubled the size of an already wide change to fix a cosmetic
complaint.

### [Expense] Group transaction rules by type

The Transaction Rules screen rendered every rule as one flat list. That works at five
rules; past about twenty it stops being a list and becomes a haystack, where
restaurant patterns, subscription patterns and one-off vendor corrections all sit at
the same level with nothing separating them.

Rules now carry a **Type**, curated under Expense → Meta Data, and the rules list
filters on it. The reader was already doing this grouping in their head — this stores
it so the screen can act on it.

Rules with no type are **Untyped** rather than hidden, so nothing disappears from view
by not having been filed yet.

### [Security] Why a visit was flagged

Administration → Security → Visits showed a red **Suspicious** pill and nothing else.

It now shows the reasons: "Identified itself as a scanner", "Also has failed sign-in
attempts". These are different enough events that what you'd do next differs, and the
screen previously gave no way to tell them apart without re-deriving the answer by eye
from the user-agent column.

This is not new detection. The reasons were already being computed on every visit and
then discarded before the row was written — the code that renders them as English had
been sitting there with nothing calling it. They are now stored and shown.

## 2026-09-22 — Several devices one dataset, and settings you can set for someone else

### [CSV Analysis] Drop many files at once, and compare them

Several CSVs from the same kind of device — every humidity meter, every power monitor —
now become **one dataset** in a single drop, instead of an import per file.

**Import Files** takes the whole batch at once. Every row records the file it came
from, and you can add up to three of your own columns describing each file: "Room" →
"Bathroom", "Basement". The value is suggested from the filename, so
`Master Bathroom_export_202609221408.csv` fills in as "Master Bathroom" with nothing to
type. Files whose columns don't match the rest are refused by name, with the column
that differs — these are meant to be the same kind of data, so a mismatch means a wrong
file rather than a schema to merge.

**Compare** answers what the pooling was for: combined and per-source average, median,
range, spread and missing count, ranked highest-first, with every source drawn on one
chart. Pick which label to group by, which measurement to summarise, and what to plot
it against.

Both are driveable from the terminal — `import-csv-files plan | create | append` and
`csv-source-stats` — which is how the figures get checked without a browser.

### [Admin] Edit anyone's preferences from User Management

**User Management** rows gain a **User Preferences** action. It opens the same screen
the person sees at My Account — avatar, password, favourite module, phone navigation,
weather location, clock and floating components — pointed at their account instead of
yours.

It is literally the same screen, not a copy of it: a preference added to My Account
appears here with no further work, so the two can't drift into disagreeing about what a
setting means. The heading names whose account you're editing, and a line under it says
so again, because every control below is identical to the one on your own page.

This is also how a reader gets a **dismissed floating component back**. Closing the
clock with `✕` is deliberately final on the window itself, so someone who dismissed
theirs and can't find My Account previously had no way to retrieve it.

Two things behave differently from the self-serve screen, on purpose. Setting someone's
password **signs them out everywhere**, since an admin doing that is either resetting a
forgotten password or locking out whoever currently holds it. And the **Layout** note is
omitted — it reports a cookie on the browser you're sitting at, so under another
person's name it would simply be wrong.

The favourite-module list is built from *their* module access, not yours. An admin
reaches every module, so offering your own list would let you set a favourite they can't
open — and a startup redirect into a module they can't reach is a dead end with no way
back to the screen that would fix it.

### [Journal] Location categories and tags can carry an icon

A saved place's categories are now recognisable at a glance rather than only readable.
Upload a small image per location category or tag in the Location Manager, and it shows
on the chips and becomes the face of the place's pin on the map.

This reverses an earlier call. Location categories deliberately had no icon, on the
grounds that a place's mark on the map is its pin and a second glyph would compete with
it. Reversed by request — the icon now *is* the pin's face, so the two are the same mark
rather than two marks arguing.

Existing categories and tags keep no icon and render exactly as before.

### [Charts] Fixed: the chart type picker ignored your first choice

Picking a different chart type from the gear did nothing the first time — you had to
pick it again for the chart to change.

The stored-preferences loader was keyed on the chart's own defaults, and the chart type
is one of them. So switching type re-ran the "restore what was saved" step, which
immediately overwrote the choice just made with the persisted one. The second pick
worked only because the defaults then already matched, so nothing re-ran. Restoring a
saved preference now happens once, on mount, which is what it always meant to do.

### [Charts] Aggregate lines are drawn boldly

The reference lines from a chart function borrowed the axis grey, which is tuned to
recede — so a figure you had explicitly asked for was nearly invisible. They are now
3px, long-dashed and near-black, with the label in the same ink. Several on one chart
each take a distinct dark hue, kept in a reserved ramp so an annotation can never
consume a colour the data series needs.

### [CSV Analysis] Build aggregate functions on the chart

Click **+ Add** on the Dashboard chart to define a function — average, minimum,
maximum, sum, count or distinct — over any column. **Calculate** shows each figure
beside its row, and anything toggled **Chart it** is drawn as a dashed benchmark line
across the plot. Define as many as you like; remove them individually.

The column list is filtered by what the function can actually take, so average never
offers a text column — but count and distinct do, because "how many different rooms
reported" is a fair question. Figures are computed over the rows the chart is showing,
so they always match what you are looking at. With **Split by** on, each function also
reports per source, and draws one line per room rather than one pooled average that
describes neither.

They are saved with the chart, as `chart_functions`.

### [Charts] Full screen, and phone-sized zoom controls

Every configurable chart gets a **full screen** control — it opens on the real
fullscreen stage, with an ✕ to come back. On a phone the zoom controls are now icons
(`−`, `+`, `⭮`, `⛶`) instead of full-width buttons: four of them plus the gear could
not share a row, and wrapping pushed the chart itself off the first screen.

### [CSV Analysis] The Dashboard chart can split by source

A pooled dataset now gets a **Split by** picker on the Dashboard chart: each room, or
each device, becomes its own line instead of all of them sharing one. It defaults to
splitting, because the unsplit view of pooled data is actively misleading — every
device's readings alternate along a single line, which looks like wild swings rather
than several steady rooms.

Two devices reporting the same timestamp line up on the axis; a device that missed a
reading leaves a gap rather than dropping to zero. Scatter is withdrawn while
splitting, since the split axis isn't the numeric one scatter needs. The choice is
saved with the chart.

### [CSV Analysis] Three ways imported data was being lost, fixed

All three predate this work and were found while building on top of it.

**Editing an entry defaulted to Overwrite**, which drops and recreates the table. Adding
a second file to an existing dataset — without noticing the radio — destroyed every row
already imported *and* any extra column added to hold a per-file value. Editing now
defaults to Append; Overwrite is still there, as an explicit choice.

**A column type was inferred from five rows.** A humidity column whose first five
readings happened to be whole numbers was typed as an integer, after which every
fractional reading silently became empty. Both import paths now sample up to a thousand
rows while still showing five.

**A timestamp was shifted into UTC.** `2025-03-13 14:08:00` was read as local time and
stored as `18:08Z`, so a twice-daily sensor log lost the time-of-day pattern it existed
to record — and the shift wasn't even constant across a daylight-saving boundary. A
device export carries no timezone, so the time is now kept exactly as written.
**Already-imported rows were not changed**; only new imports are correct.

Also fixed: renaming a column you had just added blanked the value typed for it, and
then refused to save because the value was missing.

## 2026-09-21 — Who came knocking

### [Admin] Security becomes two tabs: Login and Visit

The sign-in log could only ever answer half the question. It records people who reached
the sign-in form and *typed something* — so a scanner that requests the site root and
leaves, or a stranger who opens the URL and never tries a password, produced no row
anywhere in the database.

**The Visit tab records logged-out arrivals at the site root**, with the IP address, the
browser string, and where they came from. A signed-in arrival writes nothing at all, so
every row is, by construction, somebody who was not you at the moment they arrived. It is
deliberately not a general access log: on a public hostname that means logging every
static asset and every chunk, which is thousands of rows a day answering a question nobody
asked.

**Grouped by week, then by day**, newest first, with visit counts, distinct-address counts
and a suspicious count on each header. The current week and today start expanded; older
weeks are history you open on purpose.

**Arrivals are scored as normal, worth a look, or suspicious.** The signals are a missing
or command-line user agent, a named scanner, a burst of arrivals from one address, an
address that has knocked repeatedly and never once tried to sign in, and — the serious one
— an address that also appears in the failed-sign-in log. A scanner or a correlated
sign-in failure is damning on its own; anything else needs corroboration, so a lone `curl`
is *worth a look* rather than an alarm. That asymmetry is the point: a flag that fires on
everything trains you to ignore it.

**An allowlist silences your own traffic.** Tick any visits and choose *Always trust these
IPs* — the addresses are vouched for, and their past arrivals are re-scored on the spot, so
yesterday's red rows go quiet too. Removing an entry re-flags them. Crucially, allowlisted
visits are **still recorded in full**: vouching hides the alarm, never the evidence, because
the one thing a compromised "known good" address must not do is become invisible.

**Both tabs now have checkboxes and a bulk Delete**, for an admin who has read specific rows
and wants them gone. The 90-day prune still handles routine ageing.

**The home screen warns about unreviewed suspicious visits**, admins only, beside the
existing failed-sign-in banner — and only for *suspicious*, never *worth a look*, since a
public hostname is scanned constantly and a daily banner is a banner you stop reading.

**One caveat stated everywhere it matters:** behind the NAS reverse proxy the IP comes from
`x-forwarded-for`, which a direct caller can forge. It is a hint about where to look, never
proof of who someone is, and it is never used to decide access.

## 2026-09-20 — A place you save once, and a file you can open

### [Journal] Build the location library out of the journal you already wrote

A brand-new location library is an empty one, and a journal with years of entries already
holds every coordinate worth putting in it. **Create locations from existing journal
entries** in the Location Manager turns the second into the first.

It scans every coordinate on every entry, groups the duplicates, and creates one place
per distinct point — with a `Progress3D` bar reading *"37 of 312 places"*.

**Duplicates collapse on an exact coordinate match**, and the coordinate is stored exactly
as the entry held it — no rounding. A place picked once and re-used across forty entries
was *copied*, so those rows hold identical numbers and become one. Two readings a few
metres apart stay separate: merging them is a guess the reader can't undo, while a visible
near-duplicate row is one click to delete. Wrong in the safe direction.

**The entry's place name becomes the description** — that field is where you already wrote
what the place was, and it would otherwise stay stranded on the entry. Every distinct value
is kept, most common first (`"Home; Mum's"`), because both are things you typed. The name
comes from the most common location name, not the first: a place renamed once and then used
thirty times should arrive under the name it carries thirty times.

**Addresses are looked up, on by default.** Nominatim allows one request a second and bans
bulk geocoding, so the modal states the cost before you start ("about 5 minutes for 312")
and a checkbox turns it off for a near-instant run. A lookup that fails — offline,
rate-limited, a point in open ocean — leaves the address blank rather than losing the place.

**Idempotent, and interruptible.** No job table: the run is a client-chunked loop over a
batch action, the same shape the expense cleanup runner uses. Each batch recomputes what is
outstanding, which means the run cannot double-create, **Stop** keeps everything already
written, and running it again picks up exactly where it left off. Every contributing entry
location is linked back, so those entries now read as having picked the place.

The grouping is pure and lives in `src/lib/journal-locations/import-from-entries.ts` with
36 colocated tests across it and the run loop — including the junk coordinates the CSV
importer is documented to accept (`12234.44, -2334.333`), which are skipped rather than
allowed to fail the whole import.

No migration; 0101 already had everything. Also `journal-locations --import-from-entries
[--no-addresses]`, driving the same use-case from a terminal.

### [Journal] A location library, and a map of all of it

Adding a location to an entry meant searching Nominatim or hunting the map for the same
coffee shop a fourth time. Coordinates piled up in entries with no way to organise them
and no way to see them together.

There is now a **Locations** group in the section panel with three screens:

- **Location Manager** — saved places, each with a name, description, address,
  categories and tags. Search matches name, description *and* address; the filter chips
  AND together. An overview map above the list carries a numbered pin per row.
- **Location Map** — every saved place on one map, narrowed by category and tag, with a
  numbered legend beside it so a pin reads back to a name.
- **Location Meta Data** — the place categories and tags.

The entry form's location picker grew a second tab, **From location database**: search
the library, click a place, done.

**The library is the source; the entry keeps a copy.** This is the decision the whole
feature rests on. Picking a place copies its coordinates and name onto the entry exactly
as before, and records `saved_location_id` as *provenance* rather than as a join the read
path follows. Three consequences, all of them the point:

- Correcting a library row's coordinates (the pin was 40 m off) does **not** silently
  relocate every entry that ever used it. An entry records where you *were*.
- Deleting a place never removes a location from an entry's history — `ON DELETE SET
  NULL`, so the entry keeps its coordinates and simply stops pointing anywhere.
- The CSV and ICS importers needed **no change at all**. The new column defaults to
  `NULL`, which is also what every location written before today reads as.

The cost is that an entry's copy of a name can drift from the library's after a rename.
That is the intended reading — the entry says what the place was called when it was
written — and the manager shows a usage count so a rename's blast radius is visible.

**Location categories and tags are their own lists**, not the entry ones. An entry's
categories say what the *writing* is about ("Travel", "Work"); a location's say what the
*place* is ("Restaurant", "Trailhead"). One shared list would have put every entry tag
into the location filter and every place category into the entry form's.

**Its own library module**, `src/lib/journal-locations`, rather than more files under
`src/lib/journal`: it owns its own five tables and its own repository, and depends on
nothing in `journal` — the coupling runs the other way. Thirty colocated tests against an
in-memory fake.

**No new dependency and nothing metered.** Nominatim and OpenStreetMap tiles were already
in use for the entry map, Leaflet was already installed, and the reverse-geocode only
fires when a person clicks.

Migration `0101_create_journal_location_library` adds five tables and one column. Two new
hand-drawn glyphs came with it — `pin` (one place) and `map` (many at once) — and four
icon slots. Driveable from a terminal as `journal-locations`, like every other use-case.

### [Journal] Entries is one screen with two tabs, and the section panel reads as cards

**Log is now a tab of Entries rather than a section of its own.** Main is the filter
dropdown and the entries it narrows; Log is the same activity list it always was. They
were always two views of one table, and the section panel was carrying the distinction.

**The split is decided on the server, not in the browser.** `withLogCondition` ANDs
"carries / does not carry Log" onto the reader's filter as a *separate group*, re-applied
on every re-query. A saved filter joining its own conditions with OR would otherwise
swallow the test and leak logged activities onto Main.

`journal_section_log` kept its id — the slot moved from the section panel to the tab label
rather than being retired, because the id is persisted in `ico_slot_overrides`. `Tabs` now
takes a `ReactNode` label so the tab can carry its `SlotIcon`.

**Each group in the section panel is its own embossed card.** A heading and its children
were separated only by indentation, the weakest signal available in a 240px column —
Administration's *Configuration* group read as six unrelated links. The group row and its
children now sit in one `.card-embossed` container, tied together by a hairline spine and
elbow, all of it `aria-hidden` decoration over unchanged accordion wiring. Compact doesn't
get the cards: the bottom sheet is already a card, and boxes inside a box read as clutter.

### [Tools] A CSV file browser, beside the SQLite one

The Tools module's second utility. Upload a delimited text file — `.csv`, `.txt`, `.tsv`,
`.tab`, `.psv` — and work with its rows in the same `DataGrid` the rest of the app uses:
read, bulk-edit, delete, export it back out.

**Two steps down the screen, not three.** The SQLite browser makes you pick a file and
then a table; a delimited file *is* one table, so that step doesn't exist here.

**The rows go into a SQLite sidecar at import, not back into the text.** Editing a cell in
a 400 MB CSV would otherwise mean rewriting the file, and paging it would mean re-scanning
from byte zero every time. The original upload is kept untouched and unrewritten, so the
bytes as they arrived are always recoverable, and `--export` reassembles the file from the
sidecar — edits and all — using the delimiter it came in with.

**The delimiter is sniffed, and correctable.** A misread file is one dropdown away from
right rather than a re-upload, and `--no-header` covers the file whose first row is data.

Uploads stream through their own route rather than a server action, so the 4 MB action
body limit doesn't apply — the cap is the admin-set one under Configuration → Application,
the same value the SQLite browser enforces.

Migration `0100_create_tool_csv_uploads` adds one metadata table; both artefacts live in
the workspace folder, never in the database. The logic is `src/lib/csv-file-browser/` with
colocated tests over an in-memory fake, and it drives from a terminal as `browse-csv`.

### [Journal] Find the category or tag you came to edit

Configuration → Meta Data now has a filter box above each list. A journal that has been
running a while carries a couple of hundred tags, and editing one meant scrolling for it.

It matches **name and description** — a tag is as often remembered by what it's for as by
what it's called — and narrows on each whitespace-separated term, so `work trip` keeps only
the rows matching both. A `3 of 214` count sits beside the box while filtering, and a list
the filter has emptied says so in its own words rather than borrowing the "None yet." that
means the taxonomy is genuinely empty.

Client-side only: both lists already arrive whole, so there is nothing to fetch and nothing
to persist. The matching is the existing `matchesSearch` from `src/lib/shared/table.ts`,
which is what the DataGrid's search box has always used.

## 2026-09-19 — Fall asleep to the music

### [Music Library] A sleep timer on the player

The player had no way to say "stop after a while". Falling asleep to an album meant
either leaving it playing all night or getting up to close the bar.

The player bar's desktop arm now carries a **moon button** beside the queue control. It
opens a small panel of presets — 15, 20, 30, 45 minutes, 1, 2 and 4 hours — plus an
hours-and-minutes pair for anything else, capped at twelve hours. Once armed, the button
itself becomes the countdown. At zero the player calls the same `stop()` the Close button
does: audio pauses, the bar disappears, **and the queue survives** — closing the player
and throwing away a sixty-track queue have always been different intentions here.

**Held as a deadline, not a countdown.** The obvious implementation decrements a number
once a second, and it is wrong: an interval in a backgrounded tab is throttled to as
little as once a minute, so a phone with the screen off would have played well past the
time that was set. Comparing a stored deadline against the clock each tick means a
throttled tab is merely *late to notice*, and still stops at the right moment.

It is a **wall clock** — it keeps counting while the music is paused. Pausing to answer
the door should not extend your night.

**Where it lives.** The deadline and its interval are in `MusicPlayerProvider`, next to
the `<audio>` element and for the same reason: a component that unmounts when you
navigate cannot be trusted to hold a timer. The new `MusicSleepTimer` component is the
panel and the button, and owns nothing but its own open state. The arithmetic — what a
duration means, when a timer has expired, how a countdown reads — is in
`src/lib/music/sleep-timer.ts` with a colocated test, because every one of those has an
edge worth pinning: an emptied number field arrives as `NaN`, a mistyped `99` in the
hours box, and the boundary where the timer fires.

**In memory only.** Navigating between modules keeps it; a reload clears it. No
migration, no new table — the same call the restored queue makes when it comes back
paused rather than playing.

**On a phone** the compact bar shows the countdown in place of the artist line and no
button: there is no room for a fifth control at 375px, and the bottom edge is already
shared between the bar, the section nav and the player. The control itself is on the
player screen, which is the primary place to set one narrow.

## 2026-09-19 — The indexes board gets its icons, and history plays itself back

### [Stocks & ETFs] Each market index now carries its own icon

The indexes board identified every index by its provider symbol — `^GSPC`, `GC=F`,
`DX-Y.NYB` — which is precise and unreadable. Each row now carries the icon of the body
that publishes the index, fetched once and cached.

**A new table rather than a column on `stk_ticker_logos`** (migration 0099,
`stk_index_logos`). The two are keyed by different things and filled from different
services: a ticker is a company and has a stock-logo endpoint, an index is not, and its
icon comes from the website of whoever publishes it. Sharing one table would also have
forced every index symbol through the ticker validator, which none of them pass.

Same BLOB-plus-mime-type shape as the ticker logos and user avatars, served by its own
route (`/api/stocks/indexes/[symbol]`) so the bytes never bloat a page payload. A row
with a `NULL` image is a **negative cache** — "we looked and there wasn't one" — with
`fetched_at` so it can be retried after thirty days rather than never.

### [Stocks & ETFs] Play the portfolio history back as an animation

The Portfolio History chart drew every captured day at once. It can now replay that same
history — one frame per day, week, month or year — so the curve draws itself forward.

**Every frame is a real recorded close, never an interpolation.** A period is represented
by the last day actually captured inside it: if the week ending Friday was only captured
through Wednesday, Wednesday's close is that week's frame. That keeps the animation honest
about a history with gaps, which this one has — a snapshot exists only for the days
someone pressed refresh.

The bucketing arithmetic is in `src/lib/stock-dashboard/playback.ts` with a colocated
test; weekly buckets are ISO weeks keyed by their Monday and parsed as UTC, so the
runner's timezone can't shift a date across a day boundary. The number itself is the new
`BigValueReadout` component — for a value that changes on its own and is the thing being
watched, rather than a static figure in a grid of tiles.

## 2026-09-18 — Keep or file a photo from a journal entry

### [Journal] The photo viewer had no heart and no `+` menu

Opening a photograph from a journal entry — *show photos*, then a picture from the list —
gave the full viewer: the stage, the film strip, the slide show. But no favourite heart
and no "add to album" button, while the very same photograph opened from Picture Gallery
had both.

Nothing was broken. `PhotoViewer` renders those two controls **only when the callbacks
that drive them are supplied**, deliberately, so a caller with no notion of favourites
gets a viewer with no heart rather than a dead one. The journal's path into the viewer
(entry → `JournalPhotosHost` → `PhotoOfTheDay` → `PhotoViewer`) passed four props and
stopped, so both controls were correctly suppressed. There has only ever been one viewer
component; what differed was the wiring into it.

`JournalPhotosHost` — already the one place allowed to bind journal photo actions, since
`src/components/` may not import a server action — now also binds the favourite pair and
the album trio, reusing the `useAlbumFiling` hook the gallery's own screens use.
`PhotoOfTheDay` forwards them verbatim and adds nothing.

**The part worth knowing about: six actions now authorise on a session rather than on the
Picture Gallery grant.** Favouriting and album-filing were gated on
`requireModuleAccess("picture-gallery")`, which would have given a Journal-only reader a
heart that throws on click. Rather than hide the controls for those readers, the guard
moved to `requireUser()` on exactly the six the viewer needs — two favourite actions,
four album ones.

That is a real access-control relaxation, and these are the reasons it is the right one:

- `sys_fav_photo` carries the **platform** prefix, not `pho_`. It predates the module,
  and `modules.md` already said Picture Gallery *owns nothing* for that screen.
- The grant was not protecting anything. `/api/journal/photos` serves the bytes of any
  archive photograph to any signed-in reader — a session check and a path schema, no
  module grant. A reader who can already see the picture gains only the ability to record
  a path they were handed.
- No new filesystem reach: every one of the six still validates through
  `favPhotoPathSchema` / `isSafeRelativePath`, the same refinement guarding the image
  route.

Album **management** — rename, reorder, delete, remove photos, read one album whole —
keeps the module grant. Widening those would open POST endpoints no viewer asks for, so
`gallery-album-actions.ts` now carries a comment saying which half a new action belongs
in.

## 2026-09-18 — SQLite uploads over 4 MB actually work

### [Tools] The file browser's 50 MB limit was unreachable

Uploading anything over about 4 MB failed with a framework error — `Body exceeded 4mb
limit`, HTTP 413 — before a line of the module's own code ran. The 50 MB cap the screen
advertises was never reachable.

The cause: uploads went through a **server action**, and Next caps an action's body at
`serverActions.bodySizeLimit`, which this app sets to 4 MB. The module validated the
size *after* the framework had already parsed the body, so its own limit and its own
error message never got a turn.

Uploads now go to a **route handler** (`POST /api/tools/sqlite-browser/upload`), which
has no such cap, and the body is **streamed straight to disk** rather than buffered.
Three things fall out of that:

- The cap is enforced **as the bytes arrive**, so an oversized upload costs the disk the
  cap rather than the sender's whole file, and returns a 413 that says so in the app's
  own words.
- The server never holds a 50 MB file in memory — which on the NAS is the difference
  between working and swapping.
- A client that hangs up mid-upload leaves no truncated file behind; the partial write
  is removed.

Raising `bodySizeLimit` to 50 MB was the one-line alternative and was rejected: it would
apply to **every** server action in the app, and would still buffer each upload whole.

Also fixed alongside it: **the file list didn't refresh** after an upload or a removal.
The server revalidated but the client never refetched, so a newly uploaded file only
appeared after a manual reload.

Verified end to end with a 6.4 MB database — streamed, opened, 60,000 rows counted, rows
deleted by rowid and written back — plus an over-cap upload confirmed to abort and clean
up after itself.

### [Tools] The upload limit is now a setting

An administrator sets it at **Configuration → Application**, in megabytes. It lives with
the Tools module's settings and is read on every upload, so a change applies to the next
one rather than the next restart — and the CLI reads the same value, so the two can never
disagree about what is too large.

Admin-only rather than a control in the module, because it governs how much of the NAS
volume a single upload can take: a system resource limit rather than a per-reader
preference. Allowed range is 1 MB to 5 GB. The ceiling is there so a typo — 5000 where
500 was meant — can't fill the volume.

The two validation paths deliberately behave differently. Typing an out-of-range number
into the admin box is **rejected**, with a message, because being told beats being
silently corrected. A value read back from storage is **clamped or defaulted** instead —
the same row is reachable from the generic key/value editor on the Modules page, and a
hand-typed `lots` should fall back to the default rather than break uploading for
everyone.

### [Tools] The default upload limit is now 1 GB, not 50 MB

The 50 MB cap was a planning-stage guess, and the first real file it met was
MyHomeBase's own database at 89 MB — so the tool failed the most obvious thing anyone
would try it on, and did it with a correct-but-unhelpful "larger than the 50 MB limit".
That episode is what prompted making it configurable at all.

Because the upload streams, this bounds **disk in the upload root, not memory**: the
89 MB file measured 0.2 seconds with the process heap going *down*.

Nothing hardcodes the figure in copy any more. The dropzone label, the instructions and
every error message render the *configured* value through a shared `formatCap`, which
also means a gigabyte-scale cap reads as "1 GB" rather than "1024 MB".

**No migration.**

## 2026-09-17 — A Tools module, opening with a SQLite file browser

### [Tools] A new module for standalone utilities

A tenth module, **Tools** — a home for small self-contained utilities that belong to no
other module. It opens with one, and the Dashboard lists what is available.

### [Tools] SQLite File Browser

Upload a `.db` file and look inside it. Its tables and views are listed with row counts;
picking one opens it in the standard result grid, so the search box, per-column filters,
sortable headers, column show/hide and CSV export all come for free.

Rows can be deleted **one at a time** with a button on the row, or **several at once** by
ticking checkboxes and using *Delete selected* in the toolbar. Both confirm first, and
ticking the header checkbox covers everything the current filter matches rather than just
the visible page.

Five decisions worth knowing:

- **The uploaded file is opened over its own connection, never the app's.** The reader
  holds no database at all — every method takes a path and opens it for the length of one
  call. That is deliberately unlike every other repository here, and it is what makes it
  structurally impossible for a table name from this screen to resolve against
  `myhomebase.db`. Connections close in a `finally`, because a file left open would be
  locked and you could then not delete your own upload.
- **The bytes live on disk, not in a BLOB.** An upload is up to 50 MB *and gets written
  to*, so a BLOB would mean reading 50 MB out of the app database, writing it to a temp
  file for the driver to open, and writing it all back — on every single-row delete. The
  workspace folder is `MYHOMEBASE_TOOLS_UPLOAD_ROOT`, defaulting to `tool-uploads/`
  beside the database.
- **Deletes are real and permanent, and rows are addressed by `rowid`.** The uploaded copy
  is scratch space, so a delete button that only pretended would be the wrong design. Row
  *position* is unusable as an address — the grid sorts and filters, so the third row is
  not the third row for long.
- **A view has no rowid, and neither does a `WITHOUT ROWID` table.** Those are marked
  read-only and the delete controls are not rendered at all, rather than offered and then
  refused.
- **A mis-picked file is rejected at upload.** The 16-byte SQLite header is checked before
  anything is recorded, and the stored file removed again if it fails — otherwise a
  spreadsheet would become a list entry that only broke when you clicked it.

Uploads are **shared** with everyone granted the module, recording who brought each one.
Deleting a user account cannot delete files other people are working with.

Wiping the upload folder is supported rather than a corruption: every read checks the file
is still there and reports *"upload it again"* instead of surfacing a driver error.

Reachable from the CLI as `browse-sqlite`, plus `--upload <path>`, `--db <id>`,
`--table <name>`, `--delete "4,9"` and `--remove`. The row listing prints the rowid first,
so ids copy straight back into `--delete`.

Narrow: sections in the shared bottom bar, nothing custom. The file and table lists stack
above the grid below 1024px, and the grid swaps itself for its card layout, carrying the
checkboxes and the bulk action with it.

**Two migrations** — `0097_create_tool_uploads` adds `tol_uploaded_databases` (metadata
only, one new `tol_` prefix), and `0098_seed_tools_module` registers the module. **A newly
seeded module is granted to nobody**: admins see it by role, everyone else needs a grant in
*User Management*.

## 2026-09-17 — Calendar import can stop and show you the day first

### [My Journal] Review existing entries before importing from a calendar

**Preferences** gains a checkbox: **Review existing journal entry before import from
Calendar**. With it on, the Calendar Import section no longer writes as soon as you hit
Import. It first looks up what the journal already holds on each date the ticked events
would land on, and shows you those entries — date, time, title and an excerpt of the
content — with a choice per date: **Import**, or **Don't import &lt;date&gt;**.

Declining a date drops **every** ticked event on it, which is the decision the dialog
actually offers. "Don't import 2026-03-14" means that whole day is left alone, not that
one clashing event is dropped.

**Only dates that already have an entry are shown.** A date the journal has never seen
needs no decision, so it imports straight through and is reported as a count instead of
a row you have to dismiss. On a fresh calendar the dialog therefore never opens at all —
the preference costs nothing until it has something to tell you.

Why this exists alongside the importer's own duplicate check: the two answer different
questions. The importer matches each event on its calendar **UID**, so it already knows
whether *that event* was imported before, and refreshes it in place. What a UID cannot
tell it is whether you wrote something of your own that day. That is the question this
asks.

The decision is enforced by **narrowing the selection** before the importer runs, not by
a branch inside it — so a date you declined is unimportable by any route, including a
future caller that doesn't know the review exists.

Defaults to **off**: the import ran straight through before this existed, and a
preference that changes what a button does should be asked for rather than arrive
switched on. It travels with a metadata backup, like the handwriting size and unlike the
photo folder.

The CLI gets the same use-case: `import-journal-ics --review` prints the report and
writes nothing, and `--skip-dates 2026-03-14,2026-03-15` is the terminal peer of
declining a date.

**No migration** — the preference is a new key in the existing `sys_module_settings`
table, exactly like the handwriting size.

## 2026-09-15 — A floating layer over every page, and a NAS that tells you why it didn't start

### [Platform] Windows that float over the page, not in it

The home screen's **Clock card** is gone, and in its place is a **floating layer**: a
set of small windows that live *over* every page rather than inside one of them. Three
ship with it — the **Clock**, a **Calculator**, and a **Scratchpad**.

The Clock card was the thing that prompted it. A clock is useful on every page and it
was reachable from exactly one, competing for a dashboard slot against cards that
actually summarise something. Widening the dashboard wasn't the answer; the clock didn't
want to be a card at all.

Each window has **three** states, and they are deliberately three rather than an
`isOpen` pair:

- **open** — the window card is up, over the page
- **minimized** — shrunk to a small puck in a screen corner, still running
- **closed** — gone, and only your own Account screen brings it back

Minimizing is "get out of my way for a moment", the gesture the music player bar already
models. Closing is "I don't want this." Folding them into one flag would mean dismissing
the clock for a minute loses it for good, or that closing it keeps handing it back.

Nothing appears unbidden: **all three ship disabled**. A floating window that shows up
over every page after an upgrade is a worse first impression than one nobody has found
yet. An admin turns a component on for the household under **Admin → Display settings →
Floating components**; each reader then decides individually whether they want it, and
where. Window positions, sizes and minimized pucks are remembered per person, and pucks
stack into corner slots so two minimized windows can't land on top of each other — or on
top of the music player, which already owns the bottom edge.

Retiring `clock` from the dashboard catalogue needed **no migration**: a stored
`home_widgets` value still naming it is dropped as an unknown id, which is what that
resolver was already built to do.

#### The Clock, now with a face

The floating Clock does what the card did — date, weekday, ISO week, a ticking time
from *your* browser rather than the server's, and the weather where you are — plus an
**analog face**, switchable per person. The hour and minute hands **sweep**: at 6:30 the
hour hand sits halfway between 6 and 7, not squarely on the 6, which is the detail a
naive `hours × 30` gets wrong and which reads as a broken clock the moment you look at
it. The second hand doesn't sweep — the face repaints once a second, so a fractional
angle would only ever render as the same jump, and sub-second repaints would cost an
order of magnitude more timer for something nobody watches that closely.

#### The Calculator, with a tape

A scientific calculator: trigonometry, logs, powers, parentheses. Minimized, its puck
shows the last result, so it doubles as a readout. Completed calculations go to a
**history tape** — `sys_calculator_history` (migration 0095), the newest 50 per person.

The tape stores the **formatted result string**, not a number. What you want back when
you revisit a calculation is what the display said, and re-deriving that from a float
re-runs the formatting decisions — precision, exponent threshold, trailing zeros — and
can disagree with the row you're looking at.

#### The Scratchpad, shared tabs and private notes

A notepad over every page. Notes save as you type. The split is the interesting part:
the **tabs are household-wide** and an admin configures them (**Admin → Display settings
→ Scratchpad categories**, seeded with *Ideas*, *Shopping*, *Work*), while the **notes
inside them are yours alone** — `sys_scratchpad_categories` and `sys_scratchpad_notes`
(migration 0096). A shared vocabulary for where things go, without a shared inbox.

Both new tables are `sys_`, not new three-letter prefixes. A floating component is
platform furniture — available on every page, owned by no module — and history is the
calculator's *entire* domain, so a `clc_` namespace would be a namespace with nothing
else to put in it. A prefix has to still fit the second table, and there isn't one.

#### Icon slots

Three new slots under a **Floating components** group: the clock, calculator and
scratchpad window headers, plus one for the new admin section. The clock's slot keeps
its old id `homescreen_card_clock` even though it no longer badges a home-screen card —
ids are persisted in `ico_slot_overrides`, so renaming one orphans an icon an admin
already uploaded. The label and description moved with it; only the id is frozen. The
calculator defaults to `grid`, since no baked icon set draws a calculator and a keypad
*is* a grid of buttons; the scratchpad got `note`, which the sets already draw as a
sticky note with the corner turned up.

### [NAS] A startup crash that says what broke

A build that crashed on startup used to show DSM's generic **"cannot connect"** — which
says nothing about the cause — and finding out meant SSH or SMB to read `app.log`.

Worse, `start.sh` couldn't tell a crash from a healthy start: `nohup … &` reports the
forked PID whether or not the process survives, so a build that died a second later
looked identical to one that came up. The every-minute task saw a PID file, concluded
the app was up, and never tried again.

Two pieces fix it. **`port-probe`** actually connects to port 3000 after a launch, so
"did it come up?" is answered by a client connecting rather than by a PID existing — a
real connect, not `netstat` scraping, because matching `:3000` also matches port 30001
and matches a *remote* `:3000` in an ESTABLISHED row, and either would report a dead app
as healthy. And a **startup-failure fallback server** holds port 3000 when the app can't,
serving the tail of `app.log` as a readable page with a plain statement that it is not
the app, plus a diagnosis where the failure is recognisable.

The fallback keeps its PID in a **separate file** from `app.pid`, which is the load-
bearing detail: the "already up?" check reads `app.pid`, so keeping them apart is what
lets the fallback hold the port while the script still concludes the app is down and
keeps retrying. One shared PID file would make a crash-looping build look healthy
forever. It's stopped before every start attempt, since a fallback still holding the
port would cause `EADDRINUSE` and become the very failure it exists to report.

It has **no dependencies** beyond `node:net` and the standard library, and borrows
nothing from the app — no theme tokens, no Tailwind, no webfont, no imports. A native
module built for the wrong Node ABI is one of the failures it's meant to report, and
anything it pulled from the app bundle would be another thing that could fail on the one
screen that has to work when everything else has. Every log line it prints is escaped:
the page is served without authentication — it can't check a session, the database may
be the broken thing — so escaping is all that stands between a crafted log line and
script execution on the app's own origin.

A **failed migration** now serves its reason here too. That branch deliberately leaves
the app down, so without the fallback the only symptom was a proxy error while the
migration error sat unread in `app.log` — the exact case where the cause is already
known and just needs showing.

### [Journal] Jump to the next day that has an entry

The calendar's **«** and **»** buttons now jump to the nearest day that actually has an
entry, instead of stepping through empty ones.

This can't be answered from the grid the calendar is already holding: that grid is one
period's worth of entries, and the point of the jump is to cross an empty stretch that
may be longer than the period. Pressing **»** in a month with nothing after the 3rd
should land on the next entry even if it's four months out. So it asks the database for
a single indexed row rather than loading ranges and scanning them.

The search is **strict** — the starting day is never its own answer — so pressing **»**
twice from a day that has an entry walks forward two entry-days rather than sticking on
the first.

### [Admin] Delete deployment records in bulk

The deployment log can be cleared in batches instead of one row at a time. It's one
statement, not a loop, so a batch is atomic: a bulk delete that half-applied would leave
you unable to tell what you still have. It reports how many rows actually went ("6
records deleted") rather than whether every id was present — ids that match nothing
aren't an error.

### Also

- **CLI**: `calculator` and `scratchpad` commands, so both new features are drivable
  from the terminal on the same footing as the web app.
- The **Account screen** gained the per-person floating controls: which components you
  want, digital or analog for the clock, and a way to bring back one you closed.

## 2026-09-14 — A transaction knows its account, an AI consult per ticker, and candlesticks for today

### [Stocks & ETFs] The Fidelity buy that landed on the Chase position

A transaction carried no account — only a free-text **brokerage firm** string from
migration 0038. A position, though, is keyed `(account_id, ticker)`. So the Record
Transaction card's *also update positions data* option had to work out which holding a
trade moved, and it did that by counting holdings of the ticker: none refused, two or
more asked you, and **exactly one was assumed to be the right one**.

That last branch was wrong whenever the trade happened somewhere else. Hold BMY in
Chase only, buy 10 BMY at Fidelity, tick the box — and the 10 shares were added to
**Chase**, silently, with a successful save. The firm name that would have contradicted
the assumption was on the same form and was never read: it wasn't a parameter to
`resolveTargetPosition`, and nothing compared it against `stk_investment_accounts`. A
sell was worse, decrementing the wrong account or raising an oversell error naming an
account you'd never traded in.

"One candidate" was being treated as "no ambiguity". Those aren't the same thing: one
candidate means *one position exists*, not *this trade belongs to it*.

#### The account is a column now, not a guess

**`stk_stock_transactions.account_id`** (migration 0094) stores which account a trade
belongs to, and the resolver requires it: given an account, the holding must be in
*that* account, and a holding elsewhere is a new `wrong-account` failure that names
where the ticker actually is held rather than falling back to it. Applying a trade with
no account is refused up front — that was the state that made the app guess.

`brokerage_firm` **stays**, for the reason migration 0038 gave for preferring text to a
foreign key: the firm a trade executed at is a fact about a historical event and must
survive an account being renamed, closed or deleted. So the two columns say different
things — the firm is what the broker called itself, the account is which of yours it
was. The backfill sets `account_id` only where the recorded firm string already matches
an account name, case- and whitespace-insensitively; anything else stays **Unassigned**
rather than being guessed at, and is re-attributable from the Transactions table.

#### Imports resolve the firm column to a real account

The CSV importer reads a mapped **Account name** or **Account ID** column, and falls
back to the **brokerage firm** column — which is what broker exports actually carry.
That text goes through the same account-matching step the Account Performance import
already used: explicit choices from the matching dialog first, then a case-insensitive
match against your account names, so a file whose Brokerage column already reads
`Chase` needs no manual matching at all. An unrecognised firm imports as Unassigned
with its string intact rather than being dropped.

The Record Transaction card's brokerage text box is now an **Account** picker over your
real accounts, with the firm label following the account unless you type over it, and it
persists across a run of trades — one account, entered once. The Transactions table's
*Firm* column became **Account**, showing the linked account's current name and falling
back to the parenthesised firm string for a pre-0094 row.

### [Stocks & ETFs] Consult AI about one ticker

The ticker viewer's header has a new sparkle button beside the favourite star: **Consult
AI about this ticker**. It opens a prompt built from what the app already knows about
that symbol — shares held, cost basis, average cost per share, portfolio weight, and
**every recorded transaction** with its date, direction, share count and price — and asks
two questions: what else could be bought instead of this *in the same sector*, and what
else *in a different one*.

The price band is what makes the answer usable. Every suggestion has to trade within
**±15% of this ticker's current price**, because a reader holding a $180 stock can act on
a $165–$205 idea and cannot act on a $900 one. The prompt says which figure the band was
anchored on and what kind of figure it is — a live intraday quote, a settled close, or a
price last written to our own records — since an intraday anchor makes the band
provisional in a way a close does not.

The generated text lands in an **editable box**, and Copy and Download both take whatever
is in that box rather than what was generated. That is the point of the box: a reader who
adds "I also hold too much semiconductor exposure" should get that sentence in their
clipboard. A **Reset** button appears once you have typed, to get the original wording
back.

What the prompt refuses to do is as deliberate as what it says. A position with no
recorded cost basis reports the gain as **unknown, not zero**, and the prompt forbids
reasoning about the tax cost of selling it. A symbol with no transactions says the owner
may well have bought it outside what this app tracks, rather than implying it was never
traded. And every price the model supplies must be flagged unverified, because prices
move after a model's training data ends.

The sector comes from the same 90-day profile cache the dashboard charts read, so a
sector you have set by hand wins here too and the prompt can't contradict the rest of the
app. Sectors it has never looked up are fetched once and cached. **No AI service is
called and nothing is metered** — this generates text for you to paste into whichever
assistant you already use. `npm run cli -- consult-ticker AAPL` prints the identical
prompt for piping to a file.

### [Stocks & ETFs] Candlesticks in the Today card

The **Today** box in a ticker's Holdings card drew the session as a bare price line. It
now has the same **Line / Candles** switch the Price History card has, so a single day can
be read as five-minute candlesticks — open, high, low and close per bar, with up hollow
and down filled.

The bars were always in the provider's answer; the summarizer was throwing them away and
keeping only each bar's close. Carrying them through costs **no extra request**. In candle
mode the box grows from 64px to 208px, which is not decoration: a session is ~79
five-minute bars, and at the line's height each candle is about two pixels wide — below
the width where a body can be drawn at all, so they would render as bare hairlines.

The switch is hidden for any symbol whose bars came back incomplete, exactly as on the
Price History card, because a candlestick with holes in it reads as halted trading rather
than missing data. Your choice is remembered for next time, under its own key: wanting
candles on a five-year window says nothing about wanting them on a single day.

## 2026-09-13 — Pick your phone navigation, BLOBs in the SQL explorer, and Bridge

### [Picture Gallery] Magic List — a set of photographs conjured from a description

A fourth section for the Picture Gallery. An album is what you gathered by hand; a
**Magic List is a query** — a date range, a file-size band, a resolution floor, and a
ceiling on how many — from which a set is drawn at random. Name it and it can be loaded
back later. The result comes up as thumbnails with **Slide show (with options)**,
**Export to zip file** and **Add an album**.

The two ideas are separate tables rather than a nullable `criteria_json` bolted onto
`pho_albums`, for the reason `mus_magic_list` and `mus_playlists` are separate: an album
has no criteria and a magic list's order is disposable, so one table would leave half
its columns meaningless for either kind of row.

#### The archive had to become searchable first

Size and resolution are **in no directory listing**. Answering "photographs over 4 MB at
1920×1080 from 2019" meant, on every run, a `stat` plus a header read for every file in
the range — thousands of round trips over SMB to the DS223, repeated for a set of facts
that only change when a file does. So the scan writes them down once, into the new
**`pho_photo_index`**, and a re-scan skips any file whose size and mtime are unchanged.
That is the same trick `mus_tracks` plays with `duration_seconds`, and it turns the
second search over a period from minutes into a SQL query.

**Nothing is written into the photo folders.** `journal-photos/ports.ts` forbids putting
an index or a sidecar next to the photographs and names the precondition for a cache
like this one — outside the archive, with an explicitly named port and a migration-log
entry justifying it. The cache is a database table, and `PhotoFileStore` gained exactly
one new method, `statPhoto`, which is an **observation**: no write, create, move,
rename, delete or set-times capability, so there is still no code path from the app to a
modification of a photograph.

Resolution costs **no extra I/O at all**. A JPEG's frame header sits in the same first
bytes as its EXIF block, so the 128 KB partial read that already found the capture date
yields the dimensions too — the new `readJpegSize` is a pure parser over that same
buffer, written by hand for the same reasons `exif.ts` was.

#### Details worth knowing

- **A blank box means no limit, never zero.** Clearing the smallest-file field widens
  the search rather than emptying it. That rule lives in one function, `matchesCriteria`,
  and the SQL clause mirrors it.
- **Resolution is width × height, not megapixels.** A 3000×700 panorama and a 1450×1450
  square are both 2.1 MP and only one of them fills a screen.
- **A photograph whose dimensions can't be read is excluded** whenever a resolution bound
  is set — and the summary line says how many that was, because it is the one exclusion
  a reader cannot see coming.
- **Dates match when the picture was taken**, not the file's mtime: an archive that has
  been copied or restored has mtimes from the day of the copy, which would make every
  range meaningless.
- **The progress bar is a table row, not a counter in memory** — so it survives a page
  refresh, is visible to a CLI-started scan, and can be recognised as abandoned after a
  crash instead of wedging the button forever.
- **The list may hold up to 1000; a zip carries 200.** Export refuses past its own
  ceiling with a message naming it, rather than letting the least-used action cap a
  feature whose slideshow has no such limit.

The slideshow needed **no new UI**: `PhotoViewer` already owns a collapsible options
panel for pace and transition, so "Slide show (with options)" is `autoPlay` plus the
component that every other full-screen photograph in the app already goes through.

**On a phone:** sections come from the shared bottom bar as always — nothing custom. The
criteria form goes single-column under `max-lg:`, and the results grid is
`auto-fill`/`minmax`, so it sizes itself rather than counting columns per breakpoint.

New: `src/lib/photo-magic`, `src/cli/photo-magic.ts` (`--scan` runs in the foreground,
which is how you time a real range against the NAS), migration **0093** with four `pho_`
tables, and the `gallery_section_magic_list` icon slot.


### [Home] A Clock card, with the weather where you are

The home screen has a new card showing the weekday, the full date, a ticking time, the
**ISO-8601 week number** — the one piece of the date nothing else in the app surfaced —
and a **7-day forecast** for a place each user picks for themselves.

**Server and client each render the half they own.** The date and the week number come
from the server: they are the same for every reader, change once a day, and arriving in
the first paint means the card is never briefly empty. The **time** is client-only, set
on mount and re-read every second. That split is not a preference — rendering a clock on
the server guarantees a hydration mismatch, because the value has already moved on by the
time React reconciles it. The time slot holds its height with a non-breaking space for the
one frame before it fills, so nothing below it jumps.

The tick re-reads the real clock rather than incrementing a counter. A `setInterval` is
throttled hard in a background tab, so a counter would quietly fall minutes behind on a
dashboard left open all day; reading the clock means a throttled tick is late but never
wrong.

`isoWeekNumber` lives in the new `src/lib/clock` and pivots on the week's **Thursday**,
which is the whole trick: ISO defines week 1 as the week containing the first Thursday, so
a week's Thursday is the one day guaranteed to fall in that week's own ISO year. Both
answers then drop out with no leap-year branch and no 52-vs-53 table. The reading carries
`weekYear` separately from the date because the two genuinely disagree — **1 January 2027
is in week 53 of 2026**, and a card claiming "Week 53 · 2027" would be wrong. The test
pins that case along with 2024-12-30 (already week 1 of 2025) and a Thursday 1 January.

#### The weather half

The forecast is **per user**, not per install: the place is chosen on the Account screen
(Preferences → Weather location) and stored in `sys_user_preferences`, which is
key/value rows — so, like the card itself, it needs **no migration**. Four new keys:
latitude, longitude, place name, and the temperature unit (°F or °C, also per user).

The three location keys resolve **all-or-nothing**. A name with no coordinates can't be
fetched and coordinates with no name leave the card unlabelled, so anything short of a
complete triple reads as "no location" rather than as a half-configured one. The blank
check happens *before* parsing, because `Number("")` is 0 and **0,0 is a real place** —
without it an unset location would quietly forecast the Gulf of Guinea.

**Nothing new was added to build this.** `src/lib/weather` already spoke to Open-Meteo
for the Journal's GPS + Weather button, and `src/lib/geocoding` already spoke to
Nominatim; both are free and need no API key. The `WeatherClient` port gained a
`getForecast` alongside `getCurrent` — separate methods rather than one with a flag, so
the Journal still pays for a single reading rather than a week of data. The request
sends `timezone=auto`, without which Open-Meteo buckets the daily rows by UTC and a
location far from Greenwich gets its highs and lows filed under the wrong local days.

**The home screen's only outbound call is wrapped in a try/catch.** Open-Meteo being
down, slow, or firewalled degrades to a "Weather unavailable" line on the card — it must
never take the home screen with it. Forecasts are cached in process for 30 minutes per
location, so an ordinary visit does no I/O at all; failures are deliberately *not*
cached, since one blip shouldn't blank the card for half an hour.

The condition glyphs are **local to the card, not icon slots**. The shape is chosen by
the WMO code and changes with the weather, which makes it a state glyph — and
`src/lib/icons/slots.ts` excludes those on purpose, because letting someone re-skin
"rain" but not "snow" breaks the distinction the set exists to carry. Thirty WMO codes
collapse to eight drawable shapes; a reader glancing at a week strip is asking "rain or
not", and an unknown code falls back to a cloud rather than leaving a hole.

The location picker on the Account screen searches on an **explicit button press**, not
per keystroke — Nominatim's usage policy asks for no heavy automated querying, and this
is a field someone edits about once a year. It is deliberately not the Journal's
location picker, which is bound to that module's own access-gated actions and loads
Leaflet to drop a pin; the Account screen needs a name and two numbers, and pulling in a
map library to do less would be the expensive way round.

Narrow, the seven columns become a **sideways-scrolling strip** rather than seven
crushed columns — the desktop grid classes are untouched, so a wide screen can't
regress.

**No migration.** `resolveHomeWidgets` already inserts a card missing from a saved layout
at its catalogue position, so shipping a new one needs no schema change and no reseed —
the card simply appears, visible, at the top of every existing layout. Admin → Display
Settings → Dashboard Widgets picks it up the same way, since that list renders the
catalogue rather than a hardcoded set. Its icon is the new `homescreen_card_clock` slot,
defaulting to `calendar` because no baked icon set has a clock face; an admin can upload
one over it.

### [Account] Two compact navigation styles, and the reader picks

The bottom bar on a phone now comes in two arrangements, chosen on the Account screen and
stored per user as `compactNavStyle`.

**Both put every tier on the bottom edge and both are the same height**, so the choice
costs no vertical space either way — they differ only in how one bar divides between the
module switcher and the section list. *Drill-in* gives the bigger touch target;
*segmented* gives the fewer taps to reach another module. Which one wins depends entirely
on whether a reader switches module more often than section, and that is a genuine
preference rather than a right answer, so it is a setting rather than a decision baked
into the shell.

The catalogue lives in `src/lib/user-preferences/nav-style.ts` rather than as literals in
the view: the labels and the tap costs are facts about the styles, not presentation, and
the CLI prints the same list. It follows the shape `COLOR_THEMES` and `ICON_SETS` already
use.

`CompactNavStyle` is a **union, not a boolean**. A `useSplitNavBar` flag would have to be
renamed the moment a third arrangement appears, and an unrecognised stored value resolves
to the default rather than to `undefined` — navigation has to render whatever is in the
row, including a value written by a future version.

`CLAUDE.md` gained a rule this work exists to protect: **a new module never builds its own
phone navigation.** Declaring `sections` is the whole job, because `SectionPanel` renders
the desktop panel *and* the compact bar from that one list. The bottom edge is already
claimed by the shared bar and the music player, so a module-local tab row is the fastest
way to break a phone layout.

### [Admin] The SQL explorer stops choking on BLOBs, and groups tables by module

**Blob bytes never travel with a row.** A single `sys_users` or `mus_albums` row can hold
an entire file, so a page of rows was megabytes of line noise. A BLOB cell is now replaced
by a small descriptor — what it is, how big, sniffed mime type — and the bytes are fetched
one at a time from a new admin blob route (`src/app/api/admin/sql-explorer/blob/route.ts`).
Images under 10 MB offer Preview; above that the descriptor still offers Save, because a
40 MB inline `<img>` is a tab-killer and the reader who wants it can save it. Same
reasoning as the per-row image rule in `coding-guide.md`, applied to a grid that doesn't
know its columns in advance.

The table list is now **grouped by owning module**, keyed on the three-letter prefix. The
heading comes from the live `sys_modules` registry rather than being spelled in code, so
renaming a module on the Modules admin screen moves its heading too — keying on the prefix
(which a migration fixes forever) is what makes the mapping survive the rename. Tables no
module owns land under "Non-Modules".

### [Games] Bridge

Bidding, play and scoring, sharing the deck in `playing-cards.ts` with Blackjack. Contract
scoring is the real thing — trick values by denomination, the no-trump first-trick bonus,
part-score and game bonuses, small and grand slam, doubling and the insult bonus,
undertricks.

### [MyJournal] New Entry is a section, and a context disappears

The entry form was a card on the home screen, revealed by a quill button in the title row.
It is now a section with a route of its own.

That deletes `JournalNewEntryContext` entirely. The context only ever existed because the
button and the card sat on **opposite sides of a server boundary** — `JournalSection` is a
server component rendering an already-loaded body into the header as `children`, and a
parent can't clone a prop into server-rendered children. As a section there is no shared
open/closed state to carry, so the whole mechanism goes rather than being ported.

### [Stocks & ETFs] A recorded trade can update the holding

The Record Transaction card gained an opt-in "also update positions data" checkbox.

The two ledgers are separate on purpose: `stk_stock_positions` is what you hold,
`stk_stock_transactions` is what you did, and recording a trade has never touched the
holding — because *which lots a sale consumed* is a decision (FIFO, specific-lot) the
ledger doesn't record.

**The basis rule here is average cost, and that is a choice rather than a discovery.** A
sell reduces `costCents` by `unitCostCents × shares`, leaving the average untouched. It
will not agree with a FIFO statement from the Tax Lots screen, and it isn't meant to:
average cost is the only basis derivable without knowing which lots the sale consumed. The
logic is in `lib` because both real decisions — which position a trade belongs to, and
what it does to the basis — must come out identically from the terminal and the button.

### [Music Library] An Albums view

`listAlbums` backs it. The function predates the view (only the CLI's scan summary read
it), so it gets its first tests here — the cover-BLOB exclusion in particular is
load-bearing now that fifty albums render at once.

### [Admin] Random theme generation

The theme builder can roll a theme. Nine independently random hex values are essentially
guaranteed to be unreadable, so **the tokens are derived rather than rolled**: one random
hue plus a mode picks the family, and every other slot is computed from it in HSL — a card
just above the page, secondary text between the page and the body text, the accent's soft
fill a desaturated shade of the accent. Every candidate then runs through the same
`failingContrastPairs` check the builder shows an admin and is rejected if it fails, so
the generator cannot offer a theme the builder would flag. Seeded, so the same seed gives
the same themes and the behaviour is testable without snapshotting colours.

### [Internal] The icon-name list is now checked by the compiler

`TREE_ICON_NAMES` moves to `src/lib/icons/tree-icon-names.ts` as a value. The glyph table
lives in a `.tsx` that imports React, so nothing under `src/lib/` may import it — but the
slot registry and its test need to *iterate* the names to prove every slot's
`defaultConcept` exists, and a type can't be iterated.

The test used to keep a hand-copied list behind a comment asking whoever touched the glyph
table to update it. It drifted exactly once and cost a red gate: `new-journal` was added
with the Journal section above and the copy wasn't updated. `TREE_ICONS` is now declared
`satisfies Record<TreeIconName, …>`, so a glyph without a name fails typecheck and a name
without a glyph fails too — kept honest by the compiler instead of by a comment. This is
what the module side (`MODULE_ICON_NAMES`) always did, and why it never drifted.

## 2026-09-11 — Calendar into the journal, a portfolio brief for an LLM, and one attendance register per day

### [MyJournal] Calendar Import — a Google or Outlook `.ics` becomes journal entries

A new **Calendar Import** section reads an iCalendar export, shows every event it found
as a pick-list, and turns the ticked rows into ordinary journal entries. Events land in
a seeded **Log** category, which separates a *logged activity* from something you sat
down and wrote.

**A re-import recognises an event you already have, even after you edited it in Google.**
Entries now carry `source` (`''` hand-written, `'ics'`, `'csv'`) and `external_id` — the
`VEVENT`'s `UID` — so identity survives a rename or a time change. The CSV importer keeps
matching on date + time + title, because a CSV carries no stable id; the two importers
match differently on purpose, each on the strongest key its format actually offers.
Matched the CSV way, moving "Swim practice" from 6:00 to 6:30 would have made it a *new*
entry and quietly filled the journal with near-copies of every event ever adjusted.

**Your own notes survive a refresh** — the "Keep my own notes and edits" option, ticked by
default. `external_content` stores what the calendar sent, so the importer can tell its own
text from yours and rewrite only the former. Before this, typing "Skylar got a personal
best today" under an imported practice and re-exporting next month lost the note.

The recycle bin mirror gained the same three columns. `recycleEntries` copies by name, so a
column missing from the mirror is silently dropped — recycling an imported entry and
restoring it would have blanked its `source` and `external_id`, and the next import, unable
to match it, would have made a second copy. Exactly the failure `external_id` exists to
prevent, arriving by the back door.

Migrations `0088` and `0089`. The index on `(source, external_id)` is deliberately **not**
UNIQUE: every hand-written entry carries `('', '')` and that is most of the table, so a
unique index would permit exactly one of them.

### [MyJournal] Why a 2.4 MB calendar failed, and the staging table that didn't fix it

Selecting a large Outlook export failed with Next's opaque "An error occurred in the Server
Components render", over a server log reading `Maximum array nesting exceeded`. Migration
`0090` moved parsed events into a staging table and paged over them. **It was the wrong
fix for a misdiagnosis**, and `0091` drops the table.

The real mechanism, found by reproducing against the installed React: React wraps a
**multi-argument** action call in an array and its decoder charges that array **one slot
per character** of every string inside it. The limit is 1,000,001, so any file over ~1 MB
of text trips it — regardless of how few events it holds. Three earlier theories are
recorded in the migration log with why each was wrong, including one invented figure, since
each looked convincing at the time.

`0090` had already been applied to the NAS at deployment #51, so its `sys_schema_migrations`
row is left in place on purpose; the file is gone and `0091` undoes its effect. A reader
finding 0090 missing from the folder but present in the history table is looking at the
right thing.

### [Attendance] One register per class per day, and labels on the local clock

Two bugs reported as one symptom — "it shows there are multiple attendance records".

**Every session label was written from the UTC clock.** `saveAttendance` took
`attendance_date` from `todayIsoLocal()` but sliced its label out of
`new Date().toISOString()`. Two clocks for one event: on this server every stored label
read four hours ahead, and two records were filed under one date while their `recorded_at`
read the next. `src/lib/shared/date.ts` opens by warning against precisely this, and the
attendance repository was the one place not using the helper.

**Each save appended a new record.** `0049` had dropped the UNIQUE index on
`(class_id, attendance_date)`, arguing a morning and an afternoon register are two facts
rather than a correction of one. In practice the module is used one-register-per-day, so
re-opening a class showed a **blank** sheet and re-saving left another row behind. The two
bugs compounded: a label reading `20:32` for a 16:32 register looks wrong, which invites a
re-save, and every re-save appended.

`0092` merges the duplicates — newest `recorded_at` wins per class-day, presence **unioned**
across the day's rows (a student ticked at 22:31 and missed at 22:58 was there that day),
noted actions unioned and deduplicated — then restores the UNIQUE index. Re-opening a class
now seeds the sheet from the saved register, so an edit starts from what you recorded
instead of from blank.

`coding-guide.md`'s worked example of "how a documented exception dies" now records the
whole arc: retired by `0049`, reinstated by `0092`, because the premise was mis-stated
rather than outdated.

### [Stocks & ETFs] Export for AI Analysis — the portfolio as a prompt

A new section packages holdings, weights, cost basis and returns into Markdown or JSON
behind an analyst brief that states the data dictionary, the caveats and the output shape
wanted. Copy it, download it, or pipe it from the CLI.

**Account names never leave the machine.** They carry an institution and often an employer,
so each is replaced by its tax treatment — `Taxable Account 1`, `Roth IRA`. Security *names*
are untouched: "JP Morgan Chase & Co." is a holding, not an account, and a blanket scrub
would have corrupted it.

**Tax treatment is inferred from the account name**, not stored — `inferAccountKind` reads
"ROTH", "401K", "VOYA", "Health Savings" and falls back to `Taxable`. Adding an
`account_type` column would have meant a migration plus a field to maintain by hand. Only
Taxable and the IRAs export by default; employer plans and the HSA are listed as
deliberately excluded, because they hold a balance but no positions and an opaque number
helps no analysis.

Expense ratios report as `null` everywhere, and the prompt tells the model to supply its own
and flag them unverified — rather than leaving it free to invent figures silently. No table,
no migration, nothing paid: every number is recomputed per request from what is already
stored. Full write-up in `export_for_AI_Analysis.md`; CLI as
`npm run cli -- export-portfolio`, with `--format json`, `--focus fees,tax` and `--kinds`.

### [Stocks & ETFs] A fourth card on the ticker viewer's own-data tab

`src/lib/ticker-overview` gained a holdings breakdown: the same symbol across several
accounts, each account's quantity, basis, day move and unrealised gain, plus the totals.
Our-own-data and provider figures stay in separate types and separate tabs, so a number's
provenance is never a guess and nothing blends the two into one blended figure.

### [Icons] Four new slots

`stock_section_ai_export`, `journal_section_calendar_import`, `journal_section_log`, and
`journal_section_import_group` for the synthesised Data Management accordion heading.

CSV Import keeps its existing `journal_section_import` id as the child's icon even though
its label narrowed to "CSV Import" — **that id is already persisted against uploads, and
renaming it would orphan them.** Its route is still `/import`.


## 2026-09-10 — Albums, and a home screen that reads as paper

### [Home] The daily quote, handwritten on a sheet

The Daily Quote card now renders its quote in **Great Vibes**, a copperplate calligraphy
face, on a card carrying `.paper-texture` — the treatment that makes a card read as a
physical sheet. Nothing about the quote itself changed: the random draw, the refresh
button and the Quotes Editor link are the same code they were.

**The script face is deliberately not a theme font.** It is absent from `FONT_KEYS`, so
the theme builder never offers it and nobody can pick copperplate as their *body* face —
which would render the whole app unreadable. It is exposed as its own `--font-script`
token instead, pointing straight at its loader. That is a documented exception to
design.md's "fonts are theme-driven, never hardcode a family", not a violation of it, and
the rule now says so.

The attribution and category badge stay in the theme's body font. Cursive on a person's
name plus a pill tag stops reading as a quotation and starts reading as an invitation.

### [Home] No utility header, and the profile menu moves into the rail

On the **full layout only**, the home screen no longer renders tier 3. Its breadcrumb read
just "Home" — a word the rail's own logo already says — so the bar was an empty rule above
the content, and the first card sat flush against it.

**Compact still gets the header, and that is load-bearing rather than cautious.** Down
there the module rail does not render at all and the header carries `ModuleMenu`, so
honouring `hideHeader` on a phone would leave the home screen with no way to reach any
module — the dead end design.md warns about. The flag is ignored on compact by
construction, not by a caller remembering to.

With tier 3 gone the avatar needed somewhere to live, so `ModuleRail` gained a `profile`
slot below the Administration gear. **That is an action in a zone design.md reserves for
destinations**, and it is allowed only because the rule assumes a header exists to catch
actions — on that one screen it doesn't. Every other screen, and every phone, keeps its
profile in the header. `UserMenu` took a `placement` prop for it: the panel opens
rightward out of the 48px column instead of down-and-left out of a full-width bar.

`/account` shares `HomeShell` and **keeps its header** — the flag is opt-in.

### [Design] The nav columns are physical slabs again

The module rail and section panel now carry `.shell-slab-raised`: `Button`'s hard offset
shadow, rotated to point right, plus a full-strength hairline ring.

**This reinstates a retired exception, deliberately.** design.md's signature rule is that
no *surface* takes the button treatment; the old left `Sidebar` was the one exception and
it went away with edge-based navigation. It is back for these two columns, and the rule
now records that rather than contradicting it.

The offset is **translucent black, not `var(--line)`**. Borrowing the theme's border token
is what `Button` does, and it was the first thing tried here — but on a light theme
`--line` is `#D6DEDC`, so a 4px bar of it beside a white rail on a white page is
invisible. A button gets away with it because its own fill sits above the offset and gives
an edge to read against; a full-height column has no such contrast on either side.

The rail also takes `z-31` against the panel's `z-30`. They were equal, and the panel
starts exactly where the rail ends — so the panel painted straight over the rail's new
offset and it vanished on every module page.

### [Design] The module rail is 48px

Down from 64px, with its icon buttons at 40px (`h-10 w-10`) and its dividers at 24px, so
the proportions hold. `--module-rail-width` is a published contract that the rail, the
panel's left offset and `.app-main`'s padding all read, so this was one value.

**40px is under the 44px minimum tap target**, and that is only acceptable because the
rail is a pointer-only surface that renders nothing on compact. 48px is the floor for the
same reason: narrower means shrinking the buttons again, and they have nothing left to
give.

The home screen's first widget gained a small `mt-4`. The gap is positional — whichever
card an admin puts first gets it — and it is deliberately smaller than the `mt-8` between
cards, because it separates a card from the window edge rather than from another card.

### [Picture Gallery] Albums

An **album** is a named, ordered set of photographs the reader assembles by hand — from
any folders, in any order. New section in the Picture Gallery: make one, open it, rename
it, delete it, play it as a slideshow, and export every picture in it as one zip.

**This gives Picture Gallery its first table, library module and prefix.** Until now it
was the app's one module that owned nothing: it presented the Journal's photo folder
through `journal-photos` and the kept pictures from `sys_fav_photo`, and both docs said
so at length. An album is the first concept that is genuinely its own, so migration
**0087** creates `pho_albums` and `pho_album_photos` and the module takes the `pho_`
prefix — named for its *domain* (photos), not for albums, so the second table it ever
gains still fits the namespace.

**An album stores paths, never bytes.** Same decision as a favourite, and the consequence
is the one that matters: deleting an album cannot delete a photograph, and neither can
removing a picture from one. Both confirm dialogs say so, because "delete album" is a
sentence a reader can reasonably read the other way. A picture can be in any number of
albums at once.

**Names are unique, case-insensitively.** Two albums called "Croatia" are two albums the
reader cannot tell apart in a nav list or a menu — so they would have no way to know they
had made the mistake, let alone which one they were opening. The use-case checks first to
produce a readable message; the unique index is what keeps that true when two tabs submit
at once.

### [Picture Gallery] A + button on every photograph

`PhotoViewer` gained an **add-to-album menu** beside the favourite heart: every album,
with a tick against the ones already holding this picture, plus **Create a new album…**.

It creates **inline**. Someone browsing a folder who wants a new album wants it *for the
picture in front of them*, and sending them to the Albums section to make one first would
cost them both their place in the folder and the photograph that prompted it.

Three details that are contracts rather than polish:

- **The ticks are optimistic on the same contract as the heart** — `onAddToAlbum` must not
  resolve until `albumIdsFor` would return the new answer, or the tick flicks off for a
  render. Unlike the heart, this menu has room to print a failure, so it does.
- **The menu belongs to one photograph.** Its open state is *which path it was opened
  for*, not a boolean, so arrowing to the next picture closes it by rendering rather than
  by a reset effect — which is also what kept `react-hooks/set-state-in-effect` quiet.
- **It stays open after a successful add**, because filing one picture into two albums is
  ordinary. An already-filed album stays as a ticked, disabled row, so the menu also
  answers "which albums is this in".

All four props are wired once in
[`useAlbumFiling`](src/app/(protected)/modules/[slug]/use-album-filing.ts) and spread onto
every viewer in the module — the Random Photo card, Favorite photos, and Albums itself.

### [Refactor] The zip planner moved out of `fav-photos`

`planFavPhotoDownload` was never about favourites — it takes archive paths and returns
archive paths with collision-free names. Albums became its second caller, so it moved to
**`src/lib/photo-download`** rather than being copied, per *promote on the second caller*.
`favPhotoArchiveName` became `photoArchiveName(label, date)`, which **sanitises the
label** because an album's name is the reader's own text and reaches a
`Content-Disposition` header — an album called `Summer / Croatia` would otherwise write a
path separator into a download name.

`/api/journal/photos/zip` now accepts `{ albumId }` as well as `{ paths }`, and expands
the album server-side. That means an export is of the album **as stored**, in its own
order, rather than as whatever a stale tab last rendered.

### [Icons] A new `album` glyph

A bound book with a picture on its cover, for the Albums nav row —
slot `gallery_section_albums`. Its own glyph rather than reusing `photo-folder`, which
means *where on disk these are*; an album is the opposite idea, pictures gathered by hand
from any number of folders.

Hand-drawn only, like `photo`, `photo-stack` and `photo-folder` — it is deliberately not
in `TREE_CONCEPTS`, so no icon set bakes one and every set draws this. (A themed set's
"album" is usually a vinyl record.) The first drawing mounted a *framed* photograph on the
cover; rendering it at true 16px showed the frame, sun and ridge closing into a dark blob
inside about 7px, so the frame is gone and the picture prints straight onto the cover.
That is recorded in the glyph's comment so it is not reintroduced.

## 2026-09-09 22:28 — Every server action authorises, and a Picture Gallery

### [Security] Every exported server action authorises on its first line

A server action is **its own POST endpoint**. Neither the `(protected)` layout's session
redirect nor the page's own access check runs before one fires — those guard *rendering*,
and an action can be invoked without ever rendering anything. So hiding a module from a
user's rail did exactly nothing to stop that user calling the module's actions directly.
The access grants were real on the screen and absent underneath it.

All **43 action files** now authorise on the first line of every exported action, through
one shared guard — [require-access.ts](src/app/(protected)/require-access.ts):

- `requireModuleAccess(<FULL_SLUG>)` for anything a module owns,
- `requireAdmin()` for the admin screens,
- `requireUser()` for the home-screen widgets no module owns (every signed-in reader sees
  those, so a session is the whole rule).

**The slug is matched exactly**, and that is a deliberate constraint rather than an
implementation detail. `getModuleBySlug` is a `WHERE slug = ?` equality lookup — nothing
does `startsWith`. A prefix test would let `stock-etfs` authorise a future
`stock-etfs-pro`, and would make `journal` authorise anything merely beginning with it.
Route paths are not slugs either, and some are deeper than one segment
(`/modules/journal/metadata`), so the module's own slug is what gets passed.

An **unknown slug throws** rather than denying. A typo'd slug that quietly returned "no
such module → no access" would be indistinguishable from a real denial in the logs; one
that quietly returned *access* would be a hole. Failing loudly means a bad slug is a
crash in development, not a silent grant in production.

The decision itself stays in `lib` — `userHasModuleAccess` and `isAdmin` are unchanged.
The guard is only the adapter that reads the cookie and enforces the answer, which is why
none of this is business logic living in a route.

Two files keep a private equivalent rather than importing the shared one, and both are
correct as they stand: `admin/actions.ts` has its own `requireAdmin`, and
`user-management/actions.ts` its own `getActingAdminId` (which already checked
authenticated *and* admin — it needed no change in this release). Folding those two into
the shared guard is a tidy-up, not a fix.

One variation worth knowing: `journal-photos-actions.ts` wraps the guard in a
boolean-returning `hasModuleAccess()` instead of letting it throw, because every caller
there reports refusal through its own `{ ok: false, error }` result rather than an
exception.

The rule is now written down in three places so it survives the next feature —
[CLAUDE.md](CLAUDE.md)'s always-on rules, [ARCHITECTURE.md](ARCHITECTURE.md)'s Server
Actions section, and its definition-of-done list, which gained "every new or touched
server action authorises on its first line — because a layout never guards an action."

### [Added] Picture Gallery: a module for the pictures, instead of a corner of the home screen

The random photo card and the favourites list lived on the home screen as loose files —
`random-photo-card.tsx`, `fav-photos-list.tsx`, and a `/favorite-photos` page that existed
outside the module system entirely. They were a module in everything but registration:
their own screens, their own actions, their own navigation need.

They are now the **Picture Gallery** module (`picture-gallery`), seeded by
[0084](migrations/0084_seed_picture_gallery_module.sql) and mirrored in `DEFAULT_MODULES`
so "Reset to Default" restores it. Two sections: **Home screen** (the photo drawn at
random) and **Favorite photos** (the ones you kept, as a slideshow or a download).

The home screen section is the **module root**, not a child route — so the card sits at
`/modules/picture-gallery`, matching the shape every other module uses for its first
section, rather than at a redundant `/home-screen` path below it.

**Picture Gallery owns no table, and that is on purpose.** It presents the photo share
(through `journal-photos`) and `sys_fav_photo`, both of which already belong elsewhere. It
therefore has **no 3-letter prefix**, and [coding-guide.md](coding-guide.md) now says so
explicitly — so the next person doesn't invent one to close what looks like a gap in the
table.

The module icon took two migrations, deliberately.
[0084](migrations/0084_seed_picture_gallery_module.sql) seeded it as `heart` — an
acknowledged compromise, because the right glyph was a photograph and `MODULE_ICON_NAMES`
had none. Adding a concept means drawing it for the hand-drawn "classic" set and naming a
candidate in all 12 generated sets. `photo` — a landscape frame with a sun and a mountain
horizon — is now that concept, and [0085](migrations/0085_picture_gallery_photo_icon.sql)
repoints the module onto it. That migration is **scoped by slug AND by the old value**
(`WHERE slug = 'picture-gallery' AND icon = 'heart'`), so anyone who had already chosen a
different icon keeps their choice. Exactly the follow-up 0055 was to 0053.

### [Added] Music Library: the song on YouTube

The player has a **Video tab**. Press *Find video* and it looks the track up on YouTube,
shows the thumbnail, and plays it inline
([music-video-panel.tsx](src/app/(protected)/modules/[slug]/music-video-panel.tsx), with
the ranking in [src/lib/youtube/](src/lib/youtube/)).

**Nothing is fetched until asked, and nothing is ever fetched on a scan.** This library
has 20,272 tracks; auto-fetching during a scan would mean 20,272 scrapes of a free service
that charges nothing and owes us nothing, which is not a reasonable way to behave. The
button is explicit for exactly that reason, and the thumbnail-first design means merely
*opening* the tab is silent.

Answers are cached in `mus_track_video`
([0086](migrations/0086_create_music_track_video.sql)) — the same shape as
`mus_track_lyrics` (0054) and for the same reasons: a lookup has states a nullable column
cannot express, and the payload has no business riding along in a browse query that reads
fifty tracks at a time. A second visit to a track costs zero requests.

`status` carries the retry policy: `found`, `not_found`, and `failed` — the last two both
retryable, and kept distinct so a network blip is never remembered as "there is no video
for this song". Unlike lyrics there is **no terminal miss**: LRCLIB can authoritatively say
a track has no words, but YouTube can never say a song has no video, only that we did not
find one. `source` records who chose the pick, so a later refetch can't silently overwrite
a hand-pinned one. `search_artist`/`search_title` record what was actually queried — not
always what the tags say, since an untagged file falls back to its filename — because
without them a wrong pick is impossible to diagnose.

**Playing the video pauses the music.** Otherwise the local audio and YouTube play over
each other, and the local track is the one the listener can see a transport for, so it is
the one that yields.

### [Added] Stocks & ETFs: analyze several tickers at once, and link to an analysis

Tax Lots can now take **more than one ticker**
([multi-ticker.ts](src/lib/tax-lots/multi-ticker.ts)). Each ticker runs through the same
`analyzeAdhocLots` the single-ticker screen uses and this layer only sums across the
results — which is what guarantees the per-ticker figures match the single-ticker screen
exactly, rather than being a second implementation that drifts.

**What is deliberately not summed:** blended cost basis and long/short *share counts*.
Dollars per share of "NVDA and AAPL mixed" is not a unit, and shares of different symbols
do not add up; a grand total printing either would be plausible-looking nonsense, which is
worse than an absent number. Every dollar figure is summed, and so is the XIRR — the cash
flows are all real money with real dates, so solving one rate across the basket answers a
genuine question a per-share average cannot.

On screen the **total comes first** and each ticker gets a real divider rather than just
spacing — six sections of near-identical metric cards otherwise let NVDA's gain get read
as AAPL's.

An analysis is also now **linkable**. The ad-hoc analyzer stores nothing, so the URL *is*
the state ([adhoc-url.ts](src/lib/tax-lots/adhoc-url.ts)) — which makes it bookmarkable,
refresh-proof, and reachable from the ticker viewer's Transactions card, whose new
*Calculate tax lots* header action sends a ticker's recorded buys straight into the
analyzer. Lots are encoded as delimited tuples rather than JSON, because twenty
transactions of pretty JSON would blow past what a browser and server accept on a query
string, and the result stays readable in the address bar. Decoding **never throws**: a
stale bookmark, a truncated copy-paste and a hand-edited param are all ordinary, and the
screen's answer to all three is to fall back to the stored view.

### [Added] `FullscreenStage`, and a visualizer worth going fullscreen for

A new shared component,
[FullscreenStage](src/components/fullscreen-stage.tsx) — a black, chromeless container
that fills the *physical screen* through the real Fullscreen API.

Not a `fixed inset-0` overlay, which is the tempting version: an overlay still sits inside
the browser window, so the tab strip, the URL bar and the OS taskbar stay visible. For
something whose entire purpose is to be looked at, that chrome is the thing you are trying
to get rid of. `Modal size="full"` remains the right answer for a dialog that wants the
viewport; this is the right answer for a display.

**Exit is deliberately not a button of our own.** Escape already exits fullscreen at the
browser level and cannot be intercepted, so a custom handler would either duplicate it or
fight it — instead the component listens for the exit and reports it upward, and the
caller stops rendering the stage. Leaving it mounted would show a black box mid-page.

The audio spectrum uses it, and gained two modes — `circular` and `galaxy` — that are
**fullscreen-only**, plus a `fill` prop so it can fill the stage instead of sitting in a
fixed-height strip. Both are registered in [components.md](components.md).

## 2026-09-08 15:21 — One photo viewer, and a capture timestamp

### [Changed] Photographs: one viewer, everywhere

There were **two** full-screen photo overlays, and which one you got depended on where
you clicked. `PhotoLightbox` took a set the caller had already assembled; `PhotosViewer`
was handed a folder and read it itself. That split was defensible — they differed on who
owned the photo list — but they then diverged on *features*, and that was not: the folder
one grew a thumbnail strip, a Journal link and a favourite heart, while the set one grew
the play/pause control.

The result on the home screen: clicking the **photograph** opened the lightbox on a
one-item list — no heart, no siblings, arrows that hid themselves — while a small folder
glyph beside it opened the good viewer on the whole event. Nobody would guess that. The
obvious gesture led to the worse overlay.

Both are now **one component**, `PhotoViewer`
([photo-viewer.tsx](src/components/photo-viewer.tsx)), and the two old files are deleted.
It still accepts its photos either way, but through a **discriminated props union** —
`photos={[...]}` or `folderPath` + `onListFolder`, never both, never neither. That union
is what keeps a merged component from becoming a two-mode blob: every call site is one
shape or the other and it typechecks, so the branch inside is a single effect rather than
a maze of optional props.

It owns the index and the play state in both shapes. That is what distinguishes a viewer
from a controlled overlay, and it removed the `lightboxIndex` state from two callers.
`initialIndex` and `autoPlay` set only the *opening* state — which has one consequence
worth knowing: **`key` the call site on the opening index** when one mounted position can
open on different photos, or the second click reopens on the first photo.

On the home card the picture click and the folder glyph now open the same viewer on the
same folder. The glyph stayed rather than being removed as redundant: it names what the
gesture does, which a bare photograph does not, and it is the only affordance a keyboard
reader can reach.

### [Added] Photographs: where it is, and when it was taken

The viewer now shows the photo's **path** and its **capture date and time**, read from
EXIF ([photo-details.ts](src/lib/journal-photos/photo-details.ts)).

**Read lazily, one photo at a time**, and that is the whole design rather than an
optimisation. `listAllPhotosInFolder` is deliberately built to open *zero* files — a
folder browse is a directory listing. Reading EXIF means opening a file over SMB, so
gathering timestamps for a 1,187-photo folder up front would put 1,187 reads behind every
folder open and stall the viewer for minutes; doing it for the one picture on the stage is
invisible. So there is deliberately **no `includeDetails` flag** on the listing to reach
for. Results are cached by path inside the viewer, so arrowing back and forth re-reads
nothing.

When there is no timestamp the line says **"Not available"** — the honest answer, and
there is nothing to retry. When there is one, it says **where it came from**: "from the
camera", "from the file name", or "from the folder name". Those are different claims.
Presenting a date inferred from `IMG_20190609_143501.jpg` in the same words as one the
camera recorded would dress a guess up as a fact, so `readPhotoDetails` reports its
evidence (`exif` → `file-name` → `folder` → `none`) rather than just a date.

**No timezone is shown and no conversion happens.** An EXIF timestamp is local wall-clock
time at the shutter with no offset recorded, so there is nothing to convert *from*.
Passing it through `Date` would reinterpret it as UTC and shift an evening photo onto the
next day. `readExifDateTime` keeps the date and time as separate strings for the same
reason — every camera writes a date, while a zeroed or truncated clock field is common
enough that a caller wanting only the day must not have to strip a fabricated `00:00:00`
and guess whether it was real.

`readExifDate` still exists and still returns just the day; it now delegates to the new
reader, so there is one IFD walk rather than two copies to drift apart.

### [Added] Photographs: the favourite heart, and the Journal link

Every full-screen photograph now carries both.

The **heart** writes the same `fav_photo` rows the home card and `/favorite-photos`
already use, so starring in the viewer and starring on the card are the same act. It is
**optimistic** — a write is a NAS-backed SQLite round trip and a reader here is arrowing
through a folder fast, so the glyph flips at once, then hands itself back to the caller's
list when the write resolves. Which puts a contract on the toggle: it must not resolve
until the favourites list would report the new answer, or the heart flicks back for a
render. A rejected write restores the previous glyph silently — this header has nowhere to
print a message, and a heart springing back already reads as "that didn't take".

**`F` toggles it**, modifier-free so `Ctrl+F` stays the browser's find. The shortcut is as
much the point as the button: reaching for the header means leaving the arrow keys, which
is the interruption it avoids. And **starring does not pause the slide show**, unlike the
arrows, which do — a reader who stars mid-run is saying "this one" *about* what the timer
is showing them, so stopping the show would make the gesture cost them the thing they were
enjoying.

**My Journal** opens the calendar on the day the photo was taken. It now prefers the EXIF
date once the details arrive and falls back to the name-based guess — the same precedence
`readPhotoDetails` follows, deliberately kept in step so the link and the details line can
never claim two different days for one picture. When no date can be established the link
is simply not rendered.

### [Added] CSV Analytics: bulk edit, and a CLI for it

Tick rows on the Dashboard's Data card and apply one value per column to all of them
(`bulkEditRows`, [csv-analytics.ts](src/lib/csv-analytics/csv-analytics.ts)), with a
matching `csv-bulk-edit` command carrying `columns`, `rows` and `apply` subcommands.

The read now carries **`rowIds` parallel to `rows`** — a rowid is the only stable handle
on a row, since the declared columns are not necessarily unique and array position changes
with sort order. Parallel rather than prepended, so every existing chart, export and cell
lookup that indexes by column position is untouched. This needed no migration: every
physical table already has a rowid whichever shape it was created with. Primary-key
columns are refused (`nonEditableColumns`), stated in the lib and read by the dialog
rather than enforced in the UI.

### [Added] Stocks & ETFs: today's session in the ticker viewer

`getTickerIntradaySeries` fetches one trading session bar by bar, drawn in the Holdings
card's **Today** box as high / low / mid plus a bare price line
([ticker-overview](src/lib/ticker-overview/)). Takes no range or interval — there is one
session to fetch and the bar size is the module's choice, not a knob for the boundary.

A separate shape from `TickerPriceSeries` rather than a sixth range on it: that one is
keyed by calendar date and summarized over a window of daily closes, and neither is true
inside a single session. Its figures are a **snapshot, not live** — the provider returns
bars up to the moment of the fetch, so the high, low and average describe the session so
far, which is why `asOf` is not optional. `sessionDate` is named because it is not always
today: outside trading hours the provider returns the last completed session.

### [Fixed] Journal: a space-separated Tags column imported as one long tag

A hand-mapped column's default field options were only ever *rendered* in the mapping
UI's `<select>`, never written into the mapping. A `<select>`'s rendered value fires no
change event, so the default was invisible to the import: picking Tags by hand left the
delimiter unset and the whole cell became a single tag.

`defaultJournalFieldOptions` ([csv-import.ts](src/lib/journal/csv-import.ts)) now supplies
those defaults from the lib and the UI writes them in — tags split on a space, categories
on a comma, matching what auto-mapping already applied when it recognized the header.
`JOURNAL_LIST_FIELDS` names the multi-value fields so the UI offers the delimiter control
on exactly those, rather than keeping a list of its own that can drift.

### [Changed] Games: Mahjong's pickers, and the board's outer frame

The difficulty and figure pickers became `<select>` dropdowns instead of rows of buttons,
with their options derived from the library's own catalogues rather than retyped, so there
is no second source of truth for the labels.

The board gained a closed outer frame, drawn on the same overlay as the interior seams so
it is the same colour and the same 2px and meets them exactly at the edge. Without it the
grid's edge was carried only by `border-line` — deliberately low-contrast in every theme —
so the outermost cells read as floating loose while the inner ones looked firmly boxed.
The seam gradients are now measured from the border box, since the new frame otherwise
shrank the padding box enough to slide every interior seam off its cell boundary.

## 2026-09-06 23:06 — The Tax Lot Analyzer, and Mahjong against three bots

### [Added] Stocks & ETFs: Tax Lots

A new **Tax Lots** section that scores each *purchase* rather than the blended
position, because tax is assessed per lot: two buys of one stock can sit on opposite
sides of the one-year long-term line, and a single average cost basis hides that.

Each lot is entered as the broker's confirmation printed it — date, shares, price,
firm, note — and the section reports its split-adjusted shares and cost per share,
cost basis, unrealized gain, CAGR, yield on cost, and whether it is long- or
short-term. Above the table, the position rolls up: total invested, current value,
blended cost basis, the long/short split, and the money-weighted return (XIRR).

**Split normalization is the feature, and "strictly after" is the whole subtlety.**
Every split effective *strictly after* a lot's buy date applies to it; one effective
on or before that date is already baked into the price paid. Including the
on-the-date split would report four times the shares actually held. Cost basis is
invariant across the adjustment — a split changes how the same dollars divide into
shares, never how many dollars were spent — and that identity is what the
normalization tests assert. Dates compare as ISO strings, which is exact rather than
lazy: `YYYY-MM-DD` sorts chronologically, so no timezone question arises.

**`is_split_adjusted` decides whether the split table is applied at all**, since a
modern broker export is usually already restated. It defaults to *not* adjusted:
over-applying is loud and obvious (400 shares becoming 16,000), while under-applying
is quiet and looks plausible.

**The split table is hand-maintained code** (`src/lib/tax-lots/splits.ts`), not
fetched. The market-data client can report split events, but a fetched value is a
suggestion to add a row, not a substitute for one — an analyzer whose cost basis
silently changes when a provider revises its history is worse than one you update
deliberately. Ratios are new-per-old, so a reverse split is a fraction.

**XIRR reads "—", never 0%.** The solver returns no answer for a single purchase
date, for flows that are all one sign, or for everything bought today; a zero there
would be indistinguishable from a genuinely flat return. It is Newton-Raphson with a
bisection fallback, because Newton is fast but not globally convergent — from a
far-off guess it can overshoot past -100%, where the discount term is undefined, and
never recover. That is the *method* failing, not evidence the cash flows have no
rate, so a poor initial guess must not be the difference between an answer and a
blank cell. The solver takes dated amounts and returns a rate with no tax-lot import
at all, so it is testable on textbook examples. It uses 365 days/year against
`yearsHeld`'s 365.25 — not an inconsistency: 365 is the market convention for XIRR
(what Excel does), and the holding period is a calendar question.

A lot is flagged as a **trim candidate** only when it is long-term *and* in profit.
A long-term lot at a loss is not a trimming candidate, it is a harvesting one, which
is a different screen.

Migration `0083` adds `stk_tax_lots`, kept separate from `stk_stock_transactions` on
purpose: a transaction records **what the broker did**, a lot records **what you
still hold**, and only the latter needs a flag saying which side of a split its share
count is on. Deriving lots from transactions is the better long-term model but needs
a sell-allocation policy (FIFO, LIFO, specific identification) this does not
implement, so separate tables are the honest version of what is actually built.
`shares` is REAL because fractional purchases are ordinary and normalization makes
whole shares fractional anyway. Nothing is UNIQUE on `buy_date` — per
`coding-guide.md`, buying a position in several lots through one day is completely
ordinary, and at date granularity those rows are genuinely identical, so a unique
constraint would silently drop every lot after the first.

The repository is deliberately CRUD-only, with no aggregate query, so every figure
above is a pure function over the returned rows rather than half SQL and half
TypeScript. The current price and today's date arrive as data, so nothing in the
module reads a clock or a quote.

The selected ticker lives in `?ticker=`, making one position's breakdown a
bookmarkable URL rather than client state; a stale ticker falls back to the first
stored one instead of 404ing.

Also a `tax-lots` CLI command — the same `analyzeTicker` use-case, plus a
`--normalize` mode that restates one ad-hoc lot without storing it, and `--today` to
move the long-term boundary for testing. **Adding it required no change to
`src/lib`**, which is the layering rule paying out.

### [Added] Games: Mahjong

An eighth Arcade game, and the four-player one: Hong Kong rules, you against three
bots. Distinct from Mahjong Match — they share the 144-tile set from
`mahjong-tiles.ts` and nothing else, which is exactly the split that module exists to
allow.

The whole game is here — the wall and the deal, the call detector and win evaluator,
the turn machine, fan scoring, and the bot policy. **One hand per game, not a full
four-wind round**: every other Arcade game ends and posts one score, and a rotating
dealer would mean carrying four hands of state for a scoreboard that records a single
number.

**Seats are positional, not named by wind.** The seat a player occupies and the wind
they hold are two different things once a dealer rotates; this game does not rotate,
so `SEAT_WINDS` maps one to the other and nothing has to track both. Play passes to
`(seat + 1) % 4`, which is also the only direction a chow may be called from. You
always sit South, fixed, so the view can rely on it.

**A meld carries its actual tiles, not a face and a count** — so it can be drawn
without the view reconstructing which copies were used, and so all 144 tiles stay
conserved across wall, hands, melds and discards. That conservation is the invariant
the tests assert.

`getSanitizedState` returns opponents' concealed tiles as **counts, not faces**,
while melds, flowers, ponds and the wall count stay visible because they are face up
on a real table. It is kept as a *view* concern rather than a security boundary: with
no network there is no client to distrust, but a view still needs to know which racks
to draw face down, and putting it here means the answer is the same for the human and
for a bot policy meant to play fair.

The bots discard their lowest-value tile, breaking ties at random, and take a pung or
kong whenever offered but a chow only when it does not break a pair — spending a
paired tile on a run trades a near-triplet for a completed run and usually leaves the
hand worse. Deliberately simple; weighing the hand's shape before and after a call is
the genuine improvement, and the point at which a difficulty picker starts to be
worth having.

Scoring doubles per fan off the winning hand's Hong Kong total and caps at
`MAHJONG_MAX_FAN`. A hand a bot won records 0, the same rule Blackjack applies to a
broke run.

Nothing mutates its argument, so a view holding the previous state still renders it
unchanged, and the RNG arrives as a parameter — which is what makes a stacked wall
testable.

This is the tile game `MahjongWall` was built ahead of, and it uses all three of the
component's layouts at once: `rack` for your own hand, `wall` with `hideFrom={0}` for
each opponent's concealed tiles, and `pool` for their discards.

## 2026-09-06 21:50 — CSV custom views, Mahjong Match, uploaded action icons, and a compact grid that reads

### [Added] CSV Analysis: named views over a dataset

A new **Custom Views** section on the CSV Analysis module. Pick a dataset, click Build
View, and name a saved query over it: which columns to show, criteria to filter by, how
to order, and how many records a page holds.

**Criteria are a filter builder, not a text box.** Fifteen operators — `=`, `<>`, `>`,
`>=`, `<`, `<=`, contains, does not contain, starts with, ends with, between, is empty,
is not empty, is one of, is not one of — ANDed together. The number of value inputs
follows the operator's arity, so `between` asks for two and `is empty` asks for none.

Saved views then appear as a **View** dropdown on every dataset row on the Dashboard,
defaulting to "Whole table". Picking one re-reads the table through it and pages
server-side, with the criteria restated above the rows so you can see what you are
looking at.

**Leaving the column list empty means "every column, whatever they are now"** rather
than freezing the view to the columns that existed when it was built — so a view
survives its dataset gaining a column on the next import.

**Strict on write, forgiving on read.** Saving rejects unknown columns, criteria that
do not fill their operator, and duplicate order-by columns. Reading silently skips a
column that has since vanished and falls back to all columns if nothing survives. The
asymmetry is deliberate: a typo should be refused at the point you make it, but a view
should outlive an Overwrite ingest rather than becoming unopenable.

**Disabling is enforced in the domain, not hidden in the UI.** A disabled view throws
if something asks to read it, and the Dashboard resolves a selection only against
enabled views, so a stale pick falls back to the whole table instead of erroring.

The SQL is compiled by a pure function (`src/lib/csv-analytics/view-query.ts`) with no
database import — identifiers are checked against the dataset's real column list *and*
quoted, every literal is a bound parameter, and operators come from a closed enum so no
operator text reaches SQL. `LIMIT`/`OFFSET` are the only interpolated numbers, forced
through `Math.floor` on validated positive integers.

Migration `0081` adds `csv_custom_views`. Its three `_json` columns are an explicit
exception on the grounds already recorded for `csv_chart_presets.options_json` (0022)
and `jrn_saved_filters.filter_json` (0043): variable-shape lists, replaced wholesale on
every save, never queried by SQL. `records_per_page` and `is_enabled` are real columns
because both are read on the query path.

Also a `csv-views` CLI command — `list`, `show`, `create`, `update`, `enable`,
`disable`, `delete`, `read`, `operators` — so a view can be built and its compiled SQL
exercised without a browser.

### [Added] Games: Mahjong Match

A seventh Arcade game. Clear a 144-tile board by matching free tiles two at a time,
across five figures (Turtle, Pyramid, Cat, Cross, Butterfly) and three difficulties.
Hints, undo and shuffle are unlimited but **priced** — 100 and 400 points — rather than
capped, because a capped shuffle plus a random deal could leave a genuinely
unfinishable board, and a last shuffle becomes a resource to hoard rather than a
decision to weigh.

**Every board is solvable by construction.** The deal runs *backwards*: from the full
layout, repeatedly take two positions that are free at that moment and seat a matching
pair there. Replaying that in reverse is a complete solution. A plain random turtle
needed roughly **17 shuffles on average** to clear — a board that demands a shuffle
every few pairs is not a puzzle, it is a slot machine.

That guarantee is fragile in an instructive way: a stray shuffle of the face list
destroyed it silently, leaving about 1 pair in 36 matching by luck, and it shipped that
way for an afternoon. There is now a bounded depth-first search in the tests that
*finds* a solution rather than trusting the dealer to have produced one.

**Layouts are hand-written coordinate tables, not generated** — anything generated from
a rule comes out a symmetric pyramid, which is a different game to look at. Layers are
offset by half a tile rather than stacked on the same grid, so no tile is ever held by
exactly one other; without that the endgame can strand two tiles in a column where the
buried one could only pair with the tile burying it.

Tiles are drawn from parts rather than using the Unicode mahjong block, which renders
emoji-coloured on Windows, monochrome on macOS and missing on many Android builds. The
tile also deliberately keeps its ivory face and green back on every colour theme: a
tile is a physical object, not a themed surface.

Scores are points, not seconds, because the shared scoreboard ranks descending and
seconds would crown the slowest player in the house. No migration.

Seven Arcade cards also gained icon slots (`games_card_2048` through
`games_card_mahjong_match`), so every game's card art is now overridable.

### [Added] Attendance: upload your own icon for a student action

Editing a student action now offers **"Or upload your own"** below the glyph picker. The
upload replaces the glyph everywhere the action appears — the Actions grid, the register's
action picker, and the code chips beside each student's name.

**The glyph choice survives an upload** and is shown dimmed with a note saying so,
because it is the fallback for when the upload is removed. Removing the upload falls
back to the glyph rather than to nothing.

Upload is on Edit only, not Add: the write needs a row id, which an unsaved action does
not have. Uploads apply immediately rather than on Save, matching expense card art and
journal taxonomy icons.

Migration `0082` adds `icon_image` and `icon_image_mime_type` to `att_student_actions`.
This is a per-row column rather than an icon slot deliberately — a slot id is
code-registered and permanent, but a student action is a row a teacher creates at
runtime, so there is no id to register at build time. The bytes never ride along with a
list: reads select columns explicitly, and a dedicated session-gated route serves the
image with a cache-buster. SVG is excluded (script-carrying, served from our own
origin) and the cap is 128 KB, the same as the other tiny uploaded icons.

### [Changed] The register stops stalling on a big class

Tapping a name on a 30-student register re-rendered all thirty rows, and taps queued up
until the screen stalled and caught up in a lurch. Rows are now memoised and the
toggle handlers are stable, so a tap re-renders one row.

### [Changed] Compact grids: long values are readable

Every grid below 1024px renders as a card per row, and each card put **two fields side
by side** with the value truncated to one line. On a 390px phone that gave each value
about 170px, so a journal title or a place name was ellipsized to nothing while the
field beside it sat half empty — the data was missing, not merely cramped.

Each field now gets its own row: name on the left, value on the right, both wrapping,
with the value clamped at two lines instead of one. Cards alternate shade and the pairs
carry grid lines, so where one record ends and the next begins is visible.

The alternating shade is mixed toward the theme's own ink rather than being a
translucent black wash. Black over a near-black card is invisible — 6% black on
`#1A1F26` moves it about one point per channel — and five of the eight themes have a
near-black card surface while two are pure white. Mixing toward the contrasting tone
lightens a dark card and darkens a light one, from one rule.

### [Added] A second compact grid layout, for reading rather than scanning

`DataGrid` now takes `compactLayout="record"`, which on a phone shows **one record at a
time** as tabs across a single card, every field in full with nothing truncated. The
Journal home screen's Recent entries uses it.

The card stack is better for scanning — *which of these forty rows do I want?* — and
this is better for reading — *what does this one record say?* Which fits depends on the
grid, so both ship and the default is unchanged. Sort is included because with one
record on screen, record order is the only way to navigate. Selection is deliberately
excluded: bulk actions across a list you can only see one row of at a time would mean
tick, page, tick, page, so grids with bulk actions stay on the card stack.

### [Fixed] An absolute path could escape the photo folder on download

`planFavPhotoDownload` normalised each path *before* validating it. Normalising drops
empty segments, so `/etc/passwd` became `etc/passwd` and the absolute-path check then
had nothing to catch — an absolute path arriving from a browser was quietly rewritten
into a plausible relative one and accepted.

The traversal form (`../../etc/passwd`) was always rejected, because `..` survives
normalisation. That is precisely why this went unnoticed: the case everybody tests
worked. Paths are now validated as they arrive and again after normalising.

### [Fixed] Five tests that never matched their code

Four asserted behaviour the code had never had, and had been failing quietly: an
archive name with its date hyphens stripped, a journal CSV time keeping its seconds
after `normalizeEntryTime` was introduced to drop them, an O piece compared as an
ordered list when rotation preserves the cell set but not its order, and a wall kick
the SRS table does not contain. The fifth filled a Tetris board's spawn rows across
every column, so the rows completed and cleared before the next piece spawned — the
test had deleted the top-out it was asserting.

## 2026-09-03 22:58 — Music: the story behind the song, beside the lyrics

### [Added] Music Library player: a Lyrics / Story tab pair

The player's lyric panel is now a two-tab container. **Lyrics** is exactly what it
was. **Story** is the background to the song — who wrote it, what it is about, who
covered it — from [songfacts.com](https://www.songfacts.com).

**It is fetched when the track starts playing, not when the tab is opened**, so the
story is already there when you switch to it rather than making you wait on a lookup
you triggered by clicking.

**Nothing is stored.** No table, no migration. The story is something to read while a
song plays, not a record to keep, so it lives in the player's memory for as long as
that track is up and is fetched again next time. That is a deliberate difference from
lyrics, which *are* cached — a lyric is looked at repeatedly and is stable, and
`migrations/0054` argues that case at length.

**Songfacts has no API, so this is a scrape**, and the design is shaped around one
constraint: their `robots.txt` disallows `/search` for every user agent. Lyrics can
fall back on LRCLIB's free-text search when an exact lookup misses; there is no
sanctioned equivalent here. So the URL is *derived* from the artist and title —
`/facts/billy-joel/honesty` — and a small number of slug variants are tried in order:
the plain slug, the artist with and without a leading `the-` (tags disagree with
Songfacts about this constantly, in both directions), and the title without a `:`
subtitle. Four requests at the very most, usually one.

When the guesses miss, the panel says so and offers a Songfacts search link for the
listener to open themselves. That is the honest outcome: a miss is often our slug
guess being wrong rather than an absent story, and settling it by hand costs one
click and fetches nothing we were asked to leave alone.

The three unhappy states are kept distinct because they ask different things of you —
`unsearchable` (the file has no artist tag; tagging it fixes this, and no request is
made), `not_found` (the guesses missed) and `failed` (Songfacts was unreachable —
nothing is wrong with the song). Collapsing them would mislead.

**The parse is isolated on purpose.** `src/lib/music/songfacts-parse.ts` is pure and
sits apart from the client that fetches, and it is tested against markup captured from
the real page rather than markup invented to match the code — a fixture that did not
come from the live site would prove only that the regexes agree with themselves. When
Songfacts restyles their pages, that one file is the fix. No HTML parser dependency was
added: the facts live in a single predictable block, nothing builds a DOM, and the
output is plain text React escapes on render.

Running the client against the live site is what caught the one real bug here: the
JSON-LD block Songfacts publishes HTML-escapes accented characters even though the
fact bodies do not, so "Beyoncé" was arriving as `Beyonc&eacute;` and would have been
displayed that way in the "matched" line. Reading the markup would not have found it.

The player shows what Songfacts thinks the page is *about* alongside the attribution,
because the URL is a guess — a mistagged file can land on a real page for a different
song, and that should be visible rather than presented as this song's story.

Files: `src/lib/music/story.ts`, `story-use-cases.ts`, `songfacts-parse.ts`,
`songfacts-client.ts`, `songfacts.fixture.ts` (+ three test files),
`src/lib/music/{ports,schema,index}.ts`, `src/lib/wiring.ts`,
`src/app/(protected)/modules/[slug]/{music-actions.ts,music-player-view.tsx}`.
Reuses the existing `Tabs` component. 37 new tests.

## 2026-09-03 14:48 — Stocks: the refresh total counts up

### [Changed] Stocks & ETFs: the Portfolio Summary total climbs as prices land

The dashboard's refresh icon already walked the positions one ticker at a time and
reported progress per symbol, but the **Portfolio Summary** card sat on its
pre-refresh number for the whole walk and then jumped once at the end. On a
thirty-odd position portfolio that is a long wait staring at a stale figure with a
progress bar moving above it.

The total and today's gain/loss now update after every quote, so the headline
figure counts up while the bar fills. The line under them reads "refreshing
prices — the total above is counting up" during the run, so a number that is
mid-flight is labelled as such rather than looking final.

**Only those two figures move.** Statistics, the period tiles and the three
allocation charts still settle on the server's recompute when the walk finishes:
re-sorting a bar chart on every quote is noise, and the period tiles are
snapshot-derived so they genuinely cannot move until the snapshot is written.

The arithmetic is a pure fold in the lib — `applyRefreshedPosition()` in
`src/lib/stock-positions/stock-positions.ts` — and it takes the position's value
and day move **both before and after** the re-price, so it is a swap rather than
an addition. That is what makes it idempotent per ticker: refreshing the same
symbol twice cannot count it twice. `refreshOnePositionAction` reads the position
before refreshing to supply the "before", since `refreshPosition` upserts and the
old value is gone by the time it returns.

Six tests cover it, the load-bearing one being that folding position-by-position
lands on exactly what `computePortfolioSummary` returns over the finished
positions — the climbing number and the number the page settles on are computed
two different ways, and that test is what stops them drifting.

**A failed ticker is skipped rather than zeroed.** It keeps its stored value, so
the running total stays a real portfolio value instead of dipping by one position
mid-walk; the closing line still reports the failure count as before.

The refresh icon and the summary card sit on opposite sides of a server boundary —
`StockSection` renders the already-loaded `SectionBody` alongside the control, so
neither can hand the other a prop — so the running total travels through a new
module-local client context, `stock-refresh-progress-context.tsx`. Same shape as
`journal-new-entry-context.tsx`, and like that one it is deliberately **not**
registered in `components.md`: it is one module's wiring, not a reusable component.

The final total deliberately stays on screen after the loop ends and is retired
only when fresh server props arrive. `router.refresh()` is fire-and-forget, so
clearing it the moment the walk finished would flash the pre-refresh number back
for as long as the round trip took.

The headline figures gained `tabular-nums` so the digits stop shuffling sideways
as the number grows and shrinks, and the total carries `aria-live="polite"` so a
screen reader hears it settle rather than announcing every intermediate value.

No migration, no new dependency, no new icon slot — the existing `refresh` glyph
and button are unchanged.

## 2026-09-03 — Attendance: a class knows its weekday

Migration 0080.

### [Added] Attendance: the home screen opens on today's class

A class now records the **weekday it meets on** — Monday to Friday, chosen on the
Classes screen — and the home screen opens on today's register instead of on one
statically configured class. A teacher with a different class each day stops
picking from the dropdown every morning.

The choice is most-specific-first: `?classId=` in the URL wins (so a bookmarked
first-period register still lands where it points), then today's weekday class,
then the existing default-class setting, then "Pick a class…". The weekday beats
the configured default because it is the narrower claim — a default says "usually
this one", a weekday says "this one, today".

The picker labels each class with its day and marks today's, so the pre-selection
is something you can see the reason for rather than a value that appeared on its
own. The Classes grid gains a Weekday column, sorted on the stored number so the
week reads Monday-to-Friday rather than alphabetically.

Monday-to-Friday only: this is a school timetable, so the weekend is not an option
rather than an option nobody picks. At the weekend nothing matches and the screen
falls through to the configured default — no register rather than a wrong one.

**Deliberately not the Report screen**, which shares the class-picking helper.
Which day the report opens on is already the `reportDefaultsToToday` setting's
business, and letting the weekday reach in would quietly override a preference the
reader had set. The weekday step is a parameter only the home screen passes.

Existing classes are **not back-filled**. Migration 0080 adds
`class_weekday INTEGER NOT NULL DEFAULT 0`, and `0` is a real state meaning "never
set": guessing Monday would be a lie indistinguishable from a confirmed day, and it
would put the wrong register in front of a teacher with full confidence every
Monday. Such a class is readable, is never any day's class, and shows as "—" on the
Classes screen until someone picks a day. The CSV roster importer creates classes
the same way — a file names a class but says nothing about when it meets.

Readable but not writable, the same split `statement_close_day` uses (0070):
`attendanceClassSchema` admits `0` so a pre-migration class still loads, while
`createClassSchema` requires 1–5 so nothing going through the form or the CLI can
store one. Two classes may share a weekday — a Monday morning and a Monday
afternoon class is ordinary — so there is no unique index; the first by name wins
and the dropdown stays usable.

The rule is pure and lives in `src/lib/attendance/weekday.ts`, with nine tests
covering the weekend, an unclaimed weekday, an unset class on a Sunday (0 is both
"unset" and `getDay()`'s Sunday, which a naive equality check would collide), and
ties.

## 2026-09-02 23:29 — A journal recycle bin, three new games, and a visualizer

Nine bodies of work, committed separately and released together. Migration 0079.

### [Added] Journal: a recycle bin, and a Correct tab to feed it

The Journal section called **Import** is now **Data Management**, holding three tabs:
Import (the CSV importer, unchanged), **Correct** (new) and **Reset** (new). The route
slug and the icon-slot id stay `import` deliberately — renaming either would orphan an
uploaded icon override.

The **Correct** tab finds entries that share a date and a title and lets you delete the
copies you don't want. Delete there means *move to the recycle bin*, which the second
card on the tab lists: restore them, delete them forever, or empty the bin. Clicking any
row opens the entry in the read-only viewer, prefixed `[DELETED]` when it is in the bin.

The duplicate key is date + title compared case-insensitively, deliberately **looser**
than the importer's date + time + title: the importer must not overwrite, and this screen
must not hide. Untitled entries are skipped entirely — three of them on one day is noise,
not a finding.

**A journal entry is not a row**, which is what makes the bin four tables rather than
one. Categories, tags and locations live in child tables, so a bin that copied only
`jrn_entries` would restore an entry stripped of its taxonomy — silent data loss wearing
a safety feature's clothes. Each child table gets a mirror, keyed on the bin's own id so
a purge follows one key and the same entry can be recycled, restored and recycled again.

`jrn_recycled_entries.id` is its own key with the original id kept in `entry_id`. A
restore prefers that original id when it is still free, so a note referring to entry 42
still resolves; if something else has taken it, the restore inserts at a fresh id rather
than overwriting. The bin tables carry **no `updated_at` trigger** and their timestamps
have no default: a row in the bin is immutable, and a trigger would overwrite the very
`updated_at` the restore exists to preserve.

Locked entries **can** be recycled, unlike `deleteEntry` which refuses them — the bin is
what makes that safe — and `is_locked` travels into the bin and back, so unlocking is
never a side effect of a round trip.

The **Reset** tab clears every journal entry, locked ones included, keeping categories,
tags, icons, filters, mappings and templates. This is not a bin operation: nothing
cleared this way is recoverable.

Migration 0079 adds the four tables and **drops `jrn_entry_images`**, created by 0027 for
the standalone journal app's inline base64 attachments and never wired up here — journal
photos come off the filesystem. No reader, no writer, and no migration has touched it
since. That drop is not reversible.

Two new icon slots: `journal_card_duplicates` and `journal_card_recycled_entries`.

**Known gaps, recorded rather than fixed:** Reset does not empty the recycle bin, so
entries recycled beforehand can be restored into an otherwise-empty journal. And
`loadJournalCorrectDataAction` / `countRecycledEntriesAction` are exported but called
from nowhere.

### [Added] Journal: metadata backup and restore

Meta Data gains **Back up all meta data**, downloading a dated JSON file holding every
category and tag with its description and icon bytes, every prefill template, every saved
filter and the module preferences. Below it, a card takes such a file back.

Dropping a file only **plans**: a dialog reports per-kind tallies, how many icons would be
replaced, and that nothing will be deleted and no entries change. Plan and apply derive
from the same lookups so the dialog cannot drift from what the restore does, and the file
is re-parsed server-side on confirm rather than trusting what round-tripped through the
browser.

Entries are deliberately excluded — they already have a CSV path that understands
duplicates and overwriting, and folding them in would mean one file with two very
different merge rules. Everything is keyed by **name**; ids and timestamps are omitted as
install-local. The merge rule is **file wins, nothing deleted**: an existing category
keeps its entry links but takes the file's description and icon, and a name the file
doesn't mention is untouched. Deleting the difference would detach categories from every
entry that used them, which is not something a button called "restore" should do.

Icons inline as base64 rather than as a zip, because the point of the feature is a single
file that round-trips. They are **re-validated** through `decodeImageUpload` on the way
back in: a metadata bundle is a text file a reader can edit, and those bytes end up in a
BLOB this app serves from its own origin.

`photoRoot` is exported for completeness but **never applied** — it is a per-install
absolute path, and restoring it would silently break the entry viewer's photo card.

### [Added] Games: Sudoku, Blackjack and Minesweeper

The Arcade goes from three games to six.

**Sudoku** — Easy/Medium/Hard (44/34/26 clues), notes as a 3x3 mini-grid, row/column/box
highlighting, and a digit that greys out on the pad once placed nine times. Wrong digits
are **entered and counted**, not refused: refusing them would turn the board into an
oracle you could solve by trying nine digits per cell.

**Blackjack** — a bankroll run rather than a hand. 1000 chips, bets 25–250, a six-deck
shoe. Dealer stands on all 17s; naturals pay 3:2; one split per round; no insurance or
surrender, because a button for a bad bet is just a trap. The max bet is a share of the
*starting* bankroll so a run cannot be decided by one all-in hand.

**Minesweeper** — Beginner/Intermediate/Expert, long-press or a Flag mode toggle for
touch, and chording folded into a plain click on a satisfied number. The first click is
always safe including its neighbourhood, and mines are laid *on* that click rather than
laid and relocated. Chording deliberately does not check your flags first — that would
make it an oracle for verifying them.

Each game is **one catalogue key**, with difficulty inside the game. Three keys is the
shape Arrow Clearing shipped with and had to withdraw in migration 0077.

The timed games score in **points, never seconds**: the shared scoreboard ranks by score
descending, so a time in seconds would crown the slowest player in the house. Blackjack
reports chips as points to avoid a third score unit.

Deck primitives were lifted into `playing-cards.ts`, which knows nothing about what a card
is worth, so `PlayingCard` and `CardHand` are genuinely reusable. The Arcade grid moved
from three columns to two (three at `xl`), and **Tetris changed colour**: the seven
strengths of `brass` became the classic literal tetromino palette, since the old ramp left
S, Z, J and L nearly indistinguishable.

**Worth knowing:** Blackjack is the only game that writes a scoreboard row for a loss, on
the reasoning that the `played` count should reflect that somebody sat down. The
instructions read as though nothing is written.

### [Added] Music: a spectrum analyser on the player screen

Once a track is playing, a brass visualizer appears between the cover art and the title,
with a **Bars/Wave** toggle over its top-right corner. The choice persists in
`sys_module_settings`, so it is **module-wide, not per-user** — one person's choice changes
it for everyone.

The bars are bucketed **logarithmically**, which is the whole reason `spectrum.ts` exists:
with a 2048-point FFT at 48kHz, everything below 1kHz — most of what you hear as the song
— lands in the first 4% of the bins, so equal groups give two bars that move and forty-six
that sit flat. The waveform **picks peaks rather than averaging**, because averaging a
waveform erases it: a symmetric oscillation sums back to the midpoint, so an averaged loud
passage looks identical to silence.

The frame loop never touches React state — a visualizer updates sixty times a second, and
routing that through a `setState` would re-render the whole player screen to animate a
decoration. Reduced motion **clears** the canvas rather than freezing it, since a frozen
last frame reads as a stuck UI.

**The sharp edge here is `createMediaElementSource`.** It is destructive and permanent: once
the audio element is routed through the analyser its output no longer reaches the speakers,
so a missing `connect(destination)` would silence every sound in the app on every page,
with the transport still counting up. It is built once, behind a guard, only from a user
gesture, and every failure is swallowed — a visualizer is a decoration, and the right
outcome of "the graph would not build" is a player that still plays music.

`setVisualizerModeAction` reads the current settings and changes one field, because the
writer persists the whole set; a bare entry list would blank the scan allowlist the moment
someone pressed the toggle. Symmetrically, saving the admin scan settings now injects the
stored mode, or it would reset someone's choice on every save.

**Not documented in the music instructions panel** — an omission, not a policy.

### [Added] SQL Explorer: a schema browser, and prose for every table

The admin SQL Explorer splits into **SQL Query** (unchanged) and **Tables Explorer**. The
new tab pairs a "Table references" card — hand-written prose on what each table is for,
grouped by module — with a two-pane browser: a tree of Tables / Views / Indexes / Triggers
and a panel showing up to 500 rows, or the stored `CREATE` statement for an index or
trigger. Per-object **Open in SQL** writes the `SELECT`, switches tabs and runs it.

**BLOB cells are never sent**, only summarised as `<BLOB 24 KB>`: avatar, cover-art and
card-image columns hold whole files, which would cost megabytes a row and render as line
noise. The 500-row cap exists because the grid takes already-fetched rows, so nothing else
stands between the browser and every row of `mus_tracks`.

The reference prose is static rather than read from the database, because SQLite has
nowhere to put a table comment. It can fall behind but can never *hide* a table: anything
unknown lands in a trailing "Unclassified" group. Table names are validated by schema
*and* resolved against `sqlite_master`, because a table name cannot be a bound parameter.

`Tabs` gained optional controlled mode for the tab-jumping; uncontrolled use is unchanged.
`TreeNav` is new — two levels, no recursion, which is exactly what the schema tree needs.

### [Changed] Module carousel graphics are resized on upload

Nothing resized these before: the control only *rejected* over 2 MB, so a 3000x3000 photo
was stored whole and downloaded whole to be drawn in a 192px tile — around a hundred times
more pixels than the screen shows, which is what made the home carousel paint in slowly.

Uploads are now downscaled to fit 800px and re-encoded as WebP. It never crops (that would
silently trim someone's artwork) and never upscales (more bytes to look blurrier). **An
animated GIF passes through untouched**, because `sharp` would flatten it to its first
frame — and unlike a 20px icon, a carousel graphic is the thing being looked at.

Decisions live in `resize-carousel-image.ts` as arithmetic over a width and a height;
only decode and encode cross the `CarouselImageProcessor` port, which is what lets this be
tested with a fake. `sharp` is imported **lazily**: `wiring.ts` is imported by every page,
and a deploy that shipped the binding without libvips once filled `app.log` with
`ERR_DLOPEN_FAILED` on ordinary page views. Deferred, that same install costs one failed
upload and a readable message.

The serving route now sends `immutable` with a one-year max-age, which is only safe because
every caller addresses the image with `?v=<updatedAt>`. That forced a related fix: the
admin control's version was a local counter starting at 0, which under a year-long cache
would make one URL mean different bytes across sessions and pin a stale picture.

`resize-carousel-images` (CLI, `--dry-run` first) backfills graphics stored before this.
There is no undo but a database restore.

**Signature changes:** `setModuleCarouselImage` is now `async`, and `ModuleRepository`
gained a required `listAllCarouselImages()` — documented as backfill-only, since it reads
BLOBs.

### [Added] Favourite photos: a slideshow

The favourite-photos screen gains a **Slideshow** button above the grid, and the lightbox
gains an optional play/pause control. Five seconds a photo.

Any manual step — arrow, key or click — **stops** the run: taking hold of the arrows means
looking at this one properly, and a timer yanking it away two seconds later is the opposite
of what was asked. The timer therefore advances the index directly rather than calling
`goNext`, which pauses on purpose and would have shown exactly two photos. It uses one
`setTimeout` keyed on the index rather than a repeating interval, so a manual step gets a
full interval on the photo it lands on. The last photo **ends** the run rather than
wrapping, so leaving it going finishes on a still picture.

### [Changed] Stocks: the indexes refresh is an icon

The dashboard's "Refresh all" button became an icon-only control that spins while
fetching, matching the other refresh on that screen.

### [Added] Expense: the top-5 cards link through

Each row of "Top 5 biggest spenders" on the Expense dashboard is now a link into
Transactions with that vendor or category already expanded — the same URL contract the
Meta Data cards use, so it is bookmarkable and survives a refresh.

Those cards were also **inventing vendors out of statement prose**. A payment or
redemption line carries no vendor, so the rollup fell back to deriving a brand key from
the description, and "ONLINE PAYMENT THANK YOU" became a vendor called ONLINE, ranked
against real shops. `vendorSpendTotals` filters on the **sign of the group's net** rather
than on a list of banned words: an issuer can reword its statements, but money coming back
to you is not spend whatever the line is called. The trade-off is that a genuine refund no
longer reduces its vendor's total in this one list; `vendorTotals` still returns the true
net for the Meta Data screen, which derives "in use" from it.

Kept as a separate function rather than folded into `vendorTotals` for that reason — the
Meta Data list would otherwise treat a net-negative vendor as unused, and the charts
already apply their own positive-only filter.

`TM` joins the payment-processor prefixes, so `TM *TICKETMASTER` reads as TICKETMASTER
rather than TM. The trailing `*` is still required, which is what stops it eating a
merchant whose name merely starts with those letters.

### [Fixed] Expense: the top-5 vendor cards invented vendors out of statement prose

A payment or redemption line carries no vendor, so the rollup fell back to deriving a
brand key from the description, and "ONLINE PAYMENT THANK YOU" became a vendor called
ONLINE, ranked against real shops. `vendorSpendTotals` filters on the sign of the group's
net rather than on a list of banned words: an issuer can reword its statements, but money
coming back to you is not spend whatever the line is called.

`TM` also joins the payment-processor prefixes, so `TM *TICKETMASTER` reads as
TICKETMASTER rather than TM.

### [Fixed] Expense: the Transactions grid's Edit button did nothing

The form card was uncontrolled, and `defaultOpen` is only read once at mount, so clicking
Edit populated a form that stayed collapsed. The card is now controlled, and picking a
row opens it and scrolls it into view.

## 2026-09-01 16:03 — Tetris, a deployment log, and an import that stops duplicating itself

Six bodies of work, committed separately and released together. Migrations 0077-0078.

### Journal import: entry time is normalized on the way in

The bug that prompted this: re-importing a journal export created a second copy of every
entry instead of skipping it. The duplicate check is `date + time + title` compared as
literal strings, and two exports wrote the time differently — an earlier import stored
`15:30:00`, a later one `15:30`. `"15:30" != "15:30:00"`, so `findEntryIdsMatching`
returned nothing and every row was classified `create`. In the production database 327
entries were stored with seconds and 334 without, and **326 distinct `date + title` pairs
existed in both shapes** — the August import had been duplicated almost in full.

`normalizeEntryTime` (`src/lib/journal/time.ts`) canonicalizes to 24-hour `HH:MM`:
seconds dropped, hour zero-padded, empty left empty. It is applied as a `.transform()` on
`createEntrySchema`, which `updateEntrySchema` aliases, so **every** write path — web
form, CLI, importer — normalizes without each one remembering to. It is applied a second
time in `recordToEntryInput`, deliberately: `matchKeyFor` reads that object *before*
`createEntry` parses it, so without it the check would compare a raw CSV value against a
stored canonical one and still miss.

A value it cannot parse is returned trimmed but unchanged rather than rejected. Entry time
has never been validated, so throwing would newly break an import that works today.

**The existing duplicates were deliberately left in place** — this release fixes the cause,
not the history. Consequence worth knowing: the first import after this normalizes to
`HH:MM` and so still will not match the old `HH:MM:SS` rows. Going forward everything is
consistent; those pre-existing rows are the one seam. Verified against the production data
that no entry uses non-zero seconds, so the canonical form loses nothing.

### SQL Explorer: a Truncate button

Each row of the Tables card gains **Truncate** beside **Open**. It opens a confirmation
reading *"There are N record(s) in table X, are you sure?"*, then empties the table and
resets its id counter to 1.

The count is read when the dialog opens rather than taken from the server-rendered table
list, which can be minutes stale — "are you sure" is worth stating against the current
number. The confirm button stays disabled until the count arrives, so the reader never
confirms against a blank.

SQLite has no `TRUNCATE`; this is `DELETE FROM` plus a `sqlite_sequence` clear in one
transaction, so a delete that lands while the sequence reset fails cannot leave the counter
high. The `sqlite_sequence` clear is guarded by an existence check — that table only exists
once some table in the schema uses `AUTOINCREMENT`, and without the guard the statement
errors outright on a database where none does.

**A table name cannot be a bound parameter**, so it has to be interpolated into the SQL
text. Two defences rather than one: `tableNameSchema` rejects anything that is not a plain
identifier at the boundary, and the repository looks the name up in `sqlite_master` and
uses the *stored* name, never the caller's string. The test asserts injection-shaped names
throw *without reaching the repository*.

This is a genuinely destructive control on the live database behind a single confirm click,
which is the chosen trade-off for an admin tool whose page already warns there is no undo.
It takes no backup of its own.

### Tetris, and an Arrow Clearing that is actually a puzzle

**Tetris** joins the arcade — the second game on the shared scoreboard, catalogue entry
plus view, no schema change (a game is code, not a row).

**Arrow Clearing** was rebuilt. It shipped with three boards, but the difficulty problem
was never board size: measured over 40 generated 9x9 boards, roughly 12 of 22 arrows were
already clearable on the first move, and 421 of 448 such arrows had their head on the board
edge where nothing can ever block them. A third of every board could be cleared in any
order. The generator was replaced and the Easy and Medium tiers withdrawn; migration 0077
deletes their orphaned `gam_scores` rows.

### A deployment history, with the build log attached

New table `sys_deployments` (migration 0078, `sys_` prefix — platform bookkeeping, not a
feature module) and a **Deployments** tab on the About screen listing them.

The design constraint worth recording: the build runs on Windows, the database lives on the
NAS, and writing a live WAL-mode SQLite file across SMB risks corrupting it. So the build
log is *shipped* with the package and recorded on the NAS at startup, the same rule that
already puts `set-startup-message.cjs` and the migration run there rather than in
`REBUILD_PUBLISH_NAS.bat`.

### Favourite photos: a page, and a zip download

Favourite photos move out of a dialog into their own screen
(`src/app/(protected)/favorite-photos/`), and can be downloaded together as a zip via a new
`src/lib/zip/` and an API route that streams it.

## 2026-08-30 15:47 — An arcade, and themes you can build yourself

Two features and a puzzle: the Games module with a shared high-score board, a second
game built on it, and color themes moving out of the code into a screen an admin can
use. Migrations 0074-0076.

### The Games module

A small arcade at **Games & Puzzles**, with three sections — Arcade (the game list, and
the selected board inline), Scores, and Configuration. One table, `gam_scores`
(migration 0074, new prefix `gam_`), registered by 0075. **2048** is the first game.

The decision worth recording is that **the catalogue of games is code, not a table.**
There is deliberately no `gam_games`. A game is only playable if the view that draws it
exists in the build, so a row could name a game this deployment cannot run — and an
admin could "add a game" by inserting a row and get a card that goes nowhere.
`GAME_CATALOGUE` in `src/lib/games/catalogue.ts` is the registry, the same way
`HOME_WIDGET_IDS` and the market-index symbol list are. The rule: *what the app can do
is code; what the user did is data.*

`game_key` is therefore not a foreign key — it references a catalogue key. A score
consequently outlives its game being retired from the list, which is the point:
deleting somebody's high score because a game was withdrawn is a worse outcome than a
scoreboard row whose game is no longer listed.

The board is **shared, not per-user**. It answers "who is best at this", so it is never
filtered by whoever is looking. Scores are immutable and have no update path, and a
score survives the account that set it being deleted, showing as *Unknown player*.

`playedAt` is stamped by the use-case rather than taken from the caller: a
client-supplied timestamp would let a crafted request backdate a score and win every
tie-break in the board's `played_at ASC` ordering. The player comes from the session for
the same reason. What is *not* defended against is a fabricated score — the board is not
re-simulated server-side, which is accepted deliberately for a single-household arcade
where the scoreboard is a bit of fun rather than a contested ranking. Verifying one
would mean replaying every move on the server; `games-actions.ts` says so at the call
site, so the next person doesn't assume it already happens.

### Arrow Clearing

The second game, and a proper logic puzzle. Every arrow occupies a straight run of one
to four cells and points one way; click it and it flies off the board — but only if
every cell between its **head** and the edge is empty. A blocked arrow bumps and stays
put. Clear the board to win. Easy (5x5), Medium (7x7) and Hard (9x9).

**Levels are generated in reverse, which is what guarantees they are solvable.** Arrows
are "shot in" from outside the grid: each is placed only where its own exit is clear *at
the moment it is placed*. Because clearing an arrow only ever frees cells, an arrow
whose exit was clear when it was placed still has a clear exit once everything placed
after it has gone — so replaying the placements backwards always empties the board. The
obvious alternative, scattering arrows and then testing solvability, needs a search per
candidate board and can fail, so it would need a retry loop with no bound. This
construction cannot produce an unsolvable board at all. The test asserts it over 180
generated boards rather than trusting the argument.

Two details that decide the game and are pinned by tests:

- **Only the path in front of the head is checked.** The tail follows exactly where the
  head has already been, so a clear run for the head means the whole piece can leave.
  Walking every cell of the arrow instead would find its own tail and report every arrow
  as blocked by itself.
- **A board in play can never become unwinnable.** Clearing an arrow only frees space,
  so no move can strand you. `isStuck` exists anyway, so that a future change — moving
  arrows rather than clearing them, say — cannot silently do it.

**Three catalogue keys, not one game with a difficulty setting** (`arrow-clearing-easy`
/ `-medium` / `-hard`). The scoreboard sorts on score alone, so a single shared key
would rank an easy clear against a hard one. Scoring is 100 a cleared arrow less 15 a
wasted click, floored at a tenth of full marks — so a badly-played big board still
outranks a badly-played small one, where a floor of zero would call them equal.

Hint highlights a random arrow that can currently leave, rather than following the
generator's own solution order, which would walk you through the whole puzzle. Undo
steps back one arrow and restores the miss count with it.

Pieces are absolutely positioned over a **gapless** grid in percentages: a grid `gap`
would make each cell's true offset drift from `index / size` by an accumulating
fraction, so pieces would misalign further down the board. Sound effects are synthesized
with the Web Audio API — no asset files — and the audio context is created on first
gesture rather than on mount, because a browser blocks an autoplayed one and warns on
every page load.

### Color themes are data now, not code

Migration 0076 adds `sys_color_themes` and moves the eight built-in themes into it, so
an admin can build one at **Admin -> Configuration -> Color Themes** instead of asking
for a code change. **On the day it runs the migration changes nothing visible** — the
same eight themes are offered and the same one stays selected.

The builder warns on unreadable color pairings using WCAG 2.1 contrast ratios, computed
in `src/lib/color-themes/contrast.ts` — twenty lines of arithmetic rather than a
dependency, since the formula is fixed by the spec and will not change. The check is
deliberately **warn-only**: nothing rejects a theme. A house style can legitimately want
a low-contrast pairing — the `line` token is barely visible against `paper` in every
shipped theme, which is the entire point of a hairline — so the use-case reports and the
UI shows what it reports.

New `ColorField` component for the eleven color inputs: a swatch that opens the OS
picker with the hex spelled out beside it. Either half alone is a broken control — a
bare `<input type="color">` gives no way to paste a brand hex, and a bare text field no
way to explore a hue.

### Also

- A `game` icon (a gamepad) across every installed icon set. Unlike the Music Library
  addition, no set needed a placeholder — every package had a real controller glyph.
- `game-scores` CLI command, the terminal counterpart of the Scores screen.
- A motion section in `design.md`: keyframes are named classes in `globals.css`, animate
  transform and opacity only, and every animation needs a `prefers-reduced-motion`
  branch. That branch is a judgement call — decorative motion stops, but motion that is
  the *only* feedback for an event has to survive in some form. The arrow bump becomes a
  brightness flash rather than nothing, because it is the only visual sign that a move
  was illegal.

## 2026-08-29 23:17 — Five threads, and a wildcard that was lying to you

A wide release: a fix to the rule language that was quietly matching too much, billing
cycles in the Transactions screen, spend trends in Charts, favourite photographs, an
idempotent journal import, and vendor icons fetched off the web. Migrations 0069–0073.

### The rule wildcard is `%`, not `*`

The one to read first, because it was a correctness bug rather than a missing feature.
`*` was both the wildcard *and* one of the most common characters in the text it matched
against — card descriptions print asterisks constantly (`AMAZON.COM*2A34B5C6`,
`SQ *JOES COFFEE`, `UBER   *TRIP HELP.UBER.COM`). So the pattern language had no way to
spell "an actual asterisk here," and every attempt to name one silently produced a
wildcard: `AMAZON.COM*` read as "starts with AMAZON.COM" but also caught
`AMAZON.COM RETURN CREDIT`.

Every failure was in the **permissive** direction, which is why nothing looked broken.
A rule that quietly matches too much is discovered months later, by which point
transactions have been miscategorised.

`%` was chosen on how often a character actually appears in statement text — it is
effectively absent, and already reads as a wildcard from SQL `LIKE`. `#` was rejected for
being exactly the same trap (`WALMART #` would have become "any Walmart-prefixed text").
Migration 0069 rewrites every stored `*` to `%`, and the rewrite is **exact**: every `*`
that reached the database was a wildcard, so translating it preserves behaviour precisely.
No existing rule changes which descriptions it matches. That is also why it is
unconditional — `*` is a literal from now on, so an untouched pattern would go hunting for
asterisks and match nothing.

### Transactions group by billing cycle

Migration 0070 gives each card a `statement_close_day`, so the list can group spend the
way the card actually bills it rather than by calendar month. A card closing on the 28th
bills 29 Jul – 28 Aug; a card closing on the 5th bills a different stretch entirely.

Nothing about a cycle is persisted — it is derived at read time from the date and the
card's close day, because a billing period is a property of the *card*. Correcting a close
day therefore re-groups the history silently, which is the behaviour you want: the old
grouping was simply wrong. The default is `0`, a real state meaning "never set," rather
than a plausible-looking `28` that would be indistinguishable from a day you had actually
confirmed. Meta Data flags a card still sitting on `0`, so the guess is visible.

A close day of 31 is stored as 31, not clamped — February resolves to the 28th when the
cycle is derived, so "the end of the month" survives.

### Charts grew month-over-month trends

`trends.ts` rolls spend up by **calendar month**, not billing cycle, and the distinction is
the point: a cycle belongs to one card, so cycles give no shared x-axis to compare spend
across cards or categories. Cycles stay the right unit for reconciling one statement, which
is what the grouped Transactions view uses them for. Periods come from the transaction date
rather than the posting date, which plenty of card exports omit entirely. Totals are net, so
a refund reduces its month — a gross number would disagree with every other total in the
module.

Nothing here constructs a `Date`: a `YYYY-MM` period is a substring of `YYYY-MM-DD`, and
routing that through `new Date(...)` would reinterpret it in the runtime's timezone and move
a purchase on the 1st into the previous month.

### Vendor icons, fetched

`src/lib/vendor-logos/` looks a vendor's icon up rather than making you find one. It asks
DuckDuckGo's Instant Answer API what the vendor's website is, then downloads that domain's
icon from Google's favicon service.

**Both are free, keyless and account-free** — worth stating because the first version
guessed `<name>.com` and the second tried Clearbit, which no longer resolves at all
(HubSpot retired the free logo API). Guessing alone produced `unitedstatespostoffice.com`
for USPS, `morrismuseum.com` for a museum that is a `.org` and `tgifriday.com` for TGI
Fridays — four real vendors with good icons all reported as "no logo found."

The guess is **kept as a fallback** rather than deleted, because search is quiet for
exactly the cases guessing is good at: a small business DuckDuckGo has no article for,
where `<name>.com` is simply correct. Between them they resolved 24 of 28 names on a real
vendor list; search alone got 8, guessing alone got 17. A search that throws must not lose
the guess — it is a hint, not a dependency.

A 404 from Google still carries a body (a generic grey globe), so the **status** decides
whether an icon was found, not the bytes. Otherwise a wrong domain would attach a
meaningless globe to a vendor instead of reporting a miss.

### Favourite photographs

Migration 0073 adds `sys_fav_photo`. The home screen's random photo card draws one picture
from anywhere in the archive and replaces it on the next click — that is the point of the
card, but it means a photo you were glad to have seen is one button press from gone, and
finding it again means knowing which of ~20 years of folders it came from. A heart on the
title bar keeps it; a button beside Refresh reads the kept ones back with thumbnails and
notes.

The stored key is the path **from the configured photo root**, not the absolute path the
request asked for. The photo root is a *setting*, so an absolute key would bake today's
mount point into every row — remounting the share or fixing a typo in the setting would
orphan every favourite at once. The absolute path stays derivable. Keys are
case-**sensitive** (unlike `stk_ticker_favorites`, which folds case because `aapl` and
`AAPL` are one symbol): these are filesystem paths on a Linux NAS, where `IMG_1.JPG` and
`img_1.jpg` are two different files.

The heart does not prompt for a note — starring is the frequent one-click action, and a
modal on every press would tax the common case to serve the rare one. Notes are edited
inline in the list. Nothing prunes a favourite: a photo missing today may be a share that
is merely unmounted, so a stale row renders a broken-image placeholder with its note
intact, and removing it is your call.

### The journal CSV import is idempotent

Re-importing the same export is now a no-op instead of a second full set of entries. An
entry already exists when its date, time and title match; content is deliberately not
compared, so a re-export with reflowed body text is the same entry. Nothing is ever
*updated* — a match is declined, not overwritten. `--allow-duplicates` turns the check off
for a file that genuinely holds another copy.

It is **not** a UNIQUE index, for three reasons: migration 0027 explicitly allows multiple
entries per date (two untitled, untimed entries on one day are a legal state), a unique
index would abort outright on any database already holding duplicates — including ones an
earlier run of this importer created — and uniqueness here is an *import policy*, not a data
invariant. Typing the same title twice by hand is your business; importing a file twice is
not. Keeping it out of the schema is what lets the escape hatch exist.

Migrations 0071 and 0072 are the indexes this leans on. 0072 indexes the importer's match
key; the honest gain is narrower than "scan → seek" — an existing date index already
narrowed the range, and the win is the extra `entry_time` seek column plus the index
becoming *covering*, so the count never touches the table. 0071 indexes the taxonomy join
tables by **name**: 0027's indexes all lead with `entry_id`, which covers "which tags does
entry 42 have" but cannot serve the opposite direction, because SQLite can only seek on a
leading column. That made `listTopTags` — which runs on every dashboard render — a full
scan plus two temp B-trees; it is now a covering walk with one.

### Also

- **Attendance exports CSV.** The Report screen gets an Export button and
  `attendance-report --csv` writes the same file, through the same function, so the two
  agree. A student with no entry on a date gets a **blank** cell, not an `A` — collapsing
  that would turn "wasn't enrolled yet" into "missed the class" for anyone totalling the
  column.
- **Attendance cards can read "Lovelace, Ada"**, the order a paper register is usually in.
  Card view only, and missing means off, so an install predating the setting doesn't
  silently reorder every card.
- **`ViewModeSwitch`** is registered in `components.md` — a segmented control for "same
  data, re-cut," deliberately not `Tabs` (tabs put *different* content in one space and
  read as separate places). Below 1024px it becomes a native `<select>`, done with
  `max-lg:` on two elements rather than `useIsCompact()`, so the desktop classes can't
  regress.

## 2026-08-29 09:45 — A vendor is somebody now

**Vendors became a thing you can edit, not just a total.** Until now a vendor existed
only at read time: `vendorTotals` grouped transactions on `exp_transactions.vendor`,
falling back to a brand key stripped out of the raw statement description when that
column was blank — which it is on most rows. That is a rollup, not an entity. There was
no row to hang a description or an icon off, and nothing to rename or delete. Migration
0068 adds `exp_vendors`, and nothing more: the rollup keeps working untouched, and a
transaction still needs no vendor row to group under that name.

Four decisions in that table are worth the ink:

- **The name is the key, and the index is `NOCASE`.** `vendorGroupKey()` already
  upper-cases before grouping, so "Costco" and "COSTCO" are one vendor to every report
  in the module — but SQLite's `TEXT PRIMARY KEY` is case-*sensitive*, so the key alone
  would happily hold both. The unique NOCASE index is what actually enforces one vendor;
  the primary key stays case-sensitive so the spelling you typed is the spelling stored.
- **`upsertVendor` does its lookup by hand rather than `ON CONFLICT`.** The conflict
  target would be the case-sensitive key, so saving "Costco" over a stored "COSTCO"
  would try to insert a second row and trip the NOCASE index instead of updating.
- **There is no foreign key to `exp_transactions.vendor`.** The relationship is
  deliberately loose: an import must never fail for want of a vendor row.
- **Deleting a vendor leaves the transactions alone.** `deleteCategory` blanks
  `category_name`, because "uncategorised" is a real state. Blanking `vendor` would
  instead destroy the tidied name a post-import rule worked out, so it doesn't.

**Meta Data grew a Vendors card, collapsed by default** — the list is as long as your
vendor history, so opening it is a choice. Inside, a Saved / Unsaved pair of tabs with
the counts in the labels, because with the lists split you can no longer see how much is
in the tab you're not looking at, and the unsaved backlog is the whole reason to switch.
The Delete button appears only on a saved vendor; a derived one has no row, so the
button would be a no-op that looks like a failure. Uploading an icon to a vendor that
was never saved creates the row for you — most vendors start life derived from a
statement, and demanding a save first would make every icon a two-step job.

**The vendor donut now shows saved vendors only.** The derived rollups pick up every
one-off spelling a statement description yields, and that long tail swamped the chart.
Saving a vendor is the signal that you care about it. "No saved vendors yet" and "no
spend against your saved vendors" are different answers and the card tells them apart,
since the first one would be a lie dressed as the second.

**Rules can now be re-run over transactions you've already imported.** Each rule has an
**Update Trans** button that applies *that* rule to every transaction it matches,
overwriting what's there — which is what lets a corrected rule fix rows an earlier
version of it got wrong. The ordinary clean-up can't do this and shouldn't: it walks the
processed queue applying whichever rule matches first and only ever fills blanks.

The warning names the fields before it does anything, because the risk of the button is
changing a field you weren't thinking about. **Status is the one field it will not
overwrite.** Status is workflow state rather than a label — a force-apply that knocked
two hundred reconciled rows back to `new` would destroy months of work, and nothing in
the app can undo that. It also leaves the `processed` flag alone: this run happens
outside the import queue, not through it.

**Watch lists, signals and simulation are one screen.** Watching and back-testing are
one workflow — both are about tickers you're *considering* rather than ones you hold —
so Actionables and Simulation merged into **Watch & Test**, three folding cards in one
column, and the stock nav went from nine sections to eight. The five Market-tab cards in
the ticker dialog picked up icon slots at the same time, under a new "Stocks & ETFs
cards" group.

**The random photo card says how old the photo is.** `Random photo · 6 years, 2 months,
20 days ago`, read from EXIF where the file has it and from the file name where it
doesn't — the same order `matchPhoto` already uses. It costs one partial header read of
the single file that was picked, not a scan: the walk is still three directory listings.
The age is computed in the browser on each render rather than baked into the server
payload, so a tab left open overnight doesn't insist a photo is a day younger than it is.

**A calendar-age bug that produced negative days.** `calendarAgeSince` subtracted the
date fields and borrowed from the month before `now`, which cannot work: from 31 Jan to
1 Mar the day deficit is 30 and February only supplies 28, so the answer came out as
"1 month, **-2** days". Borrowing from the other candidate month overstates every
ordinary mid-month span instead, so the borrow is gone entirely — the months are counted
by walking the date forward a month at a time, clamped to the last real day of a shorter
month, and the leftover is a true count of days between two real dates. A span measured
that way cannot come out negative. A sweep over ten years of month-ends is in the test
suite to keep it that way.

## 2026-08-28 23:25 — The home screen is yours to arrange

**Appearance settings moved out of Configuration.** Administration's Configuration group
had grown into a drawer: two screens about how the app is *set up* sat beside three about
how it *looks*. Color Themes, Icons and Dashboard Texture now live under a new **Display
Settings** group, leaving Configuration to Module and Application Configuration alone.

The three moved screens kept their `configuration-*` nav ids and their
`/admin/configuration/*` URLs. That looks inconsistent and is deliberate: `SectionPanel`
derives each icon slot id from the nav id, so renaming them to match the new label would
have silently orphaned every icon anyone had uploaded for those positions — they would
have fallen back to default glyphs with nothing to explain why. A regrouping of the nav is
not a move of the screens, and the ids record that.

**Which cards the home screen shows is now a setting.** *Display Settings → Dashboard
Widgets* lists the five real home screen cards — Module Carousel, Daily Quote, Today in
History, Random Photo, Stock Daily Glance — with a checkbox and a pair of arrows each.
One layout for the whole install, stored as the `home_widgets` app setting
(migration 0067), like `color_theme` beside it.

Four things about it that are decisions rather than details:

- **Ticking a card cannot conjure its content.** Visibility is an AND with each card's
  own condition, never an override: Stock Daily Glance still needs positions and access
  to the module, Daily Quote still needs a quote. A tick only ever *takes a card away*,
  and the screen says so rather than leaving it to be discovered.
- **Hiding a card skips its fetch.** The layout is read before any card data, so an
  unticked Random Photo costs no directory listings over the photo share and an unticked
  Daily Glance reads no positions. Hiding makes the page cheaper, not just quieter —
  which matters most when the NAS is asleep.
- **Two things on the home screen are deliberately not in the list.** The deployment
  message clears itself once acknowledged, so a permanent "hide" would configure
  something already gone; the failed sign-in alert is a security signal an admin should
  not be able to tick away for good. Neither is a card you arrange.
- **Spacing had to stop belonging to the cards.** The carousel was always first and
  carried no top margin while every other card hardcoded `mt-8`. Once any card can be
  first that is wrong in both directions, so the gap follows position — and follows the
  first *drawn* card, not the first ticked one, because a ticked-but-empty card would
  otherwise leave a stray gap at the top of the page.

Adding a card later needs no migration: `resolveHomeWidgets` inserts an id missing from a
saved layout at its catalogue position and drops one that is no longer a card. Inserting
rather than appending is the bug the Stocks dashboard shipped once — a card added at the
top of the catalogue turned up at the bottom of every saved layout — and the test suite
pins it here so it cannot happen twice.

**A photograph on the home screen, drawn at random.** One picture from anywhere in the
journal archive, rerolled on every landing. The walk reads exactly one directory listing
per level — root, year, folder — so a folder of 2,000 photos costs the same as a folder
of three, and no file is opened until the browser asks the image route for the bytes. A
pick that lands on an empty or RAW-only folder re-rolls up to eight times, because those
are ordinary in a real archive and a card reading "no photo found" would look broken. An
unconfigured archive, an unreachable one and an empty one are three different answers, and
the card tells them apart instead of collapsing them into one shrug.

**CSV Analysis got the two-tier nav.** The module now has a Dashboard and a Configuration
section like Music and Expense, rather than one page carrying everything.

**Three fixes.**

- **The Server Log tab was always empty.** The route joined an `app/` subfolder onto the
  working directory, and there is no such folder on the NAS — `start.sh` already cd's
  into the app root before launching. The path never resolved, so the route 404'd forever.
- **A module texture slug was lowercased after it was validated, not before.** With the
  transform last, the pattern saw the raw route param, so `Music-Library` was rejected
  outright rather than normalised — the one case the lowercasing exists for. The
  shadow-row guard behind it had therefore never actually run.
- **The app mark on the module rail survives being slotted.** `SlotIcon` takes an
  optional `fallback` for the one position whose original icon is bespoke artwork rather
  than a glyph from either table. Without it the multi-colour brass badge would have
  quietly become a flat line-art house for everyone who has uploaded nothing.

## 2026-08-28 21:29 — Uploaded icons get cleaned up on the way in

**A 1024x1024 icon was not a high-resolution icon.** Four uploads sat in the database as
~110 KB JPEGs, and they looked wrong at the 16-20px a slot icon actually renders at. The
resolution was never the problem — 1024px into a 16px slot is 64x oversampled. The problem
is that **JPEG has no alpha channel**, so exporting art whose background is the editor's
transparency checkerboard writes that checkerboard into the file as literal grey and white
pixels. At full size it is invisible. At 16px the squares average into one muddy grey block
behind the glyph, and on the compact "Sections" trigger — where the icon is the only thing
in the control — that grey square *is* the button.

**Raster uploads are now normalised before they are stored.** A flattened checkerboard or
solid mat is turned back into real transparency, the dead margin around the artwork is
cropped, and the result is re-encoded as a 256px PNG. The four real uploads went from
108/102/111/111 KB to 19/20/16/16 KB, each with genuine alpha. 256px is deliberate rather
than generous: 20px is the largest a slot icon ever draws, so 256 covers a 3x-DPR phone
with room to spare, and anything larger is bytes in every backup for detail no screen can
show. `normalize-icon-overrides` (CLI) re-runs the pipeline over rows stored before it
existed; it does not run on the NAS, where re-uploading through the browser is the
equivalent.

The decisions — is this border a checkerboard? where does the artwork end? — are plain
arithmetic over an RGBA array in `src/lib/icons/normalize-image.ts`, testable with a
hand-built canvas and no image file, because that is the part that can be subtly wrong.
`image-processor.ts` is the only file that touches `sharp`.

**Detection declines rather than guesses.** A photo, a screenshot, or artwork that bleeds
to the edge is left alone: a false positive punches holes in somebody's art, where a false
negative merely costs a slightly worse icon. One trap found the hard way — cluster the
border colours at the *wide* tolerance. Lossy compression does not preserve a flat tone;
one real upload came back with **38 distinct colours in a single row**, so clustering
strictly split a genuine two-tone checkerboard into buckets too small to pass the agreement
threshold and detection declined an image it should plainly have cleaned. Clearing at the
tight tolerance had the same root cause and two symptoms: a faint grid left behind, and —
because some border pixels stayed opaque — the trim silently doing nothing, since the
content box then reached the frame edge.

**`sharp` is native, and the first NAS deploy of this failed.** `publish-nas.mjs` already
swapped `better-sqlite3` for its linux-arm64 prebuild; its header used to say the app had
"exactly one native module that matters". That is no longer true, and three things about
the second one cost real time:

- **sharp is two packages** — the binding and the `libvips` it dlopens. Shipping the
  binding alone produces `ERR_DLOPEN_FAILED: libvips-cpp.so.8.17.3: cannot open shared
  object file` on first use.
- **The libvips version has to be read from the arm64 binding's `optionalDependencies`,
  after downloading it.** Reading it from the installed win32 binding returns nothing,
  because on Windows libvips is statically linked into the binding — the lookup produced
  `undefined` and the libvips step was silently skipped, which is exactly how the broken
  deploy happened. Guessing does not work either: sharp 0.34.5 wants libvips **1.2.4**,
  where the version numbers alone suggest 1.2.3. A missing libvips is now fatal at publish
  time rather than a skipped step.
- **Git Bash's GNU tar cannot take a `C:\...` path for `-f`** — it reads the drive letter
  as a remote host and dies with `Cannot connect to C: resolve failed`, and `--force-local`
  does not save it. Run tar with `cwd` set to the destination and a relative tarball path.

**The `sharp` import is lazy, and that is load-bearing.** It is reached through
`wiring.ts`, the composition root every page imports, so a top-level import ran on every
render — which is why the broken deploy filled `app.log` with `ERR_DLOPEN_FAILED` on
ordinary page views rather than on an upload. Deferred to first use, the same broken install
costs one failed upload and nothing else.

That distinction is also why `saveOverride` no longer swallows every failure. An
**unreadable image** keeps the original bytes, because a decoder choking on an
odd-but-valid file should not cost the reader their upload. A processor that is
**unavailable** throws, because storing the raw upload would look like success while
quietly producing the exact muddy icon this pipeline exists to prevent — and nothing would
ever say why.

The admin screen now previews each icon at its real sizes, 20px and 16px beside the large
tile, so a glyph that dies small is obvious before a deploy rather than after.

**No migration.** `ico_slot_overrides` already stored the bytes; only what is written to it
changed.


## 2026-08-28 15:32 — Every icon has a name now, a picture behind the day, and rules that say why

**Picking an icon set restyled all seventy-three icons at once, and that was the only
choice on offer.** There was no way to replace *one* — and no way to even ask for it,
because an icon was named by *concept* at the point it was drawn: `<TreeIcon name="quote" />`
sat inside the Daily Quote card, and `quote` is also a Journal nav section, so "change the
quote icon" necessarily changed both. Worse, nothing could enumerate where icons appeared.
Answering "which icon does the Daily Quote card use?" meant grepping the source, which is
why no configuration screen could offer a list.

**Administration → Configuration → Icons now lists every icon position in the app and
lets you replace any one of them.** Upload an SVG or a PNG, and that spot alone changes.
The new concept is a **slot**: a stable id for one *place* (`homescreen_card_daily_quote`)
that declares the concept it falls back to. Resolution runs *your override → the active
set's glyph → the hand-drawn fallback*, and because the last two steps are exactly what
happened before, **a slot nobody has overridden renders identically to the code it
replaced.** That property is what let all 73 positions be converted incrementally instead
of in one risky sweep, and it is what makes migration 0066 safe to roll back.

`ICON_SLOTS` in `src/lib/icons/slots.ts` is now the app's only queryable map of where it
shows icons — previously that knowledge existed only as string literals in eighteen
files. Each entry carries a `where`: the click path in plain English, shown under every
row. That field is load-bearing rather than decorative, because `label` alone stops being
enough at this scale — all five modules have a "Dashboard" section, and two Admin entries
both use the palette glyph.

**Fifty-one of the seventy-three were wired by one change, not fifty-one.** The module and
Admin navs render from data (`*_SECTION_ICONS`, `adminNav`), so there is no call site to
name a slot at; instead each shell passes `iconNamespace="expense"` and `SectionPanel`
derives the id per row with `sectionSlotId`. A new module now needs only that one prop plus
its registry entries. The same trick, `tabSlotId`, covers the eight Music Library view tabs.
That derivation is also the sharp edge: a slot id **must** equal
`<namespace>_section_<slug>` with hyphens turned to underscores, and a mismatch doesn't
throw — it silently stops matching the override. Two such mismatches were caught during
the build (Expense's kebab `meta-data`/`transaction-rules`, and all fourteen Admin ids),
free to fix only because nothing had shipped. `slots.test.ts` now enumerates every real
section and tab slug and asserts each resolves, which is the test that catches the next
rename.

Three glyphs in the top header — the Modules button, My Account, Administration — were
hand-rolled inline SVGs and are now slots, so for the first time they follow the reader's
chosen icon set.

**Uploaded SVG is sanitized on write, not merely served carefully.** `image-upload.ts`
refuses SVG outright and is right to: those bytes come back from our own origin, so one
carrying script is stored XSS. Slots accept it anyway, because inlining the markup is what
lets a custom glyph inherit `currentColor` and tint to the theme — a PNG on an accent
badge is a coloured blob. Inlining also means the `sandbox` CSP that protects the journal
icon route does **not** apply here: that guards a file served as its own document, while
inlined markup runs in the page's context. So `sanitizeSvg` reduces an upload to an
**allowlist** of drawing elements and presentation attributes — `<script>`, `<style>`,
`<foreignObject>`, `<use>`, `<a>`, every `on*` handler and every `href` are dropped. An
allowlist rather than a blocklist because a blocklist ships broken the first vector it
forgets, where an allowlist excludes even SVG features that don't exist yet. It has fifteen
tests, most of them hostile input.

One thing worth knowing about the reads: `listForSet` checks that its table exists before
querying. Every other repository in the app assumes its table is there, correctly — the
app is migrated before it runs. This one can't, because the root layout reads it, so on a
database predating 0066 a missing table wouldn't degrade one screen, it would fail
`next build` outright while prerendering whichever page came first. Writes still fail, but
with a message naming the migration instead of a driver error.

**A photo from the archive now sits behind the home screen.** `PhotoOfTheDay` picks one
from the journal photo archive; `src/lib/journal-photos` grew a `range` use-case for
"which folders hold photos between these dates", which is a generalisation of the
single-date lookup rather than a loop over it — eight months of folders is eight directory
reads, not two hundred and forty. `paths.ts` holds the naming rules and the traversal
guard as pure string logic with no `node:path` and no filesystem, because that file is what
stands between a request parameter and an arbitrary file read, and it deserves to be
directly testable.

**An installed PWA never noticed a deploy.** It is *suspended*, not closed, so returning
to it reuses JavaScript loaded days ago and never asks whether that's current. The new
`src/lib/app-version` hands the client the build ID it booted with and serves the one the
server has now, so `AppVersionWatch` can spot the difference and reload. Both unknowns
count as "no" deliberately — `next dev` has no BUILD_ID, and a dev session shouldn't
reload itself in a loop.

**A transaction rule was identified by its glob pattern everywhere it appeared** — the
list, the delete confirmation, the clean-up log, the `explain-rule` CLI. A pattern says
what a rule *matches* and never why it exists: `*TGI*` doesn't record that the card prints
one restaurant three different ways. Migration 0065 adds `name` and `description` to
`exp_post_import_rules`, back-filling `name` from `pattern` so existing rules stay
identifiable. Both are `TEXT NOT NULL DEFAULT ''` — the name is required by
`savePostImportRuleSchema` rather than by a `CHECK`, so the requirement is enforced where
the message can be useful. `expense-create-rule` is the same thing from the terminal.

Also: a reusable `ChartPie` for part-to-whole shares, with slices under 5% left unlabelled
because the text collides in a thin wedge; shared `chart-options` so chart config stops
being re-derived per view; and `misc_files/` is now gitignored — it holds real card
statements and class rosters, and a file pushed once stays in history even after deletion.

**Migration:** `0065` (expense rule name/description) and `0066` (`ico_slot_overrides`).
Both applied to the NAS.


## 2026-08-26 23:23 — Every timer in one place, a board of benchmarks, and "what if I'd bought then?"

**Three background jobs ran on three timers and nothing could tell you whether any of them
had fired.** The only honest answer lived in `app.log` on the NAS, which meant SSH to
answer "did last night's price refresh happen?". **Administration → Background Tasks** now
answers it in the browser: every job, what a pass actually does, and when it last ran with
what outcome. Two things make it trustworthy rather than decorative. The list is driven by
`JOB_DESCRIPTORS`, not by the rows in `sys_scheduled_runs` — a job that has never run has
no row, and listing the table would have silently omitted exactly the job you were worried
about, leaving "never ran" indistinguishable from "doesn't exist". And a run is stamped
when it *starts*, so `status` is nullable on purpose: a process killed mid-pass reads as
**interrupted**, never as `ok`. `list-scheduled-jobs` is the same answer from the CLI, which
is what you want when the web server itself is the suspect.

The generic bookkeeping moved to a new `src/lib/scheduled-jobs`, out of
`src/lib/scheduled-refresh` — once a second and third job needed the same table, `src/lib/expense`
and `src/lib/auth-events` shouldn't have to import a module named after stocks. The
`stock_auto_refresh` job key is spelled exactly as migrations/0061 spelled it; renaming it
would have orphaned the row every existing install already has. **No new migration** — the
table has been there since 0061.

**The expense auto-import kept its last-run stamp on `globalThis`, so it re-ran on every
boot.** It now persists in `sys_scheduled_runs` like the other two, which is what makes
"once a day" mean once a day on a NAS that `start.sh` cycles on every deploy. The
sign-in-history prune moved the same way in the same release. Its card is deliberately
neither runnable nor configurable: a pass *deletes* history past the 90-day window, so
there is nothing to inspect afterwards and no diagnostic reason to force one.

**The Stocks dashboard opens on an Indexes card** — S&P 500, NASDAQ, Dow, Russell, VIX,
gold, silver, oil, the 10-year yield, the dollar index and bitcoin, in four labelled groups.
Fetched only when you press *Refresh all*, never on page load, so a dashboard visit costs no
network. All eleven reach the existing chart endpoint through `market-data`, so none of them
needed a new client method. `^TNX` is the one to know about: it quotes the 10-year yield as
a percentage already, hence its own `percent` unit. A symbol that comes back with no prior
close reports a flat day rather than `NaN` — the level is still true, only the move is
unknown.

Adding it surfaced a real bug in the dashboard layout resolver, now fixed. New widgets were
**appended** to a saved layout, which is fine for a widget shipped at the bottom and exactly
wrong for one shipped at the top: anyone with a saved layout would have found Indexes at the
foot of their dashboard. A new widget now anchors to its nearest already-known neighbour
from the catalogue, so it lands where it shipped while every deliberate reorder stays
untouched.

**Stocks → Simulation answers "had I bought N shares of this, then?"** — ten windows from
1 Week to MAX, tickable together. A range is a hypothetical *entry date*, not a holding
period going forward: "6 M" buys at the close six months ago and holds to today, so every
row shares one current price and differs only in what it assumes you paid. That's what makes
ticking several at once the point of the screen rather than a novelty. Results are one
`DataGrid` so the five figures compare down a column — and below 1024px it delegates to
`DataGridCompact`, turning each range into a card where eight columns wouldn't fit. The
Price Overlay is normalized on both axes, because plotted as real dates and dollars a
ten-year line squashes a one-week line into a few pixels. **Nothing is saved and no table
was added** — a run is a question, not a position. Gain/loss is price return only; no
dividends, fees or taxes, and the screen says so next to the button. Windows settle
independently, so a symbol younger than its ten-year window is reported unavailable while
the rest still report.

**A `"use client"` file was importing better-sqlite3, and it broke the build.** The new
prune runner reaches the composition root, and re-exporting it from `src/lib/auth-events/index.ts`
poisoned that barrel for every client importer: `admin/security/view.tsx` wanted one pure
helper and three types, and got `node:fs` and a native SQLite addon in the browser bundle —
`the chunking context does not support external modules`. The view now imports from the leaf
modules, and the barrel carries the same warning `scheduled-refresh/index.ts` has had all
along. **The lesson is about barrels, not about this file:** a barrel that re-exports
anything touching `deps` is unsafe for client components, and the failure surfaces as an
unreadable Turbopack trace rather than as a sensible error.

`src/instrumentation.ts` became **`src/instrumentation-node.ts`** in the same fix. Its
`NEXT_RUNTIME !== "nodejs"` guard was a *runtime* check, and Turbopack still statically
followed the `await import()`s into the Edge graph — every `node:crypto`/`node:fs`/`node:os`
warning in that build came from there. The `-node` filename is loaded only for the Node
runtime, so the Edge build never traces the graph at all. Don't rename it back.

Docs: `CLI_registry.md` said "Twelve commands" over a dispatch table that has held
twenty-six for some time; corrected along with its line reference.

## 2026-08-25 22:29 — A scan that finishes, a bar you can see, and a picture behind the music

**The Music Library scan was being killed a fifth of the way in, and `duration: true` was
why.** A scan of INSTRUMENTAL would stall around 25 of 690 files and the screen would say
"this scan stopped reporting — the server probably restarted". That message was right about
the symptom and silent about the cause: `music-metadata`'s `duration` flag reads the
**whole file** when the duration isn't in the header, so over SMB every byte of a 10.9 GB
folder was crossing the network for a tag read. Measured on the NAS: 25ms → 417ms on a 1 MB
mp3, 248ms → 1937ms on a 5.7 MB one — 8–27×. The process died buffering it, and a dead
process cannot write `status = 'failed'`, so the row stayed `running` for ever. The flag is
gone. Durations carried in a header still populate for free; where one is genuinely absent
we now store nothing rather than paying a full file read for it, because duration only
disambiguates a lyrics match between a studio and a live cut — not worth a scan that cannot
complete. 25 was never a clue about the 25th file, incidentally: `PROGRESS_EVERY = 25` means
it was simply the first progress write, and the scan died before the second.

**An abandoned scan now closes itself.** `failAbandonedScanRuns` marks any `running` row
silent for more than two minutes as failed, keeping its frozen counts and any real error.
Called on read rather than by a timer — there is no scheduler here, and the only moment the
answer matters is when someone looks.

**`Progress3D`** — one progress bar for the whole app, and the four hand-rolled tracks are
gone (stock refresh, expense cleanup, music scan, and `UsageMeter`'s own). The track is a
groove cut into the page, a `paper → paper-raised → paper` gradient with an inset lip; the
fill is a lit slab sitting in it, an accent gradient with a white sheen and the same hard
offset shadow `Button` uses — so a filled bar and a button read as the same material. Both
gradients live in `globals.css`, every colour a theme token, and the fill's accent arrives as
a custom property so one rule serves the theme accent and the two semantic tones. This is
the one non-button that takes the hard offset shadow, and `design.md` now says so rather
than leaving the rule contradicted. The music scan's bar sweeps when the total is still
unknown, which is the state its old bespoke `animate-pulse` existed for.

**A module can have its own background picture, and the Music Library is the first**
(*Configuration → Appearance*). `migrations/0064` adds `sys_module_texture`, keyed by module
slug rather than pinned to one row like the dashboard's `0063` — the home screen is not a
module and has no slug, so the two share a library shape and not a table. Upload, opacity,
cover-or-tile and blur, previewed against a real card because judging a background without
the thing that sits on it is guesswork. The picture wraps the section content only, never
the rail or the panel, so a module's navigation stays legible at any opacity. Domain code
sees `hasImage` and never the bytes; those are served by `/api/modules/[slug]/texture`
alone. `modules.md` carries the recipe for the next module that wants one — four lines in
its shell and three actions, no migration.

**Attendance reports gained a Detail format.** The dropdown picks *Brief* (the printable
per-session sheet, unchanged and still the default) or *Detail*: the whole term as a grid,
dates across the top, students down the side, `P`/`A` plus whatever action codes were noted
that day, and a present/absent total per row. Two rules it had to settle. **A date holds
one column carrying that day's latest session** — `0049` dropped the unique index that used
to make a save overwrite the day, so a date can hold several sessions; Brief remains where
an individual one is reachable. And **a cell with no status is not an absence**: a student
who joined in October has no row for September, and `saveAttendance` writes a row for every
enrolled student precisely so "never taken" and "marked absent" stay different facts. Reads
through one new repository method that costs three queries however many sessions a class
has, rather than the two-per-record the per-day path costs.

**The About screen has a Server Log tab.** The last 50 lines of `app.log`, with a Refresh
that actually refetches. Finishing a half-landed change: the tab's markup was in the tree
referencing state that had never been added, which is what was breaking the build — and it
was styled with `btn btn-outline` class names that this app has never had, so the button
would have rendered unstyled even once it compiled.

### Also in this release

Earlier work that had accumulated in the tree, summarised rather than narrated — each
already carries its own migration log or registry entry:

- **The two-tier navigation shell.** A 64px module rail, a 240px section panel and a
  utility header replace the old `TreeNav`; every module got its own shell
  (`music-shell`, `journal-shell`, `stock-shell`, `expense-shell`, `attendance-shell`,
  `home-shell`). `TwoTierShell`, `ModuleRail`, `SectionPanel`, `AppHeader` and `NavMenus`
  are registered in `components.md`; `design.md` describes which tier a new control
  belongs in.
- **Journal: a calendar, photos and templates.** A month/week calendar view over entries;
  a photo card reading the NAS archive by date, with a `PhotoLightbox`; and
  `migrations/0062`'s prefill templates, so an entry of a familiar kind starts filled in
  rather than blank. Plus icon search and generated icons for the taxonomy.
- **Stocks: auto-refresh on a schedule.** `migrations/0061` adds `sys_scheduled_runs` and
  two module settings, so the work Refresh All does happens without anyone pressing it —
  the value history depends on a snapshot being filed daily, and a missed day is a hole
  that cannot be backfilled. Favorite quotes on the dashboard alongside it.
- **Music: folders as a Magic Playlist criterion.** `migrations/0060` adds
  `folders_json`, because a folder layout carries groupings no tag records — a box-set
  rip, a compilation, a "sort this out later" pile.
- **Attendance: roster CSV import**, reusing the shared CSV mapping machinery.
- **The dashboard background picture** (`migrations/0063`), which `0064` above
  generalised, and a `TokenPicker` for records that carry several names.

Migrations in this release: **0060, 0061, 0062, 0063, 0064** — all five applied to the NAS
database, 0064 at 2026-08-26 01:55.

## 2026-08-19 23:22 — Play queue: see it, reorder it, keep it

`migrations/0059` gives the play queue a table. The queue always existed — clicking a
track in any list set it, which is how Next knew what to play — but nothing rendered it
and it died with the page. Now it survives a reload and can be looked at: reorder, shuffle
what is still to come, remove tracks, jump to any row, and pick a repeat mode (off / all /
one). The rules for what plays next moved into `src/lib/music/queue.ts` as pure functions;
they were four lines inside a React callback before, and they mishandled a track queued
twice. Entries are addressed by **entry id, not track id**, because the same track may
legitimately appear twice; there is **one queue, shared**, like the playlists; and a
shuffle leaves the playing track alone and reorders only what follows.

**The queue can be saved as a playlist** — naming a new one or appending to an existing
one. Both, rather than only "create", because playlist names are unique: a create-only
button would dead-end the moment you re-saved a list you were still tweaking. No new
logic; it calls the same two actions the library's selection bar already uses, and the
queue screen simply chooses the tracks differently (all of them, in queue order).

**The player bar moved off the bottom edge — it was covering the section nav.** The nav is
the primary way round a module, so a transient bar must not sit on top of it. Neither bar
hard-codes the other's height: `globals.css` publishes `--tree-nav-height` from
`html[data-treenav]` (4rem bar, 1.5rem puck, `0px` with no nav) and the player reads it as
its `bottom`. The player mirrors its own presence onto `html[data-music-player]`, the same
seam `TreeNav` uses, which is what lets the server-rendered `.app-main` reserve room for a
bar whose presence only the client knows. The `.pb-safe` utility is gone: the new offset
already clears the iOS home indicator, so keeping it would have double-counted the inset.
Anything added to that edge in future publishes a height the same way.

**Lyrics can now be fetched automatically, if you ask for it.** A new Music Library
configuration toggle, **off by default**: with it on, opening the player for a track with
no cached lyrics row sends the lrclib.net lookup by itself instead of waiting for the *Get
lyrics* button. `migrations/0054` had deliberately ruled fetch-on-play out — an outbound
request per track played that the owner never asked for — so this is an explicit switch,
and it stays narrow. Any *stored* answer is left alone, including the retryable
`not_found` and `failed`: auto-retrying those would mean a request on every play for
precisely the tracks that never resolve, so they stay on the button, which already reads
"Try again". `instrumental` is never retried at all. A track is therefore asked about at
most once, ever, however often it is played.


## 2026-08-19 23:22 — Magic Playlists: describe a playlist instead of building it

A new Music Library section that assembles a playlist from a *query* rather than by hand:
pick genres, artists and albums (OR within each field, AND across them) plus a target
running time, and the generator shuffles every matching track and fills toward that
length. `migrations/0057` adds `mus_magic_list` and `mus_magic_list_tracks`.

Its own library module, `src/lib/music-magic` — a distinct domain (criteria and
generation) depending on `src/lib/music` through that module's `index.ts`, not reaching
into it.

**Separate tables from `mus_playlists`, not a nullable `criteria_json` column.** Half the
columns would be meaningless for either kind of row: a hand-built playlist has no
criteria, no target length and no notion of regenerating, while a magic list's track order
is disposable output rather than the thing being curated. Two fully-populated tables beat
one that is half NULL in every row. Criteria are stored as JSON because they are always
read whole; genres and artists as text but albums as ids, mirroring the catalog; tracks
with no duration tag are excluded because they cannot be counted toward a target. The
generated set is stored, so loading a saved list **replays** it and Regenerate is the
explicit re-roll. Track order gets one further pass spacing the same artist apart — a pure
permutation, so it cannot change the set or the running time.

## 2026-08-19 23:22 — Stocks: find a ticker, and star the ones you watch daily

Two additions to the Stocks & ETFs dashboard heading, answering two different questions.

**A ticker search** — a magnifier suggesting symbols the system already knows, partial
matched. `src/lib/ticker-search` merges the three places a symbol can already be known
from (positions, watch-list items, cached profiles), keeps the strongest per symbol, and
ranks prefix hits above substring ones. It adds **no table** — every source already
existed. Free text is allowed, and the answer decides which tab the viewer opens on: a
symbol we hold or watch opens on *Our data*, one we have never seen opens on the *Yahoo*
tab, because its own-data cards would all be empty. Matching is on the **symbol only** —
`stk_ticker_profiles` holds sector and industry, not a company name, so matching a name
would have meant a migration for a search box.

**A favorites star** — the short hand-picked jump list a search box does *not* serve, for
the handful of symbols you open every morning. `stk_ticker_favorites` (`migrations/0058`)
holds one row per symbol, keyed by the ticker itself, since a favorite has no identity
beyond it. Not a column on `stk_stock_positions`: **you must be able to favorite a symbol
you do not hold** — half the point is watching something before buying it — and a position
row for a symbol you own nothing of would be a lie every other query in the module would
then have to filter out. The same argument rules out a column on the watch-list items,
which would additionally tie a favorite's lifetime to a list membership. Starring happens
in **one place**, the ticker viewer's header, because every ticker in the app already
opens that dialog — so one control covers the positions grid, the transaction list, watch
lists, mover rows and both dashboard dropdowns.

## 2026-08-19 23:22 — Grids that count their own columns, and seven more glyphs

**A breakpoint ladder cannot answer "how many of these fit."** `design.md`'s 1024px
boundary decides *which layout shape* a screen uses, and it does that well, but
`grid-cols-4 sm:grid-cols-6 lg:grid-cols-10` treats a 402px phone and an 810px iPad
portrait identically — and below that boundary lies a 3.2x span of widths. So collections
of the same thing (cards, tiles) now use two intrinsic grids in `globals.css`,
`.card-grid` and `.tile-grid`, built on `auto-fit` + `minmax`. The browser computes the
column count from the space actually available, so a card is the same size on a phone as
on a desktop and no part-card is ever left cut off at the edge — including at the widths a
PWA hits that no breakpoint predicts (landscape phone, split view). Applied to the
Attendance tile grids and the Account page, where the old ladder gave a phone ~85px cards
and a desktop ~120px ones.

**Seven glyphs added to the tree icon sets** (`star`, `star-filled`, `search`, `refresh`,
`pencil`, `trash`, `none`), with `scripts/gen-icon-glyphs.mjs` updated to emit them. Some
names are deliberately pinned to the classic set rather than themed: a favorite star
carries *state* through outline vs solid, which a themed substitute would lose. The
per-name fallback is load-bearing rather than defensive — no single set covers all 23
names.

## 2026-08-19 00:26 — Music Library: stream 20,000 songs off the NAS

A new module that catalogs the audio already sitting on the NAS and streams it to a
browser. **Nothing in it ever writes to a music file** — that is enforced in the type,
not by discipline: `MusicFileStore` has no write, move, rename or delete method, so no
code path from the app to a music file exists. Album art is *copied into* the database;
lyrics are cached in the database; no `.lrc` or index file is ever left beside a track.

**The library was measured before it was designed**, and the shape of the data drove
most of the decisions: 20,272 files nested 2–8 levels deep — 10,574 mp3, 8,591 flac, 886
ape, 90 wma, 84 ogg, 25 m4a, 22 wav — with no `Artist/Album/Track` convention. The top
level mixes languages (`CHINESE`), genres (`CLASSICAL`), alphabet buckets (`ENGLISH/A`)
and junk (`NO MUSIC`, `unsort`). So folder position is *not* trusted for metadata:
embedded tags are the source of truth, the filename is the fallback, and an untagged file
groups under its containing folder rather than being invented an album.

**Four tables plus a new prefix `mus_`** (migration `0052`), lyrics in `0054`, and
playlists and play counts in `0056`. `0053` registers the module; `0055` moves its icon
off the borrowed `heart` glyph onto a real music note.

**Audio bytes are never stored in SQLite** — only metadata and a path *relative* to
`MYHOMEBASE_MUSIC_ROOT`. Relative, because the root differs per environment
(`//NAS_DS223/MEDIA/AUDIO` over SMB in dev, `/volume1/MEDIA/AUDIO` on the NAS itself) and
the same database file moves between them. `better-sqlite3` is synchronous, so serving a
40 MB FLAC from a BLOB would block every other page render; `createReadStream` at a byte
offset costs one buffer regardless of file size.

**HTTP Range support is not an optimisation.** It is the difference between seeking
instantly and downloading a whole FLAC first — and on iOS Safari the difference between
playing and not playing at all, because it refuses an `<audio>` source whose server does
not advertise `Accept-Ranges` and answer `206`. Eighteen unit tests pin every awkward
header form (suffix ranges, backwards ranges, multi-range, out-of-bounds → `416` not
`200`) so none of it is discovered by trial and error on a phone. Verified byte-exact
against a real 30 MB FLAC: 1024 bytes requested, 1024 read.

**APE and WMA are catalogued but never playable.** No browser implements either and none
is going to, so 976 of the measured files can be listed and greyed out but not streamed.
`formats.ts` is the single place that decides this, and the verdict is denormalized onto
`mus_tracks.is_streamable` so a browse query can grey out the play button without
re-deriving format rules per row. On-the-fly transcoding was considered and rejected: an
aarch64 ffmpeg binary would peg a 2 GB DS223 and break seeking. Converting them to FLAC
offline is the cheaper answer.

**Scanning runs in two phases because the progress bar needs a denominator.** A fast walk
counts candidate files, opening none; the slow pass then reads tags, reporting the file it
is on. The UI shows a real percentage *and* the current filename, polled from
`mus_scan_runs` — which is a table rather than in-memory state for two reasons: a scan
cannot fit inside an HTTP request (minutes to tens of minutes on the NAS), and progress
held in memory would vanish on a page refresh and be invisible to a scan started from the
CLI. Writes commit in batches of 200 with the event loop yielded between them, so the
rest of the app stays responsive while a scan runs. **A worker thread was considered and
rejected** — it needs a third bundled entry point in `publish-nas.mjs` and a worker path
resolving both under `next dev` and in the standalone build, which is real deployment risk
for a job that is expensive exactly once.

`file_mtime` + `file_size` make re-scanning nearly free: measured at 31 files/sec over SMB
(≈11 minutes for the full library), and a second scan of the same folder skipped all 400
files. Scanning is per-folder by design, which is also how `NO MUSIC` and `unsort` get
left out — no ignore-list setting needed. A `--limit` flag on the CLI turns "how long will
this take" into a measurement before committing to a full run.

**Lyrics come from LRCLIB, not Google.** The feature was asked for as "fetch Google with
title + artist"; that was not built, deliberately. Server-side requests to Google search
from one IP get throttled to CAPTCHA pages, the result markup is obfuscated and changes
without notice, and automated scraping is against their terms — the net effect would have
been a feature that demos once and then rots. `lrclib.net` is free, needs no API key, and
was verified against real tracks from this library (including Cantonese titles) before
being committed to. Four statuses, not a nullable column: `found`, `instrumental` (a real
answer — never retried), `not_found` (retryable; the database is community-contributed and
grows) and `failed`, kept separate so an offline NAS is never remembered as "this song has
no lyrics". Fetched on button press only — 20,272 tracks would mean 20,272 requests to a
service that asks nothing in return.

**The Library section is eight views over the one catalog** — All Songs, Artists, Genres,
Playlists, Most Played, Years, Folders and Folder Hierarchy — each with its own icon, and
the active view in the URL (`?view=`) so it is linkable. Search-first rather than a
listing, because 20k rows is not a usable interface. Playlists are **shared, not
per-user**: a household playlist is meant to be playable by anyone with module access, and
the same track may appear twice in one (a set list can repeat a song). A play is counted
when playback **starts**, which the Most Played view says out loud — that measures "opened"
as much as "listened to", and `mus_play_events` keeps a timestamped row per play so a
stricter definition can be computed over history later without a schema change.

**Music survives navigation.** The single `<audio>` element lives in the protected layout
above `children`, because an `<audio>` stops the moment it unmounts — a player inside the
module's page would cut out on the way to another module. Two new registered components:
`MusicPlayerProvider`/`MusicPlayerBar`, and `SelectionBar` + `useSelection` — a generic
"tick several rows, then send them somewhere" pair that knows about ids and targets rather
than tracks and playlists, so it stays reusable. The player bar is one of the few
components that genuinely switches on `useIsCompact()` rather than restyling: a desktop
transport row does not shrink into 375px, so narrow gets cover, title, one play/pause
button and the scrubber reduced to a 2px hairline.

**A blank-icon bug fixed along the way.** `TreeIcon` renders *nothing* for a name it does
not know rather than falling back, so the invented key `"folder"` left a silently blank
nav row. All 38 section icons across five modules were audited, and a test now asserts
every Library view icon exists in `TREE_ICONS`.

**`publish-nas.mjs` no longer hardcodes the Node ABI.** Upgrading DSM's Node from 20 to 22
moved the ABI from 115 to 127, which made the shipped `better-sqlite3` binary unloadable
and stopped the app at startup with `NODE_MODULE_VERSION` — a failure the script's own
comment had predicted. `NODE_ABI` now defaults to 127 and reads `NAS_NODE_ABI`, the publish
prints which ABI it built for, and `ADMIN_MANUAL.md` documents the symptom and the fix
(`node -p process.versions.modules`, not `node -v`).

One dependency: `music-metadata` (MIT, free). Pure JavaScript with **no native binary**,
which is what keeps `better-sqlite3` the only thing in the tree needing an arm64 prebuild.

Not built, and deliberately: cue-sheet splitting (398 single-file albums, flagged by
`has_cue_sheet` so they can be found later without a re-scan), and APE/WMA playback.

## 2026-08-18 23:20 — Attendance: two registers a day, student actions, and 12 icon sets

Three things that had been sitting in the working tree, shipped together because they all
touch the same module and the same icon plumbing.

**A class that meets twice a day now keeps both registers** (migration `0049`). The
original schema had `UNIQUE (class_id, attendance_date)`, and that uniqueness *was* the
overwrite behaviour — taking the register a second time silently replaced the first. The
index is recreated non-unique (per-class-per-day reads still need it, they just must not
reject a second session) and a `session_label` column holds a readable `HH:MM` so the
session picker can tell `09:05` from `14:10`. Neither step rebuilds the table: SQLite drops
an index directly, and adding a `NOT NULL` column *with a default* is in-place. Existing
rows backfill from `recorded_at`, which is a full ISO timestamp.

**Student actions** (migration `0051`) — a teacher-editable catalog of things worth noting
about one student on the day: "arrived late", "went up to the board and earned extra
credit". A catalog table plus a join table rather than a free-text note column, because a
code can then be counted, filtered and printed on the report. `action_code` and
`action_name` are denormalized onto the join rows for the same reason `class_name` is
denormalized elsewhere: a report printed last term must keep reading the way it did then,
so renaming "Extra Credit" must not rewrite history. Retiring an action sets `is_active = 0`
rather than deleting it — once an action has been recorded, its catalog row is the only
place its icon and description live, so a hard delete would leave past sessions
half-described. Only a never-used action is deleted outright. The actions carry their own
small glyph set (`ATTENDANCE_ACTION_ICONS`), deliberately outside the user-selectable icon
sets, because a teacher-editable list needs a fixed menu it can pick from without a code
change.

**Journal and Attendance stopped sharing a glyph** (migration `0050`). Both seeded with
`book`, so they rendered identically in the app bar, on the home grid and in the carousel.
Journal moves to `journal` (a bound journal with a quill) and Attendance to `roster` (a
class register — checklist rows with ticks). Both `UPDATE`s are scoped by slug *and* by the
old value, so a hand-picked icon is left alone; `DEFAULT_MODULES` is kept in step or "Reset
to Default" would put `book` back.

**The icon generator now bakes tree-nav glyphs too.** `scripts/gen-icon-glyphs.mjs` emits
`TREE_ICON_GLYPHS` alongside the module set, keyed by the same set ids, so a reader's chosen
icon set applies to the section nav as well as the module toolbar. Not every set covers
every concept — flat-color has no paperclip — so `TreeIcon` falls back to the hand-drawn
glyph, which is load-bearing rather than defensive: a keyword-matched near-miss looks worse
than the drawing it would replace.

## 2026-08-18 23:15 — Ticker detail: how far a trade has moved since you made it

Each recorded trade on a ticker's history now carries the price move since it was
executed — per share, across that trade's own share count, and as a percentage.

Measured against the current price already on our own position row, which is what keeps
`getTickerOwnData` a database-only read rather than another quote fetch. Both prices have
to be real for the answer to mean anything, so a trade with no baseline — or a ticker no
longer held, and therefore with no current price — reports `hasMoveSince: false` instead of
a figure quietly computed from a zero. That distinction is the whole point: "no move to
show" and "moved 0%" are different facts, and a percentage derived from a missing price is
worse than a blank.

## 2026-08-16 23:08 — Attendance: take the register on a phone

A new module for teachers. Pick a class, tap the students who are here, press save —
that is the whole interaction, and it is built to work one-handed on a phone, because
that is where a register actually gets taken.

**Five tables, one new prefix `att_`** (migration `0047`). `att_students` is the
school-wide roster, `att_classes` the classes, and `att_class_enrollments` the
many-to-many between them — so a student can sit in Period 1 Math and Period 4 Science
without being entered twice. `att_attendance_records` is one saved session and
`att_attendance_entries` one student's status within it. Migration `0048` registers the
module itself, mirrored into `DEFAULT_MODULES` (a module missing from that list is
*deleted* by "Reset to Default", so the two have to stay in step).

**Everyone starts absent, and a save writes a row per student.** Only the present ones
could have been stored for fewer rows, but then "absent" and "attendance was never
taken" would be the same state in the database, and a teacher needs to tell those
apart. `getAttendanceReport` returns `undefined` for a day nobody took, and a real
report with `absentCount: 3` for a day everyone missed — two different answers, as
they should be.

**Re-taking attendance overwrites the day**, enforced by `UNIQUE (class_id,
attendance_date)` and a delete-then-insert inside one transaction. This is a
**deliberate exception to the "never put a DATE in a unique index" rule** in
`coding-guide.md`. That rule exists because a date collapses two genuinely distinct
events into one row — it came out of `stk_stock_transactions` silently dropping a
second lot bought the same day. Attendance has no such second event: one record per
class per day is the specification, so a collision is exactly the row the write is
meant to replace. Both the migration log and the coding guide now say so, in the place
where the next person will hit the rule and wonder.

**Names are frozen at save time.** `class_name` and `student_name` are stored on the
saved record alongside the ids. Renaming a class or fixing a student's spelling must
not rewrite a register that was already printed, so the ids are for joining and the
names are the historical record. Covered by a test that renames both and asserts the
old report is unchanged.

**The library holds all of it** — `src/lib/attendance` with types, schema, ports,
repository, use-cases and settings, 41 tests across two files. `saveAttendance` rejects
a student who isn't enrolled (a stale browser tab must not write attendance for someone
since removed) and a student listed twice. Both CLI commands, `take-attendance` and
`attendance-report`, drive the same use-cases the web app does.

**Narrow behaviour:** the roster and class grids are `DataGrid`, so they become card
lists below 1024px for free. The attendance list itself is a single column of
full-width tap targets on a phone and two columns on a desktop — a list of large
buttons is already the right shape for a thumb, so it is restyled rather than forked.
The report uses the `print-sheet` / `no-print` classes rather than any per-view print
CSS. No new shared components were needed; `components.md` is unchanged.

**Configuration** holds two preferences — a default class for the home screen, and
whether the report opens on today or on the most recent day with attendance. "No
default class" is stored by *omitting* the settings row rather than writing a blank,
because `moduleSettingEntrySchema` requires a non-empty value.

## 2026-08-16 23:00 — A sign-in log that notices, sector allocation, candlesticks, quotes by paste

Four independent bodies of work, plus the usual crop of smaller fixes.

**Every login attempt now leaves evidence** (migration `0045`, new table
`sys_auth_events`, new column `sys_users.last_login_at`). Before this the application
recorded *nothing* on a failed sign-in — no row, no counter, no IP, not even a console
line. The only trace of a success was `sys_sessions.created_at`, and that row is
deleted on logout. The table records successes, failures and logouts, with the
username as **typed** rather than a resolved account (a failure whose username matched
nothing still has to be recorded), a CHECK-constrained `failure_reason`
(`unknown_user` / `bad_password` / `account_disabled` / `invalid_input`), and the first
`x-forwarded-for` hop as an advisory IP. New library module `src/lib/auth-events`, a
new **Admin → Security** screen, and `reviewed_at` driving a home-screen banner for
admins that persists until the failures are actually reviewed — it queries
`reviewed_at IS NULL`, so nobody can dismiss it on anyone else's behalf.
`last_login_at` is denormalised onto the user so User Management can answer "when did
this person last get in" without touching the event table, and a daily prune in
`instrumentation.ts` drops events past a 90-day window. **Ordinary visitors see no
change at all** — the login error message is byte-for-byte identical, because
`verifyCredentialsDetailed` reports the reason inward while `login` stays blind
outward. Rate limiting and account lockout are explicitly out of scope, not deferred.

**Allocation by sector on the Stocks dashboard** (migration `0046`, new table
`stk_ticker_profiles`). Sector already existed as a live per-ticker read for the ticker
viewer, which is fine for one symbol in a dialog and impossible for a roll-up — a
40-position portfolio would mean 40 outbound requests per render. The data is
near-static, so it is cached, shaped deliberately like `stk_ticker_logos`. The subtle
part is that **a blank sector is a real answer, not a failure**: Yahoo reports no
sector for a fund, which is most ETFs, so a blank row is a negative cache meaning "we
looked and there is none". A *failed request* stores nothing at all — caching a network
outage as a permanent absence is the specific bug avoided. Funds chart under "ETFs &
funds" rather than "Unclassified", which for a fund is the truthful label. A
`manual_sector` override column ships unused on purpose: SQLite can't add a column to a
keyed table without the full rebuild, so an unused column now is cheaper than a
migration later.

**Candlestick charts, and a chart type the reader picks.** New `ChartCandle` — Recharts
has no candle mark, so it's a bar with a `[low, high]` wick pair and a custom shape, and
direction is encoded **twice** (colour *and* hollow/filled body) so it survives greyscale
and red-green colour blindness. The rules live in `src/lib/shared/chart-candle.ts` with
tests: high/low are re-derived as the max/min of all four prices, because Yahoo
occasionally reports a high fractionally below the close on thin volume and an unclamped
wick then draws *inside* the body. OHLC rides along in the history response the
market-data client was already receiving and discarding, so it costs no extra request.
The ticker viewer's Price History gains a Line ↔ Candles toggle; separately,
`ChartToolbar` gains a chart-type selector (`line`/`bar`/`area`/`scatter`), which the CSV
Analysis chart builder now uses instead of its own.

**Daily quotes by paste** — the admin screen splits into **Add Quote** and **Import
from Newsletter**, the latter parsing a pasted 3-2-1 issue and importing the quotes it
finds. `view.tsx` shrank by ~120 lines as the forms moved out into their own routes and
a shared `quote-form.tsx`.

**The Stocks refresh control moved to the heading it acts on.** The old "Refresh &
snapshot" collapsible card was a lot of furniture around one button, and being
collapsed by default it hid the very control it existed to hold. It is now an icon
beside the Dashboard heading with a progress strip under the divider. It still walks
positions one at a time from the client, because a server action returns once and so
can't report progress — one round trip per ticker, which costs nothing extra since the
upstream quote fetch dominates either way, and buys a live line per symbol.

**Chrome and screen reorganisation.** Everything about the reader collapses into one
avatar dropdown in the app bar — My account, the layout switch, Administration, Log out
— freeing the row on a 390px screen and putting log-out and whole-UI-layout changes
behind a deliberate second click. The app-bar logo now points at `/?home=1`, because
with a favourite-module startup preference on, `/` redirected away and the home screen
was unreachable. Every module's `TreeNav` gains a module badge at its head, so the
reader can see which module the sections belong to — on compact that was nowhere on
screen. The Journal's New Entry card is now behind a title-row button (a context, since
the header and the card straddle a server boundary), and its Top Tags / Top Categories
cards merge into one Statistics card showing each taxonomy's uploaded icon.

Smaller: a new `Comments` chip component for notes parked beside a feature; `showToolbar`
on `DataGrid` for dashboard cards where the controls row is pure chrome; a
`useCurrentPosition` hook behind the Journal's new GPS + Weather button; new `TreeIcon`
glyphs including a redrawn `quote` and a distinct `stock-quote`, which the Stocks
"actionables" section now uses instead of borrowing the quotation-mark icon.

## 2026-08-15 20:47 — Install it like an app: per-user startup, launch screens, Daily Glance on the home page

Five bodies of work land together, most of them pulling in the same direction: the
app should open where you actually want it, and look like a real install while it does.

**Per-user preferences** (migration `0044`, new table `sys_user_preferences`). Every
stored setting until now was global — `sys_app_settings` holds the theme and app name
for the whole install, `sys_module_settings` a module's configuration for everyone who
opens it. This table is the per-user counterpart, and its first two keys let someone
skip the home screen: pick a **favorite module**, turn on **open it on startup**, and
logging in drops you straight into the module you actually use. New library module
`src/lib/user-preferences` owns the whole use-case — `getUserPreferences`,
`saveUserPreferences`, the `resolveUserPreferences` / `userPreferencesToEntries` pair
that types the `TEXT` values, and the pure `resolveStartupDestination` that makes the
redirect decision. Shaped after `sys_module_settings` (0006) rather than
`sys_app_settings` (0002), since the owner has to be part of the identity:
`UNIQUE (user_id, preference_key)` makes a save a single upsert and doubles as the
lookup index. **Deliberate divergence from 0006:** that table writes with
`replaceForModule` (delete-all, re-insert), this one writes per key, so a screen
saving one preference can't silently wipe a preference it didn't know about. Three
obligations SQL can't enforce are handled in code — `SqliteUserRepository.deleteUser`
clears these rows in its existing transaction (no FK to cascade),
`resolveStartupDestination` returns `undefined` when the favorite is no longer among
the user's accessible modules so a stale preference degrades to the home screen
instead of redirecting into a module they can't open, and the redirect only ever
targets a module route, never the home page, so there is nothing to loop. The redirect
runs *before* any of the home screen's own data is read, so a redirected visit doesn't
pay for a quote, the journal and the positions it will never render. Also reachable
from the CLI as `user-preferences`. `resetSettingsToDefaults` deliberately leaves this
table alone — wiping everyone's personal preferences isn't what "reset the application
settings" should mean.

**Installable PWA polish.** The manifest gained a stable `id` of `"/"` — without one
the browser derives the app's identity from `start_url`, so changing that URL later
would register a *second* installed app instead of updating this one; it must never
change. It also gained **home-screen shortcuts**, built from the visible modules
rather than a hardcoded list so renaming or hiding a module in admin is reflected
too (Android shows at most four and only reads them at install time, so an existing
install keeps its old set until reinstalled). New library module `src/lib/pwa` and
`npm run gen:splash` generate the 24 **iOS launch images** in `public/splash/`, emitted
as raw `<link rel="apple-touch-startup-image">` tags because Next has no metadata API
for them. Unlike the manifest and `themeColor`, these PNGs are static and bake in the
default theme's background — they can't follow the active theme.

**Daily Glance moved to the home screen**, from the Stocks & ETFs dashboard to the top
of the landing page: it's the first thing worth seeing when you open the app, which is
doubly true now that opening the app can land you here. It shows only for someone who
can actually open the module it belongs to, and only once they hold a position, so an
empty portfolio renders nothing rather than a card of zeroes above the app title.
`glance` is gone from `DASHBOARD_WIDGET_IDS`; a layout saved before this release still
names it, and `resolveDashboardWidgets` drops it the same way it already dropped any
retired widget — covered by a new test, since those users must land on a working
dashboard rather than a hole or a throw.

**The About page's change log renders inline markdown.** New `parseInlineMarkdown` in
`src/lib/change-history` splits a line into styled spans — bold, italic, code, links —
with the regex work under test in the library rather than loose in a `.tsx`. `code`
is claimed *before* any emphasis rule so backticked identifiers and paths (`**/*.ts`,
`snake_case`) survive intact, and the underscore spellings require a word boundary
either side, or a bare constant like `MAX_JOURNAL_ICON_BYTES` would parse as bold.
An unterminated marker stays literal text, so a typo shows up on the page instead of
swallowing the rest of the line. The block renderer also learned `####` headings,
fenced code blocks and one level of nested bullets. Same page: the memory figures that
have a denominator became meters via a new **`UsageMeter`** component (registered in
`components.md`) — system RAM on one row, Process RSS and Process Heap on the next.
The percentage is printed beside the label so the fill is never the only channel
carrying the value.

**Also:** journal categories and tags are now clickable from `JournalViewer` via new
`categoryHref` / `tagHref` props, linking to a pre-filtered Entries list — the caller
owns the URL, as with `previousHref`. The `--app-bar` theme token was reverted: the
top bar and a module's `TreeNav` section bar go back to `bg-paper-raised`, undoing the
one-release-old experiment from `be17c67`. And on the My Account screen, **Choose file**
is now a real button with the shared drop shadow instead of a bare file input, with
the chosen filename on its own line below it.

## 2026-08-14 23:01 — My Journal: a filtered Entries browser, category/tag icons, and self-migrating deploys

Three bodies of work land together.

**Entries browser with saved filters** (migration `0043`, new table
`jrn_saved_filters`). A new **Entries** section in My Journal builds a condition
tree in the UI — one level of AND/OR groups, each holding N conditions — applies it
to the entry list, and can save it under a name to pick from a dropdown later.
New library modules `filters.ts` (`buildFilterSql`, `describeFilter`, the
per-field operator table) and `filter-query.ts` (a text query parser), plus
`findEntries` / `listFilters` / `getFilter` / `saveFilter` / `deleteFilter`
use-cases and route-local `journal-entries-view`, `journal-entries-panel`,
`journal-filter-builder`, `journal-taxonomy-view` and `journal-shared` views.
`filter_json` is a deliberate JSON-column exception on the same grounds as
`csv_chart_presets.options_json`: variable shape defined by the builder, replaced
wholesale on save, never queried by SQL. Correctness therefore lives in code —
`journalFilterSchema` validates the tree **on read as well as on write** using the
widening-envelope pattern, an unparseable row is reported as unreadable rather
than thrown, and `buildFilterSql` emits named parameters only, mapping field names
through a fixed allowlist so a JSON `field` is never used as a SQL identifier.
`UNIQUE (name)` makes save a single upsert, so saving under an existing name
overwrites it. GPS/location conditions are anticipated and deliberately not built.

**Icons for categories and tags** (migration `0042`). Each journal category and
tag takes an uploaded icon, served by new routes
`/api/journal/categories/[name]/icon` and `/api/journal/tags/[name]/icon` and shown
at the right of an entry's date/time row. Stored as a `BLOB` + mime type, matching
`exp_categories.icon_image` (0034) and `stk_investment_accounts.icon_image` (0037),
so the bytes never ride along in a page's JSON payload — the category/tag reads in
`repository.ts` moved to explicit column lists to keep the blob out of every normal
query. PNG/JPEG/WebP/GIF only, capped at 128 KB (`MAX_JOURNAL_ICON_BYTES`) via the
shared `image-upload.ts` helper; SVG is excluded because it can carry script from
the app's own origin. The same migration drops `jrn_icons`, dead schema since 0027
that no repository or route ever read or wrote. `EntryViewer` also gained
`onShowAllLocations` (a multi-pin map, only offered when an entry has more than one
location) with `#n` prefixes on the location rows matching the numbered pins, and
`CollapsibleCard` gained `titleIcon`.

**Deploys apply their own migrations.** `start.sh` now runs `migrate.cjs` in the
window after the old process stops and before the new one binds — the only safe
moment, since a schema change against a live database risks a locked write and
starting first would serve new code against an old schema. It's gated on
`DEPLOYED=1` so a crash-restart never migrates, and a migration failure is
deliberately fatal rather than bringing up a build whose schema didn't land. This
removes the one hand-run SSH step that could silently be skipped (and once was —
it shipped a screen answering "no such column"); `ADMIN_MANUAL.md` and
`INSTRUCTION_SETUP_SYNOLOGY.md` updated to match.

**Also:** the top toolbar and a module's `TreeNav` section bar now share a new
`--app-bar` theme token — a neutral dark grey, a step below `--paper`, so the two
pinned nav edges read as one chrome layer framing the page.

## 2026-08-14 — CSV Analytics: add columns without re-importing a file

Follow-up to the custom-columns feature (`058e8ef`): adding a new column during
append/truncate no longer requires dropping a new CSV file first — a new
`addColumns` repository method runs `ALTER TABLE ... ADD COLUMN` against the
entry's per-entry table directly (existing rows get SQLite's default `NULL`) and
updates its stored `columns_json`. This is a raw `ALTER TABLE`, not the
copy-rename-drop migration pattern, because it targets one of CSV Analysis's
user-generated per-entry tables (`csv_` prefix, created at runtime by
`buildCreateTableSql`) rather than one of the app's own fixed-schema tables — the
same runtime-DDL treatment those tables already get from create/drop.
`createEntry`'s new-column handling also had a bug fixed: it was reading new
columns' typed values by header, which doesn't exist for a column with no file
header — now reads by the column's `name`. Zod schemas for both create and
update gained a `.refine` requiring every new column to have a non-blank typed
value before submission.

## 2026-08-14 — ModuleCarousel: a grid on desktop, coverflow stays on phones

`ModuleCarousel` (the home screen's module picker) now renders two different shapes
depending on `useIsCompact()`, not one: **on `full` it's a wrapping grid** of every
module's tile (image/icon, name, description) shown at once, and **on `compact` it
keeps the coverflow** (selected tile centred and scaled up, neighbours dimmed either
side, arrow keys / swipe / dots to rotate). Desktop has the width to show every
module without asking the reader to click through one at a time, so the coverflow's
reveal-one-at-a-time affordance no longer earns its keep there; a phone doesn't have
that width, so it keeps the original interaction. The rotate keydown handler is now a
no-op on `full`, since there's no selection to rotate. Also fixed two doc comments
that had drifted to say "height"/"vertical scroll" for values that are still used as
horizontal pixel offsets in the (still-present) coverflow code. `components.md`
updated to describe both shapes.

## 2026-08-14 00:03 — Today In History moved to the landing page

Moved the **Today In History** card off My Journal's home screen and onto the
app's landing page (`(protected)/page.tsx`), placed right after the Daily Quote
card. Extracted it into a new one-off `TodayInHistoryWidget`
(`(protected)/today-in-history-widget.tsx`), mirroring `DailyQuoteWidget`'s
pattern (a route-local widget, not a registered component) — it fetches via the
existing `listTodayInHistory` use-case, unchanged, and clicking a row still opens
that journal entry. My Journal's `JournalView` and `JournalSection` no longer
fetch or render it.

## 2026-08-12 — DataGrid: column headers popped up into a 3D bar

Gave the shared `DataGrid`'s column-header row a more pronounced, modern lifted look so it
reads as a raised bar floating above the scrolling rows (it affects every grid — User
Management, Stocks & ETFs, CSV Analytics, SQL Explorer, and MyJournal, since they share the
one component). Each header cell now casts a layered drop shadow — a brighter inset top
bevel for the lit edge, a faint inset bottom shade for depth, a deep diffuse cast shadow and
a tight grounding shadow — on top of the existing `bg-brass-soft` bar and sticky `top-0`
positioning. No markup, layout, or API changes; styling only.

## 2026-08-12 — My Journal: home-screen entry search

Added a **Search** card to the journal home screen. A small **Search** button on the card's
title line (always visible, even collapsed) opens the card to an inline input; submitting
searches the full journal text and shows a 3-column result grid — **Date/time, Title,
Content** — with the keyword **highlighted** (`<mark>`) wherever it appears. Clicking a row
opens that entry.

- New `searchEntries` use-case in `src/lib/journal/` (use-case → port → SQLite repo): a
  case-insensitive substring match across an entry's date, time, title, content, place,
  categories, and tags, newest journal date first, capped at 50 results. LIKE wildcards
  (`%`, `_`, `\`) typed by the user are escaped so they search literally. Blank terms return
  nothing rather than dumping the journal.
- New `searchJournalEntriesAction` server action and a route-local
  `JournalSearchView` (`journal-search-view.tsx`) wired into `JournalView` at the top of
  the home screen. The grid reuses the registered `DataGrid` (export + status bar), with its
  built-in search disabled so the card's own input is the only search box.
- The result content cell is clamped to 3 lines so a long entry doesn't explode the row;
  the highlight still shows where the keyword matched.

## 2026-08-12 — The journal entry viewer became `JournalViewer`

Renamed the registered `JournalEntryCard` component to `JournalViewer`
(`src/components/journal-viewer.tsx`), the journal counterpart to `TickerViewer` — the
single shared component for displaying a journal entry wherever it's viewed (currently the
entry screen at `/modules/journal/entries/[id]`; any future print/export view shares it).
No API change: same props, same behavior. Updated the one call site
(`entry-screen.tsx`), `components.md`, and `design.md`. The git history keeps the original
file via a rename, so `JournalViewer` is the same component under its new name, not a
duplicate.

## 2026-08-11 14:51 - Manual release

Manual release on 2026-08-11 14:51. Published to: NAS.

No described entry: this release was shipped with `scripts\manual-release.ps1`.
Run `/release` instead when the changes deserve a written summary.

## 2026-08-10 21:48 — The section tree became a bar, and surfaces learned to lift

**No migration in this release.**

Two bodies of work, both about the desktop layout. The section nav stopped being a column
down the side and became a bar across the top — finishing the direction the last two
releases set on the phone. And the nav bars and cards picked up a real elevation, so a
layered screen reads as layers rather than as flat panels butted together.

### [Changed] `TreeNav`'s `full` state is a horizontal bar, not a 256px column

The compact layout has been a bar since the release before last. Desktop kept the nested
tree in a `w-64` column — which meant a quarter of a 1024px window was spent, for the
whole visit, on navigation that gets read once on arrival. `full` is now the same shape as
the compact bar: a row of chips across the top of the section, with the content taking the
full width beneath it.

**Every chip is labelled here**, unlike compact, which names only the active one. That's
the whole reason the two states differ — a desktop row has room for eight labels and a
390px phone doesn't.

`rail` and `strip` are unchanged and still columns, which is the interesting consequence:
**the nav now changes orientation with its state, not just its width.** A shell laying nav
and content out in one flex row would squash a full-width bar against the content beside
it, so a shell has to stack for `full` and go side-by-side otherwise — and only the nav
knows which it currently is. Hence a new `onStateChange` prop, raised on every change *and
once on mount* after the stored preference is read; a shell told only about *changes*
would render side-by-side for one paint and jump when a stored `full` came back. It has to
be memoized — it's raised from an effect keyed on the callback.

### [Added] `GroupChip` — group headings became dropdowns

A bar can't nest, and the compact bar's answer (drop the headings) wasn't available on
desktop: Administration's `Configuration` is the **only** route to four screens. So a
heading is now a chip that opens its children beneath it — closed on outside click,
Escape, and on picking a child, and taking the accent when one of its children is current.
The listeners are attached only while open, rather than four handlers running on every
click in Administration.

**The full bar wraps; the compact bar still scrolls sideways.** A scroll container clips in
*both* axes — setting `overflow-x` computes `overflow-y` to `auto` — so a scrolling row
would cut the dropdown off at the bar's own bottom edge, which is exactly where it hangs.
Wrapping costs a second row only on a genuinely narrow desktop window. Compact has no
groups to open, so it keeps the scroll.

The flip side, stated plainly: **compact can't reach a grouped leaf that has no other
route**, because a dropdown affordance doesn't fit a 390px row.

### [Added] `SectionLayout`, shared by the two module shells

`ExpenseSection` and `StockSection` are *server* components — they read `deps` directly —
so neither can hold the nav's state. Both now hand their already-loaded body to a small
client component that owns the row/column decision. It takes the nav as a **slug**
(`"expense" | "stock"`) rather than the element, because a render prop wouldn't survive the
server/client boundary; it imports both navs and picks one. Admin does the same thing
inline, since it has one nav and already had the state.

### [Added] Elevation for nav bars and cards, as four CSS classes

`AppChrome`'s two bars had a hard-coded `shadow-[...]` arbitrary value each; `CollapsibleCard`
had no lift at all. Both now use named classes in `globals.css`:

- **`.nav-raised-top` / `.nav-raised-bottom`** — a 1px inset highlight on the lit edge plus
  a soft wide cast shadow. Two classes because the cast falls *away* from the light, so a
  bottom-pinned bar's shadow has to point up at the content it overlaps rather than off the
  screen. Used by the app bar, the module tabs and the section bar.
- **`.card-raised` / `.card-raised-hover`** — softer and flatter than the nav bars, and
  nothing like `Button`'s hard offset edge; `design.md` keeps cards calm. Three layers: the
  inset highlight, a hairline ring that deepens `border-line` from *outside* so the token
  still inverts per theme, and a tight cast shadow. Hover grows the shadow rather than
  translating the card, which would shift `CollapsibleCard`'s toggle out from under the
  pointer mid-click.

All the alphas sit in the range `design.md` calls safe for either polarity, so they read on
Daybreak (where `paperRaised` is pure white) as well as on the dark themes. Defined once
rather than inline at the call sites, so the pairs can't drift apart.

### [Removed] `getModuleCode` and the three-letter module code

Every module page printed a derived code — `REI`, `EXP` — above its title in brass
monospace. It was decoration: the heading directly beneath it already names the module, and
the code appeared nowhere else after the collapsed sidebar that once used it was retired.
`src/lib/modules/format.ts` and its test are gone, along with the now-unused `code` field on
`AppChromeLink`.

### [Added] `CLI_registry.md`

A reference for driving the app from a terminal: the 12 commands that exist today, the full
inventory of library use-cases a command *could* call, and the gap between them. Derived
from source rather than from running anything. Useful because discovery is currently by
failure — `npm run cli` with no arguments prints the list and exits 1.

`.claude/commands/release_myhomebase.md` was renamed to `.claude/commands/release.md`.

---

## 2026-08-08 22:29 — The app tells you when it has just been redeployed

**Adds migration `0041_seed_startup_message_setting`.** Seed data only — no schema change.

Three bodies of work: a deployment notice on the home screen, the finish of the compact
section bar the last release started, and a server-action authorization fix in user
management.

Publishing to the NAS is silent. The files land, the keepalive task cycles the process
within the minute, and anyone already looking at the app has no idea they're now on a new
build. This adds a one-shot notice: the first person to reach the home screen after a
deployment gets a modal saying so, clicks OK, and it's gone.

### [Added] `STARTUP_MESSAGE`, a one-shot home-screen notice

A new key in `sys_app_settings`. Non-blank means "show this on the home screen"; the OK
button clears it. A deployment writes `A new deployment is published on <timestamp>`, but
the mechanism is general — set it to anything and the next visitor sees it once.

**Dismissal is app-wide, not per-user.** It's one settings row, so whoever clicks OK
clears it for everyone. That's the intent for a deployment notice — it's an announcement,
not something personal — but it does mean dismissing on a desktop means the phone never
sees it. Per-user would need its own table.

**The value is blank, never NULL.** `sys_app_settings.value` is `TEXT NOT NULL`, and
relaxing that in SQLite means a full table rebuild for no behavioural gain, so blank is
the "nothing to show" sentinel. `getStartupMessage()` maps blank *and* whitespace-only to
`undefined`, so nothing outside the library ever compares against `""`. Written up in
`coding-guide.md`, since the next blankable setting will face the same choice.

`settingUpdateSchema` stays strict (`.min(1)`) — it's what the admin Application
Configuration screen posts, and blanking `application_name` there would leave the UI with
no wordmark. The blankable path got its own schema and its own upsert (`setValue`) rather
than loosening the shared one for every setting.

### [Added] The deploy writes the key on the target, never across SMB

`REBUILD_PUBLISH_NAS.bat` reaches the NAS only over a network share, and writing a live
SQLite database across SMB risks corrupting it — the app holds it open in WAL mode. So the
batch file doesn't touch the database at all. Instead:

- `publish-nas.mjs` bundles **`set-startup-message.cjs`** next to `migrate.cjs`, plain CJS
  so the NAS still needs no `tsx`. It's bundled rather than `tsc`-compiled because it
  imports from `src/lib/` and the `@/` alias has to resolve at build time.
- **`start.sh` runs it after a trigger-driven restart** — gated on `deploy.trigger`, so a
  crash-restart brings the app back without claiming a release happened. The timestamp is
  therefore when the build actually went live, not when the files were copied.

The setter **never exits non-zero.** Opening the database is inside the try block, so an
unreachable or missing DB warns and exits 0 rather than failing the publish — the new build
is already serving by then, and a missing banner is not a failed release.

`start.sh` is excluded from the publish on purpose, so **this one needs a manual
`scp` to the NAS** before it takes effect. `ADMIN_MANUAL.md` gains a
`grep -c set-startup-message` check alongside the existing `deploy.trigger` one.

### [Added] `set-startup-message` CLI command

The use-case is reachable from the terminal as well as the web app, per the architecture
rule: `--show`, `--clear`, a custom message, or no argument for the standard deployment
wording. `formatDeploymentMessage()` lives in the library so the CLI, the NAS and the
Windows publish all emit the same sentence instead of three drifting variants.

### [Changed] Windows publish, then retired

`REBUILD_PUBLISH.bat` also bundles and runs the setter, after its migration step and from
inside the destination folder. It was verified working — but the Windows target is being
retired in favour of the NAS, so this is likely its last release. `C:\webapp\MHB` is
untouched by this one.

### [Added] `Puck`, and the compact section bar finished

The previous release turned a module's `TreeNav` on its side below 1024px; this one
completes it. The round target a minimised bar leaves behind is now a registered
component — three of them are in play (top bar, module tabs, section bar) and they were
being rebuilt each time.

**Give each puck its own corner.** They're all `fixed`, so two sharing one stack
invisibly and only the top is ever pressable. `position` carries stacking as well as
placement because there's no `tailwind-merge` here — a built-in `z-40` couldn't be
reliably overridden by a caller's `z-30`.

The supporting CSS landed too: `tree-nav-sticky`, `tree-nav-bleed` and `tree-nav-puck` in
`globals.css`, all keyed to `html[data-viewport="compact"]` rather than a media query,
because the layout can be pinned and a 1400px window can legitimately be compact.
`TreeIcon` gained a `hasTreeIcon` companion — an unknown key renders `null`, which is fine
in a labelled row and a blank button on an icon-only puck.

### [Fixed] User-management actions checked authentication but not admin

Every action on that screen acts on *someone else's* account, and each one verified only
that the caller was signed in. The route layout redirects non-admins, so the screen was
unreachable — but **a server action is its own endpoint**, callable directly without ever
rendering the page. Any signed-in user could have driven them.

`getActingUserId` is now `getActingAdminId` and asserts `isAdmin`. The lesson generalises:
gating the page that renders a control is not gating the control.

### [Added] Admins can set another user's avatar

From the user list, using the same multipart `FormData` path as the module carousel image
— a couple of megabytes shouldn't be base64-encoded in the browser and inflated by a third
on the way over, and Next rejects a long string argument outright with "Maximum array
nesting exceeded."

---

## 2026-08-08 15:20 — Navigation moved to the edges, and every chart got a gear

**No migration in this release.**

Two bodies of work. The phone release before this one shrank the sidebar until it fit;
this one accepts that a 240px slab down the left is a desktop pattern and retires it. And
the charts stopped being fixed pictures — the reader now decides what a chart shows.

### [Changed] `AppChrome` replaces `Sidebar`

Navigation is now a **fixed top bar**, plus a **bottom module bar** on the compact layout.
The left slab is gone: it cost a phone 62% of its screen and, being `fixed` above the
content, swallowed taps meant for the page underneath. Moving the nav to the edges gives
every page the full width at every size — the `pl-24` gutter the shell used to reserve for
the icon rail is gone with it.

**The only thing that differs by layout is where the modules sit.** On `full` they're in
the top bar beside everything else; on `compact` there's no room, so they move to a bottom
bar, icons only, within thumb reach rather than in the corner hardest to hit one-handed.
App name, view switch, admin, account and log out are identical in both.

That bottom bar's spacing allowance keys off `html[data-viewport="compact"]` and **not** a
media query, deliberately: the layout can be pinned, so a 1440px window can legitimately
be in compact, and a `max-width` rule would draw the bar with no room reserved for it.

Both bars minimise to a small floating puck — top-left for the bar, bottom-right for the
tabs — and the state is remembered. As with the old sidebar, the `(protected)` layout is a
server component and the minimise state is client-side, so they meet through
`<html data-appbar>` / `<html data-moduletabs>` attributes and `globals.css` padding
rules, with a pre-paint script in the root layout applying the stored values before first
paint. Without that script every page renders padded for both bars and then shoves on
mount.

The design exception went with it: the sidebar was the one surface allowed `Button`'s hard
offset shadow. The nav bars are quiet — a hairline border and a soft shadow. `design.md`
now says no surface takes the button treatment.

### [Changed] The layout switch moved to the top bar

`ViewportSwitch` — compact/full — is now in the top bar, because it's the one control that
drives the whole UI's layout and belongs where it's always reachable. Choosing **pins** the
layout so `ViewportCorrector` stops second-guessing it; right-click unpins.

The Account page **lost its copy of the control** and now only describes the current state
("currently the compact layout, pinned by you"). Two controls for one setting only invite
them to disagree.

### [Added] Every chart carries its own display controls

A gear in the corner of each chart opens `ChartToolbar`: value labels, point markers,
legend, gridlines. Pass `displayStorageKey` and the reader's choices outlive the page.

The four options are declared **once**, as `ChartDisplayDefaults` in
`src/lib/shared/chart-options.ts`, and each chart's props interface `extends` it — so one
option means one thing on a line, an area and a bar, and the typechecker enforces the
vocabulary rather than letting a `showValues` alias appear on one chart and a `labelPoints`
on another.

**`pointLabels` is a mode, not a boolean.** The dataviz rule is *label selectively — never
a number on every point*, so `"all"` is honoured only up to a cap (12 by default, **4**
below 1024px) and past it draws the high and low instead, with the toolbar *saying* it
downgraded rather than appearing to ignore the choice. Four rather than six on a phone was
measured, not guessed: at six across 390px, `$40.33` and `$44.10` ran together.

Which points get labelled is decided in the lib (`selectLabeledIndexes`), not in the
components, with 24 tests. It **skips gaps rather than reading a missing value as `0`** —
the account series are sparse, and labelling a gap `$0.00` would state a balance that was
never recorded. "Latest" therefore means the last real number, not the last index.

Each chart in the app was given a starting mode chosen for what its reader is actually
looking for: `"last"` for balance and account histories (latest value at each line's end —
not every point, since the series are overlaid and labels would land on a neighbouring
line), `"extremes"` for the returns series (the best and worst day), `"all"` for bars.

`ChartBar` is exempt from the cap — a bar has a free end to print on and there are only
ever a handful — and its toolbar offers only None / Every bar, since "latest" and "high &
low" are time-series ideas and categories have no order. It also gained a tooltip, which
it went without.

### [Changed] Chart-builder presets no longer store display options

`showDots` used to be saved into a preset's `optionsJson`. Display options are the
*reader's*, not the preset's, so they moved to the gear control and persist per-chart in
`localStorage` instead. An older preset that still carries `showDots` is ignored rather
than being an error.

### [Added] `Button` accepts `title`, `ariaLabel`, `ariaExpanded`, `ariaControls`

Forced by the above: a bar of icon-only buttons and a gear that opens a panel had nothing
for a screen reader to read and no way to announce open/closed. `ariaLabel` is now
**required** when the children are only an icon or glyph.

### [Added] `ADMIN_MANUAL.md`

The day-to-day operator reference — deploy, restart, stop, switch builds — split out from
`INSTRUCTION_SETUP_SYNOLOGY.md`, which stays the first-time setup runbook and now links to
it. It documents the thing that catches people out: copying a build to the NAS does not
restart anything, so the old build keeps serving until `deploy.trigger` exists or the
process dies.

## 2026-08-07 23:23 — The app works on a phone, and installs to the home screen

**No migration in this release.**

Measured first. On an iPhone-sized viewport the sidebar took **240px of 390** — 62% of
the screen — and, being `fixed` above the content, it *swallowed taps* meant for the
page underneath; a Playwright click on a ticker failed with "aside subtree intercepts
pointer events". The Positions table was **1498px wide**, the Expense one 1027px. Two
pages scrolled sideways. That is what got fixed.

### [Added] One layout boundary, decided on the server

`src/lib/viewport` and `src/proxy.ts`. Everything below **1024px** gets the `compact`
layout, everything above gets `full`.

Named after the layout rather than the device on purpose: an iPad in portrait is 810px
and wants the compact one whatever it calls itself, and so does a half-width window on a
27" monitor. Calling it "phone" would make both read as bugs.

Three signals, strictly ordered — a layout **pinned** by the reader on the Account page,
then the **measured width**, then a **User-Agent guess**. The guess exists only because
the server has to render *something* before any JavaScript runs; `ViewportCorrector`
replaces it on mount. That matters more than it sounds: iPadOS Safari reports itself as
a Mac, and "Request Desktop Website" sends a desktop string from a phone. Verified all
three tiers in a browser, including that a pin survives navigation.

The layout is read from a cookie on the server, so the first paint is already right —
no desktop-then-phone flip after hydration.

### [Fixed] The sidebar and section trees no longer cover the page

Both now start at their rail below 1024px, taking the default from the viewport rather
than measuring, so server and client agree and there is no flash. A stored preference
still wins.

The section tree also **turns on its side** when it stacks: below `lg` the wrappers
stack, so a vertical rail was a 64px-wide column burning ~350px of height for eight
icons. It is now 262 × 50 and scrolls horizontally rather than wrapping — wrapping would
give the height straight back.

### [Added] `DataGridCompact` — one card per row

A 1498px table isn't a narrow table on a 390px screen, it's the wrong shape: a table's
premise is that columns line up across rows and there is room for them to. Each row is
now a card led by the column that identifies the record.

`DataGrid` **dispatches** to it, so no call site changed and every grid in the app got
it at once. That dispatch is a sibling component rather than an early return on purpose:
the full implementation calls fifteen-odd hooks, and returning before them would change
the hook count when the viewport flips — which it does, once, when the corrector
overrules the guess. React would throw.

It implements a deliberate subset — search, sort, row click — and caps at 50 cards with
a "Show more" button. The full grid paginates; without a cap a few thousand expense rows
would become a few thousand cards on exactly the hardware least able to absorb it.

### [Fixed] Two pages scrolled sideways

Neither was what it looked like. **Home** was the *Administration button* — icon, title
and button came to 447px in a row that couldn't wrap. **Admin → Modules** was the
section tree leaving the content area 64px, less than its own padding, plus a `flex-1`
grid without `min-w-0` shoving the reorder buttons 135px past the edge (a flex child
defaults to `min-width:auto` and refuses to shrink below its content).

Both now measure 390px on a 390px screen.

### [Added] Installable to the home screen

`src/app/manifest.ts`, served as `/manifest.webmanifest`. Dynamic rather than a static
file so the splash screen and status bar follow the **active colour theme** instead of
flashing a hardcoded one. Icons generated from `icon.svg`, including a separate
**maskable** variant — Android crops icons to its own shape and an `any` icon used as a
mask loses its edges.

Next emits the standardised `mobile-web-app-capable`, which **iOS only honours from
16.4**; the Apple-prefixed tag is set explicitly so older iOS still launches full screen
rather than inside Safari chrome.

Installing needs HTTPS, which the Synology reverse proxy already provides.

### [Changed] Every UI change now has to answer for both widths

The rule is in `CLAUDE.md` (loaded every session), the detail is in `design.md`, and
`components.md` requires a new component to state its narrow behaviour — that file is
already mandatory reading before building any UI.

The convention is `max-lg:` variants rather than `lg:`. Restyling that way leaves every
desktop class untouched, which makes "I didn't break the wide layout" **provable** rather
than hopeful. Proven here: identical geometry on all four sampled routes at 1440px,
before and after.

### [Added] `REBUILD_PUBLISH_NAS.bat`

Build and mirror to the NAS over SMB in one command, with `data\`, `.env`, `start.sh`,
`app.log` and `app.pid` excluded — `robocopy /MIR` never deletes what it is told to
skip, so the live database, the secrets and the boot script survive every republish.
Tested against a seeded destination: all five preserved, a stale file purged.

`REBUILD_PUBLISH_ARM.bat` and `START_PRD_SYN.bat` are gone, along with the line in
`REBUILD_PUBLISH.bat` that copied the latter into staging.

`/release_myhomebase` now covers both deployment targets rather than assuming Windows.

## 2026-08-06 23:54 — Ticker viewer rebuilt as cards, a home carousel, and two silent Yahoo bugs

**Two migrations in this release**, both already applied to production:
`0039_create_ticker_risk_cache` and `0040_add_carousel_image_to_modules`.

### [Changed] The ticker dialog is three tabs of cards, not nested tabs

Every tab used to hold a second tab strip. Sub-tabs hid sections a reader wanted side
by side — holdings against the trade history, the chart against the quote — and gave no
clue which ones had anything in them. Each tab is now a stack of `CollapsibleCard`s:
**Our data** (Holdings / Transactions / Watchlist & income), **Market** (Quote / Price
History / Events / Risks / News), and a new **Yahoo Finance Detail**.

Loading moved with it: it's per *tab*, not per card, so scrolling never meets a card
that hasn't started. One consequence worth knowing — the trade-timeline chart now loads
on dialog open rather than on a tab click, since it lives on the default tab. Nothing
blocks on it, but it is one provider round-trip per open that wasn't paid before.

### [Added] Events — what actually moved the price

Dividends, splits and reported quarters over the trailing year, newest first, each with
the close it happened against and a beat/miss verdict against the estimate. A row
expands in place to the full record. An event dated to a closed market takes the last
close before it, and says so, so every price shown is a real print.

### [Changed] Risk is cached, and only Recalculate refreshes it

`getTickerRisk` made **two** provider round-trips every single time the panel was shown
— a year of the ticker's closes plus a year of the benchmark's — and kept nothing.
Reopening the same ticker three times in a morning paid for it three times.

Now stored in `stk_ticker_risk_cache` (0039) and served **at any age**. Nothing expires
it; the only thing that refetches is the **Recalculate** button in the card header. That
was a deliberate choice over a TTL — provider traffic is fully predictable — and the
cost is that the card must state its age, so it prints `Calculated <date>` and turns
amber past a week. A failed recalculation keeps the stored row rather than blanking a
readable answer.

Deliberately **not** `stk_stock_volatility_cache`, which looks like the same thing: that
table is cleared wholesale by the analytics dashboard, so a per-ticker write there would
vanish on the next refresh.

### [Added] Yahoo Finance Detail — six sections, one request

Market Data, Company Profile, Analysis recommendations, Valuation & Trading, Financials
and Key statistics. `quoteSummary` takes a module list, so all six cost a single
round-trip. Coverage varies enormously by symbol, so each section renders only the
fields that came back and says "the provider reports no …" for a whole missing module
rather than drawing a grid of dashes — checked against an ETF, which has no company and
no income statement.

### [Fixed] Two silent bugs in the Yahoo client

Found while building Events, which came back with **no earnings at all**. Both failed
quietly because the earnings leg is `.catch(() => [])`:

- **No `User-Agent`.** Yahoo's crumb endpoint answers **429** to Node's default agent
  string. No crumb means the v10 `quoteSummary` endpoints 401.
- **A race on the crumb refresh.** Opening the dialog fires several use-cases at once,
  two of which reach `quoteSummary`. Both found no crumb, both refreshed, and the second
  overwrote the cookie the first was mid-flight with — Yahoo pairs the two, so both
  401'd. This is why earnings worked when probed alone and vanished whenever anything
  ran alongside. `refreshCrumb` is now single-flight.

The dividend-rate fallback was silently returning 0 for the same reason. Covered by the
module's first adapter-level tests, against a stubbed `fetch`.

### [Added] The dialog is a floating window

`Modal` gained `size="window"`: 80% of the viewport, draggable by its header, with a
maximize button that swaps to the old full-bleed treatment and back. Still a modal —
overlay, Escape, focus trap and scroll lock unchanged. The drag is clamped so the header
can never leave the screen, since it is the only handle.

### [Added] The section tree hides to a strip

`TreeNav` now has the same three states as `Sidebar`: `full` (icon + label) → `rail`
(icons) → `strip` (an accent edge you click to bring it back), with the same two
controls. Its stored value used to be a boolean, so the reader maps the legacy value
rather than springing every collapsed tree open on first load.

### [Changed] The home screen is a carousel

The grid of `ModuleCard`s is gone, replaced by a coverflow: the selected module's
graphic large and centred, neighbours scaled down either side, **title above the image
and description below**, and the centred graphic as the launch target. It rotates by
arrow, keyboard, dot, neighbour click or swipe, and wraps. It does not auto-advance.

`ModuleCard` was deleted with its last caller.

### [Added] Modules can carry their own artwork

`sys_modules.carousel_image` (0040), uploaded per module at Admin → Configuration →
Modules, falling back to the icon glyph when unset.

**This table is read on every authenticated page** — `listModules` in the protected
layout, `getModuleBySlug` on every module route — and both were `SELECT *`. A BLOB there
would have loaded a multi-megabyte image into every page render in the app for a value
no page uses. Both now name their columns, and presence is derived in SQL
(`carousel_image IS NOT NULL AS has_carousel_image`) so a boolean crosses the boundary
and the bytes have exactly one reader: the serving route.

### [Fixed] Image uploads: send a File, not a base64 argument

The existing image uploads pass base64 as a server-action argument. That works for a
128 KB icon and breaks for anything larger, in two ways that both surfaced as framework
errors rather than validation messages: base64 inflates a file ~33% against Next's 1 MB
body limit (an **800 KB** image already failed), and Next rejects long string arguments
outright with *"Maximum array nesting exceeded"* — raising the body limit doesn't help.

The module upload puts the `File` in `FormData`, which streams as ordinary multipart
with neither problem. `bodySizeLimit` is now 4 MB, and the size is checked client-side
so an oversized file is refused instantly in the app's own words. Written up in
`coding-guide.md`, since the four earlier uploads will hit the same wall.

### [Fixed] A stale `.next` could fail the build

`npm run build` inherited dev artifacts: `tsconfig.json` typechecks
`.next/dev/types/**`, and those generated route types outlive a deleted page — so a
build failed importing `admin/history/page.js`, a route removed in this same release.
`build` and `verify` both clear `.next` first now, and `verify` does it *before* the
typecheck rather than before the browser sweep, where the same artifact could fail
stage one.

### [Fixed] CSV import can no longer claim columns a file doesn't have

A mapping is stored as *column index → field* with no record of the file it was built
against. Applied to a narrower export, out-of-range entries were invisible — the mapping
table only draws a control per column that exists — but still applied and still saved.
That is how a 70-column mapping quietly rewrote a 16-column import.
`restrictMappingToColumns` drops them, and `findDuplicateFieldMappings` catches two
columns feeding one field, which fails in the worst way: `mapRow` writes in ascending
column order, so the higher index silently wins and the reader sees a plausible number
from the wrong column.

### [Changed] Change History moved into About

`/admin/history` is gone; **About** now reads and renders `CHANGE_HISTORY.md` itself, so
there is one page about the application rather than two. The file read moved behind a
`src/lib/change-history` repository rather than sitting in the page.

### [Added] The app runs on a Synology NAS

`npm run publish:nas` builds a copy-only deployment package, and
`INSTRUCTION_SETUP_SYNOLOGY.md` is the runbook — DSM certificate and reverse proxy, SSH
user, data move, boot/keepalive tasks, and the six failures the first install actually
hit.

Everything is built on Windows because the target is a DS223: 2 GB of RAM, a quad
Cortex-A55, already swapping at idle. `next build` there would thrash and be OOM-killed.
That works because the app has exactly **one** native module that matters —
`better-sqlite3`, whose arm64 binary is a published prebuild, so it is downloaded rather
than compiled. (`sharp` is in the tree but never loads: nothing imports `next/image`,
and it isn't even a declared dependency.) The migration runner is bundled to plain CJS
so the NAS needs no `tsx`, which would have dragged in esbuild's own platform binary.

Two things the script has to do that aren't obvious. Turbopack rewrites
`require("better-sqlite3")` to a hash-suffixed name and satisfies it with a **symlink to
an absolute Windows path** — dead the moment the folder leaves the machine, and the
cause of a `Cannot find module 'better-sqlite3-<hash>'` crash on first boot. And the
driver exists in **two** places in the tree, both needing the arm64 swap. The script
materialises every symlink, patches every copy, verifies each is an AArch64 ELF, and
refuses to finish otherwise.

**HTTPS is a prerequisite, not a nicety.** The session cookie is `Secure` in production,
and browsers reject those from a non-trustworthy origin — so over `http://<lan-ip>` you
log in, land on the home page, and bounce back to the login screen on the first tap.
Measured both ways before writing any of it down.

### [Fixed] The build was shipping a database and a .env

`.next/standalone` contains `data/myhomebase.db` and `.env` after every build. Next
traces them because the build opens the database while collecting page data, and
`outputFileTracingExcludes` does **not** stop it — verified on Next 16.2, with and
without a leading `**/` on the patterns.

The size is not the problem. `wiring.ts` falls back to `./data/myhomebase.db` when
`MYHOMEBASE_DB` is unset, so a shipped database means a misconfigured deploy silently
serves stale data instead of failing loudly. `publish:nas` deletes both from the
assembled output; the note in `next.config.ts` now says the exclusion doesn't work
rather than implying it does.

## 2026-08-05 23:39 — Sidebar strip, remembered account matching, and three new views

Five separate pieces. **No migration in this release** — the one schema-shaped change
needed none, for the reason below.

### [Added] The sidebar hides to its accent strip

A third state. `full` (labels) → `rail` (icons) → **`strip`**, where the slab is gone
and only its 12px accent edge is left; clicking the edge brings the rail back. The
chevron still moves between full and rail; a new `«` button hides. Two controls
rather than one cycling three, because a single control can only go one way and
overshooting would mean going all the way round.

**The page actually reclaims the space** — 96px of reserved gutter down to 40px. That
needed a seam: `(protected)/layout.tsx` is a *server* component and the state is
client-side `localStorage`, so `Sidebar` mirrors it onto `<html data-sidebar>` and
rules in `globals.css` read it. No context provider, and the shell stays a server
component.

A script in the root layout applies the stored state **before first paint**; without
it every page loads at the full gutter and shoves sideways when the mount effect
runs. That script mutates `<html>`, which is why the root layout now sets
`suppressHydrationWarning` on it — caught by running the app, not by typecheck.

In `strip` the slab isn't rendered at all, merely narrowed to zero: a hidden sidebar
you can still Tab into is worse than no sidebar.

### [Added] CSV import remembers which account a label means

The account-matching dialog already existed; what was missing was memory. A saved
mapping now stores it, so `Fidelity HSA` → *Fidelity Health Savings Account* is
answered once per broker instead of every import.

**No migration needed.** `csv_named_mappings.column_mapping_json` is a widening
envelope that had already grown once without one — `{columns}` → `{columns, options}`
→ `{columns, options, accounts}`. Every key is read defensively, so mappings saved
under either earlier shape still load. That codec moved from the repository into
`mapping.ts` purely so the backward-compatibility guarantee is unit-testable; losing
someone's saved broker mappings silently is the failure mode that matters.

Each match stores **both the account id and its name at the time**, because each
survives a different edit: renaming the account keeps the id valid, deleting and
recreating it keeps the name valid. Resolving neither way drops the entry and the
label is treated as unrecognised — never attached to the wrong account.

**The match step now always shows.** An earlier revision auto-imported when every
label was already known; that was wrong for financial data. Every name is listed with
a badge saying where its selection came from — **Remembered**, **Guessed**, **Your
choice**, **Skipped** — and a count of how many names are set to skip, since skipping
silently drops rows. Worth knowing: `Fidelity HSA` does **not** guess to *Fidelity
Health Savings Account*; HSA is an initialism, not a substring. That is exactly the
case remembering exists for, and an honest "Skipped" beats a confident wrong guess.

### [Added] Account Performance Over Time

A new card in Account Performance: every account's recorded value on one set of axes,
with a chip per account that drops its line. The table and the **Total recorded**
column follow the same selection, so what you read matches what you see.

Accounts are recorded on their own schedules, so the axis is the union of every date
anyone reported and an account has **no entry** on a date it didn't — not a zero, not
a carried-forward value. The chart joins across the gap, which is a visible
interpolation; the data underneath stays honest. A blank table cell means "not
recorded", and the total only sums accounts that reported that date. Toggling a line
off surfaced the corollary: rows where no *visible* account reported now read `—`
rather than `$0.00`, which would assert an empty portfolio.

Colour comes from each account's **stable** index, not its position in the filtered
array — otherwise hiding one line recolours the rest and the chips stop meaning
anything.

**Smooth the line** is off by default. A curve through quarterly balances looks like
it knows what happened in between.

`ChartLine` gained `connectNulls`, `curve` and `showLegend` to support this, all
defaulting to the previous behaviour so no existing chart changed.

### [Changed] Daily Glance: one table instead of three tiles

Stock, ETF and Other are now rows in a single table — Value, Today, % — with the
portfolio **Total** row that was already computed and simply wasn't shown. Reading
the same measurement down a column is the point; tiles made you scan sideways.

Also fixed: `gainClass` treated `0` as a gain, so an empty bucket rendered `+$0.00`
in gain-green. Zero is now neutral.

### [Changed] Positions: split by instrument type

Three tabs with counts — `Stocks` / `ETF` / `Others`. The split reuses
`snapshotBucketFor`, the same function behind the Daily Glance table and the daily
value history, so the tabs can't drift on what counts as "Other".

The **Type** column is dropped from Stocks and ETF where the tab already says it, but
**kept on Others**, which collapses Bond, MutualFund, Crypto and Other into one list
— there it's the only thing telling them apart. That gives Others a genuinely
different column set, so it keeps its own `storageKey`; sharing one across differing
sets is how a column reappears in the wrong tab. Column footers total per tab.

## 2026-08-05 11:40 — Ticker viewer, trade-performance chart, brokerage firm on trades, and a verification gate

Four separate bodies of work, released together.

**Migration 0038 is in this release and has already been applied to production.**
It adds two columns to `stk_stock_transactions` and replaces that table's unique
index.

### [Added] The ticker viewer — everything about one symbol, in one dialog

Clicking a ticker anywhere in the module — Positions, Transactions, a watch list, a
Daily Glance mover, or any of the three Chart & Analysis grids — opens a full-screen
dialog with seven tabs in two groups.

**The grouping is the feature.** *Our data* (Holdings / Transactions / Watchlist &
income) is what MyHomeBase recorded; *Market* (Quote / Price history / Risk / News) is
what the provider returned. A reader should never have to guess whether a number came
from their broker export or from Yahoo, and the new `src/lib/ticker-overview` module
enforces that split in code: `getTickerOwnData` never touches the network, and the
market use-cases never touch the database.

- **Cost:** one database read when the dialog opens. Each market panel is a provider
  round-trip paid for only when that tab is first opened, then kept while the dialog
  is up. Switching the price-history range refetches without blanking the chart.
- **A watched-but-never-held symbol opens too** — the holding figures read as empty
  rather than zero, which is the honest answer rather than a missing one.
- Reachable from the CLI as well: `npm run cli ticker-overview -- AAPL [--market]`.

### [Added] My past performance — trades against the market around them

Inside the Transactions tab, every trade is plotted against the provider's closing
price on the trading day **either side** of it, ending at the latest close. A trade
price on its own says nothing about whether it was a good fill; the bracket closes are
what make the chart worth reading.

- **"Day before" means the previous *trading* day.** A Monday purchase is bracketed by
  the previous Friday and the Tuesday. Weekends and holidays are skipped rather than
  assumed away.
- **Dividends, splits and reported quarters are marked on the same line** as a second
  series, and spelled out in the table's Note column beside whatever you typed against
  the trade. An earnings chip shows reported EPS against the estimate — green for a
  beat, red for a miss.
- An event dated to a day the market was shut is shown against the last close on or
  before it, so **every row's price is a real print**. Events falling outside the
  fetched history are counted under the table rather than plotted at a guessed price.
- A per-row **News** button opens that day's stories. Expect it to be empty on older
  rows — the provider's search only indexes recent coverage — and the panel says so
  rather than leaving an empty cell to read as "quiet day". Events have no such limit,
  which is exactly why they were added.
- One history call, one news call and one events call, however many trades there are.
  Both extras fail independently; neither loses you the chart.

### [Fixed] Migration 0038 — brokerage firm, broker reference, and honest duplicate detection

Adds `brokerage_firm` and `external_id` to `stk_stock_transactions`, both
`TEXT NOT NULL DEFAULT ''`.

**The old unique index was losing data.** It spanned
`(transaction_at, action, ticker, total_amount_cents)`, and `transaction_at` is a
*date*. Two buys of the same ticker for the same amount on the same day were identical
on all four columns, so the second was rejected as a duplicate — silently dropping
every lot after the first. Buying a position in several lots through a day is
completely ordinary.

Appending `brokerage_firm` (the original plan) would not have helped: both lots are at
the same firm. No column fixes it, because at date granularity the rows really are
identical. So uniqueness now applies only where the broker gave a reference to be
unique on (`UNIQUE (external_id) WHERE external_id <> ''`), and duplicate detection for
everything else moved into the importer, which counts how many matching rows the file
holds against how many are stored and inserts the shortfall.

**What this gives up:** adding the same transaction twice by hand now succeeds. That's
intended — the app can't know whether you meant it. Production held 0 transaction rows,
so nothing was back-filled. Generalised into `coding-guide.md` as a rule: never put a
DATE column in a unique index.

### [Added] A verification gate

`npm run verify` (or `/verify`) runs every quality gate in order, cheapest first:
typecheck → lint + library boundary → unit tests → migration dry-run against a *copy*
of the dev DB → a Playwright sweep of every route on a fresh dev server with `.next`
cleared.

- **No gate touches the real database.** Copies live in `.verify/`, and the copy step
  aborts if `MYHOMEBASE_DB` is unset or points inside the repo's `data/` folder.
- `check:lib-boundary` is now `scripts/check-lib-boundary.mjs` rather than a bare
  `grep`, which missed `import "react"` and couldn't name the offending file.
- A UI change that "isn't taking effect" is a stale `.next` cache until proven
  otherwise — the gate clears it rather than leaving it to memory.

### [Added] Stocks dashboard widgets

New `src/lib/stock-dashboard` module: which cards appear on the module's dashboard and
in what order, as a persisted per-user preference, configured under Configuration →
Dashboard widgets.

### Also in this release

- [Added] **`Modal` gained `size="full"`** — edge to edge, no gutter, no rounding, for a dialog
  that is a screen in its own right. Escape, the ✕, the focus trap and the body-scroll
  lock all behave identically, so it returns you to what's underneath.
- [Added] **A second `market-data` port, `MarketEventsClient`**, for dividends/splits/earnings,
  rather than a third method on `MarketDataClient` — prices and events are fetched
  independently, and folding it in would force every existing fake to implement a
  method it never calls. `YahooFinanceClient` implements both, and the crumb/cookie
  dance was factored out so the earnings call reuses it.
- [Fixed] `ChartXY` no longer resets its zoom window in an effect, which was committing one
  frame of the old window against new data.
- [Changed] `MARKET_BENCHMARK_TICKER` is exported from `stock-analytics`, so the viewer's
  per-ticker correlation measures against the same SPY the portfolio matrix does
  instead of duplicating the constant.

## 2026-08-05 00:05 — Stocks & ETFs: section tree, cost basis, daily snapshots, per-ticker news, rebuilt CSV import

The largest change to this module since it was ported. Three migrations, and the
module's single scrolling page becomes eight routed sections.

**Migrations in this release — 0035, 0036 and 0037 must be applied before the app
is served**, or the affected screens fail with "no such column".

### [Added] Migration 0035 — cost basis, identifiers, and an owning account on positions

`stk_stock_positions` is rebuilt (not `ALTER`ed): its primary key moves from
`ticker` to **`(account_id, ticker)`**, and ten columns are added.

- **Why the key changed.** `ticker` alone meant one row per symbol for the whole
  app, so importing a second broker's export silently overwrote the first instead
  of adding to it. Now "75 MSFT at Chase" and "69 MSFT at Fidelity" are two rows
  that sum. `account_id = 0` is a real, supported value meaning **Unassigned** —
  which is the state the production DB was in (4 positions, 0 accounts), so nothing
  had to be invented for existing rows.
- **New columns:** `cost_cents`, `unit_cost_cents`,
  `unrealized_gain_loss_cents`, `unrealized_gain_loss_pct`, `cusip`, `isin`,
  `asset_class`, `asset_strategy`, `est_annual_income_cents`,
  `income_earned_cents`.
- The module previously had **no cost-basis field at all**, so it could only ever
  show a day's change and never a total return. That was the gap this started from.
- `unrealized_gain_loss_pct` is stored rather than derived: a broker's own figure
  accounts for adjusted basis (wash sales, corporate actions) that
  `unrealized / cost` on stored cents can't reproduce.
- `asset_strategy` ("US Large Cap") is deliberately **not** folded into `type`
  (Stock/ETF/Bond). `type` drives the allocation split; strategy is the broker's
  cap-size bucket. Different questions, different columns.
- A rebuild forced the trigger to be dropped *before* the table and recreated
  against the compound key, and added `idx_stock_positions_ticker` — with
  `account_id` leading the primary key, "who holds NVDA" no longer has a usable key
  prefix.

### [Added] Migration 0036 — daily portfolio snapshots

New `stk_daily_snapshots`, one row per calendar day, `snapshot_date` as the primary
key so a capture **upserts**: pressing Refresh All twice in a day recalculates that
day rather than appending.

- Stores **both value and gain/loss**, per bucket (stock / ETF / other / total),
  because neither derives correctly from the other. Differencing two days' values
  isn't performance — pay $10k in on Wednesday and the diff reads as a $10k gain.
  Day gain/loss (price move × shares held that day) excludes contributions, but
  can't be reconstructed from stored values for that same reason.
- `other_*` is stored so the parts sum to the total; the portfolio holds a
  money-market sweep line, and stock + ETF alone wouldn't add up.
- **No back-fill and no gap-filling.** History starts at the first Refresh All —
  the app stores each position's *current* price, not a per-day series for whatever
  was held back then — and a day with no capture has no row. The period rollups
  report the day count they actually had rather than inventing a flat day.

### [Added] Migration 0037 — an icon per investment account

`stk_investment_accounts` gains `icon_image` (BLOB) + `icon_image_mime_type`,
following `sys_users.avatar` (0011), `exp_creditcard_accounts.card_image` (0031)
and `exp_categories.icon_image` (0034).

- Bytes are served by `/api/stocks/accounts/[id]/icon`, never inlined as a base64
  data URL. **`listAccounts` / `getAccountById` were switched from `SELECT *` to a
  named column list** in the same change — otherwise the icon bytes would ride
  along in every account list, positions page and CSV-import render.
- 128 KB cap, PNG/JPEG/WebP/GIF only. **SVG is excluded**: it can carry script and
  these bytes are served from the app's own origin.

### [Changed] The module is now eight routed sections

`TreeNav` down the left, exactly like Expense — each section a real route, so it's
bookmarkable and highlights on `pathname`:

Dashboard · Positions · Transactions · Account Performance · Actionables ·
Chart & Analysis · CSV Import · Configuration

- New `stock-sections.ts` (a **plain** module, not `"use client"`, so server
  components read the labels as real values rather than client-reference proxies),
  `stock-nav.tsx`, `stock-section.tsx`, and `stock-instructions.tsx` with per-section
  guidance.
- `[section]/page.tsx` was hardcoded to Expense; it now dispatches per module, and
  each validates **its own** section names so an Expense section can't be reached
  under the Stocks slug.
- Data is loaded **per section**, so opening the dashboard no longer reads every
  watch list and analytics cache the way the old single page did.
- **Actionables** holds the watch lists and the next-day scan. **Configuration** got
  real content: the three scan thresholds are now editable in-module, writing the
  same module settings Administration → Module Configuration writes.

### [Added] Dashboard: Portfolio Summary, Daily Glance, and Refresh All

- **Refresh All** walks positions one at a time *from the client*, showing a live
  line per ticker ("NVDA — today's price is $220.15") and a progress bar. A single
  server action returns once and so can't report progress; the upstream quote fetch
  dominates either way, so this costs nothing but buys the running commentary. A
  ticker that can't be priced goes red and the loop continues. When it finishes it
  captures the day's snapshot.
- **Portfolio Summary** card — total value, today's move, the value-over-time line
  chart (total / stock / ETF), and the full snapshot history as a `DataGrid`. Its
  Day G/L column footer sums over the *filtered* set, so filtering the date column
  to one month turns the footer into that month's P&L.
- **Daily Glance** card — Stock and ETF gain/loss with percentages, then Top 5
  gainers and losers with stocks and ETFs ranked **together** and a ticker held in
  two accounts counted once. A **Measure by Total value / Per share** selector
  switches both lists: a thousand shares up a penny beats two shares up $200 on
  total value and loses badly per share. The percentage is identical under both.
- **Week / month / year to date** tiles **sum each day's move** rather than
  differencing endpoint values, for the contribution reason above. Each shows its
  day count, so a day you never captured is visible rather than silently
  under-reported.
- Headline numbers come from the live positions, not the newest snapshot, so the
  card is right even before today's Refresh All.
- Numbers that aren't known read **"—", not 0** — a position with no imported cost
  basis has a value but no return, and the dashboard says so rather than printing a
  fake 0.00%.

### [Added] Per-ticker news

New `src/lib/ticker-news/`, over Yahoo Finance's unauthenticated search endpoint
(same host as the existing quote client, no API key).

- A **News** button on each mover row fetches the story most likely to explain the
  move. Fetched on click, not prefetched: prefetching meant ten upstream calls per
  page load for stories nobody opened.
- Providers tag stories loosely — a piece headlined "AMD Stock Tumbles" comes back
  tagged `["AMD", "SPCX", "NVDA"]`, and served raw that becomes NVDA's explanation
  for the day. `pickTopStory` prefers today's stories, then ones the ticker *leads*
  or is named in the headline, then newest. When the ticker is only a passing
  mention, or nothing was published today, **the UI says so** instead of implying
  the headline explains this morning.
- Word-boundary matching, so Cloudflare (`NET`) isn't matched by "NETWORK".
- Tickers are validated against `^[A-Za-z0-9.\-^]+$` before reaching the provider
  URL.

### [Changed] CSV import, rebuilt

One screen with a type selector (Positions / Transactions / Account Performance)
replacing three stacked panels. `ImportType` already had all three values, so no
enum change was needed.

- The mapping table is now the shared **`CsvMappingTable`** component; the Expense
  statement importer was refactored onto it.
- **Every row is listed, numbered and in file order** — not the 10 random samples
  the preview showed before — and each row has a **×** to leave it out. Removed
  rows stay visible, dimmed and struck through, so the numbering keeps matching the
  file. `CsvPreview` gained `rows` for this.
- **Per-row Type dropdown** on a positions import, in an importer-owned column
  before the file's own. It starts on what the file implies and you correct the
  rows that are wrong — the answer for an export that mixes ETFs and stocks without
  saying which is which. **Set all…** in its header stamps every row at once.
- **`= fixed value`** box under each mapped column: type a literal and every row
  gets it, ignoring the cells. Map any spare column to Type, type `ETF`, and the
  file imports as ETFs. Saved with the named mapping, so next quarter's export is
  one dropdown away.
- Precedence is three deep, least to most specific: **cell → column-wide fixed
  value → per-row override**.
- **Save-as-new *and* update-selected** (the old stock importer could only create).
- The **date-format box now actually works** — `importTransactionsFromCsv` honours
  it, so `03/04/2026` is read strictly rather than guessed. It was decorative
  before.
- New `restrictMapping`: auto-mapping guesses from header text without knowing the
  import type, so a positions file's "Value" column came back aimed at a
  performance-only field. Now filtered per type.
- Chase header aliases added — the sample export auto-maps 14 columns on drop.
- **Excluded rows are dropped, not reported as skips.** A skip is something that
  surprised the importer; a row you removed deliberately isn't. The count is
  reported separately. The shared `selectImportRows` helper preserves each surviving
  row's **original** number — filtering and re-indexing would have reported a
  failure on the file's row 4 as "row 2".

### [Changed] Refactors this pulled in

- **`src/lib/shared/image-upload.ts`** — `decodeImageUpload` and the mime allowlist
  were private to `lib/expense`; the account icon made them a second caller.
  Promoted with tests, and Expense re-exports the old names so its surface is
  unchanged. The allowlist is a security boundary (no SVG), and two copies were one
  edit away from drifting. The cap is checked against *decoded* length, not the
  base64 string, which is ~33% longer.
- **`src/lib/shared/date.ts`** — `todayIsoLocal` was defined inline in a page file.
  Now shared with `startOfWeekIso` / `startOfMonthIso` / `startOfYearIso` and 15
  tests. The one that matters: at 23:30 local, `toISOString()` files an evening
  snapshot under *tomorrow*.
- **`POSITION_TYPES` moved into the lib**, derived from `positionTypeSchema.options`
  rather than hand-written, so a new instrument type can't exist in the schema and
  be missing from a picker.
- **`resolvePositionType`** extracted from the importer so the per-row Type dropdown
  shows what will actually be stored; duplicating the rules in the view would have
  drifted.
- `importPositionsFromCsv` takes an **options object** — it was heading for seven
  positional parameters, and `import(repo, csv, m, 0, {}, [1], {})` told a reader
  nothing.

### Behaviour worth knowing

- **Refresh All replaces `value_cents`.** It's always `currentPriceCents ×
  quantity`, recomputed server-side and never accepted from a caller. Also replaced:
  price, day range, day gain/loss, dividend rate, and `name` when the quote supplies
  a `shortName`. **Untouched:** quantity, cost basis, unit cost, CUSIP/ISIN, asset
  class/strategy, income. Anything a quote feed legitimately knows is replaced;
  anything only you or your broker knows survives.
- The unrealized gain **is** recomputed against the stored basis on refresh, so a
  fresh price can't sit next to a stale gain figure.
- `dividend_rate_cents` is overwritten from the quote, which is often 0 even for a
  payer. This doesn't affect the dashboard's Annual Income, which prefers the
  broker's `est_annual_income_cents`.
- Footnote blocks a broker appends after the data (`FOOTNOTES`, `W,"…wash sale…"`)
  are dropped by `parseCsv`'s "fewer than half the header's fields" rule. That
  threshold scales with the header, so it handles a wide export like Chase's 71
  columns but would not detect footnotes on a narrow file.

### Known issues in this release

- `src/lib/stock-positions/stock-positions.ts` carries more formatting churn than
  its logic changes warrant: `prettier` was run on it to fix indentation after a
  scripted edit, and the repo has **no checked-in prettier config**, so it
  reformatted at the default 80 columns. It was re-run at 100 to match the codebase
  (siblings run to ~110), and the code is unchanged in behaviour — but the diff is
  noisy. **The repo should get a `.prettierrc`.**
- Three pre-existing lint errors remain, all `react-hooks/set-state-in-effect` in
  `csv-analytics-view.tsx` and `chart-xy.tsx` — untouched by this work, and two
  fewer than before it.
- The CSV-import account picker is a native `<select>` and so can't show an account
  icon; that would mean swapping it for `IconSelect`.
- News results are not cached, so pressing News twice re-fetches.

Verification: 736 tests pass, typecheck clean. All three migrations were applied to
a **copy** of the production DB and checked before being run for real — row counts
preserved, compound key and trigger working, the same ticker coexisting across two
accounts, `integrity_check` ok.

## 2026-08-03 23:18 — Full-width layout, floating sidebar, Expense spend stats + auto-import switch

No schema changes in this release — every DB-backed piece rides on existing tables.

### [Changed] Layout: one page width, and the sidebar floats over it

- **Every full-page screen now shares one container**, `PAGE_CONTAINER` in
  `src/app/(protected)/page-container.ts` (`mx-auto w-full max-w-[160rem]`).
  Screens used to pick their own cap — `max-w-3xl` for most modules, `4xl` for the
  admin forms, `6xl` for the wide ones, and a bespoke `EXPENSE_PAGE_CONTAINER` —
  which left most of a large display as empty margin either side of the content.
  All 12 screens under `(protected)` were converted; `containerClassFor` and
  `WIDE_LAYOUT_SLUGS` are gone. The 160rem cap deliberately sits past a 2560px
  monitor so it doesn't bind on one; it exists only to stop a table spanning a
  3440px ultrawide.
- **`Sidebar` is `fixed` and raised above the page** (`z-40`) instead of being a
  column in the flow, so the layout reserves only its *collapsed* width
  (`pl-24` = 4rem rail + 2rem gutter) and a module gets the rest of the screen.
  Expanding it overlays content rather than reflowing it.
  - `z-40` is chosen: above `DataGrid`'s sticky header (z-10), its resize handles
    (z-20), `IconSelect`'s dropdown (z-30) and Admin's floating save bar (z-20),
    but **below `Modal` (z-50)** so a dialog's overlay still covers it. Anything
    new that stacks has to respect that ceiling.
  - It carries `Button`'s hard offset shadow **rotated to point right** — a
    floor-to-ceiling slab has no bottom edge to cast from — plus a soft second
    shadow for the lift, and `rounded-r-2xl`. No press/translate mechanic: it
    isn't a button. This is a deliberate exception to "surfaces never take the
    offset-shadow treatment", now recorded in `design.md`.
  - Its `nav` scrolls independently, since a fixed viewport-height rail can no
    longer just make the page taller.
  - Collapsed, the header is only the toggle. The app glyph on its own did
    nothing — not a link, and it read as a duplicate of the Home icon below it.

### [Changed] Chevrons, and per-tree collapse state

- `TreeNav`'s panel toggle and `Sidebar`'s were `«`/`»`; both are now the same
  `&rsaquo;` chevron the node rows and `CollapsibleCard` already use, rotated 180°
  when expanded.
- **The Expense section tree is collapsible.** That needed a fix first:
  `TreeNav` persisted its collapsed state under one module-level constant, so a
  second collapsible tree would have shared state with Administration's —
  collapse one, the other collapses too. New `storageKey?` prop, defaulting to the
  old key so Admin's remembered state is untouched; Expense passes its own.
- The Expense nav wrapper lost its `lg:w-64`: a collapsible `TreeNav` owns its
  width (`w-64` → `w-16`), and a fixed width on the wrapper pins the rail open.

### [Added] Expense: "Interesting stats" on the dashboard

- New collapsible card showing **top 5 spenders by vendor** and **top 5 by
  category**, side by side. It replaces the standalone "Top categories" section,
  which was the same top-5 list.
- New `src/lib/expense/vendors.ts`. A statement line carries two names for the
  same shop — the tidied `vendor` post-import processing sets, and the raw
  `transaction_description` — and only some rows have the first, so grouping on
  `vendor` alone hides most of the spend. `vendorKeyFromDescription` derives a
  brand key from the description when `vendor` is blank: upper-cases, strips
  payment-processor prefixes (`SQ *`, `TST*`, `PAYPAL *`), cuts the per-order
  reference after a `*`, drops punctuation and store numbers, skips leading filler
  (`THE`), and takes the leading brand word — so `COSTCO WHSE #1017 SEATTLE WA`
  and `COSTCO GAS #1017` roll up as `COSTCO`, and `AMAZON.COM*2A34B5C6` as
  `AMAZON`. Vendor names are upper-cased for grouping, so a tidied `Costco` and
  derived `COSTCO` rows merge, and the tidied spelling wins as the label
  (`isDerived` records which you got).
- `vendorTotals` is pure (the dashboard already holds the rows, so it doesn't
  re-read the table); `totalsByVendor` is the repo-backed use-case. No new port
  method — the fuzzy match is text work, not SQL. 15 colocated tests.

### [Added] Expense: "Automatic importing csv from folder" switch

- A master switch for the background importer, stored as the module setting
  `csv_autoimport_enabled`. Off means the scheduler never imports, whatever the
  folder and interval say.
- **A missing row reads as on**, so an install already auto-importing keeps doing
  it after this deploys. It still needs a folder and interval, so a fresh install
  is off regardless.
- The two questions were conflated in one predicate and are now split:
  `isAutoImportConfigured` (folder + positive interval — what one pass needs, and
  the guard on `runAutoImport`) versus `isAutoImportEnabled` (configured **and**
  switched on — what the scheduler asks). Consequence: **"Run import now" still
  works with the switch off**, which is how you test a folder before arming the
  service.
- No `instrumentation.ts` logic change — the 60s heartbeat already gated on
  `isAutoImportEnabled`, and it re-reads settings every tick, so flipping the
  switch takes effect within a minute with no restart.

### [Added] Two CLI commands

- `npm run cli expense-top-spenders -- --limit 10` — the same two rollups the
  dashboard card shows, for eyeballing the vendor grouping against real data.
- `npm run cli explain-rule -- --id <n>` / `-- --description <text>` — why a
  post-import rule did or didn't fire: the description JSON-quoted (so invisible
  characters show), the current field values, the `processed` flag, every rule in
  evaluation order with match/no-match, which one wins, and per field either the
  assignment or the reason it was skipped. Calls the same `listRules` /
  `planRuleApplication` the real clean-up does, so its verdict is the run's.

### Known issues, unchanged by this release

- `npm run check:lib-boundary` fails on Windows for any tree: the script is
  `! grep -rE ...` and `!` isn't a cmd builtin. The check itself passes when the
  grep is run directly.
- 5 pre-existing lint errors in files this release doesn't touch:
  `csv-analytics-view.tsx` (2× `set-state-in-effect`), `csv-import-view.tsx`
  (2× unescaped `"`), `chart-xy.tsx` (1× `set-state-in-effect`).

## 2026-08-03 15:24 — Category icons, ticker logos, grid filters/aggregates, three more themes

Four independent pieces of work that were in the tree together at this checkpoint.

### [Added] Expense: category icons (migration 0034)

- Each category can carry a small uploaded image, shown wherever the category
  appears: the picker on the transaction form and the bulk-edit dialog, the
  Category column of the grid, the post-import rules (editor and list), the
  dashboard rollup and the charts totals.
- `exp_categories` gains `icon_image` (BLOB) + `icon_image_mime_type`, both
  nullable — "no icon" is a real state. Same pattern as
  `exp_creditcard_accounts.card_image` (0031) and `sys_users.avatar`: bytes are
  served by `/api/expense/categories/[name]/icon`, never inlined in a page
  payload, with `updatedAt` as a cache-buster.
- **`listCategories` / `getCategoryByName` changed from `SELECT *` to an explicit
  column list.** Without this, adding a BLOB to that table would drag every
  category's icon bytes into every page render.
- One upload schema now covers both images: `CARD_IMAGE_MIME_TYPES` →
  `EXPENSE_IMAGE_MIME_TYPES`, `cardImageSchema`/`CardImageInput` →
  `expenseImageUploadSchema`/`ExpenseImageUploadInput`, sharing a
  `decodeImageUpload` helper. Caps stay distinct: 512 KB for card art,
  **128 KB** for icons. Uploading to a category that doesn't exist is refused.
- The category list under Meta Data is now a row per category rather than chips —
  a chip had no room for the icon controls.

### [Added] New component: `IconSelect`

- A combobox whose options carry an image, because neither `<select>` nor
  `<datalist>` can render one — which is what the three category pickers needed.
  Keyboard-driven (arrows/Enter/Esc), closes on outside click, and by default
  typing still filters *and* commits, so naming a brand-new category on a
  transaction or a rule keeps auto-registering it. Registered in `components.md`.

### [Added] Stocks: ticker logos (migration 0033)

- `stk_ticker_logos` caches logo bytes in the DB; `/api/stocks/tickers/[ticker]/logo`
  downloads on first request and serves from cache afterwards. A "nothing found"
  result is cached too, so a symbol isn't re-requested on every render.
- New `TickerLogo` component (monogram fallback — a missing logo is the normal
  case for ETFs), used across the positions, transactions, watch list, analytics
  and next-day-actions grids.

### [Added] DataGrid: filter expressions, aggregates, and a shared `Modal`

- Column filters understand comparison and range expressions
  (`parseFilterExpression` in `src/lib/shared/table.ts`).
- Columns can declare an `aggregate` (`sum`/`avg`/`min`/`max`/`count`) with a
  footer total that follows the current filters — used for net spend in the
  Expense grid.
- Dialog markup extracted into a registered `Modal` component (overlay, Esc and
  focus handling) and adopted by the views that had hand-rolled it.

### [Added] Three more themes, three more icon sets

- Themes: **Sea Glass** (second light theme), **Midnight Slate**, **Copper Vault**.
- Icon sets: **Tabler**, **Material Symbols**, **MingCute**, with glyphs baked by
  `npm run gen:icons`.

## 2026-08-02 23:28 — Expense: automatic CSV import, post-import processing, tree-nav overhaul

### [Added] Automatic CSV import

- Two module settings (`csv_autoimport_path`, `csv_autoimport_interval_minutes`)
  and a background runner armed from `src/instrumentation.ts` at server startup.
- The runner ticks on a fixed 60-second heartbeat and re-reads the settings each
  time, importing only once the configured interval has elapsed — so changing the
  interval takes effect without a restart, and a slow import can't overlap the
  next one. Guarded against dev-mode hot reload arming it twice, and it never
  throws into the server.
- The watched folder holds **one sub-folder per card, named after it**
  (`/csv_import/Visa Gold/*.csv`), which selects both the account and its saved
  column mapping; files inside can be named anything. Processed files are renamed
  `<name>_<timestamp>.backup` (which also takes them out of the `*.csv` scan) and
  failures `<name>_<timestamp>.failed`, so nothing is retried forever. A CSV left
  loose at the top level is reported rather than silently ignored.
- File access sits behind a `CsvFolderPort`, so the whole flow is tested with an
  in-memory folder against a real in-memory SQLite built from the migrations.

### [Added] Post Import Processing (migration 0032)

- Transactions gain **`vendor`** (the tidy name) and **`processed`** (the
  clean-up queue, indexed).
- Rules go from *pattern → category* to **one condition → any number of field
  assignments**: `*TGI*` can set Vendor, Category, Status and Note at once.
  `exp_category_rules` is replaced by `exp_post_import_rules` +
  `exp_post_import_rule_actions`, with existing rules migrated across (ids
  preserved) rather than discarded.
- **"Manually Run Import Clean up"** with a real progress bar and log
  (`Processing 41 of 216 — rule "*TGI*" used, vendor set to "TGI Friday"…`). It
  runs in client-driven batches, because one long server action can't report
  progress; since `processed` *is* the queue, an interrupted run resumes.
  **Re-queue all** sweeps history after adding a rule.
- A rule only fills a field that's still blank (status: still `new`), so manual
  edits are never overwritten and re-running is safe. Rows nothing matched are
  still marked processed.

### [Changed] Interface overhaul

- The module is now a **`TreeNav` of six sections**, each a real bookmarkable
  route: Main (Dashboard), Transactions, Meta Data, Charts and Analysis, Import
  Transaction, Settings — each with a one-line description. Sections live under
  `[slug]/[section]` so a static `expense/` folder can't shadow `/modules/[slug]`.
- Data is loaded **per section**, so the dashboard no longer reads every
  transaction, rule and mapping. The 600-line `expense-view.tsx` is gone.
- New Charts and Analysis section (spend-by-category `ChartBar` + totals table),
  a **To processed** counter, and dashboard counters that link to the section
  where the work is. Page width widened to 120rem — the old 6xl cap left most of
  a large display as empty margin.
- Added `list`, `chart` and `upload` glyphs to `tree-icons.tsx`.

### [Fixed] Fix: client/server boundary crash

- Section constants were exported from the `"use client"` nav module and read by
  server components, which receive **client-reference proxies** rather than real
  values — so `EXPENSE_SECTION_INFO[section]` was `undefined` and `.label` threw
  during serialization. Moved to a plain `expense-sections.ts` that both sides
  import. Typecheck, lint and build all passed while this was broken; only
  running the app surfaced it.

### Also

- [Added] `START_PRD_SYN.bat` — a Synology/DSM production start script (bash, despite the
  name, for consistency with `START_PRD.bat`): finds node when Task Scheduler
  gives it a bare PATH, loads `.env` itself, binds `0.0.0.0`, checks the database
  path before starting, frees the port, and rotates its log. Both publish scripts
  now copy it into the deployment folder.

## 2026-08-02 09:19 — Expense tracker module; newsletter→quotes importer

### [Added] Expense — a new module

A credit-card expense tracker: record or import transactions, categorise them,
and let fuzzy vendor rules do most of the categorising.

- **Schema** (migrations `0029`, `0030`, `0031`): four `exp_` tables —
  `exp_transactions` (transaction/posting dates, account, raw description, one
  category, `amount_cents`, note, status, `created_by_user_id`),
  `exp_creditcard_accounts`, `exp_categories`, and `exp_category_rules` — plus
  the module's own row in `sys_modules` and a card image on each account.
  Charges are positive and refunds negative; money is INTEGER cents throughout.
- **Fuzzy auto-categorisation.** A rule matches the raw statement description
  with a case-insensitive glob (`AMAZON*` → `online-purchase`, optionally also
  setting a status). `*` is a wildcard, a pattern with no `*` matches anywhere,
  and every other character is literal — card descriptions are full of `*`, `#`
  and brackets, so patterns are never treated as regular expressions. Lowest
  `priority` wins. Rules only fill a **blank** category, so they never overwrite
  a manual choice and re-running them is safe; "Apply rules now" backfills
  existing rows.
- **CSV import**, plugged into the existing `csv-import` module as a new
  `Expense` type: save a column mapping per card company and pick it next time.
  Reads `$20.33`, `1,234.56`, `(45.00)` and trailing-minus amounts, supports a
  single amount column or separate debit/credit columns, offers a sign flip, and
  **skips rows already imported** (same card, date, description and amount),
  reporting them in the summary.
- **Card images.** A small BLOB per account (PNG/JPEG/WebP/GIF, ≤512 KB, SVG
  rejected as it can carry script), served by an auth-gated route exactly like
  user avatars. Account reads now list columns explicitly so the bytes never
  load with a list. The thumbnail identifies the card in the accounts list and
  the grid's Account column.
- **UI**: summary tiles, transactions grid with inline edit, spend-by-category,
  cards & categories, rules with a pattern help box and a "test this pattern"
  match count, statement import, and a collapsed **Instruction** card
  documenting the non-obvious behaviour (sign convention, duplicate matching,
  delete semantics).
- Guard rails: deleting a card is refused while transactions reference it;
  deleting a category keeps the transactions and just uncategorises them.

### [Added] Daily Quote — import from a newsletter

- Parses a pasted James Clear "3-2-1" issue into quote candidates **without an
  LLM** — the format is regular enough to read deterministically (numbered
  headings, Roman-numeral items, quoted passages, `Source:` footers).
- Blocks are sliced by section and numeral rather than by quote marks, because a
  passage can quote something internally; the closing mark is only stripped when
  the quote marks balance. Tests run against a real issue verbatim, zero-width
  characters included.
- Paste → **Parse** → review and edit each candidate (quote, author, source,
  category, include/skip) → **Import**. Parsing happens in the browser, so
  nothing is written until approved, and unrecognised sections are reported as
  warnings rather than guessed at.
- Migration `0028` adds `source` to `sys_daily_quotes` so citations survive; the
  add/edit form and grid gained the field.

## 2026-07-30 22:27 — Result grid: search, filters, sticky header, column control, row selection

Upgraded the shared `DataGrid` (the "result grid") used by User Management,
Stocks & ETFs, CSV Analytics, SQL Explorer, and MyJournal. Every change is
additive — no caller needed updating.

- [Changed] **Mechanics moved into the library.** New `src/lib/shared/table.ts` holds the
  pure parts (compare/sort, search and per-column matching, page slicing, CSV
  escaping) with 16 unit tests, so null ordering, numeric-aware text sorting
  ("item 2" before "item 10"), multi-term search, and page clamping are actually
  covered. The component now holds only view state.
- [Added] **Search + per-column filters.** A toolbar search box (terms are AND-ed across
  columns, so extra words narrow the result) plus a "Filters" toggle that reveals
  a filter input per column. The record count reports "filtered from N", there's
  a Clear filters action, and a filtered-empty result gets its own message. Sort,
  pagination, and CSV export all follow the filtered set.
- [Added] **Sticky header and honest page sizes.** The header stays visible while the body
  scrolls (capped by a new `maxHeight`, default `70vh`). Page sizes are now
  10/25/50/100/200/500/1000/ALL, and pagination triggers when rows exceed the
  chosen page size — previously it was hard-wired to 100, so a caller asking for
  `defaultPageSize={25}` silently got every row on one page.
- [Added] **Column visibility and order.** A "Columns" panel with checkboxes and up/down
  reordering, plus Reset. An optional `storageKey` remembers the arrangement in
  `localStorage`. Hiding the last visible column is refused (it would leave an
  empty grid), and a saved layout naming columns that no longer exist is ignored.
- [Added] **Row selection.** Opt-in `enableSelection` adds a checkbox column with a
  select-all covering the whole filtered set (indeterminate when partial), and
  `renderSelectionActions(selectedRows, clearSelection)` supplies bulk actions.
  Checkbox clicks no longer trigger `onRowClick`.
- [Changed] **Status bar is raised, not recessed** — a top highlight plus a cast shadow, the
  same bevel mechanic as the header bar. The grid container gained
  `overflow-hidden` so the toolbar/status-bar backgrounds stay inside its rounded
  corners.
- [Changed] **`components.md` restructured** into a fuller registry: an index table, then a
  per-component section with source link, import line, client/server note, a props
  table, a usage snippet, and a real call site to copy from.

## 2026-07-30 00:02 — MyJournal: entry authoring, GPS + weather, entry screen, Today In History

Built out the MyJournal module from "list + CSV import" into a full authoring and
browsing experience.

Entry authoring:

- [Added] **New Journal** collapsible card on the module page: a create form (date
  defaulting to today, time, title, place, categories, tags, content) with
  autocomplete from existing categories/tags. New `createJournalEntryAction`.
- [Changed] The entries list is now the **25 most recent** via a new `listRecentEntries`
  use-case (ordered `entry_date`/`entry_time`/`id` descending with a SQL `LIMIT`,
  rather than loading every row to show 25).

Locations and weather (no schema change — `jrn_entry_locations` and the entry's
weather columns already existed from migration 0027):

- [Added] **GPS location picker** built on Leaflet + OpenStreetMap (chosen over Google
  Maps so no API key or billing is needed): search a place, or click the map to
  drop a pin, with the name suggested by reverse geocoding and multiple locations
  per entry. New deps `leaflet`, `react-leaflet`, `@types/leaflet`.
- [Added] New `src/lib/geocoding` module (`GeocodingClient` port + `NominatimGeocodingClient`).
  Geocoding runs **server-side** through actions because Nominatim's usage policy
  requires a descriptive `User-Agent`, which a browser `fetch` cannot set.
- [Added] New `src/lib/weather` module (`WeatherClient` port + `OpenMeteoWeatherClient`,
  plus a WMO weather-code → description map) and a **"Fetch today's weather"**
  button that uses the entry's first location, falling back to a default location.
- [Added] **Preferences** card storing a default location and °C/°F in the journal's
  module settings (`resolveJournalPreferences` mirrors the Stocks module's
  `resolveThresholds`).

Entry screen (new route `/modules/[slug]/entries/[id]`):

- [Added] New registered `JournalEntryCard` component showing every stored field, with
  **Print/Save-PDF**, **Edit**, **Lock/Unlock** and **Delete** (behind an inline
  confirm). Blank fields are hidden so an entry only shows what it recorded.
- [Added] Printing uses a new `@media print` block in `globals.css` that prints the
  `.print-sheet` element alone as ink-on-white, independent of the app chrome.
- [Added] **Inline editing** seeds *and* resubmits weather, locations, and the pinned flag,
  because `updateEntry` replaces the whole aggregate — without that, editing text
  would silently drop them. Removing weather is an explicit checkbox.
- [Added] **Previous/Next** navigation via a new `getEntryNeighbors` use-case, using
  SQLite row-value comparison so adjacency matches the list's exact ordering.
  Previous = older, Next = newer.
- [Added] Per-location **Map** button opens a read-only Leaflet panel plus deep links to
  OpenStreetMap and Google Maps. `JournalEntryCard` itself stays free of any
  mapping dependency (it raises the intent; the route renders the map).
- [Changed] Rows in both journal grids now open the entry screen — `DataGrid` gained an
  additive `onRowClick` prop (existing callers unaffected).

Other:

- [Added] **Today In History** card: past entries sharing today's month and day (any year
  but this one), each labelled "N years ago".
- [Added] **Show SQL** on the journal entries grid, admin-only. Added
  `executeReadOnlyQuery` to `src/lib/sql-explorer`, which accepts only `SELECT` —
  deliberately stricter than the existing admin `executeStatement`, whose
  non-read-only path executes writes. The admin check is enforced in the server
  action, not just by hiding the button.
- [Added] **Daily Quote widget**: a small refresh button draws another random quote
  without reloading the page.

## 2026-07-27 23:18 — MyJournal module (schema, CSV importer, UI); plus batched pre-existing tree work

MyJournal (this session):

- [Added] **Schema** — migration `0027_create_journal_tables`: 8 `jrn_` tables —
  `jrn_entries` (weather flattened to columns; multiple entries per date
  allowed), `jrn_categories`, `jrn_tags`, `jrn_entry_categories`,
  `jrn_entry_tags`, `jrn_entry_locations`, `jrn_entry_images`, `jrn_icons`.
  INTEGER keys, no DB FKs (cascade handled in the repository), `updated_at`
  triggers.
- [Added] **Library** `src/lib/journal/` — the entry as an aggregate (its categories,
  tags, and locations), zod schemas, `SqliteJournalRepository` with
  transactional create/update/delete cascades, and use-cases (create/update/
  delete, pin, lock, category & tag management), with colocated tests. Wired as
  `deps.journalRepo`. Rules: referenced categories/tags auto-register; names
  trim/de-dupe; a locked entry blocks edit and delete until unlocked.
- [Changed] **CSV import** — generalized the shared `csv-import` module: per-column
  options (`delimiter`, `dateFormat`) held in a parallel map so the Stock
  importer's `ColumnMapping` was untouched; a `Journal` import type; editable
  named mappings (`updateNamedMapping`); a 10-random-row preview sample. Fixed
  `src/lib/shared/csv.ts` with a record-aware `parseCsvRecords` so multi-line
  quoted cells parse correctly (also benefits Stocks/CSV-Analysis).
- [Added] **Apply-adapter** `src/lib/journal/csv-import.ts` (record → `createEntry`,
  best-effort with a per-row summary) + `autoMapJournalHeaders`; new
  `import-journal-csv` CLI command. Verified against a real 785-row export:
  785 imported, 0 skipped.
- [Added] **Web view** — replaced the journal "Coming soon" placeholder with a
  read-only entries `DataGrid` plus a CSV import panel (file drop, sample grid,
  per-column field + option controls, named-mapping load/save/edit/delete,
  import summary). Deferred: the create/edit/pin/lock entry editor, and the
  `images`/`icons`/`widgets`/`attachments` features.

Pre-existing uncommitted work batched into this commit (described from the diff,
not this session's conversation):

- [Changed] **Real Estate removed** — deleted `src/lib/real-estate/**`,
  `src/lib/property-watch/**`, their module views/actions, and 8 property CLI
  commands; dropped migrations 0013/0014 and added `0026_drop_real_estate_module`.
- [Changed] **Module-prefixed table names** — every table renamed to a lowercase 3-letter
  prefix (`sys_`/`stk_`/`csv_`); historical `CREATE` migrations (0001–0023),
  affected repositories, and `scripts/migrate.ts` updated
  (`reconcileLegacyTableNames` migrates an existing DB in place). Added
  `coding-guide.md` and `0024_rename_tables_to_module_prefixes`.
- [Added] **Daily Quote** — `src/lib/daily-quote/**`, an admin management screen, and
  migration `0025_create_sys_daily_quotes` (seeded starter quotes); plus a
  `list-users` CLI command and a `show_users.bat` helper.

## 2026-07-25 22:11 — Self-signup with hidden admin elevation; user-selectable icon sets; Daybreak light theme

Self-signup (this session):

- [Added] Added a public "Create account" flow reachable from the login screen. New
  `registerUser` use-case in `src/lib/user` always creates a `user`-role
  account with zero module access (mirroring the Google auto-create policy);
  its schema deliberately has no `role` field so the form can't self-elevate.
- [Added] Optional admin elevation at signup: a matching `adminSecretKey` (compared
  constant-time via a new `src/lib/shared/secret.ts` `secureCompare`) creates
  an admin instead. The expected value comes from a new `ADMIN_SIGNUP_SECRET`
  env var wired in as `deps.adminSignupSecret`; unset means admin signup is
  off, and a wrong/absent-secret attempt is a hard failure (no silent
  downgrade). New `InvalidAdminSecretError`.
- [Added] New `/login/register` route (page + view). The "Admin secret key" field is
  hidden until the visitor types the sequence `a` `d` `m` anywhere on the
  page. On success the visitor is returned to `/login?registered=1` with a
  confirmation banner (no session is created). Colocated tests for
  `registerUser` and `secureCompare`; documented the env var in `.env.example`.

Icon sets + light theme (pre-existing uncommitted work in the tree, described
from the diff rather than this session's conversation):

- [Added] Module icons are now a user-selectable "icon set" (parallel to color
  themes): new `ICON_SETS` registry in `src/lib/settings/icon-sets.ts`, an
  `icon_set` app setting (migration `0023`, default `solar-bold-duotone`,
  mirrored in `DEFAULT_APP_SETTINGS`), an Admin → Configuration → Icons picker
  screen, and an `IconSetProvider`/`useIconSet` context read once in the root
  layout. Glyph SVGs are baked into `module-icon-sets.generated.ts` by
  `scripts/gen-icon-glyphs.mjs` (`npm run gen:icons`) from `@iconify-json/*`
  devDependencies — no runtime icon dependency.
- [Changed] `ModuleCard` redesigned to lead with a prominent icon badge (solid-accent
  tile for monochrome sets, neutral `bg-paper` tile for colorful sets);
  registry (`components.md`) and `design.md` updated accordingly.
- [Added] Added **Daybreak**, the first light theme (rose accent on warm paper), plus
  design.md guidance to design for both light and dark surfaces.

Not committed: `Google_Client_Info.md` — it contains a live Google OAuth
client secret and is intentionally excluded (recommend rotating it and moving
the values into a gitignored `.env.local`).

## 2026-07-12 23:34 — User management, authentication, and Google sign-in

- [Added] Added user management: a `users` table (username, full name, description,
  hashed password via Node's `scrypt`, role, disabled flag), a
  `user_module_access` grant table, and a `sessions` table backing a
  cookie-based login flow. New `src/lib/user` and `src/lib/auth` domain
  modules, plus a `create-user` CLI command to bootstrap the first admin.
- [Added] Gated the whole app behind login: moved the existing routes into a new
  `src/app/(protected)/` route group whose layout redirects to `/login` for
  anyone without a valid session. The sidebar now shows the logged-in user's
  name and a logout button, hides "Administration" for non-admins, and only
  lists modules the user has been granted (admins implicitly get every
  module, including future ones).
- [Added] Added a "User Management" screen (new top-level Administration node) built
  on a new reusable `DataGrid` component: create users, elevate/demote,
  enable/disable, reset passwords, edit per-user module access, and delete —
  with guards preventing an admin from locking themselves out.
- [Added] Added "Sign in with Google" as an additional login method, hand-rolled
  (no new dependency): a `google_email` column links an existing account to
  a Google address; unlinked/unverified Google accounts are rejected, never
  auto-registered. Feature is off by default and only appears once
  `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET`/`GOOGLE_REDIRECT_URI` are set
  (see new `.env.example`).
- [Fixed] Fixed a relative-import bug in `admin/about/page.tsx` (`../../package.json`)
  left over from the route-group move — it needed one more `../` to still
  reach the repo root.
- [Fixed] Fixed `.gitignore`: the blanket `.env*` rule was also swallowing
  `.env.example`, which is meant to be committed; added `!.env.example`.

## 2026-07-12 22:10 — Administration section, Module Settings, and visual polish

- [Added] Added a full Administration section: tree nav with a distinct SVG icon per
  node, a collapsible tree panel (flattens to icon-only when collapsed),
  Module/Application Configuration, 10 color themes, About, and a Change
  History page that renders this file.
- [Added] Added the Module Settings feature: a new `module_settings` table (per-module
  key/value store), a `src/lib/module-settings` domain module, and a
  `CollapsibleCard`-based editor per module, wired into the existing Save
  Settings / Reset to Default flow.
- [Fixed] Fixed a data-integrity bug: `resetToDefaults` on `modules` now upserts by
  slug instead of delete-then-insert, so a module's id (and its settings)
  survives "Reset to Default" instead of being silently orphaned.
- [Added] Added a second module, Stock & ETFs, and a combined home/AI-magic/finance
  themed SVG app icon (favicon + in-app branding, next to the wordmark).
- [Changed] Sidebar/home screen visual pass: restyled the sidebar from dark to light per
  feedback, added Home and Administration as their own nav rows (own icons,
  out of the cramped header), centered the home screen header row, and gave
  the Administration button and module cards deeper, more separated 3D drop
  shadows.
- [Changed] Rewrote the `build_project` skill into a full release checkpoint (log →
  verify → sync docs → commit).
- [Added] Initialized git and linked the GitHub remote
  (`https://github.com/rvpals/MyHomeBase.git`).
