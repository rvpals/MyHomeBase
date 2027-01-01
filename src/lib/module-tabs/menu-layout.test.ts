import { describe, expect, it } from "vitest";
import { accordionLayout, menuLayout, splitMenuNodes, type MenuNode, type MenuPoint } from "./menu-layout";

const node = (id: string): MenuNode => ({ id, label: id.toUpperCase(), href: `/m/${id}`, icon: "grid" });

/** Back to x/y, so the column tests read as positions on screen. */
function xy({ angle, radius }: MenuPoint): { x: number; y: number } {
  const radians = (angle * Math.PI) / 180;
  return { x: Math.round(radius * Math.cos(radians)), y: Math.round(radius * Math.sin(radians)) };
}

describe("splitMenuNodes", () => {
  it("keeps a flat list flat and drops the home section", () => {
    const split = splitMenuNodes([node("main"), node("tree"), node("keywords")], "main");
    expect(split.groups).toEqual([]);
    expect(split.items.map((item) => item.id)).toEqual(["tree", "keywords"]);
    expect(split.links.map((item) => item.id)).toEqual(["tree", "keywords"]);
  });

  it("turns headings into groups and drops home from inside a group", () => {
    const split = splitMenuNodes(
      [
        { id: "watch-group", label: "Watch", icon: "player", children: [node("main"), node("shorts"), node("tree")] },
        { id: "manage-group", label: "Manage", children: [node("intake")] },
        node("loose"),
      ],
      "main",
    );
    expect(split.items.map((item) => item.id)).toEqual(["loose"]);
    expect(split.groups.map((group) => [group.id, group.items.map((item) => item.id)])).toEqual([
      ["watch-group", ["shorts", "tree"]],
      ["manage-group", ["intake"]],
    ]);
    expect(split.links.map((item) => item.id)).toEqual(["loose", "shorts", "tree", "intake"]);
  });

  it("drops a group left empty and a heading nested inside a group", () => {
    const split = splitMenuNodes(
      [
        { id: "home-group", label: "Home", children: [node("main")] },
        { id: "outer", label: "Outer", children: [{ id: "inner", label: "Inner", children: [node("x")] }, node("y")] },
      ],
      "main",
    );
    expect(split.groups.map((group) => group.id)).toEqual(["outer"]);
    expect(split.groups[0].items.map((item) => item.id)).toEqual(["y"]);
  });
});

describe("menuLayout", () => {
  it("keeps the pilot's spiral and drop for a flat list", () => {
    const desktop = menuLayout({ leadCount: 3, groupSizes: [], compact: false });
    expect(desktop.shape).toBe("spiral");
    expect(desktop.lead).toEqual([
      { angle: 0, radius: 104 },
      { angle: 13, radius: 136 },
      { angle: 26, radius: 168 },
    ]);
    const compact = menuLayout({ leadCount: 2, groupSizes: [], compact: true });
    expect(compact.shape).toBe("drop");
    expect(compact.lead).toEqual([
      { angle: 90, radius: 58 },
      { angle: 90, radius: 104 },
    ]);
  });

  it("lays groups out as side-by-side columns on desktop", () => {
    const layout = menuLayout({ leadCount: 1, groupSizes: [8, 6], compact: false });
    expect(layout.shape).toBe("columns");
    expect(xy(layout.lead[0])).toEqual({ x: 104, y: 0 });
    expect(xy(layout.groups[0].heading)).toEqual({ x: 104, y: 52 });
    expect(xy(layout.groups[0].items[0])).toEqual({ x: 104, y: 92 });
    expect(xy(layout.groups[0].items[7])).toEqual({ x: 104, y: 414 });
    expect(xy(layout.groups[1].heading)).toEqual({ x: 344, y: 52 });
    expect(layout.groups[1].items).toHaveLength(6);
    expect(layout.labelMax).toBe(180);
  });

  it("lines compact columns up with the screen, not the button", () => {
    const layout = menuLayout({
      leadCount: 1,
      groupSizes: [8, 6],
      compact: true,
      viewport: { buttonX: 250, width: 390 },
    });
    // Column 0's dot centre at 16 + 20 = 36 on screen; column 1's at 16 + 179 + 20 = 215.
    expect(xy(layout.lead[0])).toEqual({ x: 36 - 250, y: 58 });
    expect(xy(layout.groups[0].heading)).toEqual({ x: 36 - 250, y: 110 });
    expect(xy(layout.groups[1].items[0])).toEqual({ x: 215 - 250, y: 150 });
    expect(layout.labelMax).toBe(121);
  });

  it("stacks extra lead entries before the headings when there is one column", () => {
    const layout = menuLayout({ leadCount: 3, groupSizes: [2], compact: false });
    expect(xy(layout.lead[2])).toEqual({ x: 104, y: 92 });
    expect(xy(layout.groups[0].heading)).toEqual({ x: 104, y: 144 });
  });

  it("fills the lead across the columns row by row (the Journal: 6 loose, groups of 5 and 4)", () => {
    const layout = menuLayout({ leadCount: 6, groupSizes: [5, 4], compact: false });
    expect(layout.lead.map(xy)).toEqual([
      { x: 104, y: 0 },
      { x: 344, y: 0 },
      { x: 104, y: 46 },
      { x: 344, y: 46 },
      { x: 104, y: 92 },
      { x: 344, y: 92 },
    ]);
    // Three lead rows, then the headings: 2 × 46 + 52.
    expect(xy(layout.groups[0].heading)).toEqual({ x: 104, y: 144 });
    expect(xy(layout.groups[1].heading)).toEqual({ x: 344, y: 144 });
    expect(xy(layout.groups[0].items[4])).toEqual({ x: 104, y: 368 });

    const compact = menuLayout({
      leadCount: 6,
      groupSizes: [5, 4],
      compact: true,
      viewport: { buttonX: 250, width: 390 },
    });
    expect(xy(compact.lead[1])).toEqual({ x: 215 - 250, y: 58 });
    expect(xy(compact.groups[0].heading)).toEqual({ x: 36 - 250, y: 58 + 2 * 46 + 52 });
  });

  it("puts the headings on the first row when there is no lead (Video Library, Investments)", () => {
    const layout = menuLayout({ leadCount: 0, groupSizes: [8, 6, 3], compact: false });
    expect(layout.lead).toEqual([]);
    expect(xy(layout.groups[0].heading)).toEqual({ x: 104, y: 0 });
    expect(xy(layout.groups[2].heading)).toEqual({ x: 584, y: 0 });
    expect(xy(layout.groups[0].items[0])).toEqual({ x: 104, y: 40 });

    const compact = menuLayout({
      leadCount: 0,
      groupSizes: [6, 5],
      compact: true,
      viewport: { buttonX: 250, width: 390 },
    });
    // Just below the button, where the first lead row would have been.
    expect(xy(compact.groups[1].heading)).toEqual({ x: 215 - 250, y: 58 });
  });

  it("keeps a flat menu with no entries empty rather than failing", () => {
    expect(menuLayout({ leadCount: 0, groupSizes: [], compact: false }).lead).toEqual([]);
  });

  it("falls back to a phone width before the button is measured", () => {
    const layout = menuLayout({ leadCount: 1, groupSizes: [1, 1], compact: true });
    expect(xy(layout.lead[0])).toEqual({ x: 36 - 260, y: 58 });
  });
});

describe("accordionLayout", () => {
  const viewport = { buttonX: 300, width: 390 };

  it("lists the lead, then every heading, with nothing open", () => {
    const layout = accordionLayout({ leadCount: 2, groupSizes: [3, 4], openGroup: null, viewport });
    expect(layout.shape).toBe("accordion");
    expect(layout.lead.map(xy)).toEqual([
      { x: 36 - 300, y: 58 },
      { x: 36 - 300, y: 104 },
    ]);
    expect(layout.groups.map((group) => xy(group.heading))).toEqual([
      { x: 36 - 300, y: 150 },
      { x: 36 - 300, y: 196 },
    ]);
    expect(layout.groups.every((group) => group.items.length === 0)).toBe(true);
  });

  it("opens one group's items, indented, and pushes the later headings down", () => {
    const layout = accordionLayout({ leadCount: 0, groupSizes: [2, 1], openGroup: 0, viewport });
    expect(layout.groups[0].items.map(xy)).toEqual([
      { x: 60 - 300, y: 104 },
      { x: 60 - 300, y: 150 },
    ]);
    expect(xy(layout.groups[1].heading)).toEqual({ x: 36 - 300, y: 196 });
    expect(layout.groups[1].items).toEqual([]);
  });

  it("gives labels the screen's width, less margins, dot and indent", () => {
    const layout = accordionLayout({ leadCount: 1, groupSizes: [1], openGroup: null, viewport });
    expect(layout.labelMax).toBe(390 - 32 - 50 - 8 - 24);
  });

  it("treats an out-of-range open group as all closed, and falls back before measuring", () => {
    const layout = accordionLayout({ leadCount: 0, groupSizes: [2], openGroup: 5 });
    expect(layout.groups[0].items).toEqual([]);
    expect(xy(layout.groups[0].heading)).toEqual({ x: 36 - 260, y: 58 });
  });
});
