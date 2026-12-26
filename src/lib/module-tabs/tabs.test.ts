import { describe, expect, it } from "vitest";
import {
  PINNED_TAB_KEY,
  closeTab,
  initialTabState,
  matchLocation,
  moveTab,
  parseStoredTabs,
  serializeTabs,
  syncLocation,
  type TabRoute,
  type TabState,
} from "./tabs";

const ROOT = "/modules/documents";
const ROUTES: TabRoute[] = [
  { id: "tree", path: `${ROOT}/tree` },
  { id: "keywords", path: `${ROOT}/keywords` },
  { id: "new", path: `${ROOT}/new`, returnsToOpener: true },
  { id: "edit", path: `${ROOT}/edit`, keyParam: "edit", returnsToOpener: true },
];

/** Walks the reader to a URL, as the tab bar does on every navigation. */
function visit(state: TabState, url: string): TabState {
  const [pathname, search = ""] = url.split("?");
  return syncLocation(state, ROUTES, matchLocation(ROUTES, ROOT, pathname, search), url);
}

describe("matchLocation", () => {
  it("maps the module root to the pinned tab", () => {
    expect(matchLocation(ROUTES, ROOT, ROOT, "search=tax")).toEqual({
      key: PINNED_TAB_KEY,
      routeId: PINNED_TAB_KEY,
    });
  });

  it("keys a keyParam route by its value, and by the bare id without one", () => {
    expect(matchLocation(ROUTES, ROOT, `${ROOT}/edit`, "edit=12")?.key).toBe("edit:12");
    expect(matchLocation(ROUTES, ROOT, `${ROOT}/edit`, "")?.key).toBe("edit");
  });

  it("returns undefined for a path that is none of the module's tabs", () => {
    expect(matchLocation(ROUTES, ROOT, "/modules/clips", "")).toBeUndefined();
    expect(matchLocation(ROUTES, ROOT, `${ROOT}/nope`, "")).toBeUndefined();
  });

  describe("prefix routes (a record's own page)", () => {
    const J = "/modules/journal";
    const JOURNAL_ROUTES: TabRoute[] = [
      { id: "entries", path: `${J}/entries` },
      { id: "entry", path: `${J}/entries`, match: "prefix", returnsToOpener: true },
    ];

    it("leaves the prefix's own path to the section that owns it", () => {
      expect(matchLocation(JOURNAL_ROUTES, J, `${J}/entries`, "")?.key).toBe("entries");
    });

    it("matches one segment under it as one tab, whatever the record", () => {
      expect(matchLocation(JOURNAL_ROUTES, J, `${J}/entries/12`, "")).toEqual({ key: "entry", routeId: "entry" });
      expect(matchLocation(JOURNAL_ROUTES, J, `${J}/entries/40`, "")?.key).toBe("entry");
    });

    it("matches neither an empty segment nor a deeper path", () => {
      expect(matchLocation(JOURNAL_ROUTES, J, `${J}/entries/`, "")).toBeUndefined();
      expect(matchLocation(JOURNAL_ROUTES, J, `${J}/entries/12/photos`, "")).toBeUndefined();
    });

    it("moves the one tab as the reader pages through records, and closes back to its opener", () => {
      const step = (state: TabState, url: string) =>
        syncLocation(state, JOURNAL_ROUTES, matchLocation(JOURNAL_ROUTES, J, url, ""), url);
      let state = step(initialTabState(J), `${J}/entries`);
      state = step(state, `${J}/entries/12`);
      state = step(state, `${J}/entries/13`);
      expect(state.tabs.map((tab) => [tab.key, tab.href])).toEqual([
        ["main", J],
        ["entries", `${J}/entries`],
        ["entry", `${J}/entries/13`],
      ]);
      expect(closeTab(state, "entry").navigateTo).toBe(`${J}/entries`);
    });
  });
});

describe("syncLocation", () => {
  it("opens a tab for a new location and activates it", () => {
    const state = visit(initialTabState(ROOT), `${ROOT}/tree`);
    expect(state.tabs.map((tab) => tab.key)).toEqual(["main", "tree"]);
    expect(state.activeKey).toBe("tree");
  });

  it("does not duplicate an open tab, and remembers its latest href", () => {
    let state = visit(initialTabState(ROOT), `${ROOT}/tree`);
    state = visit(state, ROOT);
    state = visit(state, `${ROOT}/tree?category=Tax`);
    expect(state.tabs).toHaveLength(2);
    expect(state.tabs[1].href).toBe(`${ROOT}/tree?category=Tax`);
    expect(state.activeKey).toBe("tree");
  });

  it("returns the same object when nothing changed", () => {
    const state = visit(initialTabState(ROOT), `${ROOT}/tree`);
    expect(visit(state, `${ROOT}/tree`)).toBe(state);
  });

  it("ignores a location outside the module", () => {
    const state = initialTabState(ROOT);
    expect(visit(state, "/modules/clips")).toBe(state);
  });

  it("records the opener only for a returnsToOpener route", () => {
    let state = visit(initialTabState(ROOT), `${ROOT}/tree`);
    state = visit(state, `${ROOT}/edit?edit=5`);
    expect(state.tabs.find((tab) => tab.key === "edit:5")?.openerKey).toBe("tree");
    state = visit(state, `${ROOT}/keywords`);
    expect(state.tabs.find((tab) => tab.key === "keywords")?.openerKey).toBeUndefined();
  });

  it("does not re-add a suppressed (just closed) tab", () => {
    const state = initialTabState(ROOT);
    const match = matchLocation(ROUTES, ROOT, `${ROOT}/tree`, "");
    expect(syncLocation(state, ROUTES, match, `${ROOT}/tree`, "tree")).toBe(state);
  });
});

describe("closeTab", () => {
  const three = () => visit(visit(initialTabState(ROOT), `${ROOT}/tree`), `${ROOT}/keywords`);

  it("refuses to close the pinned tab", () => {
    const state = three();
    expect(closeTab(state, PINNED_TAB_KEY).state).toBe(state);
  });

  it("changes nothing for an unknown key", () => {
    const state = three();
    expect(closeTab(state, "nope").state).toBe(state);
  });

  it("closes an inactive tab without navigating", () => {
    const result = closeTab(three(), "tree");
    expect(result.state.tabs.map((tab) => tab.key)).toEqual(["main", "keywords"]);
    expect(result.state.activeKey).toBe("keywords");
    expect(result.navigateTo).toBeUndefined();
  });

  it("moves to the right neighbour when the active tab closes", () => {
    let state = three();
    state = visit(state, `${ROOT}/tree?tag=policy`);
    const result = closeTab(state, "tree");
    expect(result.state.activeKey).toBe("keywords");
    expect(result.navigateTo).toBe(`${ROOT}/keywords`);
  });

  it("falls back to the left neighbour for the last tab", () => {
    const result = closeTab(three(), "keywords");
    expect(result.state.activeKey).toBe("tree");
    expect(result.navigateTo).toBe(`${ROOT}/tree`);
  });

  it("returns an editor to the tab that opened it", () => {
    let state = three();
    state = visit(state, `${ROOT}/tree?category=Tax`);
    state = visit(state, `${ROOT}/new`);
    state = visit(state, `${ROOT}/keywords`);
    state = visit(state, `${ROOT}/new`);
    const result = closeTab(state, "new");
    expect(result.navigateTo).toBe(`${ROOT}/tree?category=Tax`);
  });

  it("uses the neighbour rule when the opener has since been closed", () => {
    let state = visit(initialTabState(ROOT), `${ROOT}/tree`);
    state = visit(state, `${ROOT}/new`);
    state = closeTab(state, "tree").state;
    const result = closeTab(state, "new");
    expect(result.navigateTo).toBe(ROOT);
  });
});

describe("parseStoredTabs", () => {
  it("round-trips a serialized list", () => {
    const state = visit(visit(initialTabState(ROOT), `${ROOT}/tree`), `${ROOT}/edit?edit=3`);
    expect(parseStoredTabs(serializeTabs(state), ROUTES, ROOT)).toEqual(state);
  });

  it("returns a fresh list for missing, broken or wrong-shaped input", () => {
    expect(parseStoredTabs(null, ROUTES, ROOT)).toEqual(initialTabState(ROOT));
    expect(parseStoredTabs("{not json", ROUTES, ROOT)).toEqual(initialTabState(ROOT));
    expect(parseStoredTabs('{"tabs":"x"}', ROUTES, ROOT)).toEqual(initialTabState(ROOT));
  });

  it("drops unknown routes, foreign hrefs and duplicates, and keeps main first", () => {
    const raw = JSON.stringify({
      tabs: [
        { key: "tree", routeId: "tree", href: `${ROOT}/tree` },
        { key: "gone", routeId: "gone", href: `${ROOT}/gone` },
        { key: "keywords", routeId: "keywords", href: "/modules/clips" },
        { key: "tree", routeId: "tree", href: `${ROOT}/tree?x=1` },
      ],
      activeKey: "gone",
    });
    const state = parseStoredTabs(raw, ROUTES, ROOT);
    expect(state.tabs.map((tab) => tab.key)).toEqual(["main", "tree"]);
    expect(state.activeKey).toBe(PINNED_TAB_KEY);
  });

  it("keeps the pinned tab's remembered filters", () => {
    const raw = JSON.stringify({
      tabs: [{ key: "main", routeId: "main", href: `${ROOT}?search=tax` }],
      activeKey: "main",
    });
    expect(parseStoredTabs(raw, ROUTES, ROOT).tabs[0].href).toBe(`${ROOT}?search=tax`);
  });
});

describe("moveTab", () => {
  // main, tree, keywords, edit:12 — with keywords active.
  function fourTabs(): TabState {
    let state = initialTabState(ROOT);
    for (const url of [`${ROOT}/tree`, `${ROOT}/edit?edit=12`, `${ROOT}/keywords`]) state = visit(state, url);
    return moveTab(state, "keywords", 2);
  }
  const keys = (state: TabState) => state.tabs.map((tab) => tab.key);

  it("moves a tab to the given position, keeping the active tab and every href", () => {
    const state = fourTabs();
    expect(keys(state)).toEqual(["main", "tree", "keywords", "edit:12"]);
    const moved = moveTab(state, "edit:12", 1);
    expect(keys(moved)).toEqual(["main", "edit:12", "tree", "keywords"]);
    expect(moved.activeKey).toBe("keywords");
    expect(moved.tabs.find((tab) => tab.key === "edit:12")).toEqual(
      state.tabs.find((tab) => tab.key === "edit:12"),
    );
    expect(keys(moveTab(state, "tree", 3))).toEqual(["main", "keywords", "edit:12", "tree"]);
  });

  it("never moves the pinned tab, and never puts anything in front of it", () => {
    const state = fourTabs();
    expect(moveTab(state, PINNED_TAB_KEY, 3)).toBe(state);
    expect(keys(moveTab(state, "keywords", 0))).toEqual(["main", "keywords", "tree", "edit:12"]);
    expect(keys(moveTab(state, "keywords", -5))).toEqual(["main", "keywords", "tree", "edit:12"]);
  });

  it("clamps past the end and leaves the list alone for a no-op or an unknown key", () => {
    const state = fourTabs();
    expect(keys(moveTab(state, "tree", 99))).toEqual(["main", "keywords", "edit:12", "tree"]);
    expect(moveTab(state, "tree", 1)).toBe(state);
    expect(moveTab(state, "nope", 1)).toBe(state);
    expect(moveTab(state, "tree", Number.NaN)).toBe(state);
  });
});
