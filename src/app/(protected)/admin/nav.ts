import type { SectionNode } from "@/components/section-panel";

export const adminNav: SectionNode[] = [
  {
    id: "configuration",
    label: "Configuration",
    icon: "sliders",
    children: [
      {
        id: "configuration-application",
        label: "Application",
        href: "/admin/configuration/application",
        hint: "General settings that apply across the application",
        icon: "window",
      },
      {
        id: "configuration-modules",
        label: "Modules",
        href: "/admin/configuration/modules",
        hint: "Configuration of modules in the application",
        icon: "grid",
      },
      {
        id: "configuration-backup",
        label: "Backup Data",
        href: "/admin/configuration/backup",
        hint: "Where attachment files and database archives are backed up to",
        icon: "database",
      },
    ],
  },
  {
    // Heading only, like `configuration` above -- the three appearance screens live
    // here, but there is no Display Settings page to link to.
    //
    // The child ids stay `configuration-*` on purpose. `SectionPanel` derives each
    // icon slot id from the id, so renaming these to `display-settings-*` would
    // orphan any icon already uploaded for those positions. Their routes stay under
    // /admin/configuration/ for the same reason: this is a regrouping of the nav,
    // not a move of the screens.
    id: "display-settings",
    label: "Display Settings",
    icon: "palette",
    children: [
      {
        id: "configuration-themes",
        label: "Color Themes",
        href: "/admin/configuration/themes",
        hint: "Change color theme for the application",
        icon: "palette",
      },
      {
        id: "configuration-icons",
        label: "Icons",
        href: "/admin/configuration/icons",
        hint: "Change the module icon set for the application",
        icon: "shapes",
      },
      {
        // Fresh and permanent -- `SectionPanel` derives this section's icon slot
        // from the id, so renaming it later orphans any uploaded override.
        //
        // Sits immediately after Color Themes and Icons: those two decide the
        // app's three theme faces and its glyphs, and this decides the two
        // decorative faces no theme is allowed to pick. All three answer "what
        // is the app drawn with".
        id: "display-settings-script-fonts",
        label: "Script Fonts",
        href: "/admin/display-settings/script-fonts",
        hint: "Choose the handwriting for the Daily Quote and for Journal entries",
        // `palette`, as Color Themes and App Texture use: this is an appearance
        // choice, and the baked icon sets draw no type or font concept.
        icon: "palette",
      },
      {
        // Fresh and permanent — `SectionPanel` derives the icon slot from the id.
        // Confirmed with the plan (2026-12-13). After Script Fonts: another "what
        // is the app drawn with" choice.
        id: "display-settings-taxonomy-chips",
        label: "Tags & Categories",
        href: "/admin/display-settings/taxonomy-chips",
        hint: "Choose how each module draws its category and tag chips",
        icon: "palette",
      },
      {
        id: "configuration-texture",
        label: "App Texture",
        href: "/admin/configuration/texture",
        hint: "Set an optional background picture for the home dashboard",
        icon: "palette",
      },
      {
        // A fresh id, so unlike its siblings above it needs no `configuration-`
        // legacy: nothing has ever been uploaded against its icon slot.
        id: "display-settings-widgets",
        label: "Dashboard Widgets",
        href: "/admin/display-settings/widgets",
        hint: "Choose which cards the home screen shows, and in what order",
        icon: "grid",
      },
      {
        // Also a fresh id, and permanent: `SectionPanel` derives this section's icon
        // slot from it, so renaming it later orphans any uploaded override.
        id: "display-settings-floating",
        label: "Floating Components",
        href: "/admin/display-settings/floating",
        hint: "Choose which components may float over the application",
        // `window`, as Application Configuration uses: a floating component is a
        // window, and there is no "float" concept in the baked icon sets.
        icon: "window",
      },
      {
        // Fresh and permanent -- `SectionPanel` derives this section's icon slot from
        // the id, so renaming it later orphans any uploaded override.
        //
        // Sits beside Menu Items, which is what a toolbar points at: an admin
        // building a bar picks from that screen's list, so the two belong together.
        id: "display-settings-toolbars",
        label: "Personal Toolbars",
        href: "/admin/display-settings/toolbars",
        hint: "Add bars of shortcuts docked to the edge of the screen",
        // `window`, as the other app-frame screens here use: a toolbar is part of
        // the application's own frame, and the baked sets draw no toolbar concept.
        icon: "window",
      },
      {
        // Fresh and permanent -- `SectionPanel` derives this section's icon slot from
        // the id, so renaming it later orphans any uploaded override.
        //
        // Sits in Display Settings rather than at the top level: this screen changes
        // what the navigation *reads*, which is appearance, not what it *contains*.
        // Module Configuration above is the one that decides what exists.
        id: "display-settings-menu-items",
        label: "Menu Items",
        href: "/admin/display-settings/menu-items",
        hint: "Rename any screen in the application, or change the description under it",
        // `grid`, as Dashboard Widgets uses: this is a list of every place in the app.
        icon: "grid",
      },
      {
        // Fresh and permanent -- `SectionPanel` derives this section's icon slot
        // from the id, so renaming it later orphans any uploaded override.
        //
        // Sits beside Border Weight and Chrome Style, which is the group this
        // belongs to: all three decide how a surface's edge is drawn. This one
        // replaces that edge with a picture rather than tuning the drawn one.
        id: "display-settings-card-frames",
        label: "Card Frames",
        href: "/admin/display-settings/card-frames",
        hint: "Use a picture as the border and background of a card",
        // `window`, as Border Weight and Chrome Style use: this is the app's
        // own frame, and the baked icon sets draw no frame concept.
        icon: "window",
      },
      {
        // Fresh and permanent -- `SectionPanel` derives this section's icon slot
        // from the id, so renaming it later orphans any uploaded override.
        //
        // Sits next to Chrome Style: the two together are "how the app's frame
        // looks", and a reader tuning one usually wants the other.
        id: "display-settings-borders",
        label: "Border Weight",
        href: "/admin/display-settings/borders",
        hint: "Set how thick the application's borders are drawn",
        // `window`, as Chrome Style and Application Configuration use: this is
        // the app's own frame, and the baked sets draw no border concept.
        icon: "window",
      },
      {
        // Fresh and permanent, like its two siblings below -- `SectionPanel` derives
        // this section's icon slot from the id, so renaming it later orphans any
        // uploaded override.
        id: "display-settings-chrome",
        label: "Chrome Style",
        href: "/admin/display-settings/chrome",
        hint: "Set the border treatment for the header and the navigation tree",
        // `window`, as Application Configuration and Floating Components use: this
        // is the app's own frame, and the baked icon sets draw no bevel concept.
        icon: "window",
      },
      {
        // Also fresh and permanent -- `SectionPanel` derives this section's icon slot
        // from it, so renaming it later orphans any uploaded override.
        id: "display-settings-scratchpad",
        label: "Scratchpad Categories",
        href: "/admin/display-settings/scratchpad",
        hint: "Set the tabs the Scratchpad shows, for everyone",
        // `note` -- a sticky note with the corner turned up, which is what a scratchpad
        // is. Unlike its two siblings above, this subject the baked sets actually draw.
        icon: "note",
      },
    ],
  },
  {
    id: "user-management",
    label: "User Management",
    href: "/admin/user-management",
    hint: "Manage users, roles, and module access",
    icon: "users",
  },
  {
    id: "daily-quote",
    label: "Daily Quote",
    href: "/admin/daily-quote",
    hint: "Manage the inspirational quotes shown on the home screen",
    icon: "quote",
    children: [
      {
        // The listing screen is also what the parent's `href` points at, but a
        // group heading in `SectionPanel` renders as a disclosure button and drops
        // its href -- so without this child the screen was reachable only from the
        // home dashboard's Daily Quote widget. Listed first: it is the section's
        // landing page, and Add/Import are actions taken from it.
        //
        // The id is permanent -- `SectionPanel` derives this row's icon slot from
        // it, so renaming it later orphans any uploaded override.
        id: "daily-quote-list",
        label: "All Quotes",
        href: "/admin/daily-quote",
        hint: "Browse, edit and delete every quote in the collection",
        // `quote`, same as the parent: the listing is the section, and the same
        // subject in both places should read as the same thing.
        icon: "quote",
      },
      {
        id: "daily-quote-add",
        label: "Add Quote",
        href: "/admin/daily-quote/add",
        hint: "Add a single quote by hand",
        icon: "plus",
      },
      {
        id: "daily-quote-import",
        label: "Import from Newsletter",
        href: "/admin/daily-quote/import",
        hint: "Paste a 3-2-1 issue and import the quotes it contains",
        icon: "newspaper",
      },
    ],
  },
  {
    // A top-level entry rather than a child of Display Settings, unlike Scratchpad
    // Categories. The distinction is what the screen administers: the scratchpad's tabs
    // are chrome for a floating window, where these lists are *content* the household
    // works from every day — the same kind of thing as Daily Quote above, and arranged
    // beside it.
    //
    // The id is permanent -- `SectionPanel` derives this row's icon slot from it, so
    // renaming it later orphans any uploaded override.
    id: "todo-lists",
    label: "TODO Lists",
    href: "/admin/todo",
    hint: "Add, rename, reorder and remove the household's TODO lists",
    // `clipboard`, matching the Tools section this administers -- the same subject in
    // both places should read as the same thing.
    icon: "clipboard",
  },
  {
    // A heading only, like `configuration` and `display-settings` above: the
    // three screens live here and there is no Locations page to link to.
    //
    // All four ids are permanent -- `SectionPanel` derives each icon slot from
    // the id, so renaming one later orphans any uploaded override.
    //
    // Administration rather than a module, because the places belong to no
    // module: they are meant to be picked from several (migration 0140). The
    // Journal keeps its own Location Manager until its tables are phased out.
    id: "locations",
    label: "Locations",
    icon: "pin",
    children: [
      {
        id: "locations-manager",
        label: "Location Manager",
        href: "/admin/locations/manager",
        hint: "Saved places you can pick from across the application",
        icon: "pin",
      },
      // No "Location Map" section: it was this same library, the same filters
      // and the same rows, differing only in that the map led. It folded into
      // the Manager as a Map size control (Compact / Tall / Hidden) rather than
      // staying a route that re-listed the same places.
      {
        id: "locations-metadata",
        label: "Location Meta Data",
        href: "/admin/locations/metadata",
        hint: "Categories and tags for places -- what a place *is*",
        // `shapes`, echoing the modules' Meta Data sections: the same idea (the
        // managed category and tag lists) applied to places.
        icon: "shapes",
      },
    ],
  },
  {
    // Fresh and permanent -- `SectionPanel` derives this section's icon slot from
    // the id (`admin_section_system_messages`), so renaming it later orphans any
    // uploaded override.
    //
    // **One node where there were three.** Security, System Log and Message Queue
    // were three sibling screens; they are now three tabs behind this one entry.
    // Reading them as a group is the point -- a failed sign-in, the lines the code
    // wrote around it and the notice it filed are three views of one event, and
    // three nav entries made that a three-click comparison.
    //
    // Background Tasks below deliberately did NOT fold in: it answers "did each job
    // run", a scheduler question rather than a log one.
    //
    // The three old ids (`security`, `system-log`, `messages`) are gone from this
    // list but still registered as menu items -- see `menu-item-source.ts`, which
    // appends them as aliases so toolbar rows saved against them keep working.
    id: "system-messages",
    label: "System Messages",
    href: "/admin/system-messages",
    hint: "Sign-ins, what the application logged, and the message queue",
    // `shield`, inherited from the Security entry this replaces: it is the first of
    // the three tabs and the one a reader comes here for most often.
    icon: "shield",
  },
  {
    id: "background-tasks",
    label: "Background Tasks",
    href: "/admin/background-tasks",
    hint: "What the server runs on a timer, and when each job last ran",
    // `history`, not `clock` -- there is no clock glyph in the baked icon sets, and
    // this screen is a run log as much as a scheduler. Present in every set.
    icon: "history",
  },
  {
    id: "sql-explorer",
    label: "SQL Explorer",
    href: "/admin/sql-explorer",
    hint: "Run read-only or ad-hoc SQL against the application database",
    icon: "database",
  },
  {
    // Fresh and permanent -- `SectionPanel` derives this section's icon slot from the
    // id (`admin_section_code_tester`), so renaming it later orphans any uploaded icon.
    id: "code-tester",
    label: "Code Tester",
    href: "/admin/code-tester",
    hint: "Try out experiments, such as timing a photo resize on the server",
    icon: "flash",
  },
  {
    id: "about",
    label: "About",
    href: "/admin/about",
    hint: "Version, system information, and the project's change log",
    icon: "info",
  },
];
