# One-Screen Module UI — coding guide

How to build a module as **one screen**: the module's name, a spin-out menu beside it, and
its sections opening as closable tabs. This replaces the desktop navigation column and the
phone bottom bar *for that module only*.

- **Pilot:** Document Library (`documents`).
- **Reference mockup:** `docs/mockups/document-library-one-screen.html`. Open it in a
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
│ [▦ Module Name] [◎ Section A ✕] [◎ Section B ✕]                  │  ← tab bar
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
| **Tab bar** | The pinned home tab, then one tab per opened section, each with `✕` | `ModuleTabBar` |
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

1. **Home**: back to the application home screen (`tree.home.href`). Always first. Drawn
   filled in the brass colour so it never reads as a section.
2. Every section of the module, in `*_SECTIONS` order, **except `main`** (that is the
   pinned tab, even when a group lists it).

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
| Grouped | Desktop | Home (and any ungrouped sections) stacked from the spiral's first spot; then one column per group, headings 52 px below | columns at x = `104 + c × 240` px; items 40 px under the heading, then every 46 px |
| Grouped | Compact | The same columns, but lined up with the **screen**: the screen's width split evenly, 16 px margins, pills to the right | the button's position is measured when the menu opens |

The flat shapes hold up to about 9 items. Past that, group the sections (the tree's
groups are usually the right ones) rather than squeezing the spacing. A grouped column
cuts a long label off with `…` at the column's width; the item's tooltip keeps it whole.
Keyboard order is Home, the ungrouped sections, then each group's, top to bottom.

**Motion:** a named class in `globals.css` with a `prefers-reduced-motion` branch (see
`design.md` → *Motion*). Under reduced motion the items appear in place and only fade; the
button doesn't rotate.

## 4. Tabs (`ModuleTabBar`)

| Rule | Detail |
|---|---|
| Pinned tab | The module's home (`main`). Module icon + module name, **no `✕`**. Always first |
| Opening | From the menu, or by arriving at a section URL directly (link, bookmark, tree on another module). Arriving at a section that has no tab adds one |
| Dedupe | One tab per section. Picking an open section switches to it |
| Remembered href | Each tab remembers the **full URL it was last on**, query string included, so switching away and back restores its filters |
| Closing | `✕` on the tab, or a middle-click. Closing the active tab moves to the tab on its right, else its left (browser behaviour) |
| Editor routes | `new` / `edit` open as a tab ("New document", "Edit document") with `✕`. Saving or cancelling closes it and returns to the tab it came from: the editor calls `useModuleTabs()?.closeCurrentTab()`, falling back to its old navigation when the hook returns `null` |
| Persistence | `sessionStorage`, keyed per module: survives a reload, belongs to that browser window, starts fresh in a new window |
| Overflow | The bar scrolls sideways; the active tab scrolls into view |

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
| The menu's Home item | `chrome_module_menu_home`, shared by every one-screen module (default concept `grid`, like `chrome_tree_home`) |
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
