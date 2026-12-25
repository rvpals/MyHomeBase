import { describe, expect, it } from "vitest";
import { menuLayout, splitMenuNodes, type MenuNode, type MenuPoint } from "./menu-layout";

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

  it("stacks extra lead entries before the headings", () => {
    const layout = menuLayout({ leadCount: 3, groupSizes: [2], compact: false });
    expect(xy(layout.lead[2])).toEqual({ x: 104, y: 92 });
    expect(xy(layout.groups[0].heading)).toEqual({ x: 104, y: 144 });
  });

  it("falls back to a phone width before the button is measured", () => {
    const layout = menuLayout({ leadCount: 1, groupSizes: [1, 1], compact: true });
    expect(xy(layout.lead[0])).toEqual({ x: 36 - 260, y: 58 });
  });
});
