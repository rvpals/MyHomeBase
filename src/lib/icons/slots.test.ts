import { describe, expect, it } from "vitest";
import { GAME_CATALOGUE } from "@/lib/games";
import { MODULE_ICON_NAMES } from "@/lib/modules";
import { TREE_ICON_NAMES } from "./tree-icon-names";
import {
  ICON_SLOTS,
  gameSlotId,
  getIconSlot,
  groupedIconSlots,
  isIconSlotId,
  sectionSlotId,
  tabSlotId,
} from "./slots";


// The `tree`-namespace concepts TreeIcon can draw, mirrored for this test.
//
// `TREE_ICONS` lives in a .tsx that imports React, and nothing under src/lib may import
// react — so this test cannot read it directly without breaking the library boundary.
// (`src/lib/music/browse.test.ts` asserts the same thing for the Music tab strip;
// kept separate because that one is scoped to the concepts Music's browse views use.)
//
// Previously this test kept its own hand-copied list of tree concepts, with a comment
// asking whoever touched the glyph table to update it. That drifted exactly once and
// cost a red gate: `new-journal` shipped with Journal's New Entry section and the copy
// wasn't updated. The names now come from `TREE_ICON_NAMES`, which `tree-icons.tsx`
// checks its glyph table against with `satisfies` — so the compiler keeps them in step
// and this test reads the same source of truth the app does.

describe("ICON_SLOTS", () => {
  it("has no duplicate ids", () => {
    const ids = ICON_SLOTS.map((slot) => slot.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("uses the documented <area>_<kind>_<name> id shape", () => {
    // The ids are persisted, so a typo shipped once is a typo forever (renaming one
    // orphans a user's upload). Pinning the shape here is cheaper than a migration.
    for (const slot of ICON_SLOTS) {
      expect(slot.id, slot.id).toMatch(/^[a-z0-9]+(_[a-z0-9]+)+$/);
    }
  });

  it("gives every slot a label and a group for the admin list", () => {
    for (const slot of ICON_SLOTS) {
      expect(slot.label.length, slot.id).toBeGreaterThan(0);
      expect(slot.group.length, slot.id).toBeGreaterThan(0);
    }
  });

  it("describes where each icon actually is", () => {
    // `label` alone is ambiguous across groups — five modules have a dashboard section,
    // and two admin entries share the palette glyph — so the click path is what makes a
    // row identifiable. Long enough to be a real sentence, not a repeat of the label.
    for (const slot of ICON_SLOTS) {
      expect(slot.where.length, slot.id).toBeGreaterThan(10);
      expect(slot.where, slot.id).not.toBe(slot.label);
    }
  });

  it("names a default concept that exists in the slot's namespace", () => {
    // The whole safety property of slots rests on this: an un-overridden slot must
    // render exactly what the app showed before. A default naming a concept no glyph
    // table has would render blank.
    for (const slot of ICON_SLOTS) {
      if (slot.namespace === "module") {
        expect(MODULE_ICON_NAMES as readonly string[], slot.id).toContain(slot.defaultConcept);
      } else {
        expect(TREE_ICON_NAMES as readonly string[], slot.id).toContain(slot.defaultConcept);
      }
    }
  });
});

describe("getIconSlot", () => {
  it("finds a registered slot", () => {
    expect(getIconSlot("homescreen_card_daily_quote")?.defaultConcept).toBe("quote");
  });

  it("registers the Photo Albums card with the album glyph", () => {
    expect(getIconSlot("homescreen_card_photo_albums")?.defaultConcept).toBe("album");
  });

  it("returns undefined for an unknown id", () => {
    expect(getIconSlot("not_a_real_slot")).toBeUndefined();
  });
});

describe("isIconSlotId", () => {
  it("accepts a registered id and refuses anything else", () => {
    expect(isIconSlotId("homescreen_card_daily_quote")).toBe(true);
    expect(isIconSlotId("homescreen_card_nope")).toBe(false);
    expect(isIconSlotId("")).toBe(false);
  });
});

describe("groupedIconSlots", () => {
  it("buckets slots under their group, in registry order", () => {
    const groups = groupedIconSlots();
    expect(groups.length).toBeGreaterThan(0);
    expect(groups[0].group).toBe("Home screen");
    expect(groups.flatMap((entry) => entry.slots)).toHaveLength(ICON_SLOTS.length);
  });
});

describe("sectionSlotId", () => {
  it("derives the registered id from a namespace and section slug", () => {
    expect(sectionSlotId("expense", "main")).toBe("expense_section_main");
    expect(sectionSlotId("journal", "templates")).toBe("journal_section_templates");
  });

  it("converts kebab slugs to snake, since slot ids are snake throughout", () => {
    // Expense's slugs are the hyphenated ones, and admin's nav ids are all kebab.
    expect(sectionSlotId("expense", "meta-data")).toBe("expense_section_meta_data");
    expect(sectionSlotId("expense", "transaction-rules")).toBe(
      "expense_section_transaction_rules",
    );
    expect(sectionSlotId("admin", "configuration-modules")).toBe(
      "admin_section_configuration_modules",
    );
  });

  it("resolves to a real slot for every section the panel actually renders", () => {
    // The load-bearing test for the whole section-nav batch. `SectionPanel` derives slot
    // ids from data, so a renamed section slug does not throw — it silently stops matching
    // its override. Enumerating the real section lists here is what catches that.
    const sections: Record<string, string[]> = {
      stock: [
        "main", "positions", "transactions", "accounts", "watch-test",
        "charts", "heat-map", "tax-lots", "t-bill", "ai-export", "import", "settings",
      ],
      // No "log" — Log is the second tab of Entries now, not a panel row. Its
      // slot (`journal_section_log`) is still registered and still rendered, on
      // the tab label rather than in the panel.
      journal: [
        "main", "new-entry", "entries", "calendar", "topics", "report", "import",
        "calendar-import", "review-data", "recycle-bin",
        "configuration", "templates", "metadata", "home-screen",
        // Migration 0141 retired the journal's own location library and moved it
        // to Admin, where the three screens live under `admin_section_location*`
        // -- deliberately different ids, so an icon uploaded for the old journal
        // sections does not silently reappear there.
        //
        // "saved-locations" (migration 0151) is a *reader* of that Admin library,
        // not a return of it: it lists the saved places and counts the entries
        // written at each. Its slug is deliberately not "locations" for the same
        // id-collision reason -- it derives `journal_section_saved_locations`.
        "saved-locations",
        "configuration-group", "import-group",
      ],
      expense: [
        "main", "transactions", "meta-data", "charts", "credit-card-usage",
        "import", "transaction-rules", "settings",
      ],
      // The two `-group` ids are the tree's group headings (Attendance, Exam), which
      // `SectionPanel` derives a slot for exactly as it does for a real row. Renamed
      // from `attendance` by migration 0143.
      classroom: [
        "main", "rosters", "classes", "actions", "edit", "report", "configuration",
        "exam", "exam-maker", "exam-grader", "attendance-group", "exam-group",
      ],
      csv: ["main", "configuration"],
      games: ["main", "scores", "configuration"],
      music: ["main", "magic", "player", "queue", "scan", "configuration"],
      gallery: ["main", "favorites", "albums", "magic-list", "picture-browser", "exhibitions"],
      tools: ["main", "todo", "sqlite-browser", "csv-browser", "file-center", "video-library-prep"],
      // The three `-group` ids are the tree's group headings (Recipes, HSA Tracker,
      // Home Products), which `SectionPanel` derives a slot for exactly as it does for
      // a real row.
      household: [
        "main", "recipes", "recipes-import", "hsa", "products", "products-import",
        "products-metadata", "configuration", "recipes-group", "hsa-group", "products-group",
      ],
      // `clips_linked_badge` is deliberately absent: it is not a section, so
      // `sectionSlotId` does not derive it. It is asserted on its own below.
      clips: ["main", "metadata", "recycled", "configuration"],
      // `new` and `edit` are deliberately absent: they are routes the editor opens
      // at, not nav destinations, so no slot is derived for them.
      documents: ["main", "metadata", "configuration"],
      // Note the underscore: the namespace is `code_library`, not the `code-library`
      // slug, because `sectionSlotId` does not replace hyphens in the namespace.
      // `CODE_LIBRARY_ICON_NAMESPACE` is what the shell passes, and this asserts the
      // two agree.
      code_library: ["main", "metadata", "recycled"],
      // Underscored for the same reason. `new` and `edit` are editor routes, not sections.
      // The `-group` ids are the group headings, slotted like Household's.
      video_library: [
        "main", "favorites", "albums", "tree", "keywords", "intake", "intake-with-metadata", "templates", "metadata", "review", "recycled",
        "configuration", "watch-group", "manage-group",
      ],
      admin: [
        "configuration", "configuration-modules", "configuration-application",
        // Under the Display Settings group, but the ids stayed `configuration-*` so
        // existing icon overrides kept matching.
        "display-settings",
        "configuration-themes", "configuration-icons", "configuration-texture",
        "display-settings-widgets", "display-settings-floating", "display-settings-scratchpad",
        "display-settings-menu-items", "display-settings-toolbars",
        "display-settings-borders", "display-settings-chrome",
        "user-management",
        "daily-quote", "daily-quote-list", "daily-quote-add", "daily-quote-import",
        "todo-lists",
        // `security`, `system-log` and `messages` no longer appear in `adminNav` —
        // they folded into `system-messages` as tabs — but their slots are kept
        // registered on purpose, because a personal toolbar row saved against one
        // still addresses it. Asserted here so a later cleanup that deletes them
        // fails loudly instead of silently orphaning those rows.
        "system-messages", "security", "system-log", "messages",
        "background-tasks", "sql-explorer", "code-tester", "about",
      ],
    };

    for (const [namespace, slugs] of Object.entries(sections)) {
      for (const slug of slugs) {
        const id = sectionSlotId(namespace, slug);
        expect(getIconSlot(id), `${namespace}/${slug} -> ${id}`).toBeDefined();
      }
    }
  });

  it("registers the Clips attachment badge, which is not a section", () => {
    // Named rather than derived: the badge renders on a *journal* entry, so no
    // section slug produces it and the loop above cannot cover it. Asserted here so
    // the id stays as load-bearing as the section ones — it is persisted in any
    // uploaded override exactly the same way.
    expect(getIconSlot("clips_linked_badge")).toBeDefined();
  });
});

describe("tabSlotId", () => {
  it("derives the registered id for every Music Library view tab", () => {
    // Same silent-failure risk as sections: the tab strip renders from
    // LIBRARY_VIEW_ICONS, so a renamed view slug stops matching its override quietly.
    const views = [
      "all-songs", "artists", "albums", "genres", "playlists",
      "most-played", "years", "folders", "folder-tree",
    ];
    for (const view of views) {
      const id = tabSlotId("music", view);
      expect(getIconSlot(id), `music/${view} -> ${id}`).toBeDefined();
    }
  });

  it("converts kebab view slugs to snake", () => {
    expect(tabSlotId("music", "all-songs")).toBe("music_tab_all_songs");
    expect(tabSlotId("music", "folder-tree")).toBe("music_tab_folder_tree");
  });
});

describe("gameSlotId", () => {
  it("derives a registered id for every game in the catalogue", () => {
    // The Arcade derives a card's slot from its catalogue key, so the same silent
    // failure applies as for sections and tabs. Read from GAME_CATALOGUE rather than a
    // hardcoded list, so adding a game fails here until it has a slot — a card with a
    // missing slot renders no icon at all, which is easy to miss in review.
    for (const game of GAME_CATALOGUE) {
      const id = gameSlotId(game.key);
      expect(getIconSlot(id), `${game.key} -> ${id}`).toBeDefined();
    }
  });

  it("converts kebab game keys to snake", () => {
    expect(gameSlotId("sudoku")).toBe("games_card_sudoku");
    expect(gameSlotId("arrow-clearing-hard")).toBe("games_card_arrow_clearing_hard");
  });

  it("does not choke on a game key that never had a slot", () => {
    // A score outlives its game leaving the catalogue, so the Scores grid can ask for
    // a key that was never registered. That must be undefined, not a throw.
    expect(getIconSlot(gameSlotId("withdrawn-game"))).toBeUndefined();
  });
});

describe("wiring", () => {
  it("has every registered slot wired to a call site", () => {
    // The admin list marks an unwired slot "uploads won't show yet". That label must stay
    // truthful: if a slot is added ahead of its call site, this fails until it is wired or
    // the flag is dropped deliberately.
    const unwired = ICON_SLOTS.filter((slot) => !slot.wired).map((slot) => slot.id);
    expect(unwired).toEqual([]);
  });
});
