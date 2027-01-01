import type { SectionNode } from "@/components/section-panel";

// Administration's screens, in menu order (new_module_ui.md; mockup
// docs/mockups/admin-one-screen-menu.html, option B, chosen 2026-12-31).
//
// Read three ways: the one-screen menu and tabs (`admin/layout.tsx`, through
// `splitMenuNodes`), the navigation tree's Administration heading on the classic home
// (`admin-tree-module.ts`), and the menu-item registry (`menu-item-source.ts`).
//
// Shape: six loose screens first (the system screens, which the menu lays across the
// columns row by row), then four groups, one menu column each. A heading has no
// `href`; a node with both an `href` and `children` would be read as a plain link by
// `splitMenuNodes` and its children lost, so don't write one.
//
// **Every id is permanent.** Each derives an icon slot (`admin_section_<id>`, snake
// case) and a menu item id, so renaming one orphans an uploaded icon and any toolbar
// row saved against it. That is why the Display Settings children still say
// `configuration-*`: they were regrouped, not renamed. Labels may change freely.
//
// Retired nodes: the `daily-quote` and `locations` headings (2026-12-31, their slots
// stay registered), and Add Quote / Import from Newsletter, which became editor tabs
// opened from the Daily Quotes screen (re-emitted in `menu-item-source.ts`).
export const adminNav: SectionNode[] = [
  {
    id: "user-management",
    label: "User Management",
    href: "/admin/user-management",
    hint: "Manage users, roles, and module access",
    icon: "users",
  },
  {
    // One node for Security, System Log and Message Queue, which are its three tabs.
    // The three old ids are re-emitted as menu items in `menu-item-source.ts`.
    id: "system-messages",
    label: "System Messages",
    href: "/admin/system-messages",
    hint: "Sign-ins, what the application logged, and the message queue",
    icon: "shield",
  },
  {
    id: "background-tasks",
    label: "Background Tasks",
    href: "/admin/background-tasks",
    hint: "What the server runs on a timer, and when each job last ran",
    // `history`: there is no clock glyph in the baked icon sets.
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
  {
    id: "configuration",
    label: "Configuration",
    hint: "How the application is set up",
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
    // New 2026-12-31: what the household works from (lists, quotes, places), as
    // opposed to how the application is set up or drawn.
    id: "content",
    label: "Content",
    hint: "Lists, quotes and places the household shares",
    icon: "clipboard",
    children: [
      {
        id: "todo-lists",
        label: "TODO Lists",
        href: "/admin/todo",
        hint: "Add, rename, reorder and remove the household's TODO lists",
        icon: "clipboard",
      },
      {
        // Was "All Quotes" under a Daily Quote heading; alone here, the tab needs
        // the fuller name. Add and Import open from this screen as tabs.
        id: "daily-quote-list",
        label: "Daily Quotes",
        href: "/admin/daily-quote",
        hint: "Browse, add, import, edit and delete the quotes shown on the home screen",
        icon: "quote",
      },
      {
        id: "locations-manager",
        label: "Location Manager",
        href: "/admin/locations/manager",
        hint: "Saved places you can pick from across the application",
        icon: "pin",
      },
      {
        id: "locations-metadata",
        label: "Location Meta Data",
        href: "/admin/locations/metadata",
        hint: "Categories and tags for places -- what a place *is*",
        icon: "shapes",
      },
    ],
  },
  {
    // How the application is drawn: theme, glyphs, type and the frame of a surface.
    id: "display-settings",
    label: "Display Settings",
    hint: "How the application looks",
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
        id: "display-settings-script-fonts",
        label: "Script Fonts",
        href: "/admin/display-settings/script-fonts",
        hint: "Choose the handwriting for the Daily Quote and for Journal entries",
        icon: "palette",
      },
      {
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
        id: "display-settings-card-frames",
        label: "Card Frames",
        href: "/admin/display-settings/card-frames",
        hint: "Use a picture as the border and background of a card",
        icon: "window",
      },
      {
        id: "display-settings-borders",
        label: "Border Weight",
        href: "/admin/display-settings/borders",
        hint: "Set how thick the application's borders are drawn",
        icon: "window",
      },
      {
        id: "display-settings-chrome",
        label: "Chrome Style",
        href: "/admin/display-settings/chrome",
        hint: "Set the border treatment for the header and the navigation tree",
        icon: "window",
      },
    ],
  },
  {
    // New 2026-12-31, split from Display Settings: what is on the screen and where,
    // rather than how it is drawn.
    id: "screen-layout",
    label: "Screen Layout",
    hint: "What the screens show, and what floats or docks over them",
    icon: "window",
    children: [
      {
        id: "display-settings-widgets",
        label: "Dashboard Widgets",
        href: "/admin/display-settings/widgets",
        hint: "Choose which cards the home screen shows, and in what order",
        icon: "grid",
      },
      {
        id: "display-settings-floating",
        label: "Floating Components",
        href: "/admin/display-settings/floating",
        hint: "Choose which components may float over the application",
        icon: "window",
      },
      {
        id: "display-settings-toolbars",
        label: "Personal Toolbars",
        href: "/admin/display-settings/toolbars",
        hint: "Add bars of shortcuts docked to the edge of the screen",
        icon: "window",
      },
      {
        id: "display-settings-menu-items",
        label: "Menu Items",
        href: "/admin/display-settings/menu-items",
        hint: "Rename any screen in the application, or change the description under it",
        icon: "grid",
      },
      {
        id: "display-settings-scratchpad",
        label: "Scratchpad Categories",
        href: "/admin/display-settings/scratchpad",
        hint: "Set the tabs the Scratchpad shows, for everyone",
        icon: "note",
      },
    ],
  },
];
