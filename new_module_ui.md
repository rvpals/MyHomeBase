# One-Screen Module UI — coding guide

How to build a module as **one screen**: the module's name, a spin-out menu beside it, and
its sections opening as closable tabs. This replaces the desktop navigation column and the
phone bottom bar *for that module only*.

- **Pilot:** Document Library (`documents`).
- **Reference mockup:** `docs/mockups/document-library-one-screen.html` (updated 2026-12-25
  for the raised tabs, the blue home dot and the menu without Home). Open it in a
  browser; it shows the motion, the tabs and the phone layout.
- **Status:** opt-in, one module at a time. A module not converted keeps the two-tier
  shell exactly as `design.md` → *Navigation* describes. Every converted module is listed
  in [Converted modules](#converted-modules) at the bottom.

Read this together with `ARCHITECTURE.md` (layering), `design.md` (tokens, motion,
phone/desktop) and `coding-guide.md` (icon slots). This guide only covers what is
different about a one-screen module.

---

## 1. Anatomy

```
┌──────────────────────────────────────────────────────────────────┐
│ [icon] Module Name [≡]                           ╭(bell) (you)╮  │  ← hero + floating cluster
│ One or two lines saying what this module is for.                 │
│                                                                  │
│ • [▦ Module Name] [◎ Section A ✕] [◎ Section B ✕]                │  ← home dot + tab bar
│ ──────────────────────────────────────────────────────────────── │
│                                                                  │
│   the active tab's content: the section's own route              │  ← tab body
│                                                                  │
└──────────────────────────────────────────────────────────────────┘
```

| Part | What it is | Where it comes from |
|---|---|---|
| **Hero** | Module icon, module name, the menu button `≡`, the description | `sys_modules` (name, icon, description), read server-side by `OneScreenShell` |
| **Floating cluster** | Message bell (admins only) + profile menu in a small pill **pinned top-right**; stays put while the page scrolls | `FloatingUtilityCluster`. See §1a |
| **Menu button** | Opens the spin-out menu. Turns into `✕` while open | `ModuleMenuFan` |
| **Home dot** | A small blue dot before the tabs: one click back to the application home screen. The menu has no Home item | `ModuleTabBar` (`homeHref`) |
| **Tab bar** | The pinned home tab, then one tab per opened section, each with `✕`. Every tab is a raised button, opaque over the texture | `ModuleTabBar` |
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

### 1a. The floating cluster is the one exception

The closed list of floating surfaces (`design.md` → *The floating layer*) has **one**
sanctioned exception: `FloatingUtilityCluster`. A one-screen module has no header, and the
profile menu is the way to log out, so it floats top-right where it can't be lost.

- It is **not** a `FLOATING_COMPONENTS` entry. Those can be switched off, and a profile
  menu that can be switched off is a screen with no way to log out.
- A floating puck docked top-right queues **below** it (globals.css).
- On a phone the hero starts a row lower, so the cluster has its own row above the name.
- **Not a precedent.** Anything else that wants to float still registers in
  `FLOATING_COMPONENTS`.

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
blue dot before the tabs (§4), always in view, so the menu carries only the module.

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

The strip itself (the dot, the button look, the drag) is the reusable
[`OnePageUiTab`](components.md#onepageuitab-1page_ui_tab), registered as **1PAGE_UI_TAB**;
`ModuleTabBar` maps a module's tabs onto it. Another one-page screen uses `OnePageUiTab`
directly and gets the same dot and tabs.

| Rule | Detail |
|---|---|
| Home dot | A small **blue dot** before the pinned tab: one click goes to the application home screen. It sits outside the strip that scrolls sideways, so a phone never scrolls it away. A link, not a tab (it leaves the module); about 10 px in a 32 px target. Its blue is a literal, the one documented exception to theme tokens here (`design.md`) |
| Look | Every tab is a **raised button**: opaque `--paper-raised`, a border all round, `.card-raised` / `.card-raised-hover`, a gap between tabs. The active tab has a brass border. Opaque, so the module's texture never blends into a tab. A rule runs under the row, with a gap above it |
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
| Hero | Name 34px, description up to ~640px wide; right padding keeps the name clear of the cluster | Name 24px, icon 40px; starts a row lower so the cluster has its own row |
| Menu | Spiral, pills to the right | Straight drop, pills to the left |
| Tabs | Full labels | Same, horizontally scrollable |
| Bottom edge | Free | **Free**: no bottom bar. The music player keeps its place |

`html[data-shell="one-screen"]` reserves no side column and no bottom bar. It is a fourth
value next to `two-tier`, `tree` and `horizontal`, for the reason those three are
separate: the reservations must never stack.

## 6. Icons

| Place | Slot |
|---|---|
| A section's menu item and its tab | The section's **existing** `<ns>_section_<id>` slot. It is the same place (the section's navigation mark) drawn in the module's new navigation, so a user's upload carries over |
| The home dot | **No slot.** A coloured dot, not an icon: an uploaded picture would stop it being the dot. `chrome_module_menu_home` (the old menu Home item) is retired, kept registered so an upload isn't orphaned |
| The pinned tab and the hero icon | The module's own icon (`sys_modules.icon`). Not a slot, per `coding-guide.md` |
| `≡` / `✕` on the menu button, `✕` on a tab | Actions, not places: plain glyphs, no slot |

When converting a module, update the `where` text of its section slots to name the menu
and the tab. **Never rename the ids.**

## 7. Converting a module: checklist

1. Read the module's `*-sections.ts`, `*-shell.tsx` and `*-section.tsx`.
2. Make sure every section has a label, a description (it becomes the menu hint) and an
   icon. Count the sections; more than 9 means the grouped shape (§3), so the module
   needs groups. Use the ones its tree already has.
3. Rewrite `*-shell.tsx` as a thin `OneScreenShell` wrapper (slug, fallback name/icon,
   `iconNamespace`, sections). Same five inputs `ModuleShell` takes; grouped sections go
   in as heading nodes with `children` (`video-library-shell.tsx` is the grouped example).
   A module whose old shell was hand-built over `TwoTierShell` drops all of it: the
   texture and reader reads are `OneScreenShell`'s.
4. In `*-section.tsx`, drop the `<h1>` for `main` (the hero names the module). Keep each
   other section's heading and its Instruction card.
5. Map the editor routes, if any, to tab labels. Every place the editor navigates away
   (Save, Cancel, Delete, a queue that finishes) calls `useModuleTabs()?.closeCurrentTab()`,
   falling back to its old destination.
6. Update the section slots' `where` text.
7. Keep the module's `module-sections.ts` entry: the tree on other modules still needs it.
8. Add the module to [Converted modules](#converted-modules), and to `design.md`'s list of
   shells that don't use the two-tier layout.
9. Check both layouts by eye: desktop and a phone-width window (or a pinned compact
   layout).

## 8. Don'ts

- Don't build a module's own tab or menu. Use `ModuleMenuFan` and `ModuleTabBar`.
- Don't render section content client-side to dodge a navigation. Tabs are links (§2).
- Don't add a bottom bar, a `fixed` header, or a breadcrumb to a one-screen module.
- Don't put module logic in the tab bar. Tab-list rules go in `src/lib/module-tabs/`.
- Don't hard-code colours in the fan or the tabs. Tokens only, both light and dark themes.
- Don't skip the reduced-motion branch.

## Converted modules

| Module | Slug | Since |
|---|---|---|
| Document Library | `documents` | 2026-12-24 (pilot) |
| Video Library | `video-library` | 2026-12-24. First grouped module: Watch (8) and Manage (6) as two menu columns. Editor tabs "File a video" (`new`, one tab the intake queue walks) and "Edit video" (`edit`, keyed by `?edit=`) |
| My Journal | `journal` | 2026-12-24. Grouped with a lead: six ungrouped sections row by row, then Data Management (5) and Configuration (4). Record tabs "Entry" (`entries/<id>`) and "Saved location" (`saved-locations/<id>`), both `match: "prefix"`. New Journal Entry is a section whose tab closes back to its opener. Edit happens inside the entry page, so no edit route. Its two compact-only screens (entry form, Calendar) render inside the frame |
| Investments | `investments` (slot namespace `stock`) | 2026-12-24. Grouped, no lead: Portfolio (6) and Research (5). The groups are new with this change (the tree was flat); `STOCK_SECTIONS` was reordered to group order so the tree's headings don't repeat. The Dashboard keeps its controls row (search, favourites, refresh, Export for AI) without a title. No editor or record routes: every in-module link goes to a section |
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
