# One-Screen Module UI — coding guide

How to build a module as **one screen**: the module's name, a spin-out menu beside it, and
its sections opening as closable tabs. This replaces the desktop navigation column and the
phone bottom bar *for that module only*.

- **Status (2026-12-31): every module, and Administration, is one-screen.** All fourteen modules use it (list
  in [Converted modules](#converted-modules)). **A new module is built one-screen from the
  start** ([§7](#7-building-a-new-module)); it never gets a `ModuleShell` / two-tier
  shell. Only the classic **Home** and `/account` still draw the two-tier shell
  (`TwoTierShell` with the `NavTree` column and the compact `SectionPanel` bar), and
  they are not modules.
- **Home has a one-screen layout too (2026-12-28), behind a household switch.**
  `home_screen_layout` (migration 0220) picks `classic` (the default and the fallback,
  still two-tier) or `one-screen`. See [§9](#9-the-one-screen-home). `/account` stays
  two-tier.
- **Administration is one-screen since 2026-12-31** ([§10](#10-administration)).
- **First built:** Document Library (`documents`, 2026-12-24), the pilot; its shell is
  still the simplest example to copy.
- **Reference mockup:** `docs/mockups/document-library-one-screen.html` (updated 2026-12-25
  for the raised tabs and the menu without Home). Open it in a browser; it shows the
  motion, the tabs and the phone layout. It predates the 2026-12-26 hero row (hint dot,
  Home in the cluster, hero actions), so trust §1 over it where they differ.

Read this together with `ARCHITECTURE.md` (layering), `design.md` (tokens, motion,
phone/desktop) and `coding-guide.md` (icon slots). This guide only covers what is
different about a one-screen module.

### What changed on 2026-12-26 (the hero row)

Four changes, made from a review of the Journal screen. The first three live in the
shared frame (`OneScreenFrame` / `OnePageUiTab`), so **every one-screen module already
has them; there is nothing to do per module.** The fourth is opt-in, module by module.

| # | Change | Before | After | Per-module work |
|---|---|---|---|---|
| 1 | **Module description** | A paragraph under the name | A green [`PopUpHint`](components.md#popuphint) dot right after the name, before `≡`, titled "About <module>". Hover on desktop, tap on a phone. No description in `sys_modules`, no dot | None. The text is still `sys_modules.description`, edited in Admin → Modules |
| 2 | **Home button** | A blue dot before the tabs | The first button in the floating cluster, before the bell (§1b). Slot `chrome_tree_home` | None |
| 3 | **Inactive tabs** | Same raised look as the active one, muted text | Greyed back: sunken grey fill, fainter border, icon at 55%. Hover restores; the active tab keeps its brass border (§4) | None |
| 4 | **The empty space on the hero row** | Blank between `≡` and the cluster | Three optional slots: `heroActions` (search), `heroSummary` (an at-a-glance line), `heroPrimaryAction` (the main "+ New" button) (§1c) | **Opt-in.** Recipe in §7c; progress in [Hero row adoption](#hero-row-adoption) |

---

## 1. Anatomy

```
┌──────────────────────────────────────────────────────────────────┐
│ [icon] Module Name ● [≡] [⌕] ···· 12 items · today [+ New]       │  ← hero row
│                                                ╭(⌂)(bell)(you)╮  │  ← floating cluster
│ [▦ Module Name] [◎ Section A ✕] [◎ Section B ✕]                  │  ← tab bar
│ ──────────────────────────────────────────────────────────────── │
│                                                                  │
│   the active tab's content: the section's own route              │  ← tab body
│                                                                  │
└──────────────────────────────────────────────────────────────────┘
```

| Part | What it is | Where it comes from |
|---|---|---|
| **Hero** | One row: module icon, module name, the description as a green `PopUpHint` dot (`●`, none when the module has no description), the menu button `≡`, then the module's optional hero slots (§1c) | `sys_modules` (name, icon, description), read server-side by `OneScreenShell` |
| **Floating cluster** | **Home** (back to the application home screen), message bell (admins only) and profile menu in a small pill **pinned top-right**; stays put while the page scrolls. The menu has no Home item | `FloatingUtilityCluster`, filled by `OneScreenFrame`. See §1b |
| **Menu button** | Opens the spin-out menu. Turns into `✕` while open | `ModuleMenuFan` |
| **Tab bar** | The pinned home tab, then one tab per opened section, each with `✕`. Every tab is a raised button, opaque over the texture; inactive tabs are greyed back | `ModuleTabBar` |
| **Tab body** | Whatever the current route renders: `main` for the home tab, the section otherwise | The module's existing `*-section.tsx`, unchanged |

What a one-screen module **does not** draw: the `NavTree` column, `SectionPanel` / the
compact bottom bar, the breadcrumb header (`AppHeader`), and any per-section `<h1>` for
`main` (the hero already names the module).

What it **keeps**: the floating layer, the music player, toasts, personal toolbars, the
module's background texture, and `NavProgressBar`. Those belong to the app, not to a
module's navigation.

**The pieces:** `OneScreenShell` (`src/app/(protected)/one-screen-shell.tsx`, server) reads
the reader, the module row and its texture, and hands `OneScreenFrame`
(`src/components/one-screen-frame.tsx`, client) plain data. The frame draws the hero,
`ModuleMenuFan`, `ModuleTabBar` and `FloatingUtilityCluster`. A module's `*-shell.tsx` is
a thin `OneScreenShell` wrapper; `documents-shell.tsx` is the one to copy.

### 1a. `OneScreenShell` props

`OneScreenShellProps` in `src/app/(protected)/one-screen-shell.tsx`. A shell passes only
these; the reader, the admin check, the `sys_modules` row, the texture and the bell's
message queue are read by `OneScreenShell` itself.

| Prop | Type | Required | What it does |
|---|---|---|---|
| `slug` | `string` | yes | The module's **full** `sys_modules` slug (`code-library`, not `code`). Reads the module row and the texture; keys the tabs' `sessionStorage` (`tabStorageKey`) |
| `fallbackName` | `string` | yes | Hero and pinned-tab name if the `sys_modules` row is missing. Normally `shortName` from the row wins |
| `fallbackIcon` | `string` | yes | Tree-icon concept used when the row has no `icon` |
| `iconNamespace` | `string` | yes | Prefix of the section slots, `<ns>_section_<id>`. **Never guess it from the slug**: Investments is `stock`, Code Library `code_library`, CSV `csv`, Gallery `gallery`, Music `music` |
| `sections` | `(ctx: { isAdmin: boolean }) => SectionNode[]` | yes | Every section, `main` included. Flat: `toSectionNodes(SECTIONS, INFO, ICONS, hrefFn)`. Grouped: heading nodes (no `href`) with sections as `children` (§3). Use `ctx.isAdmin` to leave out admin-only sections or groups (Household's Configuration). `main` becomes the pinned tab and is dropped from the menu |
| `editorRoutes` | `OneScreenEditorRoute[]` | no, default `[]` | Routes that open as a tab but are not sections. Each **always** closes back to its opener |
| `openerSections` | `readonly string[]` | no, default `[]` | Section ids whose tab closes back to the tab that opened it rather than to a neighbour (a section that is really a form: Journal → New Journal Entry) |
| `heroActions` | `ReactNode` | no | Controls right after `≡`, on every tab (§1c) |
| `heroSummary` | `string` | no | One at-a-glance line at the hero's right (§1c) |
| `heroPrimaryAction` | `ReactNode` | no | The module's main action at the hero row's right end (§1c) |
| `children` | `ReactNode` | yes | The route's content (the `*-section.tsx` output) |

`OneScreenEditorRoute`:

| Field | Type | Required | What it does |
|---|---|---|---|
| `id` | `string` | yes | Tab id. Unique within the module, must not clash with a section id |
| `label` | `string` | yes | The tab's text ("New document", "Entry") |
| `path` | `string` | yes | The route, `/modules/<slug>/<path>` |
| `keyParam` | `string` | no | Query param that tells two open copies apart: `edit` makes `?edit=12` and `?edit=13` two tabs. Without it, one tab per route |
| `match` | `"exact" \| "prefix"` | no, default `"exact"` | `"prefix"` for a record's own page, exactly one segment under `path` (`path/<id>`, never `path` itself, which may be a section): one tab that follows the reader from record to record. Exact routes always win |
| `icon` | `string` | no | Tree-icon concept for the tab. **No slot**: an editor is not a place |

Pages talk back through `useModuleTabs()` (`src/components/module-tab-bar.tsx`). It
returns `null` outside a one-screen frame, so always call it with `?.` and keep a
fallback:

| Member | What it does |
|---|---|
| `closeCurrentTab(options?)` | Close the active tab and go back to its opener (editor or opener section) or its neighbour. `{ replace: true }` replaces the history entry, so Back doesn't land on a saved form |
| `close(key, options?)` | Close a given tab; same `options` |
| `move(key, toIndex)` | Reorder (the desktop drag uses it) |
| `state`, `routes` | The current tab list and the route table, read-only |

### 1b. The floating cluster is the one exception

The closed list of floating surfaces (`design.md` → *The floating layer*) has **one**
sanctioned exception: `FloatingUtilityCluster`. A one-screen module has no header, and the
profile menu is the way to log out, so it floats top-right where it can't be lost.

- It is **not** a `FLOATING_COMPONENTS` entry. Those can be switched off, and a profile
  menu that can be switched off is a screen with no way to log out.
- A floating puck docked top-right queues **below** it (globals.css).
- On a phone the hero starts a row lower, so the cluster has its own row above the name.
- It holds exactly three things: **Home**, the bell, the profile menu. Home joined
  2026-12-26, replacing the blue dot that sat before the tabs.
- **Not a precedent.** Anything else that wants to float still registers in
  `FLOATING_COMPONENTS`.

### 1c. The hero row's optional slots (2026-12-26)

The hero is one row, and the space between `≡` and the floating cluster is the module's
to use. Three optional props fill it; a module that passes none gets name, dot and menu,
as before. **Journal** is the first to use all three; copy `journal-shell.tsx`.

| Slot | Where | Journal's | Rules |
|---|---|---|---|
| `heroActions` | Right after `≡` | The search magnifier ([`HeroSearch`](components.md#herosearch)). Its field opens inline, growing into the free space | Rendered as flex items of the row. A fragment's parts place themselves: a form that should drop to its own line on a phone takes `max-lg:order-last max-lg:basis-full`. Match the `≡` button's square (`h-10 w-10 rounded-xl border`) |
| `heroSummary` | Right end, before the primary action; under the name on a phone | "8,361 entries · last written today" | A plain string, **composed in `src/lib/`** (`describeJournalGlance` in `src/lib/journal/glance.ts`), read by the module's shell server-side. Keep the reads cheap: it renders on every tab |
| `heroPrimaryAction` | The row's right end | `+ New entry` (`Button size="sm"`, `href` to the section) | One action, the module's most common. On a phone hide the label (`max-lg:hidden`) and keep the glyph, with `title` and `ariaLabel` set |

A shell that reads the summary becomes the place that reads it: `JournalShell` calls
`getJournalGlance(deps.journalRepo, todayIsoLocal())` itself, so every page that wraps
itself in `JournalShell` gets the line with no extra wiring.

**Each slot is optional on its own.** Use only the ones the module has a real answer
for; an empty hero row is better than a filler. Desktop layout, left to right:

```
[icon] Name ● [≡] [⌕ heroActions……(open search grows here)……]   heroSummary  [+ Primary]   ╭⌂ 🔔 you╮
```

On a phone (under 1024 px) the row keeps icon, name, dot, `≡`, the action buttons and
the primary action's glyph; `heroSummary` moves to a line under the name, and an open
search form takes its own line.

## 2. The rule that makes this cheap: sections stay routes

A tab is **a link to the section's existing route**, not a client-side panel. Clicking a
tab navigates to `/modules/<slug>/<section>`; the server renders that section exactly as
it does today; only the active tab's content is ever mounted.

That means converting a module changes **its shell, not its screens**:

- No data loading moves. `*-section.tsx` keeps its per-view reads.
- Query params (filters, `?keyword=`, `?doc=`) keep working. Bookmarks keep working.
- Server actions and their `requireModuleAccess(<FULL_SLUG>)` checks are untouched.
- The desktop tree on *other* modules still lists this module's sections. Following one
  lands here with that section's tab open.

Don't keep inactive tabs mounted, and don't prefetch every section's data to make
switching instant. That would mean loading the whole module on every visit.

## 3. The spin-out menu (`ModuleMenuFan`)

**Items, in order:**

Every section of the module, in `*_SECTIONS` order, **except `main`** (that is the
pinned tab, even when a group lists it).

**No Home item** (since 2026-12-25). The way back to the application home screen is the
Home button in the floating cluster (§1), always in view, so the menu carries only the
module.

Labels, hints and icons come from the module's existing `*_SECTION_INFO` and
`*_SECTION_ICONS`. Don't write a second list.

**Groups.** A module whose sections are grouped (`*_GROUPS`, as on the tree) passes the
same heading nodes it gave `ModuleShell`: a node with no `href` and its sections as
`children`. `splitMenuNodes` (`src/lib/module-tabs/`) turns them into menu groups; the
menu draws each as a column under its heading. A heading is a label, not a destination,
and draws the group's existing `<ns>_section_<group id>` slot. Sections no group lists
still show, before the groups. One level only.

**Behaviour:**

| | |
|---|---|
| Open | Click `≡`. The page dims (scrim); items spin out one after another (~45 ms apart) |
| Pick a section | Opens its tab, or switches to it if already open; the menu closes |
| Close | `✕`, `Esc`, or a click on the scrim. Focus returns to the button |
| Keyboard | Focus moves to the first item on open; arrow keys move through items; `Enter` picks |
| ARIA | Button has `aria-expanded` + `aria-controls`; the list is `role="menu"`, items `role="menuitem"` |

**Geometry** is data: `menuLayout` in `src/lib/module-tabs/` places every entry (pure,
tested), and the component hands the result to CSS.

| Module | Layout | Shape | Formula |
|---|---|---|---|
| Flat | Desktop | Spiral sweeping right and down from the button, pills to the right | angle = `i × 13°`, radius = `104 + i × 32` px |
| Flat | Compact | Straight drop under the button, pills growing **leftward** so nothing leaves a 390 px screen | angle = `90°`, radius = `58 + i × 46` px |
| Grouped | Desktop | Any ungrouped sections fill the columns **row by row** from the spiral's first spot; then one column per group, headings 52 px below the last lead row, or **on the first row** when nothing is ungrouped | columns at x = `104 + c × 240` px; items 40 px under the heading, then every 46 px |
| Grouped | Compact | The same columns, but lined up with the **screen**: the screen's width split evenly, 16 px margins, pills to the right | the button's position is measured when the menu opens |
| Grouped, `compactLayout="accordion"` | Compact | **Opt-in** (Administration only, 2026-12-31). One list at the screen's left margin: the ungrouped sections, then each heading as a button with its count; tapping a heading opens its items, indented 24 px, and closes any other | `accordionLayout`: every row 46 px apart from 58 px below the button; labels get the screen's width less margins, dot and indent |

**When to opt into the accordion.** Four or more groups, or a group past about 8 items,
leave a phone's columns unusable: four columns give a label ~31 px, and a tall column
runs off the bottom (mockup `docs/mockups/admin-one-screen-menu.html` measures both).
Pass `menuCompactLayout="accordion"` to `OneScreenFrame` (or `compactLayout` to
`ModuleMenuFan`). Desktop is unaffected: it always draws columns.

The flat shapes hold up to about 9 items. Past that, group the sections (the tree's
groups are usually the right ones) rather than squeezing the spacing. A grouped column
cuts a long label off with `…` at the column's width; the item's tooltip keeps it whole.
Keyboard order is the ungrouped sections, then each group's, top to bottom.

**Ungrouped sections beside groups** (My Journal: six of them) fill the group columns row
by row, so they cost rows, not a tall first column. Stacked in one column the
Journal's menu ran to ~725 px on a phone; row by row it is ~590 px. Prefer that to
inventing a group for them: a third column leaves a phone ~60 px per label.

**Motion:** a named class in `globals.css` with a `prefers-reduced-motion` branch (see
`design.md` → *Motion*). Under reduced motion the items appear in place and only fade; the
button doesn't rotate.

## 4. Tabs (`ModuleTabBar`, drawn with `OnePageUiTab`)

The strip itself (the button look, the drag) is the reusable
[`OnePageUiTab`](components.md#onepageuitab-1page_ui_tab), registered as **1PAGE_UI_TAB**;
`ModuleTabBar` maps a module's tabs onto it. Another one-page screen uses `OnePageUiTab`
directly and gets the same tabs.

| Rule | Detail |
|---|---|
| Look | Every tab is a **raised button**: opaque, a border all round, `.card-raised` / `.card-raised-hover`, a gap between tabs. The active tab is `--paper-raised` with a brass border and tint. **Inactive tabs are greyed back** (2026-12-26): a sunken grey fill (`--ink` 6% into `--paper`), a fainter border, the icon at 55%; hover brings one back to full strength. Opaque either way, so the module's texture never blends into a tab. A rule runs under the row, with a gap above it. No home dot any more: the way home is the cluster's Home button |
| Pinned tab | The module's home (`main`). Module icon + module name, **no `✕`**. Always the first tab |
| Opening | From the menu, or by arriving at a section URL directly (link, bookmark, tree on another module). Arriving at a section that has no tab adds one |
| Dedupe | One tab per section. Picking an open section switches to it |
| Remembered href | Each tab remembers the **full URL it was last on**, query string included, so switching away and back restores its filters |
| Closing | `✕` on the tab, or a middle-click. Closing the active tab moves to the tab on its right, else its left (browser behaviour) |
| Editor routes | `new` / `edit` open as a tab ("New document", "Edit document") with `✕`. Saving or cancelling closes it and returns to the tab it came from: the editor calls `useModuleTabs()?.closeCurrentTab()`, falling back to its old navigation when the hook returns `null` |
| Record pages | A record's own route, `<section>/<id>` (the Journal's `entries/12`, `saved-locations/4`), is an editor route with `match: "prefix"`: **one** tab ("Entry") that follows the reader from record to record (Previous/Next), and closes back to its opener. The section's own path still matches the section; exact routes always win |
| Form sections | A section that is really a form (Journal → New Journal Entry) stays a section (menu item, slot), and `OneScreenShell`'s `openerSections` makes its tab close back to its opener. After a save, `closeCurrentTab({ replace: true })`, so Back doesn't land on the saved form |
| Persistence | `sessionStorage`, keyed per module: survives a reload, belongs to that browser window, starts fresh in a new window |
| Overflow | The bar scrolls sideways; the active tab scrolls into view |
| Reordering | **Desktop only:** drag a tab sideways to a new place (`moveTab` in `src/lib/module-tabs/`). The pinned tab never moves and nothing goes before it. The order is kept with the list, per browser window. On a phone a swipe scrolls the bar instead, so there is no dragging there |

**Logic lives in `src/lib/module-tabs/`, not in the component:** opening, closing and
choosing the next active tab, remembering a tab's href, and cleaning up a stored list
(dropping ids that are no longer sections, so a renamed section can't leave a dead tab).
Pure functions, data in and data out, with a colocated Vitest test. The component only
reads `usePathname()`, calls those functions, and writes `sessionStorage`.

## 5. Phone and desktop

One boundary (1024 px), as everywhere. Most of it is a restyle (`max-lg:`); only the fan
geometry reads `useIsCompact()`, because it is computed numbers, not CSS.

| | Desktop | Compact |
|---|---|---|
| Hero | Name 17px, one row; the summary and primary action sit at its right end; right padding (`pr-44`) keeps the row clear of the cluster. An open hero search grows into the space between the menu and the right-hand block | Name 12px, icon 40px; starts a row lower so the cluster has its own row. The summary drops to a line under the name; an open search form takes its own line (`order-last basis-full`); a primary action hides its label and keeps its glyph |
| Menu | Spiral, pills to the right | Straight drop, pills to the left |
| Tabs | Full labels | Same, horizontally scrollable |
| Bottom edge | Free | **Free**: no bottom bar. The music player keeps its place |

`html[data-shell="one-screen"]` reserves no side column and no bottom bar. It is a fourth
value next to `two-tier`, `tree` and `horizontal`, for the reason those three are
separate: the reservations must never stack.

### 5a. Compact-only screens render inside the frame

A screen with its own phone layout (a `-compact` file, `compact-screen-coding-guide.md`)
is **tab body**, like any other content. It replaces the section's content only. The
hero, the menu, the tab bar and the floating cluster stay the frame's, and the compact
screen must not hide, restyle or duplicate them. In a one-screen module:

- **There is no bottom section bar.** `--section-trigger-height` is 0 (no `SectionPanel`
  is mounted), so a sticky action strip written with the shared
  `bottom-[calc(var(--section-trigger-height)+var(--music-player-height,0px)+env(safe-area-inset-bottom))]`
  sits just above the music player. Keep that formula: don't hard-code `bottom-0`.
- **A sticky toolbar sticks at `top-[var(--shell-sticky-top,0px)]`**, not `top-0`, so the
  floating cluster doesn't cover its right end.
- **No back bar or tab row in the screen.** Leaving a record or a form is
  `useModuleTabs()?.closeCurrentTab()`; moving between sections is the menu.
- The two live examples are the Journal's entry form and Calendar (design.md →
  *Compact-only screens*). Both render inside the frame.

## 6. Icons

| Place | Slot |
|---|---|
| A section's menu item and its tab | The section's **existing** `<ns>_section_<id>` slot. It is the same place (the section's navigation mark) drawn in the module's new navigation, so a user's upload carries over |
| The cluster's Home button | **`chrome_tree_home`**, the same "way home" slot the navigation tree's Home row draws (2026-12-26; the blue dot it replaced had none). `chrome_module_menu_home` (the old menu Home item) is retired, kept registered so an upload isn't orphaned |
| The hint dot | Not an icon: `PopUpHint`'s green dot |
| The pinned tab and the hero icon | The module's own icon (`sys_modules.icon`). Not a slot, per `coding-guide.md` |
| `≡` / `✕` on the menu button, `✕` on a tab | Actions, not places: plain glyphs, no slot |

When building or converting a module, write (or update) the `where` text of its section slots to name the menu
and the tab. **Never rename the ids.**

## 7. Building a new module

The data, migration, `DEFAULT_MODULES`, repository, routes, CLI and access steps are
`modules.md` → *Creating a new module*, steps 1–11 (plan first, per `CLAUDE.md`). This
section covers only the navigation and chrome, which is the one-screen shell. It replaces
the `ModuleShell` wrapper that `modules.md` step 7 still mentions.

1. **`<module>-sections.ts`**: `<NS>_SECTIONS` (with `main` first), `<NS>_SECTION_INFO`
   (a label and a description for every section; the description becomes the menu hint),
   `<NS>_SECTION_ICONS`, and a `<ns>SectionHref(slug)` helper. Copy
   `documents-sections.ts`. Keep labels short and distinct, because a tab shows only its
   label (Household had to rename two "Import" sections).
2. **Count the sections, `main` excluded.** Up to about 9: flat. More: grouped (§3). Give
   each group a heading node with a `<ns>_section_<group id>` slot. Ungrouped sections
   beside groups fill the columns row by row; don't invent a group just to hold them.
3. **Register in `module-sections.ts`** (`SECTION_BUILDERS`, keyed by the full slug). The
   module draws no tree, but the tree on the classic Home lists its sections, and the
   breadcrumb and the compact bar there read the same builder.
4. **Write `<module>-shell.tsx` as a thin `OneScreenShell` wrapper** (§1a). Copy:
   - flat, with editor tabs: `documents-shell.tsx`
   - flat, no editors: `expense-shell.tsx` or `tools-shell.tsx`
   - grouped: `video-library-shell.tsx`
   - grouped with ungrouped sections, record pages and a form section:
     `journal-shell.tsx`
   - grouped with an admin-only group: `household-shell.tsx`
   Nothing else goes in the shell: no reads, no texture, no `TwoTierShell`. The one
   exception is the hero row's summary read (§1c): decide the three hero slots in the
   plan (§7c step 1) and add the module to [Hero row adoption](#hero-row-adoption).
5. **`<module>-section.tsx`** (server) wraps everything it returns in the shell:
   `<FooShell>…</FooShell>` (the module's own `*-shell.tsx` export), as `documents-section.tsx` and
   `expense-section.tsx` do. The route has no shell of its own. For `main`, follow
   [§8 Rules](#8-rules-and-donts): no heading, and an Instruction card or a small intro
   card. Every other section keeps its heading and its Instruction card.
6. **Editors and record pages.** List any `new` / `edit` / `<section>/<id>` route in
   `editorRoutes`, and any form-like section in `openerSections`. Every place such a page
   navigates away calls `useModuleTabs()?.closeCurrentTab()`, falling back to a plain
   navigation when the hook returns `null`. Prefer a dialog inside the section to a new
   editor route when the form is short (Household, Clips and Code Library do this).
7. **Icon slots** (§6): one `<ns>_section_<id>` per section and per group heading. Their
   `where` text names the menu and the tab. Propose the ids with the plan, and never
   rename them later.
8. **Add the module** to [Converted modules](#converted-modules) and to `design.md`'s
   one-screen list.
9. **Check by eye** on a desktop and at phone width: the menu shape (spiral, drop or
   columns), long labels in grouped columns, the tab bar scrolling, and any dialog
   against the floating cluster.

### 7b. Converting an existing two-tier shell

Every module is already converted, so this is history. It applies only if a module
comes back from an old branch on `ModuleShell` / `TwoTierShell`. Don't build anything
new that way.

1. Read the module's `*-sections.ts`, `*-shell.tsx` and `*-section.tsx`.
2. Make sure every section has a label, a description (it becomes the menu hint) and an
   icon. Count the sections; more than 9 means the grouped shape (§3), so the module
   needs groups. Use the ones its tree already has.
3. Rewrite `*-shell.tsx` as a thin `OneScreenShell` wrapper (slug, fallback name/icon,
   `iconNamespace`, sections), plus `editorRoutes` / `openerSections` where needed (§1a).
   The first five are the inputs `ModuleShell` took; grouped sections go in as heading
   nodes with `children` (`video-library-shell.tsx` is the grouped example).
   A module whose old shell was hand-built over `TwoTierShell` drops all of it: the
   texture and reader reads are `OneScreenShell`'s.
4. In `*-section.tsx`, apply the `main` rules in §8: drop its heading, and make sure it
   still opens on an Instruction card or a small intro card. Keep each other section's
   heading and its Instruction card.
5. Map the editor routes, if any, to tab labels. Every place the editor navigates away
   (Save, Cancel, Delete, a queue that finishes) calls `useModuleTabs()?.closeCurrentTab()`,
   falling back to its old destination.
6. Update the section slots' `where` text.
7. Keep the module's `module-sections.ts` entry: the tree on other modules still needs it.
8. Add the module to [Converted modules](#converted-modules), and to `design.md`'s list of
   shells that don't use the two-tier layout.
9. Check both layouts by eye: desktop and a phone-width window (or a pinned compact
   layout).

### 7c. Adding the hero row to a module

Items 1–3 of the 2026-12-26 changes are already on every module. This recipe is for
item 4: filling the hero's empty space (§1c). Do one module per change, and plan it
first like any multi-file change (`CLAUDE.md`). Journal is the reference:
`journal-shell.tsx`, `src/lib/journal/glance.ts`; and Documents (`documents-shell.tsx`,
`src/lib/documents/glance.ts`) for a summary read from a UTC `created_at` stamp.

1. **Decide each slot, and say so in the plan.** For each of the three, either name
   what goes there or write "none". The questions:
   - *Search (`heroActions`)*: does the module have a search the reader uses from more
     than one tab? It lands on the section that already shows results (Journal → Entries
     with `?search=`). Don't build a new search backend for the hero.
   - *Primary action (`heroPrimaryAction`)*: what does the reader **create** most often?
     It is a link to the section or editor route that already does it (Journal → New
     Journal Entry; a module with a `new` editor route uses that). One button, never
     two. If creating happens in a card or dialog inside a section, link to that
     section with `?new=1` and have the view open the form during render, then drop
     the param with `router.replace` (the tab remembers its full URL, so a param left
     behind reopens the form on every return). Expense's Transactions is the example.
   - *Summary (`heroSummary`)*: one fact worth seeing from every tab, a count and a
     recency at most ("312 documents · last filed 3 days ago"). Not a second dashboard:
     the Statistics cards on `main` stay where they are.
2. **Summary: write the library function first.** In `src/lib/<module>/glance.ts`:
   `get<Module>Glance(repo, today)` returning data, and `describe<Module>Glance(glance)`
   returning the line. Narrow the repository type with `Pick<…>` to the methods it
   reads, use one `COUNT` plus one newest-row read, and inject `today`
   (`todayIsoLocal()` at the call site). Colocated Vitest test: the normal line, today /
   yesterday / N days, a future date, an empty module. Export both from the module's
   `index.ts`. Phrase it with `src/lib/shared/glance.ts`: `formatCount`,
   `describeDaysAgo`, `daysBetweenIsoDates`, and `localDateOfUtcStamp` for a
   `datetime('now')` column (a row written at 11 p.m. must not read as tomorrow). If
   the repository has no count-plus-newest read, add one aggregate method
   (`SELECT COUNT(*), MAX(created_at)`, Documents' `getDocumentTally`) and give the
   module's test fake the same method.
3. **Search: use [`HeroSearch`](components.md#herosearch)** (`src/components/hero-search.tsx`,
   since 2026-12-26), never a copy: `targetHref` (the page that shows results),
   `param` (default `search`), `extraParams`, `placeholder`, `label`. It only
   navigates, so the target must already read the param from the URL. **If the target
   keeps the term in a local `useState` seeded from the prop, make it follow the URL**,
   or a hero search made while that tab is open changes the results but leaves the old
   text in the box (Documents' `syncedSearch` is the pattern).
4. **Wire the shell.** In `<module>-shell.tsx`, pass the three props to
   `OneScreenShell` (§1a). The shell reads the summary itself (it is a server
   component), so every page wrapped in it gets the line. The primary action is a
   `Button size="sm" href=…` with `title` and `ariaLabel`, its label wrapped in
   `<span className="max-lg:hidden">` so a phone shows only the glyph.
5. **Remove what moved.** If `main` had a controls row whose only job was the search or
   the "+ New" button, delete it (and its now-unused component), and set `main` to draw
   no heading row (Journal: `hidesHeading` includes `"main"`). A controls row that still
   does other work (Investments' favourites, refresh, Export for AI) stays, minus what
   moved. Fix any text that named the old place.
6. **Icons.** The search and "+" buttons are actions: plain glyphs, **no slot** (§6). No
   new slots are needed for the hero row.
   **A hero control that opens a `Modal` must portal it** (`createPortal(…,
   document.body)`). The hero is its own stacking context, and globals.css drops it to
   z-index 0 while any Modal is open, so a Modal rendered inside it paints under a
   textured page. Investments' ticker viewer is the example.
7. **Docs.** Fill in the module's row in [Hero row adoption](#hero-row-adoption), add the
   hero line to the module's section in `MyHomeBase_feature.md`, and mention any new
   lib function in `ARCHITECTURE.md` only if it adds a new pattern.
8. **Gates** (ask first, per `CLAUDE.md`): typecheck, lint on the changed files,
   lib-boundary, and the new glance test (`npx vitest run src/lib/<module>/glance.test.ts
   --pool=vmThreads`).
9. **Check by eye**, desktop and phone width: the search field opening into the free
   space and closing on Escape, the summary not colliding with the cluster (the hero's
   `pr-44`), a long module name with all three slots on a phone, and the hero while the
   spin-out menu is open (the slots sit under its scrim).

## 8. Rules and don'ts

### The module's home (`main`)

- **No heading.** The hero already names the module, so `main` draws no `<h1>` / `<h2>`
  and no title-only controls row. A controls row that does real work (Investments'
  favourites, refresh, Export for AI) stays, without the title. Once the module adopts
  the hero row (§7c), its search and "+ New" move up into the hero (Investments' ticker
  search did, 2026-12-26).
- **It must still open on an explanation.** If `main` already has an Instruction card
  or chip, keep it. Classroom keeps its chip in a row of its own above the register.
  **If it has none**, add a small intro card: a `CollapsibleCard title="Instruction"`,
  closed by default, with the section's description and one or two lines on how the
  screen works. Music Library (`music-section.tsx`) is the example. Don't let a heading
  removal leave a screen that opens straight on a bare list.
- **Exception:** a dashboard whose view explains itself may open on the view (CSV
  Analysis). Say so in the module's row in [Converted modules](#converted-modules).

### Other sections

- Every section other than `main` keeps its own heading and its Instruction card. A
  tab shows only the label, so the heading is where the reader sees the full name.
- Labels must be unique and specific within the module ("Import recipes", not
  "Import").

### Don'ts

- Don't build a module's own tab or menu. Use `ModuleMenuFan` and `ModuleTabBar`.
- Don't render section content client-side to dodge a navigation. Tabs are links (§2).
- Don't add a bottom bar, a `fixed` header, or a breadcrumb to a one-screen module.
- Don't put module logic in the tab bar. Tab-list rules go in `src/lib/module-tabs/`.
- Don't hard-code colours in the fan or the tabs. Tokens only, both light and dark themes.
- Don't skip the reduced-motion branch.
- Don't bring back the description paragraph, the blue home dot, or a full-strength
  inactive tab: they were replaced on purpose (2026-12-26).
- Hero row: no navigation in it (sections belong to the menu and the tabs), at most one
  primary action, and no summary text built in a `.tsx`: it comes from `src/lib/`.

## 9. The one-screen home

Home is not a module, but its `one-screen` layout (2026-12-28, switch
`home_screen_layout`, migration 0220) is drawn by the same `OneScreenFrame`. The classic
layout (`classic-home.tsx`, `HomeShell`, two-tier) is unchanged and is the default.
Mockup: `docs/mockups/home-one-screen.html`.

| Piece | File |
|---|---|
| Dispatcher: reads the switch, renders one or the other | `src/app/(protected)/page.tsx` |
| Classic, moved as it was | `src/app/(protected)/classic-home.tsx` |
| The Today tab | `src/app/(protected)/one-screen-home.tsx` |
| Shell (instead of `OneScreenShell`: Home has no `sys_modules` row and no sections) | `src/app/(protected)/home-one-screen-shell.tsx` |
| System tabs, `/systems/<id>` (redirect home under classic) | `src/app/(protected)/systems/[id]/page.tsx` |
| Words (greeting, summary line, tile figures, attention chips) | `src/lib/home-dashboard/glance.ts`, `attention.ts` |

**Frame props added for it, all optional, so no module changed:**

| Prop | What it does |
|---|---|
| `rootPath` | The pinned tab's route. Default `/modules/<slug>`; Home passes `/` |
| `heroTitle` | The hero heading when it differs from `module.name` (the greeting). `module.name` still names the pinned tab ("Today") |
| `atHome` | Draws the cluster's Home button lit, as the current page |
| `slotId` on a `MenuLink` / `ModuleTabRoute` | A slot to draw instead of `<namespace>_section_<id>`. Home's systems use `homescreen_system_<id>`, the Control Center's existing slots |

**The menu lists systems, not sections.** Each entry opens the system's tab. A system
with no module the reader can open is left out, as in the Control Center.

**Phases.** Phase 1 (shipped) covers the switch, the shell, the attention strip,
Today, the system tabs and Moments. Phase 2 adds recently visited sections and
*Jump back in* (`sys_user_recent_visits`), which replaces My Shortcuts on Today.
Phase 3 adds a per-person *Arrange* tab (`today_layout`) and the Ctrl K *Go to*
palette. Each phase's new slots are registered only when that phase ships.

## 10. Administration

Administration is not a module (no `sys_modules` row), but since 2026-12-31 it is drawn
by the same `OneScreenFrame`. Menu mockup: `docs/mockups/admin-one-screen-menu.html`
(option B chosen).

| Piece | File |
|---|---|
| The screens, in menu order: six loose system screens, then Configuration, Content, Display Settings and Screen Layout | `src/app/(protected)/admin/nav.ts` (`adminNav`; also feeds the classic Home's tree and the menu-item registry) |
| Menu, tab routes, editor routes and the hero's summary read | `src/app/(protected)/admin/layout.tsx` |
| The frame, the settings drafts and the hero's **Save** (`heroPrimaryAction`) | `src/app/(protected)/admin/admin-shell.tsx` |
| The pinned tab, `/admin`: an Instruction card, then one card per group; each screen has a `PopUpHint` carrying its status, and a status that needs attention is also written under it in red | `src/app/(protected)/admin/page.tsx`, `overview-view.tsx` |
| Words: the summary line and each screen's status | `src/lib/admin/glance.ts` (`describeAdminGlance`, `describeAdminStatuses`) |

- **Constants, not a lookup:** name "Administration", icon `shield`, slug `admin` (the
  tabs' storage key), `rootPath="/admin"`, `iconNamespace="admin"`.
- **Phone menu:** `menuCompactLayout="accordion"` (§3): four groups don't fit as columns.
- **Save** sits in the hero on every tab, enabled only while a draft is dirty. The drafts
  live in the admin layout, which stays mounted across tabs. **Reset to defaults** moved to
  a danger card on Configuration → Application: it resets every application-wide setting.
  No `fixed` bar.
- **Editor tabs:** Add quote and Import quotes (opened from Daily Quotes; they left the
  menu and are re-emitted in `menu-item-source.ts` so saved toolbar rows keep working) and
  User preferences (`match: "prefix"`).
- **Retired headings:** `daily-quote` and `locations`; their slots stay registered. New
  heading slots: `admin_section_content`, `admin_section_screen_layout`.
- The app-wide navigation texture is not drawn here any more: there is no tree.

## Converted modules

| Module | Slug | Since |
|---|---|---|
| Document Library | `documents` | 2026-12-24 (pilot) |
| Video Library | `video-library` | 2026-12-24. First grouped module: Watch (8) and Manage (6) as two menu columns. Editor tabs "File a video" (`new`, one tab the intake queue walks) and "Edit video" (`edit`, keyed by `?edit=`) |
| My Journal | `journal` | 2026-12-24. Grouped with a lead: six ungrouped sections row by row, then Data Management (5) and Configuration (4). Record tabs "Entry" (`entries/<id>`) and "Saved location" (`saved-locations/<id>`), both `match: "prefix"`. New Journal Entry is a section whose tab closes back to its opener. Edit happens inside the entry page, so no edit route. Its two compact-only screens (entry form, Calendar) render inside the frame |
| Investments | `investments` (slot namespace `stock`) | 2026-12-24. Grouped, no lead: Portfolio (6) and Research (5). The groups are new with this change (the tree was flat); `STOCK_SECTIONS` was reordered to group order so the tree's headings don't repeat. The Dashboard keeps its controls row (favourites, refresh, Export for AI; the ticker search moved to the hero 2026-12-26) without a title. No editor or record routes: every in-module link goes to a section |
| Expense | `expense` | 2026-12-24. Flat: seven sections in the spiral, no groups. The Home screen draws no heading and has no controls row, so it opens on its Instruction card. No editor or record routes: Meta Data, Dashboard and Analysis links land on Transactions or Analysis with their query string (`?groupBy=`, `?date=`, `?tab=`), and the Journal's `expenseDateHref` links open the Transactions tab |
| Household | `household` | 2026-12-24. Grouped with a lead, and the first with **three** columns: Configuration (admins only) alone on the first row (for everyone else the headings take it), then Recipes (2), HSA Tracker (1) and Home Products (3), the tree's existing groups and heading slots. On a phone a column's label gets ~70 px, so "Types, Brands, Vendors & Tags" is cut off with `…`. The two Import sections were relabelled "Import recipes" and "Import products" (slugs and slots unchanged), because a tab shows only its label. No editor or record routes: the HSA, product and document editors are dialogs inside their section. The Home screen draws no heading and has no controls row |
| Tools | `tools` | 2026-12-25. Flat: six sections in the spiral, no groups. The Dashboard draws no heading and has no controls row; its "Open" cards link to sections, so they open tabs. No editor or record routes |
| Games | `games` | 2026-12-25. Flat: Scores and Configuration. The old shell was hand-built over `TwoTierShell`; all of it went. The Arcade draws no heading (its view switch lives in the view, not a controls row). A game plays in a `Modal size="full"`, not a route, so no editor routes. While any Modal is open, `html[data-shell="one-screen"]:has(.modal-layer)` drops the floating cluster and the hero to z-index 0: with a module texture, the Modal is trapped in `[data-app-texture]`'s stacking context and the cluster used to paint over its close button. Applies to every one-screen module |
| Clips | `clips` | 2026-12-25. Flat: three sections. The editor and viewer are dialogs (the viewer a `Modal size="window"`); the filters only change the query string, which the tab remembers. No editor or record routes. The Home screen draws no heading |
| Code Library | `code-library` (slot namespace `code_library`) | 2026-12-25. Flat: two sections. The snippet editor is a dialog and the filters live in the query string. No editor or record routes. The Home screen draws no heading |
| CSV Analysis | `csv-analysis` (slot namespace `csv`) | 2026-12-25. Flat: four sections. No editor or record routes. The Dashboard draws no heading and has no Instruction card, so it opens on its view |
| Picture Gallery | `picture-gallery` (slot namespace `gallery`) | 2026-12-25. Flat: three sections. The full-screen `PhotoViewer` portals into `document.body` at z-50, so it clears the floating cluster without the Modal rule. No editor or record routes |
| Music Library | `music-library` (slot namespace `music`) | 2026-12-25. Flat: five sections. The Library's nine views live in `?view=`, which the tab remembers. The Library had no Instruction card, so with its heading gone it opens on a **small intro card** (a closed `CollapsibleCard`) instead of straight on the track list. Magic Playlist keeps its Instruction chip beside its heading |
| Classroom | `classroom` | 2026-12-25. The last module, and the last hand-built `TwoTierShell`; all of it went. Grouped, no lead: Attendance (6) and Exam (3), the tree's existing groups and heading slots, headings on the first row. No editor or record routes: Exam Maker's `?edit=<id|new>` is a query string on its section, which the tab remembers (saving a new exam stays in the tab), and "Back to exams" is a link that opens the Exams tab. The roster import and student record live inside Rosters. The Home screen draws no heading but keeps its Instruction **chip** in a row of its own above the register. Every other `router.push` (class picker, Edit records, Report) stays inside its own section |

## Hero row adoption

Which modules fill the hero's empty space (§1c, recipe §7c). Items 1–3 of the
2026-12-26 changes (hint dot, Home in the cluster, grey inactive tabs) need no row here:
every module has them. "Leads" are starting points drawn from what each module already
has, not decisions; settle each slot in the module's plan.

| Module | Search | Summary | Primary action | Status / leads |
|---|---|---|---|---|
| My Journal | `HeroSearch` → Entries `?search=` | `describeJournalGlance`: "8,361 entries · last written today" | `+ New entry` → New Journal Entry | **Done 2026-12-26.** The home tab's search-only row was removed |
| Document Library | `HeroSearch` → home tab `?search=` | `describeDocumentsGlance`: "312 documents · last filed 3 days ago" (newest `created_at`, read as a local date) | `+ File document` → `/modules/documents/new` | **Done 2026-12-26.** The filter row's "File a document" button was removed; the home search box now follows the URL |
| Video Library | `HeroSearch` → home tab `?search=` | `describeVideoLibraryGlance`: "862 videos · 342 short · last filed 2 days ago" (short videos counted apart, Min 2026-12-26; newest `created_at` of either kind) | `+ File videos` → Intake (not `/new`, which needs files already picked) | **Done 2026-12-26.** The home tab's "File from intake" button was removed and its three empty-list messages reworded; the home search box now follows the URL |
| Investments | `StockTickerSearch` (route-local: a typeahead that opens the ticker viewer, not a results page), moved up from the Dashboard's controls row | `describeInvestmentsGlance`: "14 holdings · last captured today" (distinct tickers with shares left; newest daily snapshot). **No money**, on purpose (Min 2026-12-26) | none: recording a transaction is a card in Transactions | **Done 2026-12-26.** The viewer is now portalled to `<body>`: a Modal rendered inside the hero sits in its stacking context, which drops to z-index 0 while a Modal is open. **Any hero action that opens a Modal must portal it** |
| Expense | none: Transactions searches inside its grid, not the URL | `describeExpenseGlance`: "1,240 transactions · latest dated 2 days ago · 12 awaiting rules" (newest `transaction_date`; the rules queue only when non-zero) | `+ Add transaction` → Transactions `?new=1`, which opens the Add card and then drops the param | **Done 2026-12-26.** The pattern for a create form that lives in a card or dialog: a `?new=1` the view reads during render and removes with `router.replace`, because the tab remembers its full URL |
| Household | — | — | — | **Skipped by decision (Min, 2026-12-26).** Three unrelated record types (Recipes, HSA, Home Products): only Recipes searches by URL, every create is a dialog in its own tab, and the home tiles already carry each area's count, so any slot would cover a third of the module or repeat the tiles |
| Tools | — | — | — | **Skipped by decision (Min, 2026-12-26).** Six separate utilities, no main record, no URL search; the Dashboard's "Open" cards already are the module's front door. Considered and declined: an open to-do count with a "+ To-do" link |
| Games | — | — | — | **Skipped by decision (Min, 2026-12-26).** No search (the Arcade is a catalogue), no create route (a game is a `Modal`). Considered and declined: "Last played Mahjong (Skylar) · 2 days ago", which would have needed one read across `gam_scores` and `gam_chess_results` and still missed games that record no result |
| Clips | `HeroSearch` → home tab `?search=` | `describeClipsGlance`: "214 clips · last kept yesterday" (newest `created_at`, local date) | `+ New clip` → home tab `?new=1`, which opens the composer on a plain note and drops the param | **Done 2026-12-26.** The home tab's "Clips kept N" box was removed (it counted the filtered list); the Filtering card's search box stays (it combines with category and tag) and now follows the URL; the quick-compose bar stays for its checklist and drawing shortcuts |
| Code Library | `HeroSearch` → home tab `?search=` (its filter box already followed the URL) | `describeCodeLibraryGlance`: "87 snippets · last added 5 days ago" (newest `created_at`, local date) | `NewSnippetButton variant="hero"`: opens the editor dialog in place, on any tab, portalled to `<body>` | **Done 2026-12-26.** The pattern for a self-contained create dialog: reuse its button in the hero rather than a `?new=1`. The count row's button was removed; its count stays (it says how many match a filter); the empty library keeps its own button |
| CSV Analysis | none: nothing searches across datasets | `describeCsvAnalysisGlance`: "4 datasets · 182,340 rows" (from `listEntries`, the metadata table; no new repository read, no recency) | `+ New entry` → Dashboard `?new=1`, which opens the New CSV Analytic Entry form and drops the param (Min chose it over "+ Import files") | **Done 2026-12-26.** The Dashboard's "New Entry" toggle was removed; its intro sentence stays; the form closes with its own Cancel |
| Picture Gallery | none: the gallery has no text search | `describeGalleryGlance`: "41,206 photos indexed · 12 albums" (`countIndexed` on the Magic List index, `listSummaries` for albums; no NAS walk) | none: nothing is uploaded; New album is a dialog in Albums | **Done 2026-12-26.** Summary only (Min) |
| Music Library | `HeroSearch` (`param="q"`, `extraParams={{ view: "all-songs" }}`) → Library, All Songs | `describeMusicGlance`: "4,210 tracks · last scanned 3 days ago" (newest *completed* scan run's `finished_at`; "scanning now" while the newest is running; no new repository read) | `+ Scan music` → Scan Music | **Done 2026-12-26.** All Songs' search moved from component state to `?q=` (read and written, `replace`), so the URL is the one truth; Albums, Artists and Folders keep their own client-side boxes |
| Classroom | none: nothing searches text | `describeClassroomGlance`: "6 classes · 84 students · 12 exams" (three existing lists; zero exams left out; no recency) | none (Min): taking attendance is the home tab's register; "+ New exam" was considered and declined | **Done 2026-12-26.** Summary only |
