// THE registry of icon positions in this application.
//
// Until this file existed, the binding between "a place in the app" and "an icon" was a
// string literal at the call site — `<TreeIcon name="quote" />` in daily-quote-widget.tsx.
// That worked, but nothing could enumerate it, so no screen could offer a list of
// positions, and an override could only ever be per-*concept*. Concepts are shared: all
// five modules use `grid` for their dashboard and four use `chart` for their report, so
// "change the chart icon" would change four sections at once.
//
// Each entry names one position and declares the concept it falls back to.
//
// ## Adding a slot
//
// 1. Add an entry below with a `defaultConcept` that already renders correctly.
// 2. Swap that call site's `<TreeIcon name="x">` for `<SlotIcon slot={SLOT}>`.
//
// Step 1 alone changes nothing on screen — a slot nobody reads is inert — which is why
// slots can be adopted one call site at a time instead of in a single sweep. Entries here
// that are not yet wired up are listed as such in the table in modules.md.
//
// ## What does NOT belong here
//
// **State glyphs.** `star` vs `star-filled` encodes favourited-or-not, and play vs pause
// encodes transport state; letting someone override half a pair breaks the distinction the
// pair exists to carry. **Row actions.** pencil/trash/refresh/search are buttons, and
// `ALWAYS_CLASSIC` in tree-icons.tsx already keeps them hand-drawn so an inline delete
// control can't become full-colour artwork. **A module's own icon.** That is already
// user-configurable in Admin > Configuration > Module Configuration, backed by
// `sys_modules.icon`; a slot for it would be a second, competing way to set one value.
// Uploading *artwork* for a module goes the same way, for a second reason: a module's
// icon is not one position but one value drawn in nine of them, so slotting it would
// mean nine ids and nine uploads per module. It extends the value instead
// (`sys_modules.custom_icon*`, migration 0150), which also makes it set-independent —
// unlike everything in this file.
// That last rule is why the Today in History and Daily Glance cards are absent — both
// deliberately badge themselves with their module's icon.
//
// ## Naming
//
// `<area>_<kind>_<name>`, lower snake_case. The ids are persisted in
// `ico_slot_overrides.slot_id`, so renaming one orphans a user's upload — treat an id as
// permanent once shipped.

import type { IconSlot } from "./types";

export const ICON_SLOTS: IconSlot[] = [
  /* ---------------------------------------------------------------------------------
     Home screen. The three cards a reader sees before entering any module.
  --------------------------------------------------------------------------------- */
  {
    // The pilot slot, and the first one wired up. Chosen because the card is on the home
    // screen (so the effect of an override is impossible to miss) and its glyph is a grace
    // note — if an upload looks wrong here, nothing important is harder to use.
    id: "homescreen_card_daily_quote",
    label: "Daily Quote card",
    group: "Home screen",
    where: "Home screen → the Daily Quote card header, immediately left of the title.",
    wired: true,
    defaultConcept: "quote",
    namespace: "tree",
  },
  {
    // The id stays `homescreen_card_clock` even though the home screen's Clock card is
    // gone and this now badges the **Floating Clock's window**. Slot ids are persisted
    // in `ico_slot_overrides.slot_id`, so renaming one orphans any icon an admin has
    // already uploaded against it — see "Ids are permanent" in coding-guide.md. The
    // label and `where` are what the admin list shows, so those *do* move with the
    // slot; only the id is frozen.
    id: "homescreen_card_clock",
    label: "Clock window",
    group: "Floating components",
    where: "The Floating Clock's window header, immediately left of the title.",
    wired: true,
    // `calendar`, not a clock face: there is no clock glyph in the baked icon sets
    // (the same wall `admin/nav.ts` hit for its History entry), and a calendar reads
    // correctly for a card whose subject is the date and the week number. An admin
    // who wants a clock face can upload one over this slot.
    defaultConcept: "calendar",
    namespace: "tree",
  },
  {
    id: "floating_calculator_window",
    label: "Calculator window",
    group: "Floating components",
    where: "The Floating Calculator's window header, immediately left of the title.",
    wired: true,
    // `grid`, because a keypad *is* a grid of buttons -- and because there is no
    // calculator glyph in the baked icon sets. (`calculator` appears in
    // `journal/icon-search.ts`, but only as a *search keyword* mapping the word "tax"
    // onto a concept; no set draws one.) The alternative was adding a real `calculator`
    // concept to TREE_ICON_NAMES and every icon set, which is a wider change than one
    // window header justifies. An admin who wants a calculator face uploads one here.
    defaultConcept: "grid",
    namespace: "tree",
  },
  {
    id: "floating_scratchpad_window",
    label: "Scratchpad window",
    group: "Floating components",
    where: "The Floating Scratchpad's window header, immediately left of the title.",
    wired: true,
    // `note` -- and unlike the two slots above, this one needed no compromise. The baked
    // sets already draw a sticky note with the corner turned up, which is exactly what a
    // scratchpad is. (The clock had to settle for `calendar` and the calculator for
    // `grid` because no set draws either subject.)
    defaultConcept: "note",
    namespace: "tree",
  },
  {
    id: "homescreen_card_photo_of_the_day",
    label: "Photo of the Day card",
    group: "Home screen",
    where:
      "Home screen → the Photo of the Day card, on the small caption button over the picture.",
    defaultConcept: "photo",
    wired: true,
    namespace: "tree",
  },
  {
    // Id kept as `homescreen_*` though the card now lives in the Picture Gallery
    // module: a slot id is permanent once an upload exists against it, and renaming
    // this one would silently orphan that override. The group and `where` below are
    // free to move with the card because they are only copy.
    id: "homescreen_card_random_photo",
    label: "Random Photo card",
    group: "Picture Gallery",
    where:
      "Picture Gallery → Home screen → the Random Photo card header, immediately left of the title.",
    defaultConcept: "photo",
    wired: true,
    namespace: "tree",
  },
  // The Random Photo card's favourites BUTTON has deliberately no slot, unlike the
  // screen it opens (below). It draws `photo-stack`, whose entire job is to be legibly
  // not the heart toggle two controls to its left — and the pair only reads if both
  // stay put. `photo-stack` is in `ALWAYS_CLASSIC` for that reason: a themed set's
  // "favourites" artwork is very often a heart, which would collapse the distinction.
  // A per-slot upload would still have worked (SlotIcon checks overrides before it
  // consults the set), but offering to re-skin one half of a deliberate pair invites
  // exactly the confusion the new glyph was drawn to remove.
  {
    id: "favorite_photos_page",
    label: "My Favorite Photos screen",
    group: "Home screen",
    where:
      "The My Favorite Photos screen → its breadcrumb, and the account menu's link to it.",
    defaultConcept: "photo",
    wired: true,
    namespace: "tree",
  },
  {
    id: "homescreen_card_my_shortcuts",
    label: "My Shortcuts card",
    group: "Home screen",
    where: "Home screen → the My Shortcuts card header, immediately left of the title.",
    // `rocket`, not `link` — there is no link glyph in either set, and a slot's
    // `defaultConcept` must name one that already renders. Launching is what a
    // shortcut is for, so the compromise is a small one. (Same kind of substitution
    // the floating clock made with `calendar`.)
    defaultConcept: "rocket",
    wired: true,
    namespace: "tree",
  },
  {
    id: "homescreen_card_todo",
    label: "TODO card",
    group: "Home screen",
    where: "Home screen → the TODO card header, immediately left of the title.",
    // `list`, not the section's `clipboard`. The two are different positions and read
    // differently: in the section panel the glyph distinguishes one Tools screen from
    // three siblings, while here it labels a card among unrelated cards, where the
    // simpler "rows of things" mark is the clearer one. Either can be overridden
    // independently, which is the point of giving them separate slots.
    defaultConcept: "list",
    wired: true,
    namespace: "tree",
  },
  /* The Systems card and its panels. The card header takes a `tree` glyph like its
     sibling cards above; each panel heading takes a `module` one, because a system is
     named after the kind of work its modules do and the module table is where those
     subjects are drawn. The module rows *inside* a panel deliberately have no slots:
     each is badged with its own module icon, which is already replaceable per module
     (Admin → Configuration → Module Configuration, and the upload from 0150). Slotting
     them would be a second, competing way to set one value — see the note at the top
     of this file. */
  {
    // `grid`, the concept this app already uses for "everything laid out at once" — the
    // card is a grid of system panels.
    id: "homescreen_card_systems",
    label: "Systems card",
    group: "Home screen",
    where: "Home screen → the Systems card header, immediately left of the title.",
    defaultConcept: "grid",
    wired: true,
    namespace: "tree",
  },
  {
    id: "homescreen_system_money",
    label: "Money system",
    group: "Home screen",
    where: "Home screen → Systems card → the Money panel heading.",
    defaultConcept: "wallet",
    wired: true,
    namespace: "module",
  },
  {
    id: "homescreen_system_journal",
    label: "Journal & Notes system",
    group: "Home screen",
    where: "Home screen → Systems card → the Journal & Notes panel heading.",
    defaultConcept: "journal",
    wired: true,
    namespace: "module",
  },
  {
    id: "homescreen_system_household",
    label: "Household system",
    group: "Home screen",
    where: "Home screen → Systems card → the Household panel heading.",
    defaultConcept: "household",
    wired: true,
    namespace: "module",
  },
  {
    // `photo` rather than `music`: the panel holds music, pictures and videos (Games
    // moved to its own card 2027-01-01), and the picture glyph is the one a reader is
    // least likely to read as "this panel is only music".
    id: "homescreen_system_media",
    label: "Media system",
    group: "Home screen",
    where: "Home screen → Systems card → the Media panel heading.",
    defaultConcept: "photo",
    wired: true,
    namespace: "module",
  },
  {
    // `classroom` (a schoolhouse), not the module's own `roster`: the panel is the
    // place, the register is one thing kept there. The module row below it still draws
    // `roster`, so the two read as heading and contents rather than as a repeat.
    id: "homescreen_system_classroom",
    label: "Classroom system",
    group: "Home screen",
    where: "Home screen → Systems card → the Classroom panel heading.",
    defaultConcept: "classroom",
    wired: true,
    namespace: "module",
  },
  {
    // Shipped as the Workbench panel's heading. Workbench was retired 2027-01-01 and the
    // Tools card replaced it (same slate tint, CSV Analysis moved with it), so the id is
    // re-pointed here rather than retired — it is persisted in `ico_slot_overrides`, and
    // an existing upload keeps working. `homeSystemSlotId("tools")` maps to it; the same
    // move `journal_card_pinned_entries` made.
    id: "homescreen_system_workbench",
    label: "Tools system",
    group: "Home screen",
    where: "Home screen → Systems card → the Tools panel heading (formerly Workbench); the one-screen home's Tools tile and tab.",
    defaultConcept: "tool",
    wired: true,
    namespace: "module",
  },
  {
    id: "homescreen_system_games",
    label: "Games system",
    group: "Home screen",
    where: "Home screen → Systems card → the Games panel heading; the one-screen home's Games tile and tab.",
    defaultConcept: "game",
    wired: true,
    namespace: "module",
  },
  {
    id: "homescreen_system_other",
    label: "Everything else system",
    group: "Home screen",
    where: "Home screen → Systems card → the Everything Else panel heading, shown only when a module belongs to no other system.",
    defaultConcept: "folder",
    wired: true,
    namespace: "module",
  },
  {
    id: "homescreen_card_photo_albums",
    label: "Photo Albums card",
    group: "Home screen",
    where: "Home screen → the Photo Albums card header, immediately left of the title.",
    // `album` rather than `photo`: Random Photo and Photo of the Day already draw
    // `photo`, and this card is about an album specifically.
    defaultConcept: "album",
    wired: true,
    namespace: "tree",
  },
  {
    id: "homescreen_shortcut_add",
    label: "Add shortcut",
    group: "Home screen",
    where: "Home screen → My Shortcuts card → the button that opens the new-shortcut dialog.",
    defaultConcept: "plus",
    wired: true,
    namespace: "tree",
  },
  // A shortcut's OWN icon has deliberately no slot, and could not have one. A slot is a
  // stable id for a fixed position, registered here at build time and persisted in
  // `ico_slot_overrides.slot_id`; a reader's shortcut list is neither fixed nor known
  // here, so there is no id to register. The glyph is user *data* — the same kind of
  // thing as the name beside it — stored on the row and drawn with `TreeIcon`. The
  // edit and delete controls on each tile are row actions, which the rules at the top
  // of this file already exclude.

  /* ---------------------------------------------------------------------------------
     Investments — nav sections. The spin-out menu and the tabs (one-screen UI, 2026-12-24).
  --------------------------------------------------------------------------------- */
  {
    id: "stock_section_main",
    label: "Dashboard",
    group: "Investments sections",
    where: "Investments' Dashboard: its row in the navigation tree on other modules. On the module's own screen it is the pinned tab, which wears the module's icon instead.",
    defaultConcept: "grid",
    wired: true,
    namespace: "tree",
  },
  {
    id: "stock_section_positions",
    label: "Positions",
    group: "Investments sections",
    where: "Investments → the menu beside the module name → Positions. Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "list",
    wired: true,
    namespace: "tree",
  },
  {
    id: "stock_section_transactions",
    label: "Transactions",
    group: "Investments sections",
    where: "Investments → the menu beside the module name → Transactions. Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "history",
    wired: true,
    namespace: "tree",
  },
  {
    id: "stock_section_accounts",
    label: "Account Performance",
    group: "Investments sections",
    where: "Investments → the menu beside the module name → Account Performance. Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "database",
    wired: true,
    namespace: "tree",
  },
  {
    id: "stock_section_watch_test",
    label: "Watch & Test",
    group: "Investments sections",
    where: "Investments → the menu beside the module name → Watch & Test. Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "stock-quote",
    wired: true,
    namespace: "tree",
  },
  {
    id: "stock_section_charts",
    label: "Chart & Analysis",
    group: "Investments sections",
    where: "Investments → the menu beside the module name → Chart & Analysis. Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "chart",
    wired: true,
    namespace: "tree",
  },
  {
    id: "stock_section_heat_map",
    label: "Heat Map",
    group: "Investments sections",
    where: "Investments → the menu beside the module name → Heat Map. Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "grid",
    wired: true,
    namespace: "tree",
  },
  {
    id: "stock_section_import",
    label: "CSV Import",
    group: "Investments sections",
    where: "Investments → the menu beside the module name → CSV Import. Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "upload",
    wired: true,
    namespace: "tree",
  },
  {
    id: "stock_section_tax_lots",
    label: "Tax Lots",
    group: "Investments sections",
    where: "Investments → the menu beside the module name → Tax Lots. Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "history",
    wired: true,
    namespace: "tree",
  },
  {
    // Derived, not free-form: `sectionSlotId("stock", "t-bill")` must equal this id,
    // which is what ties the slug and the slot together. It is also the section's
    // permanent menu-item id.
    id: "stock_section_t_bill",
    label: "T-Bill",
    group: "Investments sections",
    where: "Investments → the menu beside the module name → T-Bill. Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "money",
    wired: true,
    namespace: "tree",
  },
  {
    id: "stock_section_ai_export",
    label: "Export for AI Analysis",
    group: "Investments sections",
    where: "Investments → the menu beside the module name → Export for AI Analysis. Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "quote",
    wired: true,
    namespace: "tree",
  },
  {
    id: "stock_section_settings",
    label: "Configuration",
    group: "Investments sections",
    where: "Investments → the menu beside the module name → Configuration. Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "sliders",
    wired: true,
    namespace: "tree",
  },
  /* The two group headings (Min, 2026-12-24): labels over their sections in the
     spin-out menu, slotted because the menu derives a slot for a heading node exactly
     as for a section. The tree on other modules draws the same headings as text only. */
  {
    id: "stock_section_portfolio_group",
    label: "Portfolio (group)",
    group: "Investments sections",
    where: "Investments → the menu beside the module name → the Portfolio column heading.",
    defaultConcept: "money",
    wired: true,
    namespace: "tree",
  },
  {
    id: "stock_section_research_group",
    label: "Research (group)",
    group: "Investments sections",
    where: "Investments → the menu beside the module name → the Research column heading.",
    defaultConcept: "chart",
    wired: true,
    namespace: "tree",
  },

  {
    // Currently badged with the Stocks module's own icon. Registered so the card can be
    // given a mark of its own; until it is wired the module icon still wins.
    id: "stock_card_daily_glance",
    label: "Daily Glance card",
    group: "Investments cards",
    where: "Investments → Dashboard → the Daily Glance card header.",
    defaultConcept: "stock-quote",
    wired: true,
    namespace: "tree",
  },

  /* The two cards the Dashboard section itself draws. Daily Glance above is the third
     of the set, though it renders on the home screen rather than here. */
  {
    id: "stock_card_indexes",
    label: "Indexes card",
    group: "Investments cards",
    where: "Investments → Dashboard → the Indexes card header.",
    // `chart` rather than `stock-quote`: these are benchmarks read as movement over
    // time, which is also why the sibling Price History card defaults to the same mark.
    defaultConcept: "chart",
    wired: true,
    namespace: "tree",
  },
  {
    id: "stock_card_currencies",
    label: "Foreign Currencies card",
    group: "Investments cards",
    where: "Investments → Dashboard → the Foreign Currencies card header.",
    // `stock-quote` rather than `chart`: the sibling Indexes card holds `chart`, and
    // these are prices read as a level right now rather than as a line over time.
    // There is no money or currency concept in the set — if one is ever added this is
    // the slot that should move to it. The flags on the rows are artwork, not slots.
    defaultConcept: "stock-quote",
    wired: true,
    namespace: "tree",
  },
  {
    id: "stock_card_portfolio_summary",
    label: "Portfolio Summary card",
    group: "Investments cards",
    where: "Investments → Dashboard → the Portfolio Summary card header.",
    // Matches Daily Glance: both lead with what the portfolio is worth, so they read
    // as the same kind of figure rather than two unrelated cards.
    defaultConcept: "stock-quote",
    wired: true,
    namespace: "tree",
  },

  /* The five cards of the ticker viewer's Market tab — everything the provider said,
     as opposed to the Own tab's records. Grouped with the Stocks cards because that is
     where the dialog is opened from; the `where` paths name the tab so an admin can
     tell these apart from the Own/Yahoo cards, which are deliberately unbadged. */
  {
    id: "stock_card_market_quote",
    label: "Quote card",
    group: "Investments cards",
    where: "Investments → ticker viewer → Market → the Quote card header.",
    defaultConcept: "stock-quote",
    wired: true,
    namespace: "tree",
  },
  {
    id: "stock_card_market_price_history",
    label: "Price History card",
    group: "Investments cards",
    where: "Investments → ticker viewer → Market → the Price History card header.",
    defaultConcept: "chart",
    wired: true,
    namespace: "tree",
  },
  {
    id: "stock_card_market_events",
    label: "Events card",
    group: "Investments cards",
    where: "Investments → ticker viewer → Market → the Events card header.",
    defaultConcept: "history",
    wired: true,
    namespace: "tree",
  },
  {
    id: "stock_card_market_risks",
    label: "Risks card",
    group: "Investments cards",
    where: "Investments → ticker viewer → Market → the Risks card header.",
    defaultConcept: "shield",
    wired: true,
    namespace: "tree",
  },
  {
    id: "stock_card_market_news",
    label: "News card",
    group: "Investments cards",
    where: "Investments → ticker viewer → Market → the News card header.",
    defaultConcept: "newspaper",
    wired: true,
    namespace: "tree",
  },

  /* The three cards of Watch & Test. One workflow, so they are badged as a set —
     leaving one of the three text-only would read as an oversight rather than a choice. */
  {
    id: "stock_card_watch_lists",
    label: "Watch Lists card",
    group: "Investments cards",
    where: "Investments → Watch & Test → the Watch Lists card header.",
    defaultConcept: "list",
    wired: true,
    namespace: "tree",
  },
  {
    id: "stock_card_next_day_signals",
    label: "Next-Day Signals card",
    group: "Investments cards",
    where: "Investments → Watch & Test → the Next-Day Signals card header.",
    defaultConcept: "flash",
    wired: true,
    namespace: "tree",
  },
  {
    id: "stock_card_simulation",
    label: "Simulation card",
    group: "Investments cards",
    where: "Investments → Watch & Test → the Simulation card header.",
    defaultConcept: "magic",
    wired: true,
    namespace: "tree",
  },

  /* The two cards of Tax Lots: the metric row and the per-lot breakdown. Badged as
     a pair for the same reason as Watch & Test above. The Long/Short-Term badges on
     a lot row are state glyphs, not places, so they are deliberately not slotted —
     see coding-guide.md, "Icons: use a slot, not a bare glyph name". */
  {
    id: "stock_card_tax_lot_summary",
    label: "Tax Lot Summary card",
    group: "Investments cards",
    where: "Investments → Tax Lots → the Position Summary card header.",
    defaultConcept: "chart",
    wired: true,
    namespace: "tree",
  },
  {
    id: "stock_card_tax_lot_table",
    label: "Tax Lot Breakdown card",
    group: "Investments cards",
    where: "Investments → Tax Lots → the Lot Breakdown card header.",
    defaultConcept: "list",
    wired: true,
    namespace: "tree",
  },

  /* The T-Bill section's one card. The purchases grid below it takes no slot — it is
     the section's content rather than a card with a header of its own, and the five
     stat tiles inside the card are numbers, not places. */
  {
    id: "stock_card_tbill_stats",
    label: "T-Bill Stats card",
    group: "Investments cards",
    where: "Investments → T-Bill → the T-Bill Stats card header.",
    defaultConcept: "chart",
    wired: true,
    namespace: "tree",
  },

  /* ---------------------------------------------------------------------------------
     Journal — nav sections and card headers.
  --------------------------------------------------------------------------------- */
  {
    id: "journal_section_main",
    label: "Home screen",
    group: "Journal sections",
    where: "Journal's home: its row in the navigation tree on other modules. On the Journal's own screen it is the pinned tab, which wears the module's icon instead.",
    defaultConcept: "grid",
    wired: true,
    namespace: "tree",
  },
  {
    id: "journal_section_new_entry",
    label: "New Journal Entry",
    group: "Journal sections",
    where: "Journal → the menu beside the module name → New Journal Entry, and its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "new-journal",
    wired: true,
    namespace: "tree",
  },
  {
    id: "journal_section_entries",
    label: "Entries",
    group: "Journal sections",
    where: "Journal → the menu beside the module name → Entries, and its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "list",
    wired: true,
    namespace: "tree",
  },
  {
    id: "journal_section_calendar",
    label: "Calendar",
    group: "Journal sections",
    where: "Journal → the menu beside the module name → Calendar, and its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "history",
    wired: true,
    namespace: "tree",
  },
  {
    // Deliberately NOT `journal_section_locations`. That id belonged to the
    // journal's own location library, retired by migration 0141, and reusing it
    // would make an icon uploaded for that old section silently reappear here --
    // the same trap the `admin_section_locations*` ids were named around.
    id: "journal_section_saved_locations",
    label: "Saved Locations",
    group: "Journal sections",
    where: "Journal → the menu beside the module name → Saved Locations, and its tab once open; also its row in the navigation tree on other modules. Also the heading of the section's page.",
    defaultConcept: "pin",
    wired: true,
    namespace: "tree",
  },
  {
    id: "journal_section_topics",
    label: "Topics",
    group: "Journal sections",
    where: "Journal → the menu beside the module name → Topics, and its tab once open; also its row in the navigation tree on other modules. Also the heading of the section's page.",
    defaultConcept: "network",
    wired: true,
    namespace: "tree",
  },
  {
    id: "journal_section_report",
    label: "Report",
    group: "Journal sections",
    where: "Journal → the menu beside the module name → Report, and its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "chart",
    wired: true,
    namespace: "tree",
  },
  {
    id: "journal_section_import",
    label: "CSV Import",
    group: "Journal sections",
    where: "Journal → the menu beside the module name → the Data Management column → CSV Import, and its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "upload",
    wired: true,
    namespace: "tree",
  },
  {
    id: "journal_section_configuration",
    label: "Preferences",
    group: "Journal sections",
    where: "Journal → the menu beside the module name → the Configuration column → Preferences, and its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "sliders",
    wired: true,
    namespace: "tree",
  },
  {
    id: "journal_section_templates",
    label: "Templates",
    group: "Journal sections",
    where: "Journal → the menu beside the module name → the Configuration column → Templates, and its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "note",
    wired: true,
    namespace: "tree",
  },
  {
    id: "journal_section_metadata",
    label: "Meta Data",
    group: "Journal sections",
    where: "Journal → the menu beside the module name → the Configuration column → Meta Data, and its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "shapes",
    wired: true,
    namespace: "tree",
  },
  {
    id: "journal_section_home_screen",
    label: "Home screen layout",
    group: "Journal sections",
    where: "Journal → the menu beside the module name → the Configuration column → Home screen layout, and its tab once open; also its row in the navigation tree on other modules.",
    // `window`, not `home`: there is no `home` glyph, so this slot rendered nothing.
    // See the note in journal-sections.ts. The two must agree — a slot's default has
    // to render what the position rendered before it was slotted.
    defaultConcept: "window",
    wired: true,
    namespace: "tree",
  },
  {
    id: "journal_section_calendar_import",
    label: "Calendar Import",
    group: "Journal sections",
    where: "Journal → the menu beside the module name → the Data Management column → Calendar Import, and its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "calendar",
    wired: true,
    namespace: "tree",
  },
  {
    // The Duplicates card moved out of CSV Import's Correct tab and became a
    // section of its own. The card keeps `journal_card_duplicates` below; this is
    // the nav row, which is a different place and so a different slot. Derived by
    // `sectionSlotId` from the section slug `duplicate-entries` (hyphen -> underscore).
    id: "journal_section_duplicate_entries",
    label: "Duplicate entries",
    group: "Journal sections",
    where: "Journal → the menu beside the module name → the Data Management column → Duplicate entries, and its tab once open; also its row in the navigation tree on other modules.",
    // `copy` — two offset sheets. The concept is registered under that name in
    // TREE_ICON_NAMES, not "duplicate", which is what this said and which
    // `TreeIcon` renders as nothing at all.
    defaultConcept: "copy",
    wired: true,
    namespace: "tree",
  },
  {
    id: "journal_section_review_data",
    label: "Review Data",
    group: "Journal sections",
    where: "Journal → the menu beside the module name → the Data Management column → Review Data, and its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "clipboard",
    wired: true,
    namespace: "tree",
  },
  {
    // The Recycle Bin became a section of its own because the recycle card was only
    // reachable through CSV Import → Correct — a path whose name says nothing about
    // deleted entries. The card keeps its own `journal_card_recycled_entries` slot;
    // this one is the nav row, which is a different place and so a different slot.
    id: "journal_section_recycle_bin",
    label: "Recycle Bin",
    group: "Journal sections",
    where: "Journal → the menu beside the module name → the Data Management column → Recycle Bin, and its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "trash",
    wired: true,
    namespace: "tree",
  },
  {
    // The id stays `journal_section_log` even though Log is no longer a section —
    // it is the second tab of Entries now. Slot ids are persisted in
    // `ico_slot_overrides.slot_id`, so renaming one orphans any icon already
    // uploaded against it; the label and `where` move with the slot, only the id
    // is frozen. Same treatment as `homescreen_card_clock` above.
    //
    // It stays `wired: true` because the tab strip really does render it (see
    // journal-entries-view.tsx): a slot marked unwired advertises "uploads won't
    // show yet" in the admin list, which would be untrue here, and
    // slots.test.ts asserts there are none.
    id: "journal_section_log",
    label: "Log tab",
    group: "Journal sections",
    where: "Journal → Entries → the Log tab label, left of the word.",
    defaultConcept: "clipboard",
    wired: true,
    namespace: "tree",
  },
  {
    // Not in JOURNAL_SECTION_ICONS — the shell synthesises this accordion heading to wrap
    // CSV Import and Calendar Import, so it needs a slot of its own. Data Management keeps
    // its own `journal_section_import` slot as the CSV child's icon, because that id is
    // already persisted against uploads and renaming it would orphan them.
    id: "journal_section_import_group",
    label: "Data Management (group)",
    group: "Journal sections",
    where: "Journal → the menu beside the module name → the Data Management column heading; also the group header in the navigation tree on other modules.",
    defaultConcept: "upload",
    wired: true,
    namespace: "tree",
  },
  {
    // Not in JOURNAL_SECTION_ICONS — the shell synthesises this accordion heading to wrap
    // Preferences and Templates, so it needs a slot of its own.
    id: "journal_section_configuration_group",
    label: "Configuration (group)",
    group: "Journal sections",
    where: "Journal → the menu beside the module name → the Configuration column heading; also the group header in the navigation tree on other modules.",
    defaultConcept: "gear",
    wired: true,
    namespace: "tree",
  },
  {
    // Migration 0131. Marks the *place* an encrypted entry occupies, which is
    // why it is a slot rather than a bare glyph: the badge says "this entry is
    // sealed" wherever the entry appears.
    id: "journal_entry_encrypted",
    label: "Encrypted entry",
    group: "Journal sections",
    // Deliberately does not claim the calendar: `calendarEntryLabel` returns the
    // placeholder text, but the calendar grid renders no per-entry icon, so
    // naming it here would send someone looking for a badge that isn't drawn.
    where: "Journal → the lock badge on an encrypted entry, in the Entries list's Title cell and the entry viewer's header.",
    defaultConcept: "lock",
    wired: true,
    namespace: "tree",
  },
  {
    id: "journal_encrypt_action",
    label: "Encrypt entry",
    group: "Journal sections",
    where: "Journal → entry viewer → the Encrypt button in the footer toolbar.",
    defaultConcept: "lock",
    wired: true,
    namespace: "tree",
  },
  {
    id: "journal_clone_action",
    label: "Clone entry",
    group: "Journal sections",
    where: "Journal → entry viewer → the Clone button in the footer toolbar.",
    defaultConcept: "copy",
    wired: true,
    namespace: "tree",
  },
  // The two buttons that open the Expense module's day window from inside the
  // Journal. Places, not row actions: each one goes somewhere — another module's
  // reading of the same date — which is why they take slots where the Delete and
  // Print buttons beside them do not.
  //
  // Two slots rather than one shared "expenses" slot, although both draw the same
  // glyph and open the same dialog. A slot is a *position*, not a concept: these
  // sit on different screens, and collapsing them would mean an admin could not
  // mark the calendar's button without also marking the viewer's.
  //
  // Both label the same way on purpose — it is the `where` that tells the two rows
  // apart in the admin list, exactly as the Journal section slots do.
  {
    id: "journal_entry_expenses",
    label: "Expenses on this date",
    group: "Journal sections",
    where: "Journal → entry viewer → the $ button beside the entry's date.",
    defaultConcept: "money",
    wired: true,
    namespace: "tree",
  },
  {
    id: "journal_calendar_day_expenses",
    label: "Expenses on this date",
    group: "Journal sections",
    where: "Journal → Calendar → the open day's panel header → the $ button.",
    defaultConcept: "money",
    wired: true,
    namespace: "tree",
  },
  {
    id: "journal_entry_person_ages",
    label: "Person info on this date",
    group: "Journal sections",
    where: "Journal → entry viewer → the face button beside the $ button.",
    defaultConcept: "face",
    wired: true,
    namespace: "tree",
  },
  // --- Journal reports (migration 0132) -----------------------------------
  //
  // A group of their own rather than more "Journal cards" entries: these mark
  // the Report section's own screens, not the Home dashboard's cards.
  //
  // Deliberately NOT slotted: the delete and duplicate row actions, and the
  // Print button. Those are row actions and controls rather than places, which
  // coding-guide.md keeps as bare glyphs.
  {
    id: "journal_report_list",
    label: "Reports list",
    group: "Journal reports",
    where: "Journal → Report → the list-of-reports card header.",
    defaultConcept: "chart",
    wired: true,
    namespace: "tree",
  },
  {
    id: "journal_report_run",
    label: "Run report",
    group: "Journal reports",
    where: "Journal → Report → the Run action on each report row.",
    defaultConcept: "window",
    wired: true,
    namespace: "tree",
  },
  {
    id: "journal_report_edit",
    label: "Edit report",
    group: "Journal reports",
    where: "Journal → Report → the Edit action on each report row.",
    defaultConcept: "sliders",
    wired: true,
    namespace: "tree",
  },
  {
    id: "journal_report_field",
    label: "Insert field",
    group: "Journal reports",
    where: "Journal → Report → editor → the insert-field picker button.",
    defaultConcept: "shapes",
    wired: true,
    namespace: "tree",
  },
  {
    id: "journal_card_statistics",
    label: "Statistics card",
    group: "Journal cards",
    where: "Journal → Home screen → the Statistics card header.",
    defaultConcept: "chart",
    wired: true,
    namespace: "tree",
  },
  {
    id: "journal_card_interesting_stats",
    label: "Interesting Journal Stats card",
    group: "Journal cards",
    where: "Journal → Home screen → the Interesting Journal Stats card header.",
    // The card that took over Top Tags & Categories, Count by Years and Top Words.
    // None of those three had a header slot of its own, so this is new rather than
    // re-pointed; the two taxonomy slots below move inside it unchanged.
    defaultConcept: "chart",
    wired: true,
    namespace: "tree",
  },
  {
    id: "journal_stat_total_entries",
    label: "Total Entries tile",
    group: "Journal cards",
    where: "Journal → Home screen → Statistics card → the Total Entries tile.",
    defaultConcept: "list",
    wired: true,
    namespace: "tree",
  },
  {
    id: "journal_stat_locked_entries",
    label: "Total Locked Entries tile",
    group: "Journal cards",
    where: "Journal → Home screen → Statistics card → the Total Locked Entries tile.",
    defaultConcept: "lock",
    wired: true,
    namespace: "tree",
  },
  {
    id: "journal_stat_log_entries",
    label: "Total Log Entries tile",
    group: "Journal cards",
    where: "Journal → Home screen → Statistics card → the Total Log Entries tile.",
    defaultConcept: "list",
    wired: true,
    namespace: "tree",
  },
  {
    id: "journal_stat_recycled_entries",
    label: "Total Recycled Entries tile",
    group: "Journal cards",
    where: "Journal → Home screen → Statistics card → the Total Recycled Entries tile.",
    defaultConcept: "trash",
    wired: true,
    namespace: "tree",
  },
  {
    id: "journal_heading_top_tags",
    label: "Top Tags heading",
    group: "Journal cards",
    where:
      "Journal → Home screen → Interesting Journal Stats card → Top Tags & Categories tab, the Top Tags tab.",
    defaultConcept: "chart",
    wired: true,
    namespace: "tree",
  },
  {
    id: "journal_heading_top_categories",
    label: "Top Categories heading",
    group: "Journal cards",
    where:
      "Journal → Home screen → Interesting Journal Stats card → Top Tags & Categories tab, the Top Categories tab.",
    defaultConcept: "shapes",
    wired: true,
    namespace: "tree",
  },
  {
    id: "journal_card_pinned_entries",
    label: "Pinned tab",
    group: "Journal cards",
    // Demoted from a card header to a tab label when Pinned Entries and Recently
    // Edited became one card — the same move `journal_heading_top_tags` made when the
    // two taxonomy cards merged, and for the same reason: the id is persisted in
    // `ico_slot_overrides`, so it is re-pointed at the heading that replaced the card
    // rather than retired, and an existing upload keeps working where the reader
    // expects it. Still wired, just to a tab instead of a card.
    where: "Journal → Home screen → the Pinned & Recently Edited card, the Pinned tab.",
    // The pushpin on the entry forms is deliberately NOT slotted: that one is a toggle
    // button carrying a state, which is what `ALWAYS_CLASSIC` is for.
    defaultConcept: "pushpin",
    wired: true,
    namespace: "tree",
  },
  {
    id: "journal_card_recently_edited_entries",
    label: "Recently Edited tab",
    group: "Journal cards",
    where:
      "Journal → Home screen → the Pinned & Recently Edited card, the Recently Edited tab.",
    defaultConcept: "pencil",
    wired: true,
    namespace: "tree",
  },
  {
    id: "journal_card_pinned_and_recently_edited",
    label: "Pinned & Recently Edited card",
    group: "Journal cards",
    where: "Journal → Home screen → the Pinned & Recently Edited card header.",
    // The card header, distinct from the two tab slots above it: this marks the *place*
    // on the home screen, they mark the two lists within it. Keeps the pushpin the
    // Pinned Entries card header used, so a reader who never customised it sees no
    // change on the card itself.
    defaultConcept: "pushpin",
    wired: true,
    namespace: "tree",
  },
  {
    id: "journal_card_recent_entries",
    label: "Recent Entries card",
    group: "Journal cards",
    where: "Journal → Home screen → the recent-entries card header.",
    defaultConcept: "list",
    wired: true,
    namespace: "tree",
  },
  {
    id: "journal_card_duplicates",
    label: "Duplicates card",
    group: "Journal cards",
    where: "Journal → Data Management → Duplicate entries → the Duplicates card header.",
    defaultConcept: "list",
    wired: true,
    namespace: "tree",
  },
  {
    id: "journal_card_recycled_entries",
    label: "Recycled Entries card",
    group: "Journal cards",
    where: "Journal → Data Management → Recycle Bin → the Recycled Entries card header.",
    defaultConcept: "trash",
    wired: true,
    namespace: "tree",
  },
  {
    id: "journal_card_same_date_entries",
    label: "Same-date Entries card",
    group: "Journal cards",
    where:
      "Journal → Review Data → the “Review multiple entries on same date” card header.",
    // A wall calendar: the card is about a date carrying more than one entry.
    // Distinct from the Duplicates card's `list` next door, which is about a
    // repeated title rather than a shared day.
    defaultConcept: "calendar",
    wired: true,
    namespace: "tree",
  },
  {
    id: "journal_card_entry_filters",
    label: "Filters card",
    group: "Journal cards",
    where: "Journal → Entries → the filters card header, above the entry list.",
    defaultConcept: "sliders",
    wired: true,
    namespace: "tree",
  },
  {
    id: "journal_card_entry_photos",
    label: "Photos card",
    group: "Journal cards",
    where: "Journal → open a single entry → the Photos card header.",
    defaultConcept: "photo",
    wired: true,
    namespace: "tree",
  },
  {
    // The two field groups in the one entry form. Both editors (New Entry and an
    // existing entry) render the same component, so one slot each covers both —
    // which is why `where` names them together rather than claiming one screen.
    id: "journal_group_date_time",
    label: "Date/Time group",
    group: "Journal cards",
    where: "Journal → New Entry, or an entry's editor → the Date/Time group box header.",
    // A wall calendar: the group is about *when* the entry happened. The time
    // field shares the box, and a clock glyph would under-describe the date half.
    defaultConcept: "calendar",
    wired: true,
    namespace: "tree",
  },
  {
    id: "journal_group_categories_tags",
    label: "Categories & Tags group",
    group: "Journal cards",
    where: "Journal → New Entry, or an entry's editor → the Categories & Tags group box header.",
    // `shapes` is what journal_section_metadata already uses for the Categories &
    // Tags screen, so the group and the screen that curates it read as one
    // subject — an override on either is a deliberate choice, not a surprise.
    defaultConcept: "shapes",
    wired: true,
    namespace: "tree",
  },
  // The phone entry form's Details chips (journal-entry-editor-compact.tsx). Date/Time
  // and Categories & Tags reuse the two group slots above; these are the groups the
  // desktop form shows as tabs and fieldsets rather than as slotted group boxes.
  {
    id: "journal_group_location",
    label: "Location group",
    group: "Journal cards",
    where: "Journal → New Entry or Edit (phone) → Details → Location chip, and its sheet heading.",
    // A single map pin, not the folded `map`: the chip is about where *this* entry
    // happened, which is one place.
    defaultConcept: "pin",
    wired: true,
    namespace: "tree",
  },
  {
    id: "journal_group_weather",
    label: "Weather group",
    group: "Journal cards",
    where: "Journal → New Entry or Edit (phone) → Details → Weather chip.",
    defaultConcept: "cloud",
    wired: true,
    namespace: "tree",
  },
  {
    id: "journal_group_people",
    label: "People group",
    group: "Journal cards",
    where: "Journal → New Entry or Edit (phone) → Details → People chip, and its sheet heading.",
    defaultConcept: "users",
    wired: true,
    namespace: "tree",
  },
  {
    id: "journal_group_clips",
    label: "Clips group",
    group: "Journal cards",
    where: "Journal → Edit entry (phone) → Details → Clips chip, and its sheet heading.",
    defaultConcept: "clip",
    wired: true,
    namespace: "tree",
  },
  {
    id: "journal_group_entry_details",
    label: "Entry details group",
    group: "Journal cards",
    where: "Journal → Edit entry (phone) → Details → Entry details chip, and its sheet heading.",
    defaultConcept: "info",
    wired: true,
    namespace: "tree",
  },

  /* ---------------------------------------------------------------------------------
     CSV Analysis — nav sections.
  --------------------------------------------------------------------------------- */
  {
    id: "csv_section_main",
    label: "Dashboard",
    group: "CSV Analysis sections",
    where: "CSV Data Analysis's Dashboard (home screen): its row in the navigation tree on other modules. On the module's own screen it is the pinned tab, which wears the module's icon instead.",
    defaultConcept: "grid",
    wired: true,
    namespace: "tree",
  },
  {
    id: "csv_section_views",
    label: "Custom Views",
    group: "CSV Analysis sections",
    where: "CSV Data Analysis → the menu beside the module name → Custom Views. Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "sliders",
    wired: true,
    namespace: "tree",
  },
  {
    id: "csv_section_import",
    label: "Import Files",
    group: "CSV Analysis sections",
    where: "CSV Data Analysis → the menu beside the module name → Import Files. Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "upload",
    wired: true,
    namespace: "tree",
  },
  {
    id: "csv_section_compare",
    label: "Compare Sources",
    group: "CSV Analysis sections",
    where: "CSV Data Analysis → the menu beside the module name → Compare. Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "chart",
    wired: true,
    namespace: "tree",
  },
  {
    id: "csv_section_configuration",
    label: "Configuration",
    group: "CSV Analysis sections",
    where: "CSV Data Analysis → the menu beside the module name → Configuration. Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "gear",
    wired: true,
    namespace: "tree",
  },

  /* ---------------------------------------------------------------------------------
     Games — nav sections.
  --------------------------------------------------------------------------------- */
  {
    id: "games_section_main",
    label: "Arcade",
    group: "Games sections",
    where: "Games & Puzzles' Arcade (home screen): its row in the navigation tree on other modules. On the module's own screen it is the pinned tab, which wears the module's icon instead.",
    defaultConcept: "grid",
    wired: true,
    namespace: "tree",
  },
  {
    id: "games_section_scores",
    label: "Scores",
    group: "Games sections",
    where: "Games & Puzzles → the menu beside the module name → Scores. Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "chart",
    wired: true,
    namespace: "tree",
  },
  {
    id: "games_section_configuration",
    label: "Configuration",
    group: "Games sections",
    where: "Games & Puzzles → the menu beside the module name → Configuration. Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "gear",
    wired: true,
    namespace: "tree",
  },

  /* ---------------------------------------------------------------------------------
     Picture Gallery — nav sections.
  --------------------------------------------------------------------------------- */
  {
    id: "gallery_section_main",
    label: "Home screen",
    group: "Picture Gallery sections",
    where: "My Picture Gallery's Home screen: its row in the navigation tree on other modules. On the module's own screen it is the pinned tab, which wears the module's icon instead.",
    defaultConcept: "photo",
    wired: true,
    namespace: "tree",
  },
  {
    id: "gallery_section_favorites",
    label: "Favorite photos",
    group: "Picture Gallery sections",
    where: "My Picture Gallery → the menu beside the module name → Favorite photos. Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "heart-filled",
    wired: true,
    namespace: "tree",
  },
  {
    id: "gallery_section_albums",
    label: "Albums",
    group: "Picture Gallery sections",
    where: "My Picture Gallery → the menu beside the module name → Albums. Its tab once open; also its row in the navigation tree on other modules.",
    // `album`, a glyph drawn for this section — a bound book with a picture on its
    // cover. Not `photo-folder`, which means "where on disk these are"; an album is
    // the opposite idea, pictures gathered by hand from any number of folders.
    defaultConcept: "album",
    wired: true,
    namespace: "tree",
  },
  {
    // Derived by `sectionSlotId` from the section slug `magic-list` (hyphen ->
    // underscore). The slug and this id are locked together: renaming either without
    // the other silently stops matching and orphans any uploaded override.
    id: "gallery_section_magic_list",
    label: "Magic List",
    group: "Picture Gallery sections",
    where: "My Picture Gallery → the menu beside the module name → Magic List. Its tab once open; also its row in the navigation tree on other modules.",
    // `magic`, the same magician's hat as Music Magic. Both sections mean "conjure me
    // a set from some criteria", and sharing the concept is what makes them read as
    // the same idea in two modules.
    defaultConcept: "magic",
    wired: true,
    namespace: "tree",
  },
  {
    // Derived by `sectionSlotId` from the section slug `picture-browser`. Locked to the
    // slug like magic_list above.
    id: "gallery_section_picture_browser",
    label: "Picture Browser",
    group: "Picture Gallery sections",
    where: "My Picture Gallery → the menu beside the module name → Picture Browser. Its tab once open; also its row in the navigation tree on other modules.",
    // `photo-folder` -- the archive's folder structure, which is what this section
    // walks. The opposite of Albums' `album` (pictures gathered by hand).
    defaultConcept: "photo-folder",
    wired: true,
    namespace: "tree",
  },
  {
    // Derived by `sectionSlotId` from the section slug `exhibitions`. Locked to the slug.
    id: "gallery_section_exhibitions",
    label: "Exhibitions",
    group: "Picture Gallery sections",
    where: "My Picture Gallery → the menu beside the module name → Exhibitions. Its tab once open; also its row in the navigation tree on other modules.",
    // `window`, a framed opening: the nearest glyph to a room you walk into, until a
    // gallery glyph is drawn.
    defaultConcept: "window",
    wired: true,
    namespace: "tree",
  },
  {
    // Derived by `sectionSlotId` from the section slug `configuration`. Locked to the slug.
    id: "gallery_section_configuration",
    label: "Configuration",
    group: "Picture Gallery sections",
    where: "My Picture Gallery → the menu beside the module name → Configuration. Its tab once open; also its row in the navigation tree on other modules.",
    // `gear`, the same glyph Clips' Configuration wears.
    defaultConcept: "gear",
    wired: true,
    namespace: "tree",
  },

  /* ---------------------------------------------------------------------------------
     Tools — nav sections.
  --------------------------------------------------------------------------------- */
  {
    id: "tools_section_main",
    label: "Dashboard",
    group: "Tools sections",
    where: "Tools' Dashboard (home screen): its row in the navigation tree on other modules. On the module's own screen it is the pinned tab, which wears the module's icon instead.",
    defaultConcept: "grid",
    wired: true,
    namespace: "tree",
  },
  {
    // Derived by `sectionSlotId` from the section slug `todo`. The slug and this id are
    // locked together: renaming either without the other silently stops matching and
    // orphans any uploaded override.
    id: "tools_section_todo",
    label: "TODO Lists",
    group: "Tools sections",
    where: "Tools → the menu beside the module name → TODO Lists. Its tab once open; also its row in the navigation tree on other modules.",
    // `clipboard` — a checklist on a board. Deliberately not `list`, which is the home
    // screen's one-column layout button and reads as "rows of something" rather than
    // "things to tick off".
    defaultConcept: "clipboard",
    wired: true,
    namespace: "tree",
  },
  {
    // Derived by `sectionSlotId` from the section slug `sqlite-browser` (hyphen ->
    // underscore). The slug and this id are locked together: renaming either without
    // the other silently stops matching and orphans any uploaded override.
    id: "tools_section_sqlite_browser",
    label: "SQLite File Browser",
    group: "Tools sections",
    where: "Tools → the menu beside the module name → SQLite File Browser. Its tab once open; also its row in the navigation tree on other modules.",
    // `database`, already a TREE_ICONS concept — the same glyph the admin SQL
    // Explorer's nav entry uses, which is the point: both screens mean "look
    // inside a database file", and sharing the concept makes them read alike.
    defaultConcept: "database",
    wired: true,
    namespace: "tree",
  },
  {
    // Derived by `sectionSlotId` from the section slug `csv-browser` (hyphen ->
    // underscore). The slug and this id are locked together: renaming either without
    // the other silently stops matching and orphans any uploaded override.
    id: "tools_section_csv_browser",
    label: "CSV File Browser",
    group: "Tools sections",
    where: "Tools → the menu beside the module name → CSV File Browser. Its tab once open; also its row in the navigation tree on other modules.",
    // `csv-file`, a concept added with this section: a page with a small table ruled
    // into it. Deliberately not `database` — that is the SQLite browser's, and the two
    // sit adjacent in the same panel, where one glyph for both would make them
    // indistinguishable. Not `list` either, which says "rows of something" and loses
    // the part that matters here, that it is a *file* you brought in.
    defaultConcept: "csv-file",
    wired: true,
    namespace: "tree",
  },
  {
    // Derived by `sectionSlotId` from the section slug `camera-roll-sorter`. The slug
    // and this id are locked together: renaming either without the other silently
    // stops matching and orphans any uploaded override.
    id: "tools_section_camera_roll_sorter",
    label: "Camera Roll Sorter",
    group: "Tools sections",
    where: "Tools → the menu beside the module name → Camera Roll Sorter, and its Dashboard card. Its tab once open; also its row in the navigation tree on other modules.",
    // `photo-stack`, an existing concept: a pile of pictures is what a camera roll is.
    // Not `photo-folder` — the tool takes folders in and out, but what it works on is
    // the photographs.
    defaultConcept: "photo-stack",
    wired: true,
    namespace: "tree",
  },
  {
    // Derived by `sectionSlotId` from the section slug `file-center`. Locked together
    // like the rest: renaming either silently orphans any uploaded override.
    id: "tools_section_file_center",
    label: "File Center",
    group: "Tools sections",
    where: "Tools → the menu beside the module name → File Center, and its Dashboard card. Its tab once open; also its row in the navigation tree on other modules.",
    // `folder`, a concept added with this section (proposed in the plan Min approved,
    // 2026-12-15).
    // Not `photo-folder`, which means "a folder of photos"; File Center holds anything.
    defaultConcept: "folder",
    wired: true,
    namespace: "tree",
  },
  {
    // Derived by `sectionSlotId` from the section slug `video-library-prep` (plan Min
    // approved, 2026-12-22). Locked together like the rest: renaming either silently
    // orphans any uploaded override.
    id: "tools_section_video_library_prep",
    label: "Video Library Preparation",
    group: "Tools sections",
    where: "Tools → the menu beside the module name → Video Library Preparation, and its Dashboard card. Its tab once open; also its row in the navigation tree on other modules.",
    // `player`, an existing concept: there is no video glyph, and a play button reads
    // as "videos".
    defaultConcept: "player",
    wired: true,
    namespace: "tree",
  },

  /* ---------------------------------------------------------------------------------
     Household — nav sections.

     Five entries for three destinations, because two of the rows are GROUP HEADINGS:
     the module's two halves (Recipes, HSA Tracker) are `children` nodes in the tree,
     and `SectionPanel` derives a slot id from every node it draws, heading or not.

     Each heading's id therefore carries a `_group` suffix to keep it clear of the
     child section that owns the bare slug — `household_section_recipes_group` (the
     heading) vs `household_section_recipes` (the screen). Journal's `locations-group`
     records the same collision, which is where the convention comes from.
  --------------------------------------------------------------------------------- */
  {
    id: "household_section_main",
    label: "Home screen",
    group: "Household sections",
    where: "Household's Home screen: its row in the navigation tree on other modules. On the module's own screen it is the pinned tab, which wears the module's icon instead.",
    defaultConcept: "grid",
    wired: true,
    namespace: "tree",
  },
  {
    id: "household_section_recipes_group",
    label: "Recipes",
    group: "Household sections",
    where: "Household → the menu beside the module name → the Recipes column heading; also the group header in the navigation tree on other modules.",
    // `recipe`, a concept added with this module: a chef's hat. Deliberately not
    // `note` (a page of text — which is what a recipe's *content* is, not what the
    // section *is*) and not `list`, which the child row below already uses.
    defaultConcept: "recipe",
    wired: true,
    namespace: "tree",
  },
  {
    id: "household_section_recipes",
    label: "Recipes",
    group: "Household sections",
    where: "Household → the menu beside the module name → Recipes → Recipes. Its tab once open; also its row in the navigation tree on other modules.",
    // `list` rather than another `recipe`: this row is the recipe *list*, and it sits
    // directly under the heading that already wears the hat. Two identical glyphs one
    // above the other would make the nesting harder to read, not easier.
    defaultConcept: "list",
    wired: true,
    namespace: "tree",
  },
  {
    // Registered late: this section shipped with the module but was missed here, and
    // `slots.test.ts`'s household list omitted it too, so nothing caught the gap
    // until `menu-item-source.test.ts` resolved every derived id against the
    // registry. Its icon has been drawn from the bare `upload` concept all along —
    // registering the slot changes nothing on screen and makes the position
    // replaceable like its siblings.
    id: "household_section_recipes_import",
    label: "Import recipes",
    group: "Household sections",
    where: "Household → the menu beside the module name → Recipes → Import recipes. Its tab once open; also its row in the navigation tree on other modules.",
    // `upload`, matching HOUSEHOLD_SECTION_ICONS — a slot's default must render what
    // the position rendered before it was slotted, or registering it is a visible
    // change rather than an invisible one.
    defaultConcept: "upload",
    wired: true,
    namespace: "tree",
  },
  {
    id: "household_section_hsa_group",
    label: "HSA Tracker",
    group: "Household sections",
    where: "Household → the menu beside the module name → the HSA Tracker column heading; also the group header in the navigation tree on other modules.",
    // `receipt`, one of this module's two new concepts. NOT `wallet`, which was the
    // first choice and is wrong: `wallet` is a MODULE icon concept (Expense's), and
    // these slots resolve against `TREE_ICON_NAMES`, which has no such key. A slot
    // naming a concept its namespace lacks renders nothing at all — the section
    // would show a blank column. `slots.test.ts` catches exactly this.
    defaultConcept: "receipt",
    wired: true,
    namespace: "tree",
  },
  {
    id: "household_section_hsa",
    label: "Receipts",
    group: "Household sections",
    where: "Household → the menu beside the module name → HSA Tracker → Receipts. Its tab once open; also its row in the navigation tree on other modules.",
    // `clipboard` rather than a second `receipt`: the heading above now wears the
    // till slip, and a row repeating its parent's glyph makes the nesting harder to
    // read. Same reasoning as Recipes' `list` under the chef's hat.
    defaultConcept: "clipboard",
    wired: true,
    namespace: "tree",
  },
  {
    // Home Products (migration 0211): its heading and three rows. Ids confirmed by Min,
    // 2026-12-19. Same `_group` suffix as the two headings above.
    id: "household_section_products_group",
    label: "Home Products",
    group: "Household sections",
    where: "Household → the menu beside the module name → the Home Products column heading; also the group header in the navigation tree on other modules.",
    // `box`, a concept added with this group: a cardboard box, "a thing that was bought".
    defaultConcept: "box",
    wired: true,
    namespace: "tree",
  },
  {
    id: "household_section_products",
    label: "Products",
    group: "Household sections",
    where: "Household → the menu beside the module name → Home Products → Products. Its tab once open; also its row in the navigation tree on other modules.",
    // `list`, as Recipes' own list row is under its heading.
    defaultConcept: "list",
    wired: true,
    namespace: "tree",
  },
  {
    id: "household_section_products_import",
    label: "Import products",
    group: "Household sections",
    where: "Household → the menu beside the module name → Home Products → Import products. Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "upload",
    wired: true,
    namespace: "tree",
  },
  {
    id: "household_section_products_metadata",
    label: "Types, Brands, Vendors & Tags",
    group: "Household sections",
    where: "Household → the menu beside the module name → Home Products → Types, Brands, Vendors & Tags. Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "sliders",
    wired: true,
    namespace: "tree",
  },
  {
    // Replaced `household_section_hsa_cards`, which never shipped: Cards moved onto
    // this screen before any icon was uploaded for it, so retiring that id orphaned
    // nothing.
    id: "household_section_configuration",
    label: "Configuration",
    group: "Household sections",
    where: "Household → the menu beside the module name → Configuration (admins only). Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "gear",
    wired: true,
    namespace: "tree",
  },

  /* ---------------------------------------------------------------------------------
     Clips — the module's four sections, plus the badge the Journal draws.

     The badge is the only slot here that does NOT live in this module's own nav: it
     renders on a journal entry to say "there is a clip attached". It is registered
     under Clips rather than Journal because Clips owns the concept — the Journal
     screen only draws what the presentation layer composed for it, and a reader
     replacing the glyph is replacing the *clip* mark, wherever it appears.
  --------------------------------------------------------------------------------- */
  {
    id: "clips_section_main",
    label: "Clips home",
    group: "Clips sections",
    // The module's one working screen since it absorbed All Clips: both tabs, the
    // filter box and the editor live behind this row.
    where: "Clips' Home screen: its row in the navigation tree on other modules. On the module's own screen it is the pinned tab, which wears the module's icon instead.",
    defaultConcept: "grid",
    wired: true,
    namespace: "tree",
  },
  {
    id: "clips_section_metadata",
    label: "Categories & Tags",
    group: "Clips sections",
    where: "Clips → the menu beside the module name → Categories & Tags. Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "list",
    wired: true,
    namespace: "tree",
  },
  {
    id: "clips_section_recycled",
    label: "Recycled Clips",
    group: "Clips sections",
    where: "Clips → the menu beside the module name → Recycled Clips. Its tab once open; also its row in the navigation tree on other modules.",
    // The bin, which is what the screen is. Migration 0161 — deleting a clip
    // moves it here rather than destroying it.
    defaultConcept: "trash",
    wired: true,
    namespace: "tree",
  },
  {
    id: "clips_section_configuration",
    label: "Configuration",
    group: "Clips sections",
    where: "Clips → the menu beside the module name → Configuration. Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "gear",
    wired: true,
    namespace: "tree",
  },
  /* ---------------------------------------------------------------------------------
     Code Library (migrations 0178, 0179). One section for now — the home screen *is*
     the module, as it is in Clips. The id namespace is `code_library`, with an
     underscore, because `sectionSlotId` replaces hyphens in the section id but not in
     the namespace: passing the `code-library` slug would mint
     `code-library_section_main`. `CODE_LIBRARY_ICON_NAMESPACE` is the single place
     that is declared, and the shell passes it to `TwoTierShell`.
  --------------------------------------------------------------------------------- */
  {
    id: "code_library_section_main",
    label: "Code Library home",
    group: "Code Library sections",
    where: "Code Library's Home screen: its row in the navigation tree on other modules. On the module's own screen it is the pinned tab, which wears the module's icon instead.",
    // `grid`, matching the Clips home row: a list of cards is what both screens
    // are. There is no `code` concept in TREE_ICON_NAMES, and adding one means
    // drawing it for the classic set and naming it in all twelve candidate maps in
    // scripts/gen-icon-glyphs.mjs, where a missing concept is fatal by design.
    defaultConcept: "grid",
    wired: true,
    namespace: "tree",
  },
  {
    id: "code_library_section_metadata",
    label: "Categories & Tags",
    group: "Code Library sections",
    where: "Code Library → the menu beside the module name → Categories & Tags. Its tab once open; also its row in the navigation tree on other modules.",
    // `list`, matching the Clips row of the same name: both screens are two
    // managed vocabularies side by side.
    defaultConcept: "list",
    wired: true,
    namespace: "tree",
  },
  {
    id: "code_library_section_recycled",
    label: "Recycled Snippets",
    group: "Code Library sections",
    where: "Code Library → the menu beside the module name → Recycled Snippets. Its tab once open; also its row in the navigation tree on other modules.",
    // The bin, which is what the screen is — migration 0183. Deleting a snippet
    // moves it here rather than destroying it.
    defaultConcept: "trash",
    wired: true,
    namespace: "tree",
  },
  /* ---------------------------------------------------------------------------------
     Video Library (migrations 0193, 0194). The namespace is `video_library`, for the
     reason Code Library's is `code_library`: `VIDEO_LIBRARY_ICON_NAMESPACE` declares it
     once and the shell passes it. The `new` and `edit` routes get no slot — they are
     where the editor opens, not places in the nav.
  --------------------------------------------------------------------------------- */
  /* The three group headings (Min, 2026-12-05): labels over their sections, slotted
     because `SectionPanel` derives a slot for a heading node exactly as for a row. */
  {
    id: "video_library_section_watch_group",
    label: "Watch",
    group: "Video Library sections",
    where: "Video Library → the menu beside the module name → the Watch column heading.",
    defaultConcept: "player",
    wired: true,
    namespace: "tree",
  },
  {
    // Retired 2026-12-17: the File group was removed and Intake moved under Manage.
    // Kept so an uploaded icon isn't orphaned — slot ids are permanent.
    id: "video_library_section_file_group",
    label: "File (retired)",
    group: "Video Library sections",
    where: "No longer drawn — was the File group heading in the Video Library section panel.",
    defaultConcept: "photo-folder",
    wired: true,
    namespace: "tree",
  },
  {
    id: "video_library_section_manage_group",
    label: "Manage",
    group: "Video Library sections",
    where: "Video Library → the menu beside the module name → the Manage column heading.",
    defaultConcept: "sliders",
    wired: true,
    namespace: "tree",
  },
  {
    id: "video_library_section_favorites",
    label: "Favorites",
    group: "Video Library sections",
    where: "Video Library → the menu beside the module name → Favorites (the household's favourite videos). Its tab once open; also its row in the navigation tree on other modules.",
    // The mark Picture Gallery's Favorites row draws.
    defaultConcept: "heart-filled",
    wired: true,
    namespace: "tree",
  },
  {
    id: "video_library_section_albums",
    label: "Albums",
    group: "Video Library sections",
    where: "Video Library → the menu beside the module name → Albums (named, ordered sets of videos). Its tab once open; also its row in the navigation tree on other modules.",
    // The mark Picture Gallery's Albums row draws.
    defaultConcept: "album",
    wired: true,
    namespace: "tree",
  },
  {
    id: "video_library_section_bookmarks",
    label: "Bookmarks",
    group: "Video Library sections",
    where: "Video Library → the menu beside the module name → Bookmarks (every bookmark, grouped by category or tag). Its tab once open; also its row in the navigation tree on other modules.",
    // TreeIcon has no bookmark glyph; a pin marks a place, which is what a bookmark is.
    defaultConcept: "pin",
    wired: true,
    namespace: "tree",
  },
  {
    id: "video_library_section_performers",
    label: "Performers",
    group: "Video Library sections",
    where: "Video Library → the menu beside the module name → Performers (headshot row, then a performer's videos as a cover flow). Its tab once open; also its row in the navigation tree on other modules.",
    // A star: the people the videos are about.
    defaultConcept: "star",
    wired: true,
    namespace: "tree",
  },
  {
    id: "video_library_section_library_view",
    label: "Library View",
    group: "Video Library sections",
    where: "Video Library → the menu beside the module name → Library View (a 3D walk through Performers, Category and Video ID rooms). Its tab once open; also its row in the navigation tree on other modules.",
    // A window, as Picture Gallery's Exhibitions row: a building to look into and walk through.
    defaultConcept: "window",
    wired: true,
    namespace: "tree",
  },
  {
    id: "video_library_section_main",
    label: "Home screen",
    group: "Video Library sections",
    where: "Video Library → its Home screen row in the navigation tree on other modules (every video, filter and play). Not in the module's own menu: Home is its pinned tab, which draws the module icon.",
    // `grid`, matching the Documents home row: the list is the screen.
    defaultConcept: "grid",
    wired: true,
    namespace: "tree",
  },
  {
    id: "video_library_section_entries",
    label: "Library Entries",
    group: "Video Library sections",
    where: "Video Library → the menu beside the module name → Library Entries (every video through a saved or passed-in filter). Its tab once open; also its row in the navigation tree on other modules.",
    // Not `list` (Meta Data's) or `grid` (Home's).
    defaultConcept: "newspaper",
    wired: true,
    namespace: "tree",
  },
  {
    id: "video_library_section_shorts",
    label: "Short Videos",
    group: "Video Library sections",
    where: "Video Library → the menu beside the module name → Short Videos (the Short Video category, filtered by tags and played back to back). Its tab once open; also its row in the navigation tree on other modules.",
    // A flash reads as "quick" — the clips are short.
    defaultConcept: "flash",
    wired: true,
    namespace: "tree",
  },
  {
    id: "video_library_card_entry_filters",
    label: "Filters card",
    group: "Video Library cards",
    where: "Video Library → Library Entries → the Filtering card header, above the list.",
    // The same mark Journal's Filtering card wears.
    defaultConcept: "sliders",
    wired: true,
    namespace: "tree",
  },
  {
    id: "video_library_section_intake",
    label: "Intake",
    group: "Video Library sections",
    where: "Video Library → the menu beside the module name → Intake (mp4s waiting in the intake folder). Its tab once open; also its row in the navigation tree on other modules.",
    // `upload` — files arriving to be taken in. The position drew nothing before this
    // slot existed, so any registry glyph is a free choice; this one says "incoming".
    defaultConcept: "upload",
    wired: true,
    namespace: "tree",
  },
  {
    // Derived by `sectionSlotId` from the section slug `intake-with-metadata` (Min, 2026-12-28).
    id: "video_library_section_intake_with_metadata",
    label: "Intake with metadata",
    group: "Video Library sections",
    where: "Video Library → the menu beside the module name → Intake with metadata (queue videos by ID; each is looked up and filed on the server). Its tab once open; also its row in the navigation tree on other modules.",
    // `magic` — the metadata fills itself in.
    defaultConcept: "magic",
    wired: true,
    namespace: "tree",
  },
  {
    id: "video_library_section_tree",
    label: "Video Tree",
    group: "Video Library sections",
    where: "Video Library → the menu beside the module name → Video Tree (browse by category and tag, with a player pane). Its tab once open; also its row in the navigation tree on other modules.",
    // `network`, the branching-structure mark Documents' tree row draws.
    defaultConcept: "network",
    wired: true,
    namespace: "tree",
  },
  {
    id: "video_library_section_keywords",
    label: "Keywords",
    group: "Video Library sections",
    where: "Video Library → the menu beside the module name → Keywords (words from titles and descriptions, ranked). Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "search",
    wired: true,
    namespace: "tree",
  },
  {
    id: "video_library_section_metadata",
    label: "Meta Data",
    group: "Video Library sections",
    where: "Video Library → the menu beside the module name → Meta Data (categories, tags, actors and their icons). Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "list",
    wired: true,
    namespace: "tree",
  },
  {
    id: "video_library_section_templates",
    label: "Custom View",
    group: "Video Library sections",
    where: "Video Library → the menu beside the module name → Custom View (named field sets a new video can start from). Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "copy",
    wired: true,
    namespace: "tree",
  },
  {
    id: "video_library_section_review",
    label: "Video Review",
    group: "Video Library sections",
    where: "Video Library → the menu beside the module name → Video Review (possible duplicates, missing files). Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "clipboard",
    wired: true,
    namespace: "tree",
  },
  {
    id: "video_library_section_recycled",
    label: "Recycled Videos",
    group: "Video Library sections",
    where: "Video Library → the menu beside the module name → Recycled Videos (restore, or remove for good). Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "trash",
    wired: true,
    namespace: "tree",
  },
  {
    id: "video_library_section_configuration",
    label: "Configuration",
    group: "Video Library sections",
    where: "Video Library → the menu beside the module name → Configuration (intake and library folders). Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "gear",
    wired: true,
    namespace: "tree",
  },
  {
    id: "clips_linked_badge",
    label: "Linked clip",
    group: "Clips sections",
    where: "Journal → an entry carrying one or more attached clips — the badge that opens the clip viewer.",
    // `clip` itself, the one place the paperclip reads exactly right: it marks an
    // attachment on someone else's record rather than naming a destination.
    defaultConcept: "clip",
    wired: true,
    namespace: "tree",
  },

  /* ---------------------------------------------------------------------------------
     Document Library — its seven sections.

     The `new` and `edit` routes get no slot: they are not destinations in the nav,
     they are where the editor opens. A slot marks a PLACE, and "the form I am filling
     in" is not one — the same reason a row's Edit button is not slotted.
  --------------------------------------------------------------------------------- */
  {
    id: "documents_section_main",
    label: "Documents home",
    group: "Document Library sections",
    // One working screen, as Clips settled on: the list, the filter box and the
    // links into the editor all live behind this row.
    where: "Documents → section panel → Home screen.",
    defaultConcept: "grid",
    wired: true,
    namespace: "tree",
  },
  {
    id: "documents_section_tree",
    label: "Document Tree",
    group: "Document Library sections",
    where: "Documents → the menu beside the module name → Document Tree, and its tab once open; also its row in the navigation tree on other modules.",
    // `network` is the registry's branching-structure glyph, and the position drew
    // nothing before this slot existed — so the default has to be the mark the tree
    // row already shows in the nav, not a new one. There is no `tree` concept.
    defaultConcept: "network",
    wired: true,
    namespace: "tree",
  },
  {
    id: "documents_section_keywords",
    label: "Keywords",
    group: "Document Library sections",
    where: "Documents → the menu beside the module name → Keywords, and its tab once open; also its row in the navigation tree on other modules.",
    // `search` is the registry's find-something mark, and this screen is the search
    // box turned inside out — it hands back the words instead of taking one. The
    // position drew nothing before this slot existed, so there is no earlier glyph
    // the default has to match, unlike `documents_section_tree` where there was.
    defaultConcept: "search",
    wired: true,
    namespace: "tree",
  },
  {
    id: "documents_section_metadata",
    label: "Categories & Tags",
    group: "Document Library sections",
    where: "Documents → the menu beside the module name → Categories & Tags, and its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "list",
    wired: true,
    namespace: "tree",
  },
  {
    id: "documents_section_templates",
    label: "Prefill Templates",
    group: "Document Library sections",
    where: "Documents → the menu beside the module name → Prefill Templates, and its tab once open; also its row in the navigation tree on other modules.",
    // `copy` is the registry's take-a-copy-of-this mark, which is what a prefill
    // template is. The position drew nothing before this slot existed (the section is
    // new in migration 0169), so there is no earlier glyph the default has to match —
    // unlike `documents_section_tree`, where it did.
    defaultConcept: "copy",
    wired: true,
    namespace: "tree",
  },
  {
    id: "documents_section_review",
    label: "Document Review",
    group: "Document Library sections",
    where: "Documents → the menu beside the module name → Document Review, and its tab once open; also its row in the navigation tree on other modules.",
    // A checklist being worked through. The section is new, so there is no earlier
    // glyph the default has to match.
    defaultConcept: "clipboard",
    wired: true,
    namespace: "tree",
  },
  {
    id: "documents_section_recycled",
    label: "Recycled Documents",
    group: "Document Library sections",
    where: "Documents → the menu beside the module name → Recycled Documents, and its tab once open; also its row in the navigation tree on other modules.",
    // The bin, which is what the screen is. Migration 0163 — deleting a document
    // moves it here rather than destroying its index. Same concept as
    // `clips_section_recycled`, deliberately: two bins that look different would
    // be two things to learn.
    defaultConcept: "trash",
    wired: true,
    namespace: "tree",
  },
  {
    id: "documents_section_configuration",
    label: "Configuration",
    group: "Document Library sections",
    where: "Documents → the menu beside the module name → Configuration, and its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "gear",
    wired: true,
    namespace: "tree",
  },

  /* ---------------------------------------------------------------------------------
     Games — the six Arcade cards.

     Ids are derived from the catalogue key by `gameSlotId`, not named per call site:
     the cards render from `listPlayableGames()`, so there is no one call site to name.
     That makes these ids load-bearing on `GAME_CATALOGUE` keys — `slots.test.ts`
     asserts every playable game resolves to an entry here.

     `arrow_clearing_hard` carries the legacy `-hard` suffix because the key does. The
     two smaller boards were withdrawn in migration 0077 but the key stayed, since
     renaming it would orphan every score posted against it — and renaming the slot id
     to suit would equally orphan an uploaded icon. Both are permanent for the same
     reason, so the ugliness stays.
  --------------------------------------------------------------------------------- */
  {
    id: "games_card_2048",
    label: "2048",
    group: "Games cards",
    where: "Games & Puzzles → Arcade → the 2048 card.",
    defaultConcept: "game-2048",
    wired: true,
    namespace: "tree",
  },
  {
    id: "games_card_arrow_clearing_hard",
    label: "Arrow Clearing",
    group: "Games cards",
    where: "Games & Puzzles → Arcade → the Arrow Clearing card.",
    defaultConcept: "game-arrows",
    wired: true,
    namespace: "tree",
  },
  {
    id: "games_card_tetris",
    label: "Tetris",
    group: "Games cards",
    where: "Games & Puzzles → Arcade → the Tetris card.",
    defaultConcept: "game-tetris",
    wired: true,
    namespace: "tree",
  },
  {
    id: "games_card_sudoku",
    label: "Sudoku",
    group: "Games cards",
    where: "Games & Puzzles → Arcade → the Sudoku card.",
    defaultConcept: "game-sudoku",
    wired: true,
    namespace: "tree",
  },
  {
    id: "games_card_blackjack",
    label: "Blackjack",
    group: "Games cards",
    where: "Games & Puzzles → Arcade → the Blackjack card.",
    defaultConcept: "game-blackjack",
    wired: true,
    namespace: "tree",
  },
  {
    id: "games_card_minesweeper",
    label: "Minesweeper",
    group: "Games cards",
    where: "Games & Puzzles → Arcade → the Minesweeper card.",
    defaultConcept: "game-minesweeper",
    wired: true,
    namespace: "tree",
  },
  {
    id: "games_card_mahjong_match",
    label: "Mahjong Match",
    group: "Games cards",
    where: "Games & Puzzles → Arcade → the Mahjong Match card.",
    defaultConcept: "game-mahjong",
    wired: true,
    namespace: "tree",
  },
  {
    id: "games_card_mahjong",
    label: "Mahjong",
    group: "Games cards",
    where: "Games & Puzzles → Arcade → the Mahjong card (the four-player game).",
    // Shares the tile glyph with Mahjong Match above: both are mahjong, and a second
    // hand-drawn tile concept would be the same picture under another name. An upload
    // against either slot still overrides only that card.
    defaultConcept: "game-mahjong",
    wired: true,
    namespace: "tree",
  },
  {
    id: "games_card_bridge",
    label: "Bridge",
    group: "Games cards",
    where: "Games & Puzzles → Arcade → the Bridge card.",
    // Shares the playing-card glyph with Blackjack, on the same reasoning the two
    // mahjong cards share a tile: both games are played with a deck of cards, and a
    // second hand-drawn card concept would be the same picture under another name. An
    // upload against either slot still overrides only that card.
    defaultConcept: "game-blackjack",
    wired: true,
    namespace: "tree",
  },
  {
    id: "games_card_pacman",
    label: "Pac-Man",
    group: "Games cards",
    where: "Games & Puzzles → Arcade → the Pac-Man card.",
    defaultConcept: "game-pacman",
    wired: true,
    namespace: "tree",
  },
  {
    id: "games_card_pictionary",
    label: "Pictionary",
    group: "Games cards",
    where: "Games & Puzzles → Arcade → the Pictionary card.",
    defaultConcept: "game-pictionary",
    wired: true,
    namespace: "tree",
  },
  {
    id: "games_card_word_wizard",
    label: "Word Wizard",
    group: "Games cards",
    where: "Games & Puzzles → Arcade → the Word Wizard card.",
    defaultConcept: "game-word-wizard",
    wired: true,
    namespace: "tree",
  },
  {
    id: "games_card_battleship",
    label: "Battleship",
    group: "Games cards",
    where: "Games & Puzzles → Arcade → the Battleship card.",
    defaultConcept: "game-battleship",
    wired: true,
    namespace: "tree",
  },
  {
    id: "games_card_chess",
    label: "Chess",
    group: "Games cards",
    where: "Games & Puzzles → Arcade → the Chess card.",
    defaultConcept: "game-chess",
    wired: true,
    namespace: "tree",
  },
  {
    id: "games_card_24",
    label: "24",
    group: "Games cards",
    where: "Games & Puzzles → Arcade → the 24 card.",
    defaultConcept: "game-24",
    wired: true,
    namespace: "tree",
  },

  /* ---------------------------------------------------------------------------------
     Expense — nav sections.
  --------------------------------------------------------------------------------- */
  {
    id: "expense_section_main",
    label: "Home screen",
    group: "Expense sections",
    where: "Expense's Home screen: its row in the navigation tree on other modules. On the module's own screen it is the pinned tab, which wears the module's icon instead.",
    defaultConcept: "grid",
    wired: true,
    namespace: "tree",
  },
  {
    id: "expense_section_transactions",
    label: "Transactions",
    group: "Expense sections",
    where: "Expense → the menu beside the module name → Transactions. Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "list",
    wired: true,
    namespace: "tree",
  },
  {
    id: "expense_section_meta_data",
    label: "Meta Data",
    group: "Expense sections",
    where: "Expense → the menu beside the module name → Meta Data. Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "database",
    wired: true,
    namespace: "tree",
  },
  {
    id: "expense_section_charts",
    label: "Charts",
    group: "Expense sections",
    where: "Expense → the menu beside the module name → Charts. Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "chart",
    wired: true,
    namespace: "tree",
  },
  {
    // Derived by `sectionSlotId` from the section slug `analysis`.
    id: "expense_section_analysis",
    label: "Analysis",
    group: "Expense sections",
    where: "Expense → the menu beside the module name → Analysis. Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "search",
    wired: true,
    namespace: "tree",
  },
  {
    id: "expense_section_credit_card_usage",
    label: "Credit Card Usage",
    group: "Expense sections",
    where: "Expense → the menu beside the module name → Credit Card Usage. Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "chart",
    wired: true,
    namespace: "tree",
  },
  {
    id: "expense_section_import",
    label: "Import Transaction",
    group: "Expense sections",
    where: "Expense → the menu beside the module name → Import Transaction. Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "upload",
    wired: true,
    namespace: "tree",
  },
  {
    id: "expense_section_transaction_rules",
    label: "Transaction Rules",
    group: "Expense sections",
    where: "Expense → the menu beside the module name → Transaction Rules. Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "clip",
    wired: true,
    namespace: "tree",
  },
  {
    id: "expense_section_settings",
    label: "Settings",
    group: "Expense sections",
    where: "Expense → the menu beside the module name → Settings. Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "sliders",
    wired: true,
    namespace: "tree",
  },

  /* ---------------------------------------------------------------------------------
     Classroom — nav sections.

     Renamed from `attendance_*` by migration 0143, which folded Attendance into
     Classroom as one of its two section groups. The menu, the tabs and the tree
     derive each id from `sectionSlotId(iconNamespace, section.id)`, and the shell passes
     `iconNamespace="classroom"` — so these ids and the section slugs in
     `classroom-sections.ts` are locked together, and renaming either without the
     other silently stops matching and orphans any uploaded override.

     The two `*_group` ids are the group headings. They take the `-group` suffix
     because a heading and a section must not share an id: `attendance-group` vs the
     Attendance group's own child sections. Journal's `locations-group` and
     Household's `recipes-group` record the same collision.
  --------------------------------------------------------------------------------- */
  {
    id: "classroom_section_main",
    label: "Home screen",
    group: "Classroom sections",
    where: "Classroom's Home screen: its row in the navigation tree on other modules. On the module's own screen it is the pinned tab, which wears the module's icon instead.",
    defaultConcept: "grid",
    wired: true,
    namespace: "tree",
  },
  {
    id: "classroom_section_rosters",
    label: "Rosters",
    group: "Classroom sections",
    where: "Classroom → the menu beside the module name → Attendance → Rosters. Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "users",
    wired: true,
    namespace: "tree",
  },
  {
    id: "classroom_section_classes",
    label: "Classes",
    group: "Classroom sections",
    where: "Classroom → the menu beside the module name → Attendance → Classes. Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "classroom",
    wired: true,
    namespace: "tree",
  },
  {
    id: "classroom_section_actions",
    label: "Student actions",
    group: "Classroom sections",
    where: "Classroom → the menu beside the module name → Attendance → Student actions. Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "sliders",
    wired: true,
    namespace: "tree",
  },
  {
    id: "classroom_section_edit",
    label: "Edit records",
    group: "Classroom sections",
    where: "Classroom → the menu beside the module name → Attendance → Edit records. Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "pencil",
    wired: true,
    namespace: "tree",
  },
  {
    id: "classroom_section_report",
    label: "Report",
    group: "Classroom sections",
    where: "Classroom → the menu beside the module name → Attendance → Report. Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "chart",
    wired: true,
    namespace: "tree",
  },
  {
    id: "classroom_section_configuration",
    label: "Configuration",
    group: "Classroom sections",
    where: "Classroom → the menu beside the module name → Attendance → Configuration. Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "gear",
    wired: true,
    namespace: "tree",
  },
  {
    id: "classroom_section_exam",
    label: "Exams",
    group: "Classroom sections",
    where: "Classroom → the menu beside the module name → Exam → Exams. Its tab once open; also its row in the navigation tree on other modules.",
    // `clipboard`, a test paper on a board. Deliberately not `pencil` (Edit records
    // holds that) nor `chart` (Report does). There is no `check` or `exam` tree
    // concept — an unknown key renders nothing rather than falling back.
    defaultConcept: "clipboard",
    wired: true,
    namespace: "tree",
  },
  {
    id: "classroom_section_exam_maker",
    label: "Exam Maker",
    group: "Classroom sections",
    where: "Classroom → the menu beside the module name → Exam → Exam Maker. Its tab once open; also its row in the navigation tree on other modules.",
    // `note`, "a jotting you start from" — which is what the maker is. Keeps the
    // exam LIST (clipboard) and the exam EDITOR distinct in one nav.
    defaultConcept: "note",
    wired: true,
    namespace: "tree",
  },
  {
    id: "classroom_section_exam_grader",
    label: "Grader",
    group: "Classroom sections",
    where: "Classroom → the menu beside the module name → Exam → Grader. Its tab once open; also its row in the navigation tree on other modules.",
    // `magic`: a stack of scans in, grades out. Shared with Music Magic and the
    // gallery's Magic List, which is what makes it read as one idea across modules.
    defaultConcept: "magic",
    wired: true,
    namespace: "tree",
  },
  {
    // The Attendance group's heading. `-group` because the heading and its child
    // sections must not share an id.
    id: "classroom_section_attendance_group",
    label: "Attendance",
    group: "Classroom sections",
    where: "Classroom → the menu beside the module name → the Attendance column heading; also the group header in the navigation tree on other modules.",
    // `calendar`: attendance is a per-day register. Not `roster` (a MODULE icon name,
    // which nothing here resolves against) and not `classroom` (the Classes section
    // owns it, drawn precisely so Classes and Rosters don't read alike).
    defaultConcept: "calendar",
    wired: true,
    namespace: "tree",
  },
  {
    id: "classroom_section_exam_group",
    label: "Exam",
    group: "Classroom sections",
    where: "Classroom → the menu beside the module name → the Exam column heading; also the group header in the navigation tree on other modules.",
    defaultConcept: "clipboard",
    wired: true,
    namespace: "tree",
  },

  /* ---------------------------------------------------------------------------------
     Classroom — cards.
  --------------------------------------------------------------------------------- */
  {
    id: "classroom_card_add_class",
    label: "Add a class",
    group: "Classroom cards",
    where: "Classroom → Classes section → Add a class card header.",
    defaultConcept: "users",
    wired: true,
    namespace: "tree",
  },
  {
    id: "classroom_card_add_student",
    label: "Add a student",
    group: "Classroom cards",
    where: "Classroom → Rosters section → Add a student card header.",
    // `users`, the roster glyph. NOT `person`, which is not a registered tree concept
    // at all — an unknown key renders nothing, so this card's icon was silently
    // missing. Caught by the slots test, which checks every concept resolves.
    defaultConcept: "users",
    wired: true,
    namespace: "tree",
  },
  {
    id: "classroom_card_student_record",
    label: "Student record",
    group: "Classroom cards",
    where: "Classroom → Rosters section → Individual Student Record dialog title.",
    // `chart`, the set's "a record of results" glyph, matching the Report section
    // this dialog is a per-student counterpart to. The two never appear together --
    // one is a nav node, the other a dialog title -- so the shared concept reads as
    // the same idea rather than as two things competing in one nav.
    defaultConcept: "chart",
    wired: true,
    namespace: "tree",
  },
  {
    id: "classroom_card_import_roster",
    label: "Import a roster",
    group: "Classroom cards",
    where: "Classroom → Rosters section → Import a roster (CSV) card header.",
    // `upload`, the tree set's file-transfer glyph. NOT `download`, which is not a
    // registered tree concept — an unknown key renders nothing, so this card's icon
    // was silently missing. (Importing a roster is a file going INTO the app, which
    // `upload` reads as from the app's side.)
    defaultConcept: "upload",
    wired: true,
    namespace: "tree",
  },

  /* ---------------------------------------------------------------------------------
     Music Library — nav sections.
  --------------------------------------------------------------------------------- */
  {
    id: "music_section_main",
    label: "Library",
    group: "Music Library sections",
    where: "My Music Library's Library (home screen): its row in the navigation tree on other modules. On the module's own screen it is the pinned tab, which wears the module's icon instead.",
    defaultConcept: "grid",
    wired: true,
    namespace: "tree",
  },
  {
    id: "music_section_magic",
    label: "Magic Playlist",
    group: "Music Library sections",
    where: "My Music Library → the menu beside the module name → Magic Playlist. Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "magic",
    wired: true,
    namespace: "tree",
  },
  {
    id: "music_section_player",
    label: "Player",
    group: "Music Library sections",
    where: "My Music Library → the menu beside the module name → Player. Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "player",
    wired: true,
    namespace: "tree",
  },
  {
    id: "music_section_queue",
    label: "Queue",
    group: "Music Library sections",
    where: "My Music Library → the menu beside the module name → Queue. Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "list",
    wired: true,
    namespace: "tree",
  },
  {
    id: "music_section_scan",
    label: "Scan Music",
    group: "Music Library sections",
    where: "My Music Library → the menu beside the module name → Scan Music. Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "upload",
    wired: true,
    namespace: "tree",
  },
  {
    id: "music_section_configuration",
    label: "Configuration",
    group: "Music Library sections",
    where: "My Music Library → the menu beside the module name → Configuration. Its tab once open; also its row in the navigation tree on other modules.",
    defaultConcept: "gear",
    wired: true,
    namespace: "tree",
  },

  /* ---------------------------------------------------------------------------------
     Music Library — the view tabs across the top of the Library section. A separate
     registry from the nav (`LIBRARY_VIEW_ICONS` in src/lib/music/browse.ts) and a
     separate place on screen, so the reuse between them is not a collision. `years`
     borrows `quote` for want of a better fit, which makes it a prime candidate for a
     replacement of its own.
  --------------------------------------------------------------------------------- */
  {
    id: "music_tab_all_songs",
    label: "All Songs tab",
    group: "Music Library view tabs",
    where: "My Music Library → Library → the All Songs tab in the view strip.",
    defaultConcept: "list",
    wired: true,
    namespace: "tree",
  },
  {
    id: "music_tab_artists",
    label: "Artists tab",
    group: "Music Library view tabs",
    where: "My Music Library → Library → the Artists tab in the view strip.",
    defaultConcept: "musician",
    wired: true,
    namespace: "tree",
  },
  {
    id: "music_tab_albums",
    label: "Albums tab",
    group: "Music Library view tabs",
    where: "My Music Library → Library → the Albums tab in the view strip.",
    // A vinyl record -- a hand-drawn glyph, identical in every icon set. browse.test.ts
    // asserts every view tab draws a DISTINCT glyph.
    defaultConcept: "vinyl",
    wired: true,
    namespace: "tree",
  },
  {
    id: "music_tab_genres",
    label: "Genres tab",
    group: "Music Library view tabs",
    where: "My Music Library → Library → the Genres tab in the view strip.",
    defaultConcept: "shapes",
    wired: true,
    namespace: "tree",
  },
  {
    id: "music_tab_playlists",
    label: "Playlists tab",
    group: "Music Library view tabs",
    where: "My Music Library → Library → the Playlists tab in the view strip.",
    defaultConcept: "note",
    wired: true,
    namespace: "tree",
  },
  {
    id: "music_tab_most_played",
    label: "Most Played tab",
    group: "Music Library view tabs",
    where: "My Music Library → Library → the Most Played tab in the view strip.",
    defaultConcept: "history",
    wired: true,
    namespace: "tree",
  },
  {
    id: "music_tab_years",
    label: "Years tab",
    group: "Music Library view tabs",
    where: "My Music Library → Library → the Years tab in the view strip.",
    defaultConcept: "quote",
    wired: true,
    namespace: "tree",
  },
  {
    id: "music_tab_folders",
    label: "Folders tab",
    group: "Music Library view tabs",
    where: "My Music Library → Library → the Folders tab in the view strip.",
    defaultConcept: "grid",
    wired: true,
    namespace: "tree",
  },
  {
    id: "music_tab_folder_tree",
    label: "Folder Tree tab",
    group: "Music Library view tabs",
    where: "My Music Library → Library → the Folder Tree tab in the view strip.",
    defaultConcept: "database",
    wired: true,
    namespace: "tree",
  },

  /* ---------------------------------------------------------------------------------
     Admin. The nav entries down the left of every Admin screen. Ids follow the same
     `<namespace>_section_<slug>` rule the modules use, because `SectionPanel` derives them
     the same way — `adminNav`'s kebab ids become snake here. `palette` appears three times
     in the underlying nav (the Display Settings header, Color Themes and Dashboard
     Texture) — separating those is exactly what a per-position override buys over a
     per-concept one.
  --------------------------------------------------------------------------------- */
  {
    id: "admin_section_configuration",
    label: "Configuration (group)",
    group: "Admin navigation",
    where: "Admin → menu (≡) → the Configuration column heading (the accordion heading on a phone).",
    defaultConcept: "sliders",
    wired: true,
    namespace: "tree",
  },
  {
    id: "admin_section_configuration_modules",
    label: "Modules",
    group: "Admin navigation",
    where: "Admin → menu (≡) → Configuration → Modules, and its tab.",
    defaultConcept: "grid",
    wired: true,
    namespace: "tree",
  },
  {
    id: "admin_section_configuration_application",
    label: "Application",
    group: "Admin navigation",
    where: "Admin → menu (≡) → Configuration → Application, and its tab.",
    defaultConcept: "window",
    wired: true,
    namespace: "tree",
  },
  {
    // `database` rather than a disk or shield: what is being configured is where the
    // database and its attachments are copied to, and the same glyph already means
    // "the database" on the admin SQL screens.
    id: "admin_section_configuration_backup",
    label: "Backup Data",
    group: "Admin navigation",
    where: "Admin → menu (≡) → Configuration → Backup Data, and its tab.",
    defaultConcept: "database",
    wired: true,
    namespace: "tree",
  },
  {
    id: "admin_section_display_settings",
    label: "Display Settings (group)",
    group: "Admin navigation",
    where: "Admin → menu (≡) → the Display Settings column heading (the accordion heading on a phone).",
    defaultConcept: "palette",
    wired: true,
    namespace: "tree",
  },
  {
    // New 2026-12-31 with the one-screen menu: lists, quotes and places.
    id: "admin_section_content",
    label: "Content (group)",
    group: "Admin navigation",
    where: "Admin → menu (≡) → the Content column heading (the accordion heading on a phone).",
    defaultConcept: "clipboard",
    wired: true,
    namespace: "tree",
  },
  {
    // New 2026-12-31 with the one-screen menu, split from Display Settings.
    id: "admin_section_screen_layout",
    label: "Screen Layout (group)",
    group: "Admin navigation",
    where: "Admin → menu (≡) → the Screen Layout column heading (the accordion heading on a phone).",
    defaultConcept: "window",
    wired: true,
    namespace: "tree",
  },
  /* The three below sit under Display Settings, but their slot ids still read
     `configuration_*`: the nav ids they derive from were kept so that icons already
     uploaded for these positions survived the regrouping. Id, not label, is what a
     stored override matches on. */
  {
    id: "admin_section_configuration_themes",
    label: "Color Themes",
    group: "Admin navigation",
    where: "Admin → menu (≡) → Display Settings → Color Themes, and its tab.",
    defaultConcept: "palette",
    wired: true,
    namespace: "tree",
  },
  {
    id: "admin_section_configuration_icons",
    label: "Icons",
    group: "Admin navigation",
    where: "Admin → menu (≡) → Display Settings → Icons, and its tab.",
    defaultConcept: "shapes",
    wired: true,
    namespace: "tree",
  },
  {
    // Id unchanged deliberately: slot ids are permanent once uploads exist, so
    // the screen's rename to "App Texture" (0116) moves the label and not this.
    id: "admin_section_configuration_texture",
    label: "App Texture",
    group: "Admin navigation",
    where: "Admin → menu (≡) → Display Settings → App Texture, and its tab.",
    defaultConcept: "palette",
    wired: true,
    namespace: "tree",
  },
  {
    id: "admin_section_display_settings_widgets",
    label: "Dashboard Widgets",
    group: "Admin navigation",
    where: "Admin → menu (≡) → Screen Layout → Dashboard Widgets, and its tab.",
    defaultConcept: "grid",
    wired: true,
    namespace: "tree",
  },
  {
    // Derived by `sectionSlotId` from the `adminNav` row id `display-settings-toolbars`.
    id: "admin_section_display_settings_toolbars",
    label: "Personal Toolbars",
    group: "Admin navigation",
    where: "Admin → menu (≡) → Screen Layout → Personal Toolbars, and its tab.",
    defaultConcept: "window",
    wired: true,
    namespace: "tree",
  },
  {
    // Derived by `sectionSlotId` from the `adminNav` row id `display-settings-menu-items`
    // (hyphens -> underscores). The row id and this id are one fact in two files.
    id: "admin_section_display_settings_menu_items",
    label: "Menu Items",
    group: "Admin navigation",
    where: "Admin → menu (≡) → Screen Layout → Menu Items, and its tab.",
    defaultConcept: "grid",
    wired: true,
    namespace: "tree",
  },
  {
    id: "admin_section_display_settings_floating",
    label: "Floating Components",
    group: "Admin navigation",
    where: "Admin → menu (≡) → Screen Layout → Floating Components, and its tab.",
    // `window`, matching the nav entry: a floating component is a window, and there is
    // no "float" concept in the baked sets.
    defaultConcept: "window",
    wired: true,
    namespace: "tree",
  },
  {
    id: "admin_section_display_settings_scratchpad",
    label: "Scratchpad Categories",
    group: "Admin navigation",
    where: "Admin → menu (≡) → Screen Layout → Scratchpad Categories, and its tab.",
    defaultConcept: "note",
    wired: true,
    namespace: "tree",
  },
  {
    // Registered late, with the two below and `household_section_recipes_import`:
    // these rows shipped with their features but were missed here, and the lists in
    // `slots.test.ts` omitted them too, so nothing caught the gap until
    // `menu-item-source.test.ts` resolved every derived id against the registry.
    // Each default matches what `adminNav` already draws, so registering them
    // changes nothing on screen — it only makes the positions replaceable.
    id: "admin_section_display_settings_borders",
    label: "Border Weight",
    group: "Admin navigation",
    where: "Admin → menu (≡) → Display Settings → Border Weight, and its tab.",
    defaultConcept: "window",
    wired: true,
    namespace: "tree",
  },
  {
    id: "admin_section_display_settings_chrome",
    label: "Chrome Style",
    group: "Admin navigation",
    where: "Admin → menu (≡) → Display Settings → Chrome Style, and its tab.",
    defaultConcept: "window",
    wired: true,
    namespace: "tree",
  },
  {
    // Registered late, the same way Border Weight and Chrome Style above were: the
    // row shipped with its feature (d78b10c) and was missed here, so its position was
    // the one Display Settings row nobody could replace. `menu-item-source.test.ts`
    // is what caught it, by resolving every derived id against this registry.
    //
    // `palette` matches what `admin/nav.ts` already draws for this row, so
    // registering it changes nothing on screen — it only makes the slot replaceable.
    // Registered late for the same reason as Script Fonts below it. `window` matches
    // what `admin/nav.ts` already draws, so this changes nothing on screen.
    id: "admin_section_display_settings_card_frames",
    label: "Card Frames",
    group: "Admin navigation",
    where: "Admin → menu (≡) → Display Settings → Card Frames, and its tab.",
    defaultConcept: "window",
    wired: true,
    namespace: "tree",
  },
  {
    id: "admin_section_display_settings_script_fonts",
    label: "Script Fonts",
    group: "Admin navigation",
    where: "Admin → menu (≡) → Display Settings → Script Fonts, and its tab.",
    defaultConcept: "palette",
    wired: true,
    namespace: "tree",
  },
  {
    // Derived by `sectionSlotId` from the `adminNav` row id `display-settings-taxonomy-chips`
    // (confirmed with the plan 2026-12-13). The nav row shipped then; this registration
    // was missed and added 2026-12-26, so `menu-item-source.test.ts` caught it.
    id: "admin_section_display_settings_taxonomy_chips",
    label: "Tags & Categories",
    group: "Admin navigation",
    where: "Admin → menu (≡) → Display Settings → Tags & Categories, and its tab.",
    // `palette`, as the nav row and Script Fonts use: an appearance choice.
    defaultConcept: "palette",
    wired: true,
    namespace: "tree",
  },
  {
    id: "admin_section_user_management",
    label: "User Management",
    group: "Admin navigation",
    where: "Admin → menu (≡) → User Management, and its tab.",
    defaultConcept: "users",
    wired: true,
    namespace: "tree",
  },
  {
    id: "admin_section_daily_quote",
    label: "Daily Quote (retired)",
    group: "Admin navigation",
    where: "Retired 2026-12-31: was the Daily Quote group header in the old section panel. Kept so an upload is not orphaned.",
    defaultConcept: "quote",
    wired: true,
    namespace: "tree",
  },
  {
    // The listing row under the Daily Quote heading — the heading itself is
    // `admin_section_daily_quote` above. Registered late, like its three siblings
    // noted further up; `quote` is what `adminNav` already draws for it.
    id: "admin_section_daily_quote_list",
    label: "Daily Quotes",
    group: "Admin navigation",
    where: "Admin → menu (≡) → Content → Daily Quotes, and its tab.",
    defaultConcept: "quote",
    wired: true,
    namespace: "tree",
  },
  {
    id: "admin_section_daily_quote_add",
    label: "Add Quote",
    group: "Admin navigation",
    where: "A personal toolbar row pointing at Admin → Daily Quotes → Add Quote (a tab opened from Daily Quotes since 2026-12-31).",
    defaultConcept: "plus",
    wired: true,
    namespace: "tree",
  },
  {
    id: "admin_section_daily_quote_import",
    label: "Import from Newsletter",
    group: "Admin navigation",
    where: "A personal toolbar row pointing at Admin → Daily Quotes → Import from Newsletter (a tab opened from Daily Quotes since 2026-12-31).",
    defaultConcept: "newspaper",
    wired: true,
    namespace: "tree",
  },
  {
    // Derived by `sectionSlotId` from the `adminNav` row id `todo-lists` (hyphen ->
    // underscore). The row id and this id are locked together: renaming either without
    // the other silently stops matching and orphans any uploaded override.
    id: "admin_section_todo_lists",
    label: "TODO Lists",
    group: "Admin navigation",
    where: "Admin → menu (≡) → Content → TODO Lists, and its tab.",
    // `clipboard`, matching `tools_section_todo` -- the admin screen and the module
    // section administer the same thing and should read as the same thing.
    defaultConcept: "clipboard",
    wired: true,
    namespace: "tree",
  },
  // --- Admin -> Locations (migration 0140) ---------------------------------
  //
  // The application-wide saved-location library. These four ids replace the
  // four `journal_section_location*` slots that migration 0141 retired with the
  // journal's own library -- they are deliberately NOT the same ids, so an icon
  // uploaded for the old journal sections does not silently reappear here.
  {
    // Not in any sections map -- the admin nav synthesises this heading to wrap
    // the three children, so it needs a slot of its own.
    id: "admin_section_locations",
    label: "Locations (group, retired)",
    group: "Admin navigation",
    where: "Retired 2026-12-31: was the Locations group header in the old section panel. Kept so an upload is not orphaned.",
    defaultConcept: "pin",
    wired: true,
    namespace: "tree",
  },
  {
    id: "admin_section_locations_manager",
    label: "Location Manager",
    group: "Admin navigation",
    where: "Admin → menu (≡) → Content → Location Manager, and its tab.",
    defaultConcept: "pin",
    wired: true,
    namespace: "tree",
  },
  {
    id: "admin_section_locations_map",
    label: "Location Map",
    group: "Admin navigation",
    where: "Admin → section panel → Locations → Location Map.",
    defaultConcept: "map",
    wired: true,
    namespace: "tree",
  },
  {
    id: "admin_section_locations_metadata",
    label: "Location Meta Data",
    group: "Admin navigation",
    where: "Admin → menu (≡) → Content → Location Meta Data, and its tab.",
    defaultConcept: "shapes",
    wired: true,
    namespace: "tree",
  },
  // ## System Messages, and the three ids it replaced
  //
  // Security, System Log and Message Queue were three sibling screens until they
  // were folded into one screen of three tabs. The new node and its three tabs take
  // fresh slots below; the three old `admin_section_*` ids are **kept, not renamed**
  // — they left the navigation tree but are still registered as menu items
  // (`menu-item-source.ts` appends them as aliases), so a personal toolbar row saved
  // against one keeps working and keeps whatever icon was uploaded for it. Renaming
  // or deleting any of them would orphan that upload, which is the one thing a slot
  // id may never do.
  {
    id: "admin_section_system_messages",
    label: "System Messages",
    group: "Admin navigation",
    where: "Admin → menu (≡) → System Messages, and its tab.",
    // `shield`, inherited from the Security screen it replaces: Security is the
    // first of the three tabs and the one most often come here for.
    defaultConcept: "shield",
    wired: true,
    namespace: "tree",
  },
  {
    id: "admin_system_messages_tab_security",
    label: "Security tab",
    group: "Admin navigation",
    where: "Admin → System Messages → the Security tab.",
    defaultConcept: "shield",
    wired: true,
    namespace: "tree",
  },
  {
    id: "admin_system_messages_tab_system_log",
    label: "System Log tab",
    group: "Admin navigation",
    where: "Admin → System Messages → the System Log tab.",
    // `list`, for the reason the retired `admin_section_system_log` gave: there is
    // no terminal or console concept in either icon table, and a slot's default must
    // be a glyph that already renders or every set draws nothing.
    defaultConcept: "list",
    wired: true,
    namespace: "tree",
  },
  {
    id: "admin_system_messages_tab_messages",
    label: "Message Queue tab",
    group: "Admin navigation",
    where: "Admin → System Messages → the Message Queue tab.",
    // `bell`, as `chrome_header_messages` uses -- the queue's tab and the header
    // bell that opens it are the same subject.
    defaultConcept: "bell",
    wired: true,
    namespace: "tree",
  },
  {
    // Retired from the tree, kept for the toolbar rows saved against it. See the
    // block comment above.
    id: "admin_section_security",
    label: "Security (retired)",
    group: "Admin navigation",
    where: "A personal toolbar row pointing at Admin → System Messages → Security.",
    defaultConcept: "shield",
    wired: true,
    namespace: "tree",
  },
  // The two tabs inside Security, and the allowlist card on the Visit tab. Tabs are
  // places -- they name a view you navigate to -- so they take slots; the suspicion
  // badge on a row does not, being a state glyph rather than a destination.
  //
  // These four kept their ids through the merge: the Login/Visit split survived it
  // intact as a nested strip, so the places they name are the same places.
  {
    id: "admin_security_tab_login",
    label: "Login tab",
    group: "Admin navigation",
    where: "Admin → System Messages → Security → the Login tab.",
    defaultConcept: "users",
    wired: true,
    namespace: "tree",
  },
  {
    id: "admin_security_tab_visit",
    label: "Visit tab",
    group: "Admin navigation",
    where: "Admin → System Messages → Security → the Visit tab.",
    defaultConcept: "map",
    wired: true,
    namespace: "tree",
  },
  {
    id: "admin_security_allowlist",
    label: "Allowed addresses",
    group: "Admin navigation",
    where: "Admin → System Messages → Security → Visit → the Allowed addresses card.",
    defaultConcept: "shield",
    wired: true,
    namespace: "tree",
  },
  {
    id: "admin_security_blocklist",
    label: "Blocked addresses",
    group: "Admin navigation",
    where: "Admin → System Messages → Security → Visit → the Blocked addresses card.",
    defaultConcept: "shield",
    wired: true,
    namespace: "tree",
  },
  {
    id: "admin_section_background_tasks",
    label: "Background Tasks",
    group: "Admin navigation",
    where: "Admin → menu (≡) → Background Tasks, and its tab.",
    defaultConcept: "history",
    wired: true,
    namespace: "tree",
  },
  {
    // Retired from the tree when System Log became a tab of System Messages, kept
    // for the toolbar rows saved against it. See the block comment above
    // `admin_section_system_messages`.
    id: "admin_section_system_log",
    label: "System Log (retired)",
    group: "Admin navigation",
    where: "A personal toolbar row pointing at Admin → System Messages → System Log.",
    defaultConcept: "list",
    wired: true,
    namespace: "tree",
  },
  {
    // Retired alongside `admin_section_system_log`, for the same reason.
    id: "admin_section_messages",
    label: "Message Queue (retired)",
    group: "Admin navigation",
    where: "A personal toolbar row pointing at Admin → System Messages → Message Queue.",
    defaultConcept: "bell",
    wired: true,
    namespace: "tree",
  },
  {
    id: "admin_section_sql_explorer",
    label: "SQL Explorer",
    group: "Admin navigation",
    where: "Admin → menu (≡) → SQL Explorer, and its tab.",
    defaultConcept: "database",
    wired: true,
    namespace: "tree",
  },

  /* The first Admin card to get a slot of its own. Everything else under Admin marks a
     place in the section panel; this marks a card inside one screen, hence its own group. */
  {
    id: "admin_card_saved_sql",
    label: "Saved SQL card",
    group: "Admin cards",
    where: "Admin → SQL Explorer → SQL Query → the Saved SQL card header.",
    // Matches the SQL Explorer section mark it sits under -- the card is stored
    // statements for that screen, not a different concept.
    defaultConcept: "database",
    wired: true,
    namespace: "tree",
  },
  {
    id: "admin_section_code_tester",
    label: "Code Tester",
    group: "Admin navigation",
    where: "Admin → menu (≡) → Code Tester, and its tab.",
    defaultConcept: "flash",
    wired: true,
    namespace: "tree",
  },
  {
    id: "admin_section_about",
    label: "About",
    group: "Admin navigation",
    where: "Admin → menu (≡) → About, and its tab.",
    defaultConcept: "info",
    wired: true,
    namespace: "tree",
  },

  /* ---------------------------------------------------------------------------------
     Shared chrome. These appear on every screen, which cuts both ways: an override here
     is the most visible change available, and a poor one is the hardest to get away from.
     The module rail's per-module glyphs are deliberately absent — those are
     `sys_modules.icon`, already editable under Module Configuration.
  --------------------------------------------------------------------------------- */
  {
    // The app mark at the top of the module rail. Slotted even though it is the
    // application's own identity, because it is a *place* (the way home) and the
    // one icon present on every module screen.
    //
    // `defaultConcept` is a formality here: unlike every other slot, the call
    // site passes its own fallback (`AppIcon`, the brass coin-and-house mark),
    // because the real default is multi-colour artwork rather than a glyph from
    // either table. `home` is what a set-level replacement would land on.
    id: "chrome_rail_home",
    label: "Home / app mark",
    group: "Shared chrome",
    where: "Module rail → the app mark at the very top, above the divider.",
    defaultConcept: "home",
    wired: true,
    namespace: "module",
  },
  {
    id: "chrome_menu_modules_trigger",
    label: "Modules menu button",
    group: "Shared chrome",
    where: "Top header → the icon-only Modules dropdown button (a four-square grid).",
    defaultConcept: "grid",
    wired: true,
    namespace: "tree",
  },
  {
    // The message queue's button. A *place* — it opens the app-wide queue and
    // means the same thing on every screen — so unlike the `warning` marker
    // beside a ticker (a state glyph, deliberately unslotted) this one is
    // addressable and replaceable.
    id: "chrome_header_messages",
    label: "Messages",
    group: "Shared chrome",
    where: "Top header → the message queue bell, left of the profile menu.",
    defaultConcept: "bell",
    wired: true,
    namespace: "tree",
  },
  {
    id: "chrome_menu_account",
    label: "My Account row",
    group: "Shared chrome",
    where: "Top header → user menu → the My Account row.",
    defaultConcept: "users",
    wired: true,
    namespace: "tree",
  },
  {
    id: "chrome_menu_administration",
    label: "Administration row",
    group: "Shared chrome",
    where: "Top header → user menu → the Administration row.",
    defaultConcept: "shield",
    wired: true,
    namespace: "tree",
  },
  {
    id: "chrome_help_chip",
    label: "Help / About chip",
    group: "Shared chrome",
    where:
      "The small About chip on card headers across the app (Daily Glance, Calendar and others).",
    defaultConcept: "info",
    wired: true,
    namespace: "tree",
  },
  {
    id: "chrome_admin_identity",
    label: "Administration section header",
    group: "Shared chrome",
    where: "Admin → the section panel header and breadcrumb badge for Administration itself.",
    defaultConcept: "shield",
    wired: true,
    namespace: "tree",
  },
  {
    // Home as a *navigation row*. Distinct from `chrome_rail_home`, which is the
    // *app mark* at the top of the module rail — that one is the application's
    // identity and falls back to multi-colour artwork, this one is an ordinary row in
    // a list of destinations and falls back to a glyph like every other row around it.
    // Two slots because a reader replacing the app mark and a reader replacing a
    // nav row are doing different things.
    //
    // **Both full-layout nav shapes draw it**: `NavTree`'s Home leaf and `NavTabs`'
    // leading Home tab. One slot rather than two because the tree and the tab row are
    // two shapes of one navigation — a reader picking a Home mark means it for
    // "the way home", not for a particular layout. The id stays `chrome_tree_home`
    // though the label no longer says "tree": ids are permanent once uploads exist.
    id: "chrome_tree_home",
    label: "Home (navigation)",
    group: "Shared chrome",
    // Since 2026-12-26 also the Home button in a one-screen module's floating cluster
    // (before the bell): the same "way home", so the same slot.
    where:
      "The navigation tree → the Home row at the very top, above the modules; the horizontal tab row → the leading Home tab; and a one-screen module → the Home button top-right, before the bell.",
    // `grid`, the dashboard glyph — the Home row leads to the module grid. NOT
    // `home`: there is no such tree concept, so this row's icon was silently
    // missing. (`home` IS a MODULE icon name, which is the collision that makes this
    // easy to get wrong; the two namespaces are checked separately.)
    defaultConcept: "grid",
    wired: true,
    namespace: "tree",
  },
  {
    // Retired 2026-12-25 (Min): the one-screen menu no longer carries a Home item. The
    // way home was then a blue dot before the tabs, and since 2026-12-26 is the Home
    // button in the floating cluster, which draws `chrome_tree_home`.
    // Kept so an uploaded icon isn't orphaned — slot ids are permanent. It was the
    // first item in the menu that spins out beside the module name.
    id: "chrome_module_menu_home",
    label: "Home (module menu, retired)",
    group: "Shared chrome",
    where:
      "No longer drawn — was the first item (Home) in the menu beside a one-screen module's name.",
    defaultConcept: "grid",
    wired: true,
    namespace: "tree",
  },
  {
    // The Media Center navigation folder (2026-12-09) — `MODULE_FOLDERS` in
    // src/lib/navigation/folders.ts names this id. A place, so a slot.
    id: "nav_folder_media_center",
    label: "Media Center",
    group: "Shared chrome",
    where:
      "The Media Center folder: its side-tree heading, its top tab, its label in the phone module list, and its Home carousel card.",
    defaultConcept: "album",
    wired: true,
    namespace: "tree",
  },
  {
    // The Knowledge Center navigation folder (2026-12-13): Clips, Documents and Code
    // Library. `MODULE_FOLDERS` in src/lib/navigation/folders.ts names this id.
    id: "nav_folder_knowledge_center",
    label: "Knowledge Center",
    group: "Shared chrome",
    where:
      "The Knowledge Center folder: its side-tree heading, its top tab, its label in the phone module list, and its Home carousel card.",
    defaultConcept: "note",
    wired: true,
    namespace: "tree",
  },
  {
    // A *place* by the same test the message-queue bell passes: it always means
    // "search the whole tree" and it is on every screen that renders the tree.
    // The clear (×) beside it is deliberately unslotted — that one is a control
    // acting on the input's state, not a destination.
    id: "chrome_tree_filter",
    label: "Navigation filter",
    group: "Shared chrome",
    where: "The navigation tree → the magnifier in the filter box above the modules.",
    defaultConcept: "search",
    wired: true,
    namespace: "tree",
  },
];

/**
 * The slot id for one module section, derived rather than looked up.
 *
 * `SectionPanel` renders every module's nav from data, so it cannot name a slot per call
 * site the way a card header does. It calls this with its namespace and the node's id —
 * which is the section slug — and gets the id registered above.
 *
 * Hyphens become underscores: the section slugs are kebab (`meta-data`,
 * `transaction-rules`) while slot ids are snake throughout. A mismatch here does not
 * throw, it silently never matches an override, so `slots.test.ts` asserts every real
 * section resolves.
 */
export function sectionSlotId(namespace: string, sectionId: string): string {
  return `${namespace}_section_${sectionId.replace(/-/g, "_")}`;
}

/**
 * The slot id for one Music Library view tab, derived the same way sections are.
 *
 * The tab strip is data-driven too (`LIBRARY_VIEW_ICONS`), so it needs a derivation rather
 * than a slot named per call site. Kept as its own function rather than a `kind` parameter
 * on `sectionSlotId` because the two id shapes must stay independently greppable — the
 * registry is the map, and `_tab_` vs `_section_` is what says which strip a row belongs to.
 */
export function tabSlotId(namespace: string, tabId: string): string {
  return `${namespace}_tab_${tabId.replace(/-/g, "_")}`;
}

/**
 * The slot id for one Arcade game card, derived from its catalogue key.
 *
 * The Arcade renders its cards from `listPlayableGames()`, so — like the section nav and
 * the Music tab strip — there is no per-card call site to name a slot at. Hyphens become
 * underscores, so `arrow-clearing-hard` addresses `games_card_arrow_clearing_hard`.
 *
 * Kept separate from `sectionSlotId`/`tabSlotId` for the same reason those are separate
 * from each other: `_card_` vs `_section_` is what says which surface an override
 * belongs to, and each id shape must stay independently greppable.
 *
 * A mismatch does not throw, it silently stops matching an override, so `slots.test.ts`
 * asserts every key in `GAME_CATALOGUE` resolves to a registered slot.
 */
export function gameSlotId(gameKey: string): string {
  return `games_card_${gameKey.replace(/-/g, "_")}`;
}

/** Slot ids are a closed set at runtime; an unknown one must never reach the database. */
export function getIconSlot(id: string): IconSlot | undefined {
  return ICON_SLOTS.find((slot) => slot.id === id);
}

export function isIconSlotId(id: string): boolean {
  return ICON_SLOTS.some((slot) => slot.id === id);
}

/**
 * Slots in display order, bucketed by `group`, for the admin list.
 *
 * Groups come out in the order they first appear in `ICON_SLOTS` rather than
 * alphabetically, so the registry's own ordering controls the screen.
 */
export function groupedIconSlots(): { group: string; slots: IconSlot[] }[] {
  const groups: { group: string; slots: IconSlot[] }[] = [];
  for (const slot of ICON_SLOTS) {
    const existing = groups.find((entry) => entry.group === slot.group);
    if (existing) existing.slots.push(slot);
    else groups.push({ group: slot.group, slots: [slot] });
  }
  return groups;
}
