# Design System — Read Before Styling Any UI

This is the contract for how MyHomeBase looks. It applies to every page, view, and
component you build or touch. It doesn't replace `components.md` (the reusable-component
registry) — read that too. This file is about the *visual language* those components
express: colors, type, and the "3D switch" button treatment.

## The token system, not literal colors

Never hardcode a hex value or a literal Tailwind color for anything structural
(backgrounds, borders, text, accents). Everything goes through the 9 CSS custom
properties that make up a **theme**, exposed as Tailwind utilities via `@theme inline` in
`src/app/globals.css`:

| Token | Tailwind utility | Role |
|---|---|---|
| `paper` | `bg-paper` | Page background (darkest surface) |
| `paperRaised` | `bg-paper-raised` | Card/panel/input background (one step up from `paper`) |
| `ink` | `text-ink` | Primary text |
| `line` | `border-line` / `bg-line` | Borders, dividers, hairlines |
| `muted` | `text-muted` | Secondary text |
| `mutedInverse` | `text-muted-inverse` | Tertiary text — a third weight below `muted`. Used by the theme builder's preview card; otherwise still largely spare |
| `brass` | `bg-brass` / `text-brass` | Accent — icons, active states, primary fills |
| `brassDark` | `text-brass-dark` / `var(--brass-dark)` | Accent shadow/hover shade, and the text color on `brassSoft` chips |
| `brassSoft` | `bg-brass-soft` | Low-emphasis tinted chip/badge background |

Any of these can be swapped at runtime (Admin → Configuration → Color Themes), so a
component that reaches for a literal color instead of a token will look right in one
theme and wrong in the others. The shipped themes are **Signal Deck** (default),
**Ember Ledger**, **Aurora Deck**, **BMS** (Bristol Myers Squibb brand purple on charcoal
gray), **Midnight Slate** (blue-slate with an ice-blue accent) and **Copper Vault**
(near-black with a copper accent) — all dark — plus two light themes, **Daybreak** (rose
on warm paper) and **Sea Glass** (deep teal on cool off-white) — and **Glass**
(migration 0170), a translucent theme: blurred frosted surfaces over ambient orbs.

**Themes are data, not code** (migration 0076). They live in `sys_color_themes`, and an
admin can build, edit, duplicate and delete them on that screen — including the
built-ins, which the migrations seed as ordinary editable rows. Two consequences for
anyone writing components:

- **You cannot enumerate the themes at build time.** There may be another, or a
  built-in may have been recoloured. Never special-case a theme by id in a component, and never assume a
  particular token *value* — only its role in the table above.
- `COLOR_THEMES` in `src/lib/settings/themes.ts` still exists, but its job is now narrow:
  it is the **reset baseline** for the built-ins and the last-resort fallback when
  no row matches. Editing it changes what "Reset" restores, not what the app renders.

**The one exception is Glass, and it lives in CSS, not components.** Its row holds opaque
fallback colours (the table only accepts `#RRGGBB`), while the translucency, `backdrop-filter`
blur, luminous edges and orbs are a `[data-color-theme="glass"]` block in `globals.css`.
`layout.tsx` writes the active theme's id onto `<html>` as `data-color-theme` for exactly
this. The id `glass` is load-bearing — don't rename it. A new surface class that should frost
under Glass needs adding to that block's selector lists; a component never checks the id.

A user-built theme still has to reuse an existing `FontKey` — the seven faces are loaded
by `localFont` calls in `src/app/layout.tsx`, so the builder offers exactly those
and a new font needs wiring there first.

**Contrast is warned about, never enforced.** The builder measures the pairings in
`src/lib/color-themes/contrast.ts` and flags anything below its WCAG target, but nothing
blocks a save — some pairings in this token set are deliberately quiet (see `line`
below), and the tests pin which pairs every shipped theme is expected to clear.

**Design for both light and dark.** Because light themes exist, don't assume a dark page.
Structural styling must go through the tokens above (they invert correctly), and any
raw shadow/overlay you add must read acceptably on a light *and* a dark surface — prefer
a soft, low-opacity black (`rgba(0,0,0,0.2–0.45)`) over a heavy one. In Daybreak,
`paperRaised` (pure white) is *lighter* than `paper`, the inverse of the dark themes;
the token roles still hold (raised = one step toward the surface), so token-based code
needs no branching.

**Exception — semantic red/green stays literal.** Gain/loss (stocks up/down) and
error/success text use fixed Tailwind colors (`text-red-400`, `text-emerald-400`, and
`Button`'s `danger` variant), not theme tokens. Red should mean "down/error" and green
should mean "up/success" the same way in every theme — that's a semantic color, not a
brand accent. Use shades in the 300–400 range (not 600–700): they're tuned for the dark
themes, and a 600–700 shade would read as low-contrast mud there. (Known trade-off: on
the Daybreak light theme these 300–400 shades run a little light; acceptable for now —
don't branch per-theme to fix it unless asked.)

### Tinted surfaces — a hue mixed into a token, never a stored colour

A few features let a reader *choose* a colour for one record: a clip's card on the
Clips board is the current one. That looks like a hardcoded colour and must not
become one.

The rule: **store a key, mix the hue into a token at render.** `clp_clips.card_color`
holds `'rose'`, never `#fecaca`. The seven tints are defined once in `globals.css` as

```css
.clip-tint {
  background-color: color-mix(in srgb, var(--clip-tint-hue) 14%, var(--paper-raised));
  border-color: color-mix(in srgb, var(--clip-tint-hue) 22%, var(--line));
}
```

so the surface, the lightness and therefore the contrast with `--ink` all stay the
theme's. A pale wash on Daybreak's white card and a deep one on Copper Vault's
near-black card are the same rule, with no branching.

The hue itself is a literal inside that mix, because there is no theme token for
"red" — the nine tokens are structural roles, not a palette. That is the same
exception semantic red/green already takes: the hue identifies the record, and a
reader who filed a clip under "rose" expects it to stay rose across themes.

Two things to keep:

- **Keep the mix low.** 14%/22% is tuned — below about 10% the tint reads as a
  rendering artefact on the dark themes, above about 25% it fights `--brass` and
  `--ink` loses contrast on the light ones.
- **The keys are permanent**, like an icon slot id: they are written into every
  tinted row, so renaming one blanks those records back to the default surface.

Spell the class names out in a lookup rather than interpolating `clip-tint-${key}` —
Tailwind and the CSS bundle are both scanned as source text, so a built class name is
never emitted, and an unknown key then draws an unstyled card instead of the default.

### Tags and categories — one chip, styled per module

A category or tag is always a [`TaxonomyChip`](components.md#taxonomychip) (or
`TaxonomyChipRow`, TokenPicker's chips, `FilterTile` — all the same `.tx-chip` contract).
**Its look is a per-module setting**, Admin → Display Settings → Tags & Categories:
a category style and a tag style, each one of Classic, Tinted / hollow, Ledger stamp,
Quiet or Icon-first. The rules:

- **Categories and tags must look different.** A category is a *kind* (filled, tinted);
  a tag is a *label* (neutral). Every non-Classic style keeps that split.
- **The brass-soft pill is for counts only** (`12`, `3 selected`). A tag never borrows it.
- **Never restyle a chip at its call site.** Change or add a style in the `.tx-chip`
  block at the end of `globals.css`; it is the only place a chip's look lives.
- A category's colour is its **tint key** (the six above), passed as `tint`; with none it
  is `--muted`, never a literal.
- **Phones:** chips wrap; `sm` is for table rows, `md` for cards and forms, `lg` is the
  filter tile. Size is the call site's choice; style is the module's.

The design reference, with every style in every shipped theme, is
[docs/mockups/taxonomy-chip-mockup.html](docs/mockups/taxonomy-chip-mockup.html).

## Chrome Style and Border Weight — the frame, tuned separately from color

Two more admin-configurable styling rules sit beside Color Themes, both scoped to the
app's own **frame** rather than its content: **Administration → Display Settings →
Chrome Style** and **→ Border Weight**. Like the color theme and icon set pickers, both
are draft fields on `useAdminSettings()` committed by the shell's one "Save Settings"
button — neither screen has its own `actions.ts`.

**Chrome Style** (`chrome_style`, migrations/0121) picks the bevel the header
(`AppHeader`) and the desktop navigation tree (`NavTree`) wear: `current` (flat, the
look that shipped before this setting existed), `inset` (pressed into the page),
`outset` (lifted off it, with the selected module inverted and pressed in), or `emboss`
(a bevel cut into the surface, no cast shadow). One setting for both surfaces, because
they're the same frame around the page — a raised header above a sunken column would
read as a bug. The catalogue (`CHROME_STYLES`, labels, descriptions, trade-offs) lives in
`src/lib/settings/chrome-style.ts`; the rules themselves are in `globals.css`.

**Border Weight** (`border_widths`, migrations/0122) is three independently adjustable
whole-pixel widths, each reaching a different scope: `outline` (the chrome's outer
edges — header's bottom rule, tree column's right rule, each module slab's outline),
`divider` (rules *inside* the navigation column — filter underline, grouped-section
boxes), and `line` (every other `--line` border in the app, on every screen — the
widest-reaching of the three, worth checking on a few real screens before settling on a
value). Clamped to 1–4px (`MIN_BORDER_WIDTH`/`MAX_BORDER_WIDTH` in
`src/lib/settings/border-widths.ts`): past 4 the `rounded-lg`/`rounded-xl` corners used
everywhere start reading as lumps, and the 260px navigation column loses a pixel of
label width per extra pixel of rule. Safe to grow because Tailwind's preflight sets
`box-sizing: border-box` globally — a thicker border eats into its element rather than
growing it, so no axis shifts layout.

Three hook classes exist **only** to carry these styles, and are not layout:

| Class | On |
|---|---|
| `.chrome-bar` | `AppHeader`'s `<header>` |
| `.chrome-frame` | `NavTree`'s `<nav>` |
| `.chrome-slab` | a module `<li>` inside `NavTree` |

**Never key a Chrome Style or Border Weight rule off `.shell-tree` or `.shell-header`.**
Those are layout classes (`.shell-tree` is `position: fixed; width: var(--nav-tree-width);
z-index: 31`) — styling them directly once sent the admin picker's preview columns to the
viewport's left edge, on top of the real navigation tree. The hook classes carry no
geometry of their own, which is also what lets both admin screens preview a style
live: the preview markup wears the same three classes inside a wrapper carrying its own
`data-chrome-style` (or, for Border Weight, an inline style overriding
`--chrome-outline-width`/`--chrome-divider-width`/`--line-width`), so the rules that draw
the thumbnails are the same rules that draw the real chrome — not a second hand-written
copy that could drift from it. `.chrome-slab` sits *beside* `.card-embossed` rather than
replacing it, for the same reason: that class is shared with cards across the app, and
overriding it directly would restyle every card, not just the chrome.

Every edge in these rules mixes against `--ink` via `--edge-lit`, never a literal white —
same mechanism as `.card-embossed` above, and for the same reason: a translucent-white
lip is a highlight on a dark theme's near-black paper and invisible on a light theme's
near-white paper. `current` gets no override rules at all; the absence of overrides *is*
the style, so a fresh install with no `chrome_style` row renders identically to the
pre-setting build. Don't "complete the set" by adding a `current` block.

Both ids/keys are **permanent** once an install has chosen a non-default value — the
same rule as an icon slot id or a color theme id. `resolveChromeStyle` and
`resolveBorderWidths`/`parseBorderWidth` are deliberately total: a garbled or unknown
stored value falls back to the default rather than throwing, because a bad settings row
must not be able to break the chrome that carries the navigation to the screen that
would fix it.

## Type

Fonts are also theme-driven — every theme pairs a display face, a body face, and a mono
face, chosen from the seven `FONT_KEYS` (wired in `src/app/layout.tsx`, all loaded via
`localFont` from committed files in `src/app/fonts/`, and selected by the CSS vars
`--font-display` / `--font-body` / `--font-mono-code`). All seven load on every request regardless of the active theme,
which is what lets a theme switch just repoint those three variables.

**The font files are committed, not fetched at build time.** They live in
`src/app/fonts/` and load through `next/font/local`. This used to be
`next/font/google`, which downloads from fonts.gstatic.com *during the build* — and
since `npm run build` clears `.next` first, every release was gated on eight
consecutive successful fetches through a corporate network. One hiccup aborted
`publish:nas` with an error that reads like a bug in `layout.tsx` and isn't. Refresh
them with `npm run fetch:fonts`; never wire that into the build. See
`src/app/fonts/README.md`.

- Headings, module names, page titles → `font-display` (`font-display` Tailwind class).
- Body copy, labels, buttons → `font-body` (Tailwind default `font-sans`, already applied to `<body>`).
- Reference codes, ledger-style numbers, tags (e.g. a module's "REI" code) → `font-mono` (Tailwind `font-mono`).

Don't reach for a font family outside this trio. A theme picks its own
display/body/mono from `FONT_KEYS` — never hardcode a font family anywhere in `src/app`
or `src/components`. Adding an eighth face means downloading it into `src/app/fonts/`
(`npm run fetch:fonts`), a `localFont` loader **and** an entry in `FONT_VAR_MAP` in
`src/app/layout.tsx`, plus a key in `FONT_KEYS`; miss any one and a theme naming it
silently renders the browser fallback.

### The two exceptions: `font-script` and `font-script-journal`

There are two decorative faces beside the theme trio, each **chosen by an admin** on
**Administration → Display Settings → Script Fonts** from a catalogue of six script
faces (`src/lib/settings/script-fonts.ts`):

| Token | Tailwind class | Drives |
| --- | --- | --- |
| `--font-script` | `font-script` | The Daily Quote card on the home screen; the album names on Picture Gallery → Albums covers |
| `--font-script-journal` | `font-script-journal` | The Journal entry form's Content field, with **Handwriting** on |

Neither is a theme face. Both are deliberately absent from `FONT_KEYS`, so the theme
builder never offers them — nobody can pick handwriting as their body font. They are
instead resolved per request from two settings rows (migrations/0137) and written into
the server-rendered `<style>` block in `src/app/layout.tsx`, alongside the theme tokens
and the border widths, so the chosen faces apply **before first paint**. The values in
`globals.css` are the fallback, not the live value.

All six faces are declared on every page and the chosen two are selected by repointing
these variables — the same mechanism the seven theme faces use. A browser downloads a
face only when a glyph renders in it, so declaring six costs six `@font-face` blocks,
not six downloads.

**Why two settings and not one.** Until migrations/0137 both surfaces shared a single
`--font-script`, so they had no choice but to match. They are different kinds of writing:
the quote is a proclamation glanced at once, where flourish costs nothing; the journal
sheet is your own hand over a paragraph you read back, where it costs a lot. The split
lets one be Pinyon Script and the other Kalam.

**Script is still for decorative type only.** Before using either token anywhere else,
ask whether that surface is genuinely decorative. Every face in the catalogue is less
legible than the theme trio, so none belongs in anything read carefully or at length,
and never below ~20px. **Adding a third script surface is a design decision, not a
mechanical one — raise it rather than adding another `--font-*` var.** Adding a seventh
*face* to the existing catalogue is mechanical by comparison: a row in `FAMILIES`
(`scripts/fetch-fonts.mjs`), a committed `.woff2`, a `localFont` loader plus its
`.variable` class in `layout.tsx`, an entry in `SCRIPT_FONTS`, and the licence noted in
`src/app/fonts/README.md`.

The two callers, and why each is allowed:

- **The Daily Quote card** on the home screen, at `text-3xl` (30px), stepping down to
  `text-2xl` narrow. The original, and the straightforward case: a grace note you glance
  at.
- **The New Journal Entry screen's Content field**, behind an explicit **Handwriting**
  toggle, at whichever of four sizes the journal's *Handwriting font size* preference
  names — 20 / 24 / 30 / 36px. This is the *at-length* case the paragraph above warns
  off, allowed as a deliberate exception on three conditions: it is **opt-in** (the field
  is the theme body face until the writer asks for cursive, and the toggle resets with the
  form), the offered sizes **start at the 20px floor** and none goes under it, and it
  **does not step down below 1024px** the way the quote card does — 18px script on a phone
  is the least readable combination in the app, and an explicitly chosen size shouldn't be
  silently overridden on a narrow screen. A third caller wanting script for body copy is a
  design conversation, not a precedent this one sets.
- **The album covers on Picture Gallery → Albums** (`gallery-albums-view.tsx`), asked for
  by Min (2026-11-17). Shares `--font-script` with the quote rather than adding a third
  variable: a cover title is the same kind of writing as the quote — a few words glanced
  at, never read at length. `text-3xl`, stepping to `text-2xl` narrow, in `text-brass` on
  a `bg-paper/90` name plate so it reads in every theme whatever the cover photo is.

**The Content field's *plain* state is configurable too, and separately.** With
Handwriting **off** the field is not a script surface at all, so it takes a face from the
ordinary seven (`FONT_KEYS`) and a size from `CONTENT_SIZE_OPTIONS` (14/16/18/20/24px),
both in **Journal → Configuration → Preferences → Journal Entry screen**. Unset means the
theme's body face at 14px — what the field used before this existed — so it follows a
theme change rather than freezing. The fullscreen stage draws one step larger, as it
always did. None of this touches the two script tokens above: switching Handwriting on
still hands the field to `--font-script-journal` at the handwriting size, which is why
the two states each keep their own pair of settings.

**The face and the size are separate settings, deliberately.** The face is app-wide and
lives on Display Settings beside the theme and the icon set; the journal's handwriting
*size* stays a preference inside the Journal module, because it is a reading-comfort
choice about one field. The faces differ in apparent size at the same point size — Kalam
and Caveat read noticeably larger than the copperplates — and the size is **not** scaled
per face to compensate. Silently rescaling would override a number its owner can see and
chose; the Script Fonts screen flags the interaction in a footnote instead.

  The floor is enforced by the **options table** (`HANDWRITING_SIZE_OPTIONS` in
  `src/lib/journal/preferences.ts`), not by a literal in a component: the type has no
  member below `text-xl` and the read path clamps anything unrecognised back to it. If you
  add a size, add it there — and don't add one below 20px without revisiting this section.

## The signature: buttons are switches, cards are calm

The defining visual idea of this app is that **buttons are physical** — a hard-edged
offset shadow that collapses when pressed, like a switch — while **cards and surfaces
stay quiet** (a border, maybe a soft glow on hover; never the offset-shadow treatment).
Don't blur this line by giving a card a hard shadow or a button a soft one.

- **Any clickable action styled as a standalone button** (form submit, page-level CTA,
  a discrete "Add/Save/Cancel/Remove" action) → use `Button` (`@/components/button`).
  Don't hand-roll a `bg-brass ...` button; if `Button`'s variants don't fit, extend
  `Button`, don't create a parallel implementation.
- **Inline row-level actions inside a table** (an "Edit"/"Delete" text link inside a
  `DataGrid` row) stay as plain underlined text links, not `Button` — a pill button
  inside every table row is visually loud and out of place. Use `text-brass-dark
  hover:underline` for a neutral row action, `text-red-400 hover:underline` for a
  destructive one. When the actions are a set of icon-only buttons rather than text, and
  an actions column would be dead weight on every row the pointer isn't on, use
  `RowActionBar` (`components.md`) docked into the content cell instead — the Document
  Library's Home screen is the worked example. It is hover-revealed on a pointer,
  always visible on a device that can't hover, and drops onto its own line under the
  title below 1024px.
- **Cards** (`CollapsibleCard` and any future card) use `border border-line` plus a subtle
  accent treatment on hover (a soft ring/lift). Keep any hover shadow soft and low-opacity
  so it reads on both light and dark surfaces — a gentle `rgba(0,0,0,0.35)` lift, never
  the hard offset shadow that marks a `Button`. A card that needs to read as genuinely
  *thick* opts into `.card-embossed`, which gets there with a lit top edge and a shadowed
  underside rather than an offset — depth without joining the button vocabulary.
- **A progress bar's fill is the one non-button that takes the hard offset shadow.** It's
  not a surface and not clickable — it's a slab sitting in a groove, the same material a
  `Button` is made of, so it borrows the same 3px offset in the same direction and reads as
  part of the same world. That's [`Progress3D`](components.md#progress3d), and it's the
  whole licence: don't extend the reasoning to a card or a panel.
- **A tile that navigates is a button, not a small card.** The My Shortcuts tiles
  (`.shortcut-tile`) take the hard offset for the same reason a `Button` does: each one
  is a single clickable action, and the only thing making it look card-like is that it
  is square and stacks a glyph over a name. It borrows `Button`'s `secondary` values
  exactly — 4px in `--line`, 5px and a lift on hover, collapsed on press — so a tile and
  a secondary button read as the same material. This is **not** a licence for a card that
  merely contains a link: the test is whether the whole surface is one target.
- **No surface takes the button treatment, except the two nav columns.** The rule still
  holds everywhere else: a card, a bar, a sheet or a page surface gets a hairline border
  and a soft low-opacity shadow, never the hard offset. **Don't give a new panel a hard
  shadow without asking.**

  The exception is `.shell-slab-raised`, carried by `ModuleRail` and `SectionPanel` — the
  hard offset rotated to point right, so both columns read as physical slabs standing off
  the page. This is the old left `Sidebar`'s treatment, retired with the move to
  edge-based navigation and deliberately reinstated for these two surfaces. It is not a
  precedent to extend: the two columns share one class and one depth because they sit
  edge to edge and differing depths would read as breakage, and the rail takes `z-31`
  against the panel's `z-30` so its offset isn't painted over.

### The elevation classes — reuse these, don't hand-roll a shadow

The lifts above are named classes in `globals.css`, not arbitrary values at the call site.
Reach for one of these before writing a new `shadow-[...]`:

| Class | For | Shape |
|---|---|---|
| `.nav-raised-top` | A bar pinned at the **top**, casting down over content | inset 1px highlight + soft wide cast, downward |
| `.nav-raised-bottom` | A bar pinned at the **bottom** — the compact section trigger | the same, cast **upward** |
| `.card-raised` | A card's resting lift — `CollapsibleCard` | inset highlight + hairline ring + tight cast |
| `.card-raised-hover` | The same card's `:hover` | the cast grows and softens |
| `.card-embossed` | An **opt-in bevel** for a card that should read as a thick slab — pair with `.card-raised-hover` | lit top edge + lit bottom lip + shadowed underside + ring + two-stop cast; the lit edges and the ring are **theme-derived** (see below) |
| `.panel-inset` | A block of **content pressed into the page** — the recipe viewer's Ingredients/Directions/Notes | the inverse of `.card-embossed`: shaded top lip + lit bottom lip + a soft inner recess + a hairline ring. No gradient and no cast, because it wraps flowing text of any height and a recessed panel doesn't float. Needs a surface (`bg-paper`) under it |
| `.card-framed` | A `CustomizableCard` drawn as an **admin-uploaded nine-slice picture** — only inside a `[data-card-frame]` ancestor, which the protected layout emits when a frame is selected | `border-image` with the `fill` keyword, so the middle is sliced like the edges and no seam can form; replaces `.card-raised`'s ring and shadow; 8px radius. Opacity is a paper-coloured `::before` wash, so it fades the whole frame. `data-card-frame="off"` re-declares the slice without `fill` for a border-only frame |
| `.shell-slab-raised` | The **module rail and section panel** — the sanctioned surface exception | `Button`'s hard `4px` offset, rotated to point right, in translucent black (not `--line`, which vanishes on light themes) + a hairline ring |
| `.shell-accent-text` | The accent green for text and glyphs on a `--brass-soft` tint in the **compact nav bar and its sheet** — not a general replacement for `--brass-dark` | `color-mix(--brass 78%, --ink)`: brightens toward `--brass` on a dark theme and deepens on a light one, because neither token alone clears AA on all eight (Signal Deck wants `--brass`, Daybreak wants `--brass-dark`) |
| `.paper-texture` | A card that should read as a **physical sheet** — the journal's New Journal card, the Daily Quote card, and the Content field in Handwriting mode | translucent fibre grid + diagonal sheen, **no tint of its own** — so it needs a surface (`bg-paper-raised`) under it; over a dark stage on its own it renders as hairlines on black |
| `.clip-content` | **Markup that arrived from outside** — a clip's stored HTML, in both the editor and the viewer ([`RichTextEditor`](components.md#richtexteditor)) | restores the structure the sanitizer's removal of inline `style` takes away: heading sizes, list markers, link colour, a `--line` quote rule, bordered table cells with a `--paper` header row, images capped at their column. Theme tokens only, so a pasted email follows the reader's theme and not the sender's. A **table scrolls inside itself** (`display: block; overflow-x: auto`) rather than forcing the page wide — an email's table is usually laid out for a 700px desktop column |
| `.scroll-sheet` / `.scroll-roll` (+ `.scroll-roll-bottom`, `.scroll-roll-controls`) | The **Daily Quote** widget, drawn as an unrolled scroll — a dowel, the hanging sheet, a dowel. The lower dowel is also its control bar | the sheet darkens into the curl at each end; the dowel is one vertical gradient with its lit band off-centre, so it turns rather than reading as a stripe. Edges mix via `--edge-lit`, so the curl reads on every theme. `-bottom` flips a *decorative* dowel with `scaleY(-1)` and re-declares its cast, which the flip would otherwise throw upward; `-controls` instead grows to fit its contents and re-declares the gradient `to top`, because flipping a dowel that holds text would flip the text. Decoration only — the widget still owns width and padding |
| `.playing-card-face` / `.playing-card-rim` / `.playing-card-back` | **Every playing card** — see [`PlayingCard`](components.md#playingcard) | lit top edge + shaded underside + diagonal sheen + inner hairline + two-stop cast |
| `.playing-card-lifted` | A card in the **hand being acted on** | the same, cast grown; rises 2px by margin (see below) |
| `.mahjong-tile` / `.mahjong-tile-face` / `.mahjong-tile-back` | **Every mahjong tile** — see [`MahjongTile`](components.md#mahjongtile) | a genuinely **extruded body** (a stack of hard 1px shadows walking down-right) + a face inset with a carved lip; `--tile-depth` sets the thickness per size |
| `.mahjong-tile-lifted` | A tile **picked up off the table** | the extrusion *shortens* while the cast grows and softens; rises by margin, as the card does |
| `.animate-mahjong-fly` | A **matched pair leaving the board** — see [`MahjongTile`](components.md#mahjongtile)'s `flying` | travels outward on `--fly-x`/`--fly-y`, spinning and shrinking; a plain fade under reduced motion |
| `.mahjong-tile-hinted` | The tile a **hint** is pointing at | a themed brass wash over the fixed ivory face + a pulsing glow; the glow breathes, never the size — the fly animation owns `transform` |
| `.mahjong-tile-tiltable` | A **clickable** tile, on hover/focus | a small `rotate3d` tilt toward the viewer — one of the three sanctioned 3D transforms (the others are `CoverFlow`'s and the Journal Calendar's `.jcal-board`), and it goes entirely under reduced motion |
| `.jcal-*` | The **Journal Calendar's desktop layout** only (`journal-calendar-view.tsx`) — glass & reflection. Not a general glass kit: the phone layout doesn't use it | `.jcal-glass` frosted pane (`--paper-raised` fill, `--edge-lit` edges, white sheen) · `.jcal-backplate` the same frost on an empty layer **behind** a pane whose content raises a `Modal` — a `backdrop-filter` box is the containing block for `fixed` children and would trap the dialog · `.jcal-board` the grid's pane: tilts ≤3° toward a **mouse** (the third sanctioned 3D transform; desktop only, flat under reduced motion) and is mirrored onto the floor with `-webkit-box-reflect` (no reflection in Firefox) · `.jcal-weekdays` / `.jcal-weekday` the raised weekday slab, Space Grotesk · `.jcal-cell` glass day tile (`aria-selected`, `data-out`) · `.jcal-today-orb` · `.jcal-count` · `.jcal-seg` range switch with a measured sliding thumb · `.jcal-mini` / `.jcal-bead` year view · `.jcal-row` / `.jcal-rise` open day's list · `.jcal-ambient` accent glow, off under the Glass theme. The screen root is deliberately **not** `isolate`: that would put its inline dialogs under the navigation |
| `.coverflow-stage` / `.coverflow-slot` / `.coverflow-cover` / `.coverflow-shade` / `.coverflow-reflection` | **[`CoverFlow`](components.md#coverflow)** — covers on a mirror floor | the stage is the floor (brass glow + ink-tinted floor) and the `perspective` camera; the slot carries the inline per-cover 3D transform and the glide transition, cut mid-drag; the cover is a lit `--edge-lit` rim + sheen + two-stop cast, lifting 6px with a bigger, softer cast while dragged; the reflection is a `scaleY(-1)` copy masked to fade. Covers jump instead of gliding under reduced motion |
| `.sudoku-board` / `.sudoku-box-seams` / `.sudoku-cell` / `.sudoku-cell-given` | The **sudoku board** — a tray, its six 3x3 seams, and a cell's bevel | a groove cut into the page (lit bottom lip + shaded top) holding low-bevelled slabs; the box seams are one continuous overlay layer above the cells, not thickened cell borders |
| `.progress-3d-track` / `.progress-3d-fill` | The pair behind [`Progress3D`](components.md#progress3d) — **every progress bar** | a groove cut into the page (surface gradient + inset lip) holding a lit slab (accent gradient + `Button`'s hard offset shadow) |
| `.shortcut-tile` / `.shortcut-tile-dead` | A **My Shortcuts tile** — a square, two-line clickable target | `Button`'s exact switch mechanic in `--line`: 4px resting, 5px + a 0.5 lift on hover, collapsed and pressed on active. The `-dead` variant keeps the resting depth and never moves, for an unreachable shortcut |
| `[data-app-texture]` | The **admin-uploaded** background picture, from either source | a `fixed` `::before` behind the cards; opacity + blur from the stored settings. Emitted by the protected layout when the texture is app-wide, by the home page when it isn't, and by a module's shell when that module overrides |
| `[data-app-texture-override]` | Marks a module's own layer, so the app-wide one behind it stands down | read only by `[data-app-texture]:has(…)`; never styled directly |
| `[data-nav-textured]` | The **navigation** (`NavTree`, `SectionPanel`'s three compact bars) when an admin has picked a toolbar texture | a `::before` layer from `--nav-texture-image` / `--nav-texture-opacity`; children sit above it. Presence-keyed, so an untextured nav matches nothing. One app-wide setting (Administration → Configuration → App Texture → Toolbar texture) feeds desktop and compact |

Two things they encode that are easy to get wrong:

- **A cast shadow does not read on a dark theme, and more opacity won't fix it.** Black on
  Daybreak's near-white paper is depth; black on Signal Deck's `#12161a` is the same color
  as the page. The cue that survives is the **lit edge**, so `.card-embossed` scales that
  instead: `--edge-lit` / `--edge-lit-soft` mix white against `--ink`, which is near-white
  on a dark theme and near-black on a light one. One expression, opposite behaviour per
  theme. The rim mixes the same way, because a pure-black `0 0 0 1px` ring is invisible on
  a dark page too.
  **Don't branch on light/dark to solve this.** There is no `isDark` flag on a theme —
  `colorSchemeFor()` derives `color-scheme` from the paper token, and CSS can't select on
  it. More to the point, readers author their own themes, so a hardcoded branch is wrong
  the moment someone makes a ninth. Mixing against `--ink` covers every theme that exists
  and every theme that will. Same mechanism as `.shell-accent-text`, which solved the same
  problem for text.
- **A cast shadow falls away from the light**, so a bottom-pinned bar's must point *up*, at
  the content it overlaps — not down off the screen. That's the only difference between the
  two `nav-raised-*` classes, and it's why they're a pair rather than one class.
- **A lift is a margin when something else owns `transform`.** `.playing-card-lifted`
  raises a card with negative `margin-top` rather than `translateY`, because the deal
  animation animates `transform` on that same element with `both` — it holds
  `translate(0,0)` after landing, which would silently cancel a transform-based lift. If
  you add a static offset to an animated element, check which property the animation
  already claims.
- **A mahjong tile is a fixed-palette object, not a themed surface.** Every other
  surface in the app is a theme token; the tile is the documented exception. Its ivory
  body, green back and red/green/blue pips are literal values (`--tile-face`,
  `--tile-back`, `--tile-red`…) declared in `globals.css` and they do **not** invert. The
  reasoning is the one `PlayingCard` already uses for a red heart and `Button` for
  `danger`: a tile is a physical object made of a specific material, and one rendered in
  Signal Deck's near-black `--paper` is not a dark-mode tile, it is a different object.
  The extrusion still layers translucent black and white over it, so the 3D reads the
  same on every theme — it just has a constant surface to work against. Don't extend this
  to a panel or a card; "it's an object, not a surface" is the whole licence.
- **A tile is thick; a card is a sheet.** `.playing-card-face` gives a card a lit top
  edge, a shaded underside and a cast — the right amount of depth for something a
  fraction of a millimetre deep. A mahjong tile is a ~15mm block, and drawing one with
  the card treatment makes it read as a *picture* of a tile, so `.mahjong-tile` extrudes
  a real body instead. Both stay **edge-based** and neither takes `Button`'s hard offset.
  That's the rule for any new physical object: match the depth to the material, and
  build it from lit/shadowed edges rather than joining the button vocabulary.
- **A line that divides a grid belongs to the grid, not to the cells either side of
  it.** The sudoku box borders were first drawn by thickening the border of every cell
  on a 3x3 boundary, and it could not be made to look right: a 2px border inside a cell
  that also has its own 1px border and a corner radius comes out doubled in places,
  notched at every corner, and a half-pixel off wherever a viewport-sized board's
  fractional cell width rounds the other way. `.sudoku-box-seams` draws all six as one
  overlay layer on the board instead, with percentage gradient stops so they stay exact
  at every width. Reach for the same split for any future divided grid.

- **The ring goes outside the border, not instead of it.** `border-line` is deliberately
  low-contrast in every theme (Daybreak's is `#E7E2E4` on white), so definition comes from
  stacking a soft dark ring around it. Replacing the token with a literal would kill the
  theme inversion.

`.paper-texture` is the one surface treatment that isn't a shadow, and it follows the same
rule for the same reason: it is woven from **translucent black and white only**, never a
grey. It layers over whatever `bg-paper-raised` the theme supplies, so it darkens and
lightens that color instead of replacing it — grain on the dark themes, laid off-white on
Daybreak and Sea Glass. Applied via `CollapsibleCard`'s `className` (which merges last), so
no component changed to get it. Use it sparingly and only where "a sheet of paper" is the
point — a form you write into. It is texture, not hierarchy: if you want a card to stand
out, that's `.card-raised`, not this.

All alphas stay inside the safe range above (white ≤ 0.12, black ≤ 0.45), so every one of
these reads on Daybreak as well as on the dark themes. Hover **grows the shadow rather than
translating the element** — a card whose whole header is a toggle must not move out from
under the pointer mid-click.

#### The one sanctioned exception: an uploaded background picture

**One rule implements it** — `[data-app-texture]`, fed by one `--app-texture-*`
namespace — and there are two *sources* that can fill it: the app-wide selection
(Administration → Configuration → App Texture) and a module's own upload (the Music
Library today). `resolveAppTexture` in `src/lib/app-texture/` decides which wins; the CSS
never asks. This used to be two near-identical rules that had to be kept in step by hand.

**Where the layer is emitted** follows from that one decision:

| Screen | Emitted by | When |
|---|---|---|
| Every authenticated screen | `src/app/(protected)/layout.tsx` | the texture is app-wide |
| Home dashboard | `src/app/(protected)/page.tsx` | a picture is selected and it is *not* app-wide |
| A module's sections | that module's shell | that module overrides — see below |

**Each module chooses one of four sources** (migration 0117), from *Administration →
Configuration → Module Configuration*:

| Choice | Draws |
|---|---|
| `inherit` | the app-wide texture — the default, and what an unconfigured module does |
| `library` | a picture from the app texture library, with **that picture's** opacity/mode/blur |
| `own` | a picture uploaded on that module's own configuration screen (Music today) |
| `none` | nothing, **even when an app-wide texture is set** |

A module's choice **replaces** the app-wide layer rather than stacking on it — two
uploads compositing at once is nobody's design. The module marks its wrapper with
`data-app-texture-override` and `[data-app-texture]:has(…)` cancels the ancestor's
image, because the shared layout can't know which module it is rendering. `none` sets
that attribute too: it must cancel the inherited layer while emitting none of its own.

A `library` choice stores a **pointer**, not a copy — so re-tuning a library picture
updates every module using it, and two modules can't show one picture at different
opacities. `own` is the escape hatch when a module needs its own tuning.

Both sources put an **uploaded picture** behind a screen, and neither can obey the rule above: a
photograph has its own colors and can't adapt to Daybreak versus BMS the way a
black-and-white weave does. This is a deliberate, opt-in exception rather than a
precedent — it exists because the picture *is* the point, chosen by the person looking at
it.

What keeps it from wrecking a theme:

- It renders **only when someone uploads one**. The default state is no layer at all, not
  a layer at opacity 0 — an always-on `fixed` pseudo-element would cost a compositing
  layer on every scroll for nothing. (Who may upload follows the *screen*: the app-wide
  one is admin-only because it lives in Administration; a module's follows that module's
  own configuration screen.)
- Going **app-wide is opt-in** and ships off (migration 0116). An upgrade keeps the
  picture on the home dashboard alone, exactly where it was, until an admin ticks the
  scope on — a background that appears on every screen at once is the worst possible
  thing to switch on for somebody.
- Opacity defaults to **0.10** and is capped at 1 with a blur up to 40px, so the picture
  tints the theme's `--paper` showing through underneath rather than replacing it. That is
  the same *intent* as `.paper-texture`, by the only means available to an image whose
  colors we don't control.
- It sits **behind the cards** (`z-index: -1`), which keep their `bg-paper-raised`. Text
  legibility never depends on the picture, which is why both upload screens preview a real
  card on top of it rather than the picture alone.
- A module's layer wraps the **section content only**, not the rail or the section panel,
  so the module's own navigation chrome stays on flat theme surfaces at any opacity. The
  app-wide layer attaches to `.app-main`, which is the same boundary: the nav tiers are
  `fixed` outside it.

Don't extend this to another surface without the same justification. A texture behind
*content* is a legibility risk that a card's own background is what mitigates.

### Motion: a named class in `globals.css`, and always a reduced-motion branch

Same rule again — a keyframe animation is a named class in `globals.css`, never an
arbitrary value at the call site. The ones that exist:

| Class | What it is |
|-------|------------|
| `progress-3d-indeterminate` | The sweep on a job that hasn't counted its work. |
| `animate-arrow-bump` | The shake an Arrow Clearing piece plays when its way out is blocked. |
| `animate-tetris-line` / `-cell` / `-sweep` / `-quad` | The four layers of a Tetris line clear. |
| `animate-card-deal` | A playing card flying from the deck to its seat. |
| `animate-floating-puck-in` | A floating component's puck arriving in its corner. |
| `animate-vinyl` | The music player's missing-cover placeholder, turning while a track plays. |

Where an animation needs per-instance values — a stagger, a distance, a duration the
view also has to know — they arrive as **CSS custom properties set inline** at the call
site (`--card-deal-delay`, `--tetris-cell-delay`). The keyframe stays shared and named;
only the numbers are local. That is also how a duration is kept from being written twice:
the view owns the constant and passes it in.

Animate **transforms and opacity only**, so the animation stays off the layout and paint
path.

Every one needs a `@media (prefers-reduced-motion: reduce)` branch, and the branch is a
judgement call rather than a reflex `animation: none`:

- **Decorative motion stops.** The progress sweep holds still — it was saying "something
  is happening", which the surrounding text already says.
- **Motion that is the only feedback for an event must survive in some form.** The arrow
  bump is the *only* visual signal that a move was illegal, so under reduced motion it
  becomes a brightness flash instead of vanishing. Switching it off would leave a player
  who asked for less motion with no idea why their tap did nothing. A dealt card is the
  same case for the same reason: the travel goes, a fade stays, because a card that
  appears from nowhere makes the table look like it changed on its own.

Ask which of those two a new animation is before writing its fallback.

### Layout utilities

The same rule — a named class in `globals.css`, not an arbitrary value at the call site —
covers the responsive and safe-area idioms. Full reasoning under "Phone and desktop".

| Class | For |
|---|---|
| `.card-grid` | A variable-length row of roomy cards; columns size themselves, capped at 24rem |
| `.tile-grid` | The same for small fixed-ratio tiles, capped at 7rem |
| `.music-player-pinned` | The music player's bar, pinned above whatever the section nav occupies |
| `--module-rail-width` | Tier 1's width (48px). Read it — never hardcode the number |
| `--section-panel-width` | Tier 2's width (240px), `0px` when the panel is closed |
| `--section-trigger-height` | What the compact section trigger occupies on the bottom edge |
| `.shell-rail` / `.shell-panel` | Tier 1 and tier 2 as fixed columns, insets included |
| `.shell-trigger` | The compact section trigger pinned to the bottom edge |
| `.floating-puck` + `[data-corner]` | A floating component's minimized puck, in one of four corners; stacks outward by `--floating-puck-index`, clearing the section trigger, the music player and (docked left) the shell's two columns |
| `.floating-puck[data-floating-pos]` | The same puck after the reader has dragged it: positioned from `--floating-puck-x/y` instead of a corner, and out of the stacking queue. `[data-dragging]` drops the easing mid-gesture |
| `.clock-hand` | One hand of an analog clock face, rotated by `--hand-angle` |
| `.calc-key` (+ `-operator` / `-function` / `-action` / `-danger`) | One key of the calculator's keypad — a low-bevelled slab, **not** `Button`'s offset |

- **Icon badge** — the standard "identity" mark for a card or feature tile is a solid
  rounded-square accent tile with the glyph knocked out of it: `rounded-xl bg-brass
  text-paper` with the icon in `text-paper`. This reads correctly in every theme for free
  — `paper` is the darkest surface in the dark themes (dark glyph on a bright accent) and
  the lightest in Daybreak (near-white glyph on the rose accent). Don't hardcode a white
  or black glyph; use `text-paper`. See `ModuleCarousel`.

## Icon sets are user-selectable

Module icons (the graphics on the home carousel and the glyphs in the nav bars) are driven by a
user-chosen **icon set**, the same way colors are driven by a theme — picked at Admin →
Display Settings → Icons, persisted as the `icon_set` setting, and registered in
`ICON_SETS` (`src/lib/settings/icon-sets.ts`). The active set is read server-side in the
root layout and supplied through `IconSetProvider`; `ModuleIcon` consumes it, so call
sites never name a set — they just render `<ModuleIcon name="building" />` and get the
current set's glyph.

**And any single icon can be replaced without changing the set.** A *slot* names one
place in the app (`homescreen_card_daily_quote`) and an admin can upload an SVG or image
for it under the same screen; the set still supplies every position left alone. Overrides
are stored per `(slot, set)`, so switching sets shows that set's own art rather than
dragging a glyph into a style it wasn't drawn for. New UI should render a *place's* icon
through `SlotIcon` rather than naming a concept — the rules, and the categories that
deliberately stay concept-based (row actions, state glyphs), are in
`coding-guide.md` → *Icons: use a slot, not a bare glyph name*.

An SVG override inherits `currentColor`, so it tints to the theme accent like a built-in
glyph; a PNG or JPEG keeps its own colors and will not follow the theme. Prefer SVG for
anything meant to sit alongside the accent.

- **Glyph data is baked, not fetched.** The SVG bodies live in
  `src/components/module-icon-sets.generated.ts` (the 13 module concepts) and
  `src/components/tree-icon-sets.generated.ts` (the tree-nav section concepts), both
  generated from the `@iconify-json/*` devDependencies by `scripts/gen-icon-glyphs.mjs`
  (`npm run gen:icons`) — no runtime icon dependency. To add a set: add an entry to
  `ICON_SETS`, add its source + candidate maps (`CAND` and `TREE_CAND`) to the generator,
  run `npm run gen:icons`, done. **Name candidates explicitly and look at the result** —
  the generator's keyword fallback is a safety net, not a plan; left to itself it picks
  things like `school-bus-side` for a classroom.
- **Monochrome vs. colorful.** A set is either theme-tinted (monochrome — inherits
  `currentColor`, sits in the solid-accent icon badge) or `colorful: true` (full-color
  artwork that carries its own fills). Colorful sets **can't** take the accent tint, so
  `ModuleCarousel` swaps the accent tile for a neutral `bg-paper` one behind them. Honor
  the `colorful` flag from `useIconSet()` anywhere you place a module icon on a tile.
  **The set choice matters most on the home carousel**, where the glyph is rendered at
  ~200px: a monochrome set reads as a large flat symbol, while `fluent-3d` or `flat-color`
  reads as artwork.
- **"classic"** is the original hand-drawn set (`module-icons.tsx`) and the fallback for
  any concept a generated set happens to lack — never let a module icon render nothing.
- **The setting covers module icons *and* section-panel icons.** `TreeIcon` reads the
  same `useIconSet()` context, so a module's section bar matches its toolbar — including
  going full-color together. Two deliberate exceptions stay hand-drawn in every set:
  the row-action glyphs (`pencil`, `trash`, `refresh`), because they're buttons rather than
  destinations and color on an inline delete weakens the destructive read; and `AdminIcon`.
  Where a nav icon carries the brass accent, drop it for a colorful set —
  `useTreeIconIsColorful(name)` answers that.
- **No set covers every concept, and that's designed for.** `TreeIcon` falls back to its
  hand-drawn glyph per *concept* (not per set), so a gap costs one icon rather than the
  whole nav — `flat-color` has no paperclip, for instance.

## Installed-app surfaces (manifest, icons, launch screens)

The app is installable to a phone's home screen, which adds three surfaces that live
*outside* the React tree and therefore outside the theme system.

- **The manifest** (`src/app/manifest.ts`) is generated per-request, so `name`,
  `theme_color` and `background_color` follow the current application name and color
  theme. Its `id` is the fixed string `"/"` and **must never change** — the browser
  otherwise derives the app's identity from `start_url`, and changing that URL later
  would register a *second* installed app rather than updating the existing one.
- **Home-screen shortcuts** (long-press the icon) are built from the visible modules,
  not a hardcoded list, so renaming or hiding a module in admin carries through.
  Android shows at most four and reads them only at install time — an existing install
  keeps its old shortcuts until it's reinstalled, so don't expect a shortcut change to
  reach a phone that already has the app.
- **iOS launch images** are the 24 PNGs in `public/splash/`, generated by
  `scripts/gen-splash.mjs` (`npm run gen:splash`) and emitted as raw
  `<link rel="apple-touch-startup-image">` tags in the root layout — Next has no
  metadata API for them. Sizing logic lives in `src/lib/pwa`.
  **These are static files and cannot follow the active color theme**: they bake in the
  default theme's background, so someone running a different theme sees the default
  theme's background for the moment the app launches. Re-run `npm run gen:splash` after
  changing the default theme's background or the app icon.

## Printing (and "Save as PDF")

Printable screens opt in through two classes, defined in the `@media print` block
in `src/app/globals.css` — don't hand-roll print CSS per view:

- **`print-sheet`** on the element that should be printed. The rule hides
  everything on the page and then reveals that element's subtree, so it doesn't
  depend on how the surrounding app chrome is structured. The sheet prints as
  **black on white** regardless of the active theme (every theme but Daybreak is
  dark, so inheriting the tokens would waste ink and read poorly).
- **`no-print`** on anything inside the sheet that shouldn't appear on paper —
  action buttons, nav links, inline controls.
- **`print-grid`** on a wide data table's wrapper (or the table itself) inside a
  sheet. On paper it rules every cell, drops padding to a hair, lets columns
  shrink to their content instead of `w-full`, un-sticks a pinned column,
  un-truncates clamped text, repeats `<thead>` across pages and keeps rows off
  the fold. **Opt-in**: a narrow sheet reads better as airy ruled rows than as a
  boxed grid.
- **`print-landscape`** on a sheet that needs the long edge of the paper. It uses
  a named `@page`, so it rotates only the sheets that ask — a bare
  `@page { size: landscape }` would turn every printable screen.

`print-grid` + `print-landscape` are what make the attendance **Detail** grid (a
column per day of a term) fit one sheet; see `AttendanceReportView`'s
`DetailSheet`.

**Draw rules and filled marks with a `border`, never a `background`.** The print
block forces `background: #fff !important` on `.print-sheet *`, so a line drawn as a
1px-tall `bg-black` div shows on screen and then **vanishes on paper**. A border is a
color rather than a background, so it survives. This is easy to miss precisely
because the screen looks right — the exam answer sheet's grid lines and OMR anchor
bars were all drawn as backgrounds at first and printed blank. Note also that
`border-*-width` does **not** accept a percentage: a bar sized `borderLeftWidth:
"1.2%"` is silently dropped to zero. Use `pt` for anything that has to be a known
physical size on paper.

The caller triggers printing itself (`window.print()`), so a reusable component
takes an `onPrint` callback rather than reaching for the browser API. See
`JournalViewer` and `/modules/[slug]/entries/[id]`.

## Toasts — transient feedback after a save, delete or failure

A server action that succeeds or fails should say so. Use the toast helpers in
`src/components/toast-notify.ts` (`notifyResult`, `notifySuccess`, `notifyWarning`,
`notifyError`) from the client handler that awaited the action; `ToastProvider` in the root
layout draws them. Never import `sonner` directly or draw your own transient banner.

- **Colours and font are tokens** (`--paper-raised`, `--ink`, `--line`, `font-family: inherit`),
  corners match `Modal` (`rounded-xl`). Deliberately no Sonner `richColors` — it would override
  the theme with fixed green and red.
- **Placement clears the bottom chrome.** Bottom-right on desktop, full width on a phone, both
  offset by `--section-trigger-height` + `--music-player-height` + the safe-area inset. That is
  why a toast is not a fifth floating surface: it is transient and dismisses itself.
- **Wording:** success names the thing ("Exam saved", not "Saved"); failure is "Failed to <verb>:
  <reason>". Success lasts 3s, warning and error 5s.
- **Alongside, not instead.** Keep the inline error and `BusyOverlay`; toasts are for the quick
  confirmation. Not for polling, navigation or read-only calls.

## Page width

Every full-page screen — module, Administration, or the home grid — is laid out in **one**
container: `PAGE_CONTAINER` from
[`src/app/(protected)/page-container.ts`](src/app/(protected)/page-container.ts)
(`mx-auto w-full max-w-[160rem]`). Don't invent a per-screen `max-w-*`. Screens used to pick
their own (`3xl` for most modules, `4xl` for the admin forms, `6xl` for the wide ones), which
left most of a large display as empty margin either side of the content. The 160rem cap sits
past a 2560px monitor on purpose so it doesn't bind on one; it's there only to stop a table
spanning a 3440px ultrawide.

`.app-main` owns the page's side gutter as `--app-gutter` rather than `px-8 max-lg:px-4`,
so a bar inside it can cancel exactly that much and run edge to edge.
Don't put the padding utilities back on it.

### Two columns on a wide screen — and why the breakpoint is 1280px, not 1024px

The 160rem container means a card stack on a 2560px monitor is one very wide column.
The **home screen** answers that with an optional two-column layout
([`home-widget-grid.tsx`](src/app/(protected)/home-widget-grid.tsx)), and the pattern is
worth copying — but read the two rules before you do.

**It splits at `xl:` (1280px), not at the app's usual 1024px boundary.** That is not an
inconsistency to fix. 1024px is the *compact-versus-full* line: which components render,
tree or bottom bar. This is a refinement **within** the full layout — "this screen is wider
than the content needs" — and 1024px is a small laptop where two columns of cards are
cramped. `stock-daily-glance.tsx` already used `xl:grid-cols-2` for the same reason.
(The home screen's own columns are two stacks rather than a grid, for the reason in the
first rule below; a plain `xl:grid-cols-2` is still right when the cells are similar
heights.)
When you add a second column somewhere, `xl:` is the default; `lg:` needs a reason.

**Four things make it work, and all four are easy to miss:**

- **Two independent stacks, not a grid of rows.** A grid row is as tall as its tallest
  card, so a short card (the quote) beside a tall one (Today in History) left a hole under
  the short one until the next row began. Each run of half-width cards is split into a
  left and a right `flex-col`: even positions left, odd right, which are the columns the
  old row-major grid gave them, so a saved arrangement still lands where it was dragged.
- The gap moves to the container (`gap-8`). Spacing that used to live on each card as
  `mt-8` is wrong the moment two cards sit side by side — "the gap above card N" stops
  being a property of card N. Inside a run, `items-start` keeps the two stacks from
  stretching to each other's height.
- A full-bleed card opts out by **ending the run**: it renders on its own, full width,
  and the cards after it start a fresh pair of stacks. The module carousel scrolls
  horizontally; half the width defeats it.
- **Below `xl:` the stacks collapse with `display: contents`,** so every card becomes a
  direct child of one `flex-col`, and each card's CSS `order` (its position in the list)
  restores the single stack in the reader's order. That is how one tree serves both
  widths without `useIsCompact()`.

**Closing a card is `xl:` too, and for a harder reason than taste.** Each card carries a
`✕` in its top-right corner that hides it **for that reader only**, confirmed through a
`Modal` that names the card. The way back is the control strip's **Reset layout**, which
also only renders at 1280px — so putting the `✕` on a phone would be a one-way door, a
card dismissed with no reachable control to bring it back. Where an affordance and its
undo live at different breakpoints, the affordance follows the undo.

The hidden list is per-reader (`home_hidden_widgets`), separate from the household
`home_widgets` setting an admin owns, and strictly **subtractive**: `applyHiddenWidgets`
runs over the list the page already decided to draw, so a reader can hide a card an admin
shows but never resurrect one an admin hid. The `✕` is revealed on hover or focus rather
than drawn permanently — standing chrome on every card is a cost paid once for an action
taken once.

**`CollapsibleCard` itself was not changed for any of this, and must not be.** It has no
width of its own — it fills whatever its parent gives it — so two-up is a *container*
decision. A `halfWidth` prop could not work anyway: columns are declared by the parent, so
a card can't place itself beside its sibling.

**One home widget has no card, and it is the only one.** Daily Quote renders as a bare
scroll (`.scroll-sheet` + two `.scroll-roll`s). A scroll is already a complete object
with its own edges, so a card around it drew a second, squarer frame a few pixels outside
the first — two borders describing the same thing. The licence is narrow and it is the
content’s own shape: a widget whose body is rows, numbers or a chart has no edges of its
own and still takes a `CollapsibleCard`. Dropping the card costs the **collapse** (judged
cheap — the scroll is shorter than the card was) and nothing else: close and
drag-to-rearrange live on `HomeWidgetGrid`’s wrapper, which works on any node. The
quote’s own controls moved onto the lower dowel — the one place in the app where standing
chrome beat a hover reveal, because drawing a new quote is what the widget is *for*, where
closing a card is done once.

## Navigation: the tree (desktop) and the two-tier bar (compact)

**This is the target design for every module.** Read this section before adding any
navigation element, and before building a new module's shell.

> **Where it still applies (2026-12-28):** every module is one-screen
> (`new_module_ui.md`), so the tree and the two-tier bar are drawn only by Admin,
> `/account`, and Home under its **classic** layout. Home's **one-screen** layout
> (switch `home_screen_layout`, migration 0220; `new_module_ui.md` §9) draws neither: its
> menu lists the systems and its tabs are Today plus one per opened system, on phone and
> desktop alike.

**The two layouts answer the same questions with genuinely different shapes, and that
is deliberate.** A desktop has vertical space and a pointer, so it gets one tree
carrying every module and every section at once. A phone has neither, so it keeps the
two-tier bottom bar: the ~70 rows that make a tree worth having on a monitor are
exactly what make it unusable in a 74%-tall sheet.

Do not "fix" the inconsistency by making one look like the other. It was measured.

| Layout | Navigation | Component |
|---|---|---|
| Desktop (`full`), **Side tree** | one 260px tree: Home, then every module as a collapsible heading with its sections under it, above a filter box. Collapses to a 28px strip | `NavTree` |
| Desktop (`full`), **Top tabs** | one tab row of modules, a section chip strip beneath it, no side column at all | `NavTabs` + `SectionStrip` |
| Compact | one bottom bar carrying both tiers, opening a sheet | `SectionPanel` |
| Both (side tree only) | slim top bar: breadcrumb, actions, profile | `AppHeader` |

**The desktop has two shapes, chosen per reader.** See *The full layout's two shapes*
below. Compact has exactly one and is unaffected by the choice.

`TwoTierShell` composes them and owns the state. A module hands it nothing directly: its
`*-shell.tsx` renders `ModuleShell` (`src/app/(protected)/module-shell.tsx`), which supplies
`links`, `sections`, `module`, `tree` and the texture wrapper. Neither places anything
itself. A chrome change that every module should get belongs in `ModuleShell`, once,
never in fourteen shells.

**Both data sources are still required.** `sections` feeds the compact bar and the
breadcrumb; `tree` feeds the desktop column. A shell that passes only one leaves a
layout with no navigation.

### Tier 1 and tier 2 still exist — the tree merges them

The questions haven't changed: *which module* and *which section of it*. On compact
they are still two tiers in one bar. On the desktop the tree answers both in one
column, which is why the 48px rail does not render beside it — two module switchers
on one screen is the thing `TreeNav` was deleted for.

### The tree

- **Home is a leaf at the top**, outside the filter. It is the one fixed landmark in
  the column, and dropping it on a non-matching query would move it.
- **Each module is a heading; clicking it toggles.** The row carries the icon and the
  name and **nothing else** — no chevron, no count. Both were tried and both came out:
  the slab already says open or closed (divider and sections, versus a closed box), and
  a glyph repeating that is a second answer to a settled question. `aria-expanded`
  carries it for anyone not reading the shape. Don't add either back.
- **A module heading is `font-display text-base`; its sections are `text-sm` body.**
  The step up in *both* size and face is the whole signal that one names a place you
  own and the others name pages inside it — design.md's type rule already sends
  "headings, module names" to the display face. Home matches the headings, because at
  this level it is one.
- **Each module is a slab**, `card-embossed card-raised-hover` on `bg-paper-raised`,
  with `gap-2` between them. Reusing the sanctioned pair rather than a hand-rolled
  shadow, and reusing it for the same reason the old section panel's accordion groups
  did: a heading and its children separated only by indentation is the weakest signal
  available in a column this narrow. The gap is load-bearing — flush slabs read as one
  box with lines drawn across it.
- **Sections connect to their heading with a spine and an elbow**, ported from the
  section panel's accordion. The trunk stops halfway down the last row, where its
  elbow leaves it, so the line never dangles past the final item. A **group label gets
  the trunk but no elbow**: the trunk belongs to the module and breaking it at a
  heading would read as two lists, while an elbow would promise a destination that
  isn't there.
- **A module's own groups become labels, not a second accordion.** The tree spends its
  one level of nesting on the module. Two chevrons deep for six rows is worse than a
  20px uppercase label, the same trade the compact sheet already makes.
- **The active module is always expanded**, on top of whatever is stored. A tree whose
  current section is hidden has nothing highlighted and reads as lost.
- **Collapse state persists per reader**, in `sys_user_preferences` under
  `nav_expanded_modules` — no migration, it is a key/value table. Collapsing a module
  you are not in survives a reload.
- **Folders are the one level above modules, and a closed list.** `MODULE_FOLDERS` in
  `src/lib/navigation/folders.ts` declares them (today **Media Center**: Music Library,
  Picture Gallery, Video Library; and **Knowledge Center**: Clips, Documents, Code Library). A folder is a slab whose children are module slabs; it
  sits where its first member would, opens with the active module, and has no page of its
  own, so its heading only toggles. `tree.modules` stays flat — the filter, breadcrumb and
  active-module lookup never see folders. The same folder is one tab (with a menu) in the
  top tabs, a label over indented rows in the phone module list, and one card on Home.
  Don't add a folder for two modules, and never nest a folder in a folder.
- **Administration is a heading like any other**, appended for admins. It has no
  `sys_modules` row, so `ADMIN_TREE_MODULE` declares it — derived from `adminNav`, never
  re-typed.

### The filter earns its place here

Over one module's 7–14 sections a filter is barely worth an input. Over ~70 it is the
primary way to reach a section you don't visit often, which is why it sits above the
tree rather than inside a module.

- **Matches labels across every module**, not the current one. Three "CSV Import" rows
  are told apart by the module name beside each hit, not by making the query match the
  module too.
- **Not the `hint` descriptions.** "Import" appears in half of them; searching those
  returns a list that looks unfiltered.
- **Prefix matches rank above mid-label matches.** Typing is prefix-shaped: "cal" means
  Calendar far more often than it means Technical Analysis.
- **Filtering force-expands every matching module** and restores the reader's own
  collapse state when cleared. A match hidden behind a collapsed heading is a filter
  that looks broken.
- The logic is in `src/lib/navigation/filter.ts`, not the component. It is real
  matching and ranking, which is logic.

### Every page behind the login gets a shell

There is no global bar any more. Navigation arrives *only* because a page's own shell
renders it, so **a page that renders no shell has no navigation at all** — no module
switcher, no Administration link, no way to log out. When you add a route under
`(protected)`, wrap it or it is a dead end.

Pages outside any module use `HomeShell` (`src/app/(protected)/home-shell.tsx`) — the
home screen and the account screen do. It passes **`sections={[]}`**, which
`TwoTierShell` reads as *no tier 2*: the rail and header render, the panel doesn't, and
`.app-main` reserves the rail's width alone. That's the supported way to have a page
with no sections; don't reach for it just to hide a panel you were too lazy to populate.

### The fixed dimensions are contracts, not suggestions

**48px and 240px are published as `--module-rail-width` and `--section-panel-width`** in
`globals.css`. Read them; never re-measure and never hardcode the number at a call site. They
are the same seam `--music-player-height` already is, and for the same reason: `.app-main` is
owned by a *server* layout that cannot see the client state driving the panel's collapse,
so the client mirrors its presence onto `<html data-sectionpanel>` and CSS does the padding.

**Anything that needs the layout to reserve space publishes a variable and mirrors an
attribute onto `<html>`.** Don't write a new `fixed inset-x-0` of your own — that is how
one bar quietly ends up on top of another. Compose with what's published.

### Tier 1 — the module rail (compact's sheet only; `ModuleRail` is no longer rendered)

> **`ModuleRail` has no call site.** The tree replaced it on the desktop and the bottom
> bar always owned compact, so nothing renders this component today. It is kept for one
> release so the tree can be reverted cheaply, and should be deleted once the tree has
> been lived with. **Do not restyle it expecting to see a change** — that is exactly the
> mistake the `TreeNav` note in CLAUDE.md warns about. The rules below describe the
> compact sheet's module list, which is still live.

48px, icon-only, named by `title` tooltip — the 40px buttons plus 4px each side. Active
state is **a tint *and* an accent edge
bar** (`absolute left-0 w-0.5 bg-brass`), not a tint alone: at that width with no label a
tint is easy to miss against the rail's own `paper-raised` surface.

Icon-only is a deliberate trade — it costs discoverability on touch, where there is no
hover, and buys the content the full width. The panel header repeats the module name in
words, which is what keeps the rail honest: the glyph is never the only thing naming where
you are.

**The rail has a bottom utility zone**, below a divider and outside the module list's
scroller: app-wide *destinations* that aren't modules. Today that is Administration's gear
(admins only). Two rules if you add to it. It has to be a **destination**, not an action —
an action that acts on the whole app belongs in tier 3, the header, per *Adding a UI
element to the shell*; the rail is where-you-are, so anything living here needs a route and
the same tint-plus-edge-bar active state as a module link. And it has to be **outside the
`flex-1 overflow-y-auto` list**, or it scrolls out of reach the moment a reader has a dozen
modules. Keep the zone to one or two items: it competes with the module list for a 48px
column, and the modules are what the rail is for. Anything that isn't a destination, and
anything compact also needs, goes to `UserMenu` instead — which is exactly why
Administration is in *both* places rather than moved out of the menu.

**The one exception: the home screen's profile menu.** The home screen hides tier 3 on
the full layout (its only crumb is "Home", which the rail's logo already says), so
`HomeShell` passes `TwoTierShell` a `hideHeader` and the rail takes `UserMenu` in its
bottom zone via a `profile` slot. That is an action in a zone reserved for destinations,
and it is allowed *only* because the rule above assumes a header exists to catch actions —
on that one screen it doesn't. Every other screen keeps its profile in the header, and
`hideHeader` is **ignored on compact**, where this bar carries the module switcher and
dropping it would leave no way out of the page. If you find yourself wanting a second
exception, move the avatar to the rail everywhere instead of growing the list.

### Tier 2 — the section panel (compact only)

`SectionPanel` renders **only on compact** now: the desktop's 240px column was replaced
by the tree, and `TwoTierShell` skips this component entirely on the full layout. Its
compact fork — the bottom bar and its sheet — is untouched and is still the whole of
navigation on a phone. What follows describes that bar; see *What compact does
differently* below for the detail.

The panel's 240px width went with it, but its **`«` / `»` collapse did not** — the tree
inherits it, along with the same `panelOpen` state and the same
`myhomebase:section-panel` key. One preference: a reader who collapsed navigation has
collapsed navigation, not one of two shapes of it.

**Collapsed is a strip, not a rail.** 28px (`--nav-tree-strip-width`), carrying one
control whose only job is to reopen. It is deliberately too narrow to navigate from:
a 48px icon column for a list that mixes modules *and* sections is two ambiguous glyph
columns in one, which is what `TreeNav` did and what the two-tier shell was built to
stop. Don't grow the strip and don't put destinations in it — if navigation is worth
showing, open the tree.

### The full layout's two shapes

The desktop draws navigation one of two ways, chosen by the reader under **Account →
Desktop navigation** and stored as `desktop_nav_style`. The catalogue, the default and
the resolver live in `src/lib/user-preferences/desktop-nav-style.ts`; `TwoTierShell`
reads it through `useDesktopNavStyle()` and forks.

| | **Side tree** (`tree`, the default) | **Top tabs** (`horizontal`) |
|---|---|---|
| Modules | rows in the column | tabs in the row, overflow behind `More ▾` |
| Sections | indented under their module | chips in a strip, groups as dropdowns |
| Costs | 260px of width | ~90px of height |
| Tier 3 (`AppHeader`) | rendered | **dropped** — `NavTabs` takes the bell and profile |
| Every module one click? | yes | no — only those that fit the row |

**Three rules hold whichever shape is on.**

1. **Compact ignores this entirely.** `isHorizontal` folds in `!isCompact`, so a phone —
   *and a pinned-compact 1400px window* — keeps the two-tier bottom bar and its header.
   This is why the shell reads `useIsCompact()` and not a `lg:` media query: a media
   query would hand a pinned reader the tab row *and* the bottom bar at once.
2. **`sections` and `tree` are both still required**, unchanged. `sections` feeds the
   compact bar and the breadcrumb; `tree` feeds whichever desktop shape is drawn. A shell
   passing only one leaves a layout with no navigation.
3. **`horizontal` is the one case where tier 3 may be dropped on the full layout**, and
   only because `NavTabs` rehomes what lived there — rule 6 under *Adding a UI element to
   the shell*, the same accounting the home screen's `hideHeader` owes. A shape that
   hides the header without taking the profile menu would strand logout.

**`data-shell` has three values**, not two: `two-tier`, `tree` and `horizontal`. They are
mutually exclusive reservations — `horizontal` reserves no side column, so it must not
fall through to the tree's 260px `padding-left` or every page indents past a column that
isn't drawn.

**Both bands dock to the top edge as one block.** `NavTabs` and `SectionStrip` render
inside one sticky wrapper (`.shell-topnav`, `position: sticky; top: 0; z-index: 30`), not
as two independently-sticky bars. Sticking only the tab row — which is what shipped first
— left the section chips in normal flow, so scrolling a long table slid the chips naming
the current section out from under a tab row that stayed put, and the table below the fold
had nothing on screen saying which section it was. Sticking each band separately would
mean the strip hardcoding the row's height, a number the admin's bevel, border width and
font settings all move. The wrapper has no `overflow`, deliberately: the `More ▾` and
section-group menus are absolutely positioned children and a scroll container would clip
them.

**The collapse preference is left untouched under `horizontal`.** There is no column to
collapse, so `data-navtree` is simply not set, and the reader's stored `«` state survives
for when they switch back.

**Don't "fix" the divergence.** Under `horizontal` the desktop goes horizontal while the
phone stays vertical-bottom — the two layouts are deliberately different shapes, the same
rule that already governs the tree and the compact bar. Compact already splits modules
from sections across two tiers, so this shape arguably agrees with the phone more closely
than the tree does.

### Tier 3 — the utility header

Breadcrumb (`[Module] › [Section]`, optionally a third crumb for a record), global actions,
profile. The breadcrumb is the *only* thing naming the current section in words on desktop
when the panel is closed, so it is never decorative — don't drop it to make room.

**Under the `horizontal` shape this bar does not render at all** on the full layout: the
active tab names the module and the active chip names the section, both always visible,
so the crumb would repeat what is already on screen twice. It still renders on compact
at every setting — see *The full layout's two shapes*.

### What compact does differently

The compact fork is a genuinely *different component*, not a restyle, which is why it reads
`useIsCompact()` rather than `max-lg:` — see "Fork a component only when restyling
genuinely can't do it" below. A 48px rail and a 240px panel side by side is 288px of chrome
on a 390px phone.

**All navigation is on one edge: the bottom.** Both tiers collapse into a single bar that
`SectionPanel` draws, and the header keeps *no* module switcher. This is the rule to hold
onto — the tiers answer different questions, but on a phone they are one surface, because
a module switcher at the top and a section trigger at the bottom meant neither edge read
as "navigation" and the bottom edge was crowded anyway.

- **One bar, both tiers.** Tapping it opens a sheet over a scrim listing either the
  module's sections or the module list. Closed, the bar names where you are.
- **Group headings are kept**, unlike the desktop accordion's collapsing. A heading is a
  label, not a level: nothing costs an extra tap. Compact *used* to flatten them away, and
  that was wrong for exactly the modules that needed structure most — Investments' ten sections
  in three groups as one undifferentiated scroll.
- **Touch targets grow.** Sheet rows are `py-2.5` (~44px) against the desktop panel's
  `py-1.5`. A pointer doesn't need the slack; a thumb does.
- **The bottom edge still stacks.** The bar publishes its height the same way the
  music player reads (`--section-trigger-height`), and the player rides *above* it. Nothing
  claims `bottom-0` outright.
- **A sectionless page gets the bar too, module-only** (home, account). It names the page,
  and tapping it opens the module list directly — there is no second tier to arrange, so
  both styles render the same thing and the preference has nothing to choose between.
  Without this those two screens would keep a dropdown in the *header*, putting their
  navigation on the opposite edge from every other screen's.
- **The header keeps no module switcher on compact.** The one exception is a reader with
  no accessible modules at all, where the bar has nothing to offer; `TwoTierShell` keys
  that off `links.length`, not a flag, so it can't drift from what `SectionPanel` drew.
  The header itself still renders on compact — it carries the **profile menu**, and so
  logout, which has nowhere else to go when the rail isn't there.

#### The bar has two arrangements, and the reader picks

A stored per-user preference — `compactNavStyle`, in `src/lib/user-preferences` — chooses
between two ways to divide that one bar. Both cost two taps to reach a section, so the
only real difference is the price of switching *module*:

| Style | The bar | Sections | Modules |
|---|---|---|---|
| `drill-in` (default) | one full-width target reading `Module › Section` | 2 taps | 3 taps (a `‹ Modules` back arrow in the sheet) |
| `segmented` | split: module glyph \| section name | 2 taps | 2 taps |

Neither is better, which is why this is a preference and not a decision: `drill-in` buys a
bigger touch target and names both tiers in words, `segmented` buys a tap. The trade is
stated to the reader in Account → Preferences, next to a `NavStylePreview` picture of each.

**The preference affects compact only.** On `full` both styles render the identical 240px
panel — so if you change it on a monitor, nothing happens, and the setting says so.

Read it with `useCompactNavStyle()`. It is resolved **server-side** in the protected layout
and handed down a provider, the same way `ViewportProvider` carries the layout: navigation
is the worst possible surface on which to rearrange itself one frame after hydration.
Adding a third arrangement means a catalogue entry in
`src/lib/user-preferences/nav-style.ts`, a branch in `SectionPanel`'s compact fork and a
case in `NavStylePreview` — not a new bar somewhere else.

### One-screen modules: every module, and every new one

Since 2026-12-25 **every module is one-screen**, and a new module is built that way from
the start (`new_module_ui.md` → *§7 Building a new module*). Since 2026-12-31
Administration is one-screen too; only the classic Home and `/account` draw the
two-tier shell described above.

A module on the **one-screen UI** (full guide: `new_module_ui.md`) draws neither
the tree nor the compact bar. Its shell is `OneScreenShell` → `OneScreenFrame`: the module
name with a spin-out menu beside it, the description, and the sections as closable tabs.
`<html data-shell="one-screen">` reserves no side column and no bottom bar, at either width.

This is **not** a second navigation system next to the tree: on a converted module the
tree isn't drawn at all, and the tree on every *other* module still lists the converted
module's sections (following one opens its tab). Converted so far: **Document Library**,
**Video Library** (the first with groups: its menu draws Watch and Manage as two
columns) and **My Journal** (groups plus six ungrouped sections, which fill the two
columns row by row above the Data Management and Configuration headings) and
**Investments** (two groups, Portfolio and Research) and **Expense** (flat: seven
sections in the spiral) and **Household** (the first with three columns: Recipes, HSA
Tracker and Home Products, with admin-only Configuration alone on the top row) and
**Tools** (flat: six sections in the spiral) and **Games** (flat: two sections; a game
plays in a full-size Modal, so the floating cluster and the hero step down to z-index 0
while any Modal is open) and, all flat, **Clips**, **Code Library**, **CSV Analysis**,
**Picture Gallery** and **Music Library**, and last **Classroom** (two groups,
Attendance and Exam, headings on the first row). Every module is now converted, and
**Administration** followed on 2026-12-31 (six loose system screens, then four groups;
on a phone its menu is an accordion, `compactLayout="accordion"`, because four columns
leave no room for a label). Only the classic Home and `/account` still draw the
two-tier shell.
The list lives in `new_module_ui.md` → *Converted modules*.

The tab bar (2026-12-25) is [`OnePageUiTab`](components.md#onepageuitab-1page_ui_tab)
(1PAGE_UI_TAB), reusable on any one-page screen. Every tab is a **raised button**, opaque `--paper-raised` with a
border all round and `.card-raised`, so the module's texture never blends into it; the
active tab wears a brass border. **Inactive tabs are greyed back** (2026-12-26): a sunken
fill of `--ink` 6% into `--paper`, a fainter border and a dimmed icon, tokens only so it
holds on every theme; hover brings a tab back to the raised look.

The way back to the application home screen is the **Home** button in the floating
cluster (before the bell; slot `chrome_tree_home`), which is why the menu has no Home
item. It replaced a blue dot before the tabs on 2026-12-26.

**The hero is one row** (2026-12-26): icon, name, the module's description behind a
green [`PopUpHint`](components.md#popuphint) dot, `≡`, then the module's optional
`heroActions`, and at the right end its `heroSummary` line and `heroPrimaryAction`
(`new_module_ui.md` §1c). The description is no longer a paragraph under the name. On a
phone the summary drops under the name and an open hero search takes its own line.

A `sticky` toolbar inside a one-screen page sticks at `top-[var(--shell-sticky-top,0px)]`,
not `top-0`: the floating Home + bell + profile pill is fixed top-right and would cover the
toolbar's right end. The variable is 0 on every other shell.

### There is no second navigation system

`TreeNav`, `AppChrome`, `SectionLayout`, the per-module `*-nav.tsx` files and `Puck` were
the previous shell. **They have all been deleted** — every module and Administration render
`TwoTierShell`, and nothing minimises to a puck any more. If you find a reference to any of
them in a comment, it is stale; fix it rather than reviving the pattern.

**`ModuleRail` is on the same path.** The tree replaced it and nothing renders it today.
It is kept for one release as a cheap revert, not as an option — a screen showing a rail
beside a tree would be two module switchers, which is the whole reason `TreeNav` went.
Delete it, don't restyle it, and don't reach for it when building a new shell.

The tree is **not** a second system either: it is the same `TwoTierShell` rendering one
column instead of two on the layout that has room for it. A module declares `sections`
once and gets both.

What survived, because both are still needed and neither belongs to one tier:
[`ModuleMenu`](components.md#navmenus) (the module switcher for a compact page that has no
sections, and so no bottom bar) and
[`UserMenu`](components.md#navmenus) (the profile menu), both in
`src/components/nav-menus.tsx`.

## Personal toolbars: a fifth surface, beside the navigation

A **personal toolbar** is an admin-configured strip of shortcuts, either docked to one
of the four screen edges or **floating** where each reader drags it. Full mechanics in
`coding-guide.md` → *Personal toolbars*; this section is the layout contract.

**It does not replace a navigation tier, and must never be made to.** The tree
(desktop) and the two-tier bottom bar (compact) render exactly as they did. A toolbar
carries *shortcuts* — the handful of screens one person opens constantly — and
nothing about **where you are** may live on one. That is the same rule the floating
layer carries, and the reason is the same: a reader who turns every toolbar off must
still be able to navigate the whole app.

So when you add a control, the table in *Adding a UI element to the shell* still
decides the tier. A toolbar is not an escape hatch from it; it is a place for a
shortcut to a destination that already has a proper home in the tree.

- **A docked bar reserves space.** Every edge composes with what is already there — a
  bottom bar stacks above the compact section trigger and the music player, a left bar
  starts after the tree. The page's content column shrinks to match, so a docked
  toolbar can never cover what you were reading.
- **A floating bar reserves nothing, and that is the whole difference** (migration
  0153). It sits over the content at a spot the reader dragged it to, exactly as a
  dragged dialog does, so it is as wide as its shortcuts need rather than spanning an
  edge, it borders and casts a shadow on all four sides, and `occupiedEdges` never
  reports it. Choosing it is choosing to cover some of the page; that is the trade an
  admin makes for a bar that can be put anywhere.
  - **Where it sits is each reader's**, saved under `toolbar_positions` in their
    preferences beside their hide list. An admin picks *that the bar floats*, never
    *where it floats* — one person's drag must not move everyone's bar, and two
    readers on different screens cannot share a pixel position.
  - **It is still not a floating component.** It does not join `FLOATING_COMPONENTS`
    — that list is for accessories owning a window and a puck, each with its own
    reader-facing switch, and a toolbar already has one in Account. The rule that
    *nothing about where you are may float* is untouched: a toolbar carries shortcuts,
    never location, so a floating one is no more a navigation tier than a docked one.
  - **Reset is on Account**, not on the bar: *Toolbars → Reset position* forgets the
    saved spot. The renderer also clamps a stored position back onto the viewport, so
    a bar dragged on a desktop and reopened on a phone always keeps a grabbable strip
    on screen.
- **The four `--toolbar-*` variables are `0px`** until a bar is rendered on that edge,
  so an install with no toolbars is byte-identical in layout to one before the feature.
- **Side edges widen `--app-gutter`**, never `padding-left` — the shell rules already
  own that property. See the coding guide for why.
- **`z-30`**, level with the tree and the music puck; chrome stays under `z-40` and
  `Modal` owns `z-50`.
- **44px thick**, which is the minimum comfortable tap target. A horizontal bar is one
  row of buttons; a vertical one is a column. **A floating bar is always horizontal** —
  a vertical strip reads as attached to an edge, and this one is attached to nothing.
- **Say what compact does.** The honest answer for most bars is *don't show one* —
  the bottom edge is already claimed and the side edges are ~390px apart. That is what
  the **Full mode only** switch is for, and it is the right default for a bar with more
  than a few items. A toolbar is not exempt from the "every UI change works on a phone"
  rule; it just gets to answer it by staying off the phone.
  **A floating bar obeys the same switch**, and when it *is* shown on compact it stays
  draggable and opens near the **top**, never at a y measured from the bottom: the
  bottom edge there is already claimed by the section trigger and the music player, so
  a bar opening low could land underneath the player — behind the one control you would
  need to touch in order to drag it out.
- **Colours are admin-chosen literals** — the one sanctioned exception to *colours are
  theme tokens*. Leaving them unset is the default and keeps the bar themed, which is
  what you want unless the point is a bar that stands out.
- **A texture comes from the shared library, never a new upload.** A bar may draw one
  of the pictures in Configuration → App Texture behind its glyphs. The library is the
  same one the dashboard and the modules use, so a new background is uploaded in one
  place and available everywhere — a per-toolbar upload control would be a second
  library to keep and a second set of BLOBs to back up. Two ways a toolbar's texture
  deliberately differs from a module's: **opacity is per-bar** (a 44px strip shows so
  little of a picture that a full-page value reads as nothing), and it **always
  tiles** (`cover` would scale one copy to the bar's box and show a sliver). The
  picture draws on a pseudo-element so the Chrome Style bevel still composes over it;
  see migration 0130.
- **It wears the app's Border Weight and Chrome Style.** The content-facing edge takes
  `--chrome-outline-width`, and the bevel comes from `data-chrome-style` — per edge,
  because a bevel is directional. So a toolbar thickens and bevels with the header and
  the navigation column rather than carrying a look of its own, which is the whole
  point: it is part of the same frame. A chosen background colour survives the bevel
  (it is applied as `--toolbar-surface`, which the embossed gradient tints rather than
  replaces), so the two settings compose instead of fighting.

## The floating layer

A **floating component** sits *over* the page rather than in it: a small image parked in
a screen corner (the *puck*) that expands into a window card. The Floating Clock is the
first one. Full mechanics in `coding-guide.md` → *The floating layer*; this section is
the visual and layout contract.

**This is not the old `Puck`.** That was navigation minimised to a blob, and "There is no
second navigation system" above still holds — nothing about *where you are* may live
here. A floating component is an **accessory**: it shows you something (a clock, a
now-playing) while you work on something else. If a proposed floating component would
navigate, it belongs in a tier instead.

**It is the fourth surface, and the list is closed.** `ModuleRail`, `SectionPanel`,
`AppHeader` — and this. *Adding a UI element to the shell* says that when none of the
three fits, the answer is to ask, not to add a fourth; this was that conversation, and
the answer is a **layer**, so the next floating thing registers in `FLOATING_COMPONENTS`
rather than inventing a fifth surface.

**The one sanctioned exception: `FloatingUtilityCluster`** (approved 2026-12-24). A
one-screen module has no header, so its bell and profile menu float as a small pill pinned
top-right. It is deliberately *not* a `FLOATING_COMPONENTS` entry: those can be switched off
on Account → Floating Components, and a profile menu that can be switched off leaves no way
to log out. It holds whole-app utilities, not navigation, so the rule that nothing about
*where you are* may float still holds. A puck docked top-right queues below it. This is not
a precedent: anything else that wants to float still goes through the registry.

### Where it sits

- **`z-30`**, level with the music puck and the section nav. `Modal` owns `z-50` so a
  dialog covers a floating window, and chrome stays under `z-40`.
- **The reader picks the corner, per component.** Four of them, stored per component
  (`PUCK_CORNERS`, chosen on Account → Floating Components), because the right one
  depends on the screen and the hand: bottom-right is the default and where the music
  puck lives, so a reader who wants a thumb clear of it moves theirs. The component
  applies it as `data-corner`; the offsets are `.floating-puck`'s.
- **Stacking is per corner.** `resolvePuckSlots` queues each corner independently, so
  two pucks in different corners both sit flush at index 0 and only the corner the
  music puck occupies makes room for it. The index comes from `lib`, so the stacking is
  unit-tested rather than eyeballed. **Don't write a new `fixed bottom-0`.**
- **The bottom corners share the edge; the top corners share the notch.** Bottom
  composes with `--section-trigger-height` and `--music-player-height`; top pads by
  `env(safe-area-inset-top)`. A **left**-docked puck also clears
  `--module-rail-width` + `--section-panel-width` on the full layout, since those two
  columns are where a naive `left: 1rem` would hide it — and drops that on compact,
  where both tiers are on the bottom edge instead.
- **A puck reserves no page padding**, exactly as `html[data-music-player="minimized"]`
  publishes `0px`: floating over the last line of a page is the point of minimising.
  The layer mirrors `html[data-floating]` for anything that needs to know it's there.
- **A dragged puck leaves the corner system entirely.** On desktop a reader may drag
  any puck anywhere; the point is stored per reader per component
  (`floating_positions`) and **overrides the corner**. Such a puck drops its
  `data-corner`, takes `data-floating-pos` instead, and `resolvePuckSlots` skips it —
  so it takes no slot, pushes nothing along, and **stops clearing the music bar, the
  section trigger and the shell's columns automatically**. That is the deliberate
  trade of free placement: the reader said where they want it. Account → Floating
  Components offers *Reset position* on a dragged puck, which deletes the entry and
  hands it back to its corner and to the queue.
- **Dragging is desktop-only**, the same fork `Modal` makes: below 1024px a 56px
  target over the page with `touch-none` would eat the scroll a phone reader expects,
  and there is nowhere to drag to. A compact reader still moves pucks between the
  four corners on Account. The puck is **its own handle and its own button**, since a
  circle that size has no room for a separate grip — so a 4px movement threshold
  separates a drag from the tap that restores the window.

### Dragging is not what makes a window floating

**Every `Modal` drags by its header on desktop**, at `sm`, `md`, `lg` and `window` alike
— only `full` (which has nowhere to go) and compact (below 1024px, which turns it off
wholesale) sit still. The drag lived on `size="window"` for a while and that read as the
floating layer's own trick; it never was one. Panels also carry a window frame,
`.dialog-frame`, a style hook with no geometry of its own.

So what makes a floating component floating is **the puck, the corner, the persisted
state and `isNonModal`** — the page behind staying *usable* — not the ability to shove
the panel aside. A dialog you can move is still a dialog: it scrims, it traps focus, you
answer it and it goes away. Don't reach for the floating layer because you want a drag.

### A floating window sizes to its content

`Modal size="window"` is `h-auto w-auto`, capped at `56rem` / `85vh` with a `20rem`
floor — **not** a fixed `80vw × 80vh`, which is what it was first built as. That fixed
box was wrong in a way worth recording: a clock with four lines in it sat in an acre of
empty panel, because nothing about the content could shrink the box. The cap is what a
*reading* surface wants, the floor stops a one-word window collapsing into its title
bar, and between them the content decides.

The corollary is that **the content must not stretch either**, or it silently becomes
the thing defining the width. Two habits to avoid inside a floating window:

- `justify-between` on a header row — it shoves the two ends apart to fill whatever
  width is offered. Use an explicit `gap-*`.
- `w-full` columns in a fixed-column grid (`grid-cols-7`) — each column takes a seventh
  of the container, so the grid can never be narrower than its parent. Give the columns
  a real width and let a flex row lay them out.

Both of those were live bugs in the clock's weather strip: a seven-column `w-full`
forecast rendered ~2000px wide with the content huddled at the edges.

### What compact does differently

A floating window is a *worse* full-screen sheet on a 390px phone: there is nowhere to
drag it to, and the drag fights the page's own scroll. So `FloatingWindow` forks on
`useIsCompact()` and hands compact `Modal size="full"` — the edge-to-edge treatment that
already exists — while `full` gets the content-sized window. That is a genuine component
fork, per *Fork a component only when restyling genuinely can't do it*: no `max-lg:`
variant can switch off a drag.

`Modal` now makes the same call internally for *every* dialog, so the drag is already off
on compact before `FloatingWindow` chooses a size. The fork here is still doing work — it
is what turns a content-sized window into a full-bleed sheet, and what keeps the scrim.

The window is **non-modal on desktop only** (`Modal`'s `isNonModal`): no scrim, no scroll
lock, no focus trap, because you are meant to keep using the page underneath. Compact
keeps the scrim — the sheet covers the screen anyway, and the scrim is what separates it
from the page behind. With no scrim, the panel takes `.dialog-frame-floating` rather than
the usual `.dialog-frame` — a deeper cast, because a panel floating over *live* content
has to separate itself from it without a scrim's help.

### The window chrome is `_ ▢ ✕`, in that order

Minimise, maximise, close — the order every desktop window the reader has ever used has,
and the order `MusicPlayerBar`'s two buttons already follow. Minimise first because it is
the least destructive of the three.

`_` and `✕` mean genuinely different things and must not be collapsed into one control:
`_` is "get out of my way for a moment" and the component keeps running, `✕` is "I don't
want this" and it is gone until the reader turns it back on in Account. The puck carries
its own `✕` for the same reason — on its shoulder rather than inside it, since a 14px
target inside a 56px one is a mis-tap waiting to happen (and a button inside a button is
invalid markup).

### A dense grid of keys is not a row of buttons

The calculator's keypad is 36 plain `<button>`s carrying `.calc-key`, **not 36
`Button`s**. The rule above — *any clickable action styled as a standalone button uses
`Button`* — is about discrete, page-level actions; a pad's keys are cells, and 36 hard
offset shadows in one panel is visually deafening. `.sudoku-cell` made this call first
and this follows it.

So a key is a **low-bevelled slab in a tray**: a lit top edge, a shaded underside, and a
`translateY(1px)` sink on `:active`. Depth without joining the button vocabulary, the
same distinction `.card-embossed` draws. Four tones group the pad — digits plain,
operators on `brass-soft`, functions a step darker, `=` on the accent fill, `AC` in
semantic red — which is what lets a reader find `÷` without reading every key.

### The puck is an image, not a label

It has to say what it is at 56px with no room for words, so the *component decides what
reads best small* rather than reproducing its window in miniature. The Floating Clock's
puck is **always an analog dial** whatever face the reader picked for the window:
`HH:MM:SS` at that size is illegible or clipped, while a dial is recognisable as a clock
and tells the time without being read. It also drops to quarter-hour ticks and no second
hand — twelve ticks is a grey smudge — and ticks once a minute rather than once a second,
since there is no second hand to repaint.

The Floating Calculator's puck is **its last result**, which is the other shape this
takes: not a miniature of the window but the one piece of state worth glancing at.
`formatForPuck` shortens it to fit (`1.2e8`, never `123456789`) and `puckTextSize` steps
the font down by length, both in `lib` — "how many digits fit in 56px" is a rule about
numbers, not markup. The full value stays in the `title` and the accessible name, and one
tap restores the window, so the abbreviation loses nothing. Before the first calculation
it draws an `=` glyph rather than an empty circle.

The Floating Scratchpad's puck is **the open tab's name over a count of its notes**, and
it is the case where "what reads best small" also had to answer *what must not be shown*.
The obvious choice — a line of the current note — was rejected twice over: note text is
illegible at 56px, and it would leave someone's private writing parked over every page
for anyone walking past the screen. The tab name plus a count is the glanceable fact
instead: *which notebook is open, and is there anything in it.* The name is clipped rather
than shrunk, since a font small enough to fit "Shopping list" whole is unreadable anyway,
and the full name is in the `title`. With no categories at all it falls back to the
notepad glyph, the same way the calculator falls back to `=`.

## Phone and desktop

**Every screen has to work at both.** There is one boundary — **1024px** — and two
names for what sits either side of it:

| | |
|---|---|
| `compact` | below 1024px — a phone, a tablet in portrait, a half-width window |
| `full` | 1024px and up |

**What the boundary decides — and what it doesn't.** It decides the *layout shape*:
sidebar or stacked, table or card list, bar or rail. It deliberately does **not** decide
how many of a *repeated* thing fit in a row — see "Collections size themselves" below —
and it can't express the device insets a phone has and a monitor doesn't — see "Installed
as a PWA". Those are separate axes, and neither correlates with width.

They're named after the *layout*, not the device, deliberately. An iPad in portrait is
810px and wants the compact layout whatever it calls itself; so does a browser window
dragged to half a 27" monitor. Calling it "phone" would make both read as bugs.

1024 is not a new number: it's `lg`, the breakpoint every side-by-side layout here
already uses. (`TwoTierShell` is the exception that proves the rule — it forks on
`useIsCompact()` rather than `lg:`, because the layout can be *pinned*: a 1400px window can
legitimately be compact, and a media query would still lay it out side by side.)

### Reach for CSS first — `max-lg:`, not `lg:`

Tailwind is mobile-first, so `lg:flex-row` means "≥1024px". Restyling a screen that way
means rewriting the classes desktop depends on. Use the **max-width** variants instead,
which only apply *below* the boundary:

```tsx
// every existing class keeps its meaning at desktop width
<div className="flex gap-6 lg:items-start max-lg:flex-col max-lg:gap-3">
```

Nothing above 1024px can change, because `max-lg:` doesn't exist up there. That property
is the whole point: it makes "I didn't break the desktop" provable rather than hopeful.
This covers the large majority of the work — stacking, spacing, hiding chrome, growing
tap targets.

### Fork a component only when restyling genuinely can't do it

Some things aren't a narrower version of themselves. A 1498px table isn't a table on a
390px screen, it's a card list. For those, read the layout on the server:

```tsx
const isCompact = useIsCompact();          // client
// or, in a server component:
const viewport = resolveViewport({ cookieValue: cookieStore.get(VIEWPORT_COOKIE)?.value });
```

Prefer forking a **shared component** over forking a page — a compact mode inside
`DataGrid` fixes every grid in the app at once, where forking Positions fixes one screen.

**How the value is decided** (`src/lib/viewport`, three signals, strictly ordered):

1. **A layout the reader pinned** on the Account page — never overruled.
2. **The measured width**, applied by `ViewportCorrector` on mount.
3. **The User-Agent**, guessed in `proxy.ts` — the only thing available before any
   JavaScript runs, so it decides the first paint and is then corrected.

Signal 3 is wrong more often than it looks: iPadOS Safari reports itself as a Mac, and
"Request Desktop Website" sends a desktop string from a phone. That's why 2 exists, and
why 1 has to exist as an escape hatch.

### Don't render both and hide one

```tsx
<DesktopThing className="max-lg:hidden" />   {/* tempting */}
<CompactThing className="lg:hidden" />
```

Fine for small static markup. **Not** for grids or charts: both trees mount, so Recharts
measures a zero-width hidden container and any data the hidden one loads is fetched
twice. Pick one with `useIsCompact()` instead.

### Compact-only screens — a deliberate exception, one screen at a time

> **Building one?** Read [compact-screen-coding-guide.md](compact-screen-coding-guide.md) —
> the recipe, the hook pattern, the shell rules and the pitfalls. This section is the summary.

The default above still holds for **every screen not listed below**: restyle with
`max-lg:`, fork a shared component when its shape differs, and never fork a page. A
compact-only screen is the one sanctioned exception — a screen where the phone wants a
different *set* of things in a different order, not a narrower copy of the desktop.

**The rules:**

- **Opt-in, per screen, by code.** A screen gets a compact layout only when someone adds
  one *and* edits that screen's own switch. Nothing looks for a `-compact` file
  automatically; a screen without one renders exactly as it always has.
- **Naming:** `foo-view.tsx` → `foo-view-compact.tsx`, exporting `FooViewCompact`, in the
  same folder.
- **Where the switch lives:** in the screen's server section `case` when the screen *is* a
  section (`viewport` from `resolveViewport`), so compact loads only what it draws.
  When the screen is rendered from inside a client component — a dialog, a viewer —
  switch on `useIsCompact()` in the component the callers already render. Never
  `max-lg:hidden` + `lg:hidden` around the two.
- **Same form, same data.** Both layouts take the same props type. State and behaviour
  that both need move into a shared hook (`use-<name>.tsx`); pieces both draw move into a
  shared `-parts.tsx` or `src/components/`. The compact file never imports private
  pieces from the desktop file, and logic stays in `src/lib/` as always.
- **Content only.** The compact screen replaces the page content. Everything else
  stays the shared shell's: in a one-screen module (every module) that is the hero,
  the menu, the tab bar, the floating cluster, the music player and the floating layer.
  Two-tier screens (Home, Admin) also keep the header and the section bar. See
  `new_module_ui.md` → *§5a Compact-only screens render inside the frame*.
- **The desktop file is not restyled** to make room — the point is that full stays
  provably as it was.
- **List it below** in the same change, so "which screens fork?" has one answer.

**The screens that have one:**

| Screen | Compact file | Switch | Mock |
|---|---|---|---|
| Journal entry form — New Entry, Edit entry, Review Data's merge draft | `journal-entry-editor-compact.tsx` (state: `use-journal-entry-form.tsx`, shared: `journal-entry-editor-parts.tsx`) | `useIsCompact()` in `JournalEntryEditor` — Edit renders inside the entry viewer, a client component | `docs/mockups/journal-new-entry-compact-mockup.html` |
| Journal → Calendar | `journal-calendar-view-compact.tsx` (state: `use-journal-calendar.tsx`, shared: `journal-calendar-parts.tsx`; lib: `src/lib/journal/calendar-compact.ts`) | Server switch in `JournalCalendarPanel` (`resolveViewport`) — Calendar is a section. Compact has no 5 Weeks: `?scope=weeks` falls back to Month | `docs/mockups/journal-calendar-compact-mockup.html` |

Both Journal screens now render inside the **one-screen** frame (Journal converted
2026-12-24). The form's action strip still offsets by `--section-trigger-height`, which is
0 there (no `SectionPanel` is mounted), so it sits just above the music player; the
Calendar's sticky toolbar sticks at `--shell-sticky-top`, clear of the floating cluster.

### Collections size themselves — don't count columns per breakpoint

A row of *the same thing repeated* — cards, tiles — is not a layout-shape question, so
the boundary is the wrong tool for it. `grid-cols-2 max-lg:grid-cols-1` gives a collection
exactly two states, which means a 402px phone and an 810px iPad portrait get identical
treatment despite `compact` spanning a **3.2× range** of widths. The result is cards
stretched far too wide, or a part-card cut off at the edge.

Let the browser count instead. Two utilities in `globals.css`:

| | |
|---|---|
| `.card-grid` | roomy cards — columns are `minmax(18rem, 24rem)` |
| `.tile-grid` | small fixed-ratio tiles — columns are `minmax(5rem, 7rem)` |

```tsx
<div className="card-grid gap-4">   {/* not grid grid-cols-2 max-lg:grid-cols-1 */}
```

Both use `repeat(auto-fit, minmax(min, max))` with `justify-content: start`, so the
column count follows the space actually available and a card never grows past its cap —
one card on a wide screen stays card-sized instead of inflating into a panel. **Gap stays
a Tailwind class at the call site**; the utility owns columns only.

Two honest caveats:

- **These change wide screens too**, so they step outside the `max-lg:`-only guarantee
  below. That's the deliberate trade: continuous sizing is the point, and it can't be had
  from a variant that doesn't exist above 1024px.
- **Not for everything in a grid.** A fixed set of 2–3 stat tiles, or full-width list
  rows, wants an explicit column count — `auto-fit` would strand them at a cap that
  doesn't suit. Reach for these when the collection is *variable-length*.

### Installed as a PWA

This app is installed to the home screen, not just visited. `src/app/layout.tsx` sets
`viewport-fit=cover` and `apple-mobile-web-app-status-bar-style: black-translucent`, so
the app paints **under** the notch / Dynamic Island and the home indicator. That's what
standalone is supposed to look like — and it means reserving that space is *our* job, not
the browser's. There is no URL bar to fall back on: installed, our bars are the only
chrome, so a control hidden under the Island is simply unreachable.

**Insets are a separate axis from width.** A landscape iPhone is ~874px — squarely
`compact` — and needs a ~59px *side* inset that no width rule predicts. So:

- **Anything pinned to a screen edge pads by `env(safe-area-inset-*)`.** `env()` is `0px`
  on any device without insets, so this is free on desktop and Android. The existing
  seams already do it — `.app-main`, `.shell-rail`, `.shell-panel`, `.shell-trigger`
  and `.music-player-pinned`. **Compose with those rather than adding a new
  `fixed inset-x-0 bottom-0` of your own**, which is how one bar quietly ends up under
  the home indicator — or on top of another bar (see below).
- **Prefer `dvh` over `vh`** for full-height areas. In a Safari *tab* the collapsing URL
  bar makes `100vh` overflow; installed it doesn't. `dvh` is right in both.
- **Touch-only.** A `hover:` state is dead weight on a phone and can stick after a tap on
  iOS. Pair it with a real `active:`/`aria-pressed` state rather than relying on hover to
  communicate anything.

**None of this is caught by `/verify`**, which opens no page in a browser — checking
means a real device or the Xcode simulator.

## Building a new module's UI

When scaffolding a new module's `view.tsx`:

1. Read `components.md` first and reuse what's there (`CollapsibleCard`, `DataGrid`,
   `Tabs`, `ChartLine`/`ChartBar`, `Button`, etc.) — most module UIs are composed
   entirely from existing components plus a form.
   Wrap the page itself in `PAGE_CONTAINER` (above), not a hand-picked width.
2. Form inputs: `rounded-md border border-line bg-paper px-3 py-1.5 text-sm text-ink
   focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass` — copy this
   exact className (see any `*-view.tsx` for a live example) rather than inventing a new
   input style.
3. Form submit/cancel actions: `Button` (`variant="primary"` for submit, `"secondary"`
   for cancel, `"danger"` for destructive).
4. Stat tiles / summary numbers: `rounded-xl border border-line p-4` container, label in
   `text-xs font-medium uppercase tracking-wide text-muted`, value in `font-display
   text-xl text-ink` — keep to this container/label/value structure.
5. Don't introduce a new shadow style, a new font, or a new literal color. If none of
   the existing patterns fit, that's a signal to stop and ask whether it's a new
   reusable component (per `components.md`'s process), not a one-off style.

## Adding a UI element to the shell

Read this whenever a change adds or moves a *navigation or chrome* element, as opposed to
content inside a page. The two-tier shell only stays coherent if new controls land in the
tier that matches what they do.

**First: which tier does it belong to?**

| The control… | Goes in | Not |
|---|---|---|
| switches which **module** you're in | tier 1, the rail | the header |
| switches which **section** of the current module | tier 2, the panel | the header, or a bar of its own |
| acts on the **whole app** (search, notifications, profile, layout switch) | tier 3, the header | the rail |
| acts on the **current page only** (save, add, filter, refresh) | the page body | any tier — chrome is for navigation |

That last row is the one most often got wrong. A "Refresh prices" button belongs on the
Investments page, not in the header, however global it feels — the header is for things that
mean the same thing on every screen in the app.

**Then, the rules that keep it from breaking the layout:**

1. **Never write a new `fixed inset-x-0` / `fixed bottom-0`.** Compose with the published
   variables (`--module-rail-width`, `--section-panel-width`,
   `--section-trigger-height`, `--music-player-height`). Anything that needs the page to reserve space publishes its
   own height and mirrors its presence onto `<html data-*>`, because `.app-main` belongs to
   a server layout that can't see client state.
2. **Say how it behaves at both sizes before you build it.** 48px + 240px is 288px of
   chrome — on a 390px phone that is most of the screen. Every tier has a compact form; a
   new element needs one too, and "it shrinks" is not an answer if the honest answer is "it
   moves into the sheet".
3. **Pad screen edges with `env(safe-area-inset-*)`.** Free on desktop (`0px`), essential
   installed — the app paints under the Dynamic Island and the home indicator. See
   "Installed as a PWA".
4. **Stay under `z-40`.** The shell's surfaces sit at `z-30`–`z-40`; `Modal` owns `z-50` so
   its overlay still covers them. A new element above `z-40` will cover a dialog.
   **Compact is the exception:** a Modal opened inside a module shell is trapped in the
   `[data-app-texture]` stacking context (`z-index: 0`), so the top `AppHeader` and the
   bottom section bar would draw over it. Instead of fighting that, `.modal-layer` in
   globals.css sizes the overlay to the space *between* the two bars whenever
   `html[data-sectiontrigger="bar"]` is set — the bars stay on top, the dialog sits under
   the header and above the bottom bar. A change to either bar's height must update that
   rule. **The full layout has the same trap, answered the other way:** while a
   `.modal-layer` is open, `html:is([data-shell="horizontal"], [data-shell="tree"])`
   drops `.shell-topnav`, `.shell-tree` and `.chrome-bar` to `z-index: 0`, so the dialog
   covers the docked chrome. A new docked chrome surface needs adding to that rule.
5. **Theme tokens only** — `bg-paper-raised`, `border-line`, `text-brass-dark`. Check it
   against a light theme (Daybreak) before calling it done: `paperRaised` is *lighter* than
   `paper` there, the inverse of the dark themes, and a rail-plus-panel design loses the
   surface separation the dark themes give it for free.
6. **A screen that hides a tier has to rehome what lived there.** `hideHeader` drops
   tier 3 on the full layout only; the home screen sets it, and moves the profile menu
   into the rail rather than losing it. Anything that hides a surface owes the same
   accounting — and no screen may hide the header on compact, which needs it to switch
   module at all.
7. **Reuse the shell's components** rather than a parallel implementation. If none of
   `ModuleRail` / `SectionPanel` / `AppHeader` fits, that's the signal to stop and ask
   whether it's a new registered component — per `components.md`'s process — not to add a
   fourth surface.
