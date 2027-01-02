# Components Registry

The single source of truth for reusable UI components. **Before building any UI element,
read this file first.** If a registered component fits, import it and use it — do not
rebuild it, and do not create a second component that does the same thing under a
different name.

Every entry below gives you: what it's called, where the source lives, how to import and
call it, its props, and a real module that already uses it — so you can copy a working
pattern instead of inventing one.

## How this works

1. **Reuse first.** Search this registry before writing a new presentational component.
2. **Ask before creating a new reusable one.** When about to build something that looks
   reusable (a card, modal, table, form field, badge…) and nothing here fits, ask in one
   line: *"This looks reusable — should we make it a shared component? If so, give it a
   name."* Then wait for the name.
3. **On a name, create and register.** Put it at `src/components/<kebab-name>.tsx` with a
   `PascalCase` export, then add a section below. Start from
   [`src/components/_component-template.tsx`](src/components/_component-template.tsx),
   not from scratch.
4. **One-offs stay local.** Page-specific UI that won't be reused lives in the route's
   `view.tsx` and is *not* registered. Don't ask about obviously trivial local markup.
5. **This file is the index; the source is the contract.** Props here are a working
   summary — the typed props + JSDoc in each component file are authoritative. If they
   disagree, the file wins and this entry needs fixing.

## Rules for every registered component

- Pure presentation: **props in, events out.** No data fetching, no business logic, no
  `lib` imports beyond types. Data arrives as props from the page that fetched it.
- Accepts a `className` passthrough, merged last so the caller wins.
- Colors and fonts are **theme tokens** (`bg-paper`, `text-ink`, `text-brass-dark`,
  `border-line`, `font-display`…), never literal hex/rgb. See `design.md`.
- Follows the conventions of the components already listed here (styling approach,
  prop-naming, variant patterns).
- **Works below 1024px as well as above.** Say which in the entry — "responsive via
  `max-lg:`", or "has a compact mode", or "unchanged, it's small already". A component
  that only works wide isn't finished. See `design.md` → *Phone and desktop*.

## The route-local entries (⚑)

Every component below lives in `src/components/` and obeys the rules above — **except** three,
all marked ⚑ in the index: [`JournalEntriesGrid`](#journalentriesgrid),
[`JournalEntryFullViewer`](#journalentryfullviewer) and [`ModuleShell`](#moduleshell). The
last is route-local because it is a server component reading `cookies()` and `deps`.

They are listed here anyway because this file is what a session reads before building UI,
and the thing they prevent — another hand-written copy of "a grid of journal entries" or
"an entry with its toolbar" — is exactly the mistake this registry exists to stop. Neither
can move into `src/components/`: both call the journal's server actions, which breaks the
first rule above. So they stay in the route folder beside them, and these entries are
signposts, not promotions.

**Don't take it as a precedent.** The next shared-but-impure component gets a pointer
like these, not a quiet exemption — and if something *can* satisfy the rules, it
belongs in `src/components/` as usual.

> Imports use the `@/` path alias (`@/* -> src/*`, configured in `tsconfig.json`).

---

## Index

| Component | Use it for | Source | Client? |
|-----------|-----------|--------|---------|
| [`Button`](#button) | Any button or button-styled link | [src/components/button.tsx](src/components/button.tsx) | no |
| [`CopyButton`](#copybutton) | **Copy a string to the clipboard** — with a self-resetting "Copied" tick | [src/components/copy-button.tsx](src/components/copy-button.tsx) | yes |
| [`DataGrid`](#datagrid) | **Result grid** — any table of records | [src/components/data-grid.tsx](src/components/data-grid.tsx) | yes |
| [`DataGridCompact`](#datagridcompact) | `DataGrid`'s card list below 1024px — **not called directly** | [src/components/data-grid-compact.tsx](src/components/data-grid-compact.tsx) | yes |
| [`DataGridCompact2`](#datagridcompact2) | `DataGrid`'s other compact form — one record per tab. Via `compactLayout="record"`, **not called directly** | [src/components/data-grid-compact-2.tsx](src/components/data-grid-compact-2.tsx) | yes |
| [`CompactDataGrid`](#compactdatagrid) | `DataGrid`'s compact list layout: two-line summary rows that expand, with filters, totals and group headers. Via `compactLayout="list"`, **not called directly** | [src/components/compact-data-grid.tsx](src/components/compact-data-grid.tsx) | yes |
| [`BlobCell`](#blobcell) | A BLOB cell in a grid — its type/size plus Save, and Preview if it is an image | [src/components/blob-cell.tsx](src/components/blob-cell.tsx) | yes |
| [`Modal`](#modal) | **Any dialog** — overlay, panel, Esc/focus handling | [src/components/modal.tsx](src/components/modal.tsx) | yes |
| [`DetailChip`](#detailchip) | **A tappable pill standing for a group of fields on a compact form** — dashed name when empty, solid summary when filled | [src/components/detail-chip.tsx](src/components/detail-chip.tsx) | yes |
| [`ToastProvider` / `toast-notify`](#toast) | **Transient feedback after a save, delete or failure** — a themed Sonner toast | [src/components/toast-provider.tsx](src/components/toast-provider.tsx), [src/components/toast-notify.ts](src/components/toast-notify.ts) | yes |
| [`BulkConfirm`](#bulkconfirm) | **Confirming a bulk action on a ticked selection** — count, caveat, Cancel/confirm | [src/components/bulk-confirm.tsx](src/components/bulk-confirm.tsx) | yes |
| [`JournalEntryFullViewer`](#journalentryfullviewer) ⚑ | **A whole journal entry with its toolbar**, and the edit form behind it — as a page or as a modal. **Route-local** (see above) | [journal-entry-full-viewer.tsx](<src/app/(protected)/modules/[slug]/journal-entry-full-viewer.tsx>) | yes |
| [`JournalEntriesGrid`](#journalentriesgrid) ⚑ | **Any list of journal entries** — the shared columns, tick-boxes, seven bulk actions and their dialogs. **Route-local** (see below) | [journal-entries-grid.tsx](<src/app/(protected)/modules/[slug]/journal-entries-grid.tsx>) | yes |
| [`DayExpensesDialog`](#dayexpensesdialog) | **What was spent around one date**, across every card — the Journal's `$` buttons and Expense's `?date=` landing | [src/components/day-expenses-dialog.tsx](src/components/day-expenses-dialog.tsx) | yes |
| [`FullscreenStage`](#fullscreenstage) | **A real fullscreen display** — chromeless black stage via the Fullscreen API | [src/components/fullscreen-stage.tsx](src/components/fullscreen-stage.tsx) | yes |
| [`WalkthroughBox` / `createWalkthrough`](#walkthroughbox--createwalkthrough) | **A 3D walk-through of rooms** — the box with its HUD, hint, loading cover and Go to VR, the Walkthrough Engine that runs the scene, walking and the headset, and the room builder for walls, doorways, floor, ceiling and lettering | [src/components/walkthrough-box.tsx](src/components/walkthrough-box.tsx), [src/components/walkthrough-engine.ts](src/components/walkthrough-engine.ts), [src/components/walkthrough-room.ts](src/components/walkthrough-room.ts) | yes |
| [`RoomDressingFields`](#roomdressingfields) | **How a walk-through room is dressed**: size, floor and carpet, wall finish, picture and colour, furniture and plants, as form fields | [src/components/room-dressing-fields.tsx](src/components/room-dressing-fields.tsx) | yes |
| [`WalkthroughQualityFields`](#walkthroughqualityfields) | **How much a walk-through spends on looks**: a quality level for a screen and for a headset, and snap or smooth turning, as form fields | [src/components/walkthrough-quality-fields.tsx](src/components/walkthrough-quality-fields.tsx) | yes |
| [`FloatingLayer`](#floatinglayer) | **A component that floats over the page** — puck in a corner, window card when opened | [src/components/floating-layer.tsx](src/components/floating-layer.tsx) | yes |
| [`OneScreenFrame`](#onescreenframe) | **The chrome of a one-screen module**: hero, spin-out menu, tab bar, floating bell + profile. Via `OneScreenShell`, **not called directly** | [src/components/one-screen-frame.tsx](src/components/one-screen-frame.tsx) | yes |
| [`ModuleMenuFan`](#modulemenufan) | The menu that spins out beside a one-screen module's name: its sections (no Home item; the floating cluster's Home button goes home) | [src/components/module-menu-fan.tsx](src/components/module-menu-fan.tsx) | yes |
| [`OnePageUiTab` (1PAGE_UI_TAB)](#onepageuitab-1page_ui_tab) | **The tab strip of a one-page screen**: raised-button tabs (inactive ones greyed back), desktop drag-to-reorder. Pure presentation | [src/components/one-page-ui-tab.tsx](src/components/one-page-ui-tab.tsx) | yes |
| [`ModuleTabBar` / `ModuleTabsProvider` / `useModuleTabs`](#moduletabbar--moduletabsprovider--usemoduletabs) | A one-screen module's closable section tabs, drawn with `OnePageUiTab`; `useModuleTabs()` lets a page close its own tab | [src/components/module-tab-bar.tsx](src/components/module-tab-bar.tsx) | yes |
| [`FloatingUtilityCluster`](#floatingutilitycluster) | The bell + profile menu pinned top-right on a one-screen module. **The one exception** to the closed floating list | [src/components/floating-utility-cluster.tsx](src/components/floating-utility-cluster.tsx) | yes |
| [`ClockFace`](#clockface) | The clock itself — digital or analog, with date/weekday/weather toggles | [src/components/clock-face.tsx](src/components/clock-face.tsx) | yes |
| [`CalculatorKeypad`](#calculatorkeypad) | A calculator's display and keypad — scientific keys, optional keyboard capture | [src/components/calculator-keypad.tsx](src/components/calculator-keypad.tsx) | yes |
| [`ShipPicture`](#shippicture) | A flat side-on silhouette of a Battleship ship — carrier, battleship, cruiser, submarine, destroyer | [src/components/ship-picture.tsx](src/components/ship-picture.tsx) | no |
| [`Comments`](#comments) | A note/instruction parked beside a feature, behind a small accent glyph | [src/components/comments.tsx](src/components/comments.tsx) | yes |
| [`HeroSearch`](#herosearch) | The search button in a one-screen module's hero row: opens a field inline, Enter navigates to the section that shows results | [src/components/hero-search.tsx](src/components/hero-search.tsx) | yes |
| [`CaptureMenu`](#capturemenu) | "+ Capture" on the one-screen home's hero: a menu of links to each module's existing "new" form | [src/components/capture-menu.tsx](src/components/capture-menu.tsx) | yes |
| [`SystemTile`](#systemtile) | One system on the one-screen home's Today tab: one live figure, modules as chips, tint key | [src/components/system-tile.tsx](src/components/system-tile.tsx) | no |
| [`AttentionStrip`](#attentionstrip) | A row of review chips (failed sign-ins, suspicious visits) on the one-screen home; nothing on a quiet day | [src/components/attention-strip.tsx](src/components/attention-strip.tsx) | no |
| [`PopUpHint`](#popuphint) | A short hint behind a small 3D green dot — pops up on hover, gone the moment the pointer leaves; a long one ends in "More…" → dialog (the hover twin of `Comments`) | [src/components/popup-hint.tsx](src/components/popup-hint.tsx) | yes |
| [`CollapsibleCard`](#collapsiblecard) | A titled section that expands/collapses | [src/components/collapsible-card.tsx](src/components/collapsible-card.tsx) | yes |
| [`CullControls`](#cullcontrols) | **Photo culling controls** — the Cull button, keep-best-N, the keeper/set-aside counts and the dim toggle | [src/components/cull-controls.tsx](src/components/cull-controls.tsx) | yes |
| [`DesktopWidgetsConfig`](#desktopwidgetsconfig) | **Choosing which cards a screen shows, and their order** — a row per widget with a drag handle and a visibility checkbox | [src/components/desktop-widgets-config.tsx](src/components/desktop-widgets-config.tsx) | yes |
| [`FolderBrowser`](#folderbrowser) | **Picks a folder on the server** — modal, one level at a time; `multiple` ticks several | [src/components/folder-browser.tsx](src/components/folder-browser.tsx) | yes |
| [`LogWindow`](#logwindow) | **A running job's log** — timestamped lines with a tone, own scroll, optional Clear | [src/components/log-window.tsx](src/components/log-window.tsx) | yes |
| [`ServerFileBrowser`](#serverfilebrowser) | **Ticks files on the server** — inline, inside one root, with a filter; ticks kept in order | [src/components/server-file-browser.tsx](src/components/server-file-browser.tsx) | yes |
| [`VirtualFileList`](#virtualfilelist) | **A file-manager list for huge folders** — only visible rows are drawn; sortable columns, click/Ctrl/Shift/keyboard selection; optional row preview on hover / hold | [src/components/virtual-file-list.tsx](src/components/virtual-file-list.tsx) | yes |
| [`HoverThumbnail`](#hoverthumbnail) | **A small picture popped up beside a list row** — placed below a mouse, above a finger, kept on screen | [src/components/hover-thumbnail.tsx](src/components/hover-thumbnail.tsx) | yes |
| [`VideoPlayer`](#videoplayer) | **THE video player** — plays a server `.mp4`, flat or 180°/360° VR: WebXR headset session, or full-window | [src/components/video-player.tsx](src/components/video-player.tsx) | yes |
| [`PopUpVideoPlayer`](#popupvideoplayer) | **A quick look at one video file** in a pop-up window — ⏪ ▶/⏸ ⏩, click-to-seek bar, `10:55 / 1:20:44`, ⛶, ✕; sizes small/medium/large/fullscreen | [src/components/pop-up-video-player.tsx](src/components/pop-up-video-player.tsx) | yes |
| [`VideoIntakePreviewSummary`](#videointakepreviewsummary) | **"Intake Preview Summary"** — what an intake pick found, with a collapsed inline "Video Preview" player | [src/components/video-intake-preview-summary.tsx](src/components/video-intake-preview-summary.tsx) | yes |
| [`CustomizableCard`](#customizablecard) | **Redesign sandbox** — a clone of `CollapsibleCard`, free to restyle | [src/components/customizable-card.tsx](src/components/customizable-card.tsx) | yes |
| [`Tabs`](#tabs) | One-of-N panels in the same space | [src/components/tabs.tsx](src/components/tabs.tsx) | yes |
| [`StarRating`](#starrating) | A 0–5 star rating: clickable (click the current star to clear) or read-only | [src/components/star-rating.tsx](src/components/star-rating.tsx) | yes |
| [`TreeNav`](#treenav) | **Two-level tree** — expandable groups, selectable leaves | [src/components/tree-nav.tsx](src/components/tree-nav.tsx) | yes |
| [`ViewModeSwitch`](#viewmodeswitch) | **Same data, re-cut** — segmented control, `<select>` when narrow | [src/components/view-mode-switch.tsx](src/components/view-mode-switch.tsx) | yes |
| [`MasonryBoard`](#masonryboard) | **A card board** — variable-height cards dealt into balanced columns | [src/components/masonry-board.tsx](src/components/masonry-board.tsx) | yes |
| [`ModuleCarousel`](#modulecarousel) | The home screen's module picker (grid on desktop, coverflow on phones) | [src/components/module-carousel.tsx](src/components/module-carousel.tsx) | yes |
| [`CoverFlow`](#coverflow) | **3D covers on a mirror floor** — iPod-style row on desktop, swipeable card stack on compact | [src/components/cover-flow.tsx](src/components/cover-flow.tsx) | yes |
| [`TwoTierShell`](#twotiershell) | **The navigation shell** — tree on desktop, two-tier bar on compact, plus header | [src/components/two-tier-shell.tsx](src/components/two-tier-shell.tsx) | yes |
| [`ModuleShell`](#moduleshell) ⚑ | **Every module's chrome**: `TwoTierShell` filled in from the reader, the tree and the module's texture. A module's `*-shell.tsx` is a thin wrapper. **Route-local** | [module-shell.tsx](<src/app/(protected)/module-shell.tsx>) | yes |
| [`NavTree`](#navtree) | **Desktop navigation** — the 260px tree: Home, every module, every section, filtered | [src/components/nav-tree.tsx](src/components/nav-tree.tsx) | yes |
| [`ModuleRail`](#modulerail) | ~~Tier 1 — the 48px module icon rail~~ **no call site; pending deletion** | [src/components/module-rail.tsx](src/components/module-rail.tsx) | yes |
| [`NavTabs`](#navtabs) | **Desktop navigation, horizontal shape** — modules as a tab row, with the overflow menu and the utility cluster | [src/components/nav-tabs.tsx](src/components/nav-tabs.tsx) | yes |
| [`SectionStrip`](#sectionstrip) | **Desktop navigation, horizontal shape** — the current module's sections as chips, grouped runs as dropdowns | [src/components/section-strip.tsx](src/components/section-strip.tsx) | yes |
| [`DesktopNavStylePreview`](#desktopnavstylepreview) | Thumbnail diagram of a full-layout navigation shape, for the account screen's picker | [src/components/desktop-nav-style-preview.tsx](src/components/desktop-nav-style-preview.tsx) | no |
| [`SectionPanel`](#sectionpanel) | Compact navigation — the bottom bar and its sheet (desktop column replaced by `NavTree` or `NavTabs`) | [src/components/section-panel.tsx](src/components/section-panel.tsx) | yes |
| [`NavPending`](#navpending) | **Navigation feedback** — wait cursor, row spinner and the loading bar between a nav click and the new screen | [src/components/nav-pending.tsx](src/components/nav-pending.tsx) | yes |
| [`AppHeader`](#appheader) | Tier 3 — the utility bar: breadcrumb, global actions, profile | [src/components/app-header.tsx](src/components/app-header.tsx) | yes |
| [`NavMenus`](#navmenus) | The shared module switcher and profile dropdowns | [src/components/nav-menus.tsx](src/components/nav-menus.tsx) | yes |
| [`NavStylePreview`](#navstylepreview) | A thumbnail of a phone navigation style, for the picker | [src/components/nav-style-preview.tsx](src/components/nav-style-preview.tsx) | no |
| [`MusicPlayerProvider`](#musicplayerprovider) | Owns the single `<audio>` element and playback state — mount in the layout | [src/components/music-player-provider.tsx](src/components/music-player-provider.tsx) | yes |
| [`MusicPlayerBar`](#musicplayerbar) | The persistent "what's playing" strip, above the section nav on every page | [src/components/music-player-bar.tsx](src/components/music-player-bar.tsx) | yes |
| [`PersonalToolbars`](#personaltoolbars) | Admin-configured shortcut bars, docked to a screen edge or floating where the reader drags them — **beside** the navigation, never replacing it | [src/components/personal-toolbar.tsx](src/components/personal-toolbar.tsx) | yes |
| [`MusicSleepTimer`](#musicsleeptimer) | **Stop the music after a while** — preset/custom duration picker plus a live countdown | [src/components/music-sleep-timer.tsx](src/components/music-sleep-timer.tsx) | yes |
| [`SelectionBar`](#selectionbar) | Tick several rows, then send them somewhere (with `useSelection`) | [src/components/selection-bar.tsx](src/components/selection-bar.tsx) | yes |
| [`RowActionBar`](#rowactionbar) | **One row's actions, floated over it on hover** — icon buttons instead of an actions column | [src/components/row-action-bar.tsx](src/components/row-action-bar.tsx) | no |
| [`ViewportSwitch`](#viewportswitch) | The global compact/full switch | [src/components/viewport-switch.tsx](src/components/viewport-switch.tsx) | yes |
| [`PlayingCard`](#playingcard) | **One playing card** — face, back, or empty slot | [src/components/playing-card.tsx](src/components/playing-card.tsx) | no |
| [`CardHand`](#cardhand) | A row of cards with a title, total and badge | [src/components/card-hand.tsx](src/components/card-hand.tsx) | no |
| [`MahjongTile`](#mahjongtile) | **One mahjong tile** — face, back, or empty slot | [src/components/mahjong-tile.tsx](src/components/mahjong-tile.tsx) | no |
| [`ChessBoard`](#chessboard) | **A chessboard** — 64 squares, the pieces, and the move marks | [src/components/chess-board.tsx](src/components/chess-board.tsx) | no |
| [`MahjongWall`](#mahjongwall) | A rack, wall or discard pool of tiles, with a title and count | [src/components/mahjong-wall.tsx](src/components/mahjong-wall.tsx) | no |
| [`JournalPinButton`](#journalpinbutton) | **Pin a journal entry** — the pushpin toggle on both entry forms | [src/components/journal-pin-button.tsx](src/components/journal-pin-button.tsx) | yes |
| [`Avatar`](#avatar) | A user's picture, or initials fallback | [src/components/avatar.tsx](src/components/avatar.tsx) | no |
| [`PersonHeadshot`](#personheadshot) | A **person's headshot** (a journal person, or any URL via `src` — Video Library actors), or a two-initials circle | [src/components/person-headshot.tsx](src/components/person-headshot.tsx) | no |
| [`TickerLogo`](#tickerlogo) | A stock/ETF logo, or a monogram fallback | [src/components/ticker-logo.tsx](src/components/ticker-logo.tsx) | yes |
| [`FileDropzone`](#filedropzone) | Drag-and-drop file picker — **one** file | [src/components/file-dropzone.tsx](src/components/file-dropzone.tsx) | yes |
| [`readFileAsText` / `readFileAsBase64`](#readfileastext--readfileasbase64) | **Read a picked `File`** as text or bare base64, for a server action | [src/components/read-file.ts](src/components/read-file.ts) | yes |
| [`StepsCard`](#stepscard) | **Numbered how-to** — steps the reader does elsewhere, then returns | [src/components/steps-card.tsx](src/components/steps-card.tsx) | no |
| [`MultiFileDropzone`](#multifiledropzone) | **Several files at once** — drop zone plus the chosen list, each removable | [src/components/multi-file-dropzone.tsx](src/components/multi-file-dropzone.tsx) | yes |
| [`FileUploaderZone`](#fileuploaderzone) | **An attachment editor** — the files a record already holds, above a dropzone for new ones | [src/components/file-uploader-zone.tsx](src/components/file-uploader-zone.tsx) | yes |
| [`CsvMappingTable`](#csvmappingtable) | Map a CSV's columns to target fields | [src/components/csv-mapping-table.tsx](src/components/csv-mapping-table.tsx) | yes |
| [`CsvImportPanel`](#csvimportpanel) | **A whole CSV import screen** — drop, map, save the mapping, import | [src/components/csv-import-panel.tsx](src/components/csv-import-panel.tsx) | yes |
| [`FilterCriteriaRow`](#filtercriteriarow) | **One line of a filter builder** — column, operator, value(s), remove | [src/components/filter-criteria-row.tsx](src/components/filter-criteria-row.tsx) | yes |
| [`IconSelect`](#iconselect) | A dropdown whose options carry an image | [src/components/icon-select.tsx](src/components/icon-select.tsx) | yes |
| [`ShortcutPicker`](#shortcutpicker) | **Pick a destination** — a web address, or any module/page in the app — plus its name and glyph | [src/components/shortcut-picker.tsx](src/components/shortcut-picker.tsx) | yes |
| [`TokenPicker`](#tokenpicker) | **Several names on one record** — removable chips + a combobox that filters and creates | [src/components/token-picker.tsx](src/components/token-picker.tsx) | yes |
| [`RichTextEditor`](#richtexteditor) | **Formatted text a reader writes or pastes** — toolbar, `contentEditable` body, and a paste handler that keeps tables and extracts images | [src/components/rich-text-editor.tsx](src/components/rich-text-editor.tsx) | yes |
| [`ColorField`](#colorfield) | **One color** — a swatch that opens the OS picker + the hex typed out | [src/components/color-field.tsx](src/components/color-field.tsx) | yes |
| [`NumberField`](#numberfield) | **One bounded whole number on a form** — label, − / + steppers, typed value clamped to min/max | [src/components/number-field.tsx](src/components/number-field.tsx) | yes |
| [`ToggleSwitch`](#toggleswitch) | **One on/off setting** — label + `role="switch"` track | [src/components/toggle-switch.tsx](src/components/toggle-switch.tsx) | yes |
| [`ChartLine`](#chartline) | Time-series line chart | [src/components/chart-line.tsx](src/components/chart-line.tsx) | yes |
| [`ChartBar`](#chartbar) | Category comparison / part-to-whole | [src/components/chart-bar.tsx](src/components/chart-bar.tsx) | yes |
| [`ChartPie`](#chartpie) | Share of a whole — **max 5 slices** | [src/components/chart-pie.tsx](src/components/chart-pie.tsx) | yes |
| [`ChartXY`](#chartxy) | User-configurable line/bar/scatter/area + zoom | [src/components/chart-xy.tsx](src/components/chart-xy.tsx) | yes |
| [`ChartCandle`](#chartcandle) | Candlestick / OHLC — four prices per period | [src/components/chart-candle.tsx](src/components/chart-candle.tsx) | yes |
| [`ChartToolbar`](#chartoolbar) | A chart's gear control — **not called directly** | [src/components/chart-toolbar.tsx](src/components/chart-toolbar.tsx) | yes |
| [`Sparkline`](#sparkline) | **One series' shape at row height** — no axes, no labels | [src/components/sparkline.tsx](src/components/sparkline.tsx) | yes |
| [`BigValueReadout`](#bigvaluereadout) | **One number, large, while it changes** — a playback or a running total | [src/components/big-value-readout.tsx](src/components/big-value-readout.tsx) | yes |
| [`UsageMeter`](#usagemeter) | A stat tile whose value is part of a known total | [src/components/usage-meter.tsx](src/components/usage-meter.tsx) | no |
| [`Progress3D`](#progress3d) | **Any progress bar** — work underway, 0..max | [src/components/progress-3d.tsx](src/components/progress-3d.tsx) | no |
| [`RankBar`](#rankbar) | **One row of a ranked list** — magnitude relative to the biggest | [src/components/rank-bar.tsx](src/components/rank-bar.tsx) | no |
| [`RangeBar`](#rangebar) | **Where a value sits between a low and a high** — day range, 52-week range | [src/components/range-bar.tsx](src/components/range-bar.tsx) | no |
| [`HeatGrid`](#heatgrid) | **A rows × columns heat map** — pinned labels, grouped headers, shaded cells, tap to read | [src/components/heat-grid.tsx](src/components/heat-grid.tsx) | yes |
| [`InsightCard`](#insightcard) | **One ranked plain-English finding** — info / warning / alert, with a drill-down link | [src/components/insight-card.tsx](src/components/insight-card.tsx) | yes |
| [`BrandBadge`](#brandbadge) | **A brand's logo + name in a pill** — inline in a list, or overlaid on a picture's corner; name-only when there is no logo | [src/components/brand-badge.tsx](src/components/brand-badge.tsx) | no |
| [`TaxonomyIcon`](#taxonomyicon) | **A tag/category/vendor's uploaded icon** — plus `TaxonomyChip` and `TaxonomyChipRow` for the labelled forms | [src/components/taxonomy-icon.tsx](src/components/taxonomy-icon.tsx) | no |
| [`TaxonomyManager`](#taxonomymanager) | **A module's managed category or tag list** — add, delete, and optionally rename, per-row icons and usage counts | [src/components/taxonomy-manager.tsx](src/components/taxonomy-manager.tsx) | yes |
| [`TaxonomyComboManager`](#taxonomycombomanager) | **A module's saved category + tag combos** — groups with icons, the combo list, edit and add | [src/components/taxonomy-combo-manager.tsx](src/components/taxonomy-combo-manager.tsx) | yes |
| [`TaxonomyComboPicker`](#taxonomycombopicker) | **Pick a saved combo** to replace a record's categories and tags — group tiles, then combos, with search | [src/components/taxonomy-combo-picker.tsx](src/components/taxonomy-combo-picker.tsx) | yes |
| [`ComboGroupTile`](#combogrouptile) | A combo group's square tile — its icon, or its initial | [src/components/combo-group-tile.tsx](src/components/combo-group-tile.tsx) | yes |
| [`JournalViewer`](#journalviewer) | Full detail sheet for one journal entry | [src/components/journal-viewer.tsx](src/components/journal-viewer.tsx) | yes |
| [`EncryptionPrompt`](#encryptionprompt) | **Password prompt for an encrypted journal entry** — unlock, encrypt, or confirm-before-decrypting | [src/components/encryption-prompt.tsx](src/components/encryption-prompt.tsx) | yes |
| [`EntryEncryptionExplainer`](#entryencryptionexplainer) | **The one account of how entry encryption works** — prose, rendered in three places | [src/components/entry-encryption-explainer.tsx](src/components/entry-encryption-explainer.tsx) | no |
| [`PhotoViewer`](#photoviewer) | **THE photo viewer** — stage, thumbnail strip, slide show, capture details, Journal link, favourite heart, EXIF panel, Browse tree, zoom | [src/components/photo-viewer.tsx](src/components/photo-viewer.tsx) | yes |
| [`PhotoFolderTree`](#photofoldertree) | **Lazy archive tree** — folders and JPEGs, any depth, click a file to open it (the viewer's Browse panel) | [src/components/photo-folder-tree.tsx](src/components/photo-folder-tree.tsx) | yes |
| [`PhotoExifDialog`](#photoexifdialog) | **One photograph's EXIF data** — Common / GPS / Misc tabs, with a map button | [src/components/photo-exif-dialog.tsx](src/components/photo-exif-dialog.tsx) | yes |
| [`PhotoMapDialog`](#photomapdialog) | Where a photograph was taken, as a modal map | [src/components/photo-map-dialog.tsx](src/components/photo-map-dialog.tsx) | yes |
| [`LocationMap`](#locationmap) | **THE map** — one pin or many, read-only or pickable, on OpenStreetMap tiles | [src/components/location-map.tsx](src/components/location-map.tsx) | yes |
| [`LocationPickerField`](#locationpickerfield) | **Pick one point**: search or click the map, then name it. Takes the screen's own search actions | [src/components/location-picker-field.tsx](src/components/location-picker-field.tsx) | yes |
| [`SavedLocationRow`](#savedlocationrow) | **One saved place**, as a dense row or a roomier card | [src/components/saved-location-row.tsx](src/components/saved-location-row.tsx) | yes |
| [`LocationFilterChips`](#locationfilterchips) | Categories + Tags filter block above any list of saved places | [src/components/location-filter-chips.tsx](src/components/location-filter-chips.tsx) | yes |
| [`FilterTile`](#filtertile) | **One category or tag** as a square, toggleable filter tile | [src/components/filter-tile.tsx](src/components/filter-tile.tsx) | yes |
| [`LocationVenn`](#locationvenn) | **Saved places as a Venn diagram** — where they overlap by tag or category | [src/components/location-venn.tsx](src/components/location-venn.tsx) | yes |
| [`LocationGraphView`](#locationgraphview) | **Saved places as a force-directed graph** — joined wherever they share a tag | [src/components/location-graph-view.tsx](src/components/location-graph-view.tsx) | yes |
| [`TaxonomyGraphView`](#taxonomygraphview) | **Anything tagged, as a force-directed graph** — the same physics, any subject | [src/components/taxonomy-graph-view.tsx](src/components/taxonomy-graph-view.tsx) | yes |
| [`PhotoOfTheDay`](#photooftheday--photoofthedaybutton) / `PhotoOfTheDayButton` | **Photos for a date or a date range**, as a closable dialog | [src/components/photo-of-the-day.tsx](src/components/photo-of-the-day.tsx) | yes |
| [`TickerViewer`](#tickerviewer) | Full record dialog for one ticker — 3 tabs of cards | [src/components/ticker-viewer.tsx](src/components/ticker-viewer.tsx) | yes |
| [`MessageQueue`](#messagequeue--monitorwarningdialog) / `MonitorWarningDialog` | **The app-wide message queue** — header bell with an unread badge, and the Unread / Read message window | [src/components/message-queue.tsx](src/components/message-queue.tsx) | yes |
| [`IconSetProvider`](#iconsetprovider--useiconset) / `useIconSet` | Active module icon set (context) | [src/components/icon-set-context.tsx](src/components/icon-set-context.tsx) | yes |
| [`ViewportProvider`](#viewportprovider--useviewport) / `useViewport` | Compact vs full layout (context) | [src/components/viewport-context.tsx](src/components/viewport-context.tsx) | yes |
| [`ModuleIcon`](#moduleicon--moduleiconpreview) / `ModuleIconPreview` | Render a module glyph | [src/components/module-icons.tsx](src/components/module-icons.tsx) | yes |
| [`SlotIcon`](#sloticon) | Render the icon for a named place in the app, honouring per-slot overrides | [src/components/slot-icon.tsx](src/components/slot-icon.tsx) | yes |
| [`IconOverrideProvider`](#iconoverrideprovider--useiconoverrides) / `useIconOverrides` | Per-slot icon overrides for the active set (context) | [src/components/icon-override-context.tsx](src/components/icon-override-context.tsx) | yes |
| [`ModuleCustomIconProvider`](#modulecustomiconprovider--usemodulecustomicons) / `useModuleCustomIcons` | Per-module uploaded icons, keyed by slug (context) | [src/components/module-icon-context.tsx](src/components/module-icon-context.tsx) | yes |
| `useBodyScrollLock` | Stop the page behind an overlay from scrolling — counted, so stacked overlays can close in any order (hook). Every overlay uses this; never set `document.body.style.overflow` directly | [src/components/body-scroll-lock.ts](src/components/body-scroll-lock.ts) | yes |
| [`useDismissable`](#usedismissable) | Close a popover on an outside press or Escape (hook) | [src/components/use-dismissable.ts](src/components/use-dismissable.ts) | yes |
| [`useCurrentPosition`](#usecurrentposition) | Read the device's GPS coordinates (hook) | [src/components/use-current-position.ts](src/components/use-current-position.ts) | yes |
| [`useGameSounds`](#usegamesounds) | Synthesized game sound effects — Web Audio tones, no files (hook) | [src/components/use-game-sounds.ts](src/components/use-game-sounds.ts) | yes |
| [`AppVersionWatch`](#appversionwatch) | Prompts a stale installed PWA to reload after a deploy — mount in the layout | [src/components/app-version-watch.tsx](src/components/app-version-watch.tsx) | yes |
| [`AudioSpectrum`](#audiospectrum) | **Audio visualizer** — frequency bars or a waveform, driven by an analyser | [src/components/audio-spectrum.tsx](src/components/audio-spectrum.tsx) | yes |
| [`UtcTime`](#utctime) | **A stored UTC timestamp plus the reader's local time** — `2026-08-16 14:48:00 UTC (10:48 AM EDT)` | [src/components/utc-time.tsx](src/components/utc-time.tsx) | yes |
| [`TintPicker`](#tintpicker) | **Pick a record colour** — Default plus the six shared tint swatches (Clips cards, Journal categories) | [src/components/tint-picker.tsx](src/components/tint-picker.tsx) | yes |
| [`DrawingPad`](#drawingpad) | **Draw with a finger or mouse** and get back the PNG *and* the strokes, so it can be reopened | [src/components/drawing-pad.tsx](src/components/drawing-pad.tsx) | yes |

Small helpers that are not full components: [see below](#unregistered-helpers).

---

## DrawingPad

A white sheet to draw on — finger, pen or mouse — with a colour row, sizes, eraser,
Undo and Clear. Hands back both the rendered PNG and the strokes, so a caller can
store the picture and reopen it later for editing. Presentation only: the palette,
the sizes and what a valid drawing is are the caller's (Clips:
`src/lib/clips/drawing.ts`).

- **Source:** [src/components/drawing-pad.tsx](src/components/drawing-pad.tsx)
- **Import:** `import { DrawingPad } from "@/components/drawing-pad";`
- **Client component:** yes (canvas + pointer events)
- **Used by:** Clips editor ([clips-editor.tsx](<src/app/(protected)/modules/[slug]/clips-editor.tsx>)).
  Pictionary still has its own board; moving it here is a follow-up.

| Prop | Type | Notes |
|------|------|-------|
| `inks` | `{ key, color, label }[]` | Literal colours — the drawing is content, baked into a PNG, not chrome. `key` is what each stroke stores. |
| `sizes` | `readonly number[]` | Pen widths in backing-store px, thinnest first. The eraser uses them too. |
| `paperColor` | `string` | The sheet. The eraser paints it. |
| `width` / `height` | `number` | Backing store. The CSS box scales to fit, keeping the ratio, capped against `vh`. |
| `initialStrokes?` | `DrawingPadStroke[]` | To reopen a drawing. Key the pad by drawing id so a different one remounts. |
| `onSave` | `({ strokes, pngBase64 }) => void` | `pngBase64` has no `data:` prefix. |
| `onCancel?`, `saving?`, `error?`, `className?` | | |

Narrow: the sheet is full width with `touch-none`, so a drag draws rather than
scrolls; the toolbar wraps.

## AudioSpectrum

A canvas that draws whatever an audio analyser is currently reading — frequency bars,
narrow flame-coloured bars, a waveform, a radial spectrum, or an orbiting particle
field. Presentation only: it is handed a function
that fills a byte buffer and it paints, so it knows nothing about tracks, cannot start
or stop audio, and holds no preference of its own.

- **Source:** [src/components/audio-spectrum.tsx](src/components/audio-spectrum.tsx)
- **Import:** `import { AudioSpectrum } from "@/components/audio-spectrum";`
- **Client component:** yes (canvas + `requestAnimationFrame`)

| Prop | Type | Notes |
|------|------|-------|
| `readSpectrum` | `(into: Uint8Array, kind: "frequency" \| "waveform") => boolean` | Fills the buffer with the current reading; `false` when there is nothing to read. `MusicPlayerProvider` supplies this. |
| `spectrumSize` | `number` | How many bytes `readSpectrum` fills. **`0` renders nothing** — that is the "no analyser" signal. |
| `mode?` | `"bars" \| "fire" \| "wave" \| "circular" \| "galaxy"` | Default `"bars"`. Controlled by the caller; the component stores no mode. `circular` and `galaxy` are **fullscreen-only** — see below. |
| `isPlaying` | `boolean` | Pauses the frame loop. A paused visualizer costs nothing rather than drawing silence. |
| `fill?` | `boolean` | Default `false` (a fixed-height strip). `true` fills the container — for [`FullscreenStage`](#fullscreenstage). |
| `className?` | `string` | Merged last. Position it if you must; don't re-add padding or a background. |

```tsx
<AudioSpectrum
  readSpectrum={player.readSpectrum}
  spectrumSize={player.spectrumSize}
  mode={visualizerMode}
  isPlaying={isPlaying}
/>
```

**Used by:** the Music Library player screen
[music-player-view.tsx](src/app/(protected)/modules/[slug]/music-player-view.tsx), under
the cover art. The mode is picked from a dropdown in the **Visual** tab of the panel
below it — a tab rather than a control overlaid on the canvas, which at a narrow width
would cover the thing it configures.

**Notes:** the frame loop never calls `setState` — a visualizer updates sixty times a
second, and routing that through React would re-render the whole player screen to
animate a decoration. The buffer is allocated once per mount, and the brass colors are
read from the theme tokens once (`:root` is a single fixed theme, so per-frame reads
would be pure waste). Bucketing lives in
[src/lib/music/spectrum.ts](src/lib/music/spectrum.ts) where it is tested — bars are
grouped **logarithmically**, because equal FFT buckets put nearly all of the audible
music in the first two bars.

**`bars` vs `fire`** are the same buckets and the same draw call, differing only in
geometry and palette: `BAR_STYLES` in
[spectrum.ts](src/lib/music/spectrum.ts) gives each a bar count and the fraction of its
slot a bar fills (wide with a hairline gap reads as a chart, narrow with a wide gap
reads as flame). `fire` draws in the `--flame-*` tokens rather than brass — the one
place in the app deliberately meant to look like a different material. Adding a fourth
bar style is a row in that record, not a branch in the draw function.

**`circular` and `galaxy` only render fullscreen.** Both need height as much as width,
and the inline strip is 64px (40px on a phone) — squashed into that, a circle is an
ellipse and a galaxy is a smear. Callers ask
[`inlineModeFor()`](src/lib/music/spectrum.ts) what the strip should draw; it
substitutes `bars` for a fullscreen-only mode rather than blanking, because a strip
that empties itself reads as a bug. `FULLSCREEN_ONLY_MODES` is the list, so adding a
sixth mode does not mean hunting for the branch that hides it.

**Galaxy's motion is in the lib too** — `galaxyParticles()` builds a deterministic
field (seeded, not `Math.random()`, so it neither reshuffles per mount nor resists
testing) and `galaxyPosition()` places a particle at a moment. Bass expands the ring,
treble lifts its brightness, both via `energyBand()`. The canvas allocates the field
once per mount and only paints.

**Reduced motion:** decorative, so it **stops entirely** — `design.md`'s first case.
"Something is playing" is already said by the transport and the scrubber. The canvas
clears rather than freezing on a last frame, and the media query is watched live so
flipping the OS setting takes effect without a reload.

**Narrow:** `h-16`, restyled to `h-10` below 1024px with a `max-lg:` variant.

---

## Button

Button with a hard offset shadow that collapses on press, reading as a physical 3D
switch. **Every** clickable action uses this — do not hand-roll a `<button className=...>`.

- **Source:** [src/components/button.tsx](src/components/button.tsx)
- **Import:** `import { Button } from "@/components/button";`
- **Client component:** no (usable from a server component; it renders no hooks)

| Prop | Type | Notes |
|------|------|-------|
| `children` | `ReactNode` | Label/content. |
| `variant?` | `"primary" \| "secondary" \| "danger"` | Default `"primary"`. **A closed set of three** — there is no `ghost`, `outline`, `link` or `subtle`. A quiet button (a row action, a Cancel, a ✕) is `secondary`. |
| `size?` | `"sm" \| "md"` | Default `"md"`. Use `sm` inside grids/toolbars. |
| `href?` | `string` | When set, renders a `next/link` instead of a `<button>`. |
| `type?` | `"button" \| "submit"` | Default `"button"`. Ignored when `href` is set. |
| `onClick?` | `() => void` | |
| `disabled?` | `boolean` | |
| `title?` | `string` | Native tooltip. Use it when the label is an icon or glyph. |
| `ariaLabel?` | `string` | **Required when `children` is only an icon or glyph** — a screen reader has nothing else to read. |
| `ariaExpanded?` / `ariaControls?` | `boolean` / `string` | For a button that opens a panel: its state, and the `id` it controls. `ChartToolbar`'s gear uses both. |
| `ariaPressed?` | `boolean` | For a two-state toggle rather than an action — a label that carries the state ("Will save locked") otherwise reads to a screen reader as a button that performs it. The New Journal form's lock toggle uses it. Ignored with `href`. |
| `className?` | `string` | Merged last. |

```tsx
<Button onClick={handleSave}>Save</Button>
<Button size="sm" variant="secondary" onClick={() => setPanel(undefined)}>Close</Button>
<Button variant="danger" onClick={handleDelete}>Delete</Button>
<Button href="/admin">Administration</Button>
```

**Used by:** nearly every view — e.g. the home page
[src/app/(protected)/page.tsx](src/app/(protected)/page.tsx), the CSV Analysis view
[csv-analytics-view.tsx:787](src/app/(protected)/modules/[slug]/csv-analytics-view.tsx#L787).

**Notes:** `primary`/`secondary` take their fill and shadow from theme tokens; `danger`
stays a fixed semantic red across every color theme. Respects `prefers-reduced-motion`.

---

## DetailChip

**A tappable pill that stands for a group of fields on a compact form.** Empty, it shows the
group's name with a dashed edge; filled, it goes solid (`--brass-soft` on `--brass-dark`) and
shows a summary, with a `+N` for what the summary left out. Tapping raises `onClick` — the
caller decides what opens (the phone Journal entry form opens a `Modal size="sheet"`).

Pure presentation. The summary text comes from lib (`summarizeNames`, `summarizeWeather`,
`summarizeLocations`, `summarizeCount` in `src/lib/journal`), so what a field's value "says"
is decided once, not per chip.

| Prop | Type | Notes |
|---|---|---|
| `label` | `string` | The group's name. Shown when empty; always in the accessible name. |
| `summary?` | `string` | What the group holds. `""` (default) means empty. |
| `more?` | `number` | Items the summary left out; renders `+N` above zero. |
| `icon?` | `ReactNode` | A `SlotIcon` for the group's slot. Tinted `--brass` once filled. |
| `isInvalid?` | `boolean` | Red edge — a value inside needs fixing (an unparseable temperature). |
| `onClick` | `() => void` | Open the group's editor. |
| `disabled?` | `boolean` | While a save is in flight. |
| `className?` | `string` | Merged last. |

```tsx
<DetailChip label="Tags" summary="beach · winter" more={1}
  icon={<SlotIcon slot={CATEGORIES_TAGS_SLOT} className="h-4 w-4" />}
  onClick={() => setSheet("taxonomy")} />
```

**Responsive:** a compact control by intent — 36px tall, wraps with its siblings. Nothing
stops it rendering on full, but no full screen uses it.

**Call sites:** the phone Journal entry form,
[journal-entry-editor-compact.tsx](<src/app/(protected)/modules/[slug]/journal-entry-editor-compact.tsx>).

---

## CopyButton

**Copies a string to the clipboard and says so.** A `Button` that writes `text`, then
shows "Copied" for 1.5s and resets itself. Use this rather than a sixth hand-rolled
`navigator.clipboard` call.

- **Source:** [src/components/copy-button.tsx](src/components/copy-button.tsx)
- **Import:** `import { CopyButton } from "@/components/copy-button";`
- **Client component:** yes (it owns the copied/failed state and its timer)

| Prop | Type | Notes |
|------|------|-------|
| `text` | `string` | Exactly what lands on the clipboard. Copied byte for byte — never trimmed, never reformatted. |
| `label?` | `string` | Resting label. Default `"Copy"`. |
| `title?` | `string` | Native tooltip. **Set it wherever the button sits beside a truncated view of the text** — "Copy all 42 lines" tells a reader they get the whole thing, which "Copy" beside six visible lines does not. |
| `size?` | `"sm" \| "md"` | Default `"sm"` — it is usually a row action. |
| `variant?` | `"primary" \| "secondary"` | Default `"secondary"`. No `danger`: copying destroys nothing. |
| `disabled?` | `boolean` | |
| `className?` | `string` | Merged last. |

```tsx
<CopyButton text={snippet.code} title={`Copy all ${snippet.lineCount} lines`} />
```

**Used by:** the Code Library snippet card
[code-library-home-view.tsx](src/app/(protected)/modules/[slug]/code-library-home-view.tsx).

**Notes:** It **never fetches** — the caller must already hold the text. That is what
makes it reliable: the clipboard write happens inside the click with nothing awaited
first, and an `await` before the write can spend the browser's user-gesture window,
which is how a copy button comes to fail on Safari and nowhere else. If a caller only
has an id, fetch before rendering the button, not inside it.

A failed write (denied permission, insecure origin, no API) turns the label into
"Copy failed" for the same 1.5s rather than raising a dialog — the text is on screen
and selectable, which is the fallback either way, but silence reads as a broken button.

Five older hand-rolled copies predate this and are **not** migrated: the clip viewer,
the scratchpad, the AI-export view, the ticker consult dialog and the Admin code
tester. The clip viewer's is genuinely different — it writes both a `text/html` and a
`text/plain` flavour — so it is not simply a call site waiting to be converted.

---

## Toast

**Quick, non-blocking feedback.** `ToastProvider` (mounted once in the root layout) renders Sonner's `<Toaster />` in theme tokens, `bottom-right` on desktop and lifted above the section bar and music player (`--section-trigger-height`, `--music-player-height`). Fire toasts only through `src/components/toast-notify.ts`.

- **Client component:** yes. Server actions cannot toast — call the helpers in the client handler that awaited them.
- `notifyResult(result, "Exam deleted", "delete the exam")` — toasts an `{ ok, error?, message? }` action result (uses `result.message` when present) and returns whether it succeeded. Use a specific noun in the success text.
- `notifySuccess(text)`, `notifyWarning(text)` (partial success), `notifyError("save the exam", error?)` → "Failed to save the exam: …".
- Success lasts 3s; warnings and errors 5s.
- Add a toast **alongside** the existing inline error / `BusyOverlay`, never instead of it. Not for polling, refreshes, navigation or read-only calls.
- Not a `useServerAction` hook on purpose: call sites pass FormData, several args, or optimistic state, so a generic hook fit almost none.


## BusyOverlay

**The "please wait" screen.** A dim over the whole viewport with a spinner and a
message, shown while a write is in flight. Use it for any action that writes for long
enough that a changed button label isn't enough — a bulk edit, a merge, a batch fetch.

- **Source:** [src/components/busy-overlay.tsx](src/components/busy-overlay.tsx)
- **Import:** `import { BusyOverlay } from "@/components/busy-overlay";`
- **Client component:** yes

| Prop | Type | Default | Notes |
|------|------|---------|-------|
| `isBusy` | `boolean` | — | Renders nothing at all when false. |
| `message` | `string` | — | What is happening, e.g. `"Merging…"`. Short — it sits under a spinner. |
| `detail?` | `ReactNode` | — | A second line for the consequence rather than the action. Omit when there's nothing to add. |
| `progress?` | `"indeterminate" \| { value, max }` | — | A [`Progress3D`](#progress3d) under the message. Use `"indeterminate"` when awaiting a server action — it returns once, so nothing can count the work. Pass a fraction only when something genuinely measures it. |
| `tone?` | `"default" \| "subtle"` | `"default"` | `subtle` dims less, when a heavy scrim would jar for quick work. |
| `className?` | `string` | — | Merged last. |
| `children?` | `ReactNode` | — | Block content under `detail`, inside the card — `detail` is a `<p>` and cannot hold a grid. Widens the card to `max-w-lg`. Camera Roll Sorter puts its thumbnail gallery here. |

```tsx
<BusyOverlay
  isBusy={isBusy}
  message="Merging…"
  detail="Entries, saved filters and templates are being updated. Please wait."
/>
```

**Used by:**

- Journal → Meta Data → Categories & Tags
  ([journal-taxonomy-view.tsx](src/app/(protected)/modules/[slug]/journal-taxonomy-view.tsx)) —
  the Merge dialog, bulk Delete, and the icon autopopulate.
- Journal → Data Management → Review Data
  ([journal-review-view.tsx](src/app/(protected)/modules/[slug]/journal-review-view.tsx)) —
  the "Review multiple entries on same date" card, on all five of its long
  operations: the Log-only re-scan, the reload after an in-place edit, bulk
  Delete, Lock, saving a merged entry, and the merge's clean-up delete. Each sets
  its own `message`/`detail` pair first — "Reading every entry…" is the wrong
  second line for a delete, so one generic string was not enough.
  Saving the merged entry is the interesting one: that write lives inside
  [`JournalEntryEditor`](src/app/(protected)/modules/[slug]/journal-entry-editor.tsx),
  which owns its own busy flag and only *reports* it out through the optional
  `onSavingChange` prop. The New Entry screen leaves that prop off and is
  unaffected — it's a page, not a dialog, so its Save button label is signal enough.
- Journal → Entries, every tab (Unlocked, Substantial, All Entries, Log and Search Results)
  ([journal-entries-view.tsx](<src/app/(protected)/modules/[slug]/journal-entries-view.tsx>)) —
  the selection **Encrypt**, which is the slowest write on that screen (one scrypt
  derivation per entry) and the one that must not be interrupted partway. It is
  gated on `isBulkBusy && confirmEncrypt !== undefined` rather than on `isBulkBusy`
  alone, so the quick selection actions beside it — Lock, Unlock, Delete — don't
  dim the whole page for work that is over before the scrim renders.
- Journal → Topics
  ([journal-topics-view.tsx](<src/app/(protected)/modules/[slug]/journal-topics-view.tsx>)) —
  the topic lookup, and the one call site here that covers a **read rather than a
  write**. Pressing Show topic is a `router.push` to a server-rendered route that
  matches the term against every entry, so the page sits unchanged for the whole
  wait and reads as a click that didn't land. [`NavPending`](#navpending) cannot
  help: `useLinkStatus` only works inside a `<Link>`. The flag is a
  `useTransition` wrapped around the push, which stays pending until the new
  screen is ready. `tone="subtle"` because most lookups return quickly, and
  `progress="indeterminate"` because a server render returns once and nothing can
  count it. The picker chips and the Related links are real `<Link>`s whose
  `onNavigate` routes the plain click through the same transition — so they keep
  their hrefs for middle-click and "copy link", and still show the overlay.
- Investments → Heat Map
  ([stock-heatmap-view.tsx](<src/app/(protected)/modules/[slug]/stock-heatmap-view.tsx>)) —
  a second **read**: one provider call per ticker, which takes seconds. Shown on first
  open of each granularity and on Refresh; `progress="indeterminate"` because the action
  returns once.
- Music → Scan Music
  ([music-scan-view.tsx](<src/app/(protected)/modules/[slug]/music-scan-view.tsx>)) —
  the **start handoff only**, and the clearest example of where this component stops.
  It is gated on `isStarting` (the `useTransition` around `startScanAction`, which
  writes the run row and returns), *not* on `isRunning`. A scan takes minutes to tens
  of minutes on the NAS, and the Progress panel in the next column — percent, current
  file, polled from `mus_scan_runs` — is the whole reason that table exists. Holding a
  `fixed inset-0` scrim up for the run would hide the one thing worth watching, block
  the app while the work proceeds on the server anyway, and re-raise itself on every
  refresh mid-scan. So the overlay covers the ambiguous second before the run row
  exists and then hands over. No `onCancel`, because nothing on this page can stop a
  scan once the action has returned.

**Render it as a sibling of a `Modal`, not a child.** It is `z-[60]` where `Modal` is
`z-50`, so the dialog dims along with the rest of the page — otherwise the thing the
reader is being told to wait on is the brightest thing on screen. An equal z-index would
not do it: ties fall back to DOM order.

**The scrim is `bg-ink/60`, not paper.** Dimming means darkening; a paper-based scrim
would *brighten* the page on a light theme. The message then sits on its own raised
`bg-paper` card, because plain text on a dimmed page reads as part of the scrim rather
than as the thing to look at.

**It does not trap focus or block navigation**, and deliberately so — `Modal`'s own
`isBusy` already blocks Escape, the backdrop and the close button, so pass that too when
the work must not be abandoned. This component covers the screen, swallows stray clicks,
and says what is happening. A real navigation guard (intercepting `next/link` clicks and
`beforeunload`) was built and then dropped: `beforeunload` can only raise the browser's
own unworded dialog, and dimming turned out to cover the realistic case.
---

## CullControls

**The photo-culling controls.** A `Cull` button, a keep-best-N box, the counts the cull
produced, and a toggle that dims or undims what was set aside. Pure presentation — it
holds no cull state and performs no cull; the view owns the request and the verdicts.

- **Source:** [src/components/cull-controls.tsx](src/components/cull-controls.tsx)
- **Import:** `import { CullControls } from "@/components/cull-controls";`
- **Client component:** yes

| Prop | Type | Default | Notes |
|------|------|---------|-------|
| `total` | `number` | — | How many photographs are on offer. Disables the button at 0. |
| `isCulling` | `boolean` | — | Replaces the controls with a progress line. |
| `keeperCount?` | `number` | — | How many survived. `undefined` before the first cull, which is what switches the label to "Cull". |
| `requested?` / `examined?` | `number` | — | Asked about vs. actually scored; they differ only after truncation. |
| `wasTruncated?` | `boolean` | `false` | Set exceeded the ceiling; draws the "first N of M" line. |
| `unreadableCount?` | `number` | `0` | Files that could not be decoded. |
| `isShowingCull` | `boolean` | — | Whether the grid is dimming right now. |
| `error?` | `string` | — | A failed cull, shown in place. |
| `keepCount?` | `number` | — | The best-N limit. `undefined` means duplicates-only. |
| `onKeepCountChange` | `(n?: number) => void` | — | A blank box reports `undefined`. |
| `onCull` / `onToggleCullView` | `() => void` | — | |
| `className?` | `string` | — | Merged last. |

**Used by:** the three Picture Gallery sections that hold a set of photographs —
[gallery-magic-view.tsx](src/app/(protected)/modules/[slug]/gallery-magic-view.tsx),
[gallery-albums-view.tsx](src/app/(protected)/modules/[slug]/gallery-albums-view.tsx)
and
[gallery-fav-photos-list.tsx](src/app/(protected)/modules/[slug]/gallery-fav-photos-list.tsx).
All three pair it with a [`BusyOverlay`](#busyoverlay), because culling is the slowest
thing those screens do.

**Notes worth knowing before reusing it:**

- **The dimming is NOT in here.** Each grid has its own markup, so each view applies
  `opacity-40 grayscale` itself from the verdict map. Only the controls and the wording
  are shared — that is what keeps three copies of "12 images · 5 keepers" from drifting.
- **It is not used by the journal's photo dialog**, which renders its own inline version
  in [photo-of-the-day.tsx](src/components/photo-of-the-day.tsx). That dialog is a
  `Modal` with several folders open at once, each culling independently, so its controls
  belong per folder row rather than once per screen. **The two are deliberately
  different shapes — don't "fix" the inconsistency.**
- **Keep-best-N is off by default.** Culling always groups duplicates; discarding on a
  score threshold nobody chose is hard to trust, so a blank box means duplicates-only.
- **Favorites dims the thumbnail cell, not the row.** `DataGrid` has no row-class hook
  and it has 62 call sites — widening it for one screen was not worth it.


---

## DataGrid

**This is the "result grid."** The generic table for any list of records: search,
per-column filters with comparison operators, sortable sticky headers,
show/hide/reorder/resize columns, a row-density control, per-column footer totals,
optional row selection with bulk actions, a single-record modal, pagination, CSV export,
and an optional "Show SQL" re-run dialog. Do not build another table.

- **Source:** [src/components/data-grid.tsx](src/components/data-grid.tsx)
- **Import:** `import { DataGrid, type DataGridColumn } from "@/components/data-grid";`
  (also exports `type CellValue`, `type PageSize`, `type Density`, `type AggregateKind`)
- **Client component:** yes — the caller must be `"use client"` (or render it from one).
- **Mechanics live in the lib:** sorting/searching/filtering/paging/CSV are pure functions
  in [src/lib/shared/table.ts](src/lib/shared/table.ts) (unit-tested). The component holds
  only view state. Fix table *behaviour* in the lib, not here.

### Column shape — `DataGridColumn<T>`

| Field | Type | Notes |
|-------|------|-------|
| `key` | `string` | Unique; React key + sort identity. |
| `header` | `string` | |
| `render` | `(row: T) => ReactNode` | **Required**, on every column without exception — including a plain number or an actions column with no data of its own. There is no "just show `value`" fallback: a column that omits it fails to compile. |
| `value?` | `(row: T) => CellValue` | **The important one.** Raw primitive used for sort, search, filter, CSV export and the footer total. A column participates in those *only* when this is supplied. |
| `searchValue?` | `(row: T) => string` | Extra text this column feeds to the **search box only** — never to sort, filter, CSV or totals. For a cell that renders more than `value` carries, such as a title with a description beneath it: without it the search can't find a word the user is looking straight at. Keep the subtitle out of `value`, or the column sorts and exports as `"title description"`. |
| `sortable?` | `boolean` | Set `false` to keep `value` but disable sorting. |
| `hint?` | `string` | What the column *means* — a unit, a sign convention, where the value comes from. Renders as a [`PopUpHint`](#popuphint) dot beside the column name on the wide header and in both compact layouts (hover shows it; tap on a phone; a long one gets "More…"); the record modal prints it inline instead. For meaning, not formatting: *"a charge is positive, a refund negative"* earns one; *"currency"* does not. |
| `className?` | `string` | Applied to both header and body cells. |
| `aggregate?` | `"sum" \| "avg" \| "min" \| "max" \| "count"` | Show a rollup in the table footer. Requires `value`. |
| `formatAggregate?` | `(result: number) => ReactNode` | Formats that total, e.g. `(cents) => formatCents(cents)`. Defaults to `toLocaleString()`. |
| `minWidth?` | `number` | Resize floor in pixels. Default `64`. |
| `excludeFromRecordView?` | `boolean` | Keep this column out of the record modal. **Set it on action columns** — a row's Edit/Delete buttons don't belong in a read-out of the record. |
| `renderRecord?` | `(row: T) => ReactNode` | Draw this column differently *in the record modal*, instead of `render`. For the column that carries real content **and** a control — a title cell with a `RowActionBar` docked in its corner. Excluding it would lose the title; rendering it as-is would put Edit and Delete in a read-out. Unset means the modal uses `render`. |
| `compact?` | `"title" \| "trailing" \| "meta" \| "group" \| "detail" \| "hidden" \| "leading" \| "preview"` | The column's slot in the phone **list** layout (`compactLayout="list"`). Ignored everywhere else. See [`CompactDataGrid`](#compactdatagrid). |
| `compactOnly?` | `boolean` | Draw the column **only** in the phone list layout. The table, the other compact layouts, CSV export and the record modal never see it. |
| `renderCompact?` | `(row: T) => ReactNode` | What the column draws on that layout's summary row, instead of `render`. The expansion still uses `render`. Ignored everywhere else. |

### Grid props — `DataGridProps<T>`

| Prop | Type | Default | Notes |
|------|------|---------|-------|
| `columns` | `DataGridColumn<T>[]` | — | |
| `rows` | `T[]` | — | Already-fetched data. The grid never fetches. |
| `getRowKey` | `(row: T) => string \| number` | — | Stable row identity (React key + selection). |
| `getRowGroupKey?` | `(row: T) => string \| number` | — | Bands the zebra stripe by group instead of by row: consecutive rows sharing this key share a shade, the next run takes the other. Applies to the table and the compact cards. Follows on-screen order, so a sort that scatters a group falls back to per-row striping; a group split across a page boundary restarts. |
| `stripeClassName?` | `string` | `bg-paper-raised` (table) / 94% `--ink` mix (cards) | Background of striped (odd) rows. Pass a token-based utility, not a literal color. Mainly for a grid that bands by group, where the stripe marks a block and wants more contrast — Journal → Review Data uses an 88% mix. |
| `emptyMessage?` | `string` | `"No rows to show."` | |
| `defaultPageSize?` | `number \| "ALL"` | `100` | Paging appears once rows exceed it. |
| `enableExport?` | `boolean` | `true` | "Export CSV" shows only if some column has `value`. |
| `exportFileName?` | `string` | `"export"` | Without extension. |
| `showStatusBar?` | `boolean` | `true` | The footer bar: record count (as a `bg-brass-soft` badge), per-page, paging, Export CSV, Show SQL. `false` for a bare grid. **Forwarded to the compact cards layout**, which shows the bar with the count badge only — see [`DataGridCompact`](#datagridcompact). |
| `showToolbar?` | `boolean` | `true` | The whole controls row at once — search, Filters, Columns, Rows (and on a phone, Sort by). `false` for a dashboard card where the row is pure chrome. |
| `enableSearch?` | `boolean` | `true` | |
| `enableColumnFilters?` | `boolean` | `true` | Per-column filter row, hidden until opened. |
| `enableColumnPicker?` | `boolean` | `true` | Show/hide/reorder panel. |
| `enableColumnResize?` | `boolean` | `true` | Drag a header's right edge; double-click it to restore auto width. |
| `enableDensity?` | `boolean` | `true` | Compact/normal/comfortable row-height control. |
| `defaultDensity?` | `Density` | `"normal"` | |
| `stickyHeader?` | `boolean` | `true` | |
| `maxHeight?` | `string` | `"70vh"` | Pass `""` to remove the cap. |
| `enableSelection?` | `boolean` | `false` | Adds a checkbox column **and a "Select" toggle** in the toolbar. Forwarded to the compact layout, so bulk actions survive below 1024px. |
| `renderSelectionActions?` | `(selectedRows: T[], clearSelection: () => void) => ReactNode` | — | Bulk actions in the toolbar. Select-all covers the whole filtered set. |
| `enableRecordView?` | `boolean` | `true` | Per-row button opening the whole record in a `Modal`. |
| `recordViewTitle?` | `(row: T) => string` | `"Record"` | Heading for that modal. |
| `storageKey?` | `string` | — | Persists the view (order, hidden, widths, density, sort, page size) to `localStorage`. **Not** search/filters. |
| `onRowClick?` | `(row: T) => void` | — | Makes rows clickable/keyboard-focusable for "open this record". |
| `compactLayout?` | `"cards" \| "record" \| "list"` | `"cards"` | Which layout renders below 1024px: [`DataGridCompact`](#datagridcompact), [`DataGridCompact2`](#datagridcompact2) or [`CompactDataGrid`](#compactdatagrid). Desktop is unaffected. |
| `sql?` | `string` | — | With `onRunSql`, adds a "Show SQL" button. |
| `onRunSql?` | `(sql: string) => void \| Promise<void>` | — | Called with the edited query; **the caller runs it** and passes fresh `rows` back. |

```tsx
"use client";
import { DataGrid, type DataGridColumn } from "@/components/data-grid";

const columns: DataGridColumn<Quote>[] = [
  { key: "text", header: "Quote", render: (row) => row.text, value: (row) => row.text },
  { key: "author", header: "Author", render: (row) => row.author, value: (row) => row.author },
  {
    key: "actions",
    header: "Actions",
    render: (row) => (
      <Button size="sm" variant="secondary" onClick={() => setEditing(row)}>Edit</Button>
    ),
  },
];

<DataGrid
  columns={columns}
  rows={quotes}
  getRowKey={(row) => row.id}
  emptyMessage="No quotes yet."
  exportFileName="daily-quotes"
/>;
```

Row-click navigation:

```tsx
<DataGrid
  columns={columns}
  rows={entries}
  getRowKey={(entry) => entry.id}
  onRowClick={(entry) => router.push(`/modules/journal/entries/${entry.id}`)}
/>
```

**Used by:**
- Daily Quote admin — [daily-quote/view.tsx:209](src/app/(protected)/admin/daily-quote/view.tsx#L209) *(simplest example, start here)*
- MyJournal — [journal-view.tsx:220](src/app/(protected)/modules/[slug]/journal-view.tsx#L220) *(row click + "Show SQL" re-run)*
- User Management — [user-management/view.tsx](src/app/(protected)/admin/user-management/view.tsx) *(cells rendering `Avatar`)*
- Expense transactions — [expense-transactions-view.tsx](src/app/(protected)/modules/[slug]/expense-transactions-view.tsx) *(row selection + bulk edit/delete)*
- Investments simulation — [stock-simulation-view.tsx](src/app/(protected)/modules/[slug]/stock-simulation-view.tsx) *(a fixed ten-row table: `showToolbar={false}` with `defaultPageSize="ALL"`, keeping sort and the status bar's CSV export)*
- CSV Analysis — [csv-analytics-view.tsx](src/app/(protected)/modules/[slug]/csv-analytics-view.tsx) *(row selection + bulk edit over an **arbitrary** schema: the dialog's fields are the dataset's own columns, so the grid is keyed by the table's real SQLite `rowid` rather than by row position)*
- MyJournal Calendar Import — [journal-calendar-import-view.tsx](src/app/(protected)/modules/[slug]/journal-calendar-import-view.tsx) *(selection as a **pick-what-to-import** list: the ticked rows are the import's input, and rows the plan marked unimportable are filtered out of the action rather than disabled)*
- MyJournal Entries — [journal-entries-view.tsx](src/app/(protected)/modules/[slug]/journal-entries-view.tsx) *(**all four tabs** — Unlocked, Substantial, All Entries and Log — are one `EntriesTab` rendered four times, differing only in a `lockScope`, a `bodyScope` and a `logScope`. Substantial is bodies over the Preferences threshold (`substantial_min_words`, default ten words — shared with the home Random Journal card) and Log is the Log category, both decided in SQL ([body-length.ts](src/lib/journal/body-length.ts), [journal.ts](src/lib/journal/journal.ts)), never client-side. Each tab needs its own `key` or React reuses one instance and they all show the first-mounted tab's rows. **One column set, one grid `storageKey`, one record-view eye and one row click** (to `/modules/journal/entries/[id]`, the only place an entry can be edited) across all of them — that uniformity is the point, so don't give a tab its own columns or its own action bar; add a scope. Row selection + bulk edit/overwrite/lock/unlock/encrypt/merge/delete — Lock and Unlock confirm through [`BulkConfirm`](#bulkconfirm), as Delete does; **Encrypt** goes through [`EncryptionPrompt`](#encryptionprompt) in `encrypt` mode with a `count`, behind a [`BusyOverlay`](#busyoverlay). The bulk edit is [journal-entries-bulk-edit.tsx](src/app/(protected)/modules/[slug]/journal-entries-bulk-edit.tsx); unlike Expense’s single-valued fields it offers **Add / Remove / Replace** per field, because an entry holds several categories and tags. **Bulk overwrite** is a second dialog, [journal-entries-bulk-overwrite.tsx](src/app/(protected)/modules/[slug]/journal-entries-bulk-overwrite.tsx) — the same fields and the same action with every mode pinned to `replace`, so overwriting is the premise rather than one of three modes; a ticked field left empty clears that field and is the one path there that confirms, through [`BulkConfirm`](#bulkconfirm))*
- MyJournal Entries, every tab — *("Show SQL" showing the **real** statement the
  rows came from, not a hand-written equivalent: `findEntries` and the dialog both read
  [entries-sql.ts](src/lib/journal/entries-sql.ts), so they cannot drift. Admin-only, and
  the server withholds the text entirely from everyone else. A re-run's arbitrary columns
  replace the grid behind a "Back to entries" button, as on the Journal home screen)*
- SQL Explorer, Investments (accounts / positions / watchlist / analytics / next-day actions)

**Filter operators.** A column filter box is a substring match by default, and also
understands `>100`, `>=100`, `<50`, `<=50`, `!=new`, `=new` (exact) and `100..200` /
`2026-07-01..2026-07-31` ranges (inclusive, and open-ended as `100..` or `..100`). Bounds
compare numerically when both sides look numeric and as text otherwise, which is what
makes the operators work on ISO dates for free. A half-typed operator (`>` alone) matches
everything rather than blanking the grid. The parsing is
[`parseFilterExpression`](src/lib/shared/table.ts) — extend it there, with tests, not here.

**Footer totals.** Set `aggregate` on a column to get a `<tfoot>` rollup, computed over the
filtered set across **all pages** (the same scope Export CSV uses), not just the page on
screen. `aggregate` skips nulls rather than treating them as zero, and ignores values that
aren't numeric, so one stray `"n/a"` can't turn a total into `NaN`.

**Resizing.** Fixed table layout is applied **only once a grid has stored widths**, so a
grid nobody has dragged still auto-sizes to its content exactly as before. The first drag
measures every column's current width and pins them all, so pinning one column doesn't
re-flow the rest. "Reset" in the Columns panel clears widths, order and hidden together.

**Notes:** headers sit in a raised `bg-brass-soft` bar and are click-to-sort
(asc → desc → none) for columns with `value`; rows alternate `bg-paper`/`bg-paper-raised`.
The footer is a raised status bar: record count as a `bg-brass-soft` badge carrying the
number (or the `1–100 of 1,234` range when paginated) with the noun beside it in `muted`,
noting "filtered from N"; page-size
selector (10…1000/ALL, plus whatever `defaultPageSize` is set to), and prev/next. Export
reflects the current filter + sort across all pages. Selection is **pruned to the filtered
set** — changing the search or a filter drops ticks for rows that no longer match, so
"12 selected" always equals what a bulk action will touch. For `enableSelection`, copy the
Expense transactions grid
([expense-transactions-view.tsx](src/app/(protected)/modules/[slug]/expense-transactions-view.tsx)):
`renderSelectionActions` gets the selected rows plus a `clearSelection` callback — keep
hold of that callback if the action opens a dialog, and call it once the write lands so
the ticks don't outlive the rows they referred to.

**The "Select" toggle makes the whole row a hit target.** It appears whenever
`enableSelection` is set — no call-site change, no opt-out prop — in the toolbar when
there is one, and in the standalone selection strip when `showToolbar={false}` means
there isn't (Admin → Security → Visits is the grid that shape exists for). It carries a
[`Comments`](#comments) mark beside it carrying the explanation below in the user's own
words ([data-grid-select-help.tsx](src/components/data-grid-select-help.tsx), a leaf
module so both layouts can show the same copy without turning the grids' types-only
import cycle into a runtime one). While it's on,
a click anywhere on a row that isn't an interactive control ticks that row's checkbox,
which is what ticking twenty rows should cost instead of twenty trips to a 13px box at
the left edge. Clicking it again restores normal rows **and keeps the ticks** — collect a
selection, switch back, read the table with it still held.

Three things about it are deliberate:

- **It suspends `onRowClick` while on.** Seven grids pass both, and on those a row click
  opens the record. Rather than hide the toggle there, the mode wins for as long as it's
  on; the row-opening click comes back when it's off. Row buttons (Edit, Delete, Create
  Rule), links and form controls keep working either way — `isInteractiveTarget` walks up
  from the click target to the row, because the click usually lands on a `<span>` or an
  `<svg>` *inside* the button rather than the button itself.
- **Clearing the selection turns it off**, including via the `clearSelection` a caller's
  bulk action is handed. The mode exists to collect a set; once that set is gone, leaving
  it on would quietly keep swallowing row clicks.
- **It is not persisted.** The grid saves column layout and density to localStorage; this
  is a transient mode like the open filter row, and a grid that silently ate row clicks
  after a reload would read as broken.

The compact layout carries the same toggle in its selection bar, where tapping a card
body ticks it — the aiming problem is worse on a touch screen, since the checkbox there
is a 16px box in a card corner.

**Selection needs real row identity, and `getRowKey` is where that bites.** A grid over
rows the caller *owns* (a transaction, a user) has an `id` to hand back. A grid over
anonymous rows — CSV Analysis reads its tables as bare `(string | number | null)[]`
arrays — has only array position, and position is not identity: it changes with sort
order and doesn't survive a re-read, so a bulk action keyed on it can write the wrong
rows. CSV Analysis therefore carries the table's SQLite `rowid` alongside the values
(`CsvEntryData.rowIds`) and keys the grid by that. If a new grid can't answer "what
names this row in the database", it isn't ready for `enableSelection` yet.

**Selection is internal, which decides some call sites against this grid.** There is no
controlled-selection prop: `selectedKeys` lives in `DataGrid` and the only way out is the
`clearSelection` callback `renderSelectionActions` is handed. A screen that needs to tick
rows *programmatically* — "find the unused ones and select them for me" — therefore can't
use it as-is. Journal → Meta Data's Categories & Tags lists
([journal-taxonomy-view.tsx](src/app/(protected)/modules/[slug]/journal-taxonomy-view.tsx))
are the worked example: they keep a plain `<ul>` with their own checkbox column so the
"Clean up" button can set the selection, and because those rows are one line each and want
to stay that way. Their bulk actions are Merge and Delete; Merge opens a `Modal` rather
than a `confirm` because it needs a name typed in. Copy that shape rather than adding a controlled-selection prop here for
one caller — but do copy its *rules*, below.

**If you hand-roll selection, copy two rules from here.** Key it by real row identity, not
position (above), and derive every on-screen count *and* the action's input from the
filtered selection, so "3 selected" can never disagree with what the action touches.

**Below 1024px it isn't a table.** `DataGrid` is a thin dispatcher: it reads
`useIsCompact()` and renders either the full table or [`DataGridCompact`](#datagridcompact).
Call sites are unchanged and don't choose.

---

## DataGridCompact

**`DataGrid`'s compact form — one card per row.** You do not call this; `DataGrid`
delegates to it below 1024px, so every grid in the app gets it for free.

- **Source:** [src/components/data-grid-compact.tsx](src/components/data-grid-compact.tsx)
- **Client component:** yes

Not a narrower table — a different shape. The Positions grid is **1498px wide**; on a
390px phone that is four screens of horizontal dragging to read one row, and restyling
can't fix it, because a table's premise is that columns line up across rows and there is
room for them to. A card drops that premise: the first column becomes the heading (the
thing that identifies the record) and the rest become label/value pairs.

**It implements a deliberate subset** — search, sort, row click, selection and the footer
status bar. Column reorder/resize, per-column filters, CSV export and density stay on the
full layout: they need a pointer and a wide screen, and cramming them in would recreate
the problem.

**The status bar** is the same raised bar and the same `bg-brass-soft` count badge as the
full grid's footer, so the number reads identically on both layouts. It honours
`showStatusBar`, forwarded from `DataGrid`, and is hidden when there are no rows (the
empty-state panel already says so). The badge shows the total on its own once the whole
stack is rendered, and `50 of 1,234` while the "Show more" cap is still in effect — how
far down the stack you are is the one fact the cards themselves can't show. It
deliberately has **no per-page selector and no prev/next**: those answer "which slice am I
looking at" and this layout has no slices, just a growing stack behind one "Show more"
button. Don't add them.

**Selection is in the subset, and wasn't at first.** `enableSelection` and
`renderSelectionActions` were originally not forwarded here, so a grid with bulk actions
showed the list and no way to act on it below 1024px — which is how the My Favorite
Photos screen shipped its Download and Remove buttons to desktop only. A bulk action is
not a wide-screen luxury. The compact form renders a checkbox in each card's top-right
and pins the caller's action bar above the cards, with a "Select all" that is always
visible: on a phone it is the only alternative to tapping fifty cards.

The checkbox is a **sibling of the card, not a child**. A clickable card is a `<button>`,
and an `<input>` inside a button is invalid HTML that browsers resolve by swallowing the
input's clicks — the checkbox would render and refuse to tick.

**Reading long values.** Each field is its own row inside the card, name left and value
right on a `minmax(0,2fr) minmax(0,3fr)` split, with `overflow-wrap: anywhere` on both
sides and the value clamped to two lines. This replaced a `grid-cols-2` that put two
*fields* side by side with each value `truncate`d: on a 390px phone that gave every value
~170px, so titles and place names were ellipsized to nothing while the field beside them
sat half empty. Values are now clipped only past two lines, and the record modal has the
full text.

**Grid lines and striping.** A hairline above each field plus a vertical seam between the
name and value columns, so the pairs read as a grid. The seam is a right border on the
`dt`, not a gap with a background, so it spans the full height when either side wraps
taller — which is also why the columns use padding rather than `gap-x`. Cards alternate
with a shifted surface, the card-stack equivalent of zebra rows: odd cards mix
`--paper-raised` 94% toward `--ink`. That is the *default* — `DataGrid`'s
`stripeClassName` overrides it, which a grid banding by group wants because its stripe
marks a block several cards deep rather than separating one card from the next.

**Exactly one background utility lands on a card.** The stripe *replaces*
`bg-paper-raised`; it does not sit after it. This shipped broken for a while and the
striping was invisible on every cards-layout grid: the card emitted both classes and
relied on "the stripe comes later in the class list, so it wins", which is not how the
cascade works — it reads the order the rules were *generated* into the stylesheet, and
Tailwind makes no promise that an arbitrary `bg-[color-mix(…)]` sorts after a named
`bg-paper-raised`. The full grid never had the bug because its row has always picked one
or the other (`? stripeClassName : "bg-paper"`). Keep that shape. This is the
`style-hooks-not-layout-classes` trap in a different costume: two utilities fighting over
one property.

**Mixed toward `--ink`, not toward black.** A translucent black wash was the first
attempt and is invisible on the dark themes, which is most of them — 6% black on
`#1A1F26` lands on `#191D24`, roughly one point per channel. `--ink` is the theme's
contrasting tone, so mixing toward it lightens a dark card and darkens a light one:
one rule, correct on both polarities, no per-theme values.

**Two things worth knowing if you touch it:**
- It renders **50 cards at a time** with a "Show more" button. The full grid paginates;
  without a cap a few thousand expense rows would become a few thousand cards, freezing
  exactly the hardware least able to absorb it.
- `DataGrid` dispatches to it as a **sibling component, not an early return**. The full
  implementation calls fifteen-odd hooks, and returning before them would change the hook
  count when the viewport flips — which it does, once, when the width corrector overrules
  the User-Agent guess.

---

## DataGridCompact2

**`DataGrid`'s other compact form — one record per tab.** You do not call this either;
`DataGrid` delegates to it below 1024px when the caller passes
`compactLayout="record"`. The default is still `"cards"` (`DataGridCompact`).

- **Source:** [src/components/data-grid-compact-2.tsx](src/components/data-grid-compact-2.tsx)
- **Client component:** yes
- **Used by:** the Journal home screen's "Recent entries" card
  ([journal-view.tsx](src/app/(protected)/modules/[slug]/journal-view.tsx))

`DataGridCompact` renders every row as its own card, so a page is a vertical stack you
scroll. This takes the opposite bet: **one record on screen at a time, read in full.**
The records in the current page become tabs across the top of a single container, and the
panel below shows the selected record as a two-column field/value read-out — field name
left, value right, **every column present and nothing truncated**. Both sides wrap.

The trade is deliberate: a stack of cards is better for *scanning* ("which of these forty
rows do I want?"), this is better for *reading* ("what does this one record say?"), since
a card fitting fifteen fields truncates most of them. Which is right depends on the grid,
which is why it ships alongside rather than replacing.

**Callers choose the shape, not the switch.** One prop on the grid they already have:

```tsx
<DataGrid
  columns={COLUMNS}
  rows={entries}
  getRowKey={(entry) => entry.id}
  onRowClick={(entry) => openEntry(entry.id)}
  compactLayout="record"   // default is "cards"
/>
```

Pick `"record"` for a grid people **read** (a journal entry, one expense in full) and
leave the default for one they **scan** (positions, a photo list with bulk actions).
Selection is the hard constraint: a grid with `enableSelection` must stay on `"cards"`,
because this layout has no checkbox — see below.

| Prop | Type | Notes |
|------|------|-------|
| `columns` | `DataGridColumn<T>[]` | Same column type as `DataGrid`. First column heads the panel; the rest become field/value rows. |
| `rows` | `T[]` | Paged 5 at a time; never reordered. |
| `getRowKey` | `(row: T) => string \| number` | React key for the tabs. |
| `emptyMessage` | `string` | Shown in the container when there are no rows. |
| `onRowClick` | `(row: T) => void` | Optional. Renders an "open" button under the record — the compact stand-in for a clickable row. Omit for a read-only panel. |
| `openLabel` | `string` | Label for that button. Default `"Open record"`. |
| `enableSort` | `boolean` | Show the "Sort by" control. Default true. `DataGrid` forwards its `showToolbar` here. |
| `className` | `string` | Merged onto the container. |

**Five records per page, which is also five tabs.** A 390px phone leaves ~360px inside
the card, so five tabs get ~68px each — legible. Ten would be ~34px, which fits a bare
digit and wraps to a second row as soon as it doesn't.

**Tabs are labelled by position, not by the record's value.** A date or title doesn't fit
68px and truncating gives a strip of ambiguous stubs; the lead column's value heads the
panel instead, where it has the full width.

**Sort is in the subset, and matters more here than in the card stack.** Only one record
is on screen, so **record order is the only way to navigate** — without it, "find last
Tuesday's entry" means paging blind through numbered tabs. The control sits *above* the
container, not inside it: the container is one record, and a control that reorders the
whole set doesn't belong within the thing it reorders. Changing the order returns you to
record 1, because the tab you were on refers to a position that now holds something else.

**Search and selection are deliberately out.**
- *Selection* is the structural one: bulk actions mean "act on many records", and a
  layout showing one at a time would have you tick, page, tick, page. Scanning layouts
  get selection; reading layouts don't. A grid needing bulk actions belongs on `"cards"`.
- *Search* is merely deferred — `DataGridCompact`'s `searchableText` would drop straight
  in. Recent entries shows a bounded slice where searching five pages isn't a real need.
  Add it when this layout reaches a long list.

**Two things worth knowing if you touch it:**
- The page is clamped in an **effect, not during render**, because `rows` is the caller's
  and can shrink underneath it. Clamping in render would also reset the reader's position
  on unrelated re-renders.
- `DataGrid` dispatches to it **before** the `"cards"` branch and as a sibling component,
  for the same hook-count reason documented on `DataGridCompact`.

---

## CompactDataGrid

**`DataGrid`'s compact list layout: one two-line summary row per record.** You do not
call this; `DataGrid` delegates to it below 1024px when the caller passes
`compactLayout="list"`. **Opt-in while it is being tried out**, and the first screen
using it is Journal → Entries.

- **Source:** [src/components/compact-data-grid.tsx](src/components/compact-data-grid.tsx)
- **Client component:** yes
- **Mockup:** [docs/mockups/compact-data-grid-mockup.html](docs/mockups/compact-data-grid-mockup.html).
  The preview line (proposal 3) is from
  [docs/mockups/compact-data-grid-v2-mockup.html](docs/mockups/compact-data-grid-v2-mockup.html);
  the other four proposals there were declined.
- **Sticky toolbar:** sticks at `--shell-sticky-top` (globals.css), 0 on most shells and
  clear of the floating bell + profile pill on a one-screen module; the group headers
  stick that far down plus the toolbar's height.
- **Used by:**
  - Journal → Entries, all four tabs
    ([journal-entries-view.tsx](src/app/(protected)/modules/[slug]/journal-entries-view.tsx),
    through `JournalEntriesGrid`'s `compactLayout` prop).
  - The rest of Journal:
    - Recent entries, Pinned and Recently edited on the Journal home.
    - Duplicates: its leading "Duplicate of" column claims the group header, and its
      `renderCompact` drops the per-row "1 of 3".
    - Recycled entries, Review (grouped by Date), Calendar import, Entries at a
      location, and the Today in history widget.
    - The Today in history dialog. It overrides the shared Date to `detail` in its own
      column list, since one date across many years would give one-row groups.
  - Journal's Search Results tab, the same `JournalEntriesGrid` as the Entries tabs.
  - **Still on cards:** the Journal home's SQL re-run results, whose columns depend on
    the query.
  - Clips → Recycle bin, and Games → Scores. Score has a max aggregate, so the summary
    reads "Score best …"; see the total label rule below.
  - Expense → Transactions, both the flat list and each grouped grid
    ([expense-transactions-view.tsx](src/app/(protected)/modules/[slug]/expense-transactions-view.tsx)).
    It's the example to copy for a grid with a total and an actions column: Amount goes
    trailing, so it drives the summary total, the day subtotals and the selected total,
    and the Actions column goes in the detail, so Edit / Delete / Create Rule sit in
    each row's expansion.
  - **Investments: every grid except the Correlation matrix.** That covers Positions,
    Transactions (grouped by date), Watchlist, Accounts (list, history and performance
    over time), Tax lots (single and multi), T-Bills, Dashboard history, Biggest changes,
    Next-day actions, Volatility, Sharpe details and Simulation. The Correlation matrix
    in `stock-analytics-view` is a ticker-by-ticker matrix, which a summary row can't
    represent, so it stays on cards.
  - Household → HSA (grouped by Date) and Household → Recipes.
  - Expense → Analysis, all four grids, through the file's shared `GRID_DEFAULTS`.
    Those grids have no toolbar (`showToolbar: false`), so there's no search, sort or
    selection. They still show the count-and-total line above the rows, because that
    line depends on `showStatusBar`, not on `showToolbar`. That matches desktop, where
    hiding the toolbar keeps the footer.
  - Documents: the main list, Keywords (both grids), the recycle bin and the folder
    tree's list. Every title cell there stacks a description under the title, and the
    main list docks its action bar in the same cell, so each title sets `renderCompact`
    to the bare title. The full cell, with the description, OCR badge and action bar,
    shows in the expansion.
  - Gallery → Favourite photos, with the thumbnail as `leading`. It's the example for a
    list of images.

**Which column the total comes from.** The summary line, the group headers and the
selection bar total the **trailing** column when it has an `aggregate`, and otherwise the
first column that has one. The label names that column ("Value total $…"), because it may
not be the trailing one. Dashboard history's trailing Total has no sum, so its line totals
Day G/L. The label rules:

- **Only a `sum` adds the word "total".** A max, min, average or count shows the bare
  header, and the column's own `formatAggregate` says which ("Score best 1,234").
- **A header that already ends in "total"** isn't told so twice ("Period total $…").

**What the expansion shows:** the title in full, then any summary column that set
`renderCompact` (so whatever it left off the summary line can still be reached, such as
Calendar import's skip reason), then the `detail` columns. Group headers also use
`renderCompact`.

`DataGridCompact` prints every column on every card, which comes to about 300px per
record and two records per phone screen. That suits reading one record, not scanning
forty. Here a row has three parts:

- a **title** on line one,
- a right-aligned **trailing** value on line one,
- a muted **meta** line two.

That's about 60px a row, or roughly eight per screen. The remaining columns open in place
under the row via a chevron.

**Column roles.** Each `DataGridColumn` can set `compact`:

| Role | Where it goes |
|------|---------------|
| `title` | Line one, truncated (repeated in full in the expansion) |
| `trailing` | Line one, right-aligned, tabular figures |
| `meta` | Line two, joined with " · "; a column whose `value` is blank is skipped |
| `group` | A sticky header over each run of rows sharing its value, with a subtotal or count |
| `detail` | Only in the expansion |
| `hidden` | Nowhere (an actions column) |
| `leading` | A fixed 44px box at the row's left edge, with any image inside cropped to fill it (a thumbnail). Never guessed |
| `preview` | An optional muted line three, one line, truncated; skipped when its `value` is blank. The first one wins, any extra goes to the detail. Repeated in full in the expansion, but it only adds a chevron when the grid has no `onRowClick` (a tap already opens the whole record). Never guessed |

**`compactOnly`** on a column keeps it out of everything except this layout: the table,
the cards, the record panel, CSV export and the record modal never see it. Pair it with
`preview` when the text isn't a desktop column: Journal's body excerpt
(`JOURNAL_ENTRY_COLUMNS`, so every Journal entry list shows it), or Documents' description,
which the desktop table draws inside the Title cell. Household → Recipes uses its existing
Description column as `preview` with no `compactOnly`.

**`renderCompact`** on a column replaces `render` on the summary row only. Use it for a
cell that's too much for one line, such as a title with its description stacked
underneath or an action bar docked in it. The expansion still draws `render`, and a title
with `renderCompact` always gets the chevron, so whatever was left off the summary is one
tap away.

When no column sets a role, the layout guesses: column 0 becomes the title, the first
column with an `aggregate` goes trailing, the next two columns with a `value` become meta,
and everything else goes to the detail. It never guesses a group. The logic is
`resolveCompactRoles` in [src/lib/shared/table.ts](src/lib/shared/table.ts), which is
tested. Change the logic there, not here.

**What it does that the cards don't:**

- **Sort with a direction.** The cards layout only sorts ascending.
- **Per-column filters**, in a `Modal size="sheet"`. They use the same operators as the
  desktop filter row, via `matchesFilter`.
- **The footer total** on the summary line, with per-group subtotals and a total for the
  selected rows.
- **Chips for the active sort and filters.** Each one can be removed.

**Group headers only show in the group column's order.** They appear when the list is in
its original order or sorted by the `group` column. Sorted by anything else, the list goes
flat, because a date header over every row is noise. Grouping uses `groupConsecutive`, so
a group is a run of adjacent rows. The headers stick just below the toolbar: a
`ResizeObserver` measures the toolbar's height. The list wrapper has **no
`overflow-hidden`**, because that would make it the headers' scroll container and stop
them sticking.

**What a tap does:**

1. In selection mode, it ticks the row.
2. Otherwise, with `onRowClick`, it opens the row.
3. Otherwise, it expands the row.

The chevron only appears when there are `detail` columns, so a Journal row (whose summary
already carries everything) has none. The row is a `div` with `role="button"`, not a
`<button>`. A cell may hold its own control, such as the journal title's paperclip, and
`isInteractiveTarget` keeps those controls working.

**Selection mode** is entered with the toolbar's Select button, or a **long-press**
(500ms, cancelled by more than 10px of movement), which also ticks the pressed row. The
toolbar is replaced by a bar showing:

- the count, and the selected total when there is one,
- Select all / Select none,
- **Actions**,
- ✕, which clears the selection and leaves the mode.

**Actions** opens the caller's `renderSelectionActions` buttons stacked in a sheet. Tapping
any of them closes the sheet, so the dialog that action raises isn't stacked on top of it.
**There is deliberately no bottom action bar**, because the bottom edge belongs to the
shared nav bar and the music player. Selection is pruned to what's visible, the same
contract as the other layouts.

**Not here:** column reorder and resize, density, CSV export, Show SQL, and the record-view
modal. The first four need a pointer and a wide screen. No caller of this layout uses the
record view yet. Sort and filters aren't persisted, which matches how desktop search and
filters behave. Rows render 50 at a time behind "Show more", as on the cards layout.

**`isInteractiveTarget` lives in `data-grid-select-help.tsx`** and is re-exported from
`data-grid`. This layout needs it at runtime, and importing a value from `data-grid` would
make the grids' types-only import cycle real.

---

## FullscreenStage

**A real fullscreen display.** A black, chromeless container that fills the *physical
screen* via the Fullscreen API, for content whose whole purpose is to be looked at.

**Not a substitute for [`Modal`](#modal).** `Modal size="full"` fills the viewport but
stays inside the browser window, keeping the tab strip, URL bar and its own title bar.
Use `Modal` for a dialog that wants room; use this when the chrome itself is the thing
you are trying to get rid of.

- **Source:** [src/components/fullscreen-stage.tsx](src/components/fullscreen-stage.tsx)
- **Import:** `import { FullscreenStage, canGoFullscreen } from "@/components/fullscreen-stage";`
- **Client component:** yes (Fullscreen API + `document` listeners)

| Prop | Type | Notes |
|------|------|-------|
| `children` | `ReactNode` | What goes on the stage. Nothing else is drawn. |
| `onExit` | `() => void` | Fired when the viewer leaves — Escape, the browser's own control, or a rejected request. **Stop rendering the stage in response**, or a black box is left mid-page. |
| `label` | `string` | Accessible name, e.g. `"Music visualizer"`. Not drawn. |
| `className?` | `string` | Merged last. |

```tsx
{isFullscreen && (
  <FullscreenStage onExit={() => setIsFullscreen(false)} label="Music visualizer">
    <AudioSpectrum {...spectrumProps} fill />
  </FullscreenStage>
)}
```

**Mounting it is what requests fullscreen**, and unmounting is what leaves. So it must
only ever be mounted from a click — `requestFullscreen()` is rejected outside a user
gesture, and a rejection reports `onExit` rather than throwing.

**Gate the control with `canGoFullscreen()`.** iOS Safari on iPhone has no element
fullscreen; a button that cannot work is worse than no button. Read it in an effect,
not during render — `document.fullscreenEnabled` doesn't exist on the server.

**There is no close button, deliberately.** Escape exits fullscreen at the browser
level and cannot be intercepted, so a custom one would duplicate or fight it.

**Used by:** the Music Library player screen
[music-player-view.tsx](src/app/(protected)/modules/[slug]/music-player-view.tsx), for
the visualizer. Audio is unaffected — it lives in `MusicPlayerProvider` above the
screen, so the track keeps playing while the stage is up.

## WalkthroughBox / createWalkthrough

**A 3D walk-through of rooms**, in two halves that are always used together:

- **`createWalkthrough(container, options)`**: the Walkthrough Engine. It's plain three.js
  (not React), called from inside an effect and disposed from its cleanup. It owns the
  renderer, light and haze, the visitor rig and camera, the theme colours
  (`walk.theme`), the disposables (`walk.track`), resizing, and every way of moving: W A S D
  and the arrow keys, drag to look, tap the floor to walk, and in a headset the
  thumbsticks with a ray from each controller. The module builds its own contents into
  `walk.scene`. Walking eases in and out, a tap-to-walk slows as it arrives, and on a
  screen the eye bobs gently while walking (never in a headset). In a headset the right
  stick snap-turns 30° or turns smoothly, as the quality setting says.
- **Graphics quality** (`options.quality`, from `@/lib/walkthrough-quality`): the module's
  saved level for a screen and for a headset. `walk.features()` is what the current level
  draws; `walk.onFeatures(listener)` runs now and again when entering or leaving a
  headset. Standard and up add a soft reflection environment and a **fixed pool** of four
  warm lights that `walk.addRoomLights(points)` (called once per room, in room order, by
  the room builder) moves to the visitor's room. Lights are never added or removed while
  walking: a change in the light count recompiles every shader. No shadow maps at any
  level. `walk.onFrame(fn)` runs every frame; `walk.visitorPosition()` is where they stand.
- **Frame stats:** F3 in the box, or `?stats` in the address, shows frame time, the
  loop's own CPU time, draw calls, triangles, textures, geometries, shaders and the level
  in force, in the box's corner. Not visible in a headset.
- **`<WalkthroughBox>`**: the focusable box the engine draws into. It shows the room's
  name top-left, the module's buttons top-right with "Go to VR" after them (only when
  the browser can open a headset), the first-visit and in-headset hints, and the loading
  cover until the first frame.

- **`createRoomBuilder(walk, door)`**: the shell of each room,
  [walkthrough-room.ts](src/components/walkthrough-room.ts). `buildRoom` draws four walls
  with doorways, skirting, a door frame on each exit, the floor (pickable), the ceiling and
  its light panels, and returns the south and north walls. `letter` puts each room's name
  over a doorway. `dressWithPicture` puts a texture-library picture on a floor or wall
  when it arrives. `addPlane` and `addBox` are there for the module's own contents. The
  module hands in what the room is dressed in: a floor material, and a material for each
  wall piece. `finishMaterial` and `floorMaterial` tile a texture correctly for those,
  and at Standard and up add bump and roughness maps read from the drawn texture
  (`surfaceDetail` in walkthrough-surfaces.ts); an uploaded picture gets none. The shell
  also carries crown moulding, a capped skirting, a casing round each doorway on both
  faces (head and crown only where the wall over the door is tall enough), a recess
  round each light panel, and a painted shadow where walls meet floor and ceiling. All
  of one wall's trim is ONE merged mesh, and so is its shadow.

The room's surfaces are [walkthrough-surfaces.ts](src/components/walkthrough-surfaces.ts):
planks, plaster, `carpetTexture` (six drawn patterns, coloured by `carpetPalette`: five
named colours or the theme's), `wallTexture` (seven drawn finishes, tinted; brick and
concrete keep their own colour by `defaultWallTint`) and the lettering. Its furniture is
the one kit [walkthrough-furniture.ts](src/components/walkthrough-furniture.ts):
`buildFurniture(kind, footprint, tone, materials, track)` builds any of eleven pieces
(couch, armchair, coffee table, rug, floor lamp, plant, reading table, chair, bench,
side table, sideboard) to the footprint the module's floor plan gives, in one of three
colourways: rounded upholstery, turned legs, and every piece merged into one mesh per
material. The option lists are `@/lib/room-dressing`'s; the settings that choose them
are [`RoomDressingFields`](#roomdressingfields) and
[`WalkthroughQualityFields`](#walkthroughqualityfields).

- **Source:** [src/components/walkthrough-engine.ts](src/components/walkthrough-engine.ts),
  [src/components/walkthrough-box.tsx](src/components/walkthrough-box.tsx)
- **Import:** `import { createWalkthrough, type WalkPick } from "@/components/walkthrough-engine";`
  and `import { WalkthroughBox } from "@/components/walkthrough-box";`
- **Client component:** yes (WebGL, WebXR, `document`)

| Option (`createWalkthrough`) | Type | Notes |
|------|------|-------|
| `floor` | `WalkthroughFloor` | `start`, `roomIndexAt`, `constrainMove`, `planWalk`: the module's floor plan from its own `src/lib/`. The engine decides nothing about where the visitor may stand. |
| `quality` | `WalkthroughQuality` | The module's saved graphics quality (`getWalkthroughQuality`). Keep it a stable object: the walk rebuilds when it changes. |
| `isPaused` | `() => boolean` | True while something is open over the scene: keys and taps don't walk. |
| `onRoomChange` / `onInteract` / `onFirstFrame` | callbacks | Drive the box's room name, hint and loading cover. |
| `onPick` | `(pick: P) => void` | A tap on a pickable that's neither `floor` nor `wall`. |
| `onVrChange` | `(isInVr) => void` | A headset session started or ended. |
| `vr?` | `{ extraTargets, onSelect, isStickLocked }` | For a module that shows something of its own in the headset (Library View's book). Without it, the trigger does nothing. |

**Picks:** `walk.makePickable(mesh, pick)`. A `{ kind: "floor" }` walks there when
tapped. A `{ kind: "wall" }` is in the way: it hides what's behind it, so put it on
anything solid. Any other kind is the module's and goes to `onPick`, with a pointer
cursor on hover.

**Dimming the room (2027-01-01):** `walk.setLightLevel(level, seconds?)` fades every
light, the reflections and every material registered with `walk.dimMaterial(material)`
to `level` (1 as lit). Register anything self-lit (a `MeshBasicMaterial`: light panels,
cards, signs, lettering) or it will glow in the dark; the room builder registers its
own. Only intensities and colours change, never the light count, so nothing recompiles.
`walk.goTo(point, lookAt?)` turns the visitor toward `lookAt`. Used by Library View's
movie projector.

**Going to VR:** the box asks for the session inside the click, which is the only place a
browser grants one, and hands it to `vr.onEnter`. Pass `walk.enterVr` there, through a
ref filled by the effect.

**Narrow behaviour:** the same at every width. The box is a little shorter under 1024px
and its buttons wrap. Everything sits inside the box and nothing is `fixed`, so it adds
no floating surface.

**Used by:** Picture Gallery → Exhibitions
([gallery-exhibition-walk.tsx](src/app/(protected)/modules/[slug]/gallery-exhibition-walk.tsx))
and Video Library → Library View
([video-library-library-walk.tsx](src/app/(protected)/modules/[slug]/video-library-library-walk.tsx)).

## RoomDressingFields

**How a walk-through room is dressed, as form fields**: room size, floor (wood, or a
drawn carpet in a pattern and colour, or a carpet picture from the texture library),
wall finish and wall picture, wall colour (the theme's or a chosen `#rrggbb`), and the
Furniture and Potted plants switches. Button rows, `ColorField`, `TextureTileGrid` and
`ToggleSwitch`.

**Fields only.** The module's form around it owns the draft, Save, Cancel or Reset,
the busy state and where it sits. Each module converts its own stored settings to a
`RoomDressing` and back (`toDressing` / `fromDressing` beside each form), so how a
module stores "none" or "the theme's" (`null`, `""`, `undefined`) stays its own.

- **Source:** [src/components/room-dressing-fields.tsx](src/components/room-dressing-fields.tsx)
- **Import:** `import { RoomDressingFields, roomDressingError, pictureStillInLibrary, type RoomDressing } from "@/components/room-dressing-fields";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `value` / `onChange` | `RoomDressing<Size>` | The draft. `wallColor` is the text as typed; `roomDressingError(value)` says when it isn't `#rrggbb` yet. Disable Save until it's undefined. |
| `sizes` | `{ value: Size; label }[]` | The module's own room sizes, in order. |
| `sizeHint` | `string` | How a size behaves in this module. |
| `carpetPictures` / `wallPictures` | `DashboardTextureItem[]` | The texture library's `carpet` and `wall` pictures. Empty shows how an admin adds them. |
| `wallPictureTinted` | `boolean` | Whether the wall colour tints a wall picture (Library View) or it shows as uploaded (Exhibitions). Only changes the hint; the walk-through draws it. |
| `furnitureHint` / `plantsHint?` | `string` | What the switches put in this module's rooms. |
| `disabled?` | `boolean` | While saving. |

**`pictureStillInLibrary(pictures, id)`** turns a picture deleted from the library
since it was chosen into `undefined`, so a save clears it rather than being refused.

**Narrow behaviour:** the same fields. The choice rows wrap, and the picture grids drop
to four columns.

**Used by:** Picture Gallery → Exhibitions → Room settings and Exhibition settings
([gallery-exhibitions-view.tsx](src/app/(protected)/modules/[slug]/gallery-exhibitions-view.tsx)),
and Video Library → Library View → Library settings
([video-library-library-settings.tsx](src/app/(protected)/modules/[slug]/video-library-library-settings.tsx)).

The button row is exported as **`Choices`** for the other walk-through settings.

## WalkthroughQualityFields

**How much a 3D walk-through spends on looks, as form fields**: a level (Low, Standard,
High) on a screen and another in a VR headset, and snap (30° steps) or smooth turning
in a headset. `Choices` rows from `RoomDressingFields`. What each level draws is
`walkthroughFeatures` in `@/lib/walkthrough-quality`; the setting is stored per module
(`sys_module_settings`, no migration) by `saveWalkthroughQuality`.

**Fields only.** The host owns the draft, Save and the busy state. Both hosts save it on
its own, apart from the room settings beside it, because it covers every room.

- **Source:** [src/components/walkthrough-quality-fields.tsx](src/components/walkthrough-quality-fields.tsx)
- **Import:** `import { WalkthroughQualityFields } from "@/components/walkthrough-quality-fields";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `value` / `onChange` | `WalkthroughQuality` | `{ screen, headset, headsetTurn }`. |
| `disabled?` | `boolean` | While saving. |
| `className?` | `string` | Merged onto the wrapper. |

**Narrow behaviour:** the same fields; each row of choice buttons wraps.

**Used by:** Picture Gallery → Exhibitions → Exhibition settings
([gallery-exhibitions-view.tsx](src/app/(protected)/modules/[slug]/gallery-exhibitions-view.tsx)),
and Video Library → Library View → Library settings
([video-library-library-settings.tsx](src/app/(protected)/modules/[slug]/video-library-library-settings.tsx)).

## BulkConfirm

**The confirmation step for an action about to hit a ticked selection.** Shows how many
rows are selected, an optional caveat about the ones that won't behave like the rest, and
a Cancel / confirm pair. A thin, opinionated wrapper over [`Modal`](#modal) — reach for it
whenever a `DataGrid` selection action needs confirming, and reach for `Modal` directly
when the dialog needs fields rather than a yes/no.

- **Source:** [src/components/bulk-confirm.tsx](src/components/bulk-confirm.tsx)
- **Import:** `import { BulkConfirm } from "@/components/bulk-confirm";`
- **Client component:** yes (it renders a `Modal`)

| Prop | Type | Notes |
|------|------|-------|
| `title` | `string` | The heading. Phrase it as the question being answered — "Delete these entries?" |
| `description?` | `ReactNode` | Sub-heading explaining what the action does. Forwarded to `Modal`. |
| `count` | `number` | How many rows are selected. Rendered as the first line of the body. |
| `noun` | `{ one: string; many: string }` | What the rows are called. **Both forms**, because appending an `s` here would be wrong for "entries". |
| `caveat?` | `ReactNode` | The line under the count: what's different about part of the selection. **Pass `undefined` when it doesn't apply** — see the note below. |
| `confirmLabel` | `string` | The confirm button's label. The verb ("Delete", "Lock"), never "OK". |
| `tone?` | `"danger" \| "primary"` | Confirm button weight, forwarded to `Button`. Default `"danger"`. Use `"primary"` for a reversible action — a bulk lock is not a destructive one. |
| `isBusy?` | `boolean` | Disables both buttons, swaps the confirm label to "Working…", and blocks Escape/overlay close via `Modal`. |
| `onConfirm` | `() => void` | Pressed the confirm button. |
| `onCancel` | `() => void` | Cancel, Escape, overlay click and the ✕ all land here. |

```tsx
{confirmDelete && (
  <BulkConfirm
    title="Delete these entries?"
    description="They move to the recycle bin under Data Management."
    count={confirmDelete.rows.length}
    noun={{ one: "entry", many: "entries" }}
    caveat={
      confirmDelete.rows.some((entry) => entry.isLocked) ? (
        <>Some of these are <span className="text-ink">locked</span>. They move to the bin too.</>
      ) : undefined
    }
    confirmLabel="Delete"
    isBusy={isBulkBusy}
    onCancel={() => setConfirmDelete(undefined)}
    onConfirm={() => void runBulkDelete(confirmDelete.rows, confirmDelete.clearSelection)}
  />
)}
```

**Used by:** [`JournalEntriesGrid`](#journalentriesgrid), for all three of its selection
actions — Delete (`danger`) and the Lock/Unlock pair (`primary`, sharing one piece of
state that carries the target lock as a boolean) — which puts it on every journal screen
that lists entries. Also, each replacing a `window.confirm` on a ticked selection:
Admin → System Messages (Delete, with the locked rows as the caveat) and its Visits tab
(Delete); Classroom → Rosters (Delete students, naming up to three as the caveat); Clips →
Recycle bin (Delete forever); Expense → Transactions (Flip / force sign, `primary`, and
Delete); Picture Gallery → Favorites (Remove from favorites, `primary`, only when two or
more are ticked).

**The count is the point.** A bulk action's real hazard isn't that the reader didn't mean
to press the button, it's that they've lost track of what's ticked — so a dialog that only
asks "Are you sure?" answers the wrong question. That's why `count` and `noun` are required
rather than optional.

**Keep `caveat` conditional.** It is for the rows that will behave differently from the
rest — locked entries that move to the bin anyway, rows already in the state you're setting.
A caveat rendered unconditionally stops being read, and then it isn't there on the one
occasion it mattered.

**Not a replacement for `window.confirm`** everywhere — the saved-filter delete on that
same screen still uses one, deliberately. That's a single named thing with no selection to
mis-read, and a full dialog for it would be heavier than the decision warrants.

**Below 1024px:** nothing of its own. `Modal`'s default `md` is `w-full max-w-lg`, which
fits a 390px screen, and the footer's two buttons sit in `Modal`'s own action row.

## JournalEntryFullViewer

⚑ **Route-local** — see [The route-local entries](#the-route-local-entries-).

**A whole journal entry: the viewer, its entire toolbar, and the edit form behind it.**
Wires [`JournalViewer`](#journalviewer)'s events to the journal's server actions — Edit,
Clone, Lock, Encrypt / Remove encryption, Print, the maps, the clips dialog, the photos
card and Delete — and owns the unlock state for an encrypted entry.

**Reach for it whenever a screen opens a journal entry.** It exists because three screens
had started growing their own: Review Data had a hand-written viewer/editor toggle with no
encryption, lock, clone, delete, maps, clips or photos, and the Duplicates card and the
Calendar's Today in history dialog were read-only — so the entry you had just gone looking
for was the one entry you could not fix.

- **Source:** [journal-entry-full-viewer.tsx](<src/app/(protected)/modules/[slug]/journal-entry-full-viewer.tsx>)
- **Import:** `import { JournalEntryFullViewer } from "./journal-entry-full-viewer";` (route-local, so a relative import)
- **Client component:** yes
- **Below 1024px:** inherits [`JournalViewer`](#journalviewer) and [`Modal`](#modal); in
  `modal` mode the panel is full-width and nothing drags. Nothing extra to do.

### The two modes

| | `mode="page"` | `mode="modal"` |
|---|---|---|
| Wrapper | none — the route supplies layout | its own [`Modal`](#modal), titled from the entry |
| Previous / Next | links, from `neighbors` | not drawn (`neighbors` defaults to none) |
| Delete | navigates to the module home | `onClose()` + `router.refresh()` |
| Edit form | inline | takes `inDialog` |

Everything else is identical, which is the point: an entry is read and written the same way
wherever it was opened from.

| Prop | Type | Notes |
|------|------|-------|
| `mode?` | `"page" \| "modal"` | Default `"page"`. |
| `entry` | `JournalEntry` | The entry, whole. The modal callers fetch it on click — their list rows carry a blanked body. |
| `onClose?` | `() => void` | Required by `mode="modal"`; ignored on a page. |
| `onSaved?` | `(entryId: number) => void` | **An edit was saved — replaces the component's own `router.refresh()`.** Pass it whenever the caller's list is client state. See the caveat below. |
| `neighbors?` | `JournalEntryNeighbors` | Previous/Next links. Omit in modal mode. |
| `categoryOptions`, `tagOptions` | `string[]` | The edit form's pickers. |
| `taxonomyCombos?` | `JournalTaxonomyCombo[]` | The edit form's "Prefill Category/Tags Combo" button. |
| `locationCategoryOptions?`, `locationTagOptions?` | `string[]` | The edit form's location picker. |
| `preferences` | `JournalPreferences` | Content font, handwriting size, weather units. |
| `contentTextures?` | `DashboardTextureItem[]` | So the Content background resolves. |
| `categoryIcons?`, `tagIcons?` | `Record<string, string>` | Chip icons. |
| `canSeeExpense?` | `boolean` | Draws the `$` button. The real guard is `requireModuleAccess` inside the action. |

**`onSaved` is the one that bites.** An edit can change an entry's **date or title**, which
moves it between groups or out of a list entirely — and every modal caller holds its rows in
client state, which `router.refresh()` never reaches. Review Data re-groups, the Duplicates
card re-reads both cards, and Today in history re-asks its month-day question. Leave it off
and you get a plain `router.refresh()`, which is right only for the entry's own page.

**Used by:** the entry's own route
([entries/[id]/page.tsx](<src/app/(protected)/modules/[slug]/entries/[id]/page.tsx>), `mode="page"`),
Data Management → Review Data
([journal-review-view.tsx](<src/app/(protected)/modules/[slug]/journal-review-view.tsx>)),
Data Management → Duplicate entries
([journal-correct-view.tsx](<src/app/(protected)/modules/[slug]/journal-correct-view.tsx>)),
and the Calendar's Today in history dialog
([journal-on-this-day-dialog.tsx](<src/app/(protected)/modules/[slug]/journal-on-this-day-dialog.tsx>)).

**A recycled entry does not use it.** An entry in the bin has no live row, so Edit, Lock and
Encrypt would all fail against it — the Recycle Bin card keeps plain
[`JournalViewer`](#journalviewer). That is the split between the two: `JournalViewer`
renders an entry, this renders an entry you can *act on*.

---

## JournalEntriesGrid

⚑ **Route-local** — the one entry in this registry that does not live in `src/components/`.
See [The one route-local entry](#the-one-route-local-entry-) for why.

**Any list of journal entries, anywhere in the Journal.** Brings the whole screen's worth
of behaviour: the shared Date / Time / Title / Categories / Tags columns, the encrypted and
locked badges, the clips paperclip, tick-boxes, and the seven bulk actions — Bulk edit,
Bulk overwrite, Lock, Unlock, Encrypt, Merge, Delete — with every dialog behind them.

**Reach for it whenever a journal screen shows more than one entry.** It is not a styling
choice: it is what stops a new screen growing its own columns and its own half-set of
actions, which is how the Log tab, the Search tab and the Duplicates card drifted apart
before they were folded back together.

- **Source:** [journal-entries-grid.tsx](<src/app/(protected)/modules/[slug]/journal-entries-grid.tsx>)
- **Import:** `import { JournalEntriesGrid } from "./journal-entries-grid";` (route-local, so a relative import)
- **Client component:** yes
- **Below 1024px:** responsive through [`DataGrid`](#datagrid), which swaps to its card
  layout; the action bar wraps. Nothing extra to do.

| Prop | Type | Notes |
|------|------|-------|
| `rows` | `Row[]`, `Row extends JournalEntry` | The rows on screen. The caller owns them; the grid never filters. |
| `scope` | `() => BulkRefreshScope` | How the server re-reads this screen after a write. **A function**, so it is read at call time against current state. It also decides the row subtype that comes back — see the caveat below. |
| `onRowsChanged` | `(rows: Row[], message: string) => void` | The refreshed rows plus a one-line description. Adopt them wholesale; don't patch. |
| `onError` | `(message?: string) => void` | A failed action's message, or `undefined` to clear. |
| `onNotice` | `(message: string) => void` | Something happened that changed no rows (today: declining the Merge flow's offer to bin the originals). |
| `onBusyChange?` | `(busy: boolean) => void` | Raised around every write, for the caller's own disabled states. |
| `onRowClick` | `(row: Row) => void` | What a click does. The Entries list navigates to the entry screen; the Duplicates card raises a read-only viewer so the ticks survive. |
| `clipCounts` | `Record<number, number>` | Clips per entry id, for the paperclip. Ids with none are simply absent. |
| `leadingColumns?` | `DataGridColumn<Row>[]` | Columns placed **in front of** the set below. |
| `columns?` | `DataGridColumn<Row>[]` | The column set this screen shows, **replacing** `JOURNAL_ENTRY_COLUMNS`. Omit for the shared default. Build it by filtering/concatenating the exported array — see below. |
| `storageKey` | `string` | The grid's persisted layout. Screens with the same columns share one key; a screen with `leadingColumns` needs its own. |
| `exportFileName`, `emptyMessage` | `string` | Forwarded to `DataGrid`. |
| `getRowGroupKey?`, `stripeClassName?` | — | Zebra banding by group. Forwarded to `DataGrid`. |
| `formOptions` | `JournalEntryFormOptions` | What the Bulk edit, Bulk overwrite and Merge dialogs need: category/tag options, the location taxonomies, preferences, textures, prefill templates. |
| `sql?`, `onRunSql?` | — | Admin-only "Show SQL". Both or neither. |
| `extraSelectionActions?` | `(rows, clearSelection) => ReactNode` | Buttons appended after Delete, for a screen with an action of its own. |

```tsx
<JournalEntriesGrid<DuplicateRow>
  rows={duplicateRows}
  scope={() => ({ tab: "duplicates" })}
  onRowsChanged={(rows, message) => { setDuplicateRows(rows); setNotice(message); }}
  onError={setError}
  onNotice={setNotice}
  onRowClick={(row) => void openLiveEntry(row.id)}
  clipCounts={clipCounts}
  leadingColumns={[groupColumn]}
  storageKey="myhomebase:journal-duplicates-grid"
  exportFileName="journal-duplicates"
  emptyMessage="No duplicate entries found."
  formOptions={{ categoryOptions, tagOptions, locationCategoryOptions, locationTagOptions, preferences, contentTextures, prefillTemplates }}
/>
```

**Used by:** the Entries section's four tabs and its Search Results tab
([journal-entries-view.tsx](<src/app/(protected)/modules/[slug]/journal-entries-view.tsx>)),
Data Management → Duplicate entries
([journal-correct-view.tsx](<src/app/(protected)/modules/[slug]/journal-correct-view.tsx>)),
the Journal home's **Recent entries** card
([journal-view.tsx](<src/app/(protected)/modules/[slug]/journal-view.tsx>), scope `"recent"`,
sharing the Entries list's storage key because its columns are the unchanged shared set),
and the Calendar cell's **Today in history** dialog
([journal-on-this-day-dialog.tsx](<src/app/(protected)/modules/[slug]/journal-on-this-day-dialog.tsx>)),
which is the first caller to render it **inside a [`Modal`](#modal)** — see the stacking
note there before doing the same. That dialog is route-local too but is deliberately *not*
registered here: it has one call site and is not reusable, so it is a screen, not a
component.

### Adding another journal screen to it

1. **Add an arm to `BulkRefreshScope`** in
   [journal-bulk-actions.ts](<src/app/(protected)/modules/[slug]/journal-bulk-actions.ts>)
   naming your screen, and teach `refresh()` how to re-read its rows. This is the step
   that matters: a screen that borrows another arm gets handed back the *other* screen's
   rows after every write.
2. **Pass `scope` as a function** returning that arm.
3. **Supply `formOptions`** — copy the reads from
   [journal-correct-panel.tsx](<src/app/(protected)/modules/[slug]/journal-correct-panel.tsx>),
   which is the smaller of the two examples.
4. **If the screen needs different columns, pass `columns`** — built from `JOURNAL_ENTRY_COLUMNS`,
   not retyped. Filtering and concatenating the exported array keeps Date / Time / Title
   byte-identical across every journal grid, which is the point of the shared set: a column
   *re-declared* per screen is a column free to drift, and four screens drifting apart is
   what this component was extracted to stop. The clips paperclip still attaches as long as
   the set keeps a column keyed `"title"`. Today only the **Today in history** dialog does
   this — it drops Categories and Tags (the same few values repeating down a list that spans
   one date across twenty years) and adds a 100-word body excerpt plus a **Years ago**
   column at the front.
5. **Pick a `storageKey`.** Reuse `myhomebase:journal-entries-grid` only if your columns
   are exactly the shared set; pass `leadingColumns` or `columns` and you need your own key,
   or hiding a column on one screen silently changes the other.

**The row subtype is asserted, not proved.** `scope` and the `Row` type argument have to
agree: `{ tab: "duplicates" }` hands back `DuplicateRow`s, `{ tab: "onThisDay" }` hands back
`OnThisDayRow`s (carrying the `excerpt` its Content column reads), and every other arm hands
back plain `JournalEntry`s. The grid casts once (see `adopt` in the source), so TypeScript
will not catch a mismatch — it shows up as a blank cell in whichever column reads the extra
field. Keep the two together.

**Not for other modules.** The rows are `JournalEntry`, the writes are the journal's server
actions, and the refresh is `BulkRefreshScope`. A Documents or Expense grid shares none of
that; it needs [`DataGrid`](#datagrid) directly, not this.

## DayExpensesDialog

**What was spent around one date, across every card.** A `Modal size="lg"` holding one
row per transaction — its own date, the vendor, the card and category beneath it, and the
amount — with a total underneath.

Expense-specific but registered because three screens in two modules open it: the Journal's
entry viewer, the Journal's calendar day panel, and the Expense module's own Transactions
screen when it arrives with `?date=`.

- **Source:** [src/components/day-expenses-dialog.tsx](src/components/day-expenses-dialog.tsx)
- **Import:** `import { DayExpensesDialog } from "@/components/day-expenses-dialog";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `date` | `string` | The day the reader asked about, `YYYY-MM-DD`. **Separate from `view.window.date`** so the heading is right before the rows arrive — a dialog that opens with a blank title reads as broken rather than busy. |
| `view?` | `ExpensesOnDateView` (type from `@/lib/expense`) | The finished view model from `buildExpensesOnDateView`. Undefined while loading, or after a failure. |
| `isLoading?` | `boolean` | True while the caller's fetch is in flight. |
| `error?` | `string` | Shown instead of the rows. Takes precedence over `view`. |
| `openInExpenseHref?` | `string` | Adds an **Open in Expense** footer button. Build it with `expenseDateHref`, never by hand. Omit it for a caller already inside the Expense module — the screen behind the dialog is where that link would go. |
| `onClose` | `() => void` | Escape, the overlay, the ✕ and the Close button. |
| `className?` | `string` | |

**It does not fetch**, the same rule every component here follows. The Journal's two callers
go through [journal-day-expenses.tsx](src/app/(protected)/modules/[slug]/journal-day-expenses.tsx),
a route-local wrapper that runs `expensesOnDateAction` and hands the result down; the Expense
Transactions screen builds the view from rows it already holds, so it costs no second read.

**Used by:** the Journal entry viewer
[journal-entry-full-viewer.tsx](<src/app/(protected)/modules/[slug]/journal-entry-full-viewer.tsx>), the
Journal calendar's day panel
[journal-calendar-view.tsx](src/app/(protected)/modules/[slug]/journal-calendar-view.tsx),
and the Expense Transactions screen
[expense-transactions-view.tsx](src/app/(protected)/modules/[slug]/expense-transactions-view.tsx).

**The window is wider than the asked-for day.** `resolveExpenseDateWindow` defaults to ±1
day, because a card transaction and the day it was lived rarely line up — a Sunday-evening
purchase often carries Monday's date. That is why each row prints its own date and why the
sub-heading names the span and the row count: a reader who opened one day and sees three
dates would otherwise read the list as wrong.

**All cards, always.** There is no account filter — the card is a column, not a facet. A row
whose account has since been deleted keeps its place with a blank card name rather than
being dropped, so the list and the total can't disagree.

**Below 1024px:** the vendor block takes the full row and the amount drops beneath it
(`max-lg:flex-wrap` + `max-lg:basis-full`); the date column and the desktop layout are
untouched. `Modal`'s `lg` already fits a 390px screen.

## Modal

**Any dialog.** The dimmed overlay, the centred panel, the title, the window frame, and
the keyboard and focus behaviour every dialog needs. Do not hand-roll another
`fixed inset-0` overlay — that's what this was extracted from.

**Every dialog is draggable by its header** (desktop only — see below). This used to be
a `size="window"` exclusive; the drag was already written and gated for no reason that
survived use, so it now applies at `sm`, `md`, `lg` and `window` alike. No prop, no call
site change: a `Modal` you already render picks it up.

- **Source:** [src/components/modal.tsx](src/components/modal.tsx)
- **Import:** `import { Modal } from "@/components/modal";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `title` | `string` | Heading, and the dialog's accessible name. |
| `titleIcon?` | `ReactNode` | Small glyph left of the title, for a dialog that *is* a place (the Arcade's boards badge themselves with the game's icon). **Decorative only** — `title` remains the accessible name, so pass an `aria-hidden` icon (`SlotIcon`/`TreeIcon` already are). Stays `shrink-0`. |
| `description?` | `ReactNode` | Sub-heading under the title — context, not actions. |
| `titleAction?` | `ReactNode` | A control in the header, between the title and the `_ ▢ ✕` chrome, for an affordance that acts on *this dialog* rather than confirming it — the Arcade's Bridge board puts its **Rules** toggle here. Not `footer`: a `size="full"` game renders no footer, and growing one back for one button returns the row of chrome full-bleed exists to drop. One or two small controls — it shares its row with the window chrome. |
| `header?` | `ReactNode` | Replaces the whole title block (title, `titleIcon`, `description`) for a dialog whose header **is** content — the Ticker Viewer's symbol, name and price. Fills the header row up to the window chrome, which stays, and doesn't scroll. `title` is still required: it renders as an `sr-only` heading so it stays the accessible name. `titleIcon` and `description` are ignored when this is set. If all you need is a sub-heading, use `description`. |
| `children` | `ReactNode` | The body. The only part that scrolls. |
| `footer?` | `ReactNode` | Bottom-right action bar; pass `Button`s in reading order. |
| `onClose` | `() => void` | Fired by Escape, an overlay click, and the ✕. |
| `size?` | `"sm" \| "md" \| "lg" \| "full" \| "window" \| "sheet"` | Default `"md"` (`max-w-2xl`). `"full"` fills the viewport edge to edge and is the one size that neither drags nor takes the frame; `"window"` is the floating variant, **sized to its content** and capped at 56rem / 85vh (below); `"sheet"` is a **bottom sheet on compact** and plain `"md"` on full (below). |
| `isBusy?` | `boolean` | Suppresses Escape / overlay-click / ✕ while a write is in flight. |
| `closeOnOverlayClick?` | `boolean` | Default `true`. Pass `false` so a click on the dimmed overlay does nothing, for a dialog holding a lot of unsaved input (Journal's bulk overwrite). Escape and the ✕ still close it. |
| `onMinimize?` | `() => void` | When given, the header grows a `_` button left of maximize — the window-chrome trio `_ ▢ ✕`. For a dialog that shrinks rather than closes; see [`FloatingWindow`](#floatinglayer). Omitted for most dialogs on purpose: a confirmation you can park is one you can lose. |
| `isNonModal?` | `boolean` | Drops the scrim, the scroll lock and the focus trap, so the page behind stays visible **and usable**, and the panel takes `.dialog-frame-floating` (a deeper cast than the usual `.dialog-frame`) to separate itself. For the floating layer only — a floating accessory is not a dialog you answer and dismiss. Escape and the ✕ still close it. |
| `className?` | `string` | Applied to the panel, merged last. |

```tsx
{isEditing && (
  <Modal
    title="Bulk edit 12 transaction(s)"
    description="Ticked fields are applied to every selected row."
    onClose={() => setIsEditing(false)}
    isBusy={isSaving}
    footer={
      <>
        <Button variant="secondary" onClick={() => setIsEditing(false)} disabled={isSaving}>Cancel</Button>
        <Button onClick={handleApply} disabled={isSaving}>Apply</Button>
      </>
    }
  >
    <FieldList />
  </Modal>
)}
```

**Used by:** `DataGrid`'s record view and "Show SQL" dialog
[data-grid.tsx](src/components/data-grid.tsx), the Expense bulk-edit dialog
[expense-transactions-view.tsx](src/app/(protected)/modules/[slug]/expense-transactions-view.tsx),
the Expense **New rule / Edit rule** form
[expense-rules-view.tsx](src/app/(protected)/modules/[slug]/expense-rules-view.tsx) —
`size="lg"`, opened by the **+ New Transaction Rule** button on the Transaction Rules
List card's `headerAction` and by each row's **Edit**; it also opens on arrival when
Transactions → *Create a rule* seeded the query string,
the ticker viewer [ticker-viewer.tsx](src/components/ticker-viewer.tsx) — the only
caller of `size="window"` — and the Journal Calendar day list's per-row **Delete**
confirmation
[journal-calendar-view.tsx](src/app/(protected)/modules/[slug]/journal-calendar-view.tsx),
which names the one entry rather than counting a selection, so it is a plain `Modal` and
not [`BulkConfirm`](#bulkconfirm). That row delete recycles (it is restorable from Data
Management → Recycle Bin) rather than hard-deleting as the entry screen's own Delete does, and
stays enabled for a locked entry because the bin keeps the lock.

`size="full"` drops the overlay's gutter and the panel's rounding so nothing of the page
shows around it. It is still a dialog — Escape, the ✕, the focus trap and the body-scroll
lock all behave identically — so it returns the reader to the screen underneath rather than
being a route they have to navigate back from. Don't use it for a form.

### Dragging, and the frame

**The header is the handle at every size but `full`.** Press anywhere on the title bar
that isn't a control and the panel moves with the pointer.

- **The drag is clamped** so at least 140px of the panel and the full height of the header
  stay on screen, and the header can never go above the top edge — a panel dragged clean
  off the viewport would be unrecoverable, the handle having gone with it.
- **Position resets every time the dialog mounts.** Nothing is persisted, by choice: a
  confirmation that reopened where you last shoved it is a confirmation you can miss.
- **A viewport resize re-centres it.** Blunt, but always recoverable — clamping to a rect
  that may itself have changed size is not.
- **Presses on header buttons aren't drags** — the handler ignores any pointerdown landing
  on a `button`/`a`/input, so put header controls (`titleAction`) in freely.
- **It's a transform, not `left`/`top`**, so dragging never triggers layout. Panels here
  hold tables and charts; reflowing those on every pointer move would crawl.

**Below 1024px nothing drags.** `useIsCompact()` turns it off wholesale, and the panel
renders exactly as it did before this existed. A compact panel is near enough full-width
that the clamp would bite on the first pixel, and `touch-none` on the header would eat the
scroll a phone reader expects. This is the genuine component fork `design.md` sanctions —
a `max-lg:` restyle cannot remove a drag.

**The frame** is `.dialog-frame` in `globals.css` (`.dialog-frame-floating` when
`isNonModal`): a 2px ring stacked *outside* the border, a brighter inset highlight and a
deeper cast. It is a **style hook** — no width, no padding, no radius, no position — so it
decorates the panel without moving it a pixel. The ring sits outside rather than thickening
`border border-line`, because that token is theme-driven and must keep inverting; a thicker
literal border would both freeze the colour and change the box. `size="full"` doesn't take
it: no rounding, no gutter, and nothing behind it to lift away from.

**`size="window"` — the floating variant.** Content-sized, centred, rounded, with a maximize
button beside the ✕ that swaps it to the `full` treatment and back. It no longer has a
monopoly on the drag; what still makes it distinct is the content sizing and that chrome.
This is the one to reach for on a whole-record viewer (`TickerViewer`).

It is **still a modal** — the dimmed overlay, Escape, the focus trap, `aria-modal` and the
scroll lock are all unchanged, so the page behind stays visible but inert. Its drag and
reset behaviour is the shared behaviour above; **maximized-ness** resets on mount too.

```tsx
<Modal title={ticker} size="window" onClose={onClose}>
  <TickerBody />
</Modal>
```

**`size="sheet"` — a bottom sheet on compact.** Below 1024px (or pinned compact) the panel is
full width, anchored to the bottom edge with no gutter, at most 85vh tall, and pads for the
home indicator. On full it resolves to `"md"`, an ordinary centred dialog — a panel glued to
the bottom of a wide monitor is nowhere near the pointer. Every other behaviour (overlay,
Escape, focus trap, scroll lock, stacking) is the shared one. First used by the phone
Journal entry form's Details chips, one sheet per group of fields.

```tsx
<Modal title="Categories & Tags" size="sheet" onClose={close} footer={<Button onClick={close}>Done</Button>}>
  <TokenPicker … />
</Modal>
```

### Dialogs stack, and only the top one answers Escape

A dialog may be rendered **inside** another one. The Calendar cell's *Today in history*
dialog is the first to do it on purpose — it hosts [`JournalEntriesGrid`](#journalentriesgrid),
which brings seven dialogs of its own — but any screen that puts that grid in a `Modal`
now has two panels up at once.

`Modal` keeps a module-level stack (`MODAL_STACK`, the same shape as the counted body
scroll lock beside it). **Only the panel on top acts on Escape, and only it traps Tab.**
Before that stack existed, one Escape closed *every* open dialog: each listens on
`document` in the capture phase, and `stopPropagation` does not stop other listeners on
the same node. A busy panel now swallows the key rather than letting the dialog beneath it
close mid-write. Membership is by identity, not position — React runs the **outer**
cleanup first when two unmount together, so popping would drop the wrong one.

`isNonModal` panels (the floating layer) stay out of the stack and answer Escape only when
no dialog is up at all: a floating clock must not out-rank a dialog opened over it.

Nothing changes at a call site — render the inner `Modal` as a sibling of the outer one's
children or inside them, either works.

**Notes:** it owns **no** open/closed state — the caller decides whether to render it, so
guard it with `{isOpen && <Modal …>}`. On mount it focuses the first focusable element in
the panel and restores focus to whatever was focused before on unmount; Tab cycles inside
the panel; `body` scrolling is locked while it's up. An overlay click only dismisses when
the click both starts and ends on the overlay, so dragging a text selection out of the
panel doesn't close it.

---

## FloatingLayer

**A component that floats over the page**, rather than sitting in it: a small image
parked in a screen corner (the *puck*) that expands into a window card. Three files —
state, the two shapes, and the mount — plus the state rules in `src/lib/floating`.

Use it for an **accessory** — something you want visible while you work on something
else. Not for navigation: `design.md` → *The floating layer* explains why this is not a
revival of the retired `Puck`, and why the surface list is closed at four.

- **Source:** [src/components/floating-layer.tsx](src/components/floating-layer.tsx)
  (state), [floating-window.tsx](src/components/floating-window.tsx) (the two shapes),
  [floating-host.tsx](src/components/floating-host.tsx) (the mount)
- **Import:** `import { FloatingLayerProvider, useFloatingLayer } from "@/components/floating-layer";`
- **Client components:** yes

### `FloatingLayerProvider`

Owns which components are open, minimized or closed. **Mount once, in the protected
layout** — not inside a page, or a floating window would close on every navigation (the
same reason `MusicPlayerProvider` lives there).

| Prop | Type | Notes |
|------|------|-------|
| `children` | `ReactNode` | The floating components themselves. |
| `enabled` | `readonly FloatingId[]` | Which components an admin has made available, resolved on the server. |
| `initialStates` | `Partial<Record<FloatingId, FloatingState>>` | Each component's stored state for this reader, resolved on the server so the first paint is right. |
| `initialCorners` | `Partial<Record<FloatingId, PuckCorner>>` | Each component's docked corner, likewise. |
| `actions` | `FloatingActions` | The persistence action. **Injected, not imported** — see the note below. |
| `musicPuckUp?` | `boolean` | Whether the music player is itself a puck, so a floating puck queues behind it. Read by the mount site, not here. |

**What `useFloatingLayer()` returns:** `states`, `isEnabled(id)`, `puckSlots`, `corners`,
`setCorner(id, corner)`, and the four transitions `open` / `minimize` / `close` /
`restore`. It returns `undefined`
outside the provider rather than throwing, matching `useMusicPlayer()`, so a component
can render in isolation.

`restore` is deliberately distinct from `open`: it only moves `minimized`, so a stale tap
on a puck that has just been closed is a no-op rather than resurrecting the component.

### `FloatingWindow`

The window card. A **thin wrapper over `Modal size="window"`** — that variant already
solves dragging, viewport clamping, maximize/restore and focus return, so this adds only
the `_` button, the non-modal treatment and the compact fork. Don't build a second
draggable panel.

| Prop | Type | Notes |
|------|------|-------|
| `title` | `string` | Heading and accessible name. |
| `titleIcon?` | `ReactNode` | A floating component *is* a place, so it may badge itself. |
| `children` | `ReactNode` | The body. |
| `onClose` | `() => void` | The close button — gone until re-opened from Account. |
| `onMinimize` | `() => void` | The minimize button — shrink to the puck, still running. |
| `className?` | `string` | Merged last. |

**Compact gets `Modal size="full"`**, not a small floating window, and dragging is off:
a draggable 80vw window on a 390px phone is a worse full-screen sheet. That is a real
component fork on `useIsCompact()` — no `max-lg:` variant can switch off a drag.

### `FloatingPuck`

The minimized shape: a 56px round button showing a live image of the component, with its
own close button on the shoulder.

| Prop | Type | Notes |
|------|------|-------|
| `label` | `string` | Tooltip and accessible name, e.g. "Floating Clock". |
| `index` | `number` | Which slot outward from the corner, from `resolvePuckSlots`. 0 is nearest. |
| `corner` | `PuckCorner` | Which of the four corners to dock in — the reader's per-component choice, also from `resolvePuckSlots`. Applied as `data-corner`; the offsets are `.floating-puck`'s. The shoulder ✕ flips to the outward side so it is never clipped. |
| `children` | `ReactNode` | The small image. Make it read at 56px — see `FloatingClock`'s dial. |
| `onRestore` | `() => void` | Tapping the puck. |
| `onClose` | `() => void` | The shoulder close button. |
| `className?` | `string` | Merged last. |

Positioning is entirely `.floating-puck`'s, reading the `--floating-puck-index` this sets
inline. **Nothing here writes a `fixed` offset** — the bottom-right corner is already the
music player's, and `resolvePuckSlots` in `lib` owns the queue order so two pucks can't
land on each other.

```tsx
// In the protected layout — once, above `children`.
<FloatingHost
  enabled={enabledFloating}
  initialStates={preferences.floating}
  actions={floatingActions}
  clockReading={clockReading}
  clockOptions={preferences.clock}
  clockWeather={forecast ? <ClockWeather forecast={forecast} placeName={name} /> : undefined}
/>
```

**Used by:** [the protected layout](src/app/(protected)/layout.tsx), via `FloatingHost`.

**Why `actions` is a prop.** The state persists to `usr_preferences`, so the provider has
to call a server action — but a component under `src/components/` importing from
`src/app/` inverts the dependency the layering rests on. The action arrives as a prop,
exactly as the queue actions do for [`MusicPlayerProvider`](#musicplayerprovider) and
`logoutAction` for [`NavMenus`](#navmenus). It also means the provider renders in a test
with a fake and no database.

**`FloatingActions.saveState` takes one object because the server action does**, and the
mount site must assign that action **directly — never wrapped in an arrow.** A
`"use server"` function crosses the boundary because React recognises that specific
function; a closure around it fails at request time with *"Functions cannot be passed
directly to Client Components"*, and nothing in typecheck, lint, build or the unit tests
catches it. Adapt shapes inside the component, never at the mount site. Full reasoning in
`coding-guide.md` → *Actions are assigned, never wrapped*.

**Transitions are optimistic.** The state moves at once and the write follows; a window
that waited for a round-trip before minimizing would feel broken over wifi, and the
stakes are a window position. The rules themselves (`minimizeState`, `restoreState`,
`effectiveState`) live in `src/lib/floating` and are unit-tested without a browser.

**Enabled is app-wide, the state is per reader**, and disabled wins — an admin turning a
component off takes it off every screen, without erasing what each reader had. Adding a
new floating component is a four-step recipe in `coding-guide.md` → *The floating layer*.

**The three registered components**, worth reading in order because each adds a kind of
state the one before it didn't have:

| Id | Component | Puck shows | Own storage |
|---|---|---|---|
| `clock` | [`FloatingClock`](src/components/floating-clock.tsx) | A live analog dial | none |
| `calculator` | [`FloatingCalculator`](src/components/floating-calculator.tsx) | **The last result** | `sys_calculator_history` (migration 0095) |
| `scratchpad` | [`FloatingScratchpad`](src/components/floating-scratchpad.tsx) | **The open tab and its note count** | `sys_scratchpad_categories` + `sys_scratchpad_notes` (migration 0096) |

The layer itself only ever stores `open`/`minimized`/`closed`. Anything else a component
must remember is its own business — the calculator keeps its angle mode and last result
in user preferences and its tape in a table, and the layer knows about none of it.

The scratchpad is the case where a component's storage has **two different owners**: its
categories are household-wide (an admin arranges the tab strip in Administration ›
Display Settings › Scratchpad Categories) while its notes are per-reader, so two people
share the tabs and neither sees the other's notes. It is also the first floating
component whose content is *typed*, which is why it is the only one that autosaves —
800ms after the last keystroke, plus a flush on blur, on a tab switch and on
minimize/close, so parking the window mid-sentence loses nothing. And unlike the
calculator's fire-and-forget tape, **a failed note save is surfaced**: a dropped tape row
loses a record of something still on screen, but a dropped note save loses the reader's
own writing.

## CalculatorKeypad

**A calculator's display and keypad** — two display lines, 16 scientific keys, a 20-key
numeric pad, and optional physical-keyboard capture. Pure presentation: it takes a
`CalculatorState` and raises a key press; what a key *does* is `applyKey` in
`src/lib/calculator`.

- **Source:** [src/components/calculator-keypad.tsx](src/components/calculator-keypad.tsx)
- **Import:** `import { CalculatorKeypad } from "@/components/calculator-keypad";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `state` | `CalculatorState` | Entry, last result, error, angle mode. From `applyKey`. |
| `onKey` | `(key: CalculatorKey) => void` | Raised for every press, from a button or the keyboard. |
| `captureKeyboard?` | `boolean` | Bind physical keys. Default `false`; the floating window sets it. **Scoped to this component's subtree, never `document`** — see below. |
| `children?` | `ReactNode` | Rendered under the pad — the history tape, in the floating window's case. |
| `className?` | `string` | Merged last. |

```tsx
<CalculatorKeypad state={state} onKey={handleKey} captureKeyboard>
  <HistoryTape … />
</CalculatorKeypad>
```

**Used by:** [`FloatingCalculator`](src/components/floating-calculator.tsx).

**Registered rather than route-local** because a calculator plausibly belongs inside the
Expense module later, at which point this is already the component and the floating
window is just one of its callers.

**Notes.** Every key comes from the catalogue in `src/lib/calculator/keypad.ts` — label,
tone, what it inserts, and which physical keys trigger it — so the view is a `.map` over
a table and `keyForKeyboardEvent` reads the same list. That is what stops the on-screen
pad and the keyboard drifting apart.

**Keyboard capture is bound to the keypad's own subtree.** The floating window is
non-modal, so a `document`-level handler would swallow digits meant for the page behind
it: a reader typing in a form with the calculator open would lose every number. Anything
unmapped — Tab, the arrows, any press with Ctrl/Cmd/Alt — is left entirely alone.

**Keys are plain `<button>`s with the `.calc-key` classes, not [`Button`](#button).**
`design.md` reserves `Button`'s hard offset shadow for discrete page-level actions; 36 of
them in one panel is visually deafening. This follows `.sudoku-cell`'s precedent for a
dense grid of pressable cells — see `design.md` → *A dense grid of keys is not a row of
buttons*.

`aria-live="polite"` sits on the **result line only**. Announcing every keystroke of the
expression would make the pad unusable with a screen reader, while the answer is exactly
what a reader wants read out.

## ClockFace

The clock itself — the face, the date lines and the ISO-week chip, **with no card around
it**. Promoted out of the home screen's Clock card when the floating clock needed
the same face and the same toggles; implementing it twice would have guaranteed the two
drifted apart.

- **Source:** [src/components/clock-face.tsx](src/components/clock-face.tsx)
- **Import:** `import { ClockFace } from "@/components/clock-face";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `reading` | `ClockReading` | The server's reading of today — date, weekday, ISO week. |
| `options` | `ClockFaceOptions` | Which face (`digital` / `analog`) and what to show: date, weekday, weather. |
| `weather?` | `ReactNode` | The weather strip, **already rendered by the server**. Gated by `options.showWeather`. |
| `size?` | `"sm" \| "md"` | `"sm"` for the floating window; `"md"` is the roomier original, kept for a wider host. |
| `className?` | `string` | Merged last. |

**Used by:** [`FloatingClock`](src/components/floating-clock.tsx). It was extracted when
the home screen's Clock card and the floating clock needed the same face; that card has
since been retired, so the floating clock is the only caller today.

**Notes.** The time is client-only and starts `undefined` — a clock is the textbook
hydration mismatch, so the server sends no time and the first effect fills it in, making
the two renders identical by construction. The tick re-reads the real clock rather than
incrementing a counter, because a counter drifts and is throttled hard in a background
tab. Hand angles come from `handAngles` in `src/lib/clock`; nothing here computes one.
`aria-live="off"` on the digital face — a clock announcing itself once a second would
make the page unusable with a screen reader.

The `weather` prop is a **node, not forecast data**: this is a client component and the
weather strip is not, so taking the `WeatherForecast` would drag the whole strip into the
browser bundle to render markup that never changes.

## ShipPicture

A flat, side-on silhouette of one Battleship ship, drawn as inline SVG. All five share a
120x28 canvas, bow to the right, waterline at the same height, so they line up when shown
in a row.

- **Source:** [src/components/ship-picture.tsx](src/components/ship-picture.tsx)
- **Import:** `import { ShipPicture } from "@/components/ship-picture";`
- **Client component:** no

| Prop | Type | Notes |
|------|------|-------|
| `kind` | `"carrier" \| "battleship" \| "cruiser" \| "submarine" \| "destroyer"` | Matches `BattleshipShipKind` in `@/lib/games`. |
| `label?` | `string` | Accessible name. Omit when the ship's name is printed beside it — it is then decorative and `aria-hidden`. |
| `className?` | `string` | Merged last. Set the **width** (`w-16`) and colour (`text-ink`, `text-brass`) here. |

**Used by:** [`GameBattleshipView`](src/app/(protected)/modules/[slug]/game-battleship-view.tsx) —
the placement ship picker and the two fleet-status lists.

**Notes.** Filled with `currentColor`, so it follows the theme through the caller's text
class. Not an icon slot: a ship is a game piece, not a place, like the ✕ and miss dot.
Responsive by size alone — the caller picks a smaller width under `max-lg:`.

## Comments

**A note or instruction parked next to a feature.** A small accent glyph; pressing it opens
the text in a dialog. Reach for this when a control needs
explaining but the explanation isn't worth permanent screen space — the mark costs a line
of nothing, where the same copy inline pushes the feature itself down the page.

- **Source:** [src/components/comments.tsx](src/components/comments.tsx)
- **Import:** `import { Comments } from "@/components/comments";`
- **Client component:** yes (it owns whether the dialog is open)

| Prop | Type | Notes |
|------|------|-------|
| `title` | `string` | The dialog heading, **and** the mark's accessible name when there's no visible `label`. |
| `content` | `ReactNode` | The note. `ReactNode` not `string`, so it can carry a list or emphasis; a plain string is the common case. |
| `label?` | `string` | Text beside the glyph. **Unused today** — every mark is glyph-only, with `title` as the hover hint. |
| `icon?` | `"info" \| "note" \| "clip"` | Default `"info"` — the circled "i", the near-universal mark for "explanatory text lives here". `"note"` (sticky note) and `"clip"` (paper clip) are for content that's genuinely a jotting or an attachment rather than an explanation. |
| `size?` | `"sm" \| "md"` | Dialog width, forwarded to `Modal`. Default `"sm"`. |
| `className?` | `string` | Merged last. |

```tsx
<Comments
  title="Explanation"
  content="Positions can be typed in by hand or imported from a broker CSV."
/>
```

Glyph-only, beside a heading — `title` is the accessible name, so nothing is lost:

```tsx
<h2 className="flex items-center gap-2 font-display text-lg text-ink">
  Next-day actions
  <Comments title="How the scan works" content={<ScanNotes />} />
</h2>
```

**Used by:** the long instructions only — short notes moved to [`PopUpHint`](#popuphint)
(2026-12-22). Journal → Calendar *Using the calendar*
([journal-calendar-view.tsx](<src/app/(protected)/modules/[slug]/journal-calendar-view.tsx>)),
the entry encryption explainer in the editor and viewer
([journal-entry-editor.tsx](<src/app/(protected)/modules/[slug]/journal-entry-editor.tsx>),
[journal-viewer.tsx](src/components/journal-viewer.tsx)), Classroom's attendance
instructions ([classroom-section.tsx](<src/app/(protected)/modules/[slug]/classroom-section.tsx>)),
Music → Magic ([music-section.tsx](<src/app/(protected)/modules/[slug]/music-section.tsx>)),
and DataGrid's "Select" help in the wide grid and both compact layouts.

**Notes:** the mark is a **bare `text-brass` glyph** — no fill, no padding, no border, and
**not** a `Button`. This is an aside beside a heading, so anything that boxed it would read
as the section's own control; it used to be a `bg-brass-soft` badge and that was too heavy
next to a title and far too heavy in a stat tile's corner. Hover/focus deepens it to
`text-ink` rather than adding a fill. It inherits every dialog behaviour from
[`Modal`](#modal) (Escape, overlay click, focus trap, scroll lock), so don't add key
handling here.

**Don't pass a `className` that re-adds padding or a background.** The whole point is that
the glyph occupies almost no layout, and a caller that boxes it back up reintroduces the
problem for every other call site's benefit of none.

**Below 1024px:** the visible mark stays 14px (`h-3.5 w-3.5`), but an `after:` pseudo-element
gives it a **44×44 hit area** that costs no layout, so a thumb gets a comfortable target
while neighbouring controls aren't pushed around. `lg:after:hidden` removes it for a
pointer — an invisible box that much larger than its glyph would otherwise swallow clicks
aimed at whatever sits beside it. `Modal`'s `sm` is `w-full max-w-md`, which fits a 390px
screen.

All three glyphs come from [`tree-icons.tsx`](src/components/tree-icons.tsx) — `info` was
already there for Admin's About page; `note` and `clip` were added alongside this component
rather than living in it, so they're available to `SectionPanel` and anything else using
`TreeIcon` and the app keeps exactly one glyph registry.

---

## HeroSearch

**The search button in a one-screen module's hero row**, right after `≡` (the
`heroActions` slot, `new_module_ui.md` §1c). The magnifier opens a field inline that grows
into the hero's free space; Enter navigates to `targetHref?<param>=<term>`, so results land
on the section that already shows them. It never searches anything itself. Escape or the
magnifier again closes it. Created 2026-12-26 from the Journal's own search, which it
replaced.

- **Source:** [src/components/hero-search.tsx](src/components/hero-search.tsx)
- **Import:** `import { HeroSearch } from "@/components/hero-search";`
- **Client component:** yes (open state, `useRouter`)

| Prop | Type | Notes |
|------|------|-------|
| `targetHref` | `string` | The results page, no query string: `/modules/documents`. |
| `param` | `string`? | The query param the target reads. Default `"search"`. |
| `extraParams` | `Record<string, string>`? | Params the target needs alongside the term (`{ view: "all-songs" }`). |
| `placeholder` | `string` | Say what gets searched. |
| `label` | `string` | Accessible name and tooltip: "Search documents". |

```tsx
<HeroSearch targetHref="/modules/documents" placeholder="Search titles and descriptions…" label="Search documents" />
```

Returns a **fragment**: the button and the form are separate flex items of the hero row, so
on a phone the open form alone drops to its own line (`max-lg:order-last
max-lg:basis-full`) while the button stays beside the name. Use it only inside
`OneScreenFrame`'s hero, through `OneScreenShell`'s `heroActions`.

**The target must follow the URL.** If its search box keeps the term in a `useState` seeded
from a prop, a hero search made while that tab is open changes the results but leaves the
old text showing; resync on prop change (Documents' `syncedSearch`).

**Used by:** My Journal (→ Entries), Document Library (→ home tab), Video Library (→ home tab), Clips (→ home tab), Code Library (→ home tab), Music Library (→ All Songs, `param="q"`).

---

## CaptureMenu

**"+ Capture": the one-screen home's primary action.** A brass button that opens a small
menu of places to write something new (journal entry, to-do, clip, expense, document).
Each entry is a plain link to the module's own existing form; nothing is created here.
Closes on a pick, Escape or a click outside. Created 2026-12-28 for the one-screen home
(`home_screen_layout`, migration 0220).

- **Source:** [src/components/capture-menu.tsx](src/components/capture-menu.tsx)
- **Import:** `import { CaptureMenu } from "@/components/capture-menu";`
- **Client component:** yes (open state)

| Prop | Type | Notes |
|------|------|-------|
| `items` | `{ id, label, moduleName, href }[]` | The caller filters to modules the reader can open. Empty draws nothing. |
| `label?` | `string` | Button text on desktop. Default `"Capture"`. Below 1024px only the + shows. |
| `className?` | `string` | On the wrapper. |

**Used by:** the one-screen home's hero, through `OneScreenFrame`'s `heroPrimaryAction`
([home-one-screen-shell.tsx](<src/app/(protected)/home-one-screen-shell.tsx>)).

---

## SystemTile

**One system on the one-screen home's Today tab**: name, tagline, one live figure, and the
system's modules as chips. The upper block links to the system's tab (`/systems/<id>`);
each chip links straight to its module. The two links are never nested. The colour is a
**tint key**, drawn with the same `.clip-tint-*` classes as the Control Center's panels.
Created 2026-12-28.

- **Source:** [src/components/system-tile.tsx](src/components/system-tile.tsx)
- **Import:** `import { SystemTile } from "@/components/system-tile";`
- **Client component:** no

| Prop | Type | Notes |
|------|------|-------|
| `name`, `tagline` | `string` | From `HOME_SYSTEMS`. |
| `tint` | `TintColor \| ""` | `""` is the plain surface (Everything else). |
| `icon` | `ReactNode` | The rendered `homescreen_system_<id>` slot. |
| `href` | `string` | The system's tab. |
| `headline`, `detail`, `tone?` | `string`, `string`, `"up" \| "down"` | From `describeSystemGlance` in `src/lib/home-dashboard/glance.ts`. Never word them in the caller. |
| `modules` | `{ slug, name, href }[]` | Already access-filtered. |
| `className?` | `string` | Merged last. |

**Used by:** [one-screen-home.tsx](<src/app/(protected)/one-screen-home.tsx>), in a
`grid-cols-3 max-lg:grid-cols-1` grid.

---

## AttentionStrip

**One row of chips for what needs the reader**, replacing the classic home's stacked
security banners on the one-screen home. Draws nothing for an empty list, so a quiet day
has no strip. Chips are links (Review), not dismissable: each clears when the thing behind
it is reviewed, the banners' rule. Items come from `buildAttentionItems` in
`src/lib/home-dashboard/attention.ts`. Created 2026-12-28.

- **Source:** [src/components/attention-strip.tsx](src/components/attention-strip.tsx)
- **Import:** `import { AttentionStrip } from "@/components/attention-strip";`
- **Client component:** no

| Prop | Type | Notes |
|------|------|-------|
| `items` | `{ id, tone: "danger" \| "warning", text, actionLabel, href }[]` | Most urgent first. |
| `className?` | `string` | Merged last. |

**Used by:** [one-screen-home.tsx](<src/app/(protected)/one-screen-home.tsx>).

---

## PopUpHint

**A short hint behind a small 3D green dot.** Rest the pointer on the dot and the hint pops
up beneath it; move off the dot and it's gone — nothing to close. The hover twin of
[`Comments`](#comments): same props, same place beside a heading. Choose `PopUpHint` for
a note of up to a paragraph or so; if it outgrows the bubble anyway, the bubble ends in
**More…**, which opens the whole text in a dialog. Choose `Comments` for genuine
instructions (step lists, a dozen bullets) that are always going to be read in a dialog.

- **Source:** [src/components/popup-hint.tsx](src/components/popup-hint.tsx)
- **Import:** `import { PopUpHint } from "@/components/popup-hint";`
- **Client component:** yes (it owns whether the bubble is showing)

| Prop | Type | Notes |
|------|------|-------|
| `title` | `string` | The bubble's heading, the More… dialog's heading, **and** the dot's accessible name. |
| `content` | `ReactNode` | The hint. A plain string is the common case; `"\n\n"` in a string shows as a paragraph break. |
| `align?` | `"start" \| "end"` | Which way the bubble extends. Default `"start"` (left edge on the dot, grows right) — right for a dot beside a heading. `"end"` for a dot near the right edge (the Investments stat tiles). Either way it's kept on screen. |
| `size?` | `"sm" \| "md"` | Width of the More… dialog, forwarded to `Modal`. Default `"sm"`. |
| `className?` | `string` | On the wrapper, merged last. |

```tsx
<PopUpHint
  title="About"
  content="This card shows what happened on today's date in earlier years."
/>
```

**Used by:** the home screen's Today In History card
[today-in-history-widget.tsx](<src/app/(protected)/today-in-history-widget.tsx>), in
`CollapsibleCard`'s `titleAction` slot — the combination to copy for a dashboard card: the
dot stays reachable while the card is collapsed, and touching it doesn't toggle the card.
Also every short note that used to be a `Comments` mark (2026-12-22): the Random Journal
card, Journal → Calendar Import and Log entries *About*, Investments → Daily Glance,
the refresh control and the dashboard stat tiles, Admin → Locations manager (both notes),
Attendance home, and every DataGrid column `hint` (wide header and all three compact
layouts). And `OneScreenFrame`'s hero (2026-12-26): every one-screen module's description
sits behind a dot beside its name, titled "About <module>".

**Behaviour, by input:**
- **Mouse:** enter opens, leave closes. Leaving the dot closes the bubble **even when the
  pointer moves onto the bubble** — the bubble is `pointer-events-none` so it can never
  hold itself open. Clicking does nothing extra. *Exception: a cut-off bubble (below).*
- **Keyboard:** focus opens (only on `:focus-visible`, so a mouse click doesn't), blur closes.
  Enter on a cut-off hint's dot opens the More… dialog.
- **Touch (below 1024px, or any touchscreen):** there is no hover, so a tap toggles; a tap
  outside or Escape closes, via [`useDismissable`](src/components/use-dismissable.ts). The
  12px dot gets the same costless 44×44 `after:` hit area as `Comments`, dropped at `lg:`.
  The bubble is `max-w-72`, capped at `calc(100vw - 1rem)` narrow. Scrolling closes it.

**Too long to fit — More….** The text is capped at `max-h-60` (15rem). Overflow is
*measured* when the bubble opens, not guessed from the length. When it overflows, the
bubble ends in a **More…** link that opens the whole text in a [`Modal`](#modal)
(`size` sets its width), and pressing the dot itself does the same. To make that link
reachable, a cut-off bubble takes the pointer: leaving the dot gives a 200ms grace to
cross onto the bubble, and leaving the bubble closes it. A hint that fits is unaffected.
`useDismissable`'s `also` option is what keeps a tap on the portalled bubble from
counting as "outside".

**Placement.** The bubble is portalled to `<body>` and `position: fixed` from the dot's
rect, so DataGrid's `overflow-hidden` frame and `overflow-auto` scroller can't clip it. It
opens below the dot, flips above when there's no room, and is clamped inside the viewport's
side edges. `z-[60]`, above `Modal`'s `z-50`.

**Notes:** the dot's green is a **literal emerald radial gradient**, not a theme token —
the same exception `design.md` makes for semantic red/green, since no theme defines a
green. It is drawn in CSS, so it is **not an icon slot**. The bubble is **always solid** so
it reads over card text: its `.popup-hint-surface` class (in `globals.css`) is
`--paper-raised`, which every theme stores as opaque hex, and the Glass theme, whose
`--paper-raised` is translucent, overrides it with an opaque equivalent. Text and border
use tokens (`border-line`, `text-ink`, `text-muted`).

---

## FolderBrowser

A modal that picks a folder **on the server**, walking one level at a time.

Use it beside a text box wherever a reader has to supply a server-side path — a receipt
root, a backup destination. Pair it with a "Check access" button: a path that exists is
not the same as a path the server can write to, and on an SMB share or a Synology ACL
`access(W_OK)` can report writable for a folder that then refuses the write.

**Why a custom dialog and not a file input:** a browser file dialog never hands the page a
real path, and the folder being chosen has to be one the *server* can reach anyway. The
reader's own filesystem is not the subject.

A **filter box** under ↑ Up narrows the current level's folders as you type — every word
must appear in the name, any case (the same `matchesFilter` as
[`ServerFileBrowser`](#serverfilebrowser)). It is cleared on every navigation, and shows
"N of M folder(s) match" while it holds text.

- **Source:** [src/components/folder-browser.tsx](src/components/folder-browser.tsx)
- **Import:** `import { FolderBrowser } from "@/components/folder-browser";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `startPath` | `string` | Where the dialog opens. Blank starts at the server's filesystem root. |
| `onBrowse` | `(path: string) => Promise<FolderBrowserResult>` | Lists one folder. **Supplied by the caller** so the component is tied to no module — pass your screen's own server action, which keeps its `requireAdmin()` at the boundary. |
| `onPick` | `(path: string) => void` | The chosen folder. The dialog does not close itself; the caller does. |
| `onCancel` | `() => void` | Dismissed without choosing. |
| `hint?` | `string` | One line under the list, for a caller that needs to say what *kind* of folder is wanted. Omit when the screen already makes it obvious. |
| `multiple?` | `true` | **Tick several folders** instead of choosing one (2026-12-17). Each row grows a tick box beside the name (the name still opens the folder); ticks survive walking between levels; "Tick all shown" ticks the filter's matches. Replaces `onPick` with `onPickMany`. |
| `onPickMany` | `(paths: string[]) => void` | With `multiple`: every ticked full path, in tick order. The dialog does not close itself. |
| `lockedPaths?` | `readonly string[]` | With `multiple`: full paths shown ticked, disabled and marked "queued" — already chosen elsewhere. Compared without a trailing separator. |
| `pickManyLabel?` | `(count: number) => string` | With `multiple`: the footer button's text; default "Use N folders". |

The props are a union: without `multiple` it is the one-folder dialog it always was, so
existing callers are untouched. Narrow: in `multiple` mode the tick box and rows grow
taller tap targets.

```tsx
{isBrowsing && (
  <FolderBrowser
    startPath={path}
    onBrowse={browseBackupFoldersAction}
    onCancel={() => setIsBrowsing(false)}
    onPick={(picked) => {
      setPath(picked);
      setIsBrowsing(false);
    }}
  />
)}

{isTicking && (
  <FolderBrowser
    multiple
    startPath={parent}
    onBrowse={browseIntakeSourceFoldersAction}
    onCancel={() => setIsTicking(false)}
    onPickMany={(paths) => queue(paths)}
    lockedPaths={alreadyQueued}
    pickManyLabel={(count) => `Add ${count} to queue`}
  />
)}
```

**Call sites:** Household → Configuration (the HSA receipt root) and Administration →
Configuration → Backup Data (both backup folders), Administration → Configuration →
Application (the Camera Roll Sorter and File Center roots and the Code Tester's VR video folder), Tools → File Center (the copy / move / zip destination, confined to its root), and Tools → Camera Roll Sorter (source and
target — its browse action is confined to that root and returns `parent: null` there),
and Administration → Code Tester → VR Video (confined to the VR video folder app setting; its
action also returns the folder's `.mp4` files, which the dialog ignores and the card lists),
Documents → Configuration, and Video Library → Configuration and its intake folder picker.
`multiple`: Video Library → Intake → Intake from a folder → "Queue several folders…".

## LogWindow

**A card of log lines for a running job** — what it did, newest at the bottom, in its own
scroll that follows the newest line. Each line has an optional time (shown as the local
time of day) and a tone: `info` (muted), `success` (✓) or `warning` (!). The palette has
no red or green, so the tone is a mark plus ink weight and reads the same in every theme.

Use it where a batch would otherwise pop a toast per item. Pure presentation: the caller
owns the lines (and where they persist) and decides when to clear them.

- **Source:** [src/components/log-window.tsx](src/components/log-window.tsx)
- **Import:** `import { LogWindow } from "@/components/log-window";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `lines` | `readonly LogWindowLine[]` | `{ at?: string; tone?: "info" \| "success" \| "warning"; text: string }`. `at` is ISO 8601; omit it for no time column. |
| `title?` | `string` | The heading and the region's accessible name. Default "Log". |
| `emptyText?` | `string` | Shown with no lines. Default "Nothing logged yet." |
| `onClear?` | `() => void` | When given, the header grows a **Clear log** button. |
| `bare?` | `boolean` | Drops the card chrome and heading (count and Clear stay) — for a log inside a card the caller draws, e.g. the intake Queue card's Log tab. Default `false`. |
| `className?` | `string` | Merged last. |

The list is `role="log"` with `aria-live="polite"`. Narrow: full width, a shorter scroll
box (`max-lg:max-h-48`), long lines wrap rather than scroll sideways.

```tsx
<LogWindow title="Queue log" lines={queue.log} onClear={() => update(clearIntakeQueueLog)} />
```

**Call sites:** Video Library → Intake (the queue panel's log) and Video Library → File a
video while an intake queue runs (under the "Video n of N" bar).

## VirtualFileList

**A file manager's list that stays fast at tens of thousands of rows.** Only the rows in
view, plus a margin, are in the DOM, positioned inside a spacer as tall as the whole list;
fixed row heights make that cheap. Reach for it when a folder can be large (a camera roll,
a share's top level). For picking a few files inside a root, `ServerFileBrowser` is
simpler.

Pure presentation: the caller sorts, filters and formats; the list owns only selection
gestures — click selects one, Ctrl/⌘-click toggles, Shift-click selects a range, the tick
boxes toggle, and the keyboard does ↑/↓ (Shift extends), Space, Enter (open) and Ctrl+A.

- **Source:** [src/components/virtual-file-list.tsx](src/components/virtual-file-list.tsx)
- **Import:** `import { VirtualFileList } from "@/components/virtual-file-list";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `items` | `VirtualFileListItem[]` | `{ id, name, isFolder, icon, sizeLabel, modifiedLabel, typeLabel, muted? }`, already sorted and formatted. **Memoise it**: a new array is treated as a new list (scroll and cursor reset). |
| `selectedIds` | `ReadonlySet<string>` | Selection, by `id`. |
| `onSelectionChange` | `(next: Set<string>) => void` | Raised with the whole new selection. |
| `onOpen` | `(item) => void` | Double-click, Enter, or (narrow) a tap — on the row, or only on the name when tick boxes show. |
| `showCheckboxes?` | `boolean` | Default `false`: no tick-box column. Turn it on for a "Select" mode. |
| `sortKey` / `sortAscending` | `"name" \| "size" \| "modified" \| "type"` / `boolean` | Which header shows the arrow. |
| `onSortChange` | `(key) => void` | A header was clicked; the caller re-sorts. |
| `highlight?` | `string[]` | Words marked in names (the filter's words). |
| `emptyText?` | `ReactNode` | Shown when `items` is empty. |
| `ariaLabel` | `string` | The listbox's name. |
| `onItemPreview?` | `(item \| undefined, anchor?) => void` | Asks the caller to show a preview of a row (`item` and `{ x, top, bottom, pointer }`, viewport px) or hide it (`undefined`). A **mouse** resting on a row for 250ms asks; a **finger** held still on a row for 500ms asks, and the tap its lift would make is swallowed so the row doesn't open. Leaving, lifting, scrolling or a new `items` hides it. Every row is offered; the caller ignores the ones it can't preview. Draw it with [`HoverThumbnail`](#hoverthumbnail). Default: off, and none of the pointer handlers are attached. |
| `className?` | `string` | Merged last. |

**Narrow:** rows grow from 36px to 48px and the Modified and Type columns drop out. Without
tick boxes a tap on the row opens it; with `showCheckboxes` a tap on the row toggles its
tick (no Ctrl key on a phone) and a tap on the name opens it. The list scrolls inside
`65vh` (`60vh` narrow).

**Keep the layout above it still.** Nothing above the list may appear or resize when the
selection changes: the first click of a double-click selects, and a bar popping in pushes
the rows down so the second click opens the row above. File Center keeps its action bar
always shown, disabled when empty.

**Call sites:** Tools → File Center
([tools-file-center-view.tsx](src/app/(protected)/modules/[slug]/tools-file-center-view.tsx));
Picture Gallery → Picture Browser, with `onItemPreview`
([gallery-picture-browser-view.tsx](src/app/(protected)/modules/[slug]/gallery-picture-browser-view.tsx)).

## HoverThumbnail

**A small picture popped up beside a list row** — "what is this file?" at a glance,
without opening it. Pair it with `VirtualFileList`'s `onItemPreview`, which decides when
it shows; this only places the card and covers the moment before the image arrives
("Loading…", then the picture, or "No preview" when the URL fails).

Portalled to `<body>` with `position: fixed`, like [`PopUpHint`](#popuphint), so the
list's `overflow-auto` can't clip it. It ignores the pointer. It is **not** a shell
floating surface (design.md → *The floating layer*): it belongs to one row and lives only
while that row is pointed at. A mouse gets it below the row, just right of the pointer; a
finger gets it **above** the row, centred on the touch, where the hand isn't. Either flips
when there's no room and is clamped inside the viewport's sides.

- **Source:** [src/components/hover-thumbnail.tsx](src/components/hover-thumbnail.tsx)
- **Import:** `import { HoverThumbnail } from "@/components/hover-thumbnail";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `src` | `string` | The picture — a **thumbnail** URL, never the multi-MB original. |
| `alt` | `string` | Accessible name, also the caption under the picture (usually the file name). |
| `anchor` | `{ x, top, bottom, pointer: "mouse" \| "touch" }` | Viewport px: the pointer's x and the row's edges. `VirtualFileList`'s preview anchor has the same shape. |
| `size?` | `number` | Edge of the square picture area. Default `200`. |
| `className?` | `string` | Merged last. |

**Narrow:** the same card; only how it is summoned changes (a hold rather than a rest).

**Call sites:** Picture Gallery → Picture Browser
([gallery-picture-browser-view.tsx](src/app/(protected)/modules/[slug]/gallery-picture-browser-view.tsx)).

## ServerFileBrowser

**Ticks files on the server**, walking folders inside one root — the file-picking sibling
of [`FolderBrowser`](#folderbrowser), which only picks folders.

**Inline, not a modal:** a folder of a few hundred files needs the page's room and a
filter box, and the caller shows what was ticked right below it. A breadcrumb (every step
opens that level) and **↑ Up** navigate; Up is disabled when the listing's `parent` is
`null`, so a caller that answers `null` at its root keeps the reader inside it. The
filter matches **every word**, any case, against folder and file names. Ticks are kept in
**tick order** (numbered 1., 2., … when there are several) and **cleared on every
navigation** — a selection always belongs to one folder.

- **Source:** [src/components/server-file-browser.tsx](src/components/server-file-browser.tsx)
- **Import:** `import { ServerFileBrowser } from "@/components/server-file-browser";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `startPath` | `string` | Where it opens, in the caller's own path form (the Video Library's is relative to its intake folder, `""` = the top). |
| `onBrowse` | `(path: string) => Promise<ServerFileBrowserResult<F>>` | Lists one folder: `{ path, parent, folders, files }`. **Supplied by the caller** — pass your screen's own server action, which keeps its access check at the boundary. |
| `onSelectionChange` | `(folder: string, files: F[]) => void` | Raised on every tick, untick and navigation, with the ticked files in tick order. |
| `rootLabel?` | `string` | The breadcrumb's first step. Default `Top`. |
| `multiple?` | `boolean` | Default `true`. `false` renders radio buttons — one file at a time. |
| `renderDetail?` | `(file: F) => ReactNode` | A muted line under each name — its size, what the caller found for it. The component imports no lib, so a size is formatted here by the caller. |
| `renderAction?` | `(file: F, folder: string) => ReactNode` | A control at the right end of a file's row (Intake → Short videos' ▶ preview), given the folder shown. It sits **beside** the row's label, not inside it, so pressing it never ticks the file. |
| `emptyText?` | `string` | Shown for a folder with no files and no sub-folders. |
| `selectAll?` | `boolean` | Default `false`. Shows **Tick all shown (N)** and **Untick all** above the list (with `multiple`). "Shown" is what the filter lets through, added in list order after any ticks already made. |
| `numberTicks?` | `boolean` | Default `true`. `false` drops the 1., 2., … marks, for a caller to whom tick order means nothing. |
| `reloadKey?` | `number` | Change it to re-read the folder shown (ticks cleared) — after the caller moved some of its files away. |
| `className?` | `string` | Merged last. |

`F` is the caller's file type; it only needs `fileName`.

```tsx
<ServerFileBrowser<IntakeBrowseFile>
  startPath=""
  rootLabel="Intake folder"
  onBrowse={browseIntakeFilesAction}
  onSelectionChange={(path, files) => { setFolder(path); setPicked(files); }}
  renderDetail={(file) => `${formatBytes(file.byteSize)} · ${file.nfoFileName ?? "no .nfo"}`}
/>
```

**Narrow:** rows go full width with a taller tap target and a bigger tick box; the list
scrolls inside `60vh`; the breadcrumb wraps.

**Call sites:** Video Library → Intake → Pick files on the NAS
([video-library-intake-pick.tsx](src/app/(protected)/modules/[slug]/video-library-intake-pick.tsx)),
and → Short videos (several at once), with `selectAll`, `numberTicks={false}` and
`reloadKey`
([video-library-intake-shorts.tsx](src/app/(protected)/modules/[slug]/video-library-intake-shorts.tsx)).

## PopUpVideoPlayer

**A quick look at one video file, over the page** (2027-01-01). A `Modal` holding a
`<video>` and its own toolbar: ⏪ back 10 s · ▶/⏸ · ⏩ forward 10 s · a progress bar you
click or drag to jump · `current / total` (`10:55 / 1:20:44`, `formatPlaybackClock` in
`src/lib/video/playback-clock.ts`) · ⛶ browser full screen on the player box, so the
toolbar stays with it. The ✕ in the upper right, Escape and an overlay click close it.
Keys while it has focus: Space play/pause, ← / → ±10 s.

```tsx
{previewFile && (
  <PopUpVideoPlayer file={previewFile} size="small" autoPlay={previewAutoplay} onClose={() => setPreviewFile(undefined)} />
)}
```

| Prop | Type | Meaning |
|------|------|---------|
| `file` | `string` | The file's **full server path** — same contract as `VideoPlayer`. Streams from `/api/video/stream`, which only serves files inside a configured video root the viewer may open. |
| `size?` | `"small" \| "medium" \| "large" \| "fullscreen"` | Maps to Modal's `sm` / `md` / `lg` / `full`. Default `"medium"`. |
| `autoPlay?` | `boolean` | Start playing as soon as it opens. Default `false`. |
| `title?` | `string` | Window title; defaults to the file's name. |
| `onClose` | `() => void` | The caller stops rendering it. |
| `className?` | `string` | Merged onto the window. |

**Not `VideoPlayer`:** that one takes over the whole window (or a headset), with parts,
resume and VR. Use this for a preview. A file the browser can't decode, or the server
refuses, shows an error line in the window rather than a blank box.

**Narrow:** Modal makes every size near full width below 1024px; buttons grow to tap size
and the progress bar takes a row of its own.

**Used by:** Video Library → Intake → Short videos (several at once), each row's ▶
(`size="small"`, `autoPlay` from Configuration → Playback → "Autoplay when preview video
file").

## VideoPlayer

**THE video player.** A button that plays one video file from the server (`.mp4`, `.m4v`, `.mov`, `.mkv`, `.webm`: `VIDEO_CONTAINERS` in `src/lib/video/formats.ts`, V19), regular or VR. Two
inputs, the file's full server path and its mode:

```tsx
<VideoPlayer file="/volume1/MEDIA/VIDEO/Trips/Alps_180_LR.mp4" mode="sbs-180" />
```

Pressing it streams the file from `/api/video/stream` (HTTP Range, so multi-GB files start
at once and seek) and plays it full-window:

| `mode` | Headset browser on HTTPS | Anywhere else |
|--------|--------------------------|---------------|
| a VR layout (`sbs-180`, `tb-360`, `mono-360`, `sbs-360`, `mono-180`) | WebXR **immersive** session; the trigger pauses | drag or tilt to look, scroll to zoom |
| `flat` | the video, browser full screen | the video, browser full screen |

**The controls (2026-12-05).** Outside a headset there is one toolbar along the bottom:
⏪ 10 s · play/pause · ⏩ 10 s, ⏮ / ⏭ between parts (when `parts` is passed), the seek
bar, the time, "Part n of m", and ✕. It **hides 3 s after playback starts** (and after
each use), stays while paused, and **comes back only when the pointer — or a tap —
reaches the lower-right quarter of the screen** (Min's call: corner only, so watching or
dragging a VR sphere never pops it up). Keys: Space pause, ← / → ±10 s, Escape exit.
A window playback asks for **browser full screen**; leaving full screen by any route
(Escape, the browser's control) closes the player. In a headset the toolbar stays on the
page for whoever is at the screen, and the controls are drawn **into the scene**
(2026-12-06): **trigger pauses**, and pausing stands a seek bar for the current file in
front of the viewer with a ray from each controller — trigger aimed at the bar jumps
there, trigger elsewhere plays/pauses; a **thumbstick flick left/right skips ±10 s** (and
flashes the bar); **thumbstick up/down zooms** 1× to 1.5× (2026-12-07); **a thumbstick
press resets to 1×**; **grip exits**. A headset's field of view can't be changed from a
page, so this zoom warps the sphere around where the viewer was looking when it began,
and keeps that anchor while zoomed so head turns don't make the picture swim. The
window's scroll-wheel zoom is unchanged. The aim-to-time and flick maths are the pure `vrSeekTarget` /
`vrThumbstickFlick` in [src/lib/code-test/vr-video.ts](src/lib/code-test/vr-video.ts).

Modes are `VIDEO_MODES` in [src/lib/video/formats.ts](src/lib/video/formats.ts);
`guessVrFormatFromName` reads the usual file-name markers.

**The server decides what may play.** The file must sit inside a configured video root
whose access the viewer passes ([src/lib/video/roots.ts](src/lib/video/roots.ts),
`resolveVideoRoots`): the Code Tester's folder (admins) and the Video Library's library and
intake folders (its module grant). **A new feature that plays video adds its root there**,
with `{ kind: "module", slug }` access, and needs no route of its own. A file outside every
root plays as a video error (a 404) in the log.

- **Source:** [src/components/video-player.tsx](src/components/video-player.tsx)
- **Import:** `import { VideoPlayer } from "@/components/video-player";`
- **Client component:** yes. Imports one value from lib, the pure `videoStreamUrl`, so
  the route's address lives in one place.

| Prop | Type | Notes |
|------|------|-------|
| `file` | `string` | The full server path. `""` disables the button. |
| `parts?` | `string[]` | Every part of a split video, full paths in play order, `file` among them. Playback starts at `file` and runs on into the next part by itself. |
| `mode` | `VideoModeId` | `flat` or a VR layout. |
| `label?` | `string` | Defaults to "Play in VR" for a VR mode, "Play" for flat. |
| `disabled?` | `boolean` | |
| `onStart?` | `() => void` | Pressed; playback is starting. |
| `onEvent?` | `(event) => void` | One log line: metadata loaded, first frame (ms after the click), buffering, a video error with its code, the headset session. |
| `onFinished?` | `(summary) => void` | The viewer left. Time to first frame, buffering count, dropped/total frames. |
| `className?` | `string` | On the button's wrapper. Full-width under `max-lg:`. |

**Call sites:** Administration → Code Tester → VR Video; Video Library → Intake (Preview)
and Albums (Play album). The Video Library's route-local `VideoLibraryPlayButtons` (Home
screen, Video Tree, Favorites, each video in an album) uses `useVideoPlayback` instead, as
does Video Review's per-row ▶ preview (`video-library-review-row-actions.tsx`: one file, no
resume save).

### useVideoPlayback (same file)

The same playback **without the button**, for a caller that starts it from its own
controls. The Video Library uses it for "Resume where you left off?", whose Resume / Start
over buttons start playback (migration 0201). `VideoPlayer` is a button over this hook.

```tsx
const playback = useVideoPlayback({ parts, mode, onPosition, onFinished });
// in a click handler, synchronously:
playback.play(file, startAtSeconds);
// somewhere in the tree:
{playback.player}
```

| Option / result | Type | Notes |
|---|---|---|
| `parts?`, `mode`, `onEvent?`, `onFinished?` | as `VideoPlayer` | |
| `onPosition?` | `(position) => void` | `{ partIndex, positionSeconds, durationSeconds }` every 15 s while playing, on each pause, and once on leaving. Never before the file's metadata is in. |
| `onBookmark?` | `({ partIndex, positionSeconds, durationSeconds, note }) => Promise<boolean>` | Offers bookmarking. In the window, a 🔖 toolbar button pauses and asks for a note in a box **inside** the player, since anything outside it can't be seen in full screen; Save resumes. In a headset the **A / X** button saves at once with no note. Resolve `true` when saved; the player confirms for a moment. While the box is open, keys type into it, and Escape closes the box, not the player. |
| `play(file, startAtSeconds?, startNote?)` | function | **Call it synchronously from a click**, for the same reason as `beginVrPlayback`. `startNote` (`{ text, seconds }`) shows over the picture once playback starts. In a headset it's drawn into the scene above eye level. |
| `isPlaying`, `isVr` | `boolean` | |
| `player` | `ReactNode` | The stage while playing, else `null`. Render it. |

### VrVideoPlayer (internal to VideoPlayer)

The full-screen stage `VideoPlayer` opens: a three.js sphere, or the bare video for
`layout="flat"`, at `z-[100]` like `BusyOverlay` (a player, not a floating surface). Built
on `three`, imported by this file only. **Use `VideoPlayer` instead**; render this
directly only when the click handling must be your own, because the click has to call
`beginVrPlayback(src, immersive, lookAround, startAtSeconds)` first, synchronously:
`requestSession()` and a `play()` with sound both need the gesture, which an `await` or a
render can spend. `startAtSeconds` (default 0) starts part-way in, for a resume. The
player's optional `onPosition`, `onBookmark` and `startNote` props are what
`useVideoPlayback` passes through.

It also exports `readVrBrowserCapabilities({ codecString, width, height, frameRate,
bitrateMbps })`, which asks the browser what it can decode (`decodingInfo`,
`canPlayType`, WebGL's max texture size, `isSessionSupported`); feed it to
`judgeVrPlayback` in `src/lib/code-test` for the Code Tester's verdict.

- **Source:** [src/components/vr-video-player.tsx](src/components/vr-video-player.tsx)

## VideoIntakePreviewSummary

The **"Intake Preview Summary"** card (2026-12-17): what an intake pick found, as label /
value rows, with a nested **"Video Preview"** `CollapsibleCard`, **collapsed by default**,
holding an inline `<video controls>` of the source file. Several parts get a part picker.
The outer card is a `CollapsibleCard` with `defaultOpen`.

```tsx
<VideoIntakePreviewSummary
  heading={summary.folderName}
  rows={[{ label: "Video ID", value: "ABP-073" }, { label: ".nfo", value: "ABP-073.nfo" }]}
  previewSources={[{ label: "ABP-073.mp4", path: "/volume1/intake/ABP-073.mp4" }]}
  previewUnavailableText="Preview only plays folders inside the intake folder."
>
  <Button variant="primary" href={href}>File it</Button>
</VideoIntakePreviewSummary>
```

Plays through `/api/video/stream`, so **a path must sit inside a configured video root**
(`resolveVideoRoots`); the caller filters with `locateVideo` and passes an empty
`previewSources` plus `previewUnavailableText` otherwise. Nothing streams until Video
Preview is opened (a closed `CollapsibleCard` unmounts its body), then `preload="metadata"`.
A container the browser can't decode (`.mkv`, often) shows the browser's own error.

- **Source:** [src/components/video-intake-preview-summary.tsx](src/components/video-intake-preview-summary.tsx)
- **Import:** `import { VideoIntakePreviewSummary } from "@/components/video-intake-preview-summary";`
- **Client component:** yes. Imports one value from lib, the pure `videoStreamUrl`.
- **Narrow screens:** rows stack to one column; the player is full width and `playsInline`.

| Prop | Type | Notes |
|------|------|-------|
| `heading?` | `ReactNode` | A line above the rows (the folder name). |
| `rows` | `{ label; value: ReactNode }[]` | The `<dl>` rows, in order. `label` is the key. |
| `previewSources` | `{ label; path }[]` | Playable parts as full server paths. Empty → `previewUnavailableText`. |
| `previewUnavailableText?` | `string` | Default "No video file to preview." |
| `children?` | `ReactNode` | Footer under the preview (the caller's actions). |
| `className?` | `string` | Merged last, onto the outer card. |

**Call sites:** Video Library → Intake → Intake from a folder
([video-library-intake-folder.tsx](src/app/(protected)/modules/[slug]/video-library-intake-folder.tsx))
and → Pick files on the NAS
([video-library-intake-pick.tsx](src/app/(protected)/modules/[slug]/video-library-intake-pick.tsx)).

## DesktopWidgetsConfig

The list editor for a screen's cards: one row per widget with a grip handle, its position
number and a checkbox that switches it on or off. Pure presentation — it raises
`onReorder` / `onToggle` and the parent applies them with the owning module's own functions
(e.g. `reorderJournalHomeWidget`, `toggleJournalHomeWidget`) and passes the new list back.

Reorder is **drag the handle** (Pointer Events — mouse, pen and touch; the row moves live as
the pointer crosses its neighbours). The handle is also a focusable button: ArrowUp /
ArrowDown move the row one place, so there is a keyboard path with no drag.

- **Source:** [src/components/desktop-widgets-config.tsx](src/components/desktop-widgets-config.tsx)
- **Import:** `import { DesktopWidgetsConfig } from "@/components/desktop-widgets-config";`
- **Client component:** yes
- **Narrow screens:** one column of rows, already phone-friendly — no compact variant; the handle uses `touch-none` so a finger drags it instead of scrolling.
- **Used by:** Journal → Configuration → Home screen layout. Admin → Display Settings →
  Dashboard Widgets (`reorderHomeWidget` / `toggleHomeWidget`).

| Prop | Type | Notes |
|------|------|-------|
| `widgets` | `DesktopWidgetItem[]` | `{ id, label, description?, visible }`, in draw order. |
| `onReorder` | `(id, targetId) => void` | `id` should now sit where `targetId` is. Fires repeatedly during one drag. The component never reorders itself. |
| `onToggle` | `(id) => void` | Checkbox flipped. |
| `disabled?` | `boolean` | Disables every control, e.g. while saving. |
| `renderIcon?` | `(id) => ReactNode` | Optional icon before each label. |
| `className?` | `string` | Merged last. |

---

## CollapsibleCard

A titled card whose body expands/collapses. The standard wrapper for a secondary section
(a form, a settings block, a detail panel) that shouldn't dominate the page.

- **Source:** [src/components/collapsible-card.tsx](src/components/collapsible-card.tsx)
- **Import:** `import { CollapsibleCard } from "@/components/collapsible-card";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `title` | `string` | Always-visible header text. **Plain text, not HTML** — write `&` not `&amp;`. |
| `titleIcon?` | `ReactNode` | Small decorative glyph before the title, inside the toggle. Takes the accent colour and stays `shrink-0`, so a long title truncates around it. **Decorative only** — the title text is the accessible name, so pass an `aria-hidden` icon (`TreeIcon` already is). |
| `defaultOpen?` | `boolean` | Default `false`. Ignored when `open` is supplied, and only applies on a reader's **first** visit — see *Remembered state* below. |
| `open?` | `boolean` | Supply with `onOpenChange` for controlled use; omit both to let the card own its state. |
| `onOpenChange?` | `(open: boolean) => void` | Called with the state being moved to. |
| `headerAction?` | `ReactNode` | Rendered on the title line, left of the chevron, **always visible**. Clicking it does not toggle the card. |
| `titleAction?` | `ReactNode` | Rendered **immediately after the title**, with the flexible space after it — so it sits beside the name rather than out at the right edge. For an action on the *title* (launch this card's module), not on the card's contents; use `headerAction` for those. Clicking it does not toggle the card. |
| `children` | `ReactNode` | Body. |
| `className?` | `string` | Merged last, so it wins. The hook for the opt-in surface treatments below. |

```tsx
<CollapsibleCard title="Add an entry" defaultOpen>
  <JournalEntryEditor mode="new" />
</CollapsibleCard>
```

**Dropdowns inside a card.** While a `TokenPicker` or `IconSelect` inside the card is
open, the card lifts itself to `relative z-10`. The trigger is
`has-[[role=combobox][aria-expanded=true]]`, so it needs no prop. Without this, the
list's own `z-30` can't get out of the card, and the next card down paints over
it whenever the card forms a stacking context (the Glass theme's
`backdrop-filter` does). A new dropdown gets the same lift as long as its input is
marked `role="combobox"` and `aria-expanded`. This doesn't help a dropdown inside a
`Modal`: the dialog body's `overflow-auto` is a different problem.

### Remembered state

An **uncontrolled** card remembers whether the reader left it open, in
`localStorage`, per route. Nothing is required at the call site — every card under
the protected layout is covered by `CollapsibleCardScope`, which is mounted once in
[src/app/(protected)/layout.tsx](src/app/(protected)/layout.tsx). Stored state beats
`defaultOpen`, so a card the reader collapsed stays collapsed next visit.

A **controlled** card (`open` + `onOpenChange`) never persists — its owner decides,
and a second source of truth underneath would fight it.

Two things to know before relying on it:

- **Cards are keyed by position on the page, not by title.** A third of the call
  sites compute their title from live data (`Edit: ${entry.name}`), so a title key
  would change whenever the data did. The consequence: if a page conditionally
  renders a card *above* others, the ones below shift and can load with a
  neighbour's state until clicked once. Known and accepted; nothing is lost.
- **A card with `defaultOpen` that the reader has collapsed paints open for one
  frame**, then closes. `localStorage` can't be read during SSR, so the read is in a
  mount effect — the same trade `DataGrid` and `ChartToolbar` make.

With a glyph on the title line — reuse an existing icon rather than hand-rolling
a second one ([`TreeIcon`](src/components/tree-icons.tsx) covers `history`,
`chart`, `list`, `quote`…):

```tsx
<CollapsibleCard title="Daily Quote" titleIcon={<SlotIcon slot={QUOTE_SLOT} className="h-4 w-4" />}>
  <Quote quote={quote} />
</CollapsibleCard>
```

When the card belongs to a *module* — a dashboard card summarising one module's
data — badge it with that module's own icon instead, so the source is obvious at
a glance. The icon name is a DB column, so pass it down from the server rather
than hard-coding a glyph (the home screen's Today In History and Daily Glance
cards both do this):

```tsx
<CollapsibleCard title="Daily Glance" titleIcon={icon && <ModuleIcon name={icon} className="h-4 w-4" />}>
```

**And give that card a way into the module** — `titleAction` puts a launch button right
after the title, with the header's flexible space after it, so it reads as an action on
the card's name rather than as another card control. `href` keeps it a real link, so it
middle-clicks and ⌘-clicks. `/modules/<slug>` is each module's landing page. The home
screen's Today In History and Daily Glance cards both do this:

```tsx
<CollapsibleCard
  title="Today In History"
  titleIcon={icon && <ModuleIcon name={icon} className="h-4 w-4" />}
  titleAction={
    <Button size="sm" variant="secondary" href="/modules/journal"
            title="Launch My Journal" ariaLabel="Launch My Journal">
      <TreeIcon name="rocket" className="h-4 w-4" />
    </Button>
  }
>
```

Name the destination in `title`/`ariaLabel` ("Launch My Journal", not "Launch module") —
a screen reader otherwise announces several identically-named buttons down the page. The
`rocket` glyph is in `ALWAYS_CLASSIC`, so **it takes no icon slot**: it's a button, and a
themed set redrawing it in full colour would put two competing illustrations on one title
line. Cards that belong to no single module (Daily Quote) or that *are* the module picker
(the carousel) get no launch button — there'd be nowhere for it to go.

**Nesting is allowed, one level.** A card can hold a child card when the child is a
*subset of the same subject* the parent names — the Investments dashboard's
Portfolio Summary holds a collapsed "Portfolio History" this way, so the headline
numbers stay visible while the chart and the snapshot table are one click away.
Give the child `className="mt-6"` to separate it from the body above it, and keep
the parent open by default so the child's header is reachable without two clicks.
Don't go deeper than one level, and don't nest just to group unrelated cards — a
flat stack of siblings (see [TickerViewer](#tickerviewer)) is the pattern for that:

```tsx
<CollapsibleCard title="Portfolio Summary" defaultOpen>
  <PortfolioHeadlineNumbers summary={summary} />
  <CollapsibleCard title="Portfolio History" className="mt-6">
    <ValueChart /> <SnapshotGrid />
  </CollapsibleCard>
</CollapsibleCard>
```

Controlled, with an action that stays reachable while collapsed:

```tsx
<CollapsibleCard
  title="Risks"
  open={isOpen}
  onOpenChange={setIsOpen}
  headerAction={<Button size="sm" onClick={handleRun}>Recalculate</Button>}
>
  <RiskPanel />
</CollapsibleCard>
```

### Width is the parent's business, not the card's

`CollapsibleCard` has **no width of its own** — no `w-*`, no `max-w-*`. It fills whatever
its parent gives it, which is why every stack of these is full-width: the callers wrap them
in `flex flex-col`, a one-column layout.

So **laying cards out two-up is a container change, and this component needs no edits for
it.** The home screen does exactly that
([`home-widget-grid.tsx`](src/app/(protected)/home-widget-grid.tsx)) — see
[design.md](design.md) → *Two columns on a wide screen* for the breakpoint and the three
rules that make it work.

Don't add a `halfWidth`-style prop here. It couldn't work: grid and flex columns are
declared by the *parent*, so a card setting its own 50% width in a `flex-col` parent would
still stack — just half as wide, which is worse. And it would have to be threaded through
every one of this component's ~120 call sites to achieve nothing.

### Surface treatments (opt-in, via `className`)

The card's resting lift is `.card-raised` + `.card-raised-hover`, applied by the component
itself. Two treatments layer on top of it, both opted into through `className` so no prop
and no signature changes — see [design.md](design.md) for the full elevation table.

- **`.card-embossed`** — a bevel, for a card that should read as a **thick slab** rather
  than a sheet just off the page: lit top edge, shadowed underside, deeper cast. Built
  without `Button`'s hard offset on purpose, so it gains depth without reading as
  something you press. Reads subtler on the light themes (Daybreak, Sea Glass), where a
  white card has little to bevel against — that is accepted, not a bug.
- **`.paper-texture`** — a physical-sheet grain, for a card you *write into*. Texture, not
  hierarchy; if the goal is standing out, that's `.card-embossed`.

They compose, and neither needs a layout change — the cast is drawn outside the border box.

```tsx
<CollapsibleCard title="Portfolio Summary" defaultOpen className="card-embossed">
  <Summary />
</CollapsibleCard>
```

**Used by:** Module Configuration
[admin/configuration/modules/page.tsx](src/app/(protected)/admin/configuration/modules/page.tsx),
MyJournal, CSV Analysis, SQL Explorer, Investments, User Management, the Expense
module's Meta Data cards — Credit Card Accounts, Categories, Vendors and Transaction
Rule Types
[expense-accounts-view.tsx](src/app/(protected)/modules/[slug]/expense-accounts-view.tsx)
— and its Transaction Rules &rarr; Transaction Rules List card
[expense-rules-view.tsx](src/app/(protected)/modules/[slug]/expense-rules-view.tsx),
the About
screen's "Application & System Info" card
[admin/about/view.tsx](src/app/(protected)/admin/about/view.tsx), and the home-screen
cards — Daily Quote, Today In History and Daily Glance
[page.tsx](<src/app/(protected)/page.tsx>), and the one-off Photo Albums slideshow
[photo-albums-widget.tsx](<src/app/(protected)/photo-albums-widget.tsx>) *(uncontrolled,
`defaultOpen`; its album `<select>` sits in `headerAction` so changing album never
toggles the card, and its "Open" link in `titleAction`)*.

For **mixing a client island with server-rendered content**, copy the floating clock:
the weather strip ([clock-weather.tsx](<src/app/(protected)/clock-weather.tsx>)) stays a
server component and is passed in as a `ReactNode` child, so the forecast markup never
reaches the browser bundle even though the clock beside it ticks. For a card whose
content ticks, [`ClockFace`](#clockface) is the pattern — it renders its time only after
mount, so the server and client markup match by construction. (Both used to be
demonstrated by the home screen's Clock card, which has since been retired in favour of
the Floating Clock.) For the controlled + `headerAction`
combination, see the ticker viewer's Risks card
[ticker-viewer.tsx](src/components/ticker-viewer.tsx) and the home screen's Daily Quote
[daily-quote-widget.tsx](<src/app/(protected)/daily-quote-widget.tsx>).

Also both tabs of the ticker viewer
[ticker-viewer.tsx](src/components/ticker-viewer.tsx) — four cards on "Our data",
four on "Market", all `defaultOpen`. That dialog used to nest a second tab strip
inside the first; **a stack of open cards replaced it** because the sub-tabs hid
sections a reader wanted side by side and gave no clue which ones had anything in
them. Its Risks card is the uncontrolled counterpart to the refresh card above:
`headerAction` holds Recalculate, which stays clickable while the card is shut.

**Notes:** `headerAction` exists as a slot because the header used to be one big
`<button>`, and a button can't nest inside a button. The header is now a flex row: a
toggle button that takes the free space (so the chevron still sits right when there's no
action) plus the action beside it. **A card that starts collapsed but owns a
long-running action should be controlled and open itself when that action starts** —
otherwise the progress and result render out of sight.

---

## CustomizableCard

**A redesign sandbox.** A behaviour-identical clone of [`CollapsibleCard`](#collapsiblecard),
kept as its own component so its *look* can be reworked without touching the 128 call sites
that render the original.

- **Source:** [src/components/customizable-card.tsx](src/components/customizable-card.tsx)
- **Import:** `import { CustomizableCard } from "@/components/customizable-card";`
- **Client component:** yes

**Props are identical to [`CollapsibleCard`](#collapsiblecard)** — `title`, `titleIcon`,
`defaultOpen`, `open`, `onOpenChange`, `headerAction`, `titleAction`, `children`,
`className`. Read that entry for what each one does; they are not duplicated here, because
two copies of a prop table drift.

```tsx
<CustomizableCard title="Add an entry" defaultOpen>
  <JournalEntryEditor mode="new" />
</CustomizableCard>
```

### Why it exists

A `variant` prop on `CollapsibleCard` would have put experimental styling one typo away
from every dashboard, settings block and module section in the app. A separate component
can be pointed at a single screen, looked at on a real page, and reverted by deleting one
import. The visual divergence from the original is the **point** — don't "fix" the two back
into agreement, and don't reach for this one in new code expecting a stable look.

### Picture frames (migration 0133)

A `CustomizableCard` draws the **application-wide card frame** when an admin has selected
one in Administration → Display Settings → Card Frames. A frame is a nine-slice picture:
its four corners are placed untouched at the card's corners, its four edge strips run
along the sides, and its middle optionally fills behind the content.

**No call site passes anything.** The protected layout resolves the selection once and
publishes `--card-frame-*` custom properties plus a `data-card-frame` attribute on
`<main>`; `.card-framed` in `globals.css` is scoped to that ancestor. So selecting a frame
restyles every `CustomizableCard` at once, and with nothing selected none of those rules
match and the card renders exactly as [`CollapsibleCard`](#collapsiblecard) does.

Two deliberate behaviours worth knowing:

- **A frame replaces `.card-raised`'s ring, shadow and radius**, rather than layering over
  them. An ornate border plus a hairline ring reads as two borders, and the radius would
  clip the artwork's corners — which is exactly where the detail lives. A caller's
  `className` still comes last, so a one-off can opt back in.
- **The centre is painted by `border-image`'s own `fill` keyword**, not by a second
  background layer. A separate layer has to choose its own scaling, and any choice
  disagrees with the border's — leaving a hard seam where the two meet, straight across
  artwork whose edges are soft. `fill` slices the middle with the same nine-patch geometry
  as the edges, so they are one continuous image at every card size.
- **The opacity slider therefore dims the whole frame, border included**, since `fill`
  makes the centre part of that one layer. Independent background dimming was traded away
  to remove the seam.

`CollapsibleCard` deliberately does **not** read any of this — keeping its 128 call sites
untouched is the reason the two components are separate.

### It shares the original's remembered state

`CustomizableCard` claims its ordinal from the same `CollapsibleCardScope` counter as
`CollapsibleCard`, so swapping one for the other mid-page leaves every *other* card's
remembered open/closed state exactly where it was. A private counter would renumber the
page and scramble its neighbours.

The flip side, stated plainly: because position is the key, a card that replaces another at
the same position **inherits that card's remembered state**. While experimenting this is
what you want — the card you just swapped stays as you left it.

---

## StarRating

A row of stars for a 0–N rating (5 by default). With `onChange` each star is a button,
and clicking the star that is already the rating clears it to 0, so no separate "clear"
control is needed. Without `onChange` it is a read-only mark (`role="img"`, labelled
"Rating: 3 of 5"). Pure presentation: the caller saves.

```tsx
<StarRating value={rating} onChange={setRating} label="Personal rating" />
<StarRating value={video.personalRating} size="sm" />   {/* read-only, on a card */}
```

- **Source:** [src/components/star-rating.tsx](src/components/star-rating.tsx)
- **Import:** `import { StarRating } from "@/components/star-rating";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `value` | `number` | Lit stars, 0 = none; rounded and clamped into 0..`max`. |
| `onChange?` | `(value: number) => void` | Omit for read-only. |
| `max?` | `number` | Defaults to 5. |
| `size?` | `"sm" \| "md"` | `sm` for cards and rows, `md` (default) for an editor. |
| `disabled?` | `boolean` | |
| `label?` | `string` | The accessible name. Defaults to "Rating". |
| `className?` | `string` | |

The stars are `TreeIcon`'s `star` / `star-filled`, a **state glyph** rather than an icon
slot, coloured `text-brass`.

**Used by:** Video Library: the Personal tab on Edit and the Video Tree's picked-video panel
(editable), Home cards and list rows (read-only); see `video-library-personal-panel.tsx`.
Household → Home Products: the editor's Personal tab, with `max={10}`
([household-product-editor.tsx](src/app/(protected)/modules/[slug]/household-product-editor.tsx)).

## Tabs

One active panel at a time. Owns its own active-tab state.

- **Source:** [src/components/tabs.tsx](src/components/tabs.tsx)
- **Import:** `import { Tabs, type TabItem } from "@/components/tabs";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `items` | `TabItem[]` — `{ key, label: ReactNode, content: ReactNode }` | Rendered in order. `label` is normally a string; it takes a node so a tab can carry a `SlotIcon` beside its text (Journal's Entries → Log). |
| `defaultActiveKey?` | `string` | Uncontrolled. Defaults to the first item. |
| `activeKey?` | `string` | Controlled active tab. Pair with `onActiveKeyChange`. |
| `onActiveKeyChange?` | `(key: string) => void` | Fired on a tab click. |
| `className?` | `string` | |

Uncontrolled by default. Pass `activeKey` + `onActiveKeyChange` only when
something *outside* the strip has to switch tabs.

The strip wraps (`flex-wrap`), so three or four long labels fold onto a second
row on a phone instead of overflowing. Wide screens are unaffected — it only
wraps when it has to — but a strip of many long labels is still worth checking
narrow.

```tsx
const tabs: TabItem[] = [
  { key: "positions", label: "Positions", content: <PositionsGrid rows={positions} /> },
  { key: "history", label: "History", content: <ChartLine data={history} series={series} xKey="date" /> },
];

<Tabs items={tabs} defaultActiveKey="positions" />
```

**Used by:** Investments —
[stock-positions-view.tsx](src/app/(protected)/modules/[slug]/stock-positions-view.tsx),
[stock-analytics-view.tsx](src/app/(protected)/modules/[slug]/stock-analytics-view.tsx),
[stock-dashboard-view.tsx](src/app/(protected)/modules/[slug]/stock-dashboard-view.tsx)
*(the Portfolio Summary card's Summary / History / Playback split — the headline total
sits above the strip, so it stays readable on all three tabs)*;
the Clips home screen's Most Recent / All clips split, seeded from `?tab=`
[clips-main-view.tsx](<src/app/(protected)/modules/[slug]/clips-main-view.tsx>);
the About screen's Application / Change History split
[admin/about/view.tsx](src/app/(protected)/admin/about/view.tsx); the Expense module's
Charts and Analysis Main / Monthly comparison / Expense type By Month split
[expense-charts-view.tsx](src/app/(protected)/modules/[slug]/expense-charts-view.tsx); SQL
Explorer's SQL Query / Tables Explorer / Modules split
[admin/sql-explorer/view.tsx](src/app/(protected)/admin/sql-explorer/view.tsx) *(controlled
— the table list's "Open" jumps to the query tab to show the result)*; the Music Library
player's Lyrics / Story split
[music-player-view.tsx](src/app/(protected)/modules/[slug]/music-player-view.tsx); the
Journal module's Entries All Entries / Unlocked Entries / Log split
[journal-entries-view.tsx](src/app/(protected)/modules/[slug]/journal-entries-view.tsx)
*(the Log tab's label carries a `SlotIcon`)*; the Journal home screen's Pinned &
Recently Edited card
[journal-view.tsx](src/app/(protected)/modules/[slug]/journal-view.tsx) *(two entry
shortlists in one card; both labels carry a `SlotIcon`, and the per-tab "View all"
button sits in the tab body rather than the card header because each tab links
somewhere different)*; System Messages' three-tab strip
[admin/system-messages/view.tsx](src/app/(protected)/admin/system-messages/view.tsx)
*(controlled from `?tab=`, so the three retired routes can redirect onto a tab and the
home-screen alerts can deep-link one)*, and the Security tab's own nested Login / Visit
split inside it
[admin/system-messages/security-tab.tsx](src/app/(protected)/admin/system-messages/security-tab.tsx)
*(both labels carry a `SlotIcon`; the sub-tab is controlled too, via `?sub=`)*;
Household → Recipes' category filter
[household-recipes-view.tsx](src/app/(protected)/modules/[slug]/household-recipes-view.tsx)
*(controlled — All / one tab per category / Uncategorised, each tab's `content` is
`null` and the grid renders below the strip rather than inside a panel, because every
tab shows the same grid over a different row set and nesting it would remount the
table on every click, losing its sort, page and stored column widths)*; the home
screen's TODO card, one tab per list
[todo-widget.tsx](src/app/(protected)/todo-widget.tsx) *(uncontrolled, and unlike
Recipes above each tab's `content` is that list's own items — the strip is told to
scroll rather than wrap, since the tab count is the list count and unbounded)*.

---

## TreeNav

**Two levels, not arbitrary depth.** Expandable group rows with selectable leaves under
each — a schema browser, a grouped picker. Selection is controlled by the caller;
expansion is the component's own state.

- **Source:** [src/components/tree-nav.tsx](src/components/tree-nav.tsx)
- **Import:** `import { TreeNav, type TreeNavNode } from "@/components/tree-nav";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `nodes` | `TreeNavNode[]` — `{ id, label, badge?, emptyMessage?, children }` | Groups, in order. |
| `selectedId?` | `string` | Id of the selected **leaf**. Controlled. |
| `onSelect` | `(leafId: string, nodeId: string) => void` | Fired on a leaf click. |
| `defaultExpandedIds?` | `string[]` | Groups open on first render. Defaults to the first. |
| `className?` | `string` | |

A leaf is `{ id, label, detail? }`; `detail` renders as a truncated second line. An empty
group renders `emptyMessage` rather than collapsing away — "no views defined" is more
useful than a node that silently isn't there.

**Each group is one slab, and the leaves are drawn as belonging to it.** A group plus its
children sit in a single `.card-embossed` container (`rounded-lg border border-line
bg-paper-raised`), so the eye reads one bevelled box per group rather than a flat run of
rows at two indents. Inside, the group row is the slab's title bar — it takes a
`border-b border-line` only while expanded — and the leaves are linked to it by a
hairline **spine + elbow** in `bg-line`: a vertical line down the group's inner edge with a
12px elbow out to each leaf. The spine stops at the last leaf's elbow rather than running
past it, so the tree never dangles a line into empty space. All of it is `aria-hidden`
decoration; the `role="tree"` / `role="group"` / `role="treeitem"` structure is unchanged,
and nesting is still communicated to assistive tech by roles, not by the drawing.

**Not a nav tier.** This is page content. The module rail and section panel are the
navigation shell ([design.md](design.md)); don't reach for this to build a third one.

```tsx
<TreeNav
  nodes={[{ id: "table", label: "Tables", badge: 68, children: tableLeaves }]}
  selectedId={selectedId}
  onSelect={(leafId) => setSelectedId(leafId)}
/>
```

**Used by:** SQL Explorer's Tables Explorer tab
[admin/sql-explorer/view.tsx](src/app/(protected)/admin/sql-explorer/view.tsx) — tables,
views, indexes and triggers, with the selected object's rows or definition beside it; and
the same screen's **Modules** tab, where the groups are the modules from `sys_modules` and
the leaves are the tables each one owns.

---

## MasonryBoard

**A card board.** Cards of differing heights dealt into balanced columns that read
left to right — the Google-Keep shape, where a short card sits beside a tall one
rather than under it.

**Not a grid.** A `grid` gives every cell in a row the height of the tallest, so a
one-line card beside a long one leaves a hole. Use a plain `grid` when the cards
genuinely are the same height; use this when they are not.

- **Source:** [src/components/masonry-board.tsx](src/components/masonry-board.tsx)
- **Import:** `import { MasonryBoard, type MasonryColumns } from "@/components/masonry-board";`
- **Client component:** yes

| Prop | Type | Default | Notes |
|------|------|---------|-------|
| `items` | `T[]` | — | The cards, in reading order. |
| `deal` | `(items: T[], count: number) => T[][]` | — | Splits them into columns. Must return exactly `count` arrays. |
| `renderItem` | `(item: T) => ReactNode` | — | Draws one card. |
| `itemKey` | `(item: T) => string \| number` | — | A stable key per item. |
| `columns` | `MasonryColumns` — `{ compact, wide }` | `{ compact: 1, wide: 3 }` | Columns below and above 1024px. `wide` supports 1–5, `compact` 1–2. Ignored above 1024px when `minColumnWidth` is set. |
| `minColumnWidth?` | `number` (px) | — | **Fixed-width mode.** Fits as many columns of at least this width as the space allows, instead of a fixed count. Below 1024px the board is always `columns.compact`. |
| `maxColumns?` | `number` | `6` | Ceiling for `minColumnWidth` mode. Ignored without it. |
| `className?` | `string` | | |

```tsx
<MasonryBoard
  items={clips}
  deal={dealClipsIntoColumns}
  renderItem={(clip) => <ClipsCard clip={clip} … />}
  itemKey={(clip) => clip.id}
/>
```

### Balancing is the caller's job

`deal` is a prop because *how* to estimate a card's height is domain knowledge this
component cannot have — the Clips board estimates from the clip's own excerpt length,
item count and chips (`dealClipsIntoColumns` in
[src/lib/clips/board.ts](src/lib/clips/board.ts)). Passing a round-robin function is
perfectly valid when the cards are near enough the same height.

The estimate is computed from data, on the server, so the board is correct on its
first paint. Measuring real rendered heights would be exact but needs a layout pass,
a re-deal on resize, and cards visibly jumping between columns after paint.

### Fixed columns or fixed width

Without `minColumnWidth` the board draws `columns.wide` columns that stretch to fill
— three fat cards on a 4K monitor. With it, a column is a fixed size and a wider
window shows *more* cards rather than bigger ones; Clips uses 280px on both its
boards so a card is the same size on either screen.

That mode measures its own width with a `ResizeObserver` and derives the count from
it, because `repeat(auto-fill, minmax(…))` never reports how many columns it made and
`deal` has to know the count to balance by height. CSS can do fixed-width columns or
balanced heights, not both. The server render and the first paint fall back to the
`columns` classes, so nothing flashes empty.

### Why not CSS `columns`

CSS multi-column fills column one to the bottom, then column two — so eight cards
read top-to-bottom-then-across while every reader scans a card board left-to-right.
It also re-flows on resize in ways that move the card the reader was about to click,
and `break-inside: avoid` is only mostly honoured.

### What a narrow screen does

At `compact: 1` the grid becomes one column and the dealt columns stack in order, so
a phone reads column one's cards, then column two's — not the same order a
single-column deal would give. Accepted deliberately: every card is present, each
column's order is preserved, and re-dealing would mean reading the viewport during
render, which `design.md` reserves for when the small screen needs a genuinely
*different* component rather than a restyled one.

**Used by:** Clips — the board mode of the home screen, under both its tabs
[clips-board-view.tsx](<src/app/(protected)/modules/[slug]/clips-board-view.tsx>),
drawn from [clips-main-view.tsx](<src/app/(protected)/modules/[slug]/clips-main-view.tsx>).

---

## ViewModeSwitch

**Same data, shown a different way.** A segmented control for a set of mutually
exclusive ways to look at one dataset — "view by account / billing cycle / vendor".

**Not `Tabs`.** Tabs put *different content* in one space and read as separate places;
this reads as one dataset being re-cut. Rule of thumb: if every option answers the same
question about the same rows, use this; if the panels hold unrelated things, use `Tabs`.

Below 1024px it renders a full-width native `<select>` instead of the segmented row — at
four or five options the segments would wrap into a ragged block, and a native picker is
easier to hit. Done with `max-lg:` / `lg:` on two elements rather than `useIsCompact()`,
so the desktop classes provably can't regress.

- **Source:** [src/components/view-mode-switch.tsx](src/components/view-mode-switch.tsx)
- **Import:** `import { ViewModeSwitch, type ViewModeOption } from "@/components/view-mode-switch";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `options` | `readonly ViewModeOption<K>[]` — `{ key, label, hint? }` | Rendered in order. `hint` is the native tooltip. |
| `value` | `K` | The selected key. Controlled — the caller owns the state. |
| `onChange` | `(key: K) => void` | |
| `label` | `string` | Shown before the control; also the group's accessible name. |
| `compact?` | `"select" \| "segments"` | What the control becomes below 1024px. Default `"select"` — the native picker described above. `"segments"` keeps the segmented row at every width, and renders **no** `<select>` at all (not two controls with one hidden). Only for a **short set of short labels**; see below. |
| `className?` | `string` | |

Generic over the key type, so a caller's own union (`TransactionGroupBy`) survives the
round trip and `onChange` hands back that type rather than `string`.

```tsx
const [groupBy, setGroupBy] = useState<TransactionGroupBy>("all");

<ViewModeSwitch
  options={VIEW_MODE_OPTIONS}
  value={groupBy}
  onChange={setGroupBy}
  label="View"
/>
```

Rendered as a `radiogroup` with `aria-checked` per segment, since one of a set of
mutually exclusive choices is what a radio is — and the visual fill alone doesn't
convey the state to a screen reader.

**When to pass `compact="segments"`.** The default `<select>` exists because five labels
like "Billing cycle" would wrap into a ragged block on a phone. That reasoning doesn't
reach a control whose options are `1 / 2 / 3` — three single characters fit a 390px
screen easily, and a full-width dropdown above the content would be far heavier than the
choice deserves. So: reach for it only when the options are **few and genuinely short**,
and leave the default alone otherwise. It isn't an escape hatch from a picker that's
pulling its weight.

**Used by:** Expense — the Transactions screen's All / Account / Billing cycle / Vendor /
Category switcher
[expense-transactions-view.tsx](src/app/(protected)/modules/[slug]/expense-transactions-view.tsx),
and Transaction Rules → Transaction Rules List's **Order by Priority / Vendor / Category**
switch
[expense-rules-view.tsx](src/app/(protected)/modules/[slug]/expense-rules-view.tsx)
(`compact="segments"`, not persisted).
Admin → Locations → Location Manager — **twice on one screen**
[manager/view.tsx](src/app/(protected)/admin/locations/manager/view.tsx): a **Map**
switcher (Compact / Tall / Hidden) and a **View** switcher (List / Card), each persisted
per device in `localStorage` (`myhomebase:admin-location-manager-map` and
`…-manager-view`). Two instances rather than one five-way control, because they answer
different questions — how big the map is, and how a row is drawn — and the combinations
are all meaningful. Music → Library — the **Columns 1 / 2 / 3** switcher over the track
lists
[music-library-view.tsx](src/app/(protected)/modules/[slug]/music-library-view.tsx), the
one caller passing `compact="segments"`, persisted in the URL as `?cols=` beside the
existing `?view=`. Video Library — the Home screen's **List / Cards** switch
[video-library-main-view.tsx](src/app/(protected)/modules/[slug]/video-library-main-view.tsx)
(per device, `localStorage` `video-library:view-mode`) and the Intake screen's **NAS intake
folder / Upload a file** source switch
[video-library-intake-view.tsx](src/app/(protected)/modules/[slug]/video-library-intake-view.tsx),
both `compact="segments"`, and the Performers screen's **CoverFlow / Cards / List** switch
[video-library-performers-view.tsx](src/app/(protected)/modules/[slug]/video-library-performers-view.tsx)
(per device, `localStorage` `video-library:performers-view-mode`, `compact="segments"`). Investments — the Daily Glance card's **Measure by Total value /
Per share** switch
[stock-daily-glance.tsx](src/app/(protected)/modules/[slug]/stock-daily-glance.tsx)
(rendered twice, in the title bar on a desktop and at the top of the body on a phone, one
shown at a time) and the AI Export **Format: Markdown / JSON** switch
[stock-ai-export-view.tsx](src/app/(protected)/modules/[slug]/stock-ai-export-view.tsx).
Classroom — the register's **View: List / Card** switch
[attendance-home-view.tsx](src/app/(protected)/modules/[slug]/attendance-home-view.tsx)
(per device, `localStorage`). All three `compact="segments"`.

**Not every `aria-pressed` pair is one of these.** Journal's filter-row **AND / OR** is a
value inside a filter, and the location picker's **Search or map / From location
database** swaps between two different panels (that is `Tabs`' job); both stay hand-built.

---

## EmptyState

**The dashed "nothing here yet" box.** Shown in place of a screen's, a section's or a
card's content when there is none, with a sentence saying why and what fixes it.

- **Source:** [src/components/empty-state.tsx](src/components/empty-state.tsx)
- **Import:** `import { EmptyState } from "@/components/empty-state";`
- **Client component:** no (works in either)

| Prop | Type | Notes |
|------|------|-------|
| `children` | `ReactNode` | The message. Renders a `<p>`, so inline markup only (`<span className="text-ink">`). |
| `size?` | `"page" \| "card"` | `page` (default): `rounded-xl p-8`, for an empty screen or section. `card`: `rounded-md p-4`, inside one card. |
| `className?` | `string` | A margin (`mt-2`). |

```tsx
<EmptyState>No purchase lots recorded yet. Add one to see its basis.</EmptyState>
<EmptyState size="card" className="mt-2">{emptyMessage}</EmptyState>
```

**Used by:** Classroom — attendance home, edit and report; Investments — dashboard (4),
Daily Glance, Indexes, Biggest changes, Tax Lots.

**Not converted, on purpose:** the many dashed boxes in other radii and paddings
(`p-6`, `px-3 py-6`, `text-xs`), and the `p-8` boxes holding a heading and links. Moving
those onto a size here would change how they look; add a size only when a design calls
for one.

---

## gainToneClass

**Green up, red down — and each screen's own answer for exactly zero.** The text colour
for a signed money or percent move.

- **Source:** [src/components/gain-tone.ts](src/components/gain-tone.ts)
- **Import:** `import { gainToneClass } from "@/components/gain-tone";`

`gainToneClass(value, { zero? })` returns `text-emerald-400` above zero, `text-red-400`
below, and at zero: `"muted"` (default, `text-muted`), `"gain"` (`text-emerald-400`) or
`"ink"` (`text-ink`). Literal colours on purpose — `design.md` keeps semantic gain/loss
fixed on every theme.

**The zero rule is not unified, deliberately.** Tax Lots, the Daily Glance, Indexes,
Currencies, the home Systems card and the ticker viewer show flat as muted; the
dashboard, Biggest changes, Favorites and Playback count zero with the gains; the
simulation shows it as body text. Pass the screen's existing answer. Expense's
`changeClass` is inverted (spending up is bad) and is not this.

---

## TextureTileGrid

**The tile grid a texture picker chooses from:** a "None" tile, then one thumbnail per
picture in the dashboard texture library.

- **Source:** [src/components/texture-tile-grid.tsx](src/components/texture-tile-grid.tsx)
- **Import:** `import { TextureTileGrid } from "@/components/texture-tile-grid";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `textures` | `readonly DashboardTextureItem[]` | Render your own empty-library message when this is empty. |
| `selectedId` | `number \| undefined` | `undefined` is "None". A setting stored as `null` converts at its edge. |
| `onSelect` | `(id: number \| undefined) => void` | |
| `disabled?` | `boolean` | |
| `noneTitle?` | `string` | The None tile's tooltip. Default "No texture". |
| `className?` | `string` | A top margin. |

**Only the grid.** The heading, the empty-library text and the Strength slider stay with
each picker: their wording, labels and when the slider shows genuinely differ per screen.

**Used by:** Admin → Configuration → App Texture's navigation texture
[nav-texture-control.tsx](src/app/(protected)/admin/configuration/texture/nav-texture-control.tsx),
Admin → Display settings → Toolbars
[toolbars/view.tsx](src/app/(protected)/admin/display-settings/toolbars/view.tsx), and
Journal → Preferences' content texture
[journal-preferences-view.tsx](src/app/(protected)/modules/[slug]/journal-preferences-view.tsx), Video Library → Library View's Library settings (carpet and wall pictures)
[video-library-library-settings.tsx](src/app/(protected)/modules/[slug]/video-library-library-settings.tsx), and
Picture Gallery → Exhibitions' Room settings and exhibition Settings (carpet and wall pictures, "None" keeping the drawn pattern)
[gallery-exhibitions-view.tsx](src/app/(protected)/modules/[slug]/gallery-exhibitions-view.tsx).
The module and music texture controls are laid out differently and keep their own.

---

## useStoredValue / writeStoredValue

**A per-device choice kept in `localStorage`, read without a flash.** The hook form of
"remember which view this reader picked": a list/card switch, a fold, a board size.

- **Source:** [src/components/use-stored-value.ts](src/components/use-stored-value.ts)
- **Import:** `import { useStoredValue, writeStoredValue } from "@/components/use-stored-value";`
- **Client component:** yes (a hook)

`useStoredValue(key)` returns the raw string at `key`, or `null`. It's `null` on the server
and on the first client render, so hydration is safe; the caller maps `null` to its default.
`writeStoredValue(key, value)` writes it and re-renders every reader in this tab. Readers in
other tabs follow through the `storage` event.

Both take an optional last argument, `area`: `"local"` (the default) or `"session"`, for a
value that should last for this browser window only (survives a reload, not a new window).
[`ModuleTabBar`](#moduletabbar--moduletabsprovider--usemoduletabs) keeps a one-screen
module's open tabs there.

```tsx
const view: RegisterView = useStoredValue(VIEW_STORAGE_KEY) === "card" ? "card" : "list";
function chooseView(next: RegisterView) {
  writeStoredValue(VIEW_STORAGE_KEY, next);
}
```

**Use this rather than `useState` plus a mount effect that reads storage.** That older shape
renders the default first and the stored value a frame later, and needs a lint suppression.
**Keep the key and the stored strings exactly as they were** when converting one, or readers
lose their saved choice.

**Blocked or full storage:** the write is kept in memory for the visit, so the toggle still
works; it just isn't remembered.

**Not for:** a value written continuously (a scroll position re-renders every reader on each
write), or merged JSON objects with their own parse and debounce (`DataGrid`'s view state,
`ChartToolbar`, the chess preferences).

**Used by:** the Classroom register's List/Card; Clips home and the Games arcade view modes;
Admin → Location Manager's view, map and Venn basis; Code Library and Video Library view
modes; the Journal phone calendar's fold; Pac-Man's board size; both ticker-viewer chart
marks; and the app shell's section panel open/closed.

---

## SoundToggle

**The games' "Sound on / Sound off" button.** One control across the arcade.

- **Source:** [src/components/sound-toggle.tsx](src/components/sound-toggle.tsx)
- **Import:** `import { SoundToggle } from "@/components/sound-toggle";`

| Prop | Type | Notes |
|------|------|-------|
| `soundOn` | `boolean` | |
| `onToggle` | `() => void` | The game flips its own state (and Chess also saves it). |
| `disabled?` | `boolean` | |

A small secondary `Button` with `ariaPressed` and a "Mute/Unmute sound effects" tooltip. The
sound state itself stays in each game, unpersisted except in Chess.

**Used by:** 2048, Arrows, Battleship, Blackjack, Bridge, Chess, Mahjong Match, Minesweeper,
Pac-Man, Pictionary, Sudoku and Tetris. Mahjong keeps its own icon-only 🔊/🔇 button.

---

## GameOverPanel

**The end-of-game box under a board:** the outcome, one summary line, "Play again".

- **Source:** [src/components/game-over-panel.tsx](src/components/game-over-panel.tsx)
- **Import:** `import { GameOverPanel } from "@/components/game-over-panel";`

| Prop | Type | Notes |
|------|------|-------|
| `title` | `ReactNode` | "Game over", "Solved", "Victory". |
| `children` | `ReactNode` | The summary line, inline content. |
| `note?` | `ReactNode` | A smaller line under it (Battleship: whether the score saved). |
| `won?` | `boolean` | The game was won: the panel glows brass (`.animate-celebration-glow`). |
| `cheer?` | `WinCheer` | From `useWinCelebration`; shown only when `won`, replacing `title` with the win's headline and adding its line. |
| `onPlayAgain` | `() => void` | |

**A plain bordered box, not a `Modal`.** The games already sit inside the arcade's Modal, and
two nested Modals fight over Escape and focus.

**Used by:** Minesweeper, Sudoku, Tetris, Battleship and Blackjack.

---

## WinCelebration

**The arcade's win party, laid over a game's board:** a burst of glyphs flying out from the
centre, a shockwave ring, falling confetti, and a big headline with a line of praise. It
fades itself out after `WIN_CELEBRATION_MS` (4.2s), or straight away when tapped.

- **Source:** [src/components/win-celebration.tsx](src/components/win-celebration.tsx)
- **Import:** `import { useWinCelebration, WinCelebration, type CheerPool } from "@/components/win-celebration";`
- **Client component:** yes

**The hook holds the state:** `const { cheer, showing, celebrate, dismiss } = useWinCelebration();`
Call `celebrate(pool, stars?)` where the game already knows it has *just* been won (beside its
win sound, on the transition — never on every render). `cheer` is kept after the overlay
fades so the end panel can repeat it; gate both the overlay and the panel on the game's own
"won" flag, so a new game never shows a stale cheer.

| Prop | Type | Notes |
|------|------|-------|
| `cheer` | `WinCheer` | From the hook. |
| `onDismiss` | `() => void` | Pass the hook's `dismiss`. |
| `burst?` | `"star" \| "arrow"` | The glyph the burst throws. Arrow Clearing uses `"arrow"`. |
| `durationMs?` | `number` | Only if the hook was given a different duration. |
| `className?` | `string` | E.g. a rounding that matches the board (`rounded-lg`). |

**Placement:** render it inside the board's wrapper and give that wrapper `relative`. The
overlay is `absolute inset-0`, so it covers exactly the board on a phone or a desktop. It is
**not** a floating surface and adds nothing to `FLOATING_COMPONENTS`. The headline sizes in
container units, so it fits a small board.

**Cheers:** each game owns its `CheerPool`s (`{ titles, lines }`), graded where it makes sense
(flawless/clean, checkmate/other win). Pair it with `VICTORY_FANFARE` from
`use-game-sounds.ts`. Reduced motion keeps only the headline (`.celebration-motion` in
globals.css).

**Used by:** Arrow Clearing, Sudoku, Minesweeper, Battleship, Chess, Bridge, Mahjong, Mahjong
Match, Word Wizard, 2048 (on reaching 2048), Make 24 (end of a Sprint that solved something)
and Blackjack (cashing out ahead).

---

## ModuleCarousel

**The home screen's module picker.** On `full` (desktop) it's a **wrapping grid** of every
module's tile — name above, description below, image or icon glyph in the tile, and the
whole tile is the launch target. Below 1024px it switches to a **coverflow**: the selected
module centred and full size, its neighbours scaled down and dimmed either side, with the
title above the graphic and the description below it and the centred graphic as the launch
target. Which one renders is `useIsCompact()`, not a prop — callers don't choose.

**Folders** (`folders?: TreeFolder[]`, Media Center): a folder draws as **one** tile in the
place of its first member. The tile is not a link — a folder has no page — and its modules
show as icon-and-name buttons beneath it (desktop: under the caption; coverflow: in place of
the description). Pass `buildFolders(MODULE_FOLDERS, <accessible slugs>)`.

- **Source:** [src/components/module-carousel.tsx](src/components/module-carousel.tsx)
- **Import:** `import { ModuleCarousel, type CarouselModule } from "@/components/module-carousel";`
- **Client component:** yes (selection state, keyboard and touch handling, `useIconSet()`)

| Prop | Type | Notes |
|------|------|-------|
| `modules` | `CarouselModule[]` — `{ slug, name, description?, icon, href, hasImage?, imageVersion? }` | Plain data, not module records: the page is a server component and this is a client island. |
| `initialIndex?` | `number` | Which starts selected. Clamped. Defaults to the first. |
| `className?` | `string` | |

```tsx
<ModuleCarousel
  className="mt-8"
  modules={modules.map((appModule) => ({
    slug: appModule.slug,
    name: appModule.longName,
    description: appModule.description,
    icon: appModule.icon,
    href: `/modules/${appModule.slug}`,
  }))}
/>
```

**Used by:** the home screen — [src/app/(protected)/page.tsx](src/app/(protected)/page.tsx).
It replaced a grid of `ModuleCard`s, which was deleted with its last caller — and then grew
its own grid back for `full`, once the coverflow's one-at-a-time reveal turned out to cost a
desktop visitor more clicks than it saved: with the width to show every module at once,
scaling one up and dimming the rest bought nothing.

**Rotating (compact only).** Prev/next buttons, ← / → while the carousel has focus, clicking
a neighbour, tapping a dot, or swiping. It **wraps** — with only a handful of modules a dead
arrow at either end reads as a bug. It does **not** auto-advance: nav that moves on its own
steals focus and slides the click target out from under the cursor. The grid has no
selection to rotate, so the keydown handler is a no-op on `full`.

**Only the centre is a link.** It's a real `<Link>`, so middle-click and ⌘-click still
work; the neighbours are buttons that only change the selection, and they're `tabIndex={-1}`
because the arrows and dots already cover keyboard selection.

**Three geometry decisions worth keeping:**
- Ring offsets are **pixels, not percentages**. A percentage `translateX` resolves against
  the element's own width, which made the gap change with the tile size and let the
  neighbours overlap the centre.
- On an **even** wheel the item directly opposite the selection isn't drawn. It's
  equidistant both ways, so it can't be placed on a side without sitting alone and
  lopsided — with four modules it stranded one icon out to the right. Not applied below
  four, where it would leave a two-module carousel showing one module.
- Title and description have a fixed `min-height`, so a one-line and a two-line name don't
  shunt the artwork up and down as you rotate.

**The graphic, in priority order.** An **uploaded image** if the module has one
(`hasImage`), otherwise the module's **icon glyph** at ~200px.

- Upload one per module at **Admin → Configuration → Modules**. Stored in
  `sys_modules.carousel_image` and fetched by the browser from
  `/api/modules/<slug>/carousel-image` — `hasImage` is a boolean and `imageVersion` a
  timestamp, so **no page ever carries the bytes**. `imageVersion` is the cache-buster;
  without it a replaced image lingers for the route's 5-minute `max-age`.
- With no upload, how good the glyph looks depends on the icon set: pick `fluent-3d` or
  `flat-color` in Admin → Display Settings → Icons and it renders as real artwork rather than
  a blown-up line icon.

**Notes:** the tile behind a *glyph* is a solid-accent square for monochrome icon sets and
a neutral `bg-paper` one for colorful sets (`useIconSet().colorful`, the same rule the
sidebar badge uses). An uploaded image always gets the neutral tile and `object-cover` —
tinting somebody's artwork would be wrong. The grid's tiles follow the same rule.

**The `full` grid** is `grid-cols-2 sm:grid-cols-3 lg:grid-cols-4`, each tile a 128px square
image/glyph over a centred name and description, the whole card a `<Link>` (so middle-click
and ⌘-click work, same as the coverflow's centre tile) with a hover background. The active
module's name in the coverflow header additionally gets a slight `rotateX` + `translateZ`
under `perspective`, purely decorative — it has no effect on hit-testing or layout.

---

## CoverFlow

**A 3D carousel of covers with a mirror reflection.** Generic: it knows nothing about what
the covers are. Which shape renders is `useIsCompact()`, not a prop.

- **full:** the iPod row. The centre cover faces the reader; the rest turn ~60° to face it
  and pack tightly behind each other on both sides. Move through them by dragging (a
  velocity throw lands on the nearest cover), by sideways trackpad scroll or Shift+wheel
  (a plain vertical wheel still scrolls the page), with ← / → / PageUp / PageDown /
  Home / End, by clicking a side cover, or with the slider under the stage.
- **compact:** a stack of cards. The top card follows the finger and tilts; let go a
  quarter of the way across, or flick, and it flies off to show the next. A short swipe
  springs back. The next cards peek out behind, smaller and lower. Prev/next buttons and
  an `n / total` counter sit under it.

- **Source:** [src/components/cover-flow.tsx](src/components/cover-flow.tsx)
- **Import:** `import { CoverFlow } from "@/components/cover-flow";`
- **Client component:** yes (selection, pointer/wheel/keyboard handling, `ResizeObserver`)

| Prop | Type | Notes |
|------|------|-------|
| `items` | `readonly T[]` | |
| `getKey` | `(item) => string \| number` | |
| `renderCover` | `(item) => ReactNode` | Fills the cover box. **Drawn twice** — cover and reflection — so keep it to the picture and badges on it: no buttons, no links. |
| `renderCaption?` | `(item) => ReactNode` | Under the stage, for the centred item (or the hovered one, see `captionFollowsHover`). May hold buttons. `aria-live="polite"`. Give it a `min-height` so the page doesn't bounce as captions change length. |
| `getHref?` | `(item) => string` | Where a click on the centre cover goes (a real `<Link>`). Give this or `onActivate`. |
| `onActivate?` | `(item) => void` | Instead of a link: the centre cover becomes a button that calls this inside the click, so it may start playback. Wins over `getHref`. Video Library → Performers plays the video with it. |
| `activateVerb?` | `string` | First word of the `onActivate` cover's accessible name. Default `Play`; Home's screenshot flow passes `Open`. |
| `captionFollowsHover?` | `boolean` | The caption shows the cover the **mouse** last rested on (side covers too), and keeps it when the mouse moves down into the caption; moving the selection resets it to the centre. Touch never hovers. Default `false`. |
| `getLabel` | `(item) => string` | For the covers' accessible names ("Open …" / "Show …"). |
| `aspect?` | `"video" \| "square" \| "portrait"` | Cover shape. Default `video` (16:9). `portrait` is 3:4 at 300×400 (narrower than the others), for people cards — Video Library → Performers. |
| `coverWidth?` | `number` | A smaller flow: the full layout's cover width in px and the cap on the compact one. Default 320 (300 for `portrait`). Home's screenshot flow uses 220. |
| `label` | `string` | The carousel's accessible name. |
| `initialIndex?` | `number` | Which starts centred. Clamped. Default first. |
| `className?` | `string` | |

```tsx
<CoverFlow
  label="Videos"
  items={videos}
  getKey={(video) => video.id}
  getLabel={(video) => video.title}
  getHref={(video) => videoLibraryEditHref(video.id)}
  renderCover={(video) => <VideoCover video={video} />}
  renderCaption={(video) => <h3>{video.title}</h3>}
/>
```

**Used by:** Video Library → Home's CoverFlow view —
[video-library-cover-flow.tsx](src/app/(protected)/modules/[slug]/video-library-cover-flow.tsx),
twice: the videos, and in the caption under Play a 220px flow of the centred video's
screenshots (clicking the centre one opens it full size in a new tab).
`ModuleCarousel` keeps its own simpler coverflow; it was not migrated.

**Only the centre is a link** (a real `<Link>`, so middle- and ⌘-click work). Side covers
are `tabIndex={-1}` buttons that only move the selection. A press that travels past 6px
becomes a drag, and the click that follows it is swallowed so a drag never opens a cover.
The pointer is captured only once the press becomes a drag: capturing on press would
retarget the click. A mostly vertical move is dropped and left to the page
(`touch-action: pan-y`).

**Windowed:** only covers within 7 (full) or 3 (compact) places of the centre are
rendered, so thousands of items stay smooth. The outermost arrive at opacity 0 and fade in.

**Notes:**
- The look is the `.coverflow-*` classes in `globals.css` (see `design.md` → elevation
  classes). Per-cover transforms are inline because they change every frame mid-drag.
- The reflection is a flipped copy of `renderCover`, masked to fade. It isn't
  `-webkit-box-reflect`, which Firefox lacks.
- The geometry is presentation maths and lives in the component, not `src/lib`.
- A shrinking `items` list clamps the selection on read; it doesn't reset it.
- Under reduced motion the covers jump instead of gliding; a drag still tracks the hand.

---

## OneScreenFrame

**The chrome of a one-screen module** (full guide: [`new_module_ui.md`](new_module_ui.md)).
Replaces [`TwoTierShell`](#twotiershell) for a converted module: no tree, no compact bottom
bar, no breadcrumb header. Draws the hero (module icon, name, [`ModuleMenuFan`](#modulemenufan),
description), the [`ModuleTabBar`](#moduletabbar--moduletabsprovider--usemoduletabs), the
[`FloatingUtilityCluster`](#floatingutilitycluster), then the route's content. Sets
`<html data-shell="one-screen">`.

- **Source:** [src/components/one-screen-frame.tsx](src/components/one-screen-frame.tsx)
- **Client component:** yes
- **Not called directly.** A module's `*-shell.tsx` wraps
  [`OneScreenShell`](<src/app/(protected)/one-screen-shell.tsx>), the server side, which
  reads the reader, the module row and its texture and builds the menu items and tab routes
  from the module's `sections` and `editorRoutes`. The two callers that are not modules
  build those props themselves: the one-screen Home (`home-one-screen-shell.tsx`) and
  Administration (`admin/layout.tsx` → `AdminShell`, from `adminNav`; it also passes
  `menuCompactLayout="accordion"`).

Narrow: the name drops to 24px, the hero leaves the floating cluster a row of its own above
the name, the menu drops straight down with labels to the left, and the tab bar scrolls
sideways. Nothing claims the bottom edge.

**Used by:** Document Library, Video Library, My Journal, Investments, Expense, Household, Tools, Games, Clips, Code Library, CSV Analysis, Picture Gallery, Music Library, Classroom, the one-screen Home, and Administration (since 2026-12-31).

## ModuleMenuFan

**The menu that spins out beside a one-screen module's name.** The module's sections, its
home excluded (that is the pinned tab). No Home item since 2026-12-25: the way back to the
application home screen is the Home button in the floating cluster (since 2026-12-26;
before that a blue dot before the tabs); the `chrome_module_menu_home` slot is retired. Items are links; the tab bar reacts to the location. Esc, a click on the scrim or
the `✕` closes it; arrow keys move through it.

- **Source:** [src/components/module-menu-fan.tsx](src/components/module-menu-fan.tsx)
- **Client component:** yes (open state, `useIsCompact()` for the geometry)

| Prop | Type | Notes |
|------|------|-------|
| `moduleName` | `string` | Names the menu for screen readers. |
| `items` | `ModuleMenuItem[]` | `{ id, label, hint?, href, icon? }` per ungrouped section. |
| `groups` | `ModuleMenuGroup[]?` | `{ id, label, hint?, icon?, items }` per group. Omit for a flat module. |
| `iconNamespace` | `string` | Each item draws its section's `<namespace>_section_<id>` slot; a group heading draws `<namespace>_section_<group id>`. |
| `compactLayout` | `"columns" \| "accordion"`? | Phone only, and only with `groups`. Default `"columns"`. `"accordion"` (2026-12-31, Administration) draws one list down the screen's left margin: the ungrouped items, then each heading as a button showing its count; tapping one opens that group's items, indented, and closes any other. Placed by `accordionLayout` in `src/lib/module-tabs/`. For a menu with too many or too tall groups for side-by-side phone columns (mockup `docs/mockups/admin-one-screen-menu.html`). Desktop always draws columns. |

Motion is the `.module-menu-*` classes in globals.css, with a reduced-motion branch (items
fade in place). Two shapes, placed by `menuLayout` in `src/lib/module-tabs/`: a flat module
gets the spiral (desktop) or straight drop (compact), which hold up to about 9 items; a
module with `groups` gets one column per group under its heading, on both layouts, with
labels cut off at the column width (the tooltip keeps the full label). With groups, the
ungrouped `items` fill those columns row by row above the headings (the Journal's six loose
sections take three rows, not six); with none, the headings take the first row.

**Used by:** `OneScreenFrame` (Document Library, Video Library, My Journal, Investments, Expense, Household, Tools, Games, Clips, Code Library, CSV Analysis, Picture Gallery, Music Library, Classroom, the one-screen Home, and Administration, the one caller with `compactLayout="accordion"`).

## OnePageUiTab (1PAGE_UI_TAB)

**The tab strip of a one-page screen.** The screen's tabs as raised buttons: opaque, a
border all round, `.card-raised` / `.card-raised-hover` for the lift, so a background
texture never shows through one. The active tab is `--paper-raised` with a brass border;
**inactive tabs are greyed back** (a sunken `--ink`-into-`--paper` fill, a fainter border,
a dimmed icon) and come back to full strength on hover. The blue home dot that led the
row was removed 2026-12-26 (with its `homeHref` prop): a one-screen module's way home is
the Home button in `FloatingUtilityCluster`.

**Drag to reorder, desktop only.** Press a tab and drag it sideways: it lifts, its
neighbours slide aside, and dropping raises `onMove(key, toIndex)`. A press that moves
less than 5px is a click; a drag never also opens the tab. The pinned tab never moves and
nothing goes in front of it. Near either end the strip scrolls while the pointer moves.
Below 1024px, and for touch pointers, there is no dragging: a swipe scrolls the strip.
Under reduced motion the neighbours jump instead of sliding. No keyboard reordering.

- **Source:** [src/components/one-page-ui-tab.tsx](src/components/one-page-ui-tab.tsx)
- **Client component:** yes (drag state, `useIsCompact()`)
- **Import:** `import { OnePageUiTab, type OnePageUiTabItem } from "@/components/one-page-ui-tab";`
- **Styles:** the `.one-page-ui-tab*` classes in globals.css

| Prop | Type | Notes |
|------|------|-------|
| `tabs` | `OnePageUiTabItem[]` | `{ key, label, href, icon?, title?, pinned? }`, in display order. Tabs are links. `pinned`: no `✕`, not draggable, always first |
| `activeKey` | `string` | The tab drawn active (and kept scrolled into view) |
| `onClose` | `(key) => void`? | Raised by a tab's `✕` or a middle-click. Omit and tabs have no `✕` |
| `onMove` | `(key, toIndex) => void`? | Raised by a drop. Omit and nothing can be dragged. `moveTab` in `@/lib/module-tabs` is the rule the modules apply |
| `ariaLabel` | `string`? | Names the strip. Default "Open screens" |
| `className` | `string`? | On the row, merged last |

Pure presentation: the caller owns the list and where it is kept. It shows a dropped order
at once and keeps showing it until the caller's `tabs` catch up, so a caller that applies
the move a render later (a storage write) doesn't flash the old order.

**Used by:** `ModuleTabBar`, so every one-screen module: Document Library, Video Library,
My Journal, Investments, Expense, Household, Tools, Games, Clips, Code Library, CSV Analysis,
Picture Gallery, Music Library, Classroom.

## ModuleTabBar / ModuleTabsProvider / useModuleTabs

**A one-screen module's section tabs**, drawn with [`OnePageUiTab`](#onepageuitab-1page_ui_tab):
the pinned home tab (no `✕`), then one tab per opened section or
editor, each a link to its route, each draggable on desktop. This wrapper maps the module's
tabs onto the strip (labels, section icon slots, the module icon on the pinned tab) and
applies a close or a move. Every list rule lives in
[`@/lib/module-tabs`](src/lib/module-tabs/tabs.ts); the list, order included, is kept in
`sessionStorage`, per module and per browser window.

- **Source:** [src/components/module-tab-bar.tsx](src/components/module-tab-bar.tsx)
- **Client component:** yes

`ModuleTabsProvider` owns the list and wraps the frame; `ModuleTabBar` draws it.
`useModuleTabs()` returns `{ state, routes, close, closeCurrentTab, move }`, or `null` outside a
one-screen module. A page that should close its own tab when done (an editor's Save and
Cancel) calls `closeCurrentTab()`, falling back to its old navigation when the hook gives
`null`. After a save, pass `{ replace: true }` so Back doesn't land on the saved form.

**Used by:** `OneScreenFrame`; `closeCurrentTab` by the Document Library editor, the Video
Library editor, and the Journal's New Journal Entry (Close, Save) and entry page (Delete).

## FloatingUtilityCluster

**Home, the bell and the profile menu of a one-screen module** (Home joined
2026-12-26, replacing the tab bar's blue dot), pinned top-right
(`.floating-utility-cluster`). **The one sanctioned exception** to the closed list of
floating surfaces (approved 2026-12-24): it isn't a `FLOATING_COMPONENTS` entry, because
those can be switched off and the profile menu is the way to log out. A puck docked
top-right queues below it. **Don't reuse it for anything else.**

- **Source:** [src/components/floating-utility-cluster.tsx](src/components/floating-utility-cluster.tsx)
- **Client component:** yes

**Used by:** `OneScreenFrame`.

---

## TwoTierShell

**The navigation shell for all new work.** Composes the three tiers — module rail, section
panel, utility header — and owns the state that ties them together. A module shell hands it
data and gets the chrome placed for it. Full design rationale:
[`design.md` → Navigation: the two-tier shell](design.md#navigation-the-two-tier-shell).

- **Source:** [src/components/two-tier-shell.tsx](src/components/two-tier-shell.tsx)
- **Import:** `import { TwoTierShell } from "@/components/two-tier-shell";`
- **Client component:** yes (panel state, `localStorage`, the compact fork)

| Prop | Type | Notes |
|------|------|-------|
| `links` | `NavLink[]` | Every module the reader can reach — tier 1. |
| `sections` | `SectionNode[]` | The current module's sections — tier 2. One level of `children` is supported. |
| `module` | `{ name; icon; href }` | Badged in the panel, first crumb in the breadcrumb. Both fields are admin-editable, so read them from the module row. |
| `currentUser` | `{ id; fullName; avatarMimeType?; updatedAt? }` | For the profile menu. |
| `showAdmin` | `boolean` | Whether the menu offers Administration. |
| `logoutAction` | `() => Promise<void>` | Server action, passed through to the profile menu. |
| `viewportPinned` | `boolean` | Whether the reader pinned the layout by hand. |
| `extraCrumbs` | `Breadcrumb[]` | Appended after `[Module] › [Section]` — a record's name, say. Rarely needed. |
| `headerActions` | `ReactNode` | **Whole-app** actions only. Page actions belong on the page. Every shell passes [`MessageQueueHost`](#messagequeue--monitorwarningdialog) here. When `hideHeader` drops tier 3 on the full layout, this is routed into `ModuleRail`'s `utility` slot instead rather than being lost. |
| `hideHeader` | `boolean` | Default `false`. Drops tier 3 on the **full layout only** and moves the profile menu into the rail. Ignored on compact, which needs the header to switch module — **and ignored whenever `tree` is set**, because the tree has no utility zone to rehome the profile menu into, so honouring it would leave the screen with no way to log out. Only the home screen sets it. |
| `tree` | `NavigationTree?` | The whole app's navigation. Supplied → the **full layout** renders one [`NavTree`](#navtree) instead of the rail and the panel. Omitted → the original two tiers. **Compact ignores it entirely.** |
| `expandedModules` | `string[]?` | The reader's stored expanded set. Tree only. |
| `onExpandedChange` | `(slugs: string[]) => void` | Persists it — a server action in practice. Tree only. |
| `adminTreeModule` | `TreeModule?` | Administration as a tree heading. Passed to `NavTree` only when `showAdmin`. |
| `navTexture` | `ResolvedNavTexture?` | The navigation's background picture, threaded to whichever surface is drawn. **Not tree-only**, unlike the three props above: one app-wide setting covers desktop and compact. From `getNavTreeData`. |

**`sections` is still required when `tree` is set.** They feed different layouts —
`sections` the compact bar and the breadcrumb, `tree` the desktop column. A shell that
passes only one leaves a layout with no navigation.

**Usage.** A **module** never renders this directly. It renders [`ModuleShell`](#moduleshell),
which fills in every prop. Only the screens that belong to no module call it themselves:
`HomeShell` (home, account) and `admin/layout.tsx`. Those are server components that can
read `deps`:

```tsx
<TwoTierShell links={links} sections={sections} module={{ name, icon, href }} ...>
  {children}
</TwoTierShell>
```

### ModuleShell ⚑

**Route-local**, in [`src/app/(protected)/module-shell.tsx`](src/app/(protected)/module-shell.tsx).
It's a server component that reads `cookies()` and `deps`, so it can't live in
`src/components/`.

It is the chrome every module renders inside. It reads the reader, `getNavTreeData` (the
tree, the expanded set and the module links), the module's admin-edited name and icon, and
its texture row. Then it renders `TwoTierShell` plus the texture wrapper `<div>`. Each
module's `*-shell.tsx` is a wrapper of about 25 lines:

```tsx
<ModuleShell
  slug="tools" fallbackName="Tools" fallbackIcon="tool" iconNamespace="tools"
  sections={() => toSectionNodes(TOOLS_SECTIONS, TOOLS_SECTION_INFO, TOOLS_SECTION_ICONS, toolsSectionHref)}
>
  {children}
</ModuleShell>
```

| Prop | Type | Notes |
|---|---|---|
| `slug` | `string` | The `sys_modules` slug. Also keys the texture row and the module href. |
| `fallbackName` / `fallbackIcon` | `string` | Shown only when the module row is missing; the admin-edited values win. |
| `iconNamespace` | `string` | **Required, never derived from the slug.** Investments uses `"stock"`; Code Library and Video Library export a constant. A wrong one orphans uploaded section icons. |
| `sections` | `({ isAdmin }) => SectionNode[]` | Built per render. Household uses `isAdmin` to show Configuration to admins only. A grouped module builds its groups here. |

`toSectionNodes(slugs, info, icons, href)` (same file) builds a flat list from the four
exports every `*-sections.ts` publishes. A grouped module calls it once per group.

**Don't place the tiers yourself.** Their widths are published as CSS variables and
`.app-main`'s padding is derived from them; a caller positioning a tier by hand becomes the
fourth thing that has to agree on the rail width and the first to drift.

**Responsive:** has a compact mode — the rail becomes a dropdown in the header and the
panel becomes a bottom sheet. That fork is a genuinely different component, which is why it
reads `useIsCompact()` rather than `max-lg:`.

---

## NavTree

**Desktop navigation.** One 260px column carrying the whole app: a filter box, a Home
leaf, then every accessible module as a collapsible heading with its sections underneath.
Replaces `ModuleRail` *and* `SectionPanel`'s desktop column — it answers both "which
module" and "which section" at once.

**Folders** come in on `tree.folders` (Media Center): a folder is a slab like a module's
whose children are module slabs. Its heading only opens and closes; its state is stored in
the same expanded set as `folder:<id>`, and it opens with the active module. While
filtering, a folder holding a match is drawn open.

Renders on the `full` layout only. `TwoTierShell` guards that; compact keeps the
two-tier bottom bar, which is a genuinely different shape rather than a restyle of this
one — see design.md, *Navigation: the tree (desktop) and the two-tier bar (compact)*.

- **Source:** [src/components/nav-tree.tsx](src/components/nav-tree.tsx)
- **Import:** `import { NavTree } from "@/components/nav-tree";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `tree` | `NavigationTree` | From `buildNavigationTree`. Built server-side by `getNavTreeData`. |
| `activeHref` | `string` | The current path — the active row, and which module opens by default. |
| `expandedModules` | `string[]` | The reader's stored expanded set, resolved server-side so the first paint is already the shape they left it in. |
| `onExpandedChange` | `(slugs: string[]) => void` | Persists the set. Fire-and-forget: the tree has already moved, and a failed write costs a chevron, not a navigation. |
| `adminModule` | `TreeModule?` | Administration as a final heading. `TwoTierShell` passes it only when `showAdmin`. |
| `isOpen` | `boolean?` | Default `true`. `false` renders a 28px strip carrying one reopen control — **not** a navigable rail. |
| `onOpenChange` | `(open: boolean) => void` | The `«` in the tree closes it; the `»` in [`AppHeader`](#appheader) brings it back. State and storage key are shared with the section panel's old collapse. |
| `texture` | `ResolvedNavTexture?` | An optional background picture, from `@/lib/nav-texture` via `getNavTreeData`. Gates a `::before` layer; omitted renders no layer at all. Set app-wide at **Admin → Display Settings → App Texture → Toolbar texture**. |
| `className` | `string?` | Merged last. |

**Filtering is `src/lib/navigation/filter.ts`, not this component.** Matching and ranking
over ~70 sections is logic; this renders the result and paints the highlight.

**A group heading can itself be a page.** Sections carrying the same `group` draw as a
nested box inside their module's slab. When those sections also carry `groupHref`, the
box's header becomes a link with `groupIcon` beside it; without one it stays a plain
label, which remains the common case ("Configuration" has no page of its own). The
grouping is still a flat field — *consecutive* sections sharing a `group` are what makes
one, so the nested box is a rendering of that field and not a second level of data. A
group interrupted and resumed in the array therefore draws as two boxes.

**Icon slots.** Section icons resolve through `sectionSlotId`, so they stay individually
replaceable. Four modules' slot namespaces differ from their slug (`investments`→`stock`,
`csv-analysis`→`csv`, `music-library`→`music`, `picture-gallery`→`gallery`) — the
`SLOT_NAMESPACES` table in this file is the other half of the `iconNamespace` prop each
`*-shell.tsx` passes, and the two must agree or uploaded icons vanish in one of them.
**That table now lives in [src/components/nav-slot-namespaces.ts](src/components/nav-slot-namespaces.ts)**,
shared with [`SectionStrip`](#sectionstrip); `nav-tree.tsx` keeps a local alias so the
rest of the component reads unchanged. Two copies would drift silently — a wrong
namespace derives an unregistered id and falls back to the generic glyph rather than
erroring.

## NavTabs

**Desktop navigation, horizontal shape.** One band across the top carrying Home, the
modules as tabs, a `More ▾` overflow menu and — at the trailing edge — the bell and the
profile menu. The full-layout alternative to [`NavTree`](#navtree), chosen per reader by
the **Desktop navigation** preference; see design.md, *The full layout's two shapes*.

Renders on the `full` layout only, and only when that preference is `horizontal`.
`TwoTierShell` guards both. Compact never draws it: the bottom bar already owns the
module list there, and a second switcher at the opposite edge is the split the two-tier
shell exists to remove.

**Folders** (`folders?: TreeFolder[]`, Media Center): a folder is **one** tab, a button
that opens a menu of its modules, highlighted while you are in any of them. It counts as a
single tab when the row decides what fits; in the `More ▾` menu it is a label with its
modules indented.

- **Source:** [src/components/nav-tabs.tsx](src/components/nav-tabs.tsx)
- **Import:** `import { NavTabs } from "@/components/nav-tabs";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `modules` | `TreeModule[]` | Every module the reader can reach, in registry order (`sequence`). Nothing here re-sorts. |
| `home` | `TreeSection` | The Home leaf, drawn as the leading icon-only tab. Its `href` and `label` are used; **its `icon` is not** — see *Home's mark comes from the slot* below. |
| `activeHref` | `string` | The current path. Also closes the overflow menu on navigation. |
| `activeModuleSlug` | `string?` | The highlighted tab — and the one `splitTabs` guarantees is never hidden in the menu. |
| `adminModule` | `TreeModule?` | Administration as a final tab. `TwoTierShell` passes it only when `showAdmin`. |
| `utility` | `ReactNode?` | The bell and the profile menu. **Required in practice:** this shape drops tier 3, so omitting it strands logout. |
| `texture` | `ResolvedNavTexture?` | The same app-wide background picture the tree and the compact bar take. |

**The row measures itself.** Twelve modules do not fit one row at any realistic width,
and how many do depends on the window *and* on how long the admin made the module names.
So a `ResizeObserver` measures a rendered tab, divides the usable width by it, and hands
the capacity to `splitTabs` in [src/lib/navigation/tab-overflow.ts](src/lib/navigation/tab-overflow.ts).
**The decision is that pure function, not this component** — which is what makes "the
active module is never in the overflow menu" a tested rule rather than a rendering
accident. The first measure runs in `useLayoutEffect` so the row never paints wide and
then visibly collapses.

**The active tab is swapped into the last slot**, never prepended. Prepending would shift
every other tab sideways as the reader navigates, so tabs would never sit still.

**Home's mark comes from the slot, not from `home.icon`.** The leading tab draws
`SlotIcon` on `chrome_tree_home` — the same slot [`NavTree`](#navtree) uses, so a reader
who has replaced Home's icon sees it in both nav shapes. `home.icon` is the string
`"home"`, which is a **module** icon name and *not* a tree concept, so the bare
`<TreeIcon name="home">` this tab shipped with resolved to `null` and drew an empty 16px
box. Icons that mark a place go through a registered slot; that rule is what catches this.

## SectionStrip

**Desktop navigation, horizontal shape — tier 2.** The current module's sections as a row
of chips beneath [`NavTabs`](#navtabs). Ungrouped sections are chips; each run sharing a
`group` collapses into one dropdown, which is what makes Journal's 23 sections and
Classroom's 19 fit a single row at all.

Renders nothing when the module has no sections — Clips, Games, Music Library and CSV
Analysis are all sectionless, and an empty band is a rule across the page that says
nothing. Full layout only, same guards as `NavTabs`.

- **Source:** [src/components/section-strip.tsx](src/components/section-strip.tsx)
- **Import:** `import { SectionStrip } from "@/components/section-strip";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `moduleSlug` | `string` | The module these sections belong to, for resolving their icon slots. |
| `sections` | `TreeSection[]` | In declaration order. **Sections of one group must be adjacent** — adjacency is what defines a run, exactly as in `NavTree`. |
| `activeHref` | `string` | The current path. A dropdown whose menu holds it keeps the active styling, so navigating into a group never leaves the strip with nothing marked. |

**Icon slots** resolve through `sectionSlotId` and the shared
[`SLOT_NAMESPACES`](src/components/nav-slot-namespaces.ts) table, identically to the tree —
the same uploaded override shows in both shapes.

## DesktopNavStylePreview

A thumbnail diagram of one full-layout navigation shape, for the radio cards on the
account screen's **Desktop navigation** picker. The full-layout counterpart of
`NavStylePreview`, and deliberately a separate component: that one is a portrait phone
thumbnail whose interesting part is the bottom bar, this one is landscape and shows
*where navigation lives*.

Drawn with divs and theme tokens rather than shipped as an image, for the same three
reasons as its compact twin: it follows the reader's theme, stays legible at any zoom,
and costs no upload — and therefore no icon slot, since nothing in it is a glyph standing
for a place. It is a **diagram**, not a live render of `NavTree` or `NavTabs`.

- **Source:** [src/components/desktop-nav-style-preview.tsx](src/components/desktop-nav-style-preview.tsx)
- **Import:** `import { DesktopNavStylePreview } from "@/components/desktop-nav-style-preview";`
- **Client component:** no

| Prop | Type | Notes |
|------|------|-------|
| `style` | `DesktopNavStyle` | Which shape to draw — `tree` or `horizontal`. |
| `selected` | `boolean?` | Tints the navigation surface brass, so the picture itself shows the active option. |
| `className` | `string?` | Merged last. |

## ModuleRail

> **No call site — pending deletion.** `NavTree` replaced this on the desktop and the
> compact bar always owned phones, so nothing renders it. Kept for one release as a cheap
> revert. **Restyling it will not change any screen.**

Tier 1: a 48px icon-only column of modules, fixed to the left edge. Renders on the `full`
layout only — `TwoTierShell` swaps in a dropdown on compact.

- **Source:** [src/components/module-rail.tsx](src/components/module-rail.tsx)
- **Import:** `import { ModuleRail } from "@/components/module-rail";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `links` | `ModuleRailLink[]` | `{ slug, name, href, icon, hint? }`. |
| `isActive` | `(href: string) => boolean` | Supplied by the shell, which owns the pathname. |
| `showAdmin` | `boolean` | Default `false`. Shows the Administration gear in the bottom zone. |
| `profile` | `ReactNode` | Optional. The profile menu, below Administration. Passed only by the home screen, whose full layout has no header for it. A slot, so the rail never imports auth. |
| `utility` | `ReactNode` | Optional. Whole-app header actions — today the message queue's bell — rendered above `profile` and its divider. Passed for the same single reason `profile` is: the home screen hides tier 3 on the full layout, and design.md rule 6 requires a screen that hides a surface to rehome what lived there. Every other screen keeps these in the header. |

Active state is a tint **and** an accent edge bar — at 48px with no label, a tint alone is
easy to miss. The width comes from `--module-rail-width` (48px: the 40px buttons plus 4px
each side); never hardcode the number. The buttons are deliberately under the 44px minimum
tap target — the rail is pointer-only and renders nothing on compact.

**Elevation:** `.shell-slab-raised` — `Button`'s hard offset shadow turned to point right,
shared with `SectionPanel`. The sanctioned exception to design.md's "no surface takes the
button treatment"; see that rule before copying it anywhere else.

**Three zones, top to bottom:** the app mark, the scrolling module list (`flex-1`), and a
bottom utility zone holding the Administration gear — and, on the home screen only, the
profile menu beneath it. The utility zone sits *outside* the
scroller so it stays reachable with a dozen modules loaded. Administration is chrome, not
a module — it has no row in `sys_modules` — so it gets a divider and its own `AdminIcon`
glyph rather than joining the list.

**Responsive:** renders `null` on compact by the shell's choice, rather than restyling.
Administration therefore reaches compact only through `UserMenu`, which keeps its own
Administration row for exactly that reason.

---

## NavPending

Navigation feedback: what the app shows between a nav click and the new screen.

Every nav row links to a **server-rendered** route, so the click starts an RSC fetch and
React keeps the *old* screen up until the payload lands. On a light section that is
invisible; on a heavy one the app reads as hung, and the reader clicks again. These four
say the click was heard.

- **Source:** [src/components/nav-pending.tsx](src/components/nav-pending.tsx)
- **Import:** `import { NavLinkRow, NavRowPending, NavPendingProvider, NavProgressBar } from "@/components/nav-pending";`
- **Client component:** yes

| Export | What it is |
|--------|-----------|
| `NavLinkRow` | A nav `<Link>` that takes the wait cursor (`cursor-progress`) and dims while its own navigation is in flight. Nav rows use this **instead of** a bare `<Link>`. |
| `NavRowPending` | Wraps a row's icon; swaps it for a spinner while that row is loading. Sized by the `className` you pass, so the row never changes width. |
| `NavPendingProvider` | Collects "a row is loading" from every nav surface. Wraps the shell. |
| `NavProgressBar` | One sweep across the top of the content area while any row is loading. Renders nothing outside the provider. |

**The constraint that shapes all of this:** `useLinkStatus()` reads context that `Link`
itself provides, so it only works *inside* a `<Link>`. A component cannot read the status
of a link it is rendering — which is why `NavLinkRow` renders the link and puts the row's
classes on an inner element, and why `NavProgressBar` reads the provider rather than the
link. Next holds `pending` false for ~100ms, so a fast navigation never flashes.

**Call sites:** [`NavTree`](#navtree) (section rows, group headers, Home) and
[`SectionPanel`](#sectionpanel) (sheet section rows, sheet module rows). The provider and
the bar are in [`TwoTierShell`](#twotiershell). The compact rows matter most: a phone has
no cursor, so the spinner and the bar are the *only* feedback there.

Styles (`.nav-pending-spinner`, `.nav-progress-track`, `.nav-progress-fill`) live in
`globals.css`, with a `prefers-reduced-motion` branch that keeps both visible — they are
the only signal a click landed, so neither switches off.

| Prop | Type | Notes |
|------|------|-------|
| `href` | `string` | `NavLinkRow`. Doubles as the row's id in the provider. |
| `id` | `string` | `NavRowPending`. The row's href. |
| `active` | `boolean?` | `NavLinkRow`. Sets `aria-current="page"`. |
| `onClick` | `() => void` | `NavLinkRow`. Closes the compact sheet, etc. |
| `className` | `string?` | The row's normal classes (`NavLinkRow`), or the icon's size classes (`NavRowPending`). |
| `wrapperClassName` | `string?` | `NavLinkRow`. Classes for the `<a>` itself — margins and anything else positioning the row in its parent, which cannot move onto the inner element. |

## SectionPanel

Tier 2: the current module's sections. **Two shapes, picked by layout** — a fixed 240px
column on `full`, and on compact a bottom bar that carries tier 1 as well, in whichever of
two arrangements the reader has chosen.

`moduleFolders?: TreeFolder[]` (Media Center): in compact's module list a folder is an
uppercase label with its modules indented under it — a label, not a third drill-in level.

- **Source:** [src/components/section-panel.tsx](src/components/section-panel.tsx)
- **Import:** `import { SectionPanel, type SectionNode } from "@/components/section-panel";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `sections` | `SectionNode[]` | `{ id, label, href, hint?, icon?, children? }`. |
| `module` | `{ name; icon }` | Named in words at the head — this is what keeps the icon-only rail honest. |
| `activeHref` | `string` | Usually the pathname. |
| `isCompact` | `boolean` | Passed down by the shell, not read here. |
| `isOpen` / `onOpenChange` | `boolean` / `(open) => void` | Desktop only; the header's `»` is the way back. |
| `moduleLinks` | `CompactModuleLink[]` | Tier 1, for compact's bar to switch between. Desktop ignores it — there the rail is tier 1. With no sections these become a **module-only bar**; empty *and* sectionless renders nothing. |
| `navStyle` | `"drill-in" \| "segmented"` | Which compact arrangement. Desktop ignores it. From `useCompactNavStyle()` via the shell. |
| `texture` | `ResolvedNavTexture?` | The same background picture [`NavTree`](#navtree) draws — **one app-wide setting feeds both**, so the navigation reads the same at either width. Spread onto all three compact bar shapes. |

**Open or closed — there is no middle state**, deliberately unlike the old `TreeNav`'s
full/rail/strip. A 48px icon rail for sections beside the 48px rail for modules is two
ambiguous glyph columns side by side.

Nested groups are an accordion on desktop and **kept as plain headings on compact** — a
heading is a label, not a level, so nothing costs an extra tap and a module with ten
sections in three groups stays readable on a phone. (Compact used to flatten them away;
that was wrong for exactly the modules that needed the structure most.) `flattenSections`
is still exported, and is what finds the active section for the bar's label.

**On desktop each group is one slab**, the same treatment [`TreeNav`](#treenav) gives its
groups. A group row plus its children sit in a single `.card-embossed` container
(`rounded-lg border border-line bg-paper-raised`), the group row takes a `border-b
border-line` only while expanded, and the children are tied to it by a hairline **spine +
elbow** in `bg-line` — a vertical rule down the card's inner edge with a short elbow out
to each child, the spine stopping at the last child's elbow so it never dangles. Before
this, a heading and its children were separated only by indentation, which is the weakest
signal available in a 240px column: Administration's *Configuration* group read as six
unrelated links. All of it is `aria-hidden` decoration — the accordion's
`aria-expanded`/`aria-controls` wiring is unchanged.

**Compact does not get the cards.** The bottom sheet is already a card, and boxes inside a
box read as clutter rather than structure; the sheet keeps its uppercase group headings.
That is why this lives in `SectionGroup` (desktop) and not in `SectionSheetList`.

**Compact carries both tiers on one edge.** The bar opens one sheet showing either the
sections or the module list; `navStyle` decides whether that's a drill-in with a
`‹ Modules` back arrow or a bar split into two halves. The header has no module switcher
when a page has sections — see design.md, *What compact does differently*.

**Responsive:** has a compact mode (bottom bar + sheet, ~44px touch targets, safe-area
padding).

---

## NavStylePreview

A small picture of what one compact navigation style looks like on a phone — the module and
section bar at the bottom, drawn as a diagram. Used by the Account screen's *Phone
navigation* picker, where the whole point is comparing the two side by side.

- **Source:** [src/components/nav-style-preview.tsx](src/components/nav-style-preview.tsx)
- **Import:** `import { NavStylePreview } from "@/components/nav-style-preview";`
- **Client component:** no — it has no state and no handlers

| Prop | Type | Notes |
|------|------|-------|
| `style` | `CompactNavStyle` | Which arrangement to draw. |
| `selected` | `boolean` | Tints the bar brass and brightens the frame, so the picture itself shows the active choice. |
| `className` | `string` | Merged last. The picker uses it for a `peer-focus-visible` ring. |

**Divs and theme tokens, not an image.** It follows the reader's colour theme (a captured
PNG would be wrong on every theme but one), stays crisp at any zoom, and needs no upload —
which is also why it has **no icon slot**: nothing in it is a glyph standing for a place.

**A diagram, not a live render.** Deliberately not a real `SectionPanel`: embedding the
shell in a settings card would drag a router and a module list into a preview, and the
preview needs to show the bar *closed*, which is the state the real one hides.

**Adding a third style** means a case here plus a catalogue entry in
`src/lib/user-preferences/nav-style.ts` — see design.md, *The bar has two arrangements*.

**Responsive:** fixed 64×96px at every layout; it's an illustration, not a layout element.

---

## AppHeader

Tier 3: a slim utility bar carrying the breadcrumb, whole-app actions and the profile menu.

- **Source:** [src/components/app-header.tsx](src/components/app-header.tsx)
- **Import:** `import { AppHeader, type Breadcrumb } from "@/components/app-header";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `crumbs` | `Breadcrumb[]` | `{ label, href?, icon? }`. The last is the current page and never a link. |
| `moduleSwitcher` | `ReactNode` | Compact folds the module dropdown in here — but only on a page with **no sections**, where no bottom bar renders. |
| `actions` | `ReactNode` | Whole-app actions only — search, notifications. |
| `profile` | `ReactNode` | The shell passes `UserMenu`, so this file doesn't import auth. |
| `onExpandPanel` | `() => void` | Renders the `»` that restores a collapsed panel. |

**The breadcrumb is load-bearing.** With the panel collapsed it is the only thing naming the
current section in words — don't drop it to make room.

**Responsive:** `sticky`, not `fixed` — it sits inside the content column, so one
`padding-left` on `.app-main` positions it and the page body together.

---

## NavMenus

The two dropdown menus the navigation shares. Both are placed by
[`TwoTierShell`](#twotiershell) — you rarely render them directly.

- **Source:** [src/components/nav-menus.tsx](src/components/nav-menus.tsx)
- **Import:** `import { ModuleMenu, UserMenu, type NavLink } from "@/components/nav-menus";`
- **Client component:** yes (both own dropdown open/close state)

| Export | What |
|---|---|
| `ModuleMenu` | The compact layout's module switcher, folded into `AppHeader`. Props: `links: NavLink[]`, `isActive: (href) => boolean`. |
| `UserMenu` | The profile menu — account, layout switch, Administration, log out. Props: `currentUser`, `showAdmin`, `logoutAction`, `viewportPinned`, `isAdminRoute`, `placement`. `placement` is `"header"` (default, panel opens down-left) or `"rail"` (opens rightward from the bottom, for the home screen's 48px column). |
| `NavLink` | `{ slug, name, href, icon, hint? }` — one module, shared by the rail and the menu. |

This file was `AppChrome`, a top bar on every page. That bar is gone with the move to the
two-tier shell; these two menus survived because both are still needed and neither belongs
to a single tier. They stay in one file because they share `useDropdown` and the
`menuItem`/`menuPanel` classes, which is what makes them read as one pattern.

**Responsive:** unchanged at both layouts — they're dropdowns, already small. `ModuleMenu`
is only *rendered* on compact, but that's the shell's call, not a style fork.


## TickerLogo

A stock or ETF's logo beside its symbol, falling back to the symbol's initials.

- **Source:** [src/components/ticker-logo.tsx](src/components/ticker-logo.tsx)
- **Import:** `import { TickerLogo } from "@/components/ticker-logo";`
- **Client component:** yes (it swaps to the fallback on the image's `onError`)

| Prop | Type | Notes |
|------|------|-------|
| `ticker` | `string` | Upper-cased internally; only `A-Z0-9.-` symbols resolve. |
| `size?` | `number` | Pixel square. Default `24`; use `20` in dense grids. |
| `className?` | `string` | Merged last. |

```tsx
{
  key: "ticker",
  header: "Ticker",
  value: (row) => row.ticker,
  render: (row) => (
    <span className="flex items-center gap-2">
      <TickerLogo ticker={row.ticker} />
      {row.ticker}
    </span>
  ),
}
```

**Used by:** the Investments grids — positions and transactions
[stock-positions-view.tsx](src/app/(protected)/modules/[slug]/stock-positions-view.tsx),
plus the watch list, analytics and next-day-actions views.

**Notes:** points at `/api/stocks/tickers/<ticker>/logo`, which downloads the logo on
first request and caches it in `inv_ticker_logos` (bytes in the DB, never in a page
payload). **A missing logo is the normal case** — most ETFs have none — so the route
answers 404 and the component draws the monogram; a "nothing found" result is cached so
the same ticker isn't re-requested on every render. Images are `loading="lazy"`, so a
long grid only fetches what's on screen.

---

## AppVersionWatch

Notices that this client is running an older build than the server serves, and offers a
reload that actually picks up the new one. **Mount once in the root layout** — it is not a
page-level component, and a second instance would mean two prompts.

- **Source:** [src/components/app-version-watch.tsx](src/components/app-version-watch.tsx)
- **Import:** `import { AppVersionWatch, clearCachesAndReload } from "@/components/app-version-watch";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `bootBuildId` | `string \| null` | The build id that served this document. From `getAppVersion(deps.buildIdRepo)`. `null` under `next dev`, which disables the check entirely. |

```tsx
const { buildId } = getAppVersion(deps.buildIdRepo);
<AppVersionWatch bootBuildId={buildId} />
```

**Used by:** [src/app/layout.tsx](src/app/layout.tsx). Its exported
`clearCachesAndReload()` also backs the "Clear cache & relaunch" button on
[Administration → About](src/app/(protected)/admin/about/view.tsx) — the manual control and
the automatic prompt deliberately share one definition of "refresh".

**Notes:** the problem it exists for is that **an installed PWA is suspended, not closed**
— reopening it resumes a days-old document that never re-requests anything, so a deploy
that is live on a desktop stays invisible on a phone. Hence the check runs on
`visibilitychange`, not on a timer: coming back to the foreground is both the moment the
app might be stale and the only moment a suspended app runs code at all. Nothing polls.

`clearCachesAndReload()` clears Cache Storage, unregisters any service workers, then
`location.replace()`s onto a URL carrying a `__v` timestamp. Both cache steps are **no-ops
today** — the app registers no service worker — and are kept so the button doesn't silently
stop working if one is ever added. The cache-busting URL is the part that does the real
work: **no web API can reach the browser's own HTTP cache**, so the only way past it is to
request a URL it has no entry for. The `__v` parameter is stripped via `replaceState` after
load so it never reaches a bookmark.

Renders `null` until the builds differ; then a `fixed top-0 z-40` strip. Pinned to the
**top** deliberately — the bottom edge already stacks the compact section trigger and the
music player on published heights, and a transient bar shouldn't join that contract or make
`.app-main` reserve space for it. Pads by `env(safe-area-inset-top)` since the app paints
under the Dynamic Island. Responsive via `max-lg:` (centred on desktop, label-and-actions
spread on a phone). Dismissible on purpose: an unskippable reload prompt mid-edit would
lose what was being typed, and it returns on the next foreground.

---

## JournalPinButton

The pinned toggle for one journal entry — a thumbtack that fills in when the entry is
pinned. A pinned entry appears on the Journal home screen's **Pinned Entries** card and
matches the `pinned = yes` filter.

Shared because both entry forms carry it: **New Journal Entry** and the inline editor on
an entry's own screen. The two must not drift into a solid peg on one and a hollow one
on the other.

- **Source:** [src/components/journal-pin-button.tsx](src/components/journal-pin-button.tsx)
- **Import:** `import { JournalPinButton } from "@/components/journal-pin-button";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `isPinned` | `boolean` | Drives the fill (`pushpin-filled` vs `pushpin`) and the label. The component holds no state of its own. |
| `onToggle` | `() => void` | Raised on click. The caller flips its own state — this never decides the outcome. |
| `disabled?` | `boolean` | Default `false`. Grey it out while the form it sits on is saving. |
| `className?` | `string` | Merged last, so it wins. |

```tsx
<JournalPinButton isPinned={isPinned} onToggle={() => setIsPinned(!isPinned)} disabled={isBusy} />
```

**Why `pushpin` and not `pin`.** `pin` is a map pin — the mark for a saved *place* —
and the location picker draws it on the very same entry form. One glyph meaning both
"this entry is kept" and "this is where it happened" on one screen is the collision this
pair was drawn to avoid. It is also not `star`/`heart`: both are taken by favourites
elsewhere, while the column, the filter and the button all say *pinned*.

**A clothespin was drawn first and rejected — don't retry it.** Six peg variants were
rendered at 16/24/48px; at 16px every one collapsed into an "H" or an upside-down "T",
and the filled twin became a solid block with no peg left in it. An angled peg on a
washing line was the best of them and still failed below 24px. The metaphor is good and
simply does not survive icon size.

**Outline vs solid carries the state**, exactly as the favourite star does, so both
glyphs are the same silhouette — the press reads as a fill, not a swap. Both are in
`ALWAYS_CLASSIC`, so a themed icon set can't redraw them and lose the distinction, and
**no icon slot points at either**: this is a state toggle on a button, not a place.
(The Pinned Entries *card header* is a place, and does have a slot —
`journal_card_pinned_entries`.)

**It does not write.** Both callers hold the pin in form state until Save, so pinning
behaves like every other field on the form rather than being the one control that saves
itself. The New Entry form uses the same `Button` shell as its lock toggle instead of
this component, because there the control has to sit on the baseline with Save and Clear
and wrap with them on a phone.

---

## PlayingCard

One playing card, drawn rather than illustrated: corner indices, the traditional pip
layout per rank, a lettered panel for the courts, and a patterned back. **Every card in
every card game uses this** — do not hand-roll a rank-and-glyph rectangle.

- **Source:** [src/components/playing-card.tsx](src/components/playing-card.tsx)
- **Import:** `import { PlayingCard } from "@/components/playing-card";`
- **Client component:** no (it renders no hooks; it is used inside client views)

| Prop | Type | Notes |
|------|------|-------|
| `card?` | `Card` | From `@/lib/games`. **Omit for a face-down card** — a hole card or a stock pile. |
| `size?` | `"sm" \| "md" \| "lg"` | Default `"md"`. 48/64/84px wide, all at the 2.5:3.5 poker ratio. |
| `empty?` | `boolean` | A dashed outline for a table position that holds nothing yet. |
| `dimmed?` | `boolean` | For a card out of play but still shown. |
| `selected?` | `boolean` | Draws the brass ring — a card the player has picked. |
| `lifted?` | `boolean` | Raises the card off the table — one in the hand being acted on. |
| `onClick?` | `() => void` | Makes it a `<button>`. Omit for display only. |
| `dealing?` | `CardDeal` | **Flies the card in from a deck.** Only on the frame it arrives — see the notes. |
| `className?` | `string` | |

`CardDeal` is `{ delayMs?, fromX?, fromY?, spinDeg?, durationMs? }` — where the card
starts *relative to where it lands*, and when. `DEAL_MS` (300) is the default duration.

```tsx
<PlayingCard card={hand.cards[0]} size="lg" />
<PlayingCard size="lg" />           {/* face down */}
<PlayingCard size="lg" empty />     {/* an empty seat */}
```

**Used by:** [`CardHand`](#cardhand), and through it the Blackjack table
([game-blackjack-view.tsx](src/app/(protected)/modules/[slug]/game-blackjack-view.tsx));
directly by the Bridge table
([game-bridge-view.tsx](src/app/(protected)/modules/[slug]/game-bridge-view.tsx)) for the
four cards of a trick and for the face-down card that stands in for an opponent's hand.

**Notes:** every size steps down one level below 1024px via `max-lg:`, so a caller picks
one size and both screens work. Red suits are a **fixed** `text-red-500` across every
theme — the same semantic exception `Button`'s `danger` variant makes, since a red suit
is a property of the deck, not the palette. A face-down card is given **no** `card` prop
at all rather than a card plus a hidden flag, so a concealed value is never in the DOM.
Court cards are a large letter, not figure art: hand-drawn courts are a big asset job and
turn to mud at 84px.

A card is styled as a **physical object**, not a printed panel: `.playing-card-face`
(a lit top edge, a shaded underside, a diagonal sheen and a two-stop cast),
`.playing-card-rim` (the inner hairline that sells the cut corner) and
`.playing-card-back` (the same thickness, no sheen — a white wash would mute the brass
lattice that makes a back read as a back). All three are in
[globals.css](src/app/globals.css) and follow `.card-embossed`'s **edge-based** bevel
rather than `Button`'s hard offset, which is reserved for things that move when pressed.
Every layer is translucent black/white over the theme's own `bg-paper`, so it works on a
white Daybreak card as well as the dark themes. An `empty` slot keeps its flat dashed
outline — a hole in the table is not an object on it.

`lifted` restates the cast longer and softer and raises the card 2px via **margin, not
`translateY`** — the deal animation owns `transform` on the same element and holds
`translate(0,0)` when it lands, so a transform-based lift would be silently cancelled for
any card that flew into an active hand.

`dealing` must be passed **only on the frame a card arrives**, never for a card already
on the table — a card given it on every render re-flies on every render. The component
has no memory, deliberately: knowing which cards are new is the caller's job, and so is
knowing where its deck sits. The animation itself is `animate-card-deal` in
[globals.css](src/app/globals.css) (per design.md, keyframes are named classes there);
this component only sets the custom properties. Under reduced motion the travel and spin
drop to a plain fade, because a card *arriving* is a real event and one that simply
materialises makes a table look like it changed on its own.

---

## CardHand

A row of playing cards with an optional title, total and badge — one player's hand, a
dealer's hand, or a shared board.

- **Source:** [src/components/card-hand.tsx](src/components/card-hand.tsx)
- **Import:** `import { CardHand } from "@/components/card-hand";`
- **Client component:** no

| Prop | Type | Notes |
|------|------|-------|
| `cards` | `readonly Card[]` | Left to right. Empty draws `placeholders` empty slots. |
| `title?` | `string` | Small heading — "Dealer", "You", "Board". |
| `total?` | `string` | **Already formatted.** A string, not a number — see the notes. |
| `totalNote?` | `string` | Muted note beside the total, e.g. `"showing"`. |
| `badge?` | `ReactNode` | Right of the title row: a stake, a result chip, a turn marker. |
| `size?` | `"sm" \| "md" \| "lg"` | Passed to `PlayingCard`. Default `"md"`. |
| `layout?` | `"spread" \| "fan"` | Default `"spread"`. `fan` overlaps for a large hand. |
| `hideFrom?` | `number` | Index from which cards are face down. `1` = a Blackjack hole card. |
| `placeholders?` | `number` | Empty slots drawn when `cards` is empty. Default `2`. |
| `active?` | `boolean` | Ring + tint for the hand in play, **and** lifts its cards off the table. |
| `dimmed?` | `boolean` | For a folded or busted hand. |
| `selectedIndex?` | `number` | Marks one card as chosen. |
| `onCardClick?` | `(card, index) => void` | Makes each card clickable. |
| `dealing?` | `(card, index) => CardDeal \| undefined` | Per card: a flight, or `undefined` to draw it in place. |
| `className?` | `string` | |

```tsx
<CardHand
  title="Dealer"
  total={formatTotal(total, soft)}
  totalNote={holeHidden ? "showing" : undefined}
  cards={state.dealer}
  hideFrom={holeHidden ? 1 : undefined}
  size="lg"
/>
```

**Used by:** the Blackjack table
([game-blackjack-view.tsx](src/app/(protected)/modules/[slug]/game-blackjack-view.tsx)),
for both the dealer row and each player hand; and the Bridge table
([game-bridge-view.tsx](src/app/(protected)/modules/[slug]/game-bridge-view.tsx)), for
the player's thirteen cards and for dummy, both with `layout="fan"`.

A second card game was added without changing either card component — `layout="fan"` and
`hideFrom` already covered a thirteen-card bridge hand. That is the payoff the
deck/rules split in [playing-cards.ts](src/lib/games/playing-cards.ts) was written for,
and the evidence that these two are genuinely reusable rather than Blackjack's internals
under a shared name.

**Notes:** `total` is a **formatted string** on purpose — what a total means is the
game's business, and Blackjack shows `"7/17"` for a soft hand where a poker game shows
nothing at all. Keeping the number out of here is what stops game rules leaking into a
shared component. Responsive through `PlayingCard`'s own `max-lg:` steps; `layout="fan"`
is the answer for a hand too big to spread on a phone.

`active` drives two cues, not one: the row's brass ring and tint, plus a physical lift on
every card in it (`PlayingCard`'s `lifted`). The ring says *which* hand, the lift says it
is the near one — deliberately two markers, since colour alone is a poor sole signal.

`dealing` is a **callback, not a set of indices**: a card's index shifts as a hand grows
and a split moves a card between hands, so an index-based flag would re-fly a settled
card the moment another landed beside it. Match on `card.id`. Note that a card id is
unique only *within* a shoe — `buildShoe` numbers cards deterministically, so a reshuffle
reissues them all, and a caller tracking seen ids has to reset when the deck is rebuilt.
Blackjack does this by resetting on an empty table
([game-blackjack-view.tsx](src/app/(protected)/modules/[slug]/game-blackjack-view.tsx),
`useDealtCards`).

---

## ChessBoard

A chessboard: eight by eight squares, the pieces standing on them, and the marks that
say what is going on — the square you have picked up, where that piece may go, the move
just played, a king in check, and a hinted move. **Any screen showing a chess position
uses this**; do not hand-roll a grid of divs with Unicode chess glyphs in them (see the
notes).

- **Source:** [src/components/chess-board.tsx](src/components/chess-board.tsx)
- **Import:** `import { ChessBoard, ChessPieceGlyph } from "@/components/chess-board";`
- **Client component:** no (it renders no hooks; it is used inside client views)

| Prop | Type | Notes |
|------|------|-------|
| `squares` | `readonly (ChessBoardPiece \| null)[]` | The 64 squares in **board order** — index 0 is a8. Never in display order; see the notes. |
| `orientation?` | `ChessColor` | Which side sits at the bottom. Default `"w"`. |
| `selected?` | `number` | The square the player has picked up. |
| `targets?` | `readonly number[]` | Where that piece may go — a dot on an empty square, a ring over a capture. |
| `lastMove?` | `{ from, to }` | The move just played, marked amber on both squares. |
| `checkSquare?` | `number` | A king in check, drawn with a red radial glow. |
| `hint?` | `{ from, to }` | A suggested move, marked blue. |
| `reachable?` | `readonly number[]` | **Show valid moves** — every square the player can move something to, washed faintly. |
| `movable?` | `readonly number[]` | The player's pieces that can move, outlined. |
| `influence?` | `ChessBoardInfluence` | **Sphere of influence** — `{ mine, theirs }`, two arrays of 64 booleans, drawn as corner wedges. |
| `onDragMove?` | `(from: number, to: number) => void` | A piece dragged onto a square. The same intent as the two taps; treat it that way. |
| `animate?` | `ChessBoardMove` | A move to **slide in**, played once when it changes. Not `lastMove`, which stays marked. |
| `onSquare?` | `(square: number) => void` | Raised with the **board** index, whatever the orientation. |
| `disabled?` | `boolean` | Stops every square being pressed. Does **not** dim the board — see the notes. |
| `showCoordinates?` | `boolean` | File letters and rank digits in the edge squares. Default `true`. |
| `className?` | `string` | |

`ChessPieceGlyph` is exported separately, for the pieces that appear away from the
board — the captured row, and the promotion picker.

```tsx
<ChessBoard
  squares={game.position.board}
  orientation={game.humanColor}
  selected={selected}
  targets={chessMoveTargets(game, selected)}
  onSquare={handleSquare}
  disabled={!isHumanTurn(game)}
/>
```

**Used by:** [Chess](<src/app/(protected)/modules/[slug]/game-chess-view.tsx>).

**Notes.**

- **Props in, events out, and no rules.** It does not know whose turn it is, which moves
  are legal, or what a piece is worth. Every one of those is decided in
  `src/lib/games/game-chess.ts` and handed in — which is what lets the same component
  draw a live game, a replayed position or a puzzle.
- **`squares` is always in board order, and flipping is the component's job.** A caller
  that reversed the array itself would get a board that is mirrored on one screen and
  not another, and the `onSquare` indexes would stop meaning what the library means by
  them.
- **The pieces are SVG, not the Unicode chess block.** U+2654–U+265F exists everywhere,
  but the white pieces are outlines and the black ones solid, so which is which depends
  on the font — and several platforms render them as emoji, at a size and colour the
  page does not control. Same call `PlayingCard` and `MahjongTile` both make, for the
  same reason. Both colours are drawn from one set of paths and told apart by fill and
  stroke, so a white piece reads on a light square and a black one on a dark square.
- **The board's colours are literal and do not invert.** That is the licence `design.md`
  grants the mahjong tile — *it's an object, not a surface* — and it stops at the
  board's edge: every control and panel around it is on theme tokens. The values live in
  `globals.css` under `--chess-*`.
- **`disabled` does not dim anything.** A board that greyed out while the computer
  thought would look broken for a second a move, so the squares stay fully legible and
  are merely unpressable.
- **The squares are plain `<button>`s, not `Button`.** 64 hard offset shadows in one
  grid is what `design.md` → *A dense grid of keys is not a row of buttons* rules out;
  this follows `.sudoku-cell` and `.calc-key`.
- **It is one tab stop, and the arrows walk it.** Sixty-four buttons would be
  sixty-four tab stops, which makes reaching anything past the board an exercise in
  patience. The focused square takes `tabIndex={0}` and the rest `-1`, which is how a
  grid of controls is meant to behave.
- **Dragging and tapping raise different events on purpose.** `onSquare` is one square;
  `onDragMove` is both at once. The chess view funnels them into one function, so a
  drag can never become a second, subtly different way to make a move — but the board
  does not assume that, because a caller might want to refuse drags and keep taps.
- **The slide animation needs no overlay and no measurement.** The squares are a uniform
  grid, so the distance is the difference in rows and files as a percentage of a square,
  handed to one CSS keyframe as two custom properties. It goes under reduced motion:
  the move is already shown by the two marked squares and by the move list, so the
  travel is decoration.
- **The two learning aids draw *under* every other mark, and only one is a wash.** The
  board already had four full-square washes — selection, last move, check, hint — and a
  fifth and sixth would have made all six unreadable. So `reachable` is a deliberately
  faint wash and `influence` is a **corner wedge per side** instead. The wedge also
  solves what a wash cannot: a contested square shows green and red in opposite corners,
  where two blended washes would make a third colour meaning neither.

## MahjongTile

One mahjong tile, drawn rather than illustrated: a numeral over its suit mark, the
traditional dot lattice for the circles suit, a glyph for the honours, a panel for the
bonus tiles, and a grained back. **Every tile in every tile game uses this** — do not
hand-roll a glyph-in-a-rectangle, and do not reach for the Unicode mahjong block (see
the notes).

- **Source:** [src/components/mahjong-tile.tsx](src/components/mahjong-tile.tsx)
- **Import:** `import { MahjongTile } from "@/components/mahjong-tile";`
- **Client component:** no (it renders no hooks; it is used inside client views)

| Prop | Type | Notes |
|------|------|-------|
| `tile?` | `Tile` | From `@/lib/games`. **Omit for a face-down tile** — another player's rack, an undealt wall. |
| `size?` | `"sm" \| "md" \| "lg"` | Default `"md"`. 34/48/66px wide, all at a tile's 3:4 ratio. |
| `empty?` | `boolean` | A dashed outline for a board position that holds nothing yet. |
| `dimmed?` | `boolean` | For a tile out of play but still shown. |
| `selected?` | `boolean` | Draws the brass ring — the first tile of an attempted pair. |
| `free?` | `boolean` | A warm edge marking a tile as **playable**. For a solitaire layout — see the notes. |
| `lifted?` | `boolean` | Raises the tile off the table — one being acted on. |
| `onClick?` | `() => void` | Makes it a `<button>`, and enables the hover tilt. Omit for display only. |
| `dealing?` | `TileDeal` | **Flies the tile in from the wall.** Only on the frame it arrives. |
| `flying?` | `TileFly` | **Flies the tile off the board** — a matched pair leaving. The tile must stay mounted; see the notes. |
| `hinted?` | `boolean` | Marks the tile as half of a hinted pair. Its own prop, **not** `selected` — see the notes. |
| `className?` | `string` | |

`TileDeal` is `{ delayMs?, fromX?, fromY?, spinDeg?, durationMs? }` — the same shape as
`CardDeal`, and where the tile starts *relative to where it lands*. `TILE_DEAL_MS` (300)
is the default duration, matching `PlayingCard`'s `DEAL_MS` on purpose: a table that
deals cards in 300ms and tiles in 500 reads as two different apps.

```tsx
<MahjongTile tile={rack[0]} size="lg" />
<MahjongTile size="lg" />           {/* face down */}
<MahjongTile size="lg" empty />     {/* an empty board position */}
```

**Used by:** [Mahjong Match](src/app/(protected)/modules/[slug]/game-mahjong-match-view.tsx),
which positions tiles individually rather than in a rack,
[Mahjong](src/app/(protected)/modules/[slug]/game-mahjong-view.tsx) for the live discard
and each seat's melds, and [`MahjongWall`](#mahjongwall).

**Notes:** every size steps down one level below 1024px via `max-lg:`, so a caller picks
one size and both screens work.

**The tile does not follow the colour theme, and that is deliberate.** Its ivory body,
green back and pip colours are fixed values (`--tile-face`, `--tile-back`, `--tile-red`,
`--tile-green`, `--tile-blue`) declared in [globals.css](src/app/globals.css) — the one
sanctioned exception to design.md's theme-token rule, on the grounds that a tile is a
physical object made of a specific material rather than a surface. Using `bg-paper` here
turned the tile near-black on the dark themes, which is not a dark-mode tile but a
different object. The 3D still composites translucent black and white over the fixed
body, so the extrusion reads identically on every theme.

**Faces follow the real set's conventions, drawn from parts.** The Unicode mahjong block
(U+1F000–1F02B) would be a one-liner and is deliberately not used: those glyphs are
emoji-coloured on Windows, monochrome on macOS and missing on many Android builds, so the
same board would render three different ways. What is drawn instead:

| Suit / group | Face | Colour |
|---|---|---|
| Bamboo (條) | **Drawn canes** in the traditional row arrangement (`BAMBOO_ROWS`); the 1 is a bird | green |
| Circles (筒) | Concentric **rings** on the traditional 3x3 lattice (`CIRCLE_LAYOUTS`) | blue |
| Characters (萬) | A **Chinese numeral** over 萬 — 一萬, 二萬 … — never an Arabic digit | red |
| Winds | 東 南 西 北 | blue |
| Dragons | 中 / 發 / a **blue frame** for the white dragon, as a set prints it | red / green / blue |
| Flowers, Seasons | The glyph with the group ordinal in the corner | per tile |

Bamboo is the one that is easy to get wrong and was wrong at first: 條 means *stick*, so
a bamboo tile prints that many canes. A numeral there is not a stylisation, it is a
different tile. A face-down tile is given **no** `tile` prop at all rather than a tile
plus a hidden flag, so a concealed value is never in the DOM.

**A hint is `hinted`, not `selected`.** Routing a hint through `selected` was the first
attempt and it failed outright: every *free* tile already draws a thin brass ring, so a
hinted tile drawing a slightly thicker brass ring was invisible among forty of them.
`hinted` gets `.mahjong-tile-hinted` — a brass wash across the whole face plus a pulsing
glow — and suppresses the free ring on that tile so there is only one brass edge to read.
It is deliberately the loudest state a tile has, because it answers "where do I even
look" across a 144-tile board.

**`flying` needs the tile to stay mounted.** A board that unmounts a cleared tile on the
frame it is matched will never show the animation — an element that does not render cannot
animate out. The caller holds each cleared pair for `TILE_FLY_MS` before dropping it; see
`flyingPair` in
[game-mahjong-match-view.tsx](src/app/(protected)/modules/[slug]/game-mahjong-match-view.tsx).
The caller also owns the *direction*, because only it knows where each half of the pair
sat: the two tiles should leave **outward**, one to each side, which is what makes the exit
read as "those two went together" rather than as two tiles that happened to vanish at once.

**`free` marks the playable tiles, rather than dimming the blocked ones.** A solitaire
layout has most of its 144 tiles buried, and dimming the majority is far too heavy — so
the minority that can be picked up gets the warm edge instead. Omit it entirely for a
rack, where every tile is playable.

A tile is styled as a **thick block, not a sheet** — this is the one real visual
difference from a playing card and the reason the CSS is a separate set of rules rather
than shared: `.mahjong-tile` (the extruded body — a stack of hard 1px shadows walking
down and right, so the sides are a solid mass rather than a blur), `.mahjong-tile-face`
(the printed face inset into the body with a carved lip, bright top-left and dark
bottom-right — a surface sunk *into* the tile), `.mahjong-tile-back` (the same
extrusion, no sheen, a vertical bamboo grain) and `.mahjong-tile-lifted`. All are in
[globals.css](src/app/globals.css) and follow `.card-embossed`'s **edge-based** bevel
rather than `Button`'s hard offset, which stays reserved for things that move when
pressed. `--tile-depth` carries the thickness per size (3/5/7), driving both how far the
extrusion walks and how far a lifted tile rises. Every layer is translucent black/white
over the theme's own `bg-paper`, so it reads on a white Daybreak surface as well as the
dark themes. An `empty` slot keeps its flat dashed outline — a hole in the board is not
an object on it.

`lifted` **shortens** the extrusion while growing and softening the cast, which reads as
a tile held up off the table; scaling both up would just make a bigger tile. The rise is
**margin, not `translateY`** — the deal animation owns `transform` on the same element
and holds `translate(0,0)` when it lands, so a transform-based lift would be silently
cancelled for any tile that flew in.

A **clickable** tile also gets `.mahjong-tile-tiltable`: a small `rotate3d` tilt toward
the viewer on hover and focus, which is the one place a tile earns a real 3D transform —
it is being *turned* in the hand, and a flat lift cannot say that. `perspective` sits on
the tile rather than the rack, so the tilt is measured from each tile's own centre;
on a parent, tiles at the end of a long rack would skew toward the middle. Under reduced
motion the tilt goes entirely (unlike a dealt tile's fade) — it only says "you can pick
this up", which the pointer and the ring already say.

`dealing` must be passed **only on the frame a tile arrives**, never for one already on
the table, or it re-flies on every render. The animation is `animate-card-deal` in
[globals.css](src/app/globals.css) — shared with `PlayingCard`, since a tile and a card
arrive the same way and a second identical keyframe set would be a copy to keep in sync.

---

## MahjongWall

A group of mahjong tiles with an optional title, count and badge — a player's rack, the
undealt wall, or the discard pool. The tile twin of [`CardHand`](#cardhand).

- **Source:** [src/components/mahjong-wall.tsx](src/components/mahjong-wall.tsx)
- **Import:** `import { MahjongWall } from "@/components/mahjong-wall";`
- **Client component:** no

| Prop | Type | Notes |
|------|------|-------|
| `tiles` | `readonly Tile[]` | Left to right. Empty draws `placeholders` empty slots. |
| `title?` | `string` | Small heading — "Your rack", "Wall", "Discards". |
| `count?` | `string` | **Already formatted.** A string, not a number — see the notes. |
| `countNote?` | `string` | Muted note beside the count, e.g. `"to draw"`. |
| `badge?` | `ReactNode` | Right of the title row: a seat wind, a score, a turn marker. |
| `size?` | `"sm" \| "md" \| "lg"` | Passed to `MahjongTile`. Default `"md"`. |
| `layout?` | `"rack" \| "wall" \| "pool"` | Default `"rack"`. See the table below. |
| `hideFrom?` | `number` | Index from which tiles are face down. `0` = another player's rack. |
| `placeholders?` | `number` | Empty slots drawn when `tiles` is empty. Default `4`. |
| `active?` | `boolean` | Ring + tint for the group in play, **and** lifts its tiles off the table. |
| `dimmed?` | `boolean` | Dims the whole group. |
| `selectedIndex?` | `number` | Index of a selected tile. |
| `freeIds?` | `ReadonlySet<number>` | Tile **ids** that are playable. Omit and every tile reads as playable. |
| `onTileClick?` | `(tile, index) => void` | Makes each tile clickable. |
| `dealing?` | `(tile, index) => TileDeal \| undefined` | Per tile: a flight, or `undefined` to draw it in place. |
| `className?` | `string` | |

The three layouts, which differ only in spacing — one component rather than three,
because the title row, the count, the deal animation and the click handling are identical:

| `layout` | Shape | For |
|---|---|---|
| `rack` | A wrapping row, tiles nearly touching | A player's own hand, read tile by tile |
| `wall` | Tightly overlapped, only each left edge showing | The undealt wall — the only way 84 tiles fit on a phone |
| `pool` | A loose wrapped grid with gaps | The discard pile, where any single tile still has to be readable |

```tsx
<MahjongWall
  title="Your rack"
  count={String(rack.length)}
  tiles={sortTiles(rack)}
  size="lg"
  active={isMyTurn}
  onTileClick={(tile) => discard(tile)}
/>
```

**Used by:** [Mahjong](src/app/(protected)/modules/[slug]/game-mahjong-view.tsx) — the
four-player game, which is the tile game it was built ahead of. It uses all three
layouts at once: `rack` for your own hand, `wall` with `hideFrom={0}` for each
opponent's concealed tiles, and `pool` for their discards.

**Notes:** `count` is a **formatted string** on purpose, the same reasoning as
`CardHand`'s `total` — what a count means is the game's business ("13" for a rack,
"84 left" for a wall), and keeping the number out is what stops game rules leaking into
a shared component. Responsive through `MahjongTile`'s own `max-lg:` steps; the `wall`
overlap is deliberately **shallower** than `CardHand`'s fan, because pulling a tile as
far as a card hides the extruded side that makes a stack read as a stack.

`active` drives two cues: the group's brass ring and tint, plus a physical lift on every
tile in it. The ring says *which* group, the lift says it is the near one — two markers,
since colour alone is a poor sole signal.

`freeIds` and `dealing` both key on **`tile.id`, not an index**, because a tile's index
shifts as a rack is sorted and as tiles are cleared — an index-based set would mark the
wrong tile the moment its neighbour moved. Note that a tile id is unique only *within* a
wall: `buildWall` numbers tiles deterministically, so a rebuilt wall reissues them all,
and a caller tracking seen ids has to reset when the wall is rebuilt (`CardHand`'s entry
records the same trap for a reshuffled shoe).

The tile row carries a little bottom and right padding, so the bottom row's extrusion
and cast are not clipped by the container — without it the tiles look pasted on rather
than resting on something.

---

## Avatar

A user's profile picture, or an initials circle when they have none.

- **Source:** [src/components/avatar.tsx](src/components/avatar.tsx)
- **Import:** `import { Avatar } from "@/components/avatar";`
- **Client component:** no

| Prop | Type | Notes |
|------|------|-------|
| `userId` | `number` | Builds the image URL. |
| `avatarMimeType?` | `string` | When set, renders the image; otherwise the initials fallback. |
| `fallbackText` | `string` | Initial is derived from this (typically the full name). |
| `size?` | `"sm" \| "md"` | Default `"sm"`. |
| `version?` | `string` | Cache-buster — pass `updatedAt` when the image may have just changed. |
| `className?` | `string` | |

```tsx
<Avatar
  userId={user.id}
  avatarMimeType={user.avatarMimeType}
  fallbackText={user.fullName}
  size="md"
  version={user.updatedAt}
/>
```

**Used by:** `UserMenu`, [/account](src/app/(protected)/account/view.tsx), and the
User Management grid.

**Notes:** renders `<img src="/api/users/{userId}/avatar">` — that route is the only place
avatar bytes are read and served.

---

## PersonHeadshot

A journal person's headshot (migration 0189), or a circle with up to two initials when
they have none. `Avatar`'s sibling for `jrn_persons` — use `Avatar` for app users, this
for the people an entry is about.

- **Source:** [src/components/person-headshot.tsx](src/components/person-headshot.tsx)
- **Import:** `import { PersonHeadshot } from "@/components/person-headshot";`
- **Client component:** no

| Prop | Type | Notes |
|------|------|-------|
| `personId?` | `number` | A journal person: builds `/api/journal/persons/[id]/photo`. |
| `src?` | `string` | Any other headshot URL, with its own `?v=` (Video Library actors). When set the picture renders and `personId`, `headshotMimeType` and `version` are ignored. |
| `displayName` | `string` | Initials come from this (`personInitials` in `@/lib/journal`: "MinLiang Huang" → "MH"). |
| `headshotMimeType?` | `string` | When set, renders the image; otherwise the initials circle. |
| `version?` | `string` | Cache-buster — pass the person's `updatedAt`. |
| `size?` | `"xs" \| "sm" \| "md" \| "lg" \| "xl"` | 20 / 28 / 40 / 80 / 128px. Default `"sm"`. |
| `className?` | `string` | |

```tsx
<PersonHeadshot
  personId={person.id}
  displayName={person.displayName}
  headshotMimeType={person.headshotMimeType}
  version={person.updatedAt}
  size="md"
/>
```

**Used by:** `JournalViewer` (Misc Info → People), Meta Data → Person, and the Video Library's Meta Data → Actors card (with `src`, 2026-12-09)
([journal-persons-view.tsx](src/app/(protected)/modules/[slug]/journal-persons-view.tsx)),
and the entry form's People field
([journal-entry-persons-field.tsx](src/app/(protected)/modules/[slug]/journal-entry-persons-field.tsx)).

**Notes:** renders `<img src="/api/journal/persons/{personId}/photo">` — that route is the
only place headshot bytes are read. Two initials rather than `Avatar`'s one, because a
family journal is full of people sharing a first letter.

---

## FileDropzone

Drag-and-drop file picker with a click-to-browse fallback.

- **Source:** [src/components/file-dropzone.tsx](src/components/file-dropzone.tsx)
- **Import:** `import { FileDropzone } from "@/components/file-dropzone";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `onFile` | `(file: File) => void` | Called with the first dropped/selected file. |
| `accept?` | `string` | Forwarded to the input, e.g. `".csv"`. |
| `label?` | `string` | Default: a generic prompt. |
| `disabled?` | `boolean` | |
| `className?` | `string` | |

```tsx
<FileDropzone
  accept=".csv"
  label="Drop a CSV here, or click to browse"
  onFile={(file) => {
    const reader = new FileReader();
    reader.onload = () => handleCsvText(String(reader.result));
    reader.readAsText(file);
  }}
/>
```

**Used by:** CSV Analysis
[csv-analytics-view.tsx](src/app/(protected)/modules/[slug]/csv-analytics-view.tsx),
MyJournal import [journal-import-view.tsx](src/app/(protected)/modules/[slug]/journal-import-view.tsx),
the Home Products editor's picture
([household-product-editor.tsx](src/app/(protected)/modules/[slug]/household-product-editor.tsx)).

**Notes:** hands you a raw `File` and never reads it. The caller decides how; usually
[`readFileAsText` / `readFileAsBase64`](#readfileastext--readfileasbase64).

---

## readFileAsText / readFileAsBase64

**Read a picked `File` in the browser**, for a server action that can't take a `File`.

- **Source:** [src/components/read-file.ts](src/components/read-file.ts)
- **Client-only:** `FileReader` doesn't exist in Node, so this isn't in `src/lib/` and has
  no unit test.

```ts
const text = await readFileAsText(file);                 // a CSV import
const base64Data = await readFileAsBase64(file);         // an icon or picture upload, no data-URL prefix
await readFileAsText(file, { message: `Could not read ${file.name}.`, preferReaderError: false });
```

| Option | Default | Notes |
| --- | --- | --- |
| `message` | `"Failed to read file."` / `"Failed to read the image."` | The sentence a failed read rejects with. |
| `preferReaderError` | `true` | Reject with the browser's own `reader.error` when there is one. With `false`, always reject with `message`. |

Seventeen screens carried their own copy until 2026-12-08. **Don't write another
`new FileReader()`.** The one deliberate exception is `household-recipes-view.tsx`, which
reports through callbacks and keeps the data URL.

**Never pass it straight to `map`** (`files.map(readFileAsText)`): `map` hands the index
over as the options argument. Write `files.map((file) => readFileAsText(file))`.

---

## StepsCard

A numbered how-to: the steps a reader follows somewhere else (another app's settings, a
device) before coming back to finish on this screen. A calm card (hairline border, no
hover), each step behind a brass-soft number chip.

- **Source:** [src/components/steps-card.tsx](src/components/steps-card.tsx)
- **Import:** `import { StepsCard } from "@/components/steps-card";`
- **Client component:** no

| Prop | Type | Notes |
|------|------|-------|
| `steps` | `ReactNode[]` | In order. Each may hold inline markup (bold, a code span, a link). |
| `title?` | `ReactNode` | Heading above the steps. |
| `note?` | `ReactNode` | A caution or a "why" under the steps, in muted text. |
| `className?` | `string` | |

```tsx
<StepsCard
  title="Get the calendar's secret address"
  steps={[<>Open <b>Google Calendar</b> → Settings and sharing.</>, <>Paste it below.</>]}
  note="Anyone with this address can read the calendar."
/>
```

**Used by:** Journal → Calendar Import, *From Google Calendar* tab
[journal-calendar-import-view.tsx](src/app/(protected)/modules/[slug]/journal-calendar-import-view.tsx).

**Notes:** for instructions that *must* be read, not a tip. A tip parked beside a
feature is [`PopUpHint`](#popuphint), or [`Comments`](#comments) when it runs long. Phone: unchanged in shape (one column already);
padding steps down via `max-lg:`. Long unbroken text such as a URL wraps
(`overflow-wrap:anywhere`).

---

## CsvMappingTable

The table you map a CSV's columns in: one column per CSV header, a target-field
dropdown under each, an optional per-column options row, and sample data below so you
can see what you're mapping. Any importer that asks the user to line up columns uses
this — don't hand-roll a second header/select/sample table.

- **Source:** [src/components/csv-mapping-table.tsx](src/components/csv-mapping-table.tsx)
- **Import:** `import { CsvMappingTable, CSV_MAPPING_OPTION_INPUT_CLASS, type CsvMappingField } from "@/components/csv-mapping-table";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `headers` | `string[]` | CSV header cells in file order. **Their index is the mapping key.** |
| `sampleRows` | `string[][]` | Rows shown under the controls. Short rows are fine — cells are read by header index, not row position. |
| `fields` | `readonly CsvMappingField[]` — `{ value, label }` | The selectable target fields. An "Ignore" option is added for you. |
| `mapping` | `Record<string, string>` | Column index (as a string) → target field. Absent = ignored. |
| `onMappingChange` | `(columnIndex: number, field: string) => void` | An empty `field` means "ignore this column". |
| `renderFieldOptions?` | `(columnIndex: number, field: string) => ReactNode` | Extra control under a mapped column (date format, delimiter…). Return `null` for fields with no options; **omit the prop entirely** to hide the row. |
| `excludedRowIndexes?` | `ReadonlySet<number>` | Rows the user has dropped. Supply this **and** `onToggleRowExcluded` to turn on per-row exclusion; omit both and there are no row controls. |
| `onToggleRowExcluded?` | `(rowIndex: number) => void` | Raised by a row's ×/Undo control. |
| `rowNumberHeader?` | `string` | Header for the row-number column. Default `"#"`. Only shown with exclusion on. |
| `selectionStyle?` | `"remove-button" \| "checkbox"` | How the exclusion control looks. Default `"remove-button"` (×/Undo). `"checkbox"` renders a ticked-means-import box per row. **Same state either way.** |
| `onToggleAllRows?` | `(include: boolean) => void` | Ticks/clears every row from the header box. Only used with `selectionStyle="checkbox"`. |
| `extraColumn?` | `{ header, renderHeaderControl?, renderCell }` | One importer-owned column before the CSV's own — for a per-row decision made at import time rather than read from the file. `renderCell(rowIndex, row)`. |
| `rowFlags?` | `ReadonlyMap<number, string>` | Row index → why it was not imported. Each gets a red ⚑ in the row-number cell; hover (or tap, which focuses it) shows the reason. Needs exclusion on, which owns that cell. `CsvImportPanel` fills it from the import summary, mapping file row numbers to table rows through `CsvPreview.rowNumbers`. |
| `className?` | `string` | Merged last. Use it to cap height (`max-h-[32rem]`) when passing every row. |

```tsx
<CsvMappingTable
  headers={preview.headers}
  sampleRows={preview.sampleRows}
  fields={POSITION_IMPORT_FIELDS}
  mapping={mapping}
  onMappingChange={updateMapping}
  renderFieldOptions={(index, field) =>
    DATE_FIELDS.has(field) ? (
      <input
        value={fieldOptions[String(index)]?.dateFormat ?? ""}
        onChange={(event) => setDateFormat(index, event.target.value)}
        placeholder="MM/DD/YYYY"
        aria-label="Date format"
        className={CSV_MAPPING_OPTION_INPUT_CLASS}
      />
    ) : null
  }
/>
```

**Used by:** the Expense statement importer
[expense-import-view.tsx](src/app/(protected)/modules/[slug]/expense-import-view.tsx) and the
Investments importer
[stock-import-view.tsx](src/app/(protected)/modules/[slug]/stock-import-view.tsx), and the
Journal importer
[journal-import-view.tsx](src/app/(protected)/modules/[slug]/journal-import-view.tsx), which puts
its date-format box and split-on picker in `renderFieldOptions`. The field
lists come from the lib (`EXPENSE_IMPORT_FIELDS`, `POSITION_IMPORT_FIELDS`,
`TRANSACTION_IMPORT_FIELDS`, `PERFORMANCE_IMPORT_FIELDS`, `JOURNAL_IMPORT_FIELDS`), not from the view.

**Notes:** it holds **no** mapping or exclusion state — a mapping is domain data that gets
saved, so the caller owns `mapping`/`excludedRowIndexes` and applies every change. Cells and
controls are keyed by column index rather than header text, because broker exports genuinely
do repeat a header and ship blank ones, which would collide on a text key. Use
`CSV_MAPPING_OPTION_INPUT_CLASS` for anything in the options row so it matches the
dropdowns above it.

**`extraColumn`.** Not a CSV column — a decision column the importer owns. The Investments
positions import uses it for a per-row **Type** dropdown (a broker export that mixes ETFs and
stocks rarely says which is which), with a "Set all…" picker in `renderHeaderControl`. Keep the
control's styling matched to the field dropdowns above it.

**Row exclusion.** `sampleRows` is whatever you choose to show. The Expense importer passes
`preview.sampleRows` (10 random rows, a visual check only) and leaves exclusion off; the
Investments importer passes `preview.rows` — every row — plus the two exclusion props, because you
can't remove a row you can't see. Excluded rows render dimmed and struck through rather than
disappearing, so the row numbers keep matching the file. The index a row is keyed by is its
index in `sampleRows`, which is why the caller must pass rows in file order when exclusion is
on.

---

## CsvImportPanel

**A whole CSV import screen**, not a widget: the dropzone, the mapping table, the
saved-mapping controls, the skip-duplicates and overwrite toggles, the
confirmation dialog for an overwrite, and the result summary. A module gets an
importer by supplying its field list and its server actions — there is no second
copy of any of this.

Knows nothing about any module's domain. It never imports a module's actions; every
server call arrives as a prop.

- **Source:** [src/components/csv-import-panel.tsx](src/components/csv-import-panel.tsx)
- **Import:** `import { CsvImportPanel, type CsvImportPlan, type CsvImportField } from "@/components/csv-import-panel";`
- **Client component:** yes
- **Builds on:** [`CsvMappingTable`](#csvmappingtable) for the column table and
  [`FileDropzone`](#filedropzone) for the drop target.

| Prop | Type | Notes |
|------|------|-------|
| `fields` | `readonly CsvImportField[]` | The selectable target fields. Comes from the **lib**, not the view. |
| `listFields?` | `readonly string[]` | Fields whose cell holds several values — these get the "Split on" dropdown. |
| `dateFields?` | `readonly string[]` | Fields holding a date — these get the date-format box. |
| `zeroBlankFields?` | `readonly string[]` | Numeric fields where 0 isn't a real value — these get a **0 is blank** checkbox (writes `FieldOptions.zeroIsBlank`, off by default, saved with a named mapping). The module's importer decides what blank means; Home Products reads a whole-number 0 My Rating as unrated. |
| `defaultFieldOptions?` | `(field: string) => FieldOptions \| undefined` | The options a freshly-picked field starts with. **Written into state, not just displayed** — see the note below. |
| `namedMappings` | `NamedMapping[]` | Saved mappings for this import type, read on the server. |
| `onPreview` | `(fileText) => Promise<CsvImportPreviewResult>` | Returns the preview, the auto-mapping and the saved mappings. |
| `onSaveMapping` / `onUpdateMapping` / `onDeleteMapping` | actions | The saved-mapping controls. |
| `onPlan?` | action returning `{ plan?: CsvImportPlan }` | The dry run. **Omit to hide the overwrite toggle** — an importer that can't update in place shouldn't offer it. |
| `onImport` | action returning `{ summary?: ImportSummary }` | Does the write. |
| `onTest?` | action returning `{ rows?: CsvImportTestRow[] }` | Parses the ticked rows without writing, for the **Test** dialog. **Omit to hide the Test button.** |
| `onImported?` | `() => void` | Called after a successful import — usually `router.refresh()`. |
| `recordNoun?` / `recordNounPlural?` | `string` | For the dialog copy: "Overwrite 3 existing recipes?". |
| `duplicateHint?` | `string` | One line saying what makes two rows the same record. |
| `hideDuplicateToggles?` | `boolean` | Hides the **Skip … that already exist** and **Overwrite** toggles, for an importer whose duplicate rule is fixed rather than the reader's choice. `duplicateHint` then shows on its own as a plain note, so put the rule there. Off by default. Credit Card Usage is the first: it always replaces the card's entry for the month. |
| `dropzoneLabel?` | `string` | |
| `valueMatch?` | `CsvValueMatchConfig` | A **Match table** for one field whose cells name a record the app already has (`{ field, heading, description?, options: {id,name}[], optionNoun? }`). Each different value in the file gets a dropdown of `options`, pre-filled from the loaded saved mapping's `accountNameMapping`, then by exact name (`suggestValueMatches`). The matched values (`value -> id`) go to `onSaveMapping`, `onUpdateMapping`, `onTest` and `onImport` as their **last argument**; save them with `toAccountNameMapping`. Unmatched ticked rows get a warning line; the importer decides what unmatched means. Omit for no table. Credit Card Usage is the first (Card column → cards). |
| `children?` | `ReactNode` | Rendered above the dropzone — the module's own notes on its file format. |

```tsx
<CsvImportPanel
  fields={RECIPE_IMPORT_FIELDS}
  listFields={RECIPE_LIST_FIELDS}
  defaultFieldOptions={defaultRecipeFieldOptions}
  namedMappings={namedMappings}
  onPreview={previewRecipeCsvAction}
  onSaveMapping={saveRecipeMappingAction}
  onUpdateMapping={updateRecipeMappingAction}
  onDeleteMapping={deleteRecipeMappingAction}
  onPlan={async (...args) => {
    const result = await planRecipeImportAction(...args);
    return { ...result, plan: result.plan ? toPanelPlan(result.plan) : undefined };
  }}
  onImport={runRecipeImportAction}
  onImported={() => router.refresh()}
  recordNoun="recipe"
  recordNounPlural="recipes"
/>
```

**Used by:** Household → Recipes → Import
[household-import-view.tsx](src/app/(protected)/modules/[slug]/household-import-view.tsx);
Household → Home Products → Import
[household-products-import-view.tsx](src/app/(protected)/modules/[slug]/household-products-import-view.tsx);
Expense → Credit Card Usage → Import CSV, inside a `Modal`
[expense-card-usage-view.tsx](src/app/(protected)/modules/[slug]/expense-card-usage-view.tsx).

**Not yet used by** MyJournal's importer
[journal-import-view.tsx](src/app/(protected)/modules/[slug]/journal-import-view.tsx), which
predates this component and still hand-rolls the same markup (it has no tabs any more —
Correct became the Duplicate entries section). Migrating it is a separate change; until then, **build new importers on this** rather than
copying the journal view.

**Row selection.** Every data row is listed with a tick-box (ticked = import),
plus a select-all box in the header that shows the mixed state when only some are
ticked. The panel passes **every** row to `CsvMappingTable`, not the random sample —
you cannot untick a row you cannot see. State is held as the **excluded** set, so
"all of them" is the empty set and a freshly dropped file imports in full; that is
also the `excludedRowIndexes` shape every importer already takes. Dropping a file
clears the selection, because the old indexes referred to a different file's rows.
The Import button is disabled, and counts, from the selection.

**Failed-row flags and row numbers.** After an import, each skipped row gets a ⚑ in the
table (`CsvMappingTable`'s `rowFlags`) whose hover/tap shows the reason. Importers number
rows by file record (header = 1); the panel translates every number it shows — the
summary log, the Test dialog, the overwrite dialog — to the table's own Row number through
`CsvPreview.rowNumbers`, which stays right when blank or short rows were dropped from the
table. A row the table never showed reads "File row N" and gets no flag.

**The Test button.** Sits next to Import and shows what the ticked rows would
actually store, field by field, **writing nothing**. It exists because a mis-set
"split on" is otherwise invisible until the data is already in: an ingredients block
that failed to split looks identical in the mapping table (one truncated cell)
whether it is one line or twenty. The dialog renders values with
`whitespace-pre-wrap`, so a block that did not split shows as one long line — which
is the symptom. A row that would fail is listed with its reason rather than omitted.

Build the test function on the **same parser the import uses**. A second parser
written for the preview is free to disagree with the one that writes, which would
make the dialog worse than useless — see `testRecipeImport` in
[src/lib/household/csv-import.ts](src/lib/household/csv-import.ts), which shares
`recordToRecipeInput` with the importer.

**`CsvImportPlan` is deliberately module-agnostic** — `{ rowNumber, action, label, detail?,
blockedReason? }`. Each module's plan type keeps its own vocabulary (a recipe row has a `name`,
a journal row a date and title) and the view maps it onto this shape. The panel never learns
what a record is.

**Why `defaultFieldOptions` writes rather than displays.** A `<select>`'s rendered value fires
no change event, so a default that lives only in the control is invisible to the import: the
reader sees "Comma" and the importer splits on nothing. Picking a field therefore *writes* that
field's defaults into the options, and replaces (never merges) whatever the previous field left
behind — a comma inherited from Categories silently applying to Tags is the same bug from the
other side.

**Delimiter values are strings, and `\n` is the two-character escape**, not a real newline:
that is what a single-line CSV cell actually contains when an export flattens a multi-line
block. What the escape *means* is the adapter's call — see `toBlock` in
[src/lib/household/csv-import.ts](src/lib/household/csv-import.ts).

---

## FilterCriteriaRow

**One line of a filter builder.** A column dropdown, an operator dropdown, the value
input(s), and a remove button. The reason it exists rather than three inlined `<select>`s:
**the number of value inputs follows the operator** — "is empty" renders none, "between"
renders two, "is one of" renders one field read as a comma-separated list.

- **Source:** [src/components/filter-criteria-row.tsx](src/components/filter-criteria-row.tsx)
- **Import:** `import { FilterCriteriaRow, type FilterCriteriaOperatorOption } from "@/components/filter-criteria-row";`
  (also exports `type FilterCriteriaArity`, `type FilterCriteriaColumnOption`)
- **Client component:** yes.
- **Holds no state and validates nothing.** The caller owns the criteria array; whether a
  definition is saveable is a library decision (see
  [src/lib/csv-analytics/view-query.ts](src/lib/csv-analytics/view-query.ts) →
  `findIncompleteCriteria`).

| Prop | Type | Default | Notes |
|------|------|---------|-------|
| `columns` | `FilterCriteriaColumnOption[]` | — | `{ value, label }` — label is usually the original CSV header. |
| `operators` | `FilterCriteriaOperatorOption[]` | — | `{ value, label, arity }`. **`arity` is what drives the value inputs.** |
| `column` | `string` | — | `""` renders the "Pick a column…" placeholder. |
| `operator` | `string` | — | |
| `values` | `string[]` | — | Positional. One-value reads `[0]`; `two` reads both; `list` reads `[0]` as CSV text. |
| `onColumnChange` | `(column: string) => void` | — | |
| `onOperatorChange` | `(operator: string) => void` | — | The caller decides what happens to `values` — see below. |
| `onValuesChange` | `(values: string[]) => void` | — | Raised with the whole array, already updated. |
| `onRemove` | `() => void` | — | |
| `disabled?` | `boolean` | `false` | Disables the remove button, e.g. mid-save. |
| `listHint?` | `string` | `"Comma-separated"` | Placeholder for a `list` operator. |
| `className?` | `string` | — | Merged last. |

```tsx
const OPERATOR_OPTIONS: FilterCriteriaOperatorOption[] = CSV_VIEW_OPERATORS.map((operator) => ({
  value: operator,
  label: CSV_VIEW_OPERATOR_LABELS[operator],
  arity: CSV_VIEW_OPERATOR_ARITY[operator],
}));

<FilterCriteriaRow
  columns={entry.columns.map((c) => ({ value: c.name, label: c.sourceHeader }))}
  operators={OPERATOR_OPTIONS}
  column={criterion.column}
  operator={criterion.operator}
  values={criterion.values}
  onColumnChange={(column) => update(index, { column })}
  onOperatorChange={(operator) => update(index, { operator, values: [""] })}
  onValuesChange={(values) => update(index, { values })}
  onRemove={() => remove(index)}
/>
```

**It does not clear `values` when the operator changes** — deliberately. What was typed
for "between" is not what "is one of" means, but throwing away someone's input is a
domain decision, not a rendering one, so the caller makes it. The CSV Analysis builder
resets to `[""]` (or `[]` for a no-value operator), which is the behaviour to copy.

**Below 1024px it stacks.** The four-up grid becomes one column inside a bordered card,
and each cell grows its own label — the wide layout has a header row above the list to
align against, and the stacked one doesn't. Done with `max-lg:` only, so the desktop
grid provably can't regress. A caller rendering several rows should hide its header row
with `max-lg:hidden` to match.

**Used by:** CSV Analysis custom views —
[csv-custom-views-view.tsx](src/app/(protected)/modules/[slug]/csv-custom-views-view.tsx)

---

## IconSelect

A dropdown whose options carry a small image beside the label. **This is why it
exists:** neither a native `<select>` nor a `<datalist>` can render an image in its
options, so any picker that needs one uses this instead of hand-rolling a combobox.
By default it's a *combobox*, not a strict picker — typing filters the list and also
commits what you type, so a value that isn't in the list is still allowed. That is easy
to miss when the field looks like a dropdown, so pass `createLabel` to surface it as an
explicit `+ Create "…"` row.

- **Source:** [src/components/icon-select.tsx](src/components/icon-select.tsx)
- **Import:** `import { IconSelect, type IconSelectOption } from "@/components/icon-select";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `options` | `IconSelectOption[]` — `{ value, label, iconUrl? }` | An option with no `iconUrl` still indents, so labels stay aligned. |
| `value` | `string` | Matched against `options` to show the label + leading icon. |
| `onChange` | `(value: string) => void` | Raises the value itself, not a change event — it can't take a plain input's handler. |
| `allowFreeText?` | `boolean` | Default `true` (typing filters *and* commits). `false` makes it a strict picker: typing only filters. |
| `createLabel?` | `string` | The word for what gets made, e.g. `"category"`. Adds a trailing `+ Create "…"` row when the typed text matches no option's label (case-insensitively). Ignored unless `allowFreeText`. It only *advertises* the free-text behaviour — committing the value is all it does, so the caller still has to persist the new name. |
| `clearLabel?` | `string` | Adds a first row that sets `""`, e.g. `"— uncategorised —"`. Omit when empty isn't a real choice. |
| `placeholder?` | `string` | |
| `disabled?` | `boolean` | |
| `id?` / `ariaLabel?` | `string` | `id` when a `<label htmlFor>` points at it, `ariaLabel` when there's no visible label. |
| `className?` | `string` | Merged last onto the input (e.g. a width). |

```tsx
<IconSelect
  options={categoryIconSelectOptions(categories)}
  value={form.categoryName}
  onChange={(categoryName) => update("categoryName", categoryName)}
  clearLabel="— uncategorised —"
  placeholder="Leave blank to categorise later"
  ariaLabel="Category"
/>
```

**Used by:** Household → HSA Tracker, the expense editor's Product or service and Payee fields (no icons — it is used there purely as the app's free-text combobox, since a `datalist` gives no sign the suggestions exist); the Expense category pickers — the transaction form and bulk-edit dialog
[expense-transactions-view.tsx](src/app/(protected)/modules/[slug]/expense-transactions-view.tsx)
and the post-import rule editor
[expense-rules-view.tsx](src/app/(protected)/modules/[slug]/expense-rules-view.tsx).
Options are built by `categoryIconSelectOptions` in
[expense-shared.tsx](src/app/(protected)/modules/[slug]/expense-shared.tsx).
Also MyJournal's **prefill template picker** on the New Entry screen
([journal-entry-editor.tsx](src/app/(protected)/modules/[slug]/journal-entry-editor.tsx)),
which was a native `<select>` until templates gained icons (migration 0176) — the
exact reason given at the top of this entry. It passes `allowFreeText={false}`:
a typed template name means nothing there, so the field only filters.

**Notes:** keyboard-driven — ArrowUp/ArrowDown move the highlight, Enter picks it
(without submitting the form), Escape/Tab close. A click outside closes it; the
listener is only registered while open. Icons are plain `<img loading="lazy">`, so
the caller passes a URL (typically a DB-backed route like
`/api/expense/categories/<name>/icon`) rather than image bytes.

---

## ShortcutPicker

A dialog that captures a **destination plus how to label it**: an icon, a name, and
either a web address or a place inside this app (module, then page within it).
**This is why it exists:** picking an in-app destination means browsing the
navigation tree, and no other picker here does that — `IconSelect` chooses one value
from a list of image URLs, which is a different question.

It is a *picker*, not a saver — it raises the finished draft and never writes
anything. It also makes no access decisions: the modules it can browse arrive as a
prop, already filtered to the reader.

- **Source:** [src/components/shortcut-picker.tsx](src/components/shortcut-picker.tsx)
- **Import:** `import { ShortcutPicker, type ShortcutPickerModule } from "@/components/shortcut-picker";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `title` | `string` | Dialog heading — "Add a shortcut" / "Edit shortcut". |
| `modules` | `ShortcutPickerModule[]` — `{ slug, name, sections }` | What the reader may browse. **Pass an already-filtered list** — offering a module they can't open would let them save a shortcut that is unreachable the moment it's made. No `icon`: the module list is a native `<select>`, which can't render one. |
| `initial?` | `Partial<ShortcutDraftInput> & { iconImageUrl? }` | Pre-fills the fields when editing. `iconImageUrl` shows the picture already stored — display-only, never re-uploaded. Omit to start blank. |
| `error?` | `string` | From the last save attempt, shown above the buttons. The dialog stays open on a failure so the reader can fix one field. |
| `saving?` | `boolean` | Disables the footer while a save is in flight; also passed to `Modal`'s `isBusy`. |
| `onSave` | `(draft, icon: ShortcutIconIntent) => void` | The finished draft, **plus what to do about its picture** — `keep` / `upload` / `clear`. The caller saves and closes. |
| `onClose` | `() => void` | Cancel, Escape, overlay click. |

```tsx
<ShortcutPicker
  title="Add a shortcut"
  modules={modules}
  error={error}
  saving={busy}
  onSave={save}
  onClose={() => setAdding(false)}
/>
```

**Used by:** the My Shortcuts home-screen card
[my-shortcuts-widget.tsx](src/app/(protected)/my-shortcuts-widget.tsx).

**The icon is either/or.** The reader uploads a picture *or* picks a glyph, and an
upload wins. The glyph stays selected underneath, because it is what the tile falls back
to if the picture is removed — which is why this is one field and not two. The dialog
does not upload anything itself: it raises a `ShortcutIconIntent` (`keep` / `upload` /
`clear`) beside the draft, and the caller sequences the writes, because a picture can
only be stored against a row that already exists. Size is checked here as well as on the
server, so an oversized file is refused instantly in the app's own wording.

**Notes:** the glyph grid offers every `TREE_ICON_NAMES` concept and renders each with
`TreeIcon`, so it follows the reader's active icon set. Choosing a module clears the
selected section — a section id means nothing in a different module, and keeping it
would save an unreachable target. The module's own root is the empty section value,
which is exactly how it's stored (see `migrations/0114`). Validation is **not** here:
the URL rules live in the zod schema the action calls, and this only guards against
submitting an obviously incomplete form.

---

## RichTextEditor

Formatted text a reader writes or pastes: a small toolbar over a `contentEditable`
body, plus the paste handler that is the real reason it exists. **Reach for it when
a field holds formatting the reader did not type** — an email pasted in with its
headings, lists and tables intact.

Built on `contentEditable` with no editor dependency, which fixes one real limit:
it **preserves** tables but cannot **edit** them. A pasted table renders and its
cell text can be changed; rows and columns cannot be added, removed or merged, and
there is no way to build a table from nothing. That was the deciding trade — for
archival content (the Clips module's case) the table arrives already made. If a
caller needs to author tables, replace this with TipTap rather than growing it; the
props are shaped so that swap does not touch any call site.

**It sanitizes nothing itself.** `onSanitize` hands pasted HTML to the caller and
inserts whatever comes back, and with no handler a paste degrades to plain text —
never raw markup. That is deliberate: the sanitizer belongs in `lib` so the same
pass runs for the CLI and the browser, and the server runs it again on save
regardless. `src/lib/clips/sanitize-html.ts` is the one to pass.

Images work the same way: `onPasteImages` hands the caller the pasted files and
inserts `<img>` tags pointing at the URLs it returns. Returning fewer URLs than
files is fine — a refused image is simply not inserted. Bytes never travel inside
the stored HTML.

- **Source:** [src/components/rich-text-editor.tsx](src/components/rich-text-editor.tsx)
- **Import:** `import { RichTextEditor } from "@/components/rich-text-editor";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `value` | `string` | The HTML. Written into the DOM only when it differs from what is there, so typing never resets the caret. |
| `onChange` | `(html: string) => void` | Raised on input, blur and paste. |
| `onPasteImages?` | `(files: File[]) => Promise<string[]>` | Store the files, return each one's URL in order. Without it, pasted image files are dropped. |
| `onSanitize?` | `(html: string) => string` | Clean a pasted fragment. Without it, HTML pastes land as plain text. |
| `placeholder?` | `string` | Shown while the body is empty of text, images and tables. |
| `readOnly?` | `boolean` | Renders the markup with no toolbar — what a viewer uses. |
| `className?` | `string` | Merged last. |

**Narrow:** the toolbar wraps to a second row rather than scrolling sideways, and
the body's minimum height drops. A toolbar you have to scroll to reach "bold" in is
not a toolbar.

## TokenPicker

A set of chosen names — each one its own removable chip, above **one combobox**
that both filters the known names and creates new ones. **Reach for it whenever a
record holds *several* of something from a vocabulary** (categories, tags,
labels). It replaces the delimited free-text field — "FAMILY, PERSONAL" typed
into an `<input>` — where a typo silently creates a new name and there is nothing
to click to remove one.

For a single choice that needs an image beside each option, use
[`IconSelect`](#iconselect) instead. That one holds the value it's given and
writes each keystroke back; this one clears itself on every commit, because the
value lives in the chips.

- **Source:** [src/components/token-picker.tsx](src/components/token-picker.tsx)
- **Import:** `import { TokenPicker } from "@/components/token-picker";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `label` | `string` | Rendered above the control, and used to build the `aria-label` (singularised by dropping a trailing `s`). |
| `value` | `string[]` | The chosen names, in the order they'll be saved. |
| `onChange` | `(next: string[]) => void` | Raises the whole next array. |
| `options` | `string[]` | Every known name. Already-chosen ones are filtered out of the list, so picking can't duplicate. |
| `allowCreate?` | `boolean` | Default `false`. Offers a `+ Create "…"` row for a name that isn't in `options` yet. Leave it off for a closed vocabulary — the field then only filters. |
| `createPlaceholder?` | `string` | The combobox's placeholder. Word it for both jobs, e.g. `"Filter or add a tag…"`. |
| `hint?` | `string` | Small muted line under the control. |
| `visibleRows?` | `number` | How many rows the open list shows before it scrolls. Omit for the default cap (`max-h-60`, about seven rows). The journal entry editor uses `4`. |
| `kind` | `"category" \| "tag"` | **Required.** The chosen names render as [`TaxonomyChip`](#taxonomychip)s of this kind, so the module's Tags & Categories style reaches forms. `"tag"` for any other free list (Actors). Classic keeps this picker's brass mono pill. |
| `className?` | `string` | Merged last, e.g. `"sm:col-span-2"` to span a two-column form grid. |

```tsx
<TokenPicker
  className="sm:col-span-2"
  label="Tags"
  value={form.tags}
  onChange={(names) => setTaxonomy("tags", names)}
  options={tagOptions}
  allowCreate
  createPlaceholder="Filter or add a tag…"
/>
```

**Used by:** Household → Home Products, the editor's Tags on its Main tab
([household-product-editor.tsx](src/app/(protected)/modules/[slug]/household-product-editor.tsx)).
The journal's Categories and Tags fields, in the one entry form for creating and editing,
[journal-entry-editor.tsx](src/app/(protected)/modules/[slug]/journal-entry-editor.tsx)
(both now inside a *Categories & Tags* group box) and in the combo editor those
two fields' saved pairings are built in, [`TaxonomyComboManager`](#taxonomycombomanager)
— deliberately the same control in both, so building a combo feels like tagging an entry;
and the Documents library's New / Edit document screen
[documents-editor-view.tsx](src/app/(protected)/modules/[slug]/documents-editor-view.tsx),
which had grown its own local `TaxonomyPicker` — a create `<input>` next to a
"Pick existing…" `<select>`, the exact shape this component replaced — before it
was swapped for this one.

**Notes:** duplicate detection is case-insensitive, so adding "Museum" when
"museum" is already chosen is a no-op and the stored casing is whatever went in
first. The same folding gates the create row, which appears only for a name that
is in neither `options` nor `value` — so it never offers to "create" a name the
record already holds. Picking or creating clears the field and **leaves the list
open**, because these fields usually get three or four names in a row. The
component never registers a new name; a typed name is just a string in `value`
until whatever saves the record decides what to do with it.

**Keyboard and dismissal.** `↓`/`↑` move the highlight, `Enter` takes the
highlighted row, `Escape` and `Tab` close. `Enter` is always `preventDefault`ed
so it can't submit the surrounding form and save a half-filled record. **Blur
discards the draft rather than committing it** — tabbing out of a half-typed
filter must not mint a tag called "Mus". (The pre-combobox version did commit on
blur, when the create field was separate and typing in it meant only one thing.)

**One control at every width.** The combobox is full-width at every size and the
popup is `absolute w-full` beneath it, so there is no pair of side-by-side
controls to squeeze and no viewport branch. This replaced a `<select>` + create
`<input>` row that stacked at `max-lg:` — a *viewport* width, which left the
create field clipped to a few characters whenever the picker sat in a narrow box
on a wide screen (a grid column, or a `Modal`). The old `stackControls` prop
existed only to opt out of that and is **gone**; callers that passed it, and the
`isCompactContainer` props that fed it through both journal forms, were removed
with it.

---

## NumberField

**One bounded whole number on a form** — a count, a limit, a "how many to show".
Label on the left, a `−` / value / `+` group on the right, so it lays out as one
full-width row at any width. **Reach for it instead of a bare `<input type="number">`**:
the browser spinner is a few pixels tall on a phone and ignores the theme.

- **Source:** [src/components/number-field.tsx](src/components/number-field.tsx)
- **Import:** `import { NumberField } from "@/components/number-field";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `label` | `ReactNode` | The `<label>` for the input. |
| `description?` | `ReactNode` | Muted line under the label — the range and default read well here. |
| `value` | `number` | Controlled. |
| `onChange` | `(value: number) => void` | Always raised with a whole number **already clamped** into `[min, max]`. |
| `min` / `max` | `number` | Inclusive bounds. The matching stepper disables at each end. |
| `step?` | `number` | Stepper and arrow-key increment. Default `1`. |
| `disabled?` | `boolean` | |
| `className?` | `string` | Merged last. |

```tsx
<NumberField
  label="# of recent journal entries to display"
  description="1–10, default 5"
  min={1}
  max={10}
  value={draft.journalEntries}
  onChange={(value) => setDraft({ ...draft, journalEntries: value })}
/>
```

**Used by:** Admin → Display Settings → Dashboard Widgets → *Dashboard Widget
Configuration* ([control-center-config-view.tsx](src/app/(protected)/admin/display-settings/widgets/control-center-config-view.tsx)).

**Notes:** typing is free while the box has focus (digits only) and is clamped on blur
or Enter, so clearing the box to type `12` doesn't snap to the minimum first. An empty
or unparseable box on blur restores the last value. ↑ / ↓ step without leaving the box.
The steppers are 40px targets, so it works by thumb. It clamps for the UI's sake only —
**the server still validates** with the domain schema.

## ToggleSwitch

**One on/off setting.** Label (and optional description) on the left, a pill track on
the right. A `<button role="switch" aria-checked>`, so Space/Enter flip it and screen
readers announce "on/off" rather than "checked". **Reach for it for a setting that takes
effect as a preference**; keep a plain checkbox for selecting rows in a list.

- **Source:** [src/components/toggle-switch.tsx](src/components/toggle-switch.tsx)
- **Import:** `import { ToggleSwitch } from "@/components/toggle-switch";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `label` | `ReactNode` | Names the switch (`aria-labelledby`). |
| `description?` | `ReactNode` | Muted line under the label (`aria-describedby`). |
| `checked` | `boolean` | Controlled. |
| `onChange` | `(checked: boolean) => void` | Raised with the new value. |
| `disabled?` | `boolean` | |
| `className?` | `string` | Merged last. |

```tsx
<ToggleSwitch
  label="Display random pictures"
  description="The “From the archive” photo"
  checked={draft.mediaRandomPhoto}
  onChange={(checked) => setDraft({ ...draft, mediaRandomPhoto: checked })}
/>
```

**Used by:** Admin → Display Settings → Dashboard Widgets → *Dashboard Widget
Configuration* ([control-center-config-view.tsx](src/app/(protected)/admin/display-settings/widgets/control-center-config-view.tsx)).

**Notes:** theme tokens only — on is `brass` with a `paper` knob, off is `paper` with a
`line` border and a `muted` knob — so it follows every colour theme.

## ColorField

**One color on a form.** A swatch that opens the OS colour picker, with the hex
spelled out beside it in a text field. **Reach for it whenever a record stores a
colour** — the two halves exist because either alone is half a control: a bare
`<input type="color">` gives no way to paste a brand hex, and a bare text field
gives no way to explore a hue.

- **Source:** [src/components/color-field.tsx](src/components/color-field.tsx)
- **Import:** `import { ColorField } from "@/components/color-field";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `label` | `string` | Rendered above the control, and used to build both `aria-label`s. |
| `value` | `string` | The current `#RRGGBB`. **May be mid-edit and invalid** — that's expected. |
| `onChange` | `(next: string) => void` | Raises **every keystroke**, valid or not. The parent validates. |
| `hint?` | `string` | Small muted line under the control — say what the colour paints. |
| `error?` | `string` | Shown in place of `hint`, in the danger colour, and reddens the border. |
| `disabled?` | `boolean` | |
| `className?` | `string` | Merged last, e.g. `"sm:col-span-2"` to span a two-column form grid. |

```tsx
<ColorField
  label="Brass"
  hint="The accent: active nav, icons, primary buttons."
  value={tokens.brass}
  onChange={(next) => setToken("brass", next)}
  error={fieldErrors.brass}
/>
```

**Used by:** the theme builder's nine colour tokens,
[theme-builder.tsx](src/app/(protected)/admin/configuration/themes/theme-builder.tsx);
Journal → Configuration → Preferences, for the entry form's content text colour
([journal-preferences-view.tsx](src/app/(protected)/modules/[slug]/journal-preferences-view.tsx)) —
which pairs it with a **"use the theme's text colour"** button, because
`<input type="color">` has no empty state and a token-backed default therefore
needs its own way back.

**Notes:** the component **does not validate** — it raises whatever is typed and
shows whatever `error` you hand back, so one schema governs the form and the
server. The text field keeps its own draft so a half-typed `#1A2` survives a
re-render; it resyncs by comparing against the previous prop **during render**
rather than in a `useEffect`, because a setState-in-effect fires a second render
pass on every keystroke (ESLint flags it). The swatch falls back to `#000000`
whenever the draft isn't a valid 6-digit hex, since `<input type="color">` accepts
nothing else and would otherwise reset itself. Fixed swatch width by design — a
stretching swatch reads as a banner, and the hex is what needs the room.

---

## Shared chart chrome

**How the cartesian charts draw their frame.**
[src/components/chart-chrome.ts](src/components/chart-chrome.ts) holds what `ChartLine`,
`ChartXY` and `ChartCandle` all use: `CHART_AXIS_PROPS` (spread onto both axes),
`CHART_X_AXIS_LINE`, `CHART_LINE_CURSOR` (the tooltip's vertical rule) and
`chartSeriesColor(index, override?)`. Colours themselves stay in `chart-colors.ts`. A new
cartesian chart spreads these rather than copying the props; `ChartBar` and `ChartPie`
frame themselves differently and don't.

## Shared chart display props

**Every chart component accepts these four display props, and they mean the same thing on
each.** Defined once as `ChartDisplayDefaults` in
[src/lib/shared/chart-options.ts](src/lib/shared/chart-options.ts); each chart's props
interface `extends` it, so a new option added there reaches all of them and the
typechecker enforces the vocabulary. **Don't add a chart-specific alias for one of these**
(no `showValues`, no `labelPoints`) — extend the shared interface instead.

| Prop | Type | Notes |
|------|------|-------|
| `pointLabels?` | `"none" \| "last" \| "extremes" \| "all"` | Which points print their value. `"none"` for lines/areas, `"all"` for `ChartBar`. |
| `showDots?` | `boolean` | Marker at each point. |
| `showLegend?` | `boolean` | Defaults to "only when there's more than one series". |
| `showGrid?` | `boolean` | |
| `showToolbar?` | `boolean` | Default `true`. `false` drops the reader's gear control. |
| `displayStorageKey?` | `string` | Remembers this chart's display choices in `localStorage`. **Give every chart its own key.** |

**`chartType` is the fifth, and it's optional in a way the others aren't.** It lives on
`ChartDisplay` (not `ChartDisplayDefaults`) and holds `"line" \| "bar" \| "area" \|
"scatter"` — but only for a chart that offers switching. `undefined` means *this chart has
one honest encoding*, not "line": `ChartBar` takes one value per category and `ChartCandle`
needs four prices per period, so neither can be re-encoded and neither carries the field.
It's stored per-field like the rest, and a chart that doesn't switch writes no `chartType`
into `localStorage` at all.

**A call site declares which types it allows**, via `chartTypes` on
[`ChartLine`](#chartline) or [`ChartXY`](#chartxy) — the toolbar never assumes. Honesty
depends on the data, not the component: `scatter` needs a numeric x, so a date-keyed chart
mustn't offer it, and unordered categories mustn't offer `line` (a trend line over
categories implies an order the data doesn't have). One type, or none, renders no picker.

**These are starting values, not settings.** The reader changes any of them from the
chart's own [`ChartToolbar`](#chartoolbar); the prop chooses what they see first. With a
`displayStorageKey` their choice outlives the page.

**`pointLabels` is a mode, not a boolean, on purpose.** The dataviz skill's rule is
*"label selectively — never a number on every point"*: a value beside all 500 dots of a
price history is unreadable. So `"all"` is honoured only up to a cap
(`DEFAULT_MAX_POINT_LABELS`, 12; `COMPACT_MAX_POINT_LABELS`, 4, below 1024px — six labels
across a 390px phone was measured and they touch) and past it draws the high and low
instead, with the toolbar saying so rather than appearing to ignore the choice.
`ChartBar` is exempt: one label per *bar* at its free end is the endorsed treatment.

Which points get labelled is **decided in the lib** —
[`selectLabeledIndexes`](src/lib/shared/chart-options.ts) — not in the components, and it
skips gaps rather than reading a missing reading as `0`. Change labelling *behaviour*
there, with tests. The components only draw, via the shared renderer
[chart-point-labels.tsx](src/components/chart-point-labels.tsx).

---

## ChartLine

Time-series line chart, one or more series.

- **Source:** [src/components/chart-line.tsx](src/components/chart-line.tsx)
- **Import:** `import { ChartLine, type ChartLineSeries } from "@/components/chart-line";`
- **Client component:** yes (wraps Recharts)
- **Lazy-loaded:** yes. The import path above is a thin `next/dynamic` wrapper; the chart itself is [src/components/chart-line-chart.tsx](src/components/chart-line-chart.tsx), so Recharts (~1.4 MB) downloads only when a chart first renders. Import the wrapper, never the `-chart` file — a static import of the implementation puts Recharts back in the shared bundle for every page.
- **Also accepts** every [shared chart display prop](#shared-chart-display-props).

| Prop | Type | Notes |
|------|------|-------|
| `data` | `Record<string, number \| string>[]` | Rows with one `xKey` field + one numeric field per series key. Carry extra fields on a row for `renderDot` to switch on. |
| `series` | `{ key, label, color?, renderDot? }[]` | A single series renders with no legend box. |
| `xKey` | `string` | Field used for the x-axis. |
| `formatValue?` | `(value: number) => string` | y-axis ticks, tooltip **and any point label**. |
| `formatX?` | `(value: string \| number) => string` | x-axis ticks. |
| `height?` | `number` | Default `280`. |
| `connectNulls?` | `boolean` | Draw a series through rows where its key is missing instead of breaking. Default `false`. |
| `curve?` | `"monotone" \| "linear"` | Default `"monotone"` (smoothed). `"linear"` joins points with straight segments. |
| `chartTypes?` | `("line" \| "area")[]` | Offers a line ↔ area switch in the toolbar. Omitted by default. |
| `defaultChartType?` | `"line" \| "area"` | Which encoding the chart **opens on** when `chartTypes` is set. Default `"line"`. A stored preference still wins — this is only the starting value. |
| `gradientFill?` | `boolean` | Fades each area's fill from its line down to transparent instead of the flat 20% wash, so the curve reads as casting a shadow. Area encoding only. Default `false`. |
| `showLegend?` | `boolean` | Overrides the "legend only when >1 series" default. Set `false` when the caller renders its own. |
| `className?` | `string` | |

```tsx
<ChartLine
  data={history}
  series={[{ key: "totalValue", label: "Total value" }]}
  xKey="date"
  formatValue={(value) => formatCurrency(value)}
/>
```

**Its type switch is line ↔ area only** — the two encodings that share `LineChart`'s row
shape and both support `renderDot`, so switching can never drop a series' custom marks. For
bar or scatter over the same rows use [`ChartXY`](#chartxy), which exists for reader-chosen
encodings. Nothing opts in today; the capability is there for the next call site that wants
it.

**Sparse multi-series.** When series are recorded on different schedules, omit the key on
rows that have no value — *don't* write `0`, which reads as a real reading of zero — and set
`connectNulls` so each line joins across its gaps. Pair it with `curve="linear"`: a smoothed
curve through a sparse series implies intermediate movement the data doesn't record. Assign
each series an explicit `color` from its **stable** index, not its position in a filtered
array, or hiding one series recolours the rest. See the Account Performance Over Time card in
[stock-accounts-view.tsx](src/app/(protected)/modules/[slug]/stock-accounts-view.tsx).

**Custom point marks.** `series[].renderDot` replaces that series' filled circle with
whatever SVG you return, given `{ cx, cy, index, payload, color }` — `payload` is the whole
row, so put a discriminator on it and switch:

```tsx
const data = points.map((point) => ({ date: point.date, price: point.price, mark: markFor(point) }));

<ChartLine
  data={data}
  xKey="date"
  series={[{
    key: "price",
    label: "Price per share",
    renderDot: ({ cx, cy, index, payload }) => (
      <g key={`${payload.date}:${index}`} transform={`translate(${cx}, ${cy})`}
         className={MARK_CLASS[payload.mark as ChartMark]}>
        <MarkShape mark={payload.mark as ChartMark} />
      </g>
    ),
  }]}
/>
```

Reach for it when the **shape** of a point carries meaning the line can't (a buy against a
sell). Prefer a second series when the extra thing is its own quantity — a shape annotates
points you already have. Recharts needs an element back, so return `<g />`, not a fragment
or `undefined`. Fill from `currentColor` and set the colour with a Tailwind text class on
the wrapping `<g>`, so the marks stay theme-driven. The built-in legend names series, not
shapes, so a shape vocabulary needs its own key next to the chart (see `MarkLegend` in
`TickerViewer`).

**Used by:** Investments — account performance history
[stock-accounts-view.tsx](src/app/(protected)/modules/[slug]/stock-accounts-view.tsx), position
price history [stock-analytics-view.tsx](src/app/(protected)/modules/[slug]/stock-analytics-view.tsx),
the Expense module's spend-over-time trend
[expense-charts-view.tsx](src/app/(protected)/modules/[slug]/expense-charts-view.tsx),
and the "My past performance" chart in
[ticker-viewer.tsx](src/components/ticker-viewer.tsx) *(the `renderDot` example)*.

---

## ChartBar

Horizontal bars for part-to-whole or magnitude comparison across a handful of categories.
**Prefer this over [`ChartPie`](#chartpie) whenever the reader compares magnitudes** ("who did I
spend most at") — a bar's length is read more accurately than a slice's angle, and it takes as
many categories as you like. Reach for the pie only when the question is genuinely "what
fraction of the whole", and only up to 5 slices.

- **Source:** [src/components/chart-bar.tsx](src/components/chart-bar.tsx)
- **Import:** `import { ChartBar, type ChartBarItem } from "@/components/chart-bar";`
- **Client component:** yes (wraps Recharts)
- **Lazy-loaded:** yes. The import path above is a thin `next/dynamic` wrapper; the chart itself is [src/components/chart-bar-chart.tsx](src/components/chart-bar-chart.tsx), so Recharts (~1.4 MB) downloads only when a chart first renders. Import the wrapper, never the `-chart` file — a static import of the implementation puts Recharts back in the shared bundle for every page.
- **Also accepts** every [shared chart display prop](#shared-chart-display-props).

| Prop | Type | Notes |
|------|------|-------|
| `items` | `{ key, label, value, color? }[]` | One bar each; `label` is the axis tick and the identity. |
| `formatValue?` | `(value: number) => string` | Also used for the direct bar label. |
| `height?` | `number` | Defaults to `max(120, items.length * 44)`. |
| `className?` | `string` | |

```tsx
<ChartBar
  items={[
    { key: "stock", label: "Stocks", value: 62000 },
    { key: "etf", label: "ETFs", value: 18500 },
    { key: "other", label: "Other", value: 4200 },
  ]}
  formatValue={formatCurrency}
/>
```

**Used by:** Investments allocation and dividend-income breakdown —
[stock-positions-view.tsx](src/app/(protected)/modules/[slug]/stock-positions-view.tsx).

---

## InsightCard

**One plain-English finding**, ranked by severity: a 4px coloured left edge and a state
glyph, a title, one sentence, an optional metric line and an optional link to the rows
behind it. Pure presentation — it never decides what a finding is or how severe.

- **Source:** [src/components/insight-card.tsx](src/components/insight-card.tsx)
- **Import:** `import { InsightCard } from "@/components/insight-card";`
- **Client component:** yes (its glyph is a `TreeIcon`, which reads the icon set)

| Prop | Type | Notes |
|------|------|-------|
| `severity` | `"info" \| "warning" \| "alert"` | Colours the edge and glyph. `alert` is `red-400`, `warning` `amber-300` — semantic and literal, by the same rule as gain/loss red and green (design.md → *The token system*). `info` takes the theme accent (`brass`). |
| `title` | `string` | One line. |
| `description` | `string` | The finding as a full sentence. |
| `metric?` | `ReactNode` | A short figure line, e.g. `$640 vs $450 · +42%`. |
| `href?` | `string` | Renders a "View transactions →" text link. Omit for a finding with nothing to drill into. |
| `linkLabel?` | `string` | Overrides the link text. |
| `className?` | `string` | Merged last. |

```tsx
<InsightCard
  severity="warning"
  title="Netflix raised its price"
  description="Netflix increased from $15.49 to $22.99 (+48%). That's $90.00 more a year."
  metric="$23 vs $15 · +48%"
  href={expenseGroupHref("vendor", vendorGroupKeyForName("NETFLIX"))}
/>
```

**It's a calm card, not a button.** Hairline border plus `.card-raised`; the link is a
plain text link. The whole card is not a target, so it does not take the offset shadow.

**The glyphs are state glyphs, not slots** — `info` / `warning` say what *kind* of finding
this is, the same category as a row action's glyph, so they stay bare `TreeIcon` names.

**Lay several out with a responsive grid at the call site** (`grid gap-3 lg:grid-cols-2
xl:grid-cols-3`); the card fills its cell and falls to one column on a phone.

**Used by:** Expense → Analysis's digest banner
([expense-analysis-view.tsx](src/app/(protected)/modules/[slug]/expense-analysis-view.tsx)).

---

## HeatGrid

**A heat map: rows × columns of shaded cells.** A pinned label column, an optional
grouped header (days over hours, years over months), and one button per cell. Pure
presentation — every cell arrives with its shade already decided as a `tone`, so the
scale (what counts as "full red") is the caller's library's job, not the grid's.

- **Source:** [src/components/heat-grid.tsx](src/components/heat-grid.tsx)
- **Import:** `import { HeatGrid, heatGridToneColor } from "@/components/heat-grid";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `columns` | `{ key, label, group? }[]` | Consecutive columns sharing `group` get one header cell above them. |
| `rows` | `{ key, label, sublabel?, cells }[]` | `cells` aligned with `columns`. A cell is `{ tone, text?, title?, emphasis? }`. |
| `palette?` | `"diverging" \| "sequential"` | Default `diverging`: tone −1…1, red through neutral to green. `sequential`: 0…1 in brass. |
| `cellSize?` | `"narrow" \| "wide"` | `wide` (default) fits a printed value; `narrow` fits ~35 columns. |
| `labelHeader?` | `string` | Heading over the label column. |
| `selected?` / `onCellSelect?` | `{ rowKey, columnIndex }` | Tap-to-read. Phones have no hover, so the caller shows the selected cell's detail. |
| `ariaLabel` | `string` | The table's accessible name. |
| `className?` | `string` | Merged last. |

`heatGridToneColor(tone, palette)` returns the fill for a tone, so a legend draws the
same scale. Fills mix a hue into `--paper-raised` and cap at ~70%, so the grid follows the
theme and printed ink stays legible.

**Colour is not the only encoding.** Red/green is the app's gain/loss convention but fails
for red-green colour blindness — print the value as `text` where cells are `wide`, and
keep `title` filled so every cell can be read.

**Phone:** scrolls sideways inside its own box with the label column pinned; nothing else
changes.

**Used by:** Investments → Heat Map
([stock-heatmap-view.tsx](src/app/(protected)/modules/[slug]/stock-heatmap-view.tsx)).

## RankBar

A flat proportional bar for **one row of a ranked list** — "how big is this one
relative to the biggest". Pure presentation: handed a value and the value a full bar
represents, it draws, and it does no ranking, sorting or formatting of its own.

**Not a chart and not a progress bar.** [`ChartBar`](#chartbar) is a full Recharts
figure with its own axis and height — it *replaces* a list rather than sitting inside
one. [`Progress3D`](#progress3d) is for work underway, and its hard offset shadow is
licensed because it reads as a slab in a groove; borrowing that for a static statistic
would put it in the button vocabulary. So this is deliberately flat — a tinted track
with a filled portion, no shadow, no border, no animation.

- **Source:** [src/components/rank-bar.tsx](src/components/rank-bar.tsx)
- **Import:** `import { RankBar } from "@/components/rank-bar";`
- **Client component:** no

| Prop | Type | Notes |
|------|------|-------|
| `value` | `number` | This row's magnitude. Zero or negative renders an empty track. |
| `max` | `number` | What a full bar represents — normally the first row's value, since a ranked list arrives sorted. `0` or less renders an empty track rather than dividing by it. |
| `ariaLabel?` | `string` | Describes the bar for assistive tech. **Omit it and the bar is `aria-hidden`** — correct when the row already prints the number beside it, which is the common case. |
| `className?` | `string` | Merged last. The default width is `w-12`; pass `w-24` or wider where the row has room. |

```tsx
{/* Measured against the first row, with the count printed alongside, so the
    bar itself needs no label. */}
<RankBar value={row.count} max={rows[0].count} className="max-lg:hidden" />
```

**Notes:** a non-zero value never renders narrower than 2% — without that floor a count
of 1 against a top count of 400 rounds to 0% and reads as missing data rather than as
"very small".

**Used by:** the journal home screen's **Top Words** list
([journal-view.tsx](src/app/(protected)/modules/[slug]/journal-view.tsx)); and Admin → SQL
Explorer → **Table Usage**, where it ranks each table's size on disk against the largest
([view.tsx](src/app/(protected)/admin/sql-explorer/view.tsx)). Top Tags and Top Categories
drew one too until they became [`TaxonomyIcon`](#taxonomyicon) tile grids.

---

## BrandBadge

**A brand shown as a badge.** With a logo: a rounded-square tile, the logo large (60px `sm`
/ 72px `md`) with the name centred under it. Without a logo: a name-only pill in large text
(`text-xl` `sm` / `text-2xl` `md`). Both carry a layered drop shadow for a lifted, 3D look (Min,
2026-12-21). First used by
Household → Home Products (migration 0212) in the list's Brand column, the top-left corner
of each card's picture, and each CoverFlow cover.

**Not `TaxonomyChip`:** that chip follows the module's category/tag chip theme and assumes
the page's own background. This badge is also laid over photographs, so its `overlay`
variant is a solid, shadowed `bg-paper` pill that stays readable against any picture.

- **Source:** [src/components/brand-badge.tsx](src/components/brand-badge.tsx)
- **Import:** `import { BrandBadge } from "@/components/brand-badge";`
- **Client component:** no

| Prop | Type | Notes |
|------|------|-------|
| `name` | `string` | Always shown; also the hover hint. Truncates rather than wraps. |
| `logoUrl?` | `string` | Absent = a **name-only pill** in large text (Min, 2026-12-20). Present = logo in a rounded square, `object-contain`, name under it. |
| `variant?` | `"inline" \| "overlay"` | `inline` (default): paper surface + hairline border + soft drop shadow, for a cell or caption. `overlay`: solid, deeper shadow, for a picture's corner — the caller positions it via `className`. |
| `size?` | `"sm" \| "md"` | `sm` (default, 60px logo / 20px name-only) for list rows and card corners; `md` (72px / 24px) for a CoverFlow cover. |
| `className?` | `string` | Merged last — e.g. `absolute left-2 top-2`. |

```tsx
<div className="relative aspect-square">
  <ProductPicture row={row} />
  <BrandBadge name={row.brand} logoUrl={logoUrl} variant="overlay"
    className="pointer-events-none absolute left-2 top-2 max-w-[calc(100%-1rem)]" />
</div>
```

Narrow: identical; size is a prop, not a viewport read.

## TaxonomyManager

**Source:** [src/components/taxonomy-manager.tsx](src/components/taxonomy-manager.tsx)
· **Used by:** Documents, Video Library, Clips and Code Library → Categories & Tags;
Household → Home Products → Types, Vendors & Tags (three lists, no usage counts, since a
product keeps its text when a name is deleted).

One managed list of names — a module's categories, or its tags. An add row (name +
optional description), then one row per name with Delete, and three features switched on
by passing their props. Extracted on 2026-12-04 from four near-identical local copies.
The module still lays out its own screen (two cards, a grid, headed sections) and renders
this once per list.

| Prop | Type | Notes |
|---|---|---|
| `items` | `T extends { name; description; hasIcon?; usageCount? }[]` | The list. Extra fields on `T` are fine. |
| `noun` | `string` | `"category"` / `"tag"` — placeholders, toasts, confirmations. |
| `recordNoun` | `{ one; many }` | What the records are called — `{ one: "clip", many: "clips" }`. |
| `onSave` | `(name, description) => Promise<{ ok; error? }>` | The module's create action. |
| `onDelete` | `(name) => Promise<{ ok; error? }>` | The module's delete action. |
| `onRename?` | `(previousName, newName) => Promise<…>` | Turns on Rename, edited in place (Code Library). |
| `onMerge?` | `(names, target) => Promise<…>` | Turns on merging (Video Library tags): a checkbox per row. Once two or more rows are ticked, a bar offers **Merge…**, which asks for the replacement name and confirms. The callback does the whole merge (retag, then delete the old names). With no `onMerge`, there are no checkboxes. |
| `icons?` | `{ urlFor; onSave; onClear; accept; hint }` | Turns on the per-row Icon button and drop zone (Documents, Video Library). `urlFor` should add a `?v=` cache-buster. |
| `iconSize?` | `"sm" \| "md" \| "lg"` | How big each row's icon is drawn (28 / 32 / 40px). Default `"sm"`; the Video Library passes `"lg"`. The dashed "no icon yet" box follows it (`sm` keeps its 20px box). |
| `itemLink?` | `{ hrefFor(item); label }` | Turns on a link button per row, to a screen listing the records under that name. The Video Library passes `label: "Videos"`, linking to Library Entries filtered to the category or tag. A row whose `hrefFor` returns undefined gets no button. |
| `emptyText?` | `string` | Shown when the list is empty. |
| `className?` | `string` | Merged onto the wrapper. |

`usageCount` on the items is shown per row and quoted by the delete confirmation ("It is on
3 clips, which will lose it"). Every action refreshes the route on success and toasts
either way. **Not used by Journal**, whose `TaxonomyList` lives inside its statistics view
and does a different job.

## TaxonomyComboManager

**Source:** [src/components/taxonomy-combo-manager.tsx](src/components/taxonomy-combo-manager.tsx)
· **Used by:** My Journal, Video Library and Documents → Meta Data → *Prefill Tags &
Category Combo* tab ([journal-taxonomy-view.tsx](src/app/(protected)/modules/[slug]/journal-taxonomy-view.tsx),
[video-library-metadata-view.tsx](src/app/(protected)/modules/[slug]/video-library-metadata-view.tsx),
[documents-metadata-view.tsx](src/app/(protected)/modules/[slug]/documents-metadata-view.tsx)).

A module's saved **taxonomy combos** — named sets of categories *and* tags — and the
optional **groups** they gather into: a Groups card (each group with an uploadable icon,
edit, delete — deleting moves its combos to Ungrouped), the combos listed under group
headings, an edit card, and an always-open *Add New Combo* card. The two chip pickers are
[`TokenPicker`](#tokenpicker), the same control the record form uses. Extracted on
2026-12-06 from three near-identical per-module copies.

Every write goes through the `actions` the module passes — its **own server actions**,
each authorising against its own slug — so the component holds no access rule. The data
types and rules are `@/lib/shared/taxonomy-combos`; Journal's own lib types have the same
shape and are passed as-is.

```tsx
const COMBO_ACTIONS: TaxonomyComboManagerActions = {
  saveCombo: saveVideoComboAction,
  deleteCombo: deleteVideoComboAction,
  saveGroup: saveVideoComboGroupAction,
  deleteGroup: deleteVideoComboGroupAction,
  saveGroupIcon: saveVideoComboGroupIconAction,
  clearGroupIcon: clearVideoComboGroupIconAction,
};

<TaxonomyComboManager
  combos={combos}
  groups={comboGroups}
  categoryOptions={categories.map((item) => item.name)}
  tagOptions={tags.map((item) => item.name)}
  actions={COMBO_ACTIONS}
  groupIconUrl={videoComboGroupIconUrl}
  recordNoun="video"
  examples={{ group: "Travel", combo: "Beach trip" }}
/>
```

| Prop | Type | Notes |
|---|---|---|
| `combos` | `TaxonomyCombo[]` | Every combo, each carrying its group. |
| `groups` | `TaxonomyComboGroup[]` | Every group, **empty ones included**, so an empty group can be filled. |
| `categoryOptions` / `tagOptions` | `string[]` | The module's names, for the chip pickers. |
| `actions` | `TaxonomyComboManagerActions` | Six server actions. `saveGroup` must return the group's `id` — the icon uploads after it. |
| `groupIconUrl` | `(group) => string \| undefined` | The module's icon route, with a `?v=` cache-buster. |
| `recordNoun` | `string` | "entry", "video", "document" — used in the helper text. |
| `examples` | `{ group; combo }` | Placeholder examples in the module's vocabulary. |
| `introNote?` | `ReactNode` | A module-specific sentence for the opening paragraph. |
| `className?` | `string` | Merged onto the wrapper. |

Narrow: every two-column grid drops to one below `sm`, and the icon tile stacks above its
dropzone. Each write refreshes the route on success.

## TaxonomyComboPicker

**Source:** [src/components/taxonomy-combo-picker.tsx](src/components/taxonomy-combo-picker.tsx)
· **Used by:** the *Prefill Category/Tags Combo* button in My Journal's entry editors
([journal-entry-editor-parts.tsx](src/app/(protected)/modules/[slug]/journal-entry-editor-parts.tsx)),
the Video Library editor ([video-library-editor-view.tsx](src/app/(protected)/modules/[slug]/video-library-editor-view.tsx))
and the Documents editor ([documents-editor-view.tsx](src/app/(protected)/modules/[slug]/documents-editor-view.tsx)).

A `Modal` over the saved combos: **group tiles first**, then the open group's combos;
typing searches every combo in every group (names, groups, categories and tags). With
every combo Ungrouped it skips the tiles and lists flat. It only reports the pick — the
caller applies it, which by the shared rule `applyTaxonomyCombo` **replaces** both lists,
**without asking first** (Min, 2026-12-06), and closes the dialog.

```tsx
<TaxonomyComboPicker
  combos={combos}
  onPick={(combo) => { const next = applyVideoCombo(combo); /* set both lists */ }}
  onClose={() => setIsComboPickerOpen(false)}
  groupIconUrl={videoComboGroupIconUrl}
  recordNoun="video"
/>
```

| Prop | Type | Notes |
|---|---|---|
| `combos` | `T extends TaxonomyCombo` `[]` | Generic, so `onPick` hands back the caller's own type. |
| `onPick` | `(combo: T) => void` | The dialog does not close itself. |
| `onClose` | `() => void` | Cancel / Escape / backdrop. |
| `groupIconUrl` | `(group) => string \| undefined` | The module's icon route. |
| `recordNoun` | `string` | In the description: "replaces this video's categories and tags". |
| `className?` | `string` | Merged onto the dialog body. |

Narrow: the tile grid drops to two columns below 1024px, and both lists scroll inside the
dialog so Cancel stays on screen.

## ComboGroupTile

**Source:** [src/components/combo-group-tile.tsx](src/components/combo-group-tile.tsx)
· **Used by:** [`TaxonomyComboPicker`](#taxonomycombopicker) and
[`TaxonomyComboManager`](#taxonomycombomanager).

A group's square tile: the uploaded icon, or the group's initial on a brass tile when it
has none — never blank. `group: null` is Ungrouped, which shows a dash. Decorative
(`aria-hidden`); the caller labels it. Props: `group`, `iconUrl?`, `pendingUrl?` (an
object URL for a chosen file not yet uploaded, shown in its place), `className?` (size —
defaults to `h-10 w-10`). User-uploaded art, so **not** an icon slot.

## TaxonomyIcon

**The one way this app draws a user-uploaded icon that stands for a named thing you
classify by** — a journal tag or category, a journal location type, an expense category,
an expense vendor. Before it existed the same `<img>` was copy-pasted in six places at
three sizes, two of them (`CategoryIconThumbnail` and `VendorIconThumbnail`) byte-for-byte
identical.

**Not for pictures.** `Cover` in [music-player-bar.tsx](src/components/music-player-bar.tsx)
is album art and carries its own `onError` fallback state; `CardThumbnail` in
[expense-shared.tsx](src/app/(protected)/modules/[slug]/expense-shared.tsx) is `h-6 w-9`
credit-card art. Those are photographs, not glyphs — folding them in would make this a
generic image box.

- **Source:** [src/components/taxonomy-icon.tsx](src/components/taxonomy-icon.tsx)
- **Import:** `import { TaxonomyIcon, TaxonomyChip, TaxonomyChipRow } from "@/components/taxonomy-icon";`
- **Client component:** no

| Prop | Type | Notes |
|------|------|-------|
| `url?` | `string` | The icon's bytes. Absent means this name has no icon — `fallback` decides what is drawn. |
| `name` | `string` | Hover hint, and the `alt` text when `alt="name"`. |
| `size?` | `"xs" \| "sm" \| "md" \| "lg"` | `xs` 14px (inline with a line of small text — the Journal calendar's cell titles), `sm` 28px (default, the compact size), `md` 32px, `lg` 40px (the full-layout size). |
| `fallback?` | `"none" \| "spacer"` | `none` (default) renders nothing. **`spacer`** renders an invisible same-size box so a column of names beside a column of icons stays aligned when only some rows have one. |
| `alt?` | `"none" \| "name"` | `none` (default) marks it decorative — correct when the row already prints the name. `name` when the icon is the only content of its link. |
| `className?` | `string` | Merged last. |

```tsx
{/* In a grid tile: 40px, and a spacer keeps iconless tiles the same height. */}
<TaxonomyIcon url={iconUrls[name]} name={name} size="lg" fallback="spacer" />
```

**`object-contain`, no border — both deliberate.** `cover` silently crops a non-square
upload's edges off, and these are glyphs where the edge is often the artwork. The border
gave a 20px image definition; at 28px and up it competes with the glyph's own outline.
Neither is a prop: one answer for the whole app is the point of the component.

**Sizes are a prop, not a `useViewport()` read.** Per
[viewport-context.tsx](src/components/viewport-context.tsx) that hook is for when compact
needs a *genuinely different component* — an icon at another size is not that. The
tile-grid-vs-chip switch in Top Tags **is**, and reads the hook.

### TaxonomyChip

Icon *beside* its name, in a pill — for the places that render a bare icon and nothing
else, where the reader has to already know what the glyph means.

| Prop | Type | Notes |
|------|------|-------|
| `url?` | `string` | A chip with no icon still renders; the label carries it. |
| `name` | `string` | The chip's label. |
| `size?` | `"sm" \| "md" \| "lg"` | Default `sm`. |
| `href?` | `string` | Renders a real `next/link` so middle-click and ⌘-click work. **Omit inside a `<button>`** — a link nested in a button is invalid HTML. |
| `title?` | `string` | Hover hint. Defaults to `name`. |
| `kind` | `"category" \| "tag"` | **Required.** Which of the module's two chip styles applies. |
| `tint?` | `TintColor \| ""` | A category's tint key (the six shared tints). Colours the chip under the tinted styles; Classic ignores it. |
| `onRemove?` | `() => void` | Adds a ×. For form fields — [`TokenPicker`](#tokenpicker) uses it. Never with `href`. |
| `origin?` | `"chip" \| "token"` | Which look **Classic** keeps: `chip` (default, this bordered pill) or `token` (TokenPicker's brass mono pill). |
| `className?` | `string` | Merged last. |

**The look is the module's choice, not the call site's.** Admin → Display Settings →
**Tags & Categories** stores a category style and a tag style per module (Classic,
Tinted / hollow, Ledger stamp, Quiet, Icon-first — ids in
[`lib/taxonomy-chip-style`](src/lib/taxonomy-chip-style/styles.ts)).
[`modules/[slug]/layout.tsx`](src/app/(protected)/modules/[slug]/layout.tsx) marks every
module page with `data-chip-category` / `data-chip-tag`, and the `.tx-chip` rules at the
end of `globals.css` draw the chip from its `data-kind` / `data-origin` / `data-size`.
Classic, or no marker (admin screens, home), matches no rule, so the Tailwind classes in
the component are the whole look. **Don't restyle a chip at a call site** — add a style
or change one in `globals.css`. Design reference:
[docs/mockups/taxonomy-chip-mockup.html](docs/mockups/taxonomy-chip-mockup.html).

### TaxonomyChipRow

The first `limit` chips plus a `+N` marker titled with the names it stands for. The
capping rule itself is [`splitChipOverflow`](src/lib/shared/chip-overflow.ts) in `lib`,
where it is tested; this only draws.

| Prop | Type | Notes |
|------|------|-------|
| `items` | `{ name, url?, href?, kind?, tint? }[]` | Every chip the row *could* show, in display order. An item's `kind` overrides the row's — for a row that mixes categories and tags. |
| `kind` | `"category" \| "tag"` | **Required.** The kind of every item that doesn't say otherwise. |
| `limit?` | `number` | Default `3`. Floored at 1 — a row entirely behind a `+N` explains nothing. |
| `size?` | `"sm" \| "md" \| "lg"` | Default `sm`. |
| `className?` | `string` | Merged last. |

**Used by:** Journal → Home → **Top Tags / Top Categories**, as a 40px tile grid on full
and a row of chips on compact
([journal-view.tsx](src/app/(protected)/modules/[slug]/journal-view.tsx)); Journal →
Calendar entry rows, capped at 3 chips
([journal-calendar-view.tsx](src/app/(protected)/modules/[slug]/journal-calendar-view.tsx));
the entry viewer's header strip
([journal-viewer.tsx](src/components/journal-viewer.tsx)); the taxonomy and location
taxonomy managers; [`IconSelect`](#iconselect)'s options; and both expense icon wrappers.

---

## ChartPie

A donut showing each category's **share of a whole**, read at a glance.

- **Source:** [src/components/chart-pie.tsx](src/components/chart-pie.tsx)
- **Import:** `import { ChartPie } from "@/components/chart-pie";`
- **Client component:** yes (wraps Recharts)
- **Lazy-loaded:** yes. The import path above is a thin `next/dynamic` wrapper; the chart itself is [src/components/chart-pie-chart.tsx](src/components/chart-pie-chart.tsx), so Recharts (~1.4 MB) downloads only when a chart first renders. Import the wrapper, never the `-chart` file — a static import of the implementation puts Recharts back in the shared bundle for every page.
- **Does _not_ take the shared chart display props** — see why below.

| Prop | Type | Notes |
|------|------|-------|
| `items` | `PartToWholeSlice[]` | `{ key, label, value }`, biggest first. **Max 5** — fold first (below). |
| `formatValue?` | `(value: number) => string` | Used in the tooltip. |
| `height?` | `number` | Defaults to `260`. |
| `className?` | `string` | |
| `onSliceClick?` | `(slice) => void` | Raised with the clicked slice. Makes slices clickable; the component decides nothing. |
| `isSliceEnabled?` | `(slice) => boolean` | Which slices `onSliceClick` applies to. Defaults to all. |

```tsx
import { foldToOther } from "@/lib/shared/chart-options";

<ChartPie
  items={foldToOther(slices, 5, (count) => `${count} other vendors`)}
  formatValue={(value) => `$${value.toFixed(2)}`}
/>
```

**Five slices is a hard ceiling, and it comes from the palette rather than from taste.** A pie
is an *all-pairs* form — any slice can end up beside any other — so every pair of colours must
be separable, not just neighbours in the fixed order. Running the dataviz validator over
`CHART_CATEGORICAL_COLORS` with `--pairs all`:

| Slots | Result |
|---|---|
| 4 | PASS |
| 5 | PASS — CVD ΔE 6.1, the 6–8 floor band, legal *only* with direct labels |
| 6 | **FAIL** — normal-vision ΔE 12.9, under the hard floor of 15 |

So six slices are hard to tell apart with full colour vision, never mind without. Use
`foldToOther` from [chart-options.ts](src/lib/shared/chart-options.ts) to pool the tail; it takes
the wording of the folded slice so you can say "23 other vendors" rather than a bare "Other".

**Fixed, not props:** each slice ≥5% carries its percentage *inside* the ring, there is no legend
box, and there is no `ChartToolbar`.

- **Labels are inside the arc** because outside ones (with leader lines, Recharts' default)
  clipped off both edges of a card at phone width. Inside, text cannot overflow the box however
  narrow it gets. Below 5% a slice prints nothing rather than colliding with its neighbours.
- **No legend**, because it duplicated the labels word-for-word and overflowed narrow cards.
- **So the caller must supply the names.** The chart prints only percentages; identity and exact
  values live in a companion list. **Always pair this with one**, showing a colour swatch drawn
  from `CHART_CATEGORICAL_COLORS` in the same index order — see the Expense vendor card. That
  list is also the "table view" that discharges the validator's contrast warning (three palette
  hues fall below 3:1 against paper), which is why it isn't optional.

**Drill-down.** `onSliceClick` + `isSliceEnabled` let a pooled slice open its own contents.
The Expense vendor card does this by re-folding the *remainder* at the next level — same
component, same fold, one page down — so the drill is one operation repeated rather than a
second kind of view, and the pooled value always equals the next level's total (there's a test
pinning that). **A wedge can't take focus**, so put the same action on the companion list's
pooled row as a real `<button>`; that's the keyboard path.

**Used by:** the Expense module's Charts and Analysis — the Vendor card and the
Expense type By Month tab, both in
[expense-charts-view.tsx](src/app/(protected)/modules/[slug]/expense-charts-view.tsx)
*(the month tab folds to 4 named categories + a drillable pooled slice, and its
companion table lists **every** category for the month — the folded ones and the ones
in credit included — so the rows reconcile with the month total even though the ring
shows a subset)*.

**Notes:** each bar is direct-labeled with its value (the required contrast relief) and the
axis tick supplies identity, so there is no legend box.

**It's the one chart that labels every mark by default** (`pointLabels="all"`), and the only
one whose label density isn't capped: a bar has a free end to print on and there are only
ever a handful. Its toolbar therefore offers just None / Every bar — "latest" and
"high & low" are time-series ideas, and categories have no order to have a latest.
It also has a **tooltip** now, which it went without.

---

## ChartXY

Configurable X/Y chart — line / bar / scatter / area — with zoom in/out/reset and optional
point markers. Use when the *user* picks the encoding; use `ChartLine`/`ChartBar` when you
do.

- **Source:** [src/components/chart-xy.tsx](src/components/chart-xy.tsx)
- **Import:** `import { ChartXY, type ChartType } from "@/components/chart-xy";`
- **Client component:** yes (wraps Recharts; memoized)
- **Lazy-loaded:** yes. The import path above is a thin `next/dynamic` wrapper; the chart itself is [src/components/chart-xy-chart.tsx](src/components/chart-xy-chart.tsx), so Recharts (~1.4 MB) downloads only when a chart first renders. Import the wrapper, never the `-chart` file — a static import of the implementation puts Recharts back in the shared bundle for every page.
- **Also accepts** every [shared chart display prop](#shared-chart-display-props).

| Prop | Type | Notes |
|------|------|-------|
| `type` | `"line" \| "bar" \| "scatter" \| "area"` | The encoding drawn **first**. The reader can change it from the toolbar; passing a new `type` resets them to it. |
| `chartTypes?` | `ChartType[]` | Which encodings the toolbar offers. Defaults to line/bar/area — **not** scatter. |
| `onTypeChange?` | `(type: ChartType) => void` | Fires when the reader switches. Only needed by a caller whose *data* depends on the encoding. |
| `data` | `Record<string, number \| string \| null>[]` | Pre-sorted by `xKey` (zoom is a windowed slice). |
| `xKey` | `string` | |
| `series` | `{ key, label, color? }[]` | Legend only appears for >1 series. |
| `showDots?` | `boolean` | Default `false` (line/area). Shared prop; now also reader-toggleable. |
| `formatValue?` | `(value: number) => string` | |
| `formatX?` | `(value: string \| number) => string` | |
| `height?` | `number` | |
| `curve?` | `"monotone" \| "linear"` | Default `"monotone"`. |
| `referenceLines?` | `ChartReferenceLine[]` | Horizontal benchmarks: `{ key, value, label, color? }`. Drawn **bold** — 3px, long dashes, near-black `CHART_CHROME.reference` — because a benchmark has to out-read the data it sits over; the recessive grid/axis greys are wrong for it. **Absent from the legend** and outside `CHART_CATEGORICAL_COLORS`, so one can never be mistaken for a measured series or steal a series hue. Pass `color` per line when several share a chart (`CHART_REFERENCE_COLORS` is the reserved ramp). **Memoize the array**: `ChartXY` is `memo`-wrapped with a shallow comparator. |
| `className?` | `string` | |

Zoom in / out / reset sit in the shared toolbar, alongside a **full screen** control that
opens the chart in [`FullscreenStage`](#fullscreenstage) with an ✕ to return. Below
1024px all four collapse to icons (`−`, `+`, `⭮`, `⛶`) — four full-width buttons plus the
gear cannot share a row on a phone, and wrapping them pushed the chart off the first
screen. Same controls, same order, same handlers; only the glyph changes.

```tsx
<ChartXY
  type={chartType}
  data={rows}
  xKey={xKey}
  series={yKeys.map((key) => ({ key, label: key }))}
  displayStorageKey="myhomebase:chart:csv-analytics"
/>
```

**Used by:** the CSV Analysis chart builder —
[csv-analytics-view.tsx](src/app/(protected)/modules/[slug]/csv-analytics-view.tsx) (the
axis/format pickers stay local to that view; **chart type no longer does** — it moved into
the shared gear popover, so it's the same control every switchable chart offers).

**`type` is a starting value, and a changed `type` prop wins over the remembered choice.**
That's what makes a saved CSV chart preset work: the preset names an encoding, and it would
otherwise lose to whatever the reader last picked from the toolbar and silently draw the
wrong chart. Reconciled during render, not in an effect, so no frame draws the old encoding
against the new prop.

**`onTypeChange` exists for one real case:** the CSV builder casts its x column to a number
for scatter and leaves it a category otherwise, so it has to know what the reader picked.
A caller whose data is encoding-independent can ignore it.

**Scatter is opt-in per call site,** not offered by default — it needs a numeric x, and no
component can verify that about its caller's data.

**Its zoom controls ride in the shared `ChartToolbar`** rather than a row of their own, so
the chart has one strip of controls instead of two stacked. They're passed as `children`;
`showToolbar={false}` hides the gear but keeps them. Switching encoding **keeps the zoom
window** — it's the same rows, drawn differently.

**Point labels follow the zoom window,** not the whole dataset — zooming in re-picks the
visible high and low instead of pointing off-screen. Scatter draws none: its marks *are* the
points, with no free end to print on.

**Notes:** single shared y-scale, never dual-axis. Colors come from
`@/components/chart-colors` by series order.

---

## ChartCandle

Candlestick / OHLC — a body from open to close, a wick spanning the period's high and low.
Use it when all four prices matter; use `ChartLine` when the close is the story (it usually
is — a candle chart costs a reader more attention, so it should be a choice, not a default).

- **Source:** [src/components/chart-candle.tsx](src/components/chart-candle.tsx)
- **Import:** `import { ChartCandle, type ChartCandlePoint } from "@/components/chart-candle";`
- **Client component:** yes (wraps Recharts)
- **Lazy-loaded:** yes. The import path above is a thin `next/dynamic` wrapper; the chart itself is [src/components/chart-candle-chart.tsx](src/components/chart-candle-chart.tsx), so Recharts (~1.4 MB) downloads only when a chart first renders. Import the wrapper, never the `-chart` file — a static import of the implementation puts Recharts back in the shared bundle for every page.
- **Also accepts** every [shared chart display prop](#shared-chart-display-props).

| Prop | Type | Notes |
|------|------|-------|
| `data` | `{ x, open, high, low, close }[]` | Oldest first. **Every point needs all four prices** — screen the series with `hasFullBars` first. Values in display units (dollars, not cents). |
| `formatValue?` | `(value: number) => string` | Y-axis ticks, the four tooltip prices, and any point label. |
| `formatX?` | `(value: string \| number) => string` | X-axis ticks. |
| `height?` | `number` | Defaults to 280. |
| `label?` | `string` | Names the series in the tooltip. Defaults to `"Price"`. |
| `className?` | `string` | |

```tsx
{hasFullBars(series.points) && (
  <ChartCandle
    data={series.points.map((point) => ({
      x: point.date,
      open: centsToDollars(point.openCents ?? 0),
      high: centsToDollars(point.highCents ?? 0),
      low: centsToDollars(point.lowCents ?? 0),
      close: centsToDollars(point.closeCents),
    }))}
    formatValue={(value) => `$${value.toFixed(2)}`}
    displayStorageKey="myhomebase:chart:ticker-market-candles"
  />
)}
```

**Used by:** the ticker dialog, twice, each behind its own Line ↔ Candles toggle — the
**Price History** card (daily/weekly bars, toggle in the range row) and the Holdings
card's **Today** box (five-minute bars for one session, toggle beside the high/low/mid
figures, and the box grows to a 208px `height` because a 2px-wide candle has no drawable
body) — [ticker-viewer.tsx](src/components/ticker-viewer.tsx).

**Direction is encoded twice, on purpose.** Up is hollow *and* green, down is filled *and*
red — colour alone loses the distinction in greyscale and for a red-green colour-blind
reader, and direction is the entire point of the mark. A bar that closed where it opened is
neither, and draws in the muted axis colour. The hollow/filled key sits under the plot and
is always shown: `Legend` keys *series* by colour, and this is one series whose marks carry
two meanings, so the Recharts legend is the wrong control (`canToggleLegend={false}`).

**It offers no "every point" label mode** (`["none", "last", "extremes"]`) and no point
markers. A year of daily candles has no room for 250 numbers, and a candle has no dot to
toggle.

**Below ~3px per bar the body is dropped and the wick drawn alone** — the OHLC-bar
treatment. A 1px body and a 1px wick are the same mark, so at that density the body is
noise. That's `MIN_BODY_WIDTH`, and it keys off *available width per bar* rather than
`useViewport()`: five years of daily bars is too dense on a desktop too, so the trigger is
density, not screen size.

**The rules live in the lib** —
[src/lib/shared/chart-candle.ts](src/lib/shared/chart-candle.ts) holds `hasFullBars`,
`normalizeCandleBar`, `candleDomain` and `candleGeometry`; the component owns only SVG. Two
of those exist for provider defects worth knowing about: `normalizeCandleBar` takes the max
of all four prices as the high (Yahoo occasionally reports a high fractionally *below* the
close on thin volume, which would draw a wick inside its own body), and `candleDomain` pads
a flat series off the price itself rather than off a zero span.

**Its y-axis spans the wicks, not the closes.** An axis fitted to closes clips the very
extremes the chart exists to show.

---

## ChartToolbar

**A chart's own gear control** — chart type, value labels, point markers, legend, gridlines.
You do not call this: every chart component mounts one, so every chart in the app offers the
same options in the same place. It's registered because it's the contract for what a reader
can change, and because a new chart type must reuse it rather than invent a control strip.

- **Source:** [src/components/chart-toolbar.tsx](src/components/chart-toolbar.tsx)
- **Import:** `import { ChartToolbar, useChartDisplay } from "@/components/chart-toolbar";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `value` / `onChange` | `ChartDisplay` / `(next) => void` | The chart owns the state; this only edits it. |
| `labelModes?` | `readonly PointLabelMode[]` | Which modes to offer. Defaults to all four; `ChartBar` passes `["none", "all"]`. |
| `chartTypes?` | `readonly ChartEncoding[]` | Which encodings to offer. Omit it — or pass one — and no picker appears, which is most charts. |
| `canToggleDots?` / `canToggleLegend?` / `canToggleGrid?` | `boolean` | Hide a toggle that can't apply — a single series has no legend, a bar chart no markers. |
| `pointCount?` / `maxPointLabels?` | `number` | Only used to explain a capped `"all"`. |
| `children?` | `ReactNode` | Extra controls left of the gear — `ChartXY`'s zoom buttons. |
| `showOptions?` | `boolean` | `false` drops the gear but keeps `children`. |
| `className?` | `string` | |

**A gear popover, not a visible control row.** A dashboard stacks several charts, and a
permanent strip of checkboxes above each one competes with the data — and wraps to two lines
on a phone. One icon reads the same at 390px as at 1920px, which is also **how this behaves
narrow**: unchanged, it's already small. Escape and an outside click close it; the listener
is only registered while open.

**Chart type sits first in the panel, above a divider,** because it changes what the options
below it *mean* — a scatter has no line for "point markers" to sit on. It appears only when
the call site passes two or more `chartTypes` **and** `value.chartType` is set; a chart with
one honest encoding shows the panel exactly as it did before. The toolbar never picks the
list itself — see [shared chart display props](#shared-chart-display-props) for why that
has to be the call site's call.

**`useChartDisplay(defaults, storageKey)`** is the other half — it holds the state, seeds it
from the call site's props, persists it per chart, and returns the label cap (halved when
`useIsCompact()`). A chart component calls it; a *view* shouldn't need to.

Stored preferences are read in an effect, not during render, because `localStorage` doesn't
exist on the server — so a chart draws once with the call site's defaults before a stored
choice lands. That's the same trade `DataGrid` makes for its saved view, and the alternative
is a hydration mismatch.

**A toggle never hides data.** A series drawing custom marks (`ChartLine`'s `renderDot`) is
exempt from the markers toggle, because those shapes carry meaning the line doesn't — hiding
them would lose data rather than reduce clutter. The tooltip is deliberately **not**
toggleable for the same reason: it carries the values the labels don't.

---

## Sparkline

**One series' shape, at row height** — no axes, no ticks, no tooltip, no legend.

- **Source:** [src/components/sparkline.tsx](src/components/sparkline.tsx)
- **Import:** `import { Sparkline } from "@/components/sparkline";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `values` | `number[]` | The series in order. Fewer than two points draws a blank box of the same size, so a table doesn't reflow when one row's history is missing. |
| `baseline?` | `{ value: number; label?: string }` | A reference level — typically the previous close. Draws a dashed rule and colours the line by where it *ends up* relative to it. |
| `width?` / `height?` | `number` | Default `112` × `24`. |
| `ariaLabel` | `string` | **Required.** These are data, not decoration, so they get a name. |
| `className?` | `string` | |

**Not a Recharts chart, deliberately.** [`ChartLine`](#chartline) carries axes, a tooltip, a
legend and a [`ChartToolbar`](#chartoolbar), and defaults to 280px tall — everything a
sparkline is defined by *not* having. At 112×24 inside a table row the whole job is one
`<path>`, so this is plain inline SVG with no dependency. **Reach for `ChartLine` when the
reader needs to read values off the chart; reach for this when the shape is the message and
the numbers are already printed beside it.**

**It self-scales to its own min/max, so two sparklines are not comparable.** That's a real
constraint, not an oversight: on the Indexes card each row's intraday window differs (a 24/7
crypto series spans midnight to now, a US index spans the opening bell to now), and a shared
scale would flatten most of them into a flat line. **A call site showing several must say so
in words** — the Indexes card carries the caveat in its footnote.

**Colour follows the baseline, not the slope.** A series that fell all afternoon but is
still above the previous close had an up day, and the percentage printed beside it will say
so — coluring by first-to-last would contradict it. With no `baseline`, it falls back to
first-versus-last. Green/red/muted are the dashboard's `text-emerald-400` / `text-red-400`
convention, the same exception to theme tokens that [design.md](design.md) grants move
figures.

**How it behaves narrow:** unchanged in kind — it's already row-sized. Give it a smaller
`width` or a `className` with a `max-lg:` width where the row gets tight.

**Used by:** Investments — the Indexes card's expanded row
[stock-indexes-card.tsx](src/app/(protected)/modules/[slug]/stock-indexes-card.tsx).

---

## Progress3D

A progress bar for work underway. **Every progress bar uses this** — don't hand-roll
another `h-2 w-full rounded-full bg-line` track with a `bg-brass` div inside it.

Reads as a physical thing: the track is a groove cut into the page (a
`paper → paper-raised → paper` gradient with an inset lip shadow), and the fill is a lit
slab sitting in it (an accent gradient with a white sheen on top and the same hard offset
shadow `Button` uses). Both gradients live in `globals.css` as `.progress-3d-track` /
`.progress-3d-fill`; the component supplies the geometry, the clamping and the aria.

- **Source:** [src/components/progress-3d.tsx](src/components/progress-3d.tsx)
- **Import:** `import { Progress3D } from "@/components/progress-3d";`
- **Client component:** no (renders no hooks — usable from a server component)
- **Narrow screens:** unchanged. The bar is always fluid-width; `size` sets thickness only,
  so it needs no `max-lg:` variants.

| Prop | Type | Notes |
|------|------|-------|
| `value` | `number \| undefined` | Work done, same unit as `max`. Clamped into range. **`undefined` goes indeterminate** — a sweeping fill for a job that hasn't counted its total yet. |
| `max?` | `number` | Default `100`. `0` or negative renders an empty track rather than dividing by it. |
| `size?` | `"sm" \| "md" \| "lg"` | Thickness. Default `"md"`. Use `sm` in a toolbar strip. |
| `tone?` | `"accent" \| "positive" \| "negative"` | Default `"accent"` (follows the color theme). The other two are fixed semantic green/red — deliberately not theme tokens, per `design.md`. |
| `label?` | `string` | Rendered above the bar in the stat-tile label style. |
| `showValue?` | `boolean` | Percentage at the label's right. Needs `label` to have a row to sit in. |
| `formatValue?` | `(value: number, max: number) => string` | Replaces the "42%" readout — only the caller knows the unit. |
| `ariaLabel?` | `string` | **Required when there's no `label`** — a nameless progressbar announces only a number. |
| `className?` | `string` | Merged last. |

```tsx
{/* Determinate, with its own label row */}
<Progress3D label="Importing" value={done} max={total} showValue />

{/* Bare bar under a readout the caller already renders */}
<Progress3D value={progress.current} max={progress.total} size="sm" ariaLabel="Refresh progress" />

{/* Indeterminate — total not yet known */}
<Progress3D value={undefined} ariaLabel="Scan progress" />
```

**Used by:** the stock dashboard's refresh strip
[src/app/(protected)/modules/[slug]/stock-refresh-control.tsx](src/app/(protected)/modules/[slug]/stock-refresh-control.tsx),
the expense cleanup runner
[src/app/(protected)/modules/[slug]/expense-rules-view.tsx](src/app/(protected)/modules/[slug]/expense-rules-view.tsx),
and the music scan screen
[src/app/(protected)/modules/[slug]/music-scan-view.tsx](src/app/(protected)/modules/[slug]/music-scan-view.tsx),
which is the indeterminate case — phase one counts files before it can report a percentage.

Also the track inside [`UsageMeter`](#usagemeter), which is the tile (label, figure,
caption) wrapped around one of these.

**Not for:** a *scrubber* you can drag to seek — the music player bar owns its own, because
it's an input, not a readout. And if you want the used/total figures printed above the bar
in a bordered tile, reach for [`UsageMeter`](#usagemeter) rather than assembling it again.

---

## BigValueReadout

**One number, shown large, while it changes on its own.** For a value the reader is
*watching move* — a playback stepping through history, a running total climbing during a
refresh — where the figure is the event rather than a fact on a card.

**Not a stat tile.** A tile labels a static number sitting in a grid of sibling numbers;
this one dominates its space and animates. If the value only changes when the page
re-renders, it belongs in a tile, not here.

- **Source:** [src/components/big-value-readout.tsx](src/components/big-value-readout.tsx)
- **Import:** `import { BigValueReadout } from "@/components/big-value-readout";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `value` | `string` | The figure, **already formatted** — `formatCents(...)`. This component never formats. |
| `label?` | `string` | Small line above, naming what's shown. Also the accessible label. |
| `caption?` | `string` | Small line below — a date, a period, a frame counter. |
| `valueClassName?` | `string` | Tints the figure. Pass a gain/loss class; defaults to `text-ink`. |
| `live?` | `boolean` | True while the value is still moving. Softens it, so a settled number reads as distinct from one mid-flight. |
| `className?` | `string` | Merged last. |

```tsx
<BigValueReadout
  label="Playing back"
  value={formatCents(frame.totalValueCents)}
  caption={`${frame.snapshotDate} · frame ${shown} of ${total}`}
  valueClassName={gainClass(frame.totalGainLossCents)}
  live={isPlaying}
/>
```

**Used by:** Investments → Dashboard → Portfolio Summary → Portfolio History, as the
readout for the snapshot playback
[stock-playback-control.tsx](src/app/(protected)/modules/[slug]/stock-playback-control.tsx).

**Notes:** `aria-live="polite"`, not `assertive` — a playback changes the value once or
twice a second, and an assertive region would interrupt a screen reader on every frame.
Polite waits for a pause, which in practice announces the value it settles on. The figure
is `tabular-nums` so digits hold their columns instead of shuffling sideways as it grows,
and drops from `text-5xl` to `text-3xl` under `max-lg:` — a `max-lg:` variant, so the
desktop size provably can't regress.

**The caller owns the clock.** This component has no timer and no notion of frames; it
renders whichever value it's handed. Playback logic belongs in the lib
(`buildPlaybackFrames`), the timer in the calling view.

---

## UsageMeter

A stat tile whose number is part of a known total, so it carries a slim filled track
under the figure. Use it for used/total pairs — memory, disk, a quota.

The track is a [`Progress3D`](#progress3d) at `size="sm"`; this component is the tile
around it — the label row, the `used / total` figure, the caption. Reach for it instead of
composing those yourself.

- **Source:** [src/components/usage-meter.tsx](src/components/usage-meter.tsx)
- **Import:** `import { UsageMeter } from "@/components/usage-meter";`
- **Client component:** no (renders no hooks)

| Prop | Type | Notes |
|------|------|-------|
| `label` | `string` | Tile label, in the stat-tile label style. |
| `used` | `number` | The filled portion, same unit as `total`. |
| `total` | `number` | The whole. `0` or negative renders an empty track rather than dividing by it. |
| `formatValue` | `(value: number) => string` | Formats both figures. Pass a function the *client* side owns — see below. |
| `caption?` | `string` | Qualifies the total when the label doesn't, e.g. "Of 32 GB system RAM." |
| `className?` | `string` | Merged last. |

```tsx
<UsageMeter
  label="RAM Used / Total"
  used={memory.usedBytes}
  total={memory.totalBytes}
  caption="6.1 GB free."
  formatValue={formatBytes}
/>
```

**Used by:** the About screen
 — [src/app/(protected)/admin/about/view.tsx](src/app/(protected)/admin/about/view.tsx) — system
RAM on one row, Process RSS and Process Heap on the next.

**Notes:** the percentage is printed beside the label, so the fill is never the only
channel carrying the value — a meter that's only a bar fails the same contrast test a
chart does. The track is `bg-line`, the fill `bg-brass`, both theme tokens.

**`formatValue` is a function prop, so it can't cross a server→client boundary.** A server
component can't pass it down; the client view imports the formatter itself and applies it
(About imports `formatBytes` from `@/lib/system-info`). The server page passes the raw
numbers.

**Not `ChartBar`.** A meter answers "how full is this one thing"; `ChartBar` compares
several categories and brings Recharts with it. Three used/total pairs are three meters,
not a chart.

---

## RangeBar

Where one value sits between a low and a high: a thin track, a tick at the value, and
the two ends printed underneath. Use it for the day's range or the 52-week range, or any
"low … now … high" figure. It is not a progress bar (that's [`Progress3D`](#progress3d)),
and it is not a ranked row (that's [`RankBar`](#rankbar)).

- **Source:** [src/components/range-bar.tsx](src/components/range-bar.tsx)
- **Import:** `import { RangeBar } from "@/components/range-bar";`
- **Client component:** no (renders no hooks)

| Prop | Type | Notes |
|------|------|-------|
| `low` | `number` | Bottom of the range, same unit as `value`. |
| `high` | `number` | Top of the range. If `high <= low`, the tick is centred rather than dividing by zero. |
| `value` | `number` | Where the tick goes. Clamped into the range. |
| `lowLabel` / `highLabel` | `string` | The end labels, already formatted by the caller. |
| `label` | `string` | What a screen reader hears in place of the drawing, e.g. "Day range $427.95 to $443.05, now $428.19". |
| `className?` | `string` | Merged last. |

```tsx
<RangeBar
  low={q.dayLowCents}
  high={q.dayHighCents}
  value={q.priceCents}
  lowLabel={formatCents(q.dayLowCents)}
  highLabel={formatCents(q.dayHighCents)}
  label={`Day range ${formatCents(q.dayLowCents)} to ${formatCents(q.dayHighCents)}`}
/>
```

**Used by:** the Ticker Viewer's key-figures strip (day range, 52-week range).

---

## JournalViewer

Full-detail sheet for one journal entry — every stored field, plus optional Print / Edit /
Lock / Delete actions. Journal-specific but registered because it's the shared viewer for an
entry (the journal counterpart to `TickerViewer`): the entry screen and any future
print/export view share it.

- **Source:** [src/components/journal-viewer.tsx](src/components/journal-viewer.tsx)
- **Import:** `import { JournalViewer } from "@/components/journal-viewer";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `entry` | `JournalEntry` (type from `@/lib/journal`) | |
| `onPrint?` | `() => void` | Omit to hide Print. |
| `onEdit?` | `() => void` | Omit to hide Edit. Disabled while locked. |
| `onClone?` | `() => void` | Adds a Clone button after Encrypt / Remove encryption (footer order: Edit, Lock/Unlock, Encrypt/Decrypt, Clone, Delete, Print) — start a new entry from this one, copying its title, place, categories, tags and locations. Omit to hide it. **Deliberately enabled on a locked entry**, unlike every other button in the row: a lock guards edits to *this* entry, and a clone only reads fields already on screen and writes a separate new one. The caller decides what cloning means — the journal entry screen navigates to `new-entry?clone=<id>`. |
| `onShowLocation?` | `(location: EntryLocation) => void` | Adds a per-location "Map" button. |
| `onShowAllLocations?` | `() => void` | Adds a "Map All Locations" button below the list. **Only rendered when the entry has more than one location** — with one, the per-location "Map" button already does the same job. The caller renders the multi-pin map. |
| `savedLocations?` | `Record<number, SavedLocation>` | Library places by id, for pins carrying a `savedLocationId`. A found place adds a second line under its pin in the Locations card: the place's categories, then tags, as chips. Pins with no link, or whose place was deleted from the library, render as before. **Fetched by the caller** (`JournalEntryFullViewer` via `savedLocationDetailsAction`) — same rule as the icons. |
| `locationCategoryIcons?` / `locationTagIcons?` | `Record<string, string>` | Name → icon URL for those chips. Separate from `categoryIcons`/`tagIcons`: the location taxonomy is a different list from the entry's. The chips are not linked — the entry filter links only know the entry's taxonomy. |
| `onToggleLock?` | `(nextLocked: boolean) => void` | Omit to hide Lock. |
| `isUnlocked?` | `boolean` | Whether an encrypted entry is currently open (migration 0131). When true the caller has spliced the **decrypted** title and content into `entry`, so the body renders normally and the toolbar offers Close / Remove encryption instead of Encrypt. |
| `onEncrypt?` | `() => void` | Opens the caller's encrypt prompt. Omit to hide Encrypt. Disabled while locked — the use-case refuses a locked entry. |
| `onRemoveEncryption?` | `() => void` | Opens the caller's remove-encryption prompt. Omit to hide that button. |
| `onLock?` | `() => void` | Drops the decrypted text and re-seals the view without touching the entry. Omit to hide Close. |
| `onDelete?` | `() => void` | Omit to hide Delete. Guarded by an inline confirm. |
| `previousHref?` / `previousDate?` | `string` | Adds a Previous button, left of the date/time, linking to the older neighbour. `previousDate` fills the caption below it. Omit both to hide the button. The caller computes the href — this component stays free of routing knowledge. |
| `nextHref?` / `nextDate?` | `string` | Same, for the newer neighbour. |
| `categoryIcons?` / `tagIcons?` | `Record<string, string>` | Name → icon URL for the icons shown at the right of the date/time row. Only names *with* an uploaded icon need an entry; anything missing is skipped. **Plain objects, not a `Map`** — this is a client component, and the page that fetches the icons is a server one. The caller builds the URLs, so the component takes no journal-lib dependency. |
| `clipCount?` | `number` | How many clips are attached to this entry (migration 0155). Draws one **"N clips"** button below Locations — a count, not a list: *what* they are belongs in the modal `onOpenClips` opens, which also has somewhere to put a sealed clip's password prompt. **Counted by the caller, not fetched here** — same rule as the icons above. 0 or omitted draws nothing, so the four callers that know nothing about clips render exactly as before. |
| `onOpenClips?` | `() => void` | Opens the caller's clips modal — [`EntryClipsDialog`](src/app/(protected)/modules/[slug]/clips-entry-clips-dialog.tsx) is the one to use. Without it the button is not drawn at all, since there would be nowhere to go. |
| `persons?` | `JournalPerson[]` | The entry's people (migration 0189), drawn as a **People** row in Misc Info with each one's [`PersonHeadshot`](#personheadshot). **Read by the caller, not fetched here** — same rule as `clipCount`. Omitted or empty draws no row. |
| `categoryHref?` / `tagHref?` | `(name: string) => string \| undefined` | Makes each category/tag clickable — both the header icon and the Misc Info chip link to whatever the caller returns (in the journal, a pre-filtered Entries list). Same arrangement as `previousHref`: the caller owns the URL. Return `undefined` for a name that can't be linked, and that one stays a plain label. Omit the prop and none of them are links. |
| `personHref?` | `(person: JournalPerson) => string \| undefined` | Makes each person chip under Misc Info → People a link. The journal passes `journalEntriesPersonHref(person.id)` — the Entries list filtered to `person = <id>` (by id, so a rename doesn't break it). Return `undefined` to leave one plain; omit the prop and none are links. |
| `photosSlot?` | `ReactNode` | Rendered between Content and Misc Info, inside a `no-print` wrapper. A **slot, not photo props** — the viewer stays free of any filesystem or archive types, and the caller supplies whatever card it likes. The journal entry screen passes its "Pictures of this date" card here. Omit it and the viewer is unchanged. |
| `onOpenExpenses?` | `() => void` | Adds a `$` button immediately right of the calendar icon — what was spent around this entry's date. **A callback, not an href**, unlike `calendarHref` beside it: the dialog opens *over* the entry rather than navigating to the Expense module, so the reader doesn't lose the entry they were reading to glance at a total. The caller runs the action and owns the dialog ([`DayExpensesDialog`](#dayexpensesdialog) is the one to use, via [journal-day-expenses.tsx](src/app/(protected)/modules/[slug]/journal-day-expenses.tsx)). Without it the button is not drawn, which is what a caller passes for a reader who has not been granted the Expense module. |
| `onOpenPersonAges?` | `() => void` | Adds a face button (slot `journal_entry_person_ages`) right after the `$` button — "Show interesting person info": every person's age on this entry's date. A callback for the same reason as `onOpenExpenses`; the caller owns the dialog ([journal-person-ages.tsx](src/app/(protected)/modules/[slug]/journal-person-ages.tsx)). Omit to hide the button. |
| `calendarHref?` | `string` | Adds a running-shoe icon immediately right of the date that links to the journal Calendar opened on this entry's date — the caller builds `?anchor=`/`?date=` so the grid lands on the right month with the day selected. Same arrangement as `previousHref`: the caller owns the URL. Omit to hide the icon. |
| `isBusy?` | `boolean` | Disables the actions while the caller works. |
| `className?` | `string` | |

```tsx
<JournalViewer
  entry={entry}
  onPrint={() => window.print()}
  onEdit={() => setEditing(true)}
  onClone={() => router.push(`/modules/journal/new-entry?clone=${entry.id}`)}
  onShowLocation={(location) => setMapView({ kind: "one", location })}
  onShowAllLocations={() => setMapView({ kind: "all" })}
  onToggleLock={(nextLocked) => handleToggleLock(nextLocked)}
  onDelete={handleDelete}
  previousHref={previousHref}
  previousDate={neighbors.previous?.date}
  nextHref={nextHref}
  nextDate={neighbors.next?.date}
  categoryIcons={categoryIcons}
  tagIcons={tagIcons}
  categoryHref={(name) => taxonomyFilterHref("category", name)}
  tagHref={(name) => taxonomyFilterHref("tag", name)}
  photosSlot={<JournalPhotosCard date={entry.date} />}
  isBusy={isPending}
/>
```

**Used by:** [/modules/journal/entries/[id]](<src/app/(protected)/modules/[slug]/journal-entry-full-viewer.tsx>).

**Notes:** blank fields are hidden, so an entry only shows what it recorded. Edit and Delete
are disabled while `entry.isLocked` because the `updateEntry`/`deleteEntry` use-cases reject
a locked entry. It stays free of any mapping dependency — the caller renders the map.

Each location row is prefixed with a **1-based `#n`** matching the numbered pins the caller's
multi-pin map draws, so the list and the map can be read against each other. The numbering is
list order — positional, not an id — so it's derived here rather than stored.

Carries the `print-sheet` class used by the `@media print` block in `globals.css`.

The date/time is the visually dominant element in the header (`text-xl`, a calendar icon
before the date and a clock icon before the time), with Previous/Next — when supplied —
in their own row above it, left-aligned, with the neighbour-date caption filling the
remaining width. When `calendarHref` is supplied, a running-shoe icon sits immediately
right of the date/time as the "Jump to calendar" control — it deep-links to the Calendar
section opened on that entry's date. Categories, Tags, and the `Entry #/created/updated`
line live inside a
`CollapsibleCard` titled "Misc Info", collapsed by default — secondary metadata the reader
doesn't need on first look, same rationale `CollapsibleCard` uses everywhere else.

**Category/tag icons sit at the right of the date/time row**, after a `flex-1` spacer, so
they read as a glance-level summary of what an entry is *about* without the names competing
with the date for attention (the names stay in Misc Info). Each is 24px with the
category/tag name as its `title` **and** its `alt`, so hovering names it and a screen reader
reads it — an icon-only row would otherwise be unlabelled. A name with no uploaded icon is
skipped rather than given a placeholder: a row of empty squares says less than a shorter
row. Because the header is `flex-wrap`, the icons drop to their own line on a narrow screen
instead of squeezing the date.

---

## EncryptionPrompt

The password form for an encrypted journal entry (migration 0131) — three jobs that are the
same handful of fields in different combinations, kept as one component so the wording and
the styling can't drift apart.

**Pure presentation.** It collects a password and raises it. It never decrypts, never calls
an action, and never keeps the password after the submit — the screen above owns that,
because that screen is also what decides how long an unlock lasts. In the journal, that is
[journal-entry-full-viewer.tsx](<src/app/(protected)/modules/[slug]/journal-entry-full-viewer.tsx>), which
holds the password in React state only and loses it on navigation.

- **Source:** [src/components/encryption-prompt.tsx](src/components/encryption-prompt.tsx)
- **Import:** `import { EncryptionPrompt } from "@/components/encryption-prompt";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `mode` | `"unlock" \| "encrypt" \| "confirm"` | `unlock` — one password field plus the hint. `encrypt` — password twice, an optional hint, and the no-recovery warning. `confirm` — one password field, for removing encryption. |
| `asModal?` | `boolean` | Renders as a `Modal` instead of an inline card — same fields, same validation. Encrypt and Remove encryption use it; the unlock prompt deliberately does not. `Modal`'s `isBusy` is wired through, so Escape / overlay / ✕ are suppressed mid-write. |
| `hint?` | `string` | The entry's stored hint, shown above the field in `unlock`. Blank renders nothing. |
| `error?` | `string` | Shown in place of the built-in validation message — a failed unlock, usually. |
| `isBusy?` | `boolean` | Disables the form while the caller's action is in flight. |
| `onSubmit` | `(password: string, hint: string) => void` | Raised with the typed password, and in `encrypt` the typed hint. |
| `onCancel?` | `() => void` | Omit to render without a Cancel button — which is what the inline unlock prompt does, since there is nothing to go back to. **Required in practice with `asModal`**, since a dialog must be closable. |
| `heading?` / `actionLabel?` | `string` | Override the heading and the confirm button's label. The New Entry screen's **Save entry encrypted** uses them ("Save this entry encrypted" / "Save encrypted"), because there the dialog finishes a *save* rather than encrypting something that already exists. The warning text and the confirm-password rule are unchanged. |
| `count?` | `number` | How many entries a **bulk** encrypt will seal, shown above the warning. In a batch the count is the number most worth checking before confirming, since nothing can open the result afterwards. Omit for the single-entry prompts — they say which entry they mean by being on its screen. Only the count is taken, not the rows: this component has no business knowing what a `JournalEntry` is. |
| `className?` | `string` | |

**Why the confirm field is client-side.** In `encrypt` mode the two passwords are compared
here rather than server-side, because a mistyped password seals the entry under something
the reader does not know and **there is no recovery from that** — no admin override, no
reset. Catching it before the submit is the only place it can be caught at all.

**The hint is stored in the clear**, which is what makes it readable before anything is
decrypted and also what makes it dangerous. The field says so beneath itself.

**The password fields say `autocomplete="new-password"`, not `"off"` — don't "fix" this.**
Chrome and Safari deliberately ignore `off` on password inputs (it was abused too widely),
so `off` still raises the "Save password?" bubble. `new-password` is the value they honour,
and it suppresses the save prompt *and* autofill. `data-1p-ignore`, `data-lpignore` and
`data-bwignore` cover 1Password, LastPass and Bitwarden, which ignore the standard
attribute. The hint field gets the same treatment: it isn't a password, but a browser
heuristic will offer it as the "username" to file alongside one.

**The attribute alone was not enough.** Two more pieces sit beside it, and neither is
redundant — each closes a trigger `autocomplete` doesn't reach:

1. **The password inputs are blanked in the DOM before `onSubmit` is raised**, via refs
   rather than state. Chrome fires the bubble on the *navigation that follows* a submit and
   reads the input's live value at that moment; every caller unmounts the prompt and calls
   `router.refresh()` in the same React batch, so a React-only clear lands too late. This
   is why the New Entry and single-entry Encrypt screens still prompted after the first
   fix while the bulk encrypt didn't — the bulk path doesn't navigate the same way.
2. **A decoy `autocomplete="username"` input**, empty, `readOnly` and `aria-hidden`. A lone
   password field reads to Chrome as a credential form; an empty username beside it does
   not. It must be *rendered* — `hidden` and `display:none` fields are skipped by the
   heuristic — so it is sized to nothing and taken out of the tab order and the a11y tree.

Letting a browser save this password would be **actively harmful**, not merely untidy.
Nothing in this app stores it, so a reader who lets Chrome remember it has moved their only
copy somewhere this app can neither read nor restore — and a cleared browser profile then
destroys the entry. This is the opposite of the app's **account** password fields (login,
register, Account, User Management), where the save prompt is correct and is deliberately
left switched on.

**Inline or dialog.** Both presentations share one component rather than being two call
sites of a field set, because the rule that matters — that a mistyped password is caught
*before* the submit — must not be able to drift between them. Which to use:

- **Dialog** (`asModal`) for Encrypt and Remove encryption: deliberate, interrupting
  decisions whose consequence can't be undone, where the rest of the entry shouldn't
  compete for attention. The Entries screen's **bulk** encrypt
  ([journal-entries-view.tsx](<src/app/(protected)/modules/[slug]/journal-entries-view.tsx>))
  uses the same dialog with a `count` and a "Encrypt N entries" heading, rather than a
  second password form — the confirm-password rule above is exactly the rule a batch
  needs most, and a fork would let the two drift.
- **Inline** for the unlock prompt: it renders where the entry's body would be, so it reads
  as the entry being shut rather than as the app asking a question.

**Compact:** inline, it is one column under `sm` with `max-lg:p-4` trimming the padding; as
a dialog it inherits `Modal`'s own compact behaviour. Either way it is never a floating
surface and never a `fixed` bar — nothing about an entry belongs on the floating layer, and
the bottom edge is already the shared nav's and the music player's.

---

## EntryEncryptionExplainer

The explanation of how per-entry journal encryption works (migration 0131), written once
and rendered in three places: the New Entry screen's chip, the entry viewer's chip, and
collapsed inside the encrypt dialog itself.

**It exists to stop three copies of the same prose drifting apart.** The account someone
gets must not depend on where they asked for it, and this is a feature whose details
(what is sealed, what isn't, that there is no recovery) have to stay exactly true.

- **Source:** [src/components/entry-encryption-explainer.tsx](src/components/entry-encryption-explainer.tsx)
- **Import:** `import { EntryEncryptionExplainer, ENTRY_ENCRYPTION_EXPLAINER_TITLE } from "@/components/entry-encryption-explainer";`
- **Client component:** no — it is prose, not a view of anything

**No props.** It carries no width, padding or background of its own, so it sits in whatever
the caller provides. `ENTRY_ENCRYPTION_EXPLAINER_TITLE` is exported alongside so all three
places use one heading.

| Where | How |
|---|---|
| New Entry screen | `Comments` chip beside **Save entry encrypted** |
| Entry viewer | `Comments` chip beside **Encrypt** |
| The encrypt dialog | a `<details>`, collapsed |

**Why the dialog uses `<details>` and not [`Comments`](#comments).** `Comments` opens its
own `Modal`, and the dialog already *is* one — both are `z-50` with no portal, and no
existing call site nests them. The disclosure is inline there instead; only the container
differs, never the words.

```tsx
<Comments
  title={ENTRY_ENCRYPTION_EXPLAINER_TITLE}
  content={<EntryEncryptionExplainer />}
  size="md"
/>
```

---

## PhotoFolderTree

**A lazy, any-depth tree over the photo archive — folders and JPEGs — whose file rows are
clickable.** The photo viewer's Browse panel. Dark-on-black, because its only home is the
viewer's opaque overlay.

- **Source:** [src/components/photo-folder-tree.tsx](src/components/photo-folder-tree.tsx)
- **Import:** `import { PhotoFolderTree, type FolderTreeListing } from "@/components/photo-folder-tree";`
- **Client component:** yes
- **Below 1024px:** no change of its own; the host decides whether it is a column or a cover.

Not [`TreeNav`](#treenav) (two levels, app navigation) and not
[`FolderBrowser`](#folderbrowser) (a modal that picks a folder one level at a time): this
shows files as well as folders, and clicking a file is the point. **Lazy** — a folder is
read through `onListFolder` only when opened, so the archive is never walked up front.

| Prop | Type | Notes |
|------|------|-------|
| `onListFolder` | `(relativePath) => Promise<FolderTreeListing>` | One level; `""` is the root. `FolderTreeListing` is `{ ok, folders?, photos?, error? }`. Stable reference. |
| `initialExpanded?` | `readonly string[]` | Folders open at mount, root-first — `ancestorFolders(path, true)` from `@/lib/journal-photos/browse`. Read once. |
| `selectedPath?` | `string` | The photo to highlight; scrolled into view once, when its folder first lands. |
| `onSelectPhoto` | `(folderPath, photoNames, photoName) => void` | Hands over the whole folder's names so the host can build its set without a second read. |
| `className?` | `string` | |

**Used by:** [`PhotoViewer`](#photoviewer) only.

---

## PhotoViewer

**THE photograph viewer.** One full-screen overlay: a big stage, a scrolling thumbnail
strip, a collapsible "Slide show" panel, the capture details, a **My Journal** link, a
**favourite heart**, an **add-to-album (+) menu** and an **EXIF** panel. Every
full-screen photograph in the app goes through this.

- **Source:** [src/components/photo-viewer.tsx](src/components/photo-viewer.tsx)
- **Import:** `import { PhotoViewer, type ViewerPhoto, type ViewerFolderOutcome, type ViewerPhotoDetails, type ViewerAlbum } from "@/components/photo-viewer";`
- **Client component:** yes

**It replaced `PhotoLightbox` and `PhotosViewer`, which are gone.** Those split the job by
*who owned the set* — one took a caller-assembled list, the other read a folder itself —
and then diverged on features: the folder one grew the strip, the heart and the Journal
link; the set one grew the play/pause control. A reader clicking a photograph got
whichever the call site happened to use, so on the home screen the picture click opened
the lesser overlay (no heart, no siblings) while a small folder glyph beside it opened the
good one. Merging them is what makes "enlarge this picture" and "browse this folder" the
same experience. If you are looking for either old name, this is the component.

### How it gets its photos — exactly one of two ways

A **discriminated props union**, so a caller cannot pass both or neither and still
typecheck. That is what keeps this from being a two-mode blob: every call site is one
shape or the other, and the branch inside is a single `useEffect`.

| Prop | Type | Notes |
|------|------|-------|
| `photos` | `ViewerPhoto[]` | **Set form.** The caller assembled the list. Mutually exclusive with `folderPath`. |
| `folderPath` | `string` | **Folder form.** The folder to browse, as a path from the photo root. |
| `onListFolder` | `(folderPath) => Promise<ViewerFolderOutcome>` | Folder form only, and required there. Reads the folder. **Must be a stable reference** — a module-scope server action or `useCallback`; the load effect depends on it, so an inline arrow would re-read in a loop. |
| `initialPhotoPath?` | `string` | Folder form only. Which photo to land on, matched against the listing **by path** — a photo deleted since the caller drew it falls back to the start of the folder rather than an empty stage. |
| `initialIndex?` | `number` | Set form. Which photo to open on. Read **once at mount** — see the `key` note below. |

### Shared props

| Prop | Type | Notes |
|------|------|-------|
| `photoUrl` | `(relativePath: string) => string` | Builds the URL for one photo's bytes. |
| `thumbUrl?` | `(relativePath: string) => string` | Builds the URL for one photo's strip thumbnail (`/api/journal/photos/thumb?path=…`). Falls back to `photoUrl`. Pass it wherever the thumbnail route exists. |
| `onClose` | `() => void` | Raised by Escape and the close button. **Not** by a backdrop click — the stage covers the screen, so there is no backdrop to hit. |
| `autoPlay?` | `boolean` | Open with the slide show already running, for a "Slideshow" button elsewhere on the page. Read **once at mount**. |
| `onPhotoDetails?` | `(relativePath) => Promise<ViewerPhotoDetails>` | The path and capture timestamp of the photo on the stage. **Lazy, one photo at a time** — see below. Omit to hide the details line. Stable reference. |
| `isFavorite?` | `(relativePath) => boolean` | Whether the photo on the stage is kept. A **predicate**, not a list. Wrap in `useCallback`. |
| `onToggleFavorite?` | `(relativePath) => Promise<boolean>` | Flips it. **Must not resolve until `isFavorite` would return the new answer.** Reject to report a failed write. |
| `albums?` | `ViewerAlbum[]` | The albums the `+` menu offers. **An empty array is meaningful** — the menu then offers only "Create a new album". |
| `albumIdsFor?` | `(relativePath) => number[] \| undefined` | Which albums hold this photo, for the ticks. `undefined` means "not looked up yet" and renders un-ticked rather than asserting absence. |
| `onAddToAlbum?` | `(albumId, relativePath) => Promise<void>` | Files it. **Must not resolve until `albumIdsFor` would return the new answer** — same contract as the heart. Reject to report a failed write. |
| `onCreateAlbum?` | `(name, relativePath) => Promise<{ ok: true, album } \| { ok: false, error }>` | Makes an album and files the photo into it. Optional *within* the album group: omit for a picker that cannot create. |
| `folderLabel?` | `string` | A friendlier folder name, shown above the file name. Falls back to the last segment of `folderPath`. |
| `onBrowseFolder?` | `(relativePath) => Promise<FolderTreeListing>` | Reads one level of the archive (`""` = root) for the **Browse** panel — pass `listArchiveFolderAction`. Omit to hide the `Browse` pill. Picking a photo in the tree makes **its folder** the viewer's set until the viewer closes, whichever form it was opened in; culling verdicts are dropped. Stable reference. |
| `className?` | `string` | |

### Browse and zoom

- **Browse** — a text pill in the header (no icon slot, like `EXIF`). Opens
  [`PhotoFolderTree`](#photofoldertree) as a 288px column left of the stage on desktop;
  below 1024px it **covers** the stage and closes itself when a photo is picked. It opens
  expanded to the folder of the photo on the stage. Escape closes the panel before the viewer.
- **Zoom** — `−` / level / `+` at the stage's bottom-right; the level button resets to fit.
  Keys `+`/`=`, `-`, `0`; Ctrl+wheel (and trackpad pinch); double-click toggles. Range
  100–800% (`@/lib/journal-photos/zoom`). Drag pans while zoomed, clamped so no black
  stage shows beside the picture. **Zoom belongs to one photo** — it is stored with the
  path, so arrowing on resets to fit with no effect. The transform is on a wrapper, not
  the `<img>`: the slideshow's entry animations run on the image with `fill-mode: both`
  and would override it.

`ViewerPhoto` is `{ name, relativePath, caption?, subcaption?, note? }`. `caption` exists because
the favourites screen captions with the **note** the reader wrote — that is what they said
about the picture, and `IMG_20190609_143501.jpg` is not; it falls back to `name`.

`note` is for text too long for the one-line caption: a non-empty note adds a **Note**
pill beside `EXIF` (no icon slot, same reason) that opens it in a dialog, whitespace
kept. It follows the photo on the stage and closes itself on a photo with no note.
Omit it (or pass `""`) and nothing is drawn. Call site: Picture Gallery → Exhibitions'
walk-through ([gallery-exhibitions-view.tsx](src/app/(protected)/modules/[slug]/gallery-exhibitions-view.tsx)).

```tsx
// Folder form — browsing, with details, the heart and the Journal link.
{isViewerOpen && (
  <PhotoViewer
    folderPath={folderPath}
    initialPhotoPath={pick.relativePath}
    folderLabel={pick.folderName}
    onListFolder={listAllPhotosInFolderAction}
    photoUrl={photoUrl}
    onPhotoDetails={readPhotoDetailsAction}
    isFavorite={isPhotoFavorited}
    onToggleFavorite={toggleFavoriteByPath}
    onClose={() => setIsViewerOpen(false)}
  />
)}

// Set form — the caller already has the photos.
{openIndex >= 0 && (
  <PhotoViewer
    key={openIndex}
    photos={favorites.map((f) => ({ name: fileNameOf(f.relativePath), relativePath: f.relativePath, caption: f.note }))}
    initialIndex={openIndex}
    autoPlay={openPlaying}
    photoUrl={photoUrl}
    onPhotoDetails={readPhotoDetailsAction}
    onClose={closeViewer}
  />
)}
```

**Used by:** the Picture Gallery module's Random Photo card
([gallery-random-photo-widget.tsx](src/app/(protected)/modules/[slug]/gallery-random-photo-widget.tsx))
— where the picture click *and* the folder glyph now open the same viewer; its
Favorite photos section
([gallery-fav-photos-list.tsx](src/app/(protected)/modules/[slug]/gallery-fav-photos-list.tsx)), set form with
`autoPlay` for its Slideshow button; its Magic List section
([gallery-magic-view.tsx](src/app/(protected)/modules/[slug]/gallery-magic-view.tsx)), set form
over a drawn result — its "Slide show (with options)" button is `autoPlay` plus this
component's own options panel, which is why that screen builds no slideshow UI of its
own; [PhotoOfTheDay](#photooftheday--photoofthedaybutton),
set form over folders it has already scanned; and the home screen's Control Center
"From the archive" photo
([home-system-blocks.tsx](src/app/(protected)/home-system-blocks.tsx)), folder form with
Browse and the heart, set form for a photo loose at the archive root; and Picture
Gallery → Picture Browser
([gallery-picture-browser-view.tsx](src/app/(protected)/modules/[slug]/gallery-picture-browser-view.tsx)),
set form over the browser-drawable pictures in the list as filtered and sorted, opened by
double-click (tap when narrow). No heart, details or Browse there: its starting folder can
sit outside the photo archive, so archive-relative actions would get the wrong path.

**It owns its index and play state.** That is the difference between a viewer and a
controlled overlay, and it is why the callers that used to hold a `lightboxIndex` no
longer do. `initialIndex` and `autoPlay` set the *opening* state only. **Consequence:
`key` your call site on the opening index** (`key={openIndex}`) when a caller can open on
different photos from the same mounted position — otherwise the second click reopens on
the first photo, because `initialIndex` is read once.

**It owns no open/closed state** — guard it with `{isOpen && <PhotoViewer …>}` like every
other overlay here. Load-bearing rather than stylistic: in folder form it reads the folder
on mount, so a permanently mounted instance would list the folder on every render of the
host.

### The capture details, and why they are lazy

The line under the stage shows the **relative path** and the **capture date-time**, read
through `onPhotoDetails` → `readPhotoDetailsAction` → `readPhotoDetails`
([photo-details.ts](src/lib/journal-photos/photo-details.ts)).

**One photo at a time, and that is the performance design, not an accident.** Reading EXIF
means opening a file over SMB. `listAllPhotosInFolder` is deliberately built to open *zero*
files, and doing a header read per photo up front would put 1,187 SMB reads behind a
folder listing and stall the viewer for minutes — while doing it for the one picture
someone is actually looking at is invisible. Results are **cached by path** inside the
viewer, so arrowing back and forth re-reads nothing.

**Three states a reader can distinguish:** `Reading…`, a timestamp, or **`Not available`**.
The timestamp carries **where it came from** — "from the camera" (EXIF), "from the file
name", or "from the folder name" — because those are different claims and presenting an
inferred date in the same words as an EXIF one would dress a guess up as a fact.

**No timezone is shown, and no conversion happens.** An EXIF timestamp is local wall-clock
time at the shutter with no offset recorded, so there is nothing to convert *from*. Passing
it through `Date` would reinterpret it as UTC and shift an evening photo onto the next day.
`readExifDateTime` returns the date and time as separate strings for the same reason.

The **relative** path is shown, not an absolute one: the archive root is server-side
configuration, and putting the NAS host in the DOM would leak infrastructure for no reader
benefit. `break-all` rather than `truncate`, because a path is the one thing here worth
reading in full and its interesting end is what a truncation would cut.

### The favourite heart

Backed by [`@/lib/fav-photos`](src/lib/fav-photos/) — the same rows the home card and
`/favorite-photos` read. **Both props or neither:** the heart isn't rendered unless
`isFavorite` and `onToggleFavorite` are both given, so a caller with no notion of
favourites gets a viewer without the control rather than a dead one. A predicate rather
than a `Set<string>` because the viewer walks hundreds of photos and the caller already
holds the list it read for its own screen.

**The heart is optimistic, hence the contract on `onToggleFavorite`.** A write is a
NAS-backed SQLite round trip and the caller re-reads its list after it — a visible delay,
and a reader here is arrowing through a folder fast. So the viewer flips a local override
the instant the heart is clicked, then **drops that override when the promise resolves**
and hands the glyph back to `isFavorite`. So: **don't resolve until `isFavorite` would
return the new answer** (await your own re-read), or the glyph flicks back for a render.
**Reject** to report a failed write — the viewer restores the previous glyph, silently,
because this header has nowhere to print a message and a heart springing back already
reads as "that didn't take". The override is dropped on resolve rather than kept, so it
can't go stale against a change made on another screen; it deliberately survives moving
between photos, since starring and immediately arrowing on is the flow it exists for.

**`F` toggles it**, alongside Escape and the arrows on the same document-level handler.
Modifier-free only — `Ctrl`/`Cmd+F` is the browser's find — and inert when the favourite
props are absent. The shortcut is as much the point as the button: reaching for the header
means leaving the arrow keys, which is the interruption it avoids.

**Starring does not pause the slide show**, unlike the arrows (which do, on purpose). A
reader who stars mid-run is saying "this one" *about* what the timer is showing them, so
stopping the show would make the gesture cost them the thing they were enjoying.

Filled vs outline `heart` carries the state (both in `ALWAYS_CLASSIC`, so they stay
hand-drawn under any icon style), with `aria-pressed` so a screen reader hears one toggle
in two states rather than two buttons. **No icon slot** — a state glyph on a toggle, not a
mark for a *place*. The fill is `text-brass`, not the home card's `text-brass-dark`, which
is too near black to read on this stage.

### The add-to-album (+) menu

Backed by [`@/lib/albums`](src/lib/albums/). **`albums`, `albumIdsFor` and
`onAddToAlbum` are all three or none** — the button is not rendered unless every one is
given, so a caller with no notion of albums gets a viewer without the control rather
than a dead one. `onCreateAlbum` is separately optional: omitting only that gives a
picker that can file into existing albums but not make new ones.

**An empty `albums` array is not the same as omitting the props.** It means "this reader
has no albums yet", and the menu then shows only *Create a new album…* — which is how a
first album gets made from the picture that prompted it, rather than from an empty
screen elsewhere.

**The ticks are optimistic on the same contract as the heart.** The menu flips a local
override the moment a row is clicked and **drops it when the promise resolves**, handing
the answer back to `albumIdsFor` — so *don't resolve until `albumIdsFor` would return the
new answer* (await your own re-read), or the tick flicks off for a render. Unlike the
heart, this menu has somewhere to print a failure, so a rejection shows a message in the
menu instead of silently reverting.

**The menu belongs to one photograph.** Its open state is stored as *which path it was
opened for*, not as a boolean, so arrowing to the next picture closes it as a matter of
rendering rather than via a reset effect. Filing one picture into two albums is ordinary,
so it **stays open after a successful add**; an already-filed album stays visible as a
ticked, disabled row, which is what lets the menu also answer "which albums is this in".

**"Create a new album…" creates inline** rather than linking to the Albums section. A
reader browsing a folder who wants a new album wants it *for the picture in front of
them*, and navigating away would cost them both their place in the folder and the
photograph that prompted it. A duplicate name comes back as `{ ok: false, error }` and is
shown under the field with the text preserved for editing.

No icon slot — `plus` is a row action on a toolbar, not a mark for a *place*, so it stays
hand-drawn beside the heart. The dropdown renders **inside the viewer's own portal**,
which already owns `z-50`, so it never competes with the app shell or a `Modal`.

**The header is `relative z-10` so the menu is not clipped by the picture.** Header and
stage are siblings in one flex column, and the stage is `relative` — so it made a
stacking context that, coming later in DOM order, painted over the header and cut the
dropdown off at the picture frame. The ordering is local to this portal; the stage keeps
its `relative`, which its prev/next buttons need. The list caps at `max-h-[50dvh]` rather
than a fixed height, so it cannot run off the bottom of a landscape phone.

The wiring for all four props lives in one hook,
[`useAlbumFiling`](src/app/(protected)/modules/[slug]/use-album-filing.ts) — it is in
`app/` rather than `components/` because it calls this module's server actions, which
`src/components/` may not import. Spread it: `<PhotoViewer {...useAlbumFiling()} … />`.

### The My Journal link

Links to the journal's calendar for the day the photo was taken —
`/modules/journal/calendar?scope=month&anchor=<date>&date=<date>`, landing on that month
with that day selected.

**EXIF first when the details have arrived**, then
[`photoJournalDate`](src/lib/journal-photos/viewer-date.ts)'s name-based guess (file name,
then folder name). Deliberately the same precedence `readPhotoDetails` follows, so the
link and the details line can never claim two different days for one picture. When no date
can be established **the link is simply not rendered** — opening the journal on a guessed
day is worse than offering nothing.

Navigates in the **same tab**: the destination is somewhere to read rather than glance at,
and Ctrl/middle-click still gives a second tab. Known cost — the viewer holds no URL
state, so Back returns to the page behind it, not to this photo.

**It prefetches on hover, and that is not decoration.** `<Link>`'s built-in prefetch never
fires here: Next triggers it when a link crosses into the viewport, and this one is inside
a portal that mounts *already on screen*, so there is no crossing to observe. The click
therefore started its RSC fetch cold and took seconds to paint. The fix is a manual
`router.prefetch` on `onMouseEnter` / `onFocus` / `onTouchStart` — hover rather than mount,
because the date changes with every photo and eager prefetching would fire a request for
each picture the reader arrows past. Next dedupes, so a wobbling cursor costs nothing.
**Don't replace this with `prefetch={true}`.** Any future overlay with a link out has the
same blind spot and wants the same treatment.

### The header, the strip, and the slide show

Four controls in one row, all in the `bg-white/10` pill family: **heart**, **My Journal**,
the `n / total` counter, **close**. Plain `<button>`/`<Link>` rather than
[`Button`](#button) — this header is opaque black, where `Button`'s `secondary` variant is
paper-on-paper with a `--line` shadow and reads as a pale slab. The header carries its
**own opaque background** because the app's `z-40` bar sits exactly here and at anything
less its nav links read straight through.

**The thumbnail strip is two each side, and the rest folded into `+n`.** The strip shows
the current photo and two on each side; every other run collapses into one **`+n` tile**
([`buildStripTiles`](src/lib/journal-photos/strip-window.ts)). Clicking a tile reveals the
10 photos of that run nearest the current one, and the tile's count shrinks. Revealed
photos stay shown, by path, for the life of the viewer. A set of five or fewer shows every
photo. A single row, not a wrapping grid: the strip's job is "where am I", which a line
preserves and a block of rows loses.

**Loading order: main photo first, then the strip, then the neighbours.**
- **Thumbnails** come from `thumbUrl`: the `/api/journal/photos/thumb` route, a few KB
  each ([`readPhotoThumbnail`](src/lib/journal-photos/thumbnail.ts): the EXIF preview,
  else the original shrunk by sharp, else the original as-is when sharp is missing).
- **The main photo goes first.** Nothing in the strip starts downloading until it has
  loaded (`fetchPriority="high"` on it, `"low"` on the strip).
- **The strip fills nearest first**, at most `THUMBNAIL_CONCURRENCY` (3) at a time, so
  the browser's six connections always have room for a click. The queue is derived in
  render (`startableThumbs`), not an effect.
- **Busy signal:** each slot shows a small spinner until its image lands, and the stage
  keeps its own "Loading the photograph…".
- **Neighbours last.** On desktop only, once the stage and the strip are idle, the
  full-size next and previous photos are preloaded so an arrow press is instant. A phone
  skips this to save mobile data.
- **Without `thumbUrl`** the strip falls back to `photoUrl`, i.e. full-size originals,
  as before.

**The slide show.** Interval and transition are chosen in a `CollapsibleCard`, collapsed by
default. Options are **not persisted** — a freshly opened viewer starts from
`DEFAULT_SLIDESHOW_OPTIONS`, so tonight's show never inherits last month's pace. One
`setTimeout` **keyed on the index**, not a repeating interval, so every photo — including
one arrived at by hand — gets a full interval and no long-lived schedule drifts out of step
with the screen. The last photo **ends** the run rather than wrapping. Starting from the
last photo restarts from the top, since the reader plainly meant "play the set". Both
manual steps (arrows and keys) stop the show; only the heart doesn't. The panel is only
rendered for a set of more than one — a slide show over a single photo would be a control
that exists to say no.

Transitions are entry animations on a remounted `<img>` (`animate-photo-fade` /
`animate-photo-slide` in [globals.css](src/app/globals.css)), **not** two stacked images
cross-fading: these are multi-megabyte NAS reads, and holding the outgoing one mounted
would double what is in flight. Against the opaque black stage a fade-in reads as a
cross-fade anyway. Both collapse to a short fade under `prefers-reduced-motion`.

**Narrow screens:** thumbnails shrink from 16px to 12px squares via `max-lg:`, the strip
keeps scrolling horizontally, and the `n / total` counter hides — the strip already says
the same thing, and the heart and Journal link outrank it. The heart stays visible at every
width. The stage carries `min-h-0` so it — not the strip — is what gives way on a short
screen.

**Keys are bound on the document**, not a focused element: the viewer is opened by clicking
something elsewhere, so there is no reliable focus target and the arrows must work without
clicking the stage first. Only Escape / ← / → / F are `preventDefault`ed, so other
shortcuts still work. Body scroll is locked while it's up — on a phone a swipe would
otherwise move the page behind the photo.

Uses a plain `<img>`, not `next/image`: the bytes come from a session-gated route over a
NAS share, which `next/image` can't optimize anyway. The image is `object-contain`, so a
portrait shot and a panorama both fit uncropped. Close and prev/next are 40–48px circles
rather than small glyphs, because on a phone they are the only way out. Portalled into
`document.body` — `fixed inset-0 z-50` is only as good as its stacking context, and
rendered inside a card this came out *behind* the app's own `z-40` bar. Carries `no-print`:
a printed page is the page, not a screen overlay.

**It fetches nothing itself.** `onListFolder`, `onPhotoDetails`, `isFavorite` and
`onToggleFavorite` are all injected, which is what keeps the file free of any filesystem,
archive or server-action type. `ViewerFolderOutcome` and `ViewerPhotoDetails` are declared
in the component rather than imported from the actions, so `src/components/` keeps no
dependency on `src/app/`; the actions' result types are structurally identical.

**The EXIF panel rides on `onPhotoDetails`, not on a prop of its own.** `exifTags` and
`gps` arrive as fields on `ViewerPhotoDetails.details`, filled from the *same* partial
header read that produced the timestamp — so the panel costs no second trip to the NAS.
A dedicated `exifData` prop was the other option and was rejected: the viewer walks whole
folders, so it would have forced every caller to read EXIF for every photo *before*
opening the viewer, which for a 1,187-photo folder is exactly the stall the lazy channel
exists to avoid. The **EXIF** pill is hidden when the photograph carries no tags (a scan,
a screenshot, an editor's re-save) rather than opening three empty tabs.

---

## PhotoExifDialog

**One photograph's EXIF data**, as three tabs: **Common** (the camera and the shot),
**GPS** (the position block, with a **Map** button) and **Misc** (everything else,
scrolling). Opened by [`PhotoViewer`](#photoviewer)'s **EXIF** pill.

- **Source:** [src/components/photo-exif-dialog.tsx](src/components/photo-exif-dialog.tsx)
- **Import:** `import { PhotoExifDialog } from "@/components/photo-exif-dialog";`
- **Client component:** yes

| Prop | Type | Notes |
| --- | --- | --- |
| `tags` | `ExifTag[]` | Every tag, in any order — the dialog groups them by `tag.group`. Already **named and formatted** by `src/lib/journal-photos/exif-tags.ts`; deciding that a rational is a shutter fraction is EXIF knowledge, so it does not happen here. |
| `photoLabel` | `string` | The caption or file name, as the sub-heading. |
| `gps?` | `ExifGpsFix` | Decimal degrees. Drives the **Map** button *only* — the GPS table shows the stored values verbatim. |
| `onClose` | `() => void` | The caller stops rendering it. |

**All three tabs always render, even empty.** A strip whose tabs appeared and vanished as
the reader arrowed between photographs would move the one they were aiming at, and "this
photo has no GPS" is itself an answer. Each label carries a count, because *Misc* on a
phone photograph (120 rows) and *Misc* on a scan (2) are very different offers.

**The GPS tab shows what the file holds, not what the map uses.** Degrees, minutes,
seconds and a hemisphere letter, exactly as written — so a reader comparing this against
another tool sees the same numbers. The decimal pair is derived beside it for the pin, and
deliberately not substituted into the table. A GPS block with tags but *no usable fix* is
common (a phone with location off still writes a version tag) and says so in words rather
than leaving the reader to wonder where the Map button went.

---

## PhotoMapDialog

**Where a photograph was taken**, as a modal map with one pin, plus the coordinates as
text for copying elsewhere. Opened from [`PhotoExifDialog`](#photoexifdialog)'s GPS tab,
and stacked *over* it so closing the map returns to the tab.

- **Source:** [src/components/photo-map-dialog.tsx](src/components/photo-map-dialog.tsx)
- **Import:** `import { PhotoMapDialog } from "@/components/photo-map-dialog";`
- **Client component:** yes

| Prop | Type | Notes |
| --- | --- | --- |
| `latitude` / `longitude` | `number` | Decimal degrees. |
| `photoLabel` | `string` | The caption or file name, as the sub-heading. |
| `altitude?` | `number` | Metres; shown rounded when present. |
| `onClose` | `() => void` | The caller stops rendering it. |

**It takes a position, not a photo** — the GPS tab is the only thing that knows whether a
photograph has coordinates, so this never renders an "unknown location" state. No `onPick`
is passed to the map, which is what makes it read-only: a click here must not look like it
moved anything, because the position came out of the photograph's own header.

---

## LocationMap

**THE map.** One pin or a numbered set, read-only or pickable, on OpenStreetMap tiles with
the app's brass pin. Used by the Journal's location field, entry screen and Locations
overview, and by [`PhotoMapDialog`](#photomapdialog).

- **Source:** [src/components/location-map.tsx](src/components/location-map.tsx)
- **Import:** `import { LazyLocationMap } from "@/components/lazy-location-map";` — the client-only
  `dynamic()` wrapper every screen used to repeat (Leaflet touches `window` at import).
  `LazyLocationMapTall` is the same map with an h-80 loading placeholder, for the photo map
  dialog. Don't write a fresh `dynamic(() => import("@/components/location-map"))`.
- **Client component:** yes

| Prop | Type | Notes |
| --- | --- | --- |
| `marker` | `LatLng \| null` | The single pin. |
| `markers?` | `readonly NumberedLatLng[]` | Several pins, each labelled with its number; the map fits its view to all of them. **Takes precedence** over `marker`/`center` when non-empty. Each entry may carry an optional `iconUrl` — a same-origin image drawn in the pin's face instead of the number, used by the Journal for a place's location-category icon. Omit it and the pin is the plain numbered one. Each entry may also carry `label`, `address` and `chips`, which make the pin **clickable** — see *Pin popups* below. |
| `center` | `LatLng \| null` | Recenters when a search result or external change comes in. |
| `onPick?` | `(latitude, longitude) => void` | **Omit for a read-only map.** Its presence is what makes the map pickable. |
| `heightClassName?` | `string` | Tailwind height for the box. Default `h-64`; taller reads better with many pins. |

**Pin popups.** A numbered pin opens a popup on click when it carries any of `label`
(the place's name — `""` renders as *(unnamed)*), `address`, or a non-empty `chips`
list. The popup prints number, name, address, coordinates and the chips, in the order
the lists beside these maps use. A pin carrying none of the three stays inert, so the
single-pin callers and any unmigrated numbered caller behave exactly as before. The
popup body is the component's own — callers pass data, not a `ReactNode`, which keeps
the styling in one place. Leaflet's popup chrome ships hardcoded white and is restated
in theme tokens in [src/app/globals.css](src/app/globals.css), next to the z-index cap.

**Import it lazily, always.** Every call site uses `next/dynamic` with `ssr: false`,
because Leaflet touches `window` at module scope and is heavy enough not to want in a
first load. That is a rule about this component, not a preference of its callers.

**Two hard-won details live in here, which is why there is only one of it.** The pin is a
`divIcon` holding inline SVG, working around Leaflet's default PNG markers whose image
paths break under bundlers; and the wrapper is `isolate`, which stops Leaflet's own
z-index scale (panes at 200–700, controls at 1000) painting *through* the app's modals —
belt and braces with the cap in [src/app/globals.css](src/app/globals.css). It was
`JournalLocationMap` in the Journal until the photo viewer needed the same thing; nothing
about it was Journal-specific, so it moved and lost the prefix rather than being copied.

---

## LocationPickerField

**A single-point location picker.** Search a place or click a `LocationMap`, then name
the point. The value is controlled: the parent owns it.

- **Source:** [src/components/location-picker-field.tsx](src/components/location-picker-field.tsx)
- **Client component:** yes
- **Used by:** Admin → Locations (the location editor), the Journal's multi-location
  picker, Journal Preferences, and the Journal's bulk-edit and bulk-overwrite dialogs.

| Prop | Type | Notes |
| --- | --- | --- |
| `value` / `onChange` | `PickedLocation \| null` | Latitude, longitude, name, and an optional street address. |
| `searchPlaces` | `(query) => Promise<PlaceSearchResult>` | **Required.** The screen's own place-search action. |
| `reverseGeocode` | `(lat, lng) => Promise<PlaceLookupResult>` | **Required.** The screen's own reverse lookup, for a click on the map. |
| `showName?` | `boolean` | The "Name for …" box. Default `true`. |
| `showAddress?` | `boolean` | The editable street-address box. Default `false`. |
| `mapHeightClassName?` | `string` | Passed through to `LocationMap`. |
| `searchAction?` | `ReactNode` | A slot right of Search, e.g. a `Comments` mark. |

**It imports no server actions, and the two action props are required, on purpose.**
Who may search differs by screen: Administration passes its `requireAdmin` actions, and
every Journal screen passes the Journal's `requireModuleAccess` ones. This component
used to live in `admin/locations/` and call the admin actions itself. The Journal's
bulk-edit dialogs, which are open to any Journal user, borrowed it and told a non-admin
"Administrators only." when they searched. A default would let the next caller inherit
the wrong one in silence.

The Account screen's weather picker (`account/location-field.tsx`) is deliberately not
this. It needs a place name and coordinates, not a map.

---

## SavedLocationRow

**One saved place from the location library**, drawn either as a dense row (`list`) or a
roomier card (`card`). Same fields either way — name, description, address, coordinates,
category and tag chips — so the two shapes are one component rather than two that drift.

The shape is a **prop, not a breakpoint**: the screens using it disagree on purpose. The
Map's legend is a narrow rail beside a tall map; the Manager's list is the full width.
Neither is "the compact one".

**Each field is marked by its own treatment**, identically in both shapes, so a place reads
the same whichever view is on:

| Field | Treatment |
|---|---|
| `#n` | A **circle** badge in `bg-brass-soft` — a fixed `size-6` box with the digits centred, so a two-digit number doesn't stretch it into a pill |
| Coordinates | A **rounded-square** badge in the same token — deliberately a different shape from the circle above, so the two marks never read as the same kind of thing |
| `description` | Smaller and *italic* — the reader's own words, set apart from the factual address |
| `address` | Underlined (`decoration-line underline-offset-2`), reading as the postal address rather than as more muted prose |

- **Source:** [src/components/saved-location-row.tsx](src/components/saved-location-row.tsx)
- **Import:** `import { SavedLocationRow } from "@/components/saved-location-row";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `place` | `SavedLocation` | Deliberately the narrow type, not `SavedLocationWithUsage` — nothing here reads a usage count, and asking for the wider one would turn away a caller that only has a plain place. `WithUsage` extends it, so both pass. |
| `shape?` | `"list" \| "card"` | Default `"list"`. In `card`, the address wraps instead of truncating and the name takes `font-display`. |
| `number?` | `number` | The `#n` badge tying the row to its numbered map pin. **Omit on a screen with no map** — a number pointing at nothing is noise. |
| `actions?` | `ReactNode` | Controls acting on this place. A node, not `onEdit`/`onDelete`, so the component never learns verbs it doesn't perform — the Manager passes two icon buttons, the Map passes nothing. |
| `onClick?` | `() => void` | Makes the whole row a `<button>`, for a picker. **Not combinable with `actions`** — a button inside a button is invalid HTML and ambiguous to a keyboard. |
| `className?` | `string` | |

**The caller owns the grid.** `card` shape expects `.card-grid` on the `<ul>`; `list`
expects `flex flex-col`. The component draws one place and nothing about the collection:

```tsx
<ul className={view === "card" ? "card-grid gap-4" : "flex flex-col gap-1"}>
  {places.map((place, index) => (
    <li key={place.id}>
      <SavedLocationRow place={place} shape={view} number={index + 1} />
    </li>
  ))}
</ul>
```

**Used by:** Admin → Locations → Location Manager, in both shapes and in every map mode
[manager/view.tsx](src/app/(protected)/admin/locations/manager/view.tsx) — as the full-width
list under a Compact map, and as the rail beside a Tall one (the shape the retired Location
Map screen had).

**Not** used by the journal entry form's location picker, which keeps its own row on
purpose: each of its rows is a *pick* button, a different job, and stretching this
component to cover it would grow props nothing else wants.

---

## LocationFilterChips

**The Categories + Tags filter block** that sits above every list of saved places. Draws
one **group box** (`.panel-inset` over `bg-paper`) holding two labelled sections of
[`FilterTile`](#filtertile)s, and owns the add-if-missing / drop-if-present toggle, which
three screens had each written for themselves.

One box rather than two loose strips: both lists ask the same question — *narrow this to
places marked X* — so they read as one control surface the results flow out of. The tiles
are square rather than pills so an uploaded taxonomy icon has room to be recognised.

Draws nothing at all when both option lists are empty, so callers don't guard it.

- **Source:** [src/components/location-filter-chips.tsx](src/components/location-filter-chips.tsx)
- **Import:** `import { LocationFilterChips } from "@/components/location-filter-chips";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `categoryOptions` / `tagOptions` | `string[]` | Every name that can be filtered on, in display order. |
| `activeCategories` / `activeTags` | `string[]` | The current selection. Controlled — the caller owns the state. |
| `onCategoriesChange` / `onTagsChange` | `(next: string[]) => void` | Raised with the **full next array**, not the one name that changed, so a caller can hand it straight to `setState`. |
| `categoryIcons?` / `tagIcons?` | `Record<string, string>` | Name → icon URL, optional and independent per list. The admin screens pass the uploaded taxonomy icons; the journal picker passes neither. A name with no entry draws its **monogram** instead, so every tile stays the same size and the grid stays even. |
| `className?` | `string` | |

```tsx
<LocationFilterChips
  categoryOptions={categoryOptions}
  tagOptions={tagOptions}
  categoryIcons={categoryIcons}
  tagIcons={tagIcons}
  activeCategories={activeCategories}
  activeTags={activeTags}
  onCategoriesChange={setActiveCategories}
  onTagsChange={setActiveTags}
/>
```

**Used by:** Journal → Saved Locations
[journal-saved-locations-view.tsx](src/app/(protected)/modules/[slug]/journal-saved-locations-view.tsx);
Admin → Locations → Location Manager
[manager/view.tsx](src/app/(protected)/admin/locations/manager/view.tsx); the journal entry
form's location picker
[journal-location-library-picker.tsx](src/app/(protected)/modules/[slug]/journal-location-library-picker.tsx).

`FilterChip` is **not** used here any more, and is deliberately still alive: it remains the
right shape for its two other jobs in the Location Manager — the Venn diagram's chips and
the per-location category/tag editor, where a grid of squares inside a form row would be
far too heavy. It stays in
[admin/locations/filter-chip.tsx](src/app/(protected)/admin/locations/filter-chip.tsx)
alongside `formatCoords`.

---

## FilterTile

**One category or tag, as a square toggleable tile.** The unit
[`LocationFilterChips`](#locationfilterchips) is built from: a fixed 40px square holding the
uploaded taxonomy icon, with the full name beneath it.

- **Source:** [src/components/filter-tile.tsx](src/components/filter-tile.tsx)
- **Import:** `import { FilterTile } from "@/components/filter-tile";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `label` | `string` | The name. Also the accessible name and the `title`. |
| `iconUrl?` | `string` | The uploaded taxonomy icon, when this name has one. Omitted → monogram, see below. |
| `isActive` | `boolean` | Whether this name is currently part of the filter. Emitted as `aria-pressed`. |
| `onToggle` | `() => void` | Raised on click; the caller owns the selection. |
| `kind` | `"category" \| "tag"` | **Required.** The tile is the large (`lg`) size of [`TaxonomyChip`](#taxonomychip): under a module's non-Classic Tags & Categories style it is restyled (a full-width chip, or Icon-first's icon-over-label tile). Classic keeps this tile. Admin → Locations has no module marker, so it always draws Classic. |
| `className?` | `string` | Merged last, so it wins. |

**A name with no uploaded icon draws its monogram** — the first character, upper-cased, in
the accent colour — rather than falling back to a pill. The square is a fixed size either
way, so a list where only some names have uploads still renders an even grid. The initial
is taken with `Array.from`, not `label[0]`, because a name may begin with an emoji or an
astral character that string indexing would cut in half.

**It takes `Button`'s switch mechanic, not a card's lift.** The whole square is one
clickable target, which is exactly the test in [design.md](design.md) → *The signature* — so
it carries `.shortcut-tile` and borrows the same hard offset My Shortcuts' tiles do. Don't
read this as licence for a card that merely contains a link.

**Why not `FilterChip`?** The chip is still correct for its two other jobs in the Location
Manager (the Venn diagram's chips, the per-location category/tag editor), where a grid of
squares inside a form row would be far too heavy. Two shapes for two jobs, deliberately.

**Used by:** [`LocationFilterChips`](#locationfilterchips) — and so, through it, Journal →
Saved Locations, Admin → Locations → Location Manager, and the journal entry form's
location picker.

---

## LocationVenn

**Saved places as a Venn diagram.** Two or three overlapping circles, with each place's
*name* sitting in the region its tags (or categories) put it in. The third shape of the
Location Manager's View switch, beside List and Card — the same rows re-cut by what they
have in common.

Only the name is drawn, deliberately: a region is a small hole in a fixed picture, and an
address or a chip row would not fit one. A region past six names folds the rest into a
`+N more` that opens the full list as a modal, so nothing is hidden.

Pure presentation — it is handed a layout and renders it. The set math lives in
[`lib/sys-locations/venn-regions`](src/lib/sys-locations/venn-regions.ts); build one with
`buildVennLayout(places, names, kind)`.

- **Source:** [src/components/location-venn.tsx](src/components/location-venn.tsx)
- **Import:** `import { LocationVenn } from "@/components/location-venn";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `layout` | `VennLayout<P>` | The regions to draw, from `buildVennLayout`. Fewer than two names renders a "pick at least two" prompt rather than a lone circle. |
| `onSelect?` | `(place: P) => void` | Raised with the place whose name was clicked. Omit it and the names render as plain text. Generic, so a caller holding `SavedLocationWithUsage` gets that row back rather than the base type. |
| `className?` | `string` | |

```tsx
const layout = buildVennLayout(shown, activeVennNames, "tag");
<LocationVenn layout={layout} onSelect={setEditing} />
```

**Compact forks to labelled groups** (`useIsCompact()`, not a `max-lg:` variant): three
overlapping discs with readable names inside cannot fit a 390px phone at any font size,
which is design.md's test for a genuine fork. The regions are identical either way — only
their arrangement differs.

**Three sets is a hard ceiling** (`MAX_VENN_SETS`), and `buildVennLayout` throws above it
rather than silently dropping one. Four sets cannot be drawn with circles at all.

The circles take their colours from `--brass` mixed toward `--ink` and `--paper-raised`,
never literal hues, so all three stay on-theme across the eight built-in themes
(design.md → the token system). They are **not** area-proportional: the circles are
containers for names, so sizing a region by its count would shrink the very lens whose
names most need the room.

**Used by:** Admin → Locations → Location Manager
[manager/view.tsx](src/app/(protected)/admin/locations/manager/view.tsx), as the `venn`
view mode. Its `VennPicker` (which taxonomy, which names) stays route-local there — this
component draws the diagram and nothing else.

---

## LocationGraphView

**Saved places as a force-directed graph**, in the shape of a Logseq graph view. Every
place is a dot; two dots are joined wherever the places share a tag (or a category); the
arrangement falls out of a physics simulation rather than being authored. Drag a node,
scroll to zoom, drag the background to pan, hover to light up a neighbourhood, click to
open the editor.

The companion to [`LocationVenn`](#locationvenn), not a replacement: the Venn is exact
about two or three names, the graph is approximate about all of them, so clusters appear
without having to be named first.

- **Source:** [src/components/location-graph-view.tsx](src/components/location-graph-view.tsx)
- **Import:** `import { LocationGraphView } from "@/components/location-graph-view";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `places` | `readonly P[]` | The places to graph. The graph rebuilds (and the layout re-settles) when this changes identity, so pass a memoised array. |
| `kind` | `LocationTaxonomyKind` | Which taxonomy joins them — `"tag"` or `"category"`. |
| `onSelect?` | `(place: P) => void` | Raised with the place whose node was clicked. Generic, so a caller holding `SavedLocationWithUsage` gets that row back. |
| `className?` | `string` | |

```tsx
<LocationGraphView places={shown} kind="tag" onSelect={setEditing} />
```

**Canvas, not SVG.** At a few hundred nodes plus their edges, SVG means thousands of DOM
elements re-laid-out every frame; a canvas redraw is one call. The cost is that nothing
drawn is in the accessibility tree, so the component renders a **real list of the same
places underneath**, sorted most-connected first — that is the keyboard and screen-reader
path, and it doubles as a "which places are hubs" readout.

**The simulation is not in this file, and it is not location-specific either.**
The physics lives in `lib/shared/taxonomy-graph.ts` — `buildTaxonomyGraph` (nodes and
edges) and `stepSimulation` / `settleGraph` — all pure and tested without rendering
anything. `lib/sys-locations/location-graph.ts` is now a thin location-shaped face over
it: it re-exports the physics untouched and wraps the builder so a node still publishes
its payload as `place` (this component reads `node.place` throughout). This component
owns pixels, pointers and the animation loop. See
[`TaxonomyGraphView`](#taxonomygraphview) for the same picture over anything else.

**The loop stops.** Once kinetic energy falls below `REST_ENERGY` the layout has settled
and animation halts — a force simulation left running redraws an identical picture sixty
times a second forever. Dragging a node wakes it again.

**The integrator has a speed limit (`maxVelocity`), and it is load-bearing.**
`minDistance` caps the force from a single *pair*; a node's velocity is the sum over
every other node, so it does not bound the system. That never showed at a few dozen
nodes. The Topics map (145 subjects seeded into a 160-unit disc, so most pairs start
inside `minDistance`) made it fail outright: energy multiplied about fifteen times per
step, overflowed to `Infinity`, every coordinate became `NaN`, and the canvas drew
nothing at all — blank space, with no error anywhere. The clamp is applied to the
velocity vector rather than per axis, so a clamped node keeps its direction. It does not
change where a layout settles, only how fast a node may move while getting there.

Colours are read off `:root` at runtime (canvas takes no CSS classes) and **re-read on
theme change** via a `MutationObserver`, so the graph never keeps drawing in the previous
theme's accent. An **unconnected place draws hollow** — in the library but sharing nothing.

**Used by:** Admin → Locations → Location Manager
[manager/view.tsx](src/app/(protected)/admin/locations/manager/view.tsx), as the `graph`
view mode.

---

## TaxonomyGraphView

**Anything tagged, as a force-directed graph.** The sibling of
[`LocationGraphView`](#locationgraphview): same physics, same canvas, same interactions —
but generic over `GraphSubject` (`id`, `name`, `categories`, `tags`) rather than over
saved places, and it takes the node label ready-made instead of falling back to
coordinates.

**Reach for this one for any new graph.** `LocationGraphView` stays because the Location
Manager reads `node.place` throughout and knows about lat/long fallbacks; everything else
should be a `GraphSubject`.

- **Source:** [src/components/taxonomy-graph-view.tsx](src/components/taxonomy-graph-view.tsx)
- **Import:** `import { TaxonomyGraphView } from "@/components/taxonomy-graph-view";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `subjects` | `readonly S[]` | What to graph. The layout re-settles when this changes identity, so pass a memoised array. |
| `kind` | `TaxonomyKind` | Which taxonomy joins them — `"tag"` or `"category"`. |
| `onSelect?` | `(subject: S) => void` | Raised with the subject whose node was clicked. Generic, so the caller gets its own row type back. |
| `height?` | `string` | Canvas height. Default `"32rem"`. |
| `weightOf?` | `(subject: S) => number` | What a node's **size** should mean. Omitted, nodes are sized by degree (how many links). Pass it when the nodes have their own magnitudes — Journal's Topics map sizes a tag by how many entries carry it. Scaled against the largest weight in the set, and square-rooted, because the eye compares a dot's *area*. |
| `accentOf?` | `(subject: S) => "primary" \| "secondary"` | Which of two accents a node draws in, for a graph holding two kinds of thing (Topics map: tags vs. categories). A two-way choice rather than a colour, because the palette is read from the theme at runtime and the caller has nothing to pick from. |
| `className?` | `string` | |

```tsx
<TaxonomyGraphView subjects={topicSubjects} kind="tag" onSelect={openEntry} height="34rem" />
```

Everything said about `LocationGraphView` applies here too: **canvas not SVG**, with a
real list underneath as the keyboard and screen-reader path; **the loop stops** once the
layout settles; and colours are read off `:root` and re-read on theme change, because
canvas takes no CSS classes and design.md forbids literal colour values.

**Zoom, pan and fullscreen are built in.** Four controls sit over the top-right of the
canvas — zoom in, zoom out, fit-to-view, and fullscreen — as plain `<button>`s rather
than [`Button`](#button), because design.md reserves that hard offset shadow for
discrete page-level actions and these are small repeatable controls sitting on the
artwork (the same call the calculator keypad makes). Zoom is also on the **wheel** and
on a **two-finger pinch**; the pinch matters because a touch screen has no wheel, so
without it the buttons would be the only way in. Every path scales about a point —
the pointer, the pinch midpoint, or the canvas centre for a button — so whatever is
under it stays put.

Fullscreen goes through [`FullscreenStage`](#fullscreenstage), gated on
`canGoFullscreen()` read after mount, and the canvas is rendered in **one place or the
other, never both**: two `<canvas>` elements would each claim the ref on mount and the
second would win, leaving the visible one unpainted. Entering or leaving does not fire
a window resize, so the view is refitted explicitly one frame later, once the browser
has laid the new size out.

**Not rendered on a phone.** A force graph at phone width is a hairball nobody can tap.
Callers are expected to branch on `useIsCompact()` and show something else — Journal →
Topics shows its Related list instead. That is the rare case design.md allows a viewport
read rather than a `max-lg:` variant, because it is a genuinely different component and
not a restyled one.

**Used by:** Journal → Topics
[journal-topics-view.tsx](src/app/(protected)/modules/[slug]/journal-topics-view.tsx),
**twice** — as the Graph tab, where nodes are *entries* joined by shared tags (one
topic's local picture), and as the Map shown before a term is picked, where nodes are
*tags and categories* joined by co-occurrence (the whole journal's picture). The second
is the one that uses `weightOf` and `accentOf`. Same component, same physics, different
adapter: see `topicGraphSubjects` and `topicMapSubjects` in
`src/lib/journal-topics/graph.ts`.

---

## PhotoOfTheDay / PhotoOfTheDayButton

**The photographs for a date, or for a span of dates.** A dialog that lists the archive
folders matching what you asked for, opens each one into a thumbnail grid on demand, and
hands a click off to [`PhotoViewer`](#photoviewer). `PhotoOfTheDayButton` is the small
picture-glyph control that opens it.

- **Source:** [src/components/photo-of-the-day.tsx](src/components/photo-of-the-day.tsx)
- **Import:** `import { PhotoOfTheDay, PhotoOfTheDayButton } from "@/components/photo-of-the-day";`
- **Client component:** yes

### `PhotoOfTheDay`

| Prop | Type | Notes |
|------|------|-------|
| `date?` | `string` | One day, `YYYY-MM-DD`. Pass this **or** `range`, never both. |
| `range?` | `{ from: string; to: string }` | A span of days, inclusive at both ends. |
| `onFindFolders` | `(query) => Promise<PhotoFoldersOutcome>` | The cheap lookup — folder names and counts. Wired to a server action by the caller. |
| `onListPhotos` | `(query, relativePath, includeAll) => Promise<PhotoContentsOutcome>` | The expensive one; called only when a folder is opened. |
| `photoUrl` | `(relativePath: string) => string` | Builds the URL for a photo's bytes. |
| `thumbUrl?` | `(relativePath: string) => string` | Handed to the viewer's thumbnail strip (see `PhotoViewer`). The dialog's own folder grid still uses `photoUrl`. |
| `onClose` | `() => void` | Escape, the ✕, an overlay click, and the Close button. |
| `autoLookup?` | `boolean` | Default `false`. `true` looks on mount — for a caller whose button press already meant "go and look". |
| `className?` | `string` | Applied to the dialog panel, merged last. |

### `PhotoOfTheDayButton`

| Prop | Type | Notes |
|------|------|-------|
| `hint` | `string` | Native tooltip **and** the accessible name — the glyph has no text. Say which photos it shows. |
| `onOpen` | `() => void` | Fired on press. The handler already calls `stopPropagation`. |
| `className?` | `string` | Merged last, so a caller can resize it. |

```tsx
const [request, setRequest] = useState<{ date: string } | undefined>();

<PhotoOfTheDayButton hint="Photos from 2026-08-27" onOpen={() => setRequest({ date: "2026-08-27" })} />

{request && (
  <PhotoOfTheDay
    date={request.date}
    autoLookup
    photoUrl={(path) => `/api/journal/photos?path=${encodeURIComponent(path)}`}
    onFindFolders={(query) => findPhotoFoldersAction((query as { date: string }).date)}
    onListPhotos={(query, path, all) => listPhotosInFolderAction((query as { date: string }).date, path, all)}
    onClose={() => setRequest(undefined)}
  />
)}
```

**Used by:** the Journal calendar's per-day and per-month photo buttons
[journal-calendar-view.tsx](src/app/(protected)/modules/[slug]/journal-calendar-view.tsx),
and the entry viewer's "Pictures of this date" card
[journal-photos-card.tsx](src/app/(protected)/modules/[slug]/entries/[id]/journal-photos-card.tsx).
Both go through one wiring island,
[journal-photos-host.tsx](src/app/(protected)/modules/[slug]/journal-photos-host.tsx) —
copy that pattern rather than binding the actions again, and note *why* it exists: a
registered component may not import a server action, so the binding has to live in the
route.

**Notes worth knowing before reusing it:**

- **It owns no open/closed state** — guard it with `{isOpen && <PhotoOfTheDay …>}` like
  any [`Modal`](#modal). **Key it by what it shows** (`key={date}`); pointing a mounted
  dialog at a new date would leave the previous scan's folders under the new title.
- **The grid loads like the viewer's strip.** Tiles use `thumbUrl` (a few KB; falls back
  to `photoUrl` when the caller passes none), at most 3 downloading at once in grid order,
  each with a spinner until it lands, plus a "Loading pictures… n of m" line. Nothing new
  starts while the photo viewer is open, so a click on the viewer's own photo never queues
  behind tiles. The folder lookup and folder read also show a spinner.
- **A single date and a range are the same code path.** The domain treats one day as the
  range `date..date`, so the day case cannot drift from the range case.
- **Nothing is scanned until a folder is opened.** The folder list is names and counts
  only, which is what keeps an eight-month range instant to open even though scanning it
  whole would read thousands of JPEG headers over SMB.
- **`onCullFolder` is optional, and the Cull button only appears when it is passed.** A
  caller that omits it gets exactly the dialog it had before. It scores the photos the
  grid is *currently showing* — not the folder — because a month is usually already
  filtered to one day and culling decodes every file **whole**, where the date scan
  reads only a header. Expect tens of seconds on a large set; the use-case refuses more
  than `MAX_CULL_IMAGES` (300) rather than appearing to hang.
- **Culling never changes the archive.** It dims the photos it set aside and reports
  counts; it does not move, delete or rewrite anything. The verdicts are kept beside the
  photo list, so "Undim all" is a flag flip rather than a re-fetch.
- **Responsive:** the dialog is a `Modal` (already responsive); its thumbnail grid is five
  columns wide, three below 1024px and two below 640px, via `max-lg:` / `max-sm:`. The
  button is 24px square and is meant to sit inside a larger tap target — resize it with
  `className` when it stands alone.

## TickerViewer

**Everything about one ticker, in one dialog.** It has a fixed header, a key-figures
strip, then **three tabs, each a stack of `CollapsibleCard`s**, not nested tabs.

**The header is passed through `Modal`'s `header` prop**, so it never scrolls away. On
the left it shows the logo, the symbol (large mono), chips for exchange, type and
Held / Watch only, and the company name. On the right it shows the price (largest text
in the dialog), a ▲/▼ $/% pill tinted green or red, and a freshness line: "Market open · as of
3:42 PM", "Market closed · as of …", or "Recorded price · updated …" when the quote
failed. The actions (Favorite, Monitor, the alert marker, Ask AI) sit on their own row
below with labels; on a phone (`max-lg:`) the labels become `sr-only` and the icons carry
them.

**The key-figures strip** sits above the tabs. A held ticker shows position, today's $,
unrealized, then the day and 52-week [`RangeBar`](#rangebar)s. Any other ticker shows
previous close, volume, "since watched" (if it is on a watchlist), then the ranges. A
cell is dropped when its data isn't in. Desktop shows one row; a phone shows two
columns.

| Tab | Cards | Source |
|---|---|---|
| **Our data** | Holdings · Transactions · Watchlist & income | what MyHomeBase recorded, plus today's session in the Today box |
| **Market** | Quote · Price History · Events · Risks · News | the market-data provider |
| **Yahoo Finance Detail** | Market Data · Company Profile · Analysis recommendations · Valuation & Trading · Financials · Key statistics | the provider's reference record |

The grouping is the feature — a reader should never have to guess whether a number came from
their broker export or from Yahoo. The two meet in two places, both inside "Our data": the **My past performance**
chart inside Transactions, which plots your trades against the market's close either side of
each one, marks dividends, splits and reported quarters on the same line, and lists every
plotted point with a Note column and a per-row News button; and the **Today** box in Holdings,
which adds the session's high, low and mid plus the day's shape under the move — a small price
line, or a candlestick of the 5-minute bars, whichever the Line/Candles switch is set to. Both
are captioned with where they came from and when, so a provider figure on this tab can't be
mistaken for a recorded one.

- **Source:** [src/components/ticker-viewer.tsx](src/components/ticker-viewer.tsx)
- **Import:** `import { TickerViewer, type TickerFavoriteControl, type TickerPanelGroup, type TickerPanelState } from "@/components/ticker-viewer";`
- **Client component:** yes
- **Data comes from the lib:** panel shapes are `@/lib/ticker-overview`'s and
  `@/lib/ticker-detail`'s return types; this file renders them and computes nothing beyond
  display formatting.

| Prop | Type | Notes |
|------|------|-------|
| `ticker` | `string` | Header, logo, and the accessible dialog name. |
| `activeGroup` | `TickerPanelGroup` | Controlled — `"own"`, `"market"`, `"yahoo"`. Controlled so the host can start that tab's fetches on entry. |
| `onSelectGroup` | `(group: TickerPanelGroup) => void` | Fired by the tab strip. |
| `onClose` | `() => void` | Passed through to `Modal`. |
| `ownData` | `TickerPanelState<TickerOwnData>` | Feeds all three "Our data" cards. |
| `intraday?` | `TickerPanelState<TickerIntradaySeries>` | Today's session, drawn in the Holdings card's **Today** box: high / low / mid, then the session's shape — a bare price line, or **candles** via a Line/Candles switch beside the figures (same button vocabulary as the Price History card, its own `localStorage` key, and the box grows to 208px in candle mode because 5-minute bars are unreadable at the line's 64px). The switch is hidden unless every bar is complete (`hasFullBars`), so a short-barred symbol just gets the line. A provider call on an otherwise-local tab — that's deliberate, since the figures are only "as of when you opened this" if fetched on open. **Optional** — omit it and the Today box shows just the move. A failure costs the chart, never the move. |
| `tradeTimeline` | `TickerPanelState<TickerTradeTimeline>` | The "My past performance" chart inside Transactions. A provider call, so the table renders first and the chart fills in. |
| `quote` | `TickerPanelState<TickerQuote>` | The Market tab's Quote card, **and** the header and key-figures strip. The host therefore loads it on open, not on entering Market. |
| `priceSeries` / `events` / `risk` / `news` | `TickerPanelState<…>` | One per Market card. |
| `detail` | `TickerPanelState<TickerYahooDetail>` | Feeds **all six** Yahoo cards from one fetch. |
| `range` | `TickerHistoryRange` | The chart window currently selected. |
| `onSelectRange` | `(range: TickerHistoryRange) => void` | Fired by the 1M/3M/6M/1Y/5Y buttons. |
| `ranges?` | `readonly TickerHistoryRange[]` | Windows to offer. Defaults to all five. |
| `onRecalculateRisk` | `() => void` | The Risks card's header action. Risk is cached indefinitely, so this is the only thing that refreshes it. |
| `onCalculateTaxLots?` | `() => void` | The Transactions card's header action, on the Our data tab: sends this ticker's recorded buys to the Tax Lots analyzer. **Optional** — omit it and no button renders, so a caller with no tax-lots route still gets a working card. A callback rather than an href because the host owns the mapping (`lotsFromTrades` + `encodeAdhocLots` from `lib/tax-lots`); this component must not know which rows count as lots. |
| `favorite?` | `TickerFavoriteControl` — `{ isFavorite, onToggle, isSaving? }` | The star in the header. **Optional** — omit it and no star renders, so a caller with no favorites store still works. Controlled by the host, which owns the state and the server action; the press feels instant because the host flips its own state before the round trip. `isSaving` disables the star in flight so it can't be double-pressed. |
| `onConsultAi?` | `() => void` | The **Consult AI** button in the header, immediately right of the star: opens the host's prompt dialog for this ticker. **Optional** — omit it and no button renders. A bare callback because the prompt is built by `lib/ticker-consult` from records this component only ever received as props, and the dialog it opens is route-local. Its `ai-spark` glyph is two filled four-point sparkles, drawn to not read as the five-point outline star beside it — and is in `ALWAYS_CLASSIC` for that reason. |
| `monitor?` | `TickerMonitorControl` — `{ onOpen, warningCount, onShowWarning }` | The **Monitor** control in the header, right of Consult AI. **Optional** — omit it and nothing renders. One prop rather than two because the feature has two header pieces: the text button that opens the Ticker Monitor setup screen, and — only while `warningCount > 0` — a `warning` marker that opens the message dialog. They are separate controls on purpose: one sets the conditions, the other reports that one is true, and collapsing them would land a reader who wanted to read the warning in a settings form. `warning` is in `ALWAYS_CLASSIC` and has no icon slot — it is a state glyph, like `star`. |
| `className?` | `string` | Applied to the `Modal` panel, merged last. |

`TickerPanelState<T>` is `{ data?: T; error?: string; isLoading?: boolean }` — one shape for
all four states, so every panel's loading and error treatment is identical.

```tsx
{openTicker && (
  <TickerViewerHost ticker={openTicker} onClose={() => setOpenTicker(undefined)} />
)}
```

**Used by:** Investments — positions, transactions, watchlist, Daily Glance and all three
Chart & Analysis grids, all through the route-local host
[ticker-viewer-host.tsx](src/app/(protected)/modules/[slug]/ticker-viewer-host.tsx). That host
owns the fetching and the lazy-load policy; `TickerViewer` itself fetches nothing. Call sites
render `TickerCell` (also in the host file) for the clickable logo-plus-symbol grid cell.

**Notes:** it does **not** use `Tabs`, which owns its own active-tab state — the group has to
be controlled so the host can start that tab's fetches on entry. The internal strip copies
`Tabs`' styling exactly so it still reads as the same system.

**Sections are cards, not sub-tabs.** Every tab used to hold a second tab strip; that was
replaced because sub-tabs hid sections a reader wanted side by side and gave no clue which
ones had anything in them. Don't reintroduce one.

**Loading is per tab, not per card.** Entering a tab loads everything on it, so scrolling
never meets a card that hasn't started. Two consequences worth knowing: the Yahoo tab is a
**single** request (`quoteSummary` takes a module list, so six sections cost one round-trip),
and Risks reads a cached row rather than recomputing. **One exception: `quote` loads on
open**, whatever the tab, because the header and the key-figures strip are built from it.

**Card open-state.** Our data and Market open all their cards; the Yahoo tab opens only
**Market Data** — six expanded reference tables is a very long page, and the rest are looked
up deliberately. Yahoo coverage varies wildly by symbol, so each section renders only the
fields that came back and says "the provider reports no …" for a whole missing module rather
than drawing a grid of dashes (verified against an ETF: zero dashes on screen).

It opens at `Modal` `size="window"` — the draggable 80% floating variant, with a maximize
button for the full-bleed treatment. Gain/loss is `text-emerald-400` / `text-red-400` per
design.md's semantic-color exception, and zero stays `text-muted` so a flat day doesn't read
as a win.

---

## MessageQueue / MonitorWarningDialog

**The application-wide message queue.** A bell in the utility header carrying an unread
count, and the window it opens — Unread and *Read message* as two tabs.

```tsx
import { MessageQueue, type MessageQueueActions } from "@/components/message-queue";
```

| Prop | Type | Notes |
|------|------|-------|
| `initialUnreadCount` | `number` | The badge's value at page load, resolved on the server so the first paint is already right. A count that appears a frame after hydration reads as a glitch on every navigation. Re-synced whenever the prop changes, so a navigation updates it. |
| `actions` | `MessageQueueActions` — `{ load, markRead, markAllRead }` | The server actions. **Every value must be the action itself, never an arrow around it** — a wrapper compiles, typechecks and lints, then fails at request time. |
| `className?` | `string` | Merged onto the bell button. |

**Mount it through [`MessageQueueHost`](src/app/(protected)/message-queue-host.tsx), not
directly.** That server component reads the unread count from `deps` and builds the actions
object, so a shell adds one line — `headerActions={<MessageQueueHost />}`. A file under
`src/components/` must not import from `src/app/`, which is why the actions arrive as a prop
at all.

**Where it lives, and why tier 3.** design.md's *Adding a UI element to the shell* puts
anything acting on the **whole app** (search, notifications, profile) in the utility header,
and `AppHeader` already documented an `actions` slot for exactly this. It is deliberately
**not** a floating component: the floating layer is for accessories you keep open *while*
working, and a queue you open, read and dismiss is not one.

**Used by:** every shell — all nine module shells, `HomeShell` and the admin layout. That
uniformity is the point: the bell means the same thing on every screen, which is the test
design.md sets for anything allowed in the header.

**The home screen is the one special case.** It passes `hideHeader`, which drops tier 3 on
the full layout, so `TwoTierShell` routes `headerActions` into `ModuleRail`'s new `utility`
slot instead — the same rehoming the profile menu already gets, and required by design.md
rule 6 ("a screen that hides a tier has to rehome what lived there"). Losing the unread badge
on the home screen would hide it exactly where a reader starts.

**Counts, not dots.** The badge shows the number and caps at `99+` so a runaway queue cannot
widen the header. *How many* is the fact worth having at a glance; a dot would mean opening
the window to learn anything at all.

**Marking read is optimistic** — the row leaves the Unread tab immediately and the reload
that follows is the authoritative correction. A late response from a previous open is
discarded by a request counter, so switching pages quickly cannot leave stale lists on screen.

Reuses `Modal` (`size="lg"`), `Tabs` and `Button` rather than restyling any of them. The bell
renders through `SlotIcon` on the `chrome_header_messages` slot, so an admin can replace it.

---

### `MonitorWarningDialog`

The modal a ticker's `warning` marker opens: one line per monitor whose condition currently
holds, and an ✕ to close.

| Prop | Type | Notes |
|------|------|-------|
| `ticker` | `string` | Named in the title. |
| `messages` | `string[]` | One sentence per triggered monitor, built by `describeMonitor` in `lib/ticker-monitors`. |
| `onClose` | `() => void` | The caller stops rendering it; this never closes itself. |

It lives beside `MessageQueue` rather than in the Investments module because it shows the
**same sentence** the queue row does — one live, one filed — and keeping them in one file is
what stops the two drifting apart.

---

## ViewportProvider / useViewport

Tells a client component whether the app is drawing the **compact** layout (below 1024px)
or the **full** one.

- **Source:** [src/components/viewport-context.tsx](src/components/viewport-context.tsx)
- **Import:** `import { useIsCompact, useViewport } from "@/components/viewport-context";`
- **Client component:** yes. Mounted once in [src/app/layout.tsx](src/app/layout.tsx), so
  `/login` gets it too.

```tsx
const isCompact = useIsCompact();
return isCompact ? <PositionCards rows={rows} /> : <DataGrid rows={rows} />;
```

**Try `max-lg:` first.** This exists for the cases where the small screen needs a
genuinely *different component*, not a restyled one — a 1498px table becoming a card
list. Restyling costs nothing and can't regress desktop; forking costs a second
component to maintain. See `design.md` → *Phone and desktop*.

**Where the value comes from.** Decided on the server so the first paint is already
right, from three signals in `src/lib/viewport` — a layout the reader pinned on the
Account page, then the measured width, then a User-Agent guess in `proxy.ts`. The
guess is what makes the first request work before any JavaScript runs; `ViewportCorrector`
replaces it with the real width on mount, which is what fixes iPads (Safari reports them
as a Mac) and phones in desktop-request mode.

**Related pieces:** `ViewportCorrector` (measures and corrects, renders nothing) and
`ViewportToggle` (the Account-page override). Neither is meant to be used elsewhere.

---

## IconSetProvider / useIconSet

Context supplying the active module icon set to `ModuleIcon` and the card/nav badges.

- **Source:** [src/components/icon-set-context.tsx](src/components/icon-set-context.tsx)
- **Import:** `import { IconSetProvider, useIconSet } from "@/components/icon-set-context";`
- **Client component:** yes

```tsx
// Mounted once, in the root layout, with the server-read `icon_set` setting:
<IconSetProvider value={{ id: iconSetId, colorful }}>{children}</IconSetProvider>

// Anywhere below it:
const { id, colorful } = useIconSet();
```

**Used by:** [src/app/layout.tsx](src/app/layout.tsx) (provider); `ModuleIcon` and
`ModuleCarousel` (consumers).

**Notes:** the default outside a provider is the `"classic"` set, so anything rendered
standalone still shows a valid glyph.

---

## ModuleIcon / ModuleIconPreview

Render a module glyph in the active icon set (`ModuleIcon`) or in an explicitly named set
(`ModuleIconPreview`, for the Admin icon picker that must show every set at once).

- **Source:** [src/components/module-icons.tsx](src/components/module-icons.tsx)
- **Import:** `import { ModuleIcon, ModuleIconPreview } from "@/components/module-icons";`
- **Client component:** yes

```tsx
// Pass `slug` wherever the icon stands for THAT module — it is what lets an
// uploaded icon show. Omit it for a sample or a preview.
<ModuleIcon slug={module.slug} name={module.icon} className="h-6 w-6 text-brass" />
<ModuleIconPreview setId="classic" name="building" className="h-5 w-5" />
```

**Used by:** `ModuleCarousel`, `ModuleRail`, `NavTree`, `SectionPanel`, `AppHeader`'s
breadcrumb, the Daily Glance and Today in History card badges, the SQL Explorer group
header, and the icon picker at
[admin/configuration/icons/page.tsx](src/app/(protected)/admin/configuration/icons/page.tsx).

**Notes:** resolves in three steps — the module's uploaded icon (when `slug` is given and
one exists) → the active set's glyph for `name` → the hand-drawn "classic" glyph. The last
two are what it always did, so a module with no upload renders exactly as before, and
omitting `slug` keeps the old behaviour outright. Monochrome sets inherit `currentColor`
from `className`; color sets carry their own fills, and so does an uploaded raster — only
an uploaded *SVG* tints.

Uploads come from [`ModuleCustomIconProvider`](#modulecustomiconprovider--usemodulecustomicons),
and are configured per module in Admin → Configuration → Module Configuration. Don't pass
`slug` in the glyph grid on that screen: every square would show the upload instead of the
choice it offers.

---

## UtcTime

A timestamp stored in UTC, shown as itself *and* on the reader's own clock:

```
2026-08-16 14:48:00 UTC (10:48 AM EDT)
```

- **Source:** [src/components/utc-time.tsx](src/components/utc-time.tsx)
- **Import:** `import { UtcTime } from "@/components/utc-time";`
- **Client component:** yes (it has to be — see *Why the local half appears late*)

```tsx
<UtcTime stamp={run.startedAt} />

// A nullable column, with the word that belongs in an empty cell.
<UtcTime stamp={user.lastLoginAt} fallback="Never" className="text-muted" />
```

| Prop | Type | Notes |
| --- | --- | --- |
| `stamp` | `string \| null \| undefined` | The stamp **as stored**: `YYYY-MM-DD HH:MM:SS`, UTC — what SQLite's `datetime('now')` writes. Nullable so a column passes straight through. |
| `fallback?` | `string` | Shown when `stamp` is absent. Default `"—"`. |
| `className?` | `string` | Merged last. |

**Used by:** [admin/background-tasks/view.tsx](src/app/(protected)/admin/background-tasks/view.tsx)
(last run, next run, and the history dialog's Started/Finished),
[admin/configuration/backup/view.tsx](src/app/(protected)/admin/configuration/backup/view.tsx),
[admin/system-messages/security-tab.tsx](src/app/(protected)/admin/system-messages/security-tab.tsx),
[admin/system-messages/visits-tab.tsx](src/app/(protected)/admin/system-messages/visits-tab.tsx), and
[admin/user-management/view.tsx](src/app/(protected)/admin/user-management/view.tsx).

**Why the local half appears late.** This is a client component, so Next.js renders it on
the server first — and the server is the NAS, in the NAS's timezone, while the reader is
not. Formatting a local time on both passes yields two different strings for the same
markup, which is a hydration mismatch: React warns, and does not reliably repair the text.
So the parenthetical is computed in a `useEffect` and is absent from the server's markup
by construction. It appears a frame after mount, which is invisible on a timestamp that
isn't ticking. [`ClockFace`](#clockface) starts empty for the same reason.

**In a `DataGrid` column, keep `value` raw.** `value` feeds sorting *and* the CSV export,
both of which want one stable machine-readable instant — so pass the UTC string there and
use `UtcTime` only in `render`. Exports stay UTC-only and sort correctly; the screen shows
both. The column header should then read `"When"`, not `"When (UTC)"`, since the cell is no
longer UTC alone.

**The date tags along when it has moved.** A stamp near either end of the day falls on a
different calendar date for most readers — `2026-08-16 02:30:00 UTC` is the 15th in New
York. When the local day differs the label carries it (`Jan 15, 9:30 PM EST`); when it
doesn't, it stays out of the way. Seconds are always dropped from the local half: the UTC
stamp beside it already has them.

**It needs a parseable stamp.** A string the parser rejects renders as itself with no
parenthetical, rather than `(Invalid Date)`. If you are formatting an *epoch-ms* instant
rather than a stored column, run it through `formatUtcStamp` from
[src/lib/shared/utc-display.ts](src/lib/shared/utc-display.ts) first — that is what the
Background Tasks "next run" line does.

---

## SlotIcon

The icon for one named *place* in the app (a "slot"), honouring any per-slot override an
admin has uploaded.

- **Source:** [src/components/slot-icon.tsx](src/components/slot-icon.tsx)
- **Import:** `import { SlotIcon } from "@/components/slot-icon";`
- **Client component:** yes

```tsx
// The slot definition comes from the registry, so this stays presentation-only.
const QUOTE_SLOT = getIconSlot("homescreen_card_daily_quote");

<SlotIcon slot={QUOTE_SLOT} className="h-4 w-4" />
```

**Used by:** [daily-quote-widget.tsx](src/app/(protected)/daily-quote-widget.tsx) (the
pilot call site), [module-rail.tsx](src/components/module-rail.tsx) (the app mark, via
`fallback`), and the per-slot list in
[admin/configuration/icons/slots-view.tsx](src/app/(protected)/admin/configuration/icons/slots-view.tsx).

**When to reach for this instead of `TreeIcon`.** Use `SlotIcon` where the icon marks a
*location* someone might reasonably want to re-skin — a home-screen card, a nav section,
an admin page. Keep using `TreeIcon` directly for **row actions** (pencil, trash, refresh)
and for **state glyphs** (`star` vs `star-filled`): those are buttons and states, not
places, and letting someone override half of a state pair would break the distinction the
pair exists to carry. It is the same line `ALWAYS_CLASSIC` draws inside `tree-icons.tsx`.

**`fallback` — bespoke default artwork.** One position's original icon is not a glyph from
either table: `chrome_rail_home`, the app mark atop the module rail, is the multi-colour
brass `AppIcon`. A `defaultConcept` can't express that, so `SlotIcon` takes an optional
`fallback` node rendered when no override exists, and `ModuleRail` passes `<AppIcon />`.
Don't use it elsewhere — a glyph worth slotting belongs in `TREE_ICONS`/`MODULE_ICONS`
where every set can draw its own. This is for application identity, which no set should
redraw.

**Two ways a slot reaches the screen.** A *named call site* names its slot directly, as the
Daily Quote card does. A *data-driven nav* can't — `SectionPanel` renders six different navs
from data — so that one takes an `iconNamespace` prop and derives the slot per row with
`sectionSlotId(namespace, node.id)`. If you are adding a nav rather than a card, follow the
second pattern; see `modules.md` → *Icon slots*.

**Notes:** resolution runs *override → the active set's glyph for the slot's default
concept → hand-drawn fallback*. The last two steps are exactly what `TreeIcon`/`ModuleIcon`
already do, so **an un-overridden slot renders identically to the call site it replaced** —
which is what lets call sites convert one at a time. An SVG override is inlined (so it
tints to the theme accent like a built-in glyph); a raster override is an `<img>` and keeps
its own colors. See [src/lib/icons/slots.ts](src/lib/icons/slots.ts) for the registry and
`migrations/0066_create_icon_slot_overrides.md` for the reasoning.

---

## IconOverrideProvider / useIconOverrides

Context supplying the per-slot icon overrides that apply to the *active* icon set.

- **Source:** [src/components/icon-override-context.tsx](src/components/icon-override-context.tsx)
- **Import:** `import { IconOverrideProvider, useIconOverrides } from "@/components/icon-override-context";`
- **Client component:** yes

```tsx
// Mounted once in the root layout, inside IconSetProvider:
<IconOverrideProvider value={iconOverrides}>{children}</IconOverrideProvider>
```

**Used by:** [src/app/layout.tsx](src/app/layout.tsx) (provider); `SlotIcon` (consumer).

**Notes:** the map is read server-side scoped to the selected set, so it only holds
overrides that can actually apply. Empty outside a provider, so a `SlotIcon` rendered
standalone still draws its default glyph.

---

## ModuleCustomIconProvider / useModuleCustomIcons

Context supplying the icons an admin has **uploaded** for individual modules, keyed by
slug. `ModuleIcon` resolves against it when given a `slug`.

- **Source:** [src/components/module-icon-context.tsx](src/components/module-icon-context.tsx)
- **Import:** `import { ModuleCustomIconProvider, useModuleCustomIcons } from "@/components/module-icon-context";`
- **Client component:** yes

```tsx
// Mounted once in the (protected) layout, outside the nav providers:
<ModuleCustomIconProvider value={moduleCustomIcons}>{children}</ModuleCustomIconProvider>
```

**Used by:** [src/app/(protected)/layout.tsx](src/app/(protected)/layout.tsx) (provider);
`ModuleIcon` (consumer).

**Notes:** a context rather than a prop because a module's icon is drawn in nine places
— the nav tree, the module rail, the modules menu, the breadcrumb, the compact section
panel, the home grid, the carousel fallback, the Daily Glance and Today in History card
badges, and the SQL Explorer group header — fed by eleven module shells plus the home
and admin layouts. Threading two more fields through all of them would be ~25 edits
carrying one value that is identical everywhere, and every future nav would have to
remember to carry it, with a silently-missing icon as the failure mode.

Mounted in the `(protected)` layout, **not** the root one: only authenticated pages draw
module chrome, and /login has no nav to put an icon in.

SVG markup is in the map (it must be inlined to inherit `currentColor`); raster bytes
are **not** — the browser fetches those from `/api/modules/<slug>/icon`. Empty outside a
provider, so a `ModuleIcon` rendered standalone still draws its glyph.

---

## useDismissable

**Close a popover on a press outside it, or on Escape.** Use this whenever a dropdown,
menu or panel should close the way any popover does. Don't wire `document` listeners by
hand: ten components did until 2026-12-08.

- **Source:** [src/components/use-dismissable.ts](src/components/use-dismissable.ts)
- **Client-only:** yes

```ts
useDismissable(containerRef, isOpen, () => setIsOpen(false));
useDismissable(containerRef, isOpen, close, { escape: false }); // the input handles Escape itself
useDismissable(menuRef, menuOpen, () => setMenuOpen(false), { touch: false }); // a nav menu
```

| Option | Default | Notes |
| --- | --- | --- |
| `touch` | `true` | Also close on `touchstart` outside. The nav menus (`NavMenus`, `NavTabs`, `SectionStrip`) and the journal calendar's format menu pass `false`, so touching the page to scroll doesn't close them. |
| `escape` | `true` | Close on Escape. `IconSelect`, `TokenPicker` and the ticker search pass `false`: their input already handles Escape, or the field deliberately ignores it. |
| `also` | — | A second ref that also counts as inside, for a popover portalled out of the container's subtree. `PopUpHint` passes its bubble, so tapping the bubble's "More…" doesn't close it first. |

Listeners exist only while `open`. `onDismiss` may be a new closure every render. Escape
is heard on bubble, and `Modal` listens on capture, so Escape in a popover inside a
dialog closes the dialog too. That was the behaviour before this hook as well.

---

## useCurrentPosition

Reads the device's GPS coordinates from the browser's Geolocation API, on demand.

- **Source:** [src/components/use-current-position.ts](src/components/use-current-position.ts)
- **Import:** `import { useCurrentPosition } from "@/components/use-current-position";`
- **Client component:** yes (it's a hook — the caller must be `"use client"`)

```tsx
const { request, isLocating } = useCurrentPosition();

const located = await request();
if (!located.ok) { setError(located.error); return; }
const { latitude, longitude } = located.position;
```

`request()` never rejects: it resolves to `{ ok: true, position }` or
`{ ok: false, error }`, where `error` is already a sentence fit to show a user. The message
is *returned* rather than only stored in state, because reading the hook's `error` right
after `await request()` would give you the previous render's value. `error` and `isLocating`
are still exposed for views that prefer to render status declaratively.

**Used by:** the Journal entry form's *GPS + Weather* button
([journal-entry-editor.tsx](src/app/(protected)/modules/[slug]/journal-entry-editor.tsx)), which
chains it into `reverseGeocodeAction` and `fetchWeatherAction`.

**Two constraints worth knowing before you reach for this:**

- **It needs HTTPS.** In a non-secure context the browser removes
  `navigator.geolocation` outright, and the hook reports that as unsupported. Plain-HTTP
  LAN access silently has no GPS.
- **Permission is per-origin and sticky.** A denial persists until the user clears it in
  browser settings, so always keep a manual path available — don't make GPS the only way
  to set a location.

Why it's a component and not `src/lib/`: geolocation is a browser global, and nothing under
`src/lib/` may depend on the browser or React. The hook is the adapter; the coordinates it
returns go to `lib` use-cases through server actions.

---

## useGameSounds

Synthesized sound effects for the arcade's games — short tones built with Web Audio, so a
game that uses this ships no audio files and makes no network requests.

- **Source:** [src/components/use-game-sounds.ts](src/components/use-game-sounds.ts)
- **Import:** `import { useGameSounds } from "@/components/use-game-sounds";`
- **Client component:** yes (it's a hook — the caller must be `"use client"`)

```tsx
const [soundOn, setSoundOn] = useState(true);
const sounds = useGameSounds(soundOn);

// One tone.
sounds.play({ startHz: 220, endHz: 200, durationMs: 40, type: "square", peak: 0.025 });

// A sequence — `afterMs` is measured from now, not from the previous note.
sounds.playSequence([
  { startHz: 523, endHz: 523, durationMs: 140, type: "triangle" },
  { startHz: 659, endHz: 659, durationMs: 140, type: "triangle", afterMs: 130 },
]);
```

A `ToneSpec` is a pitch sweep: `startHz` → `endHz` over `durationMs`, at an oscillator
`type` (`sine` soft, `triangle` brighter, `square` a chiptune click, `sawtooth` a buzz)
and a `peak` gain. **Keep `peak` low** — around `0.03` for a cue that fires on every
keypress, up to the `0.09` default for a once-per-game fanfare.

**Give each game its own cue vocabulary.** The hook deliberately knows nothing about
"a line cleared" or "a piece locked"; wrap it in a local `useSounds` that names the
events, the way both callers below do. What's shared is the context lifecycle and the
envelope — the fiddly part — not the sounds themselves.

**Used by:** all six arcade games, each with its own vocabulary —
[Tetris](src/app/(protected)/modules/[slug]/game-tetris-view.tsx)
(move/rotate/lock/hard-drop/hold/line-clear/level-up/game-over),
[Arrow Clearing](src/app/(protected)/modules/[slug]/game-arrows-view.tsx)
(clear/bump/win/game-over),
[2048](src/app/(protected)/modules/[slug]/game-2048-view.tsx)
(slide/merge/promote/win/over),
[Minesweeper](src/app/(protected)/modules/[slug]/game-minesweeper-view.tsx)
(reveal/cascade/flag/boom/cleared),
[Sudoku](src/app/(protected)/modules/[slug]/game-sudoku-view.tsx)
(place/mistake/erase/note/hint/solved) and
[Blackjack](src/app/(protected)/modules/[slug]/game-blackjack-view.tsx)
(card/chip/shuffle/bust/win/lose/push/blackjack/cash-out/broke). Every one pairs it with
a "Sound on / Sound off" `Button` in the header, defaulting to on.

**Two patterns worth copying.** Where a game holds one immutable state object, the cues
read off a *diff* against a previous-state ref in an effect, rather than firing from the
handlers — one place catches every path into `setState`, and it sidesteps the Strict Mode
double-invocation you get by playing inside an updater. And where a view staggers a deal
or an animation, pass the same delays as `afterMs` so the audio tracks the picture;
Blackjack resolves a whole round in one state update and spreads the round's cues back
out over the deal that way.

**Three things worth knowing:**

- **The AudioContext starts on the first cue, not on mount.** Browsers refuse to start
  one without a user gesture, and an autoplay-blocked context logs a console warning on
  every page load. Don't try to warm it up early.
- **Passing `enabled: false` releases the audio device** and cancels any sequence in
  flight — it isn't just a volume of zero. A "muted" game still holding the device open
  is the thing a laptop battery notices. Unmuting builds a fresh context on the next cue.
- **`play` is a no-op where Web Audio is missing**, so callers never need to feature-detect.

Why it's a component and not `src/lib/`: Web Audio is a browser global, and nothing under
`src/lib/` may depend on the browser or React. Same split as
[`useCurrentPosition`](#usecurrentposition) — the game *rules* stay pure in
`src/lib/games/`, and this is the adapter that makes a noise about them.

Not [`MusicPlayerProvider`](#musicplayerprovider): that models "the thing the user is
listening to" — one `<audio>` element, a queue, a now-playing bar. A game cue is the
opposite (dozens a second, no source file, nothing to show), and routing them through the
player would fight its state on every keypress.

---

## Unregistered helpers

Small pieces under `src/components/` that support the components above. Reuse them, but
they don't get their own registry section.

| Helper | Source | What it is |
|--------|--------|-----------|
| `CHART_CATEGORICAL_COLORS`, `CHART_STATUS_COLORS`, `CHART_CHROME` | [chart-colors.ts](src/components/chart-colors.ts) | The fixed 8-hue chart palette + grid/axis chrome. All charts read from here. |
| `pointLabelContent` | [chart-point-labels.tsx](src/components/chart-point-labels.tsx) | Builds the `<LabelList content>` renderer every chart uses for value labels, so a labelled point looks identical on a line, a column and a bar. Labels wear the muted **text** token, never the series colour. |
| `hasFullBars`, `normalizeCandleBar`, `candleDomain`, `candleGeometry` | [chart-candle.ts](src/lib/shared/chart-candle.ts) | `ChartCandle`'s rules — which series is complete enough to draw as candles, a bar's direction and consistent extremes, the axis window, and the body/wick geometry. In the lib, so they're tested. |
| `TreeIcon`, `hasTreeIcon`, `useTreeIconIsColorful` | [tree-icons.tsx](src/components/tree-icons.tsx) | Resolves a section-panel icon key (`sliders`, `list`, `chart`, `upload`, `quote`, `grid`, `window`, `palette`, `info`, `history`, `users`, `database`, `shapes`, `shield`) to an SVG **in the reader's chosen icon set** — same `useIconSet()` context `ModuleIcon` reads, so a section panel matches the module rail. Falls back to the hand-drawn glyph in this file for any concept the active set lacks. Also carries the row-action glyphs `pencil`, `trash`, `refresh`, `search`, `flash`, `star`, `star-filled`, `heart` and `heart-filled`, which stay hand-drawn and monochrome in *every* set: they're buttons, not destinations, and colored artwork on an inline delete weakens the destructive read. `star`/`star-filled` are the same silhouette outline and solid, because on a favorite toggle the fill *is* the state — a themed set redrawing one of them would lose that. `heart`/`heart-filled` are the same pair for the home screen's favourite *photo* toggle — a second favourite mark on purpose, because the star means "a symbol I want to reach quickly" and the heart means "a picture I want to keep". `flash` is the one *filled* row action — an outlined bolt at 16px is two zig-zag strokes that read as noise, and the solid shape also says "this acts" rather than "this opens something". `lock` joins them as a **state** glyph — the Journal's locked-entry marker, a padlock rather than `shield` because a shield reads as "protected by something" and a padlock as "fastened shut by you", which is the toggle a reader actually set. `useTreeIconIsColorful(name)` reports whether the active set will draw its own colors, so a caller can drop an accent tint that would otherwise muddy them. Renders `null` for an unknown key — fine in a row where the label carries the meaning, so check `hasTreeIcon` first anywhere the icon is the *only* content or an unknown key is a blank button. |
| `AppIcon` | [app-icon.tsx](src/components/app-icon.tsx) | The app wordmark glyph. Takes raw `SVGProps`. |
| `AdminIcon` | [admin-icon.tsx](src/components/admin-icon.tsx) | The Administration glyph. Takes raw `SVGProps`. |
| `MODULE_ICON_GLYPHS`, `ModuleIconSetId` | [module-icon-sets.generated.ts](src/components/module-icon-sets.generated.ts) | Generated — do not hand-edit. |
| `ComponentName` | [_component-template.tsx](src/components/_component-template.tsx) | The starting point for a new reusable component. |


## MusicPlayerProvider

Owns the app's single `<audio>` element and the state around it. Mount once, in the
protected layout — not inside a page. Don't reach for it to play a one-off sound
effect; it models "the thing the user is listening to".

- **Source:** [src/components/music-player-provider.tsx](src/components/music-player-provider.tsx)
- **Import:** `import { MusicPlayerProvider, useMusicPlayer } from "@/components/music-player-provider";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `children` | `ReactNode` | Wraps the page so playback outlives navigation. |
| `actions` | `MusicQueueActions` | The queue's server actions. **Injected, not imported** — see the note below. |

```tsx
<MusicPlayerProvider actions={musicQueueActions}>
  <main>{children}</main>
  <MusicPlayerBar />
</MusicPlayerProvider>
```

**Used by:** [the protected layout](src/app/(protected)/layout.tsx), which builds the
`actions` object from [music-queue-actions.ts](src/app/(protected)/modules/[slug]/music-queue-actions.ts).

**What `useMusicPlayer()` returns:** the transport (`play`, `toggle`, `next`, `previous`,
`seek`, `setVolume`, `stop`), the queue (`queue`, `currentEntryId`, `repeatMode`,
`isShuffled`, `remainingSeconds`, `isQueueLoading`), the queue's operations (`enqueue`,
`playEntry`, `shuffleQueue`, `removeFromQueue`, `clearQueue`, `setRepeatMode`) and the
sleep timer (`sleepRemainingSeconds`, `startSleepTimer`, `cancelSleepTimer`).

**The sleep timer.** Armed with a number of seconds, it stops the player — the same
`stop()` the Close button calls — when it expires. Held here rather than in
[`MusicSleepTimer`](#musicsleeptimer) for the same reason the `<audio>` element is: a
component that unmounts on navigation cannot hold a timer. It is stored as a **deadline**
and compared to the clock each tick, not decremented, because an interval in a
backgrounded tab is throttled to as little as once a minute and a decremented count would
then run long. It is a **wall clock** — it counts down whether or not audio is playing.
**In memory only**, unlike the queue: navigating between modules keeps it, a reload clears
it. Both `stop()` and `clearQueue()` disarm it, so a closed player never leaves an
invisible timer running.

**Notes:** `useMusicPlayer()` returns `undefined` outside the provider rather than
throwing, so a component can render in isolation. The `<audio>` element is created
imperatively in an effect, not rendered as JSX — nothing should be able to unmount it
by re-rendering, and it needs no DOM position. It lives **above** `children` for one
reason: an `<audio>` element stops when it unmounts, so a player inside the music
module's page would cut out the moment you navigated to another module. Also exports
`trackStreamUrl`, `albumCoverUrl` and `formatPlayerTime` so route paths and `mm:ss`
formatting live in one place.

**Why `actions` is a prop.** The queue lives in the database
([migration 0059](migrations/0059_create_music_play_queue.md)), so the provider has to
call server actions — but a component under `src/components/` importing from `src/app/`
inverts the dependency the layering rests on, and this file would have been the only one
in the registry doing it. So the actions arrive as a prop, exactly as `logoutAction` does
for [`NavMenus`](#navmenus). It also means the provider can be rendered in a test with
a fake and no database. `QueueRow`/`QueueViewModel` are declared **in the component** for
the same reason; the server action's return type is checked against them at the mount site.

**The queue is server state, not component state.** `player.queue` is a rendering copy —
every change goes through an action and the response replaces it. Two consequences worth
knowing: the queue survives a reload (and is restored **paused**, since a page that starts
playing music on load is hostile and blocked anyway), and it is **shared** — there is one
queue for the household, so two people using the app at once change the same list. Queue
entries are addressed by **entry id, not track id**, because the same track may be queued
twice. `stop` (the bar's Close button) deliberately leaves the stored queue alone;
`clearQueue` is what empties it.

## MusicPlayerBar

The persistent "what's playing" strip pinned to the bottom of every authenticated
page — **above the section nav, not over it**. Renders `null` when nothing is playing,
so it costs no space until first use. For the full-size artwork-and-lyrics screen use
the module's player view instead.

- **Source:** [src/components/music-player-bar.tsx](src/components/music-player-bar.tsx)
- **Import:** `import { MusicPlayerBar } from "@/components/music-player-bar";`
- **Client component:** yes

Takes no props — it reads everything from `useMusicPlayer()`.

Carries a **queue button** (a badge with the queued-track count) linking to
`/modules/music-library/queue`, in both the compact and desktop arms.

**Minimize and close.** Both arms end with two icon buttons, in window-chrome order:
`_` minimizes, `X` closes (`stop()`). Minimizing shrinks the whole bar to a **56px
floating puck in the bottom-right corner** — cover art, a conic-gradient progress ring,
and a pause badge when the track is not playing; tapping it restores the bar. The audio
is never touched by either shape, since it lives in `MusicPlayerProvider` above this
component. Minimized state is local and deliberately **not** persisted: it is a "get out
of my way for a moment" gesture, and a reload landing on a hidden player would be worse
than one that shows the bar again. Closing also clears it, so a newly played track never
comes back already minimized.

```tsx
<MusicPlayerBar />
```

**Used by:** [the protected layout](src/app/(protected)/layout.tsx).

**Notes:** one of the few components that genuinely switches on `useIsCompact()`
rather than restyling with `max-lg:`. A desktop transport row (previous/play/next, a
full scrubber, elapsed and total times, volume) does not shrink into 375px — narrow
gets a different arrangement: cover, title, one play/pause button, and the scrubber
reduced to a 2px progress hairline along the top edge. Transport buttons are 44px
touch targets. Uses a plain `<img>` for cover art, not `next/image`: nothing in this
app imports it, and `scripts/publish-nas.mjs` notes `sharp` is never loaded — pulling
it in would add a platform binary to the NAS deploy for no benefit.

**Where it sits.** The bottom edge is shared, so neither bar hard-codes its own offset:
`globals.css` publishes `--tree-nav-height` from `html[data-treenav]` (4rem for the bar,
1.5rem for the puck, `0px` with no nav on the page) and the player's
`.music-player-pinned` reads it as its `bottom`. The player used to sit at `bottom-0` and
covered the section nav — the one control you always want reachable. It now mirrors its
own presence onto `html[data-music-player="compact" | "full" | "minimized"]`, the same seam
`SectionPanel` uses, which is what lets the server-rendered `.app-main` reserve room for a
bar whose presence only the client knows. Adding anything else to that edge means
publishing a height the same way, not adding another `bottom-0`.

`minimized` publishes `--music-player-height: 0px` on purpose: the puck **floats over**
content rather than pushing it up, which is the point of minimizing. Its own offset comes
from `.music-player-puck`, which clears the compact section trigger the same way the
pinned bar does.

## MusicSleepTimer

A clock button that opens a small panel of preset durations (15/20/30/45 minutes,
1/2/4 hours) plus an hours-and-minutes pair for anything else, and reads out a live
countdown once armed. When it reaches zero the player stops and the bar closes.

- **Source:** [src/components/music-sleep-timer.tsx](src/components/music-sleep-timer.tsx)
- **Import:** `import { MusicSleepTimer } from "@/components/music-sleep-timer";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `remainingSeconds` | `number \| undefined` | Seconds left; `undefined` when no timer is armed. |
| `onStart` | `(seconds: number) => void` | Arm the timer. The component clamps before calling. |
| `onCancel` | `() => void` | Disarm it, leaving the music playing. |
| `variant` | `"bar" \| "inline"` | `"bar"` (default) is the 44px icon button for the player bar; `"inline"` is a labelled secondary `Button` for a text transport row. |
| `className` | `string` | — |

```tsx
<MusicSleepTimer
  remainingSeconds={player.sleepRemainingSeconds}
  onStart={player.startSleepTimer}
  onCancel={player.cancelSleepTimer}
/>
```

**Used by:** [`MusicPlayerBar`](#musicplayerbar) (desktop arm) and
[music-player-view.tsx](src/app/(protected)/modules/[slug]/music-player-view.tsx)
(`variant="inline"`).

**Props in, events out.** It owns the panel's open state and the two half-typed number
fields, and nothing else. The deadline, the one-second interval and the stopping live in
[`MusicPlayerProvider`](#musicplayerprovider) — a component that unmounts on navigation
cannot be trusted to hold a timer. The arithmetic (what a duration means, how a countdown
reads) is in `src/lib/music/sleep-timer.ts`, where it is tested.

**The panel opens upward** (`bottom-full`). Every place this is mounted sits at or near
the bottom edge, so a panel hanging below the button would open off-screen. Narrow
screens restyle it to `min(18rem, 100vw-2rem)` pinned to the right edge — a `max-lg:`
restyle, not a fork.

**The compact player bar does not render this.** There is no room for a fifth button at
375px, so the compact arm shows the countdown in place of the artist line and the control
itself lives on the player screen. That is the `design.md` rule about the bottom edge
already being claimed.

**The moon glyph is hand-drawn, not a `SlotIcon`** — it is a transport control sitting in
a row with play, pause and queue, which `coding-guide.md` keeps hand-drawn so they read as
buttons rather than as places.

## RowActionBar

A small bar of icon-only actions that floats over the row it belongs to, revealed on
hover. Use it when a list's per-row controls would otherwise cost a whole column —
four buttons wide on a desktop is four buttons of dead weight on every row the reader
is not pointing at. If the actions apply to a *ticked selection* rather than to one
row, you want `SelectionBar` instead.

- **Source:** [src/components/row-action-bar.tsx](src/components/row-action-bar.tsx)
- **Import:** `import { RowActionBar } from "@/components/row-action-bar";`
- **Client component:** no (`"use client"` comes from the page that renders it)
- **Below 1024px:** responsive via `max-lg:` **at the call site**. See *Narrow* below —
  the component does not decide this, because where a static bar belongs depends on
  the row's own shape.

| Prop | Type | Notes |
|------|------|-------|
| `actions` | `RowAction[]` | In reading order. See the shape below. |
| `label` | `string` | Accessible name for the group, e.g. ``Actions for “Tax return 2024”``. Required — without it a screen reader announces loose buttons with nothing saying what they share. |
| `className?` | `string` | Merged last. This is where the narrow override goes. |

`RowAction`:

| Field | Type | Notes |
|------|------|-------|
| `key` | `string` | React key within the bar. Not persisted anywhere. |
| `icon` | `ReactNode` | Pass an icon that honours `className`; size it yourself (`h-4 w-4`). |
| `hint` | `string` | Native tooltip **and** the accessible name. Write the whole sentence and name the record. |
| `onClick?` | `() => void` | Ignored when `href` is set. |
| `href?` | `string` | Renders a real `<a>` — for a download or a navigation. |
| `isDanger?` | `boolean` | Destructive tint. At most one per bar. |
| `isDisabled?` | `boolean` | Greys out and blocks the click. Give `hint` a reason when you set it. |

```tsx
<div className="group relative flex flex-col pr-24 max-lg:pr-0">
  {title}
  <RowActionBar
    label={`Actions for “${row.title}”`}
    className="max-lg:pointer-events-auto max-lg:relative max-lg:mt-2 max-lg:self-start max-lg:opacity-100"
    actions={[
      { key: "edit", icon: <PenGlyph className="h-4 w-4" />, hint: `Edit “${row.title}”`, href: editHref(row.id) },
      { key: "delete", icon: <XGlyph className="h-4 w-4" />, hint: `Move “${row.title}” to the bin`, onClick: () => setPendingDelete(row), isDanger: true },
    ]}
  />
</div>
```

**Used by:** the Document Library's Home screen, in the Title column of
[documents-main-view.tsx](src/app/(protected)/modules/[slug]/documents-main-view.tsx).
It replaced a four-button actions column there.

**The caller owns the hover.** The component renders the bar; the element that reacts
to the pointer is yours, because only you know how far the hover target should reach —
a table cell, a card, a whole row. Put `group relative` on that element. In a
`DataGrid` the natural choice is the whole Title cell: it is the full width of the
column, so the bar lands at the column's right edge and the pointer has the whole cell
to trigger it. Reserve the bar's width with `pr-*` so a long title slides out from
under it rather than being covered.

**It is not a shell floating component.** `design.md` → *The floating layer* governs
the app's four reader-switchable surfaces (the clock, the calculator…), which register
in `FLOATING_COMPONENTS` and carry permanent ids. This is a control on an existing
surface, scoped to one row, with no reader-facing switch and nothing persisted — the
same call `PersonalToolbar`'s ✎ edit shortcut makes. Do not register it.

**The glyphs stay hand-drawn and carry no icon slot.** `coding-guide.md` → *What must
NOT become a slot* puts row actions (pencil, trash, refresh, search) in exactly this
category, so an inline delete cannot become full-colour artwork that weakens the
destructive read.

**Narrow.** Hover does not exist on touch, so the bar must not stay hover-only there.
Two separate mechanisms, and you need both:

- `@media (hover: none)` in `globals.css` makes `.row-action-bar` permanently visible
  and clickable on any device that cannot hover — the query is on the *input*, not the
  width, because a touch laptop at 1400px needs it too.
- The **call site** decides where it then sits. The Document Library drops it out of
  its floating position onto its own line under the title with `max-lg:` overrides,
  because `DataGridCompact` renders the title as the card head and a floating bar
  there would cover the very title it belongs to.

**Why the reveal is opacity, not `hidden`.** A `display:none` bar cannot take focus, so
the keyboard could never reach it. The resting state is `opacity-0` plus
`pointer-events-none` — the latter so an invisible bar does not swallow clicks meant
for the row underneath — and `group-focus-within` restores both, which is what makes
the bar tab-reachable.

**Keeping it out of `DataGrid`'s record modal.** A column that is *only* actions uses
`excludeFromRecordView`. A column that carries real content *and* this bar uses
`renderRecord` instead, which the modal prefers over `render` — so the title still
prints and the controls stay behind, where a read-out of one record has no use for them.

## SelectionBar

Multi-select over a list, plus the action bar that appears once something is ticked. Use it
for any "tick several rows, then do one thing with them" flow. If the bulk action is a
single button with no target to choose, this is more machinery than you need — render your
own button.

- **Source:** [src/components/selection-bar.tsx](src/components/selection-bar.tsx)
- **Import:** `import { SelectionBar, useSelection } from "@/components/selection-bar";`
- **Client component:** yes

| Prop | Type | Notes |
|------|------|-------|
| `selection` | `SelectionState` | From `useSelection()`. Hold it in the parent so it survives paging. |
| `pageIds` | `readonly number[]` | Ids on the current page, for "select all". |
| `targets` | `readonly SelectionTarget[]` | `{ id, label, detail? }`. Empty renders the picker as a disabled hint. |
| `onSend` | `(targetId: number) => void` | A target was chosen. The caller performs the action. |
| `onCreateAndSend?` | `(name: string) => void` | Omit to hide the create affordance. |
| `isBusy?` | `boolean` | Disables the controls while the caller works. |
| `message?` | `string` | Feedback from the caller — "Added 3 to Favourites", or an error. |
| `itemNoun?` | `string` | Default `"item"`. Singularised automatically. |
| `targetNoun?` | `string` | Default `"list"`. |
| `children?` | `ReactNode` | Extra controls, rendered before the picker. |
| `className?` | `string` | Merged last. |

```tsx
const selection = useSelection();

<SelectionBar
  selection={selection}
  pageIds={rows.map((row) => row.id)}
  targets={playlists.map((p) => ({ id: p.id, label: p.name, detail: String(p.trackCount) }))}
  onSend={(id) => addToPlaylist(id, [...selection.selected])}
  onCreateAndSend={(name) => createThenAdd(name)}
  itemNoun="track"
  targetNoun="playlist"
/>
```

**Used by:** the Music Library's Library section, via
[music-selection.tsx](src/app/(protected)/modules/[slug]/music-selection.tsx) — a thin
wrapper that supplies the playlists and calls the server actions.

**Notes:** the split is the point. This component is **pure presentation** — it imports only
React and `Button`, performs no fetching and calls no server action, so it knows about *ids*
and *targets* rather than tracks and playlists. Anything module-specific belongs in a
wrapper, as `PlaylistSelectionBar` does.

`useSelection` holds **ids, not rows**, so a selection survives paging: tick three, page
forward, tick two more, add all five. It is deliberately *not* URL-backed — a tick is
transient working state, and forty ids in a query string is unreadable (contrast the active
view and chosen group in that module, which *are* in the URL because they are worth
linking).

Positioned `sticky bottom-2`, not `fixed`: the app already has a `fixed` music player bar
owning the bottom of the viewport, and two stacked fixed bars fight. With nothing ticked it
collapses to just the "select all" link, so it costs almost no space while browsing.

---

## Registering a new component

1. Create `src/components/<kebab-name>.tsx` from `_component-template.tsx`.
2. Add a row to the [Index](#index) table.
3. Add a section below using this shape:

~~~markdown
## ComponentName

One-line purpose, and when *not* to use it.

- **Source:** [src/components/component-name.tsx](src/components/component-name.tsx)
- **Import:** `import { ComponentName } from "@/components/component-name";`
- **Client component:** yes/no

| Prop | Type | Notes |
|------|------|-------|
| `propA` | `string` | |
| `propB?` | `boolean` | Default `false`. |

```tsx
<ComponentName propA="value" />
```

**Used by:** [module or route](path).

**Notes:** variants, accessibility, gotchas.
~~~

---

## BlobCell

**One BLOB cell in a data grid.** Renders the cell as its sniffed mime type and size
(`image/png · 24 KB`) with a **Save** link, plus a **Preview** button that opens the
image in a `Modal` when the bytes are a previewable image.

- **Source:** [src/components/blob-cell.tsx](src/components/blob-cell.tsx)
- **Import:** `import { BlobCell } from "@/components/blob-cell";`
- **Client component:** yes — it holds the preview dialog's open state.

### Props

| Prop | Type | Notes |
|------|------|-------|
| `mimeType` | `string` | Sniffed from the bytes by the caller, e.g. `image/png`. |
| `byteLength` | `number` | `0` renders as *empty blob* with no actions — distinct from NULL. |
| `sizeLabel` | `string` | Human-readable size. Caller formats it (`formatByteSize`). |
| `buildUrl` | `(source, { download }) => string` | Builds the URL for the bytes. Keeps this component ignorant of any route. |
| `source` | `BlobCellSource?` | `{ tableName, columnName, rowId }`. **Omit and both actions render disabled** with a tooltip. |
| `isPreviewable` | `boolean?` | Caller's judgement: an image, under the caller's size cap. Preview only appears when true. |
| `className` | `string?` | Merged last. |

### The rule it exists to keep

**The bytes are never a prop.** A grid over a table with an image column would otherwise
carry a whole file per row — `sys_users.avatar`, `mus_albums.cover_image`. The grid is
handed a small descriptor instead, and this component points an `<img>` or a download
link at a serving route, so exactly one blob travels and only when asked for. Same
reasoning as the per-row image rule in [coding-guide.md](coding-guide.md); this is the
version for a grid that cannot know its columns in advance.

A module screen showing a *known* image column should keep using its own route and an
`<img>` directly — this is for the case where "there is a BLOB here" is all anyone knows.

### Why `source` is optional

Some blobs have no address. A `SELECT substr(data, 1, 10)`, a join's computed column, or
a view with no rowid produces bytes that cannot be fetched again, so the component shows
the type and size and disables both actions rather than offering a download that would
404. The SQL Explorer's Tables Explorer supplies a `source` (it browses real rows); its
Query tab does not.

**Used by:** the SQL Explorer's result and table grids
([view.tsx](src/app/(protected)/admin/sql-explorer/view.tsx)), served by
[/api/admin/sql-explorer/blob](src/app/api/admin/sql-explorer/blob/route.ts).

**Notes:** the actions are text buttons, not `Button` — they sit inside a table cell where
a real button's padding would set the row height, matching the existing "Open in SQL" /
"Truncate" text actions. They carry `max-lg:py-1` for a tappable box in the compact card
view without touching the desktop row height. The preview uses a plain `<img>` rather
than `next/image`: the bytes are an arbitrary DB cell behind an admin-only route, so
there is nothing for the optimiser to do.

---

## MultiFileDropzone

Drag-and-drop picker for **several** files at once, showing the chosen list with an ×
on each row.

A sibling of [`FileDropzone`](#filedropzone) rather than a flag on it. That one is
`onFile(file)` and holds no state, which is exactly right for its callers; widening it
to N files would have changed its callback shape for every one of them. This component
owns the *list*, because choosing several files is an editing exercise — drop some,
spot a wrong one, remove it, drop more — rather than a single event.

Like `FileDropzone` it never reads a file's contents; the caller decides how.

**Used by:** Household → HSA Tracker, the expense editor's receipt field ([household-hsa-editor.tsx](src/app/(protected)/modules/[slug]/household-hsa-editor.tsx)), where several dropped files are zipped into one archive on save; CSV Analysis → Import Files
([csv-multi-import-view.tsx](src/app/(protected)/modules/[slug]/csv-multi-import-view.tsx)); Video Library → Intake →
Upload several files ([video-library-intake-upload-many.tsx](src/app/(protected)/modules/[slug]/video-library-intake-upload-many.tsx)),
where each chosen video is uploaded to the intake folder in turn.

| Prop | Type | Notes |
|---|---|---|
| `files` | `File[]` | The current list. **Controlled** — the component stores no files of its own. |
| `onFilesChange` | `(files: File[]) => void` | The next list, after a drop/browse adds or an × removes. |
| `accept?` | `string` | Forwarded to the input, e.g. `".csv"`. |
| `label?` | `string` | Prompt inside the zone. |
| `disabled?` | `boolean` | |
| `dedupeByName?` | `boolean` | Default `true`. Refuses a file whose name is already listed — dropping one twice would import its rows twice under one source name. |
| `size?` | `"normal" \| "tall"` | Default `"normal"` (`min-h-24`). `"tall"` (`min-h-48`) is for a screen where dropping files **is** the task and the zone is a main target rather than one field of a form — the Document Library's editor, where it fills its own column. Opt-in, so the import screens keep the height they were designed around. |
| `className?` | `string` | Merged last. |

## FileUploaderZone

An attachment editor: the files a record **already holds**, above a dropzone for the
ones being added.

A wrapper around [`MultiFileDropzone`](#multifiledropzone) rather than a replacement for
it. That component owns the *pending* list — drop some, spot a wrong one, remove it,
drop more — and is already the picker the HSA editor and CSV import use. What it cannot
know about is the other half of an edit: files that are already stored somewhere, which
have an id, a size and a download link rather than a `File` object, and whose removal is
a server round-trip rather than a splice.

So this composes the two halves into the thing an editor actually needs, and leaves
`MultiFileDropzone` doing exactly what it already did. Reach for that one when nothing
is stored yet (an import screen); reach for this one when editing a record that already
has files.

Like both dropzones it **never reads a file's contents and never uploads anything** —
the caller decides what a removal means and when an upload happens.

**Used by:** Documents → New / Edit document
([documents-editor-view.tsx](src/app/(protected)/modules/[slug]/documents-editor-view.tsx)),
where the pending files are posted to a route handler after the document is saved.

- **Source:** [src/components/file-uploader-zone.tsx](src/components/file-uploader-zone.tsx)
- **Import:** `import { FileUploaderZone, type AttachedFile } from "@/components/file-uploader-zone";`

| Prop | Type | Notes |
|---|---|---|
| `attached` | `AttachedFile[]` | `{ id, name, byteSize, href }` — files already on the server. Empty renders no list at all rather than an empty box. |
| `onRemoveAttached` | `(id: number) => void` | Intent only. The caller confirms and talks to the server. |
| `pending` | `File[]` | The not-yet-uploaded list. **Controlled** — forwarded straight to `MultiFileDropzone`. |
| `onPendingChange` | `(files: File[]) => void` | |
| `maxFiles?` | `number` | Counts `attached` **and** `pending`. At the limit the dropzone disables itself and says so. |
| `maxFileBytes?` | `number` | Names any pending file that is over it, in red, before the upload is attempted. |
| `accept?` / `label?` / `disabled?` | `string` / `string` / `boolean` | Forwarded. |
| `size?` | `"normal" \| "tall"` | Forwarded to [`MultiFileDropzone`](#multifiledropzone). Default `"normal"`. |
| `className?` | `string` | Merged last. |

Both limits are a **courtesy, not the boundary** — the module's zod schema enforces them
server-side, because a client check is advice and a boundary check is the rule.

A stored file is rendered as a real `<a>`, not a button: opening one is navigation, and
a reader expects middle-click and "save link as" to work.

## PersonalToolbars

Renders every personal toolbar a reader should currently see, and mirrors the
`data-toolbar-<edge>` attributes that make the page reserve space for them.

- **Import:** `import { PersonalToolbars } from "@/components/personal-toolbar";`
- **Source:** [src/components/personal-toolbar.tsx](src/components/personal-toolbar.tsx)
- **Mounted once**, in the protected layout — app-wide chrome that outlives
  navigation, same as `FloatingHost`. Do not render it per page.

| Prop | Type | Notes |
|---|---|---|
| `toolbars` | `ResolvedToolbar[]` | Already filtered and resolved by `resolveToolbarsFor` on the server. The component applies only `fullModeOnly`. |
| `canEdit?` | `boolean` | Offers the ✎ shortcut into each bar's editor. **Admins only** — pass `isAdmin(currentUser)`. Defaults to `false`, so forgetting it hides an admin control rather than exposing one. A convenience, not a permission: the screen calls `requireAdmin()` itself. |
| `positions?` | `Record<number, ToolbarPosition>` | Where **this reader** has dragged each floating bar (migration 0153), by toolbar id. Absent means every floating bar opens at its default. A plain object, not the `Map` `parseToolbarPositions` returns — a `Map` is not serialisable across the server/client boundary. |
| `onMoveToolbar?` | `(id, position \| null) => Promise<unknown>` | Persists a drop. **Assign `saveToolbarPositionAction` directly — never wrap it in an arrow**, or serialising the closure fails at request time. Absent means a drag works for the session but is not remembered. |

**It is additive.** The navigation tree and the compact bottom bar are untouched;
this renders *beside* them and returns `null` when there is nothing to show, which
is the state of every install until an admin creates a toolbar. Nothing about where
you are belongs on one — see `design.md` → *Personal toolbars*.

**Why `fullModeOnly` is applied here rather than on the server:** a reader can pin
the compact layout on a wide window, and `useIsCompact()` is the one value the whole
app agrees on. Every other visibility rule (the admin's switch, the reader's hide
list, dropping rows whose menu item no longer exists) is applied server-side so the
first HTML is already correct.

**Icons come from the menu item's own slot.** A menu item id *is* an icon slot id,
so a shortcut shows whatever artwork that screen shows in the navigation tree,
including an admin's upload — with no extra wiring.

**The ✎ edit shortcut** is hidden at rest and revealed on hover or keyboard focus, so
it costs no space on a 44px bar; `@media (hover: none)` keeps it permanently visible
on touch, where hover never fires. It links to
`/admin/display-settings/toolbars?edit=<id>`, which opens that bar's editor directly.
Deliberately **not** a floating component — it is a control on an existing surface
scoped to one bar, not a new floating thing needing a reader-facing switch.

**A toolbar can float instead of docking** (migration 0153). The admin picks
`Floating` as the bar's Position, and from then on each reader drags it wherever they
like by the grip at its left end; where it lands is saved per reader, never per
household. Five things worth knowing before touching it:

- **A floating bar reserves no page space.** `occupiedEdges` never returns
  `floating`, so no `data-toolbar-floating` is set and `.app-main` pads for nothing —
  the bar is over the content by design. The filter in this component mirrors the one
  in `lib` and the two must agree, or the shell pads for an edge the server never
  reserved.
- **Only the grip starts a drag.** A press anywhere else on the bar is a press on a
  shortcut; a bar that moved when you reached for a link would be unusable. The grip
  carries `touch-none` so the browser does not claim the gesture for scrolling.
- **Position is a reader preference, not a column.** It lives in
  `sys_user_preferences` under `toolbar_positions`, beside the `toolbars_hidden` list
  and for the same reason — see migration 0153. Two readers on different screens
  cannot share one pixel position.
- **The drop does not revalidate.** The bar is already where the reader let go, so
  `saveToolbarPositionAction` only persists it; revalidating would re-render the
  layout per drop and make the bar jump. That is why the component keeps the dragged
  position locally and releases it only once the server's value agrees — don't
  "simplify" that into comparing the prop to the local value, which disagree by
  design after every drop.
- **It is still not a floating component.** It does not register in
  `FLOATING_COMPONENTS`: that list is for accessories owning a window and a puck, each
  with its own reader-facing switch, and a toolbar already has one in Account. Nothing
  about *where you are* may float, which is unchanged — a toolbar carries shortcuts.

The reader's escape hatch is **Account → Toolbars → Reset position**, which forgets
the saved spot so the bar opens at its default again.

**Border Weight and Chrome Style apply automatically**, from `globals.css` — the bar
is part of the app's frame, so it thickens and bevels with the header and the
navigation column. A floating bar borders on all four sides and casts a drop shadow,
because it has no edge to sit against; each chrome style's floating rule **restates
that shadow**, since `box-shadow` is one property and a bevel declaring it alone would
silently erase the lift. Nothing is set on the component for either. Two things not to
undo: don't add a `nav-raised-*` class (it fights the admin's bevel with a second
cast shadow), and don't set `background` — the admin's colour goes to
`--toolbar-surface` so the embossed gradient can tint it rather than being wiped.

**An optional background texture** (migration 0130) draws behind the shortcuts, from
the shared app texture library — the same pictures Configuration → App Texture feeds
to the dashboard and the modules. The admin picks one per bar in the toolbar editor.
Three things about it:

- **It goes to `--toolbar-texture-image` / `--toolbar-texture-opacity`, read by
  `.personal-toolbar[data-textured]::before` — never to `background-image`.** The
  `emboss` chrome style already paints its bevel gradient into that property, so a
  picture set there is erased on whichever chrome style is active. Same trap as
  `background` above.
- **The URL arrives fully built from `resolveToolbar`**, cache-buster included. The
  component never assembles one; `resolveToolbarsFor` needs the library passed in as
  `textures` to resolve a pointer at all, and a bar whose chosen picture has since
  been deleted resolves to no texture rather than a 404ing layer.
- **Opacity is per-toolbar, not the picture's own** — unlike a module's texture,
  which reuses the library row's tuning. A 44px bar shows so little of a picture
  that a full-page opacity reads as nothing; see migration 0130. It always tiles,
  for the same reason.


## TintPicker

**Source:** [src/components/tint-picker.tsx](src/components/tint-picker.tsx)

A row of round swatches: **Default**, then the shared tint palette from
[`@/lib/shared/tint`](src/lib/shared/tint.ts) — rose, amber, sage, ocean, indigo, slate.
Raises the chosen key; it never saves anything itself.

```tsx
import { TintPicker } from "@/components/tint-picker";

<TintPicker value={color} onChange={setColor} ariaLabel="Category colour" />
```

| Prop | Type | Notes |
|---|---|---|
| `value` | `TintColor \| ""` | The current key; `""` is Default. |
| `onChange` | `(color: TintColor \| "") => void` | Typed as the union so an arbitrary string can't reach an action. |
| `ariaLabel` | `string` | Names the radio group, e.g. "Card colour". |
| `disabled?` | `boolean` | Greys every swatch while a save runs. |
| `className?` | `string` | Merged last. |

**Used by:** the Clips editor and the Clips board's recolour card
([clips-editor.tsx](src/app/(protected)/modules/[slug]/clips-editor.tsx),
[clips-main-view.tsx](src/app/(protected)/modules/[slug]/clips-main-view.tsx)), and
Journal → Categories → Edit
([journal-taxonomy-view.tsx](src/app/(protected)/modules/[slug]/journal-taxonomy-view.tsx)).

**Notes:** a key is stored, never a hex — design.md → *Tinted surfaces*. The swatches use
the `clip-tint-*` classes in `globals.css`; that name predates the palette being shared
and is kept so stored Clips colours render unchanged. Adding a palette key means adding
it to `TINT_COLORS`, a `.clip-tint-<key>` hue class, and this component's two tables
(the `satisfies` makes the last one a compile error until done). Promoted from Clips'
`ClipsColorPicker` (migration 0172), which no longer exists.
