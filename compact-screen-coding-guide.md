# Compact-screen coding guide

How to give **one screen** its own phone layout, a *compact-only screen*, without
touching the desktop version or any other screen.

Read this before you add a `-compact` file. The short rules are in
[design.md → *Compact-only screens*](design.md); this guide gives the reasons behind them,
the step-by-step recipe and the mistakes to avoid. The first screen built this way, the
Journal entry form, is worked through as an example in §9.

---

## 1. What a compact-only screen is (and is not)

The app has two layouts, split at **1024px**:

| | |
|---|---|
| `compact` | below 1024px: a phone, a tablet in portrait, a half-width window, or anyone who pinned compact |
| `full` | 1024px and up |

**Almost every screen is one component for both.** The narrow version is a restyle using
`max-lg:` classes, plus a few `useIsCompact()` switches *inside* shared components (the
`DataGrid` card list, the Top Tags chips, `Modal` dropping its drag). That remains the
default, and nothing in this guide changes it.

A **compact-only screen** is the one deliberate exception. The screen has a second layout
file, `<name>-compact.tsx`, used only on compact. Full keeps rendering the original file
unchanged.

**Use one when** the phone needs a *different set of things in a different order*, not a
narrower copy:
- the desktop uses tabs or side-by-side cards that would become a long scroll on a phone;
- the phone's main task is different (writing first, details later);
- the desktop controls rely on hover, double-click or a wide toolbar.

**Don't use one when:**
- stacking, spacing, hiding a column or making tap targets bigger is enough. Use `max-lg:`.
- only one *part* of the screen differs. Switch that component, not the page.
- the difference is in a shared component (`DataGrid`, `Modal`). Fix it there and every
  screen benefits.
- you want to change navigation. Compact-only screens never touch the shell (§6).

Every compact-only screen is a second layout someone has to keep in step with the first.
That cost only pays off when the phone version really is a different design.

---

## 2. The non-negotiables

1. **Opt-in per screen, by code.** A screen gets a compact layout only when someone adds
   the file *and* edits that screen's switch. Nothing looks for `-compact` files
   automatically. A screen without one renders exactly as before.
2. **Full stays exactly as it was.** Don't restyle the desktop file to make room. If the
   desktop markup has to change at all, it should only be lifting shared logic out (§4).
3. **Same form, same data.** Both layouts take the **same props type** and run the **same
   state and behaviour**. They differ only in what they draw.
4. **Logic stays in `src/lib/`.** This adds a layout, not a second set of business rules.
   Anything the compact layout decides, such as what a summary says or what counts as
   empty, is a lib function with a test.
5. **The compact file never imports private pieces of the desktop file**, and the desktop
   file never imports the compact file's, except the one switch that picks between them.
   Anything both use moves to a shared hook, a shared `-parts.tsx` file, or
   `src/components/`.
6. **Content only.** The compact screen replaces the page body. The one-screen
   frame (hero, menu, tabs, floating cluster), the music player and the floating layer
   stay the shell's (§6).
7. **Register it.** Add a row to the table in design.md → *Compact-only screens* in the
   same change.
8. **Never render both and hide one** (`max-lg:hidden` + `lg:hidden`). Both trees mount,
   both load their data, and charts measure a hidden container at zero width.

---

## 3. Choosing where to switch

There are exactly two places a switch may live. Choose by **where the screen is rendered
from**.

### 3a. The screen is a section: switch in the server `case`

Use this when the screen is one of a module's sections, rendered from its `*-section.tsx`
switch. The server reads the layout from the cookie, so compact can **load only what it
draws**:

```tsx
// journal-section.tsx (a server component)
import { cookies } from "next/headers";
import { resolveViewport, VIEWPORT_COOKIE } from "@/lib/viewport";

case "main": {
  const cookieStore = await cookies();
  const viewport = resolveViewport({ cookieValue: cookieStore.get(VIEWPORT_COOKIE)?.value });
  if (viewport === "compact") {
    return <JournalViewCompact {...loadCompactHome(deps, userId)} />;
  }
  return <JournalView {...loadHome(deps, userId)} />;   // unchanged
}
```

- Each branch may call a different lib loader. That's the reason to switch on the server.
- Both loaders are lib functions, callable from the CLI like any other use-case.

### 3b. The screen is rendered from a client component: switch on `useIsCompact()`

Use this when the screen appears inside a dialog, a viewer, or several callers. The Journal
entry form is the example: New Entry is a section, but **Edit renders inside
`JournalEntryFullViewer`**, a client component that is sometimes a modal, and Review Data's
merge draft renders it in a dialog too. There's no server `case` covering all three.

Switch inside the component the callers already render, so none of them change:

```tsx
// journal-entry-editor.tsx
export function JournalEntryEditor(props: JournalEntryEditorProps) {
  const isCompact = useIsCompact();
  return isCompact ? <JournalEntryEditorCompact {...props} /> : <JournalEntryEditorFull {...props} />;
}
```

Everyone who rendered `<JournalEntryEditor>` gets the phone layout on compact automatically.
**Decide deliberately whether every caller should get it.** List them with
`grep -rn "<YourComponent" src/` and name each one in the plan.

### How the layout value is decided (and why it is safe to switch on)

`src/lib/viewport` picks the layout from three signals, in strict order:

1. **A layout the reader pinned** on the Account page. It always wins.
2. **The measured width**, applied once by `ViewportCorrector` when the page opens.
3. **The User-Agent**, guessed in `proxy.ts` before any JavaScript runs.

What this means for a compact-only screen:

- **The value doesn't change while the page is open.** The corrector measures once and
  ignores resizing, so a screen can't flip layouts while someone is typing. Dragging a
  window across 1024px takes effect on the next load.
- **The first paint can be wrong, once.** iPadOS Safari reports itself as a Mac, and
  "Request Desktop Website" sends a desktop User-Agent from a phone. The corrector then
  rewrites the cookie and calls `router.refresh()`, and the right layout renders.
  **Anything held only in component state is lost at that switch**, which is acceptable
  because it happens once, on the first visit.
- **Someone may pin full on a phone**, and then gets the desktop screen on purpose. Don't
  "fix" that.

---

## 4. Sharing state: lift it into a hook

If the screen has state and handlers (a form, a filter, a wizard), **don't copy them into
the compact file.** Two copies of save logic will drift, and the first bug fixed in only
one of them is a data bug.

Move them, unchanged, into a hook both layouts call:

```
use-<name>.tsx          state, effects, handlers, derived values; returns one object
<name>.tsx              the switch + the full layout (markup unchanged)
<name>-compact.tsx      the compact layout
<name>-parts.tsx        pieces both layouts draw (dialogs, icons, small helpers)
```

**How to move it safely:**
- **Copy by line range with a script, don't retype it.** The Journal split used a small
  Node script that sliced the original file at line ranges checked against expected
  content, and stopped if any line had moved. Retyping 460 lines of handlers is how a
  `!` goes missing.
- The hook returns **one object**. The full layout destructures exactly the names its JSX
  already uses, so the JSX stays character-for-character the same.
- After the move, run typecheck and lint. Unused-name warnings in the full layout tell you
  which returned names it doesn't need, so remove them from its destructure.
- If a handler relied on something only one layout has (the desktop switching to a tab),
  add an **option** to the hook rather than a layout check inside it:

  ```ts
  // use-journal-entry-form.tsx
  export function useJournalEntryForm(props, options: { onInvalidTemperature?: () => void } = {}) {
    // …inside handleSave, where the desktop already does setActiveTab("location"):
    options.onInvalidTemperature?.();
  }
  // compact: useJournalEntryForm(props, { onInvalidTemperature: () => setSheet("place") });
  ```
- The hook file is `.tsx` only if it returns elements (the Journal one returns the content
  texture underlay). Otherwise use `.ts`.
- **State must live in the hook, above anything that unmounts.** `Tabs` unmounts hidden
  panels, and a `Modal` sheet unmounts when it closes. A field whose state lives inside a
  sheet loses its value when the sheet closes.

**Dialogs that float over either layout** (confirm discard, the encrypt prompt, the combo
picker, fullscreen) go into a single `<…Overlays editor={editor} />` component in the
parts file, rendered by both layouts. Then there's one copy of each dialog.

Screens with no state (a read-only home page) don't need a hook. The two layouts take the
same props from the server.

---

## 5. Building blocks

Use these rather than hand-rolling phone UI.

| Need | Use | Notes |
|---|---|---|
| A panel that slides up from the bottom | `Modal size="sheet"` | Bottom sheet on compact (full width, anchored to the bottom, ≤85vh, clears the home indicator); a plain `md` dialog on full. Keeps Escape, the focus trap, scroll lock and dialog stacking. Give it a `footer` with **Done**. |
| A pill standing for a group of fields | `DetailChip` | Dashed name when empty, solid summary when filled, `+N` overflow, `isInvalid` red edge. The summary text comes from lib. |
| Text that summarises a value | a lib function + test | e.g. `summarizeNames`, `summarizeWeather`, `summarizeLocations`, `summarizeCount` in `src/lib/journal/entry-summary.ts`. Never build "a · b +1" inline in the TSX. |
| A full-screen dialog | `Modal size="full"` | For a task, not a group of fields. |
| A choice from a list with icons | `IconSelect`, `TokenPicker` | Same components as desktop, placed in a sheet. |
| Layout breakpoint | `useIsCompact()` | Not a `max-lg:` media query: the layout can be pinned. |

**Touch and phone rules:**
- **44px minimum** for anything tappable. The Journal layout uses `h-11` pills and
  `!h-11 !w-11` square buttons.
- **No hover-only controls, no double-click, no right-click.** Swap them for something
  explicit: the desktop's double-click-for-now became an "Add time" button.
- **Avoid long press.** On a phone it often selects text or opens the system menu instead.
- **Native date and time inputs:** put the real `<input type="date">` *over* the styled
  pill (`absolute inset-0 opacity-0`) so a tap lands on it and opens the phone's own
  picker. An input sized to `0` won't open it.
- **One sheet at a time.** If a sheet needs another dialog (the combo picker), close the
  sheet first. A sheet on top of a sheet is a maze on a phone.
- **Errors must show where the reader is.** A sheet covers the page, so render the error
  line inside the open sheet as well as on the page.
- **Keyboard focus:** `autoFocus` puts the cursor in a field, but **iOS Safari often won't
  open the keyboard** for focus that didn't come from a tap. Treat it as a nicety and test
  on a real iPhone. Only autofocus when the reader came to type (New, not Edit).
- Use `enterKeyHint` on inputs. "next" in a title field, with Enter moving focus on,
  matches what the phone keyboard's button says.

---

## 6. The shell: what you must not touch

The compact screen is **page content**. Every module is one-screen (`new_module_ui.md`),
so a module's compact screen renders as **tab body** inside `OneScreenFrame`. These
belong to the shell and are shared:

- **The one-screen frame:** the hero (module name, hint dot, menu button, hero actions,
  summary), the spin-out menu, the tab bar, and the floating Home + bell + profile cluster
  (`FloatingUtilityCluster`). This is the module's navigation.
- **The music player** bar.
- **The floating layer** (`FloatingLayer`).
- On the two-tier screens only (Home, Admin): **the header** and **the bottom section
  bar** (`SectionPanel`).

See `new_module_ui.md` → *§5a Compact-only screens render inside the frame*.

So:
- **No new `fixed bottom-0` bar.** The bottom edge is already taken by the music player
  (and by the section bar on a two-tier screen). A sticky action bar sits *above* them.
  In a one-screen module `--section-trigger-height` is 0, so the same formula works on
  both shells; keep it:

  ```tsx
  const stripPosition = inDialog
    ? "bottom-0"
    : "bottom-[calc(var(--section-trigger-height)+var(--music-player-height,0px)+env(safe-area-inset-bottom))]";
  <div className={`sticky ${stripPosition} z-20 …`}>…</div>
  ```

  Use `sticky`, not `fixed`, so it stays in the page flow (never covering the last field)
  but pins while the content is taller than the screen. `z-20` keeps it under the shell
  (`z-30`) and dialogs (`z-50`).
- **A sticky toolbar sticks at `top-[var(--shell-sticky-top,0px)]`**, not `top-0`, so
  the floating cluster doesn't cover its right end (0 on the two-tier shell).
- **No module or section navigation in the screen.** No tab rows pretending to be sections,
  no back-to-home bars. Navigation belongs to the one-screen menu and tab bar (or to
  `SectionPanel` on a two-tier screen). To leave a record or a form, call
  `useModuleTabs()?.closeCurrentTab()`.
- **Nothing about where you are may float.** That belongs to a navigation tier (design.md →
  *The floating layer*).
- Inside a dialog (`inDialog`), the bar sticks to the dialog's own bottom, because the
  dialog already covers the shell's bars.

---

## 7. Icons

Compact layouts tend to add icons: chips, sheet headings, menu rows. The usual slot rules
apply ([coding-guide.md → *Icons: use a slot*](coding-guide.md)):

- **Reuse the desktop's slot** when it marks the same thing (Date/Time and Categories &
  Tags reuse `journal_group_date_time` and `journal_group_categories_tags`).
- **A new group or place gets a new slot**, named `<area>_<kind>_<name>`, with `where`
  saying it's the phone layout (e.g. "Journal → New Entry or Edit (phone) → Details →
  Location chip, and its sheet heading.").
- **Row actions and state icons don't get slots:** Close, ⋯, Pin and Lock, the handwriting
  and fullscreen toggles.
- **Propose the ids in the plan and wait for confirmation.** Ids are permanent once anyone
  uploads an icon for them.
- If no existing icon fits, add a hand-drawn one to `TREE_ICONS` (`tree-icons.tsx`) **and**
  `TREE_ICON_NAMES` (`src/lib/icons/tree-icon-names.ts`). Typecheck enforces that the two
  match, and themed icon sets fall back to the hand-drawn icon. The Journal work added
  `cloud` for Weather this way.

---

## 8. Step by step

### Plan (then stop and wait, per CLAUDE.md)
1. **Mock it first.** Make a static HTML mockup in `docs/mockups/<screen>-compact-mockup.html`
   with phone frames for each state (blank, filled, each sheet, the ⋯ menu), using the
   theme's tokens, with the shared shell outlined as "shared". Agree the answers to the
   open questions on the mockup.
2. **Find every call site**: `grep -rn "<ScreenComponent" src/`. Decide which callers get
   the compact layout.
3. **Choose the switch**: the server `case` (§3a) or `useIsCompact()` (§3b).
4. **Decide what's shared**: does it need a hook (§4)? Which pieces go into `-parts.tsx`?
5. **List new lib functions** (summaries, compact-specific loaders) and their tests.
6. **Propose icon slots** as a table (§7).
7. **New reusable components?** Ask "should this be reusable? give it a name" before
   creating one in `src/components/`.
8. Present the plan (files, migrations (usually none), slots, dependencies (usually none),
   open questions) and **wait**.

### Build
9. Lib first: functions plus colocated tests (success and failure paths), exported from
   the module's `index.ts`.
10. Lift state into the hook (§4) using a line-range script. Then typecheck, and remove
    unused names from the full layout's destructure.
11. Add the switch.
12. Write `<name>-compact.tsx`: same props type, uses the hook, draws only content (§6),
    44px targets, one sheet at a time.
13. Register slots (`wired: true`) with literal `getIconSlot("…")` calls at module scope.

### Document
14. design.md → *Compact-only screens*: add a row to the table (screen, compact file,
    switch, mockup).
15. components.md: register any new reusable component, and any new size or prop on a
    shared one.
16. Comment the switch with a pointer to this guide and the mockup.

### Verify (ask first, per CLAUDE.md)
17. Gates: typecheck, lint, lib-boundary, the affected `src/lib/<domain>` tests and
    `src/lib/icons` if slots changed. No gate opens a page; Min checks UI by eye.
18. **Check both layouts by eye.** Pin **compact** on the Account page to see the phone
    layout on a desktop browser, then check on a real phone. Then unpin and click through
    the **full** layout, because lifting state into a hook changed where its code lives
    even though the markup didn't.
19. In the report, name every caller that now gets the compact layout, and say plainly
    what hasn't been seen on screen.

---

## 9. Worked example: the Journal entry form

| | |
|---|---|
| Mockup | [docs/mockups/journal-new-entry-compact-mockup.html](docs/mockups/journal-new-entry-compact-mockup.html) |
| Switch | `JournalEntryEditor` in [journal-entry-editor.tsx](<src/app/(protected)/modules/[slug]/journal-entry-editor.tsx>), `useIsCompact()` (§3b) |
| Full layout | `JournalEntryEditorFull`, same file; the original tabbed markup |
| Compact layout | [journal-entry-editor-compact.tsx](<src/app/(protected)/modules/[slug]/journal-entry-editor-compact.tsx>) |
| Shared state | [use-journal-entry-form.tsx](<src/app/(protected)/modules/[slug]/use-journal-entry-form.tsx>) |
| Shared pieces | [journal-entry-editor-parts.tsx](<src/app/(protected)/modules/[slug]/journal-entry-editor-parts.tsx>): `ComboPicker`, lock and key icons, `sourceLabel`, `JournalEntryEditorOverlays` |
| Lib | [src/lib/journal/entry-summary.ts](src/lib/journal/entry-summary.ts) and its test |
| Components | `DetailChip` (new), `Modal size="sheet"` (new size) |
| Callers | New Entry section, Edit inside `JournalEntryFullViewer`, Review Data → Merge |

**Decisions worth copying:**
- **Tabs became chips plus sheets.** Main / Location & Weather / Misc became a *Details* row:
  Categories, Tags, Location, Weather, People, plus Clips and Entry details on Edit. Each
  chip opens a `Modal size="sheet"`.
- **The main task gets the space.** The content box fills the screen instead of sitting
  under three cards.
- **The action bar holds what's used constantly** (Close, Pin, Save) and ⋯ holds the rest
  (template, Save locked, Save encrypted…, Clear form). Edit has nothing for ⋯, so it gets
  no ⋯ button.
- **Weather is fetched only when you tap.** Opening the screen or a sheet makes no network
  calls.
- **The keyboard opens on the Title, on New only.** Edit doesn't autofocus.
- **A compact-only read is allowed when the layout needs it**: on Edit, the compact layout
  reads the clip count on open so the Clips chip can say "2 clips" before its sheet is
  opened. It uses the same action the clips field calls.

---

## 10. Mistakes to avoid

| Mistake | Why it hurts | Instead |
|---|---|---|
| Copying the desktop handlers into the compact file | Two save paths drift; a fix lands in one | Lift into a hook (§4) |
| `max-lg:hidden` / `lg:hidden` around two trees | Both mount and both fetch; charts measure 0px | One switch (§3) |
| A new `fixed bottom-0` action bar | Collides with the music player (and the section bar on a two-tier screen) | `sticky` above them (§6) |
| A tab row or back bar in the screen | Navigation belongs to the shell | The one-screen menu and tabs; `useModuleTabs()?.closeCurrentTab()` to leave |
| Restyling the desktop file "while you're there" | Full can no longer be shown to be unchanged | Leave it; only lift logic out |
| Field state inside a sheet | Lost when the sheet closes | State in the hook |
| A sheet opening a sheet | Hard to navigate on a phone; Escape order gets confusing | Close one, then open the other |
| Summary text built in TSX | Logic in the presentation layer, untested | A lib function + test |
| Forgetting a caller | A dialog suddenly shows a phone layout nobody designed | Grep call sites; decide each |
| Trusting `autoFocus` to open the keyboard | iOS often ignores it | Test on a real phone |
| Calling it done because it typechecks | Layout bugs only show on screen | Check both layouts by eye (§8.18) |
| Not adding the design.md row | Nobody can answer "which screens fork?" | Add the row in the same change |
