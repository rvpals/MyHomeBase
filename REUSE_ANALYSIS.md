# Reuse analysis — de-duplication and registry reuse

The analysis (Phases 1–3) and the log of what has been built from it (Phase 4).
Analysis date: 2026-12-08. **Progress last updated: 2026-12-08.** H1–H7 are on `main`
and released (`b0315a6`). **The High list is closed**: Min ruled H done as it stands.
H1 stage 2 and H2 stages B/C are not being pursued.

## Progress

| # | Proposal | State | Commit |
|---|---|---|---|
| H1 | Action errors: explained to the reader, recorded as ERROR | **Closed after stage 1**: shared pieces, plus `journal-actions`, `documents-actions`, `admin/todo/actions`. The other action files keep their private `toErrorResult`; convert one only when it is touched anyway | `5911da7` |
| H2 | `ModuleShell` | **Closed after stage A**: `tools-shell`, `expense-shell`. The other 12 shells, `home-shell` and `admin/layout` keep their copied chrome | `d429b74` |
| H3 | Shared taxonomy-combo store + CLI runner | **Done** | `2b67e09` |
| — | **Security: `resetAdminSettingsAction` had no guard** (found while doing H4) | **Fixed** | `28b3c0f` |
| H4 | One set of guards; actions reuse the guard's user | **Done** | `7f157c8` |
| H5 | `LocationPickerField` takes each screen's actions (fixes B2) | **Done** | `bb63076` |
| H6 | `readFileAsBase64` / `readFileAsText` | **Done** | `d6f8418` |
| H7 | `useDismissable` | **Done** | `38f3ed4` |
| M2 | `lib/shared/file-root.ts`: `errorCode`, `resolveInsideRoot`, `probeWritableFolder` / `checkWritableRoot`, `listChildFolders` | **Written**: Documents, HSA receipts, Video Library, Backup. Each keeps its messages, probe name and skip set; Backup still has no blank-root guard | — |
| M3 | `lib/shared/relative-path.ts` | **Written**: music and journal-photos delegate; the 4 cross-module importers (video roots, 3 code-test files) import it directly. Music's literal NUL byte is gone | — |
| M4 | `localDateTimeParts` in `lib/shared/date.ts` | **Written, built smaller than proposed**: parts instead of a `toLocalStamp` with separator flags, which couldn't express minutes-only or date-only. 7 callers; `journal/prefill` and `metadata-export` reuse `toIsoDateLocal` / `toLocalTimeLabel` | — |
| M5 | `isRealIsoDate` in `lib/shared/date.ts` | **Written, built smaller than proposed**: only the real-date check is shared (photo-magic, journal-photos schema + `isPlausibleDate`, HSA). The 9 shape-only regexes are left: each has its own message, so a shared one saves nothing | — |
| M6 | `EmptyState` | **Written**: the 16 exact copies of two layouts (`page` = `rounded-xl p-8`, `card` = `rounded-md p-4`) in Classroom attendance and Investments. Other radii/paddings left, so nothing looks different | — |
| M7 | `TextureTileGrid` | **Written, built smaller than proposed**: the None tile + thumbnail grid only. The doc was wrong that the toolbars copy always shows its slider; the three copies' headings, empty text and sliders differ, so each keeps its own | — |
| M10 | Reuse `ViewModeSwitch` | **Written**: Daily Glance Measure by (both copies), AI Export Format, Classroom register List/Card, all `compact="segments"`. Journal filter AND/OR and the location picker's source switch left (a value, and two panels). Visible: they take ViewModeSwitch's look and inline label | — |
| M14 | `gainToneClass` + `M/stock-format.ts` | **Written**: 12 tone copies (each keeps its zero rule), and the two Tax Lots views' five formatters | — |
| M16 | `requireModulePage` + `firstParam` | **Written**: the four module pages, and 40 first-element reads in the two page files | — |
| M19 | `chart-chrome.ts` | **Written**: line, XY and candle charts. Bar and pie left (different frame) | — |
| M11 | Reuse `BulkConfirm` | **Written**: the 7 `window.confirm`s on a ticked selection (System Messages, Visits, Rosters, Clips bin, Expense sign + delete, Gallery favorites). Single-item confirms and "Empty the bin" left | — |
| M12 | Reuse `messageOf` in the CLI | **Written**: 20 places in 14 command files | — |
| M17 | Outside-service request timeout | **Written, built differently from proposed**: no `fetchWithTimeout` wrapper (9 clients already use `AbortSignal.timeout`). Instead a configurable `http_request_timeout_seconds` setting (migration 0204, Application configuration), **default 0 = no timeout**, read per request by the 6 clients that had none. `icon-fetch` moved onto `AbortSignal.timeout` | — |
| M18 | `DataGridCompact` uses the shared sort/search | **Written**: fixes B6 | — |
| M1 | `imageResponse` (`src/app/api/image-response.ts`) | **Written**: 20 image routes plus the 3 old helpers as wrappers; 17 of those routes gain `nosniff`. Downloads, attachments, receipts and the zip left | — |
| M8 | `SoundToggle` + new `GameOverPanel` | **Written**: 12 games' sound buttons and 5 game-over panels. The doc was wrong that `GameOverPanel` existed; it was created. Mahjong's emoji toggle left. Fixes **B1** in full, including Minesweeper flag mode, Sudoku notes mode and `DataGrid`'s Select toggle | — |
| M9 | `NumberField` blur commit | **Closed, no change**: the premise was wrong, `NumberField` already commits on blur. Moving the bare inputs onto it would add steppers and silent clamping | — |
| M13 | Reuse `useStoredValue` | **Written**: 13 keys in 10 files. The hook gained an in-memory fallback so a toggle still works when storage is blocked. Left: chess prefs, chart toolbar, `DataGrid`, nav-tree scroll, the Journal jump-date format (already read synchronously on a client-only sheet) | — |
| M15 | Reuse `parseUtcStamp` | **Written**: the 3 `formatWhen` copies and the 2 `parseStampMs` copies (one now imports the other) | — |
| L1 | `useFloatingSlot` | **Written**: clock, calculator, scratchpad (the scratchpad still flushes before close/minimize) | — |
| L2 | `SectionIcon` + `groupSectionRuns` (`section-nav-shared.tsx`) | **Written, smaller than proposed**: `NavTree` and `SectionStrip`. The dropdowns left; since H7 they're ~3 lines on `useDismissable` | — |
| L3 | `formatCoords`, `formatClock` (`src/components/format.ts`) | **Written**: 3 + 3 copies; two shared components no longer import from an admin screen. `plural` left (3 one-word copies); CLI `formatClock` differs | — |
| L4 | `LazyLocationMap` / `LazyLocationMapTall` | **Written**: 4 screens, placeholders kept at their heights | — |
| L5 | `IMAGE_UPLOAD_MIME_TYPES` | **Written**: account and recipes `accept`s; `ALLOWED_AVATAR_MIME_TYPES` is an alias | — |
| L6 | Journal import uses `CsvMappingTable` | **Written**: fixes duplicate CSV headers colliding; takes the registry table's look | — |
| L7 | `lib/shared/range.ts` | **Written**: moved with its test; `music/range.ts` re-exports, Video imports shared | — |
| L8 | `lib/shared/html.ts` `escapeHtml` | **Written**: journal reports (re-exported) and the startup-failure page | — |
| L9 | `graph-canvas-theme.ts` | **Written, smaller than proposed**: `useThemeColors` + 7 constants. The two `GraphList`s differ in markup and wording and are left | — |
| B1, B2, B6 | | **Fixed**: B1 by M8, B2 by H5, B6 by M18 | — |
| B3 | CLI pooled-import label names | **Written**: `create` takes the label column names from `planPooledImport` instead of re-deriving them | — |
| B5 | Clips entry-clips overlay | **Written**: now a `Modal` | — |
| B7 | File uploader at `maxFiles` | **Written**: `MultiFileDropzone` gained `maxFiles` — adding stops at the limit, × still works, an overshooting drop is trimmed with a note | — |
| B8 | `FileDropzone` Space key | **Written**: `preventDefault` on Space/Enter | — |
| B9 | `parseFlags` bare switches | **Written**: a flag followed by a flag (or nothing) is `""` and consumes nothing; first `src/cli` test | — |
| B10 | Pollers and debounced previews | **Written**: two pollers skip a tick while a request is out; three previews drop replies that arrive after a newer request | — |
| B4, B11–B16 | | Not started. Plan written; B11's question (a read-only check for existing Journal case-duplicates) is still open | |

**Gates, last full run 2026-12-08** (working tree = all of the above, plus Min's
unrelated uncommitted edits):

| Gate | Result |
|---|---|
| typecheck | pass |
| lint | pass: 0 errors; 68 warnings, all from before this work |
| lib-boundary | pass |
| unit tests (`vitest --pool=vmThreads`, all 457 files) | **3 failed / 10,031 passed**. All 3 are in `src/lib/code-test/dependency-checks.test.ts`, which this work never touched (see **B16**) |
| migration dry-run | not run: no migration changed |
| browser smoke | never run (Min's rule) |

**Not verified on screen yet:**
- Tools and Expense chrome (H2).
- The System Log tab's ERROR badge, and a failed action's toast and ref (H1).
- A non-admin's place search in Journal bulk edit (H5).
- One icon upload and one CSV import (H6).
- Dismissing each kind of popover (H7).
- The two `*-combos` CLI commands (H3).

**Shipped:** released in `b0315a6`, the security fix included. **Next: the Medium list.**

---

**How this was produced:**
- Four read-only sweeps, each over a different area:
  - UI under `src/app/`
  - `src/lib/` + `src/cli/` + `src/app/api/`
  - the registry `src/components/` itself
  - server actions, shells and pages
- A script that built the registry inventory (Appendix A).
- The headline claims were re-checked by hand: diffs, greps and JSX call-site counts.

Line numbers drift. Re-check every `file:line` before building, as `CLAUDE.md` says.
`M/` = `src/app/(protected)/modules/[slug]/`. `P/` = `src/app/(protected)/`.

---

## Phase 1 — Codebase and registry map

**Stack.**
- Next.js App Router + TypeScript, Tailwind with theme tokens (`design.md`).
- SQLite via better-sqlite3.
- Vitest for `src/**/*.test.ts` only, in a node environment. Per memory, it has to run with `--pool=vmThreads`.
- Playwright smoke. Per memory, it is never run.

**Size.** About 2,230 TS/TSX files.

**Layering** (`ARCHITECTURE.md`):
- All logic lives in `src/lib/<domain>/`: `types`, `schema` (zod), use-cases, `repository`, `ports`, `index`.
- `src/app/` and `src/cli/` are peer presentation layers.
- `src/lib` may not import `react` or `next`; this is enforced by `check:lib-boundary`.
- Every exported server action authorises on its first line.

**The registries that exist:**

| Registry | Where | Documented in | Notes |
|---|---|---|---|
| UI components and hooks | `src/components/` (about 150 files) | `components.md` (7.8k lines, about 150 entries) | No barrel/index file; each component is imported by path. Template: `_component-template.tsx`. |
| Pure library helpers | `src/lib/shared/` (19 modules) | inline doc comments | Each has a colocated test except `taxonomy-graph`, `taxonomy-tree` and `word-tokens`. |
| CLI helpers | `src/cli/parse-flags.ts`, `src/cli/error-message.ts` | `CLI_registry.md` | `parse-flags` has 51 importers. |
| Route guards | `P/require-access.ts`, `src/app/api/route-access.ts` | `CLAUDE.md`, `ARCHITECTURE.md` | |
| Module registry | `DEFAULT_MODULES`, `P/module-sections.ts` | `modules.md` | |

**Coverage facts that shape Phase 4:**
- **Zero component tests and no Storybook.** `vitest.config.ts` collects only `*.test.ts`, and there is no jsdom or testing-library.
- So characterization tests are possible only for logic moved into `src/lib`. A UI refactor can be checked only by typecheck/lint and by Min looking at it.
- Adding component tests would mean adding dependencies (jsdom + @testing-library/react, both free). That is a separate decision; it isn't assumed below.

The full inventory (every `src/components` file, its exports, JSX call sites, importers, test and registry heading) is in **Appendix A**. `src/lib/shared` exports are in **Appendix B**.

---

## Phase 2/3 — Ranked proposals

Each proposal has one action: **Reuse** as-is, **Enhance** an existing component, **Create** a new one, or **Leave** alone.

None of these needs a migration, a `DEFAULT_MODULES` change, an icon slot or a new dependency.

### High priority

#### H1. Create `src/lib/shared/action-result.ts`: `ActionResult`, `toErrorResult`, `errorMessage`
- **Status (2026-12-08): approved and enhanced. Stage 1 is done (`5911da7`); stage 2 is not started.**
  - What was built instead of the sketch below: `classifyError` (user / system / bug), `failureResult`, an always-on System Log **ERROR** kind, `reportClassifiedError`, and `src/app/(protected)/action-errors.ts` → `actionErrorReporter(source)`.
  - `errorMessage` was dropped. A bug's ref only means something once it is logged, so there is deliberately no shortcut that skips the log.
  - Stage 1 converted `journal-actions`, `documents-actions` and `admin/todo/actions`. Stage 2 covers the other 39 files. `journal-calendar-import-actions` stays as it is on purpose.
  - The rules are in `coding-guide.md` → *Server actions: how a failure reaches the reader and the log*.
- **Evidence:**
  - `export interface ActionResult { ok: boolean; error?: string }` is declared in **37 files**.
  - A private `toErrorResult(error, fallback)` exists in **43 files**.
  - Variants: `toMessage` in `M/attendance-actions.ts`, `M/exam-actions.ts`; `toError` in the journal-person and journal-report actions; `messageOf` in `lib/camera-roll/sort.ts:407`, `lib/household/hsa.ts:46`, `lib/code-test/report-format.ts:52`; `errorMessage` in `lib/stock-positions/stock-positions.ts:182`.
  - The inline `error instanceof Error ? error.message : "…"` appears about 154 times in 84 action files.
  - Similarity: very high.
- **API:**
  ```ts
  export interface ActionResult { ok: boolean; error?: string }
  export type ActionResultOf<T> = ActionResult & Partial<T>;
  export function errorMessage(error: unknown, fallback: string): string;
  export function toErrorResult(error: unknown, fallback: string): ActionResult; // { ok:false, error: errorMessage(...) }
  ```
- **Location:** `lib/shared`, because it is pure TS and also usable from `lib` and the CLI.
- **Replaces:** the 37 interface declarations and the 43 private helpers. Each file keeps its own fallback string.
  - The ~154 inline expressions are migrated only in files that are touched anyway.
- **Behaviour:** identical, provided each file's fallback text is preserved. Some copies trim or prefix; those are flagged during the swap.
- **Deliberately excluded:** a `runAction(guard, fn)` wrapper.
  - 259 actions call the guard inside `try`, so a denial comes back as `{ok:false}`. Others call it before `try`, so it throws.
  - Unifying the two would change auth-failure behaviour. That is a separate decision.
- **Benefit / risk:** about 300 LOC. The type-only change is safe; the blast radius is wide but mechanical.
- **Tests:** a new `action-result.test.ts` covering Error, a string, unknown input, and the fallback.
- **Registry:** add it to `ARCHITECTURE.md`'s shared list and to `coding-guide.md` (server-action section).
- **Priority: High.**

#### H2. Create a module-shell helper, and use the `navTree.links` that is already computed
- **Status (2026-12-08): approved. Stage A is done (`d429b74`); stages B and C wait on a by-eye check of Tools and Expense.**
  - Built so far: `src/app/(protected)/module-shell.tsx` (`ModuleShell` + `toSectionNodes`), and `moduleTextureLayer` in `lib/app-texture` with a characterization test.
  - `tools-shell` and `expense-shell` are converted.
  - Stage B: the other 12 shells. Stage C: `home-shell` and `admin/layout` read `navTree.links`.
  - Decisions: keep the `XShell` wrappers; move the texture logic into `lib`; include stage C; update the `CLAUDE.md` shell rule.
- **Evidence:**
  - The 15 `*-shell.tsx` files (2,142 lines) are server components.
  - Once module names are normalised, `tools-shell` and `expense-shell` differ by **14 diff lines**.
  - The identical block: load user → `viewportPinned` cookie → `links` via `getAccessibleModules(listModules…)` → `getNavTreeData` → `getModuleBySlug` → texture resolution → `<TwoTierShell …>` with about 20 props → `data-app-texture` wrapper. Canonical form: `M/tools-shell.tsx:33-146`.
  - `getNavTreeData` already returns `links`, built identically (`P/nav-tree-data.ts:113-119`), but no caller reads it. Every shell recomputes it.
  - `toSections()` in `P/module-sections.ts:117-132` is the shells' flat section map, and it isn't exported.
- **What varies between shells:**
  - the slug
  - the fallback name and icon
  - `iconNamespace`: three shells deliberately use something other than the slug (gallery, code-library, video-library)
  - the `sections` builder: flat in 10 shells, grouped in journal/household/classroom/video-library
- **API:**
  ```tsx
  // P/module-shell.tsx (server component; presentation layer, uses next/headers)
  <ModuleShell slug={TOOLS_SLUG} fallbackName="Tools" fallbackIcon="wrench"
               iconNamespace="tools" sections={(isAdmin) => SECTIONS.map(...)}>
    {children}
  </ModuleShell>
  ```
  `sections` is a function of `isAdmin`, so Household can keep its admin-only Configuration node.
- **Replaces:** all 14 module shells. `home-shell.tsx:64-120` and `admin/layout.tsx:54-68` only reuse the user/links/navTree half, through an exported `loadShellChrome()`.
- **Behaviour:** must stay identical. Keep in particular:
  - Household's admin-only node
  - video-library's groups-first ordering
  - each module's texture handling
- **Benefit / risk:**
  - Saves about 1,300–1,500 LOC and removes the copy-chain, where each shell's header comment cites a different file it "mirrors".
  - Medium risk, because every module's chrome passes through it and only by-eye checking covers it.
- **Registry and docs:**
  - `components.md` (new ⚑ route-local entry or a TwoTierShell subsection)
  - `modules.md` step 7
  - `CLAUDE.md` line "copy the four lines from `journal-shell.tsx`" (it would become "render `ModuleShell`")
  - `design.md` *Adding a UI element to the shell*
- **Priority: High.** Suggestion: do it in two commits, first two flat shells, then the rest.

#### H3. Enhance the shared combo helpers: one generic combo/taxonomy repository and use-cases for documents and video-library
- **Status (2026-12-08): approved and done (`2b67e09`). Stage A was the library, stage B the CLI.**
  - Stage B: `src/cli/taxonomy-combos-command.ts` (`runTaxonomyCombosCommand`). The two CLI files are about 25 lines each, and their help text and output are unchanged.
  - New module `src/lib/taxonomy-combo-store/`: the port, the use-cases, `SqliteTaxonomyComboStore(db, "doc" | "vid")`, `FakeTaxonomyComboStore`, and a SQL test over both prefixes.
  - Documents and Video Library keep their names as aliases; their repositories and fakes delegate to the shared ones.
  - Stage B: the CLI.
  - Left out on purpose: Journal's combos, the `*-combo-actions.ts` files, and the icon routes.
  - Corrected estimate: about 300 lines net, not 600. The `combos.ts` pair were alias files all along.
- **Evidence:**
  - `lib/documents/combos.ts` and `lib/video-library/combos.ts` are 29 lines each and differ only in names.
  - `lib/documents/taxonomy-combos.ts` and `lib/video-library/taxonomy-combos.ts`: 98 lines each, **12 diff lines** after renaming.
  - Repository combo code: `documents/repository.ts:1389-1560` vs `video-library/repository.ts:1154-1325`, about 170 lines differing only in the `doc_`/`vid_` prefix.
  - Taxonomy list/delete/icon code: documents 569-680 vs video-library 578-690.
  - CLI: `cli/documents-combos.ts` vs `cli/video-library-combos.ts`, 235 lines each, 44 diff lines.
- **API:** extend the existing `lib/shared/taxonomy-combos.ts`, so no parallel module is created:
  ```ts
  export interface TaxonomyComboRepository { listCombos(); saveCombo(); deleteCombo(); listGroups(); ... }
  export function createTaxonomyComboUseCases(repo: TaxonomyComboRepository): {...}
  export function createSqliteComboRepository(db, { tablePrefix: "doc" | "vid" }): TaxonomyComboRepository
  ```
  Existing exports stay unchanged. Both domain `index.ts` files re-export as now, so domain callers don't change.
  The CLI gets one `runComboCommand(domainLabel, useCases, args)`.
- **Leave out for now:** journal's older copy (`journal/taxonomy-combos.ts:41-84`, `journal/schema.ts:633-660`). It differs in behaviour: `description` isn't trimmed. Folding it in would change saved data.
- **Benefit / risk:**
  - About 600 LOC.
  - The SQL moves into a shared factory, so the table-name interpolation needs care. It must be whitelisted, never caller strings.
  - Risk is medium; it is covered by lib tests.
- **Tests:** characterization tests against an in-memory SQLite, run on *both* prefixes before the move. Existing domain tests must stay green.
- **Priority: High.**

#### H4. Reuse the existing guards: drop the private `requireAdmin`/`requireUser` copies
- **Status (2026-12-08): approved and done.** The security fix is `28b3c0f`; the rest of H4 is `7f157c8`.
  - **Security fix:** `resetAdminSettingsAction` had no guard at all and now opens with `requireAdmin()`.
  - All seven private guard copies are gone; their files import the shared guards from `require-access.ts`.
  - The photo-archive helpers now return the guard's real refusal instead of "Not signed in.".
  - The six preference actions authorise on their first line.
  - About 20 module actions reuse the user their guard returned, rather than reading the session again. Their unreachable "sign in" branches are removed.
  - A TypeScript-parser sweep over all 101 action files shows every export authorises first. The exceptions are the deliberate ones: login, the toolbar reset that delegates, and the about actions.
- **Evidence:** `require-access.ts`'s header says the admin files "now share this one". They don't:
  - `P/admin/actions.ts:331`: private `requireAdmin`, 31 calls, no import of `require-access`.
  - `P/admin/background-tasks/actions.ts:59`: private `requireAdmin`.
  - `P/admin/user-management/actions.ts:34`: `getActingAdminId`.
  - `P/account/actions.ts:58-67`: `getActingUser` / `getActingUserId`.
  - `M/music-actions.ts:77`: a private `requireUser` that shadows the shared one.
  - `security-actions.ts` and `widgets/actions.ts` import the shared guard as `requireAdminUser` *and* define a private `requireAdmin`.
- **Action:** Reuse as-is. Swap each private guard for the shared one, and move it to the first line, as `CLAUDE.md` requires.
- **Behaviour difference:**
  - Denial messages change ("Administrators only." vs "Only an admin can …").
  - Some private copies return `void` where the shared guard returns the user, which matters for callers that need the id.
  - The swap is checked per file.
- **Benefit / risk:** small LOC saving, but it gives one auth path and enforces the project rule. Low risk.
- **Priority: High.** This is policy compliance, not cosmetics.

#### H5. Enhance the admin `LocationPickerField` with action props, and delete the journal fork (fixes an auth bug)
- **Status (2026-12-08): approved and done (`bb63076`).**
  - The field moved to `src/components/location-picker-field.tsx`, with required `searchPlaces` and `reverseGeocode` props. It imports no actions.
  - Admin → Locations passes the admin actions. Every Journal caller passes the Journal's, which fixes **B2**: the bulk-edit dialogs are open to any Journal user.
  - `journal-location-field.tsx` is deleted.
  - Registered in `components.md`.
- **Evidence:**
  - `M/journal-location-field.tsx` (180 lines) is an older copy of `P/admin/locations/location-field.tsx` (228 lines).
  - Journal's `M/journal-entries-bulk-edit.tsx:31` and `M/journal-entries-bulk-overwrite.tsx:43` import the **admin** copy.
  - That copy calls `searchPlacesAction` / `reverseGeocodeAction`, which run `requireAdmin()` (`admin/locations/actions.ts:291,305`).
  - So a non-admin Journal user's place search on those screens is denied.
- **API diff:** additive only. Defaults keep the current admin behaviour:
  ```diff
   interface LocationPickerFieldProps {
     ...
  +  searchPlaces?: (q: string) => Promise<GeoSearchResult>;      // default: admin searchPlacesAction
  +  reverseGeocode?: (lat: number, lng: number) => Promise<ReverseGeocodeResult>; // default: admin reverseGeocodeAction
   }
  ```
- **Affects:**
  - The admin location screens are unchanged (they use the defaults).
  - The journal bulk-edit and bulk-overwrite screens, plus the journal-location-field callers, pass the journal actions (`M/journal-actions.ts:1013,1026`).
  - `P/account/location-field.tsx` is documented as a deliberate third copy. Leave it.
- **Benefit / risk:** about 170 LOC, and the bug is fixed. Low risk.
- **Priority: High.**

#### H6. Create `src/components/read-file.ts`: `readFileAsBase64`, `readFileAsText`
- **Status (2026-12-08): approved and done (`d6f8418`).**
  - 17 copies replaced: 10 base64, including `journal-shared`'s exported one, and 7 text.
  - Each failure message is preserved through `{ message, preferReaderError }`.
  - CSV multi-import's `files.map(readFileAsText)` became an arrow, because `map` would have passed the index as the options argument.
  - `household-recipes-view` is left alone on purpose.
  - Registered in `components.md`.
- **Evidence:**
  - Base64 reader, 9 copies:
    - `P/admin/locations/metadata/view.tsx:50`
    - `M/attendance-actions-view.tsx:392`
    - `M/expense-accounts-view.tsx:105`
    - `M/stock-accounts-view.tsx:40`
    - `M/video-library-editor-view.tsx:106`
    - `M/clips-editor.tsx:596`
    - `M/exam-grader-view.tsx:581`
    - `src/components/taxonomy-manager.tsx:90`
    - `src/components/taxonomy-combo-manager.tsx:87`
  - Text reader, 7 copies:
    - `M/attendance-roster-import-view.tsx:39`
    - `M/csv-analytics-view.tsx:1130`
    - `M/csv-multi-import-view.tsx:31`
    - `M/expense-import-view.tsx:23`
    - `M/journal-import-view.tsx:47`
    - `M/stock-import-view.tsx:109`
    - `src/components/csv-import-panel.tsx:209`
  - High similarity.
- **Location:** `src/components/`, not `lib`. `FileReader` is browser-only, so the CLI couldn't call it anyway.
- **API:** `readFileAsBase64(file, errorMessage?)` and `readFileAsText(file, errorMessage?)`, each returning a `Promise<string>`.
- **Variation to keep:**
  - Each copy's error text, passed as an argument.
  - Two `fileToBase64` copies use `String(reader.result)` without `?? ""`; the outcome is the same for a successful read.
  - `csv-multi-import-view` puts the file name in its error.
- **Benefit / risk:** about 100 LOC. Low risk.
- **Registry:** a `components.md` entry.
- **Priority: High** (many instances, trivial risk).

#### H7. Create `useDismissable(ref, open, onClose)`
- **Status (2026-12-08): approved and written. Gates pass (typecheck, lint with no new warnings, lib-boundary). Not yet committed.**
  - `src/components/use-dismissable.ts` replaces 10 copies: the 7 listed here, plus `stock-favorites-menu`, `stock-ticker-search` and `journal-calendar-view`.
  - Each copy's `touch` / `escape` behaviour is kept exactly. `nav-menus`' `useDropdown` is now built on the hook.
  - Registered in `components.md`.
- **Evidence:** the outside-click + Escape effect appears in 7 registry files:
  - `chart-toolbar.tsx:122-138`
  - `icon-select.tsx:134-146`
  - `music-sleep-timer.tsx:72-88`
  - `nav-menus.tsx:65-80` (its `useDropdown` already wraps it)
  - `nav-tabs.tsx:138-151`
  - `section-strip.tsx:138-151`
  - `token-picker.tsx:121-133`
- **Variation (flag, don't silently unify):**
  - nav-menus, nav-tabs and section-strip listen for `mousedown` only.
  - The other four also listen for `touchstart`.
  - Option `{ touch?: boolean }`, default `true`. The three mousedown-only callers pass `false`, which preserves their behaviour exactly.
- **Location:** `src/components/use-dismissable.ts`. `nav-menus`' `useDropdown` is rebuilt on top of it.
- **Benefit / risk:** about 80 LOC. Low risk.
- **Registry:** a `components.md` entry.
- **Priority: High.**

### Medium priority

| # | Action | What | Instances (re-check lines) | Benefit / risk, and differences to keep |
|---|---|---|---|---|
| M1 | **Create** `src/app/api/binary-response.ts` (`imageResponse(bytes, mime, {cache})`) | Merge the 3 near-identical helpers (`documents/icon-response.ts`, `journal/icon-response.ts` with its SVG sandbox, `video-library/image-response.ts`) and the 25 hand-built `new NextResponse(new Uint8Array(…))` icon routes, e.g. `api/expense/categories/[name]/icon/route.ts:13-31`, `api/stocks/accounts/[id]/icon/route.ts:10-29` | 28 | About 250 LOC. **Behaviour change:** 18 routes currently omit `X-Content-Type-Options: nosniff`. Adding it is a security improvement but still a change, so it needs approval. Cache-Control stays per route (300 / 3600 / 86400 / 1y / no-store). Must live in `src/app`, because `NextResponse` is `next`. |
| M2 | **Create** `src/lib/shared/file-root.ts` | `listFolders`, `checkRoot`, `resolveInside`, `errorCode` from `documents/file-store.ts:189-238`, `household/receipt-store.ts:106-154`, `video-library/file-store.ts:217-263`, `backup/file-store.ts:25,119-141` | 4 stores × 4 helpers | About 150 LOC. **Keep each `SKIPPED_FOLDERS` list per caller.** They differ: camera-roll adds `$recycle.bin`; video-library and code-test add `#snapshot`. Backup lacks the empty-root guard; flag it and keep its behaviour unless you approve adding the guard. Lib tests: characterization on a temp dir first. |
| M3 | **Create** `src/lib/shared/relative-path.ts` | `music/paths.ts:16-75` ≡ `journal-photos/paths.ts:28-97` (normalise / isSafe / resolve / normaliseRoot). `lib/video/roots.ts` already imports music's. | 2 identical + 1 cross-domain importer | About 50 LOC. Fixes the cross-domain import. Stale comment ("unlike music, a SPACE IS LEGAL"). `music/paths.ts` has a literal NUL byte; write `"\0"`. |
| M4 | **Enhance** `lib/shared/date.ts`: add `toLocalStamp(date, {dateSep,timeSep,joiner})` | Hand-padded local stamps: `backup/attachment-backup.ts:29-35` ≡ `backup/database-backup.ts:23-29`, `csv-analytics/sql-builder.ts:227`, `expense/auto-import.ts:62`, `settings/settings.ts:54`, `startup-failure/page.ts:24`, `cli/chess.ts:380`. `journal/prefill.ts:100-112` and `journal/metadata-export.ts:312-317` re-implement `toIsoDateLocal` / `toLocalTimeLabel` exactly; those two are **Reuse**. | 9 | About 50 LOC. Additive. Each caller's separators are kept, so the strings come out byte-identical. Add a test per format. |
| M5 | **Enhance** `lib/shared/date.ts`: `isoDateSchema` and `realIsoDateSchema` | About 12 domain copies of `z.string().regex(/^\d{4}-\d{2}-\d{2}$/)`. Real-date refinements: `photo-magic/schema.ts:10-18` ≡ `journal-photos/schema.ts:14-20`, `household/hsa-schema.ts:74-82` | 15 | About 40 LOC. **Do not make the regex-only ones strict in this pass.** They accept `2026-02-31` today. Each domain keeps its message through `.regex(…, msg)` or a parameter. |
| M6 | **Create** `src/components/empty-state.tsx` (`<EmptyState padding="sm|md|lg">`) | Dashed empty box, about 20 instances, padding variants p-8 / p-6 / p-4 / px-3 py-6 / text-xs. Examples: `M/attendance-report-view:180,185,192`, `M/video-library-*-view` (5), `M/stock-dashboard-view:39,447,560`, `M/journal-saved-locations-view:190,237` | about 20 | 2–3 LOC each, so the gain is consistency rather than lines. Visual. Max 2 props (`padding`, `children`). |
| M7 | **Create** `src/components/texture-picker.tsx` | "None" tile + thumbnail grid + Strength slider, copied near-verbatim (comments included): `P/admin/configuration/texture/nav-texture-control.tsx:106-180`, `P/admin/display-settings/toolbars/view.tsx:174-250`, `M/journal-preferences-view.tsx:682-745` | 3 (+2 looser: module-texture-control, music-texture-control; **leave those**) | About 80 LOC. Differences: the toolbars copy has no `disabled` and always shows the slider (default 0.15). Expose `disabled?` and `alwaysShowStrength?`. |
| M8 | **Create** `src/components/sound-toggle.tsx`; **Reuse** for game-over panels via `GameOverPanel` | `soundOn` + an identical Button in 13 game views (2048, arrows, battleship, blackjack, bridge, chess, mahjong, mahjong-match, minesweeper, pacman, pictionary, sudoku, tetris). Game-over panel: minesweeper:458, sudoku:635, tetris:703, battleship:625, blackjack:561 | 13 + 5 | Fixes bug **B1** (below) in one place. Sound state stays unpersisted, as today. Battleship's extra `saveNote` goes in a `children` slot. |
| M9 | **Enhance** `NumberField`: add `commit?: "change" \| "blur"` (default `"change"`, today's behaviour) | Bare `<input type="number">` for bounded integers, about 20: admin application controls (cull-cap:77, upload-cap:91, document-limits:102,124, system-log:140), `admin/configuration/backup/view.tsx:292`, `admin/background-tasks/view.tsx` ×5, `M/journal-preferences-view:370,432,461`, `M/exam-maker-view:353,382`, … | about 20 | These callers keep **text** state on purpose, so "5" on the way to "500" with min 100 isn't snapped. NumberField clamps on every change. With `commit="blur"`, plus an `aria-invalid` hint, they can migrate without changing behaviour. Existing NumberField users are unaffected. Decimal fields and recipe rating: **leave**. |
| M10 | **Reuse** `ViewModeSwitch` | Hand-rolled `aria-pressed` segmented controls: `M/attendance-home-view:528-543`, `M/stock-daily-glance:375-395` + `:432-450` (the same block twice), `M/stock-ai-export-view:250-265`, `M/journal-filter-builder:267-280`, `M/journal-location-picker:233-250` | 6 | **Leave** the two journal-calendar ones: their 44px compact buttons don't suit ViewModeSwitch's narrow-screen `<select>`. Visual. |
| M11 | **Reuse** `BulkConfirm` | `window.confirm` on a ticked selection: `P/admin/system-messages/messages-tab.tsx:132` (its locked-row note is exactly BulkConfirm's `caveat`), `visits-tab.tsx:164`, `M/attendance-rosters-view:290`, `M/clips-recycled-view:89`, `M/expense-transactions-view:773,797`, `M/gallery-fav-photos-list:205` | 7 | This is a UX change (native dialog → modal), but it is the documented rule. About 55 single-item `window.confirm`s are sanctioned; **leave** them. |
| M12 | **Reuse** `cli/error-message.ts` `messageOf` | 21 inline `error instanceof Error ? … : String(error)` in CLI files (browse-csv, browse-sqlite, documents-*, journal-*, tax-lots ×4, video-library*, play-queue, scan-music, …) | 21 | **Output change:** ZodErrors print as readable messages instead of raw JSON. This is an improvement, but it is visible. |
| M13 | **Reuse** the shared `useStoredValue` (`src/components/use-stored-value.ts`) | Mount-effect localStorage copies: `M/clips-main-view:111-135`, `M/games-arcade-view:101-120`, `M/attendance-home-view:289-298`, `P/admin/locations/manager/view.tsx:932-1012` (3 keys), `M/game-chess-view:510-555`, `M/game-pacman-view:375-395`. Hand-rolled `useSyncExternalStore` copies: `M/code-library-view-mode.tsx:51-95`, `M/video-library-main-view.tsx:66-141`, `M/journal-calendar-view-compact.tsx:75-141`. In the registry: `chart-toolbar:305-323`, `nav-tree:517,538`, `two-tier-shell:159-166`, `data-grid:319-332`, `ticker-viewer` ×2 | about 15 | Removes a lint-suppressed one-render flash. **Behaviour:** the stored keys and JSON shapes must stay byte-identical, or users lose saved state. `video-library-main-view.tsx` has uncommitted edits in the tree; do it last or skip it. |
| M14 | **Create** a route-local `M/stock-format.ts`; **Create** `gainToneClass` in `src/components/gain-tone.ts` | `M/stock-tax-lots-view.tsx:60-90` ≡ `M/stock-tax-lots-multi-view.tsx:33-60`, byte-identical formatters. `gainClass` / `moveClass` / `toneFor` have 11 copies: `P/home-systems-widget:161` and `M/stock-*` (×9) | 2 identical + 11 | About 75 LOC. **The copies don't agree:** four show 0 as green; the others show 0 as muted; `toneFor` uses `text-ink`. So it needs `gainToneClass(n, { zero: "gain" \| "muted" \| "ink" })`, with each caller passing its current choice. **Leave** `expense-analysis changeClass`: it is inverted on purpose. |
| M15 | **Reuse** `parseUtcStamp` / `UtcTime` | Identical `formatWhen` in `P/admin/system-messages/messages-tab.tsx:58`, `M/clips-recycled-view.tsx:35`, `src/components/message-queue.tsx:53`. Identical `parseStampMs` in `lib/scheduled-jobs/history.ts:23-30` and `active-tasks.ts:67-73` | 5 | The shared parser is **stricter**: it rejects non-matching strings where these fall through to `Date.parse`. Confirm the stored formats before swapping. |
| M16 | **Create** `requireModulePage(slug)` + `firstParam(v)` in `P/require-access.ts` | Page-side twin of `routeModuleAccess`: `M/page.tsx:233-240`, `[section]/page.tsx:574-581`, `entries/[id]/page.tsx:40-47`, `saved-locations/[id]/page.tsx:34-43`. `Array.isArray(x)?x[0]:x` appears about 43 times in the two page files | 4 + about 43 | About 80 LOC. Low risk. |
| M17 | **Create** `fetchWithTimeout(url, init, ms)` in `lib/shared/http.ts` | 13 HTTP clients with hand-rolled or no timeouts. `icon-fetch.ts:119-137` uses a manual AbortController. `ticker-logos/fmp-logo-client.ts:24-40` ≈ `vendor-logos/google-favicon-icon-client.ts:28-43` (image fetch with a size cap) | 13 | About 60 LOC. **Six clients have no timeout today** (google auth, nominatim, lrclib, songfacts, open-meteo, youtube). Moving them onto the helper with *no* timeout keeps their behaviour; adding one is your call. |
| M18 | **Enhance** `DataGrid` internals: use `lib/shared/table.ts` `compareValues`/`matchesSearch` in `DataGridCompact` | `data-grid-compact.tsx:91-107` has a local `compareValues` and a single-phrase search | 1 file (cards layout, about 25–30 grids) | **This is a behaviour fix as well as a dedupe.** Phone "cards" search and sort currently disagree with desktop: a multi-term search fails, "Item 10" sorts before "Item 9", and nulls sort first. Flagged as bug **B6**; needs approval because it changes results. |
| M19 | **Create** `src/components/chart-chrome.ts` | Axis props / tooltip / margin / series-colour lookup copied in `chart-line-chart`, `chart-xy-chart`, `chart-candle-chart`, `chart-bar-chart`, `chart-pie-chart` | 5 | About 70 LOC. The `chart-X.tsx` vs `chart-X-chart.tsx` split is a legitimate lazy-load boundary; **leave** it. |

### Low priority

| # | Action | What | Note |
|---|---|---|---|
| L1 | **Create** `useFloatingSlot(id)` | closed/minimised/open + `FloatingPuck` switch in floating clock 125-158, calculator 209-241, scratchpad 687-726 | About 60 LOC, 3 instances, low risk. Floating ids are untouched. |
| L2 | **Reuse** `useDropdown` and dedupe `SectionIcon` / `groupSections` | `nav-tabs`/`section-strip` dropdown + close-on-navigate; `SectionIcon` in `nav-tree.tsx:141-155` ≡ `section-strip.tsx:36-48`; `groupSections` ≈ `buildRuns` | About 70 LOC. Nav chrome is sensitive (`design.md`); visual. |
| L3 | **Create** `formatCoords`, `formatClock`, `plural` in `src/components/format.ts` (or export from the existing owner) | `formatCoords` ×4 (`admin/locations/filter-chip.tsx:13` already exports it), `formatClock` ×3 games, `plural("entry")` ×3 journal | Trivial, low risk. `formatDurationShort` is **not** a drop-in ("2m 05s"). |
| L4 | **Create** `lazyLocationMap` export | 4 identical `dynamic(() => import(LocationMap), { loading: "Loading map…" })` | About 40 LOC. |
| L5 | **Reuse** `IMAGE_UPLOAD_MIME_TYPES` | Hard-coded accept list in `P/account/view.tsx:140`, `M/household-recipes-view.tsx:919,1168`; `lib/user/schema.ts:69` duplicates the constant | Trivial. |
| L6 | **Reuse** `CsvMappingTable` in `M/journal-import-view.tsx:289-366` | 1 instance, but it re-implements the registry component outright (about 75 LOC). It also keys rows by `header`, so duplicate CSV headers collide; the registry keys by index. | Medium value, single instance. Visual. |
| L7 | **Move** `lib/music/range.ts` → `lib/shared/range.ts` | Video already imports it from music | Fixes the cross-domain import. The two stream routes stay separate (2 instances; rule of three). |
| L8 | **Create** `escapeHtml` in `lib/shared` | `journal-reports/render.ts:27` ≡ `startup-failure/page.ts:13` | Two exact copies. Do it only if you're touching both files. |
| L9 | **Extract** `useThemeColors` + constants + `GraphList` shared by `location-graph-view` / `taxonomy-graph-view` | About 45 + 30 + 50 identical lines | The **full merge (about 450 LOC) is not proposed.** The draw/pointer loops diverged (different view-transform model, fullscreen, weights), so it would be a god component. |

### Leave alone (looked at, deliberately not proposed)

- **`formatBytes` (about 11 variants).** Each has different rounding or units ("1.5 KB" / "2 KB" / "25.0 MB" / "bytes"). Unifying them changes strings users see. Only `tools-csv-browser-view:834` ≡ `tools-sqlite-browser-view:522` are identical, and that's just two.
- **`slugify` (5) and the accent-fold normalisers (3).** Each feeds a different persisted key format (theme ids, SQL identifiers, file names). Unifying them risks orphaning stored keys.
- **"Nth duplicate key" counting in 4 CSV imports.** The semantics differ (preload vs lazy; update vs skip).
- **Extension → MIME maps (6).** Each is scoped to its own allowed set.
- **`parse-flags` variants (about 10).** They disagree on whether `--x --y` treats `--y` as a value, and whether a missing value is `""` or `undefined`. Unifying them changes CLI parsing. Bug **B9** is the actual issue.
- **CollapsibleCard vs CustomizableCard.** Documented as an intentional sandbox clone.
- **NavStylePreview vs DesktopNavStylePreview; Tabs vs NavTabs.** Overlap is low or the jobs differ.
- **File dropzone drag handler (2 copies).** Below the rule of three; fix the Space-key bug **B8** in place instead.
- **Journal taxonomy-combos copy.** See H3; its untrimmed `description` behaviour differs.
- **Polling (3) and debounced preview (3) hooks.** These are borderline rule-of-three. Unifying them would *add* overlap guards and stale-response discard, which is a behaviour change. Better handled as bug fixes (B10) if you want them.
- **Taxonomy upsert divergence** (documents/clips/journal use `ON CONFLICT(name)` on a BINARY primary key but read with NOCASE; video-library looks up NOCASE first). This needs a data check before any unification. See B11.

---

## Surprises — reported, not fixed

### Bugs
| # | Where | What |
|---|---|---|
| B1 | `M/game-2048-view.tsx:316`, `game-battleship-view:660`, `game-blackjack-view:409`, `game-minesweeper-view:423,438`, `game-sudoku-view:394,550`, **`src/components/data-grid.tsx:905`** | `aria-pressed={…}` passed to `<Button>`, which takes only `ariaPressed` and has no rest spread. TypeScript doesn't check hyphenated props, so the attribute is silently dropped. Verified in `button.tsx:42,102`. |
| B2 | `M/journal-entries-bulk-edit.tsx:31`, `journal-entries-bulk-overwrite.tsx:43` | Journal screens use the admin `LocationPickerField`, whose actions call `requireAdmin()`. A non-admin user's place search and reverse-geocode fail. **FIXED by H5 (`bb63076`).** Confirmed live first: nothing restricts the bulk dialogs to admins. |
| B3 | `src/cli/import-csv-files.ts:98-103` | `labelColumnNames` claims to match the library's slugify, but it omits `slugifyIdentifier`'s length cap, empty fallback, `c_` digit prefix and `_2` repeat suffix. A label like "2nd floor" then misses its column. Fix: import `slugifyIdentifier` from `@/lib/csv-analytics`. |
| B4 | `lib/journal-reports/journal-reports.ts:235`; `lib/stock-positions/stock-positions.ts:445-460` | A UTC date where local was meant. `toISOString().slice(0,10)` names a report with tomorrow's date on a US evening; the second file mixes local `setDate` with UTC formatting. |
| B5 | `M/clips-entry-clips-dialog.tsx:71-109` | Hand-rolled `fixed inset-0` overlay: no `role="dialog"`, Esc, focus trap or scroll lock. It is the only one left in `src/app`, and it should be `Modal`. |
| B6 | `src/components/data-grid-compact.tsx:91-107` | Phone "cards" search/sort disagree with desktop, though the comment says they match. See M18. |
| B7 | `src/components/file-uploader-zone.tsx:91,147` | At `maxFiles` the whole dropzone is `disabled`, including each pending file's × button, so you can't remove one. A single drop can also overshoot `maxFiles`. |
| B8 | `src/components/file-dropzone.tsx:51-53` | The Space key activates the zone without `preventDefault`, so the page scrolls too. |
| B9 | `src/cli/parse-flags.ts` | It always takes the next argv as the value, so `--dry-run --verify` swallows `--verify`. camera-roll-sort works around it with `--dry-run true`. |
| B10 | `M/gallery-magic-view.tsx:207-223`, `M/music-scan-view.tsx:89-96`; debounced previews in `gallery-magic-view:194`, `music-magic-view:427`, `journal-report-editor:188` | Pollers can stack requests when one takes more than 1s (only camera-roll guards against this). Debounced previews don't discard stale responses, so a slow early reply can overwrite a later one. |
| B11 | documents/clips/journal taxonomy repositories | `ON CONFLICT(name)` on a BINARY `TEXT PRIMARY KEY`, with reads and deletes using NOCASE. "drama" may insert next to "Drama". **Unconfirmed**; it needs a data check. |
| B12 | `src/cli/magic-playlist.ts:311-312`; `cli/scan-music.ts:184` | `Math.round(s % 60)` with no carry can print "3:60". Fractional seconds may print. |
| B13 | `lib/clips/sanitize-html.ts:253` | Decodes `&amp;` before `&lt;`, so `&amp;lt;` becomes `<` (double decode). |
| B14 | `combo-group-tile.tsx:34`, `avatar.tsx:50` | `charAt(0)` splits emoji. `filter-tile.tsx:31-38` already documents and fixes this. `combo-group-tile.tsx:26` uses `object-cover`, which crops non-square icons; `TaxonomyIcon` explains why it uses `object-contain`. |
| B15 | `lib/camera-roll/paths.ts:13-30` | `startsWith("..")` wrongly rejects a child folder named `..foo`. |
| B16 | `src/lib/code-test/dependency-checks.test.ts` | **3 failing tests**, found by the full test run on 2026-12-08: `runDependencyProbe` "records a throw outside any step" (an extra `trace` field on the result), `runDependencyChecks` "takes the worst status" (`fail` where `warn` was expected), and `formatDependencyReport` "prints the runtime…" (output no longer matches). Not caused by this work: `src/lib/code-test` is identical to `main`, has no uncommitted edits, and `dependency-checks.ts` has no imports. The most recent commit to the module, `e447c7a` ("Dependency test DEBUG logging and full errors"), changed what a result carries, which looks like where the tests and the code diverged. **Unconfirmed**: this needs a look before deciding whether the tests or the code are right. |

### Auth/policy (for your review)
- **FIXED 2026-12-08:** `P/admin/actions.ts` `resetAdminSettingsAction` was **unguarded**. It reset every module and setting, and anyone who could POST to it could call it. The first sweep missed it; a parser-based sweep found it. It now opens with `requireAdmin()`.
- **22 binary/icon routes check only for a session, not a module grant.** Examples: journal category/tag/combo/prefill icons, expense, stocks, household recipe pictures, attendance. That contradicts the audit note in `route-access.ts`. Some may be intentionally session-only (nav icons); each needs a call.
- **Documents routes return 404 for "no grant"**, where `route-access` returns 403.
- **Guards not on the first line:**
  - `P/account/preferences-actions.ts:76` reads `formData.get("userId")` *before* authorising. Its header claims every export starts with `requireAdmin()`.
  - Indirect guards via private wrappers:
    - `toolbars/actions.ts` (`guarded()`)
    - `user-management/actions.ts`
    - `account/actions.ts`
    - `hasModuleAccess`/`hasPhotoArchiveAccess` callers in culling-, journal-photos- and gallery-culling-actions. These report a denied grant as "Not signed in.".
- **About 259 actions guard inside `try`**, so a denial is `{ok:false}` rather than a throw. Others throw. The two styles are inconsistent across the app.

### Dead code / stale registry entries
- **`DataGridCompact2` (`data-grid-compact-2.tsx`, 290 lines) is unreachable.** The only two `compactLayout="record"` matches in `src/` are comments. `components.md:886` still claims Journal home uses it. Candidate for removal (with the `"record"` branch, `data-grid.tsx:368-383`) if you approve.
- **`ModuleRail` + `AdminIcon`** are reachable only when a shell passes no `tree`, which none do. `CLAUDE.md` already documents this as a kept revert, so leave them.
- **`NavTreeData.links` is computed on every render and never read.** Its comment says it replaced ten copies that were never removed. **Partly fixed by H2:** `ModuleShell` reads it, so Tools and Expense no longer recompute it. The other 12 shells still do until H2 stage B.
- **Stale statements:**
  - `components.md:964` calls `CompactDataGrid` "opt-in … being tried out", but it has about 50 callers.
  - `data-grid.tsx:290-292` says cards is "the only one that supports bulk selection". The list layout supports it too.
  - `require-access.ts`'s header claimed the admin files shared it. **Fixed by H4**: they do now, and the header says so.
  - `journal-photos/paths.ts`' "unlike music" comment is out of date.
- **Literal NUL bytes** in `lib/music/paths.ts` and `lib/photo-download/plan.ts` make grep treat them as binary.
- **Each module shell's header comment cites a different shell it "mirrors"**, a copy chain: stock → journal → clips → documents → video-library.
- `[section]/page.tsx:583-621`: `renderSection(...)` takes about 37 positional parameters.

---

## How Phase 4 runs

What actually happened is in **Progress** at the top. The rules followed:

- **One proposal per commit.** Gates run when Min approves them, or when Min runs them, never unprompted.
  - Lib proposals: typecheck, lib-boundary, `npx vitest run src/lib/<domain> --pool=vmThreads`.
  - UI proposals: add lint.
  - The browser smoke is **never** run.
- **Lib proposals** (H1, H3, M2–M5, M15, M17, B-fixes) get characterization tests first.
- **UI proposals** can't get automated tests without adding jsdom + testing-library. They are verified by typecheck/lint plus your eye, and I'll say so for each.
- The working tree has uncommitted edits in `home-system-blocks.tsx`, `video-library-main-view.tsx`, `number-field.tsx` and two test files. I won't touch those files without asking. That affects M9 (NumberField) and M13 (video-library-main-view).
- Bug fixes (B-list) and dead-code removal are **separate approvals** from the refactors; none is folded in silently.

---

## Appendix A — `src/components` registry inventory

How to read the columns:
- **JSX call sites (files):** `<Name` occurrences of the file's capitalised exports outside the file itself.
- **Importers:** files importing the module by path. Hooks and constants show 0 JSX by design.
- **In components.md:** whether an export has its own `##` heading. "no" can still mean it is documented under a parent entry (e.g. `NavPending`, `Toast`, `FloatingLayer`).
- **Test:** none of these files has a test; the column is uniformly "no".

Props and variants are in each `components.md` entry; duplicating them here would be a third copy.

| File | Lines | Exports | JSX call sites (files) | Importers | Test | In components.md |
|---|---|---|---|---|---|---|
| _component-template.tsx | 53 | ComponentName | 0 (0) | 0 | no | yes |
| admin-icon.tsx | 22 | AdminIcon | 1 (1) | 0 | no | no |
| app-header.tsx | 163 | AppHeader | 1 (1) | 0 | no | yes |
| app-icon.tsx | 25 | AppIcon | 3 (3) | 2 | no | no |
| app-version-watch.tsx | 186 | clearCachesAndReload, AppVersionWatch | 1 (1) | 2 | no | yes |
| attendance-action-icon.tsx | 190 | hasAttendanceActionIcon, AttendanceActionIcon | 4 (2) | 2 | no | no |
| audio-spectrum.tsx | 415 | AudioSpectrum | 2 (1) | 1 | no | yes |
| avatar.tsx | 54 | Avatar | 3 (3) | 2 | no | yes |
| big-value-readout.tsx | 68 | BigValueReadout | 1 (1) | 1 | no | yes |
| blob-cell.tsx | 168 | BlobCell | 1 (1) | 1 | no | yes |
| body-scroll-lock.ts | 45 | useBodyScrollLock | 0 (0) | 2 | no | no |
| bulk-confirm.tsx | 100 | BulkConfirm | 9 (6) | 6 | no | yes |
| busy-overlay.tsx | 167 | BusyOverlay | 17 (14) | 13 | no | yes |
| button.tsx | 108 | Button | 1095 (226) | 217 | no | yes |
| calculator-keypad.tsx | 156 | CalculatorKeypad | 1 (1) | 1 | no | yes |
| card-hand.tsx | 160 | CardHand | 5 (2) | 2 | no | yes |
| chart-bar-chart.tsx | 132 | ChartBar | 2 (2) | 0 | no | yes |
| chart-bar.tsx | 19 | ChartBar | 2 (2) | 2 | no | yes |
| chart-candle-chart.tsx | 364 | ChartCandle | 2 (1) | 0 | no | yes |
| chart-candle.tsx | 16 | ChartCandle | 2 (1) | 1 | no | yes |
| chart-colors.ts | 60 | CHART_CATEGORICAL_COLORS, CHART_STATUS_COLORS, CHART_CHROME, CHART_REFERENCE_COLORS | 0 (0) | 5 | no | no |
| chart-line-chart.tsx | 327 | ChartLine | 12 (10) | 0 | no | yes |
| chart-line.tsx | 30 | ChartLine | 12 (10) | 10 | no | yes |
| chart-pie-chart.tsx | 190 | ChartPie | 2 (1) | 0 | no | yes |
| chart-pie.tsx | 16 | ChartPie | 2 (1) | 1 | no | yes |
| chart-point-labels.tsx | 136 | pointLabelContent | 0 (0) | 0 | no | no |
| chart-toolbar.tsx | 334 | ChartToolbar, useChartDisplay | 4 (4) | 0 | no | yes |
| chart-xy-chart.tsx | 494 | ChartXY | 3 (3) | 0 | no | yes |
| chart-xy.tsx | 24 | ChartXY | 3 (3) | 3 | no | yes |
| chess-board.tsx | 424 | ChessBoard, ChessPieceGlyph | 4 (2) | 2 | no | yes |
| clock-face.tsx | 253 | ClockFace | 1 (1) | 1 | no | yes |
| collapsible-card-scope.tsx | 86 | CollapsibleCardScope, useCardScope | 1 (1) | 3 | no | no |
| collapsible-card.tsx | 245 | CollapsibleCard | 207 (98) | 98 | no | yes |
| color-field.tsx | 95 | ColorField | 5 (3) | 2 | no | yes |
| combo-group-tile.tsx | 38 | ComboGroupTile | 4 (2) | 2 | no | yes |
| comments.tsx | 110 | Comments | 22 (18) | 18 | no | yes |
| compact-data-grid.tsx | 925 | CompactDataGrid | 1 (1) | 1 | no | yes |
| copy-button.tsx | 95 | CopyButton | 2 (2) | 2 | no | yes |
| csv-import-panel.tsx | 845 | CsvImportPanel | 1 (1) | 1 | no | yes |
| csv-mapping-table.tsx | 252 | CsvMappingTable, CSV_MAPPING_OPTION_INPUT_CLASS | 4 (4) | 4 | no | yes |
| cull-controls.tsx | 158 | CullControls | 3 (3) | 3 | no | yes |
| customizable-card.tsx | 255 | CustomizableCard | 2 (2) | 2 | no | yes |
| data-grid-compact-2.tsx | 291 | DataGridCompact2 | 1 (1) | 1 | no | yes |
| data-grid-compact.tsx | 496 | DataGridCompact | 1 (1) | 1 | no | yes |
| data-grid-select-help.tsx | 74 | SelectModeHelp, isInteractiveTarget | 3 (3) | 3 | no | no |
| data-grid.tsx | 1495 | DataGrid | 73 (57) | 58 | no | yes |
| day-expenses-dialog.tsx | 171 | DayExpensesDialog | 2 (2) | 2 | no | yes |
| desktop-nav-style-preview.tsx | 101 | DesktopNavStylePreview | 1 (1) | 1 | no | yes |
| desktop-widgets-config.tsx | 158 | DesktopWidgetsConfig | 2 (2) | 2 | no | yes |
| detail-chip.tsx | 70 | DetailChip | 1 (1) | 1 | no | yes |
| document-action-icons.tsx | 110 |  | 0 (0) | 2 | no | no |
| drawing-pad.tsx | 320 | DrawingPad | 1 (1) | 1 | no | yes |
| encryption-prompt.tsx | 437 | EncryptionPrompt | 5 (3) | 3 | no | yes |
| entry-encryption-explainer.tsx | 89 | EntryEncryptionExplainer, ENTRY_ENCRYPTION_EXPLAINER_TITLE | 3 (3) | 2 | no | yes |
| file-dropzone.tsx | 78 | FileDropzone | 21 (18) | 17 | no | yes |
| file-uploader-zone.tsx | 173 | FileUploaderZone | 1 (1) | 1 | no | yes |
| filter-criteria-row.tsx | 185 | FilterCriteriaRow | 1 (1) | 1 | no | yes |
| filter-tile.tsx | 86 | FilterTile | 1 (1) | 1 | no | yes |
| floating-calculator.tsx | 300 | FloatingCalculator | 1 (1) | 2 | no | no |
| floating-clock.tsx | 165 | FloatingClock | 1 (1) | 1 | no | no |
| floating-host.tsx | 123 | FloatingHost | 1 (1) | 1 | no | no |
| floating-layer.tsx | 334 | useFloatingLayer, FloatingLayerProvider | 1 (1) | 5 | no | yes |
| floating-scratchpad.tsx | 769 | FloatingScratchpad | 1 (1) | 2 | no | no |
| floating-window.tsx | 472 | FloatingWindow, FloatingPuck | 6 (3) | 3 | no | yes |
| folder-browser.tsx | 162 | FolderBrowser | 9 (9) | 9 | no | yes |
| fullscreen-stage.tsx | 117 | FullscreenStage, canGoFullscreen | 5 (5) | 6 | no | yes |
| icon-override-context.tsx | 30 | IconOverrideProvider, useIconOverrides | 1 (1) | 1 | no | yes |
| icon-select.tsx | 266 | IconSelect | 11 (6) | 8 | no | yes |
| icon-set-context.tsx | 29 | IconSetProvider, useIconSet | 1 (1) | 1 | no | yes |
| insight-card.tsx | 73 | InsightCard | 1 (1) | 1 | no | yes |
| journal-pin-button.tsx | 52 | JournalPinButton | 1 (1) | 1 | no | yes |
| journal-viewer.tsx | 870 | JournalViewer | 2 (2) | 2 | no | yes |
| location-filter-chips.tsx | 131 | LocationFilterChips | 3 (3) | 3 | no | yes |
| location-graph-view.tsx | 573 | LocationGraphView | 1 (1) | 1 | no | yes |
| location-map.tsx | 336 | LocationMap | 6 (5) | 5 | no | yes |
| location-venn.tsx | 427 | LocationVenn | 1 (1) | 1 | no | yes |
| mahjong-tile.tsx | 994 | TILE_DEAL_MS, TILE_FLY_MS, MahjongTile | 6 (3) | 3 | no | yes |
| mahjong-wall.tsx | 202 | MahjongWall | 3 (1) | 1 | no | yes |
| masonry-board.tsx | 234 | MasonryBoard | 3 (2) | 2 | no | yes |
| message-queue.tsx | 313 | MessageQueue, MonitorWarningDialog | 2 (2) | 2 | no | yes |
| modal.tsx | 582 | Modal | 134 (89) | 85 | no | yes |
| module-carousel.tsx | 402 | ModuleCarousel | 1 (1) | 1 | no | yes |
| module-icon-context.tsx | 63 | ModuleCustomIconProvider, useModuleCustomIcons | 1 (1) | 1 | no | yes |
| module-icon-sets.generated.ts | 1128 | (generated) | - | - | - | - |
| module-icons.tsx | 375 | ModuleIcon, ModuleIconPreview | 19 (15) | 7 | no | yes |
| module-rail.tsx | 202 | ModuleRail | 1 (1) | 0 | no | yes |
| multi-file-dropzone.tsx | 157 | MultiFileDropzone | 4 (4) | 3 | no | yes |
| music-player-bar.tsx | 425 | MusicPlayerBar, PlayGlyph, PauseGlyph, PreviousGlyph, NextGlyph | 5 (2) | 2 | no | yes |
| music-player-provider.tsx | 758 | trackStreamUrl, albumCoverUrl, MusicPlayerProvider, useMusicPlayer, formatPlayerTime | 1 (1) | 7 | no | yes |
| music-sleep-timer.tsx | 251 | MusicSleepTimer | 2 (2) | 2 | no | yes |
| nav-menus.tsx | 252 | ModuleMenu, UserMenu | 4 (1) | 1 | no | no |
| nav-pending.tsx | 243 | NavPendingProvider, NavRowPending, NavLinkRow, NavProgressBar | 21 (5) | 0 | no | no |
| nav-slot-namespaces.ts | 34 | SLOT_NAMESPACES, slotNamespaceFor | 0 (0) | 3 | no | no |
| nav-style-context.tsx | 69 | CompactNavStyleProvider, useCompactNavStyle, DesktopNavStyleProvider, useDesktopNavStyle | 2 (1) | 1 | no | no |
| nav-style-preview.tsx | 105 | NavStylePreview | 1 (1) | 1 | no | yes |
| nav-tabs.tsx | 257 | NavTabs | 1 (1) | 0 | no | yes |
| nav-tree.tsx | 817 | NavTree | 1 (1) | 0 | no | yes |
| number-field.tsx | 124 | NumberField | 1 (1) | 1 | no | yes |
| person-headshot.tsx | 63 | PersonHeadshot | 5 (4) | 4 | no | yes |
| personal-toolbar.tsx | 692 | PersonalToolbars | 1 (1) | 1 | no | yes |
| photo-exif-dialog.tsx | 187 | PhotoExifDialog | 1 (1) | 1 | no | yes |
| photo-folder-tree.tsx | 235 | PhotoFolderTree | 1 (1) | 1 | no | yes |
| photo-map-dialog.tsx | 89 | PhotoMapDialog | 1 (1) | 1 | no | yes |
| photo-of-the-day.tsx | 1103 | PhotoOfTheDay, PhotoOfTheDayButton | 4 (3) | 3 | no | yes |
| photo-viewer.tsx | 2174 | PhotoViewer | 8 (7) | 7 | no | yes |
| playing-card.tsx | 489 | DEAL_MS, PlayingCard | 6 (3) | 3 | no | yes |
| progress-3d.tsx | 137 | Progress3D | 13 (12) | 11 | no | yes |
| rank-bar.tsx | 74 | RankBar | 2 (2) | 2 | no | yes |
| rich-text-editor.tsx | 236 | RichTextEditor | 2 (2) | 2 | no | yes |
| row-action-bar.tsx | 133 | RowActionBar | 3 (3) | 3 | no | yes |
| saved-location-row.tsx | 200 | SavedLocationRow | 2 (2) | 2 | no | yes |
| section-panel.tsx | 843 | flattenSections, SectionPanel | 1 (1) | 17 | no | yes |
| section-strip.tsx | 284 | SectionStrip | 1 (1) | 0 | no | yes |
| selection-bar.tsx | 242 | useSelection, SelectionBar | 2 (2) | 1 | no | yes |
| ship-picture.tsx | 98 | ShipPicture | 2 (1) | 1 | no | yes |
| shortcut-picker.tsx | 436 | ShortcutPicker | 1 (1) | 1 | no | yes |
| slot-icon.tsx | 88 | SlotIcon | 114 (56) | 47 | no | yes |
| sparkline.tsx | 140 | Sparkline | 1 (1) | 1 | no | yes |
| star-rating.tsx | 89 | StarRating | 3 (3) | 3 | no | yes |
| steps-card.tsx | 47 | StepsCard | 1 (1) | 1 | no | yes |
| tabs.tsx | 77 | Tabs | 33 (31) | 31 | no | yes |
| taxonomy-combo-manager.tsx | 688 | TaxonomyComboManager | 3 (3) | 3 | no | yes |
| taxonomy-combo-picker.tsx | 156 | TaxonomyComboPicker | 3 (3) | 3 | no | yes |
| taxonomy-graph-view.tsx | 721 | TaxonomyGraphView | 2 (1) | 1 | no | yes |
| taxonomy-icon.tsx | 209 | TaxonomyIcon, TaxonomyChip, TaxonomyChipRow | 28 (15) | 14 | no | yes |
| taxonomy-manager.tsx | 322 | TaxonomyManager | 8 (4) | 4 | no | yes |
| ticker-logo.tsx | 125 | TickerLogo, IndexLogo | 9 (9) | 9 | no | yes |
| ticker-viewer.tsx | 2632 | TickerViewer | 1 (1) | 2 | no | yes |
| tint-picker.tsx | 99 | TintPicker | 4 (4) | 4 | no | yes |
| toast-notify.ts | 56 | notifySuccess, notifyWarning, notifyError, notifyResult | 0 (0) | 29 | no | no |
| toast-provider.tsx | 37 | ToastProvider | 1 (1) | 1 | no | no |
| toggle-switch.tsx | 70 | ToggleSwitch | 5 (3) | 3 | no | yes |
| token-picker.tsx | 291 | TokenPicker | 18 (11) | 11 | no | yes |
| tree-icon-sets.generated.ts | 1593 | (generated) | - | - | - | - |
| tree-icons.tsx | 1209 | hasTreeIcon, useTreeIconIsColorful, TreeIcon | 120 (59) | 50 | no | no |
| tree-nav.tsx | 143 | TreeNav | 2 (1) | 1 | no | yes |
| two-tier-shell.tsx | 426 | TwoTierShell | 16 (16) | 16 | no | yes |
| usage-meter.tsx | 74 | UsageMeter | 1 (1) | 1 | no | yes |
| use-culling.ts | 233 | useCulling | 0 (0) | 3 | no | no |
| use-current-position.ts | 99 | useCurrentPosition | 0 (0) | 1 | no | yes |
| use-game-sounds.ts | 352 | useGameSounds | 0 (0) | 13 | no | yes |
| use-stored-value.ts | 81 | useStoredValue, writeStoredValue | 0 (0) | 2 | no | no |
| utc-time.tsx | 66 | UtcTime | 13 (5) | 5 | no | yes |
| video-player.tsx | 198 | useVideoPlayback, VideoPlayer | 3 (3) | 4 | no | yes |
| view-mode-switch.tsx | 132 | ViewModeSwitch | 14 (11) | 11 | no | yes |
| viewport-context.tsx | 40 | ViewportProvider, useViewport, useIsCompact | 1 (1) | 22 | no | yes |
| viewport-corrector.tsx | 53 | ViewportCorrector | 1 (1) | 1 | no | no |
| viewport-switch.tsx | 130 | ViewportSwitch | 1 (1) | 0 | no | no |
| vr-video-player.tsx | 1553 | beginVrPlayback, readVrBrowserCapabilities, VrVideoPlayer | 1 (1) | 2 | no | yes |

## Appendix B — `src/lib/shared` exports

- **chart-candle.ts** (test: yes): CandleDirection, CandleBar, ResolvedCandleBar, MaybeCandlePoint, hasFullBars, normalizeCandleBar, candleDomain, CANDLE_BODY_RATIO, MIN_BODY_WIDTH, CandleGeometry, candleGeometry
- **chart-options.ts** (test: yes): PointLabelMode, ChartEncoding, CHART_ENCODINGS, POINT_LABEL_MODES, DEFAULT_MAX_POINT_LABELS, COMPACT_MAX_POINT_LABELS, ChartDisplay, ChartDisplayDefaults, resolvePointLabelMode, isPointLabelModeCapped, selectLabeledIndexes, parseChartDisplay, serializeChartDisplay, MAX_PART_TO_WHOLE_SLICES, OTHER_SLICE_KEY, PartToWholeSlice, foldToOther
- **chip-overflow.ts** (test: yes): ChipOverflow, splitChipOverflow
- **concurrency.ts** (test: yes): ConcurrencyLimit, createConcurrencyLimit
- **csv.ts** (test: yes): parseCsvLine, ParsedCsv, parseCsvRecords, parseCsv
- **date.ts** (test: yes): toIsoDateLocal, toSqliteTimestampUtc, todayIsoLocal, todayIsoInZone, toLocalTimeLabel, parseIsoDateLocal, shiftIsoDate, startOfWeekIso, startOfMonthIso, startOfYearIso, CalendarAge, calendarAgeSince, formatCalendarAge, describeDayOffset, formatDurationShort
- **encryption.ts** (test: yes): WrongPasswordError, MalformedCipherTextError, encryptText, decryptText, ENCRYPTED_TITLE_PLACEHOLDER, displayTitle, isEncryptedBlob
- **image-upload.ts** (test: yes): IMAGE_UPLOAD_MIME_TYPES, ImageUploadMimeType, imageUploadSchema, ImageUploadInput, DecodedImage, decodeImageUpload
- **money.ts** (test: yes): dollarsToCents, centsToDollars, formatCents
- **password.ts** (test: yes): hashPassword, verifyPassword
- **random.ts** (test: yes): RandomSource, shuffle
- **secret.ts** (test: yes): secureCompare
- **statistics.ts** (test: yes): mean, sampleStandardDeviation, zScore, linearRegressionSlope
- **table.ts** (test: yes): CellValue, SortDirection, compareValues, sortRows, matchesSearch, FilterExpression, parseFilterExpression, matchesFilter, AGGREGATE_KINDS, AggregateKind, aggregate, PageSlice, computePageSlice, computeRowBands, CompactRole, CompactRoleInput, CompactRoles, resolveCompactRoles, RowGroup, groupConsecutive, toCsvField, toCsv
- **taxonomy-combos.ts** (test: yes): TaxonomyComboGroupRef, TaxonomyComboGroup, TaxonomyCombo, TaxonomyComboSection, UNGROUPED_COMBO_LABEL, MAX_COMBO_GROUP_ICON_BYTES, saveTaxonomyComboSchema, SaveTaxonomyComboInput, TaxonomyComboWriteData, saveTaxonomyComboGroupSchema, SaveTaxonomyComboGroupInput, TaxonomyComboGroupWriteData, parseStoredComboNames, withoutComboName, applyTaxonomyCombo, describeTaxonomyCombo, searchTaxonomyCombos, groupTaxonomyCombos, comboPickerNeedsGroupStep
- **taxonomy-graph.ts** (test: no): GraphSubject, TaxonomyKind, GraphNode, GraphEdge, TaxonomyGraph, ForceSettings, DEFAULT_FORCES, buildTaxonomyGraph, stepSimulation, settleGraph, findNodeAt, neighbourIndices, graphBounds
- **taxonomy-tree.ts** (test: no): TaxonomyTreeEntry, TaxonomyTreeItem, UNCATEGORIZED_ID, UNCATEGORIZED_LABEL, TaxonomyTreeTag, TaxonomyTreeCategory, buildTaxonomyTree, attachTagIcons, treeSelectionFilter, isInTreeSelection
- **tint.ts** (test: yes): TINT_COLORS, TintColor, tintColorSchema, toTintColor
- **utc-display.ts** (test: yes): parseUtcStamp, formatUtcStamp, formatLocalTimeLabel, describeLocalInstant
- **word-tokens.ts** (test: no): MIN_WORD_LENGTH, STOPWORDS, tokenizeWords, normalizeWord, parseWordList, serializeWordList
