// The spin-out menu's contents and geometry (new_module_ui.md, §3).
//
// Two jobs, both pure:
//   - `splitMenuNodes` turns a module's section nodes (flat, or grouped under headings
//     that have no href) into what the menu draws and what the tab bar can open.
//   - `menuLayout` places every entry: the spiral for a short flat list (the pilot's
//     shape, unchanged), or one column per group when the module has groups.
//
// Positions are polar (degrees, pixels) from the menu button's centre, because the CSS
// spins each item out along that angle. Columns are laid out as x/y and converted.

/** A section node as a module's shell describes it. No href means a group heading. */
export interface MenuNode {
  id: string;
  label: string;
  href?: string;
  hint?: string;
  icon?: string;
  children?: MenuNode[];
}

/** One destination in the menu. */
export interface MenuLink {
  id: string;
  label: string;
  href: string;
  hint?: string;
  icon?: string;
  /**
   * An icon slot to draw instead of `<namespace>_section_<id>`, for a destination that
   * is not one of the module's own sections (the one-screen home's systems, which use
   * `homescreen_system_<id>`). Omit it and nothing changes.
   */
  slotId?: string;
}

/** A group heading and the destinations under it. */
export interface MenuGroup {
  id: string;
  label: string;
  hint?: string;
  icon?: string;
  items: MenuLink[];
}

export interface SplitMenu {
  /** Destinations outside any group, in order. */
  items: MenuLink[];
  /** Groups with at least one destination, in order. */
  groups: MenuGroup[];
  /** Every destination, flattened in menu order: what the tab bar can open. */
  links: MenuLink[];
}

function toLink(node: MenuNode & { href: string }): MenuLink {
  return { id: node.id, label: node.label, href: node.href, hint: node.hint, icon: node.icon };
}

/**
 * Sorts a module's section nodes into menu entries.
 *
 * `homeId` (the pinned tab) is never a menu item, wherever it sits, a group included.
 * A group left with nothing in it is dropped rather than drawn as an empty heading.
 * One level of grouping only: a heading nested inside a group has nowhere to go.
 */
export function splitMenuNodes(nodes: readonly MenuNode[], homeId: string): SplitMenu {
  const isLink = (node: MenuNode): node is MenuNode & { href: string } =>
    node.href !== undefined && node.id !== homeId;

  const items: MenuLink[] = [];
  const groups: MenuGroup[] = [];
  for (const node of nodes) {
    if (node.children && node.href === undefined) {
      const children = node.children.filter(isLink).map(toLink);
      if (children.length > 0) {
        groups.push({ id: node.id, label: node.label, hint: node.hint, icon: node.icon, items: children });
      }
    } else if (isLink(node)) {
      items.push(toLink(node));
    }
  }
  return { items, groups, links: [...items, ...groups.flatMap((group) => group.items)] };
}

/** Where one entry lands: degrees and pixels from the button's centre. */
export interface MenuPoint {
  angle: number;
  radius: number;
}

export interface MenuLayoutInput {
  /** Entries before any group: the ungrouped destinations. Zero is allowed. */
  leadCount: number;
  /** How many destinations each group holds, in order. Empty: no groups. */
  groupSizes: readonly number[];
  compact: boolean;
  /**
   * Compact columns only: the button's centre and the screen's width, in viewport
   * pixels, so the columns line up with the screen rather than with the button.
   */
  viewport?: { buttonX: number; width: number };
}

export interface MenuLayout {
  shape: "spiral" | "drop" | "columns" | "accordion";
  lead: MenuPoint[];
  groups: { heading: MenuPoint; items: MenuPoint[] }[];
  /** Columns only: the widest a label may be before it is cut off, in pixels. */
  labelMax?: number;
}

/** The pilot's spiral (desktop) and straight drop (compact), unchanged. */
function flatPoint(index: number, compact: boolean): MenuPoint {
  return compact ? { angle: 90, radius: 58 + index * 46 } : { angle: index * 13, radius: 104 + index * 32 };
}

function polar(x: number, y: number): MenuPoint {
  return {
    angle: Math.round((Math.atan2(y, x) * 180) / Math.PI * 100) / 100,
    radius: Math.round(Math.hypot(x, y) * 100) / 100,
  };
}

/** Vertical spacing, the same on both layouts. */
const ROW = 46;
/**
 * A heading sits this far below the last lead entry (or on the first row when there is
 * no lead); its first item this far below the heading.
 */
const HEADING_GAP = 52;
const HEADING_TO_ITEM = 40;
/** Desktop columns: the first at the spiral's first position, then this far apart. */
const DESKTOP_FIRST_X = 104;
const DESKTOP_COLUMN = 240;
/** Compact columns: screen margin, and the dot's half-width (dots are 40px). */
const COMPACT_MARGIN = 16;
const DOT_HALF = 20;
/** Room a pill needs beside its label: the dot and the gap. */
const DOT_AND_GAP = 50;
/** The phone width assumed before the button has been measured. */
const FALLBACK_VIEWPORT = { buttonX: 260, width: 390 };

/**
 * Places every entry of the menu.
 *
 * No groups: the spiral on desktop and the drop on compact, exactly as before, so a
 * flat module (the Document Library) doesn't move a pixel. With groups: the lead
 * entries fill the columns row by row from the button's row (desktop) or just below it
 * (compact), then every group is a column under its heading, side by side.
 */
export function menuLayout({ leadCount, groupSizes, compact, viewport }: MenuLayoutInput): MenuLayout {
  if (groupSizes.length === 0) {
    return {
      shape: compact ? "drop" : "spiral",
      lead: Array.from({ length: leadCount }, (_, index) => flatPoint(index, compact)),
      groups: [],
    };
  }

  const firstY = compact ? 58 : 0;
  let columnX: (column: number) => number;
  let labelMax: number;
  if (compact) {
    const { buttonX, width } = viewport ?? FALLBACK_VIEWPORT;
    const columnWidth = (width - 2 * COMPACT_MARGIN) / groupSizes.length;
    columnX = (column) => COMPACT_MARGIN + column * columnWidth + DOT_HALF - buttonX;
    labelMax = Math.max(0, Math.floor(columnWidth - DOT_AND_GAP - 8));
  } else {
    columnX = (column) => DESKTOP_FIRST_X + column * DESKTOP_COLUMN;
    labelMax = DESKTOP_COLUMN - DOT_AND_GAP - 10;
  }

  // The lead (the ungrouped sections) fills the group columns row by row, so a module
  // with several loose sections (the Journal's six) spends rows, not a tall first
  // column, before its headings. With no lead (the Video Library, Investments) the
  // headings take the first row themselves: a gap there would point at nothing.
  const columns = groupSizes.length;
  const lead = Array.from({ length: leadCount }, (_, index) =>
    polar(columnX(index % columns), firstY + Math.floor(index / columns) * ROW),
  );
  const leadRows = Math.ceil(leadCount / columns);
  const headingY = leadRows === 0 ? firstY : firstY + (leadRows - 1) * ROW + HEADING_GAP;
  const groups = groupSizes.map((size, column) => ({
    heading: polar(columnX(column), headingY),
    items: Array.from({ length: size }, (_, index) =>
      polar(columnX(column), headingY + HEADING_TO_ITEM + index * ROW),
    ),
  }));
  return { shape: "columns", lead, groups, labelMax };
}

export interface AccordionLayoutInput {
  /** Entries before any group. */
  leadCount: number;
  /** How many destinations each group holds, in order. */
  groupSizes: readonly number[];
  /** The one group shown open, by index; `null` for all closed. */
  openGroup: number | null;
  /** The button's centre and the screen's width, in viewport pixels. */
  viewport?: { buttonX: number; width: number };
}

/** An open group's items sit this far right of its heading. */
const ACCORDION_INDENT = 24;

/**
 * The phone's accordion (opt-in per module, `ModuleMenuFan`'s `compactLayout`): one list
 * lined up with the screen's left margin, lead entries first, then each heading, with
 * only the open group's items under it. For a module whose groups are too many or too
 * tall for side-by-side phone columns (Administration).
 *
 * A closed group's `items` is empty: its destinations are not drawn at all.
 */
export function accordionLayout({
  leadCount,
  groupSizes,
  openGroup,
  viewport,
}: AccordionLayoutInput): MenuLayout {
  const { buttonX, width } = viewport ?? FALLBACK_VIEWPORT;
  const x = COMPACT_MARGIN + DOT_HALF - buttonX;
  let row = 0;
  const next = (indent: number) => polar(x + indent, 58 + row++ * ROW);
  const lead = Array.from({ length: leadCount }, () => next(0));
  const groups = groupSizes.map((size, index) => ({
    heading: next(0),
    items: index === openGroup ? Array.from({ length: size }, () => next(ACCORDION_INDENT)) : [],
  }));
  const labelMax = Math.max(0, Math.floor(width - 2 * COMPACT_MARGIN - DOT_AND_GAP - 8 - ACCORDION_INDENT));
  return { shape: "accordion", lead, groups, labelMax };
}
