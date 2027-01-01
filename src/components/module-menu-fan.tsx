"use client";

// The spin-out menu beside a one-screen module's name (new_module_ui.md, §3).
//
// The button sits next to the module name. Clicking it dims the page and spins the
// menu items out of it one after another: every section of the module except its home
// (the pinned tab). The way back to the application home screen is the blue dot before
// the tabs (`ModuleTabBar`), not a menu item. Picking an item is an
// ordinary link (sections are routes), and `ModuleTabBar` opens or switches to the
// tab when the location changes.
//
// Two shapes, chosen by `menuLayout` in `@/lib/module-tabs`:
//   - a flat module (no `groups`): the spiral on desktop, a straight drop with the
//     labels to the left on a phone so nothing leaves a 390px screen;
//   - a grouped module: one column per group under its heading, side by side. On a
//     phone the columns line up with the screen edges, so the button's position is
//     measured when the menu opens.
//   - opt-in, phone only (`compactLayout="accordion"`, Administration): one list down
//     the left margin, the headings as buttons, one group open at a time
//     (`accordionLayout`).
//
// The geometry is handed to CSS as custom properties (`--fan-angle`, `--fan-radius`,
// `--fan-delay`); the transition itself is the named `.module-menu-item` class in
// globals.css, with its reduced-motion branch. It reads `useIsCompact()` rather than
// `max-lg:` because the two layouts use different numbers, not different classes.

import Link from "next/link";
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { getIconSlot, sectionSlotId } from "@/lib/icons";
import {
  accordionLayout,
  menuLayout,
  type MenuGroup,
  type MenuLink,
  type MenuPoint,
} from "@/lib/module-tabs";
import { SlotIcon } from "./slot-icon";
import { TreeIcon } from "./tree-icons";
import { useIsCompact } from "./viewport-context";

/** One destination: a section, with its id used for the icon slot and as the React key. */
export type ModuleMenuItem = MenuLink;

/** A group heading over its sections. Its icon is the `<ns>_section_<group id>` slot. */
export type ModuleMenuGroup = MenuGroup;

export interface ModuleMenuFanProps {
  /** Names the menu for screen readers ("Document Library menu"). */
  moduleName: string;
  /** The module's ungrouped sections, home excluded, in nav order. */
  items: ModuleMenuItem[];
  /** The module's grouped sections, home excluded. Omit for a flat module. */
  groups?: ModuleMenuGroup[];
  /** The module's icon-slot namespace, so each item draws its section's slot. */
  iconNamespace: string;
  /**
   * How a grouped menu is drawn on a phone. `"columns"` (the default) puts the groups
   * side by side; `"accordion"` lists the headings down the screen and opens one group
   * at a time, for a menu whose groups are too many or too tall for columns
   * (Administration). Desktop always draws columns.
   */
  compactLayout?: "columns" | "accordion";
  className?: string;
}

interface Entry {
  id: string;
  label: string;
  hint?: string;
  href: string;
  icon?: string;
  /** Overrides the `<namespace>_section_<id>` slot; see `MenuLink.slotId`. */
  slotId?: string;
}

const OPEN_STAGGER_MS = 45;
const CLOSE_STAGGER_MS = 25;
const iconClass = "h-[1.125rem] w-[1.125rem]";

function fanStyle(point: MenuPoint, delay: number): CSSProperties {
  return {
    "--fan-angle": `${point.angle}deg`,
    "--fan-radius": `${point.radius}px`,
    "--fan-delay": `${delay}ms`,
  } as CSSProperties;
}

export function ModuleMenuFan({
  moduleName,
  items,
  groups = [],
  iconNamespace,
  compactLayout = "columns",
  className = "",
}: ModuleMenuFanProps) {
  const [open, setOpen] = useState(false);
  // Accordion only: the one group shown open, and whether the reader has toggled one
  // since the menu opened (after which entries move at once rather than on the
  // opening stagger).
  const [openGroup, setOpenGroup] = useState<number | null>(null);
  const [settled, setSettled] = useState(false);
  // The button's centre and the screen width, measured on open: compact columns line
  // up with the screen, not with the button.
  const [viewport, setViewport] = useState<{ buttonX: number; width: number }>();
  const isCompact = useIsCompact();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const menuId = useId();

  const lead: Entry[] = items;
  const isAccordion = isCompact && compactLayout === "accordion" && groups.length > 0;
  const groupSizes = groups.map((group) => group.items.length);
  const layout = isAccordion
    ? accordionLayout({ leadCount: lead.length, groupSizes, openGroup, viewport })
    : menuLayout({ leadCount: lead.length, groupSizes, compact: isCompact, viewport });
  // Only what is drawn: an accordion's closed groups draw no items.
  const linkCount = lead.length + layout.groups.reduce((sum, group) => sum + group.items.length, 0);
  // Everything that spins out (headings too), for the stagger.
  const animatedCount = linkCount + groups.length;

  // Esc closes, and focus moves into the menu on open. Both are subscriptions to the
  // outside world (the document, the DOM), which is what an effect is for.
  useEffect(() => {
    if (!open) return;
    const focusTimer = window.setTimeout(
      () => itemRefs.current[0]?.focus({ preventScroll: true }),
      120,
    );
    function onKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function toggle() {
    if (!open && buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      setViewport({ buttonX: rect.left + rect.width / 2, width: document.documentElement.clientWidth });
    }
    setSettled(false);
    setOpen((value) => !value);
  }

  function toggleGroup(index: number) {
    setSettled(true);
    setOpenGroup((current) => (current === index ? null : index));
  }

  // Arrow keys walk every destination in order: the ungrouped ones, then each
  // group's. (One list, not a grid: the simple version.)
  function onMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const index = itemRefs.current.findIndex((element) => element === document.activeElement);
    const step =
      event.key === "ArrowDown" || event.key === "ArrowRight"
        ? 1
        : event.key === "ArrowUp" || event.key === "ArrowLeft"
          ? -1
          : 0;
    if (step === 0 || linkCount === 0) return;
    event.preventDefault();
    const next = (index + step + linkCount) % linkCount;
    itemRefs.current[next]?.focus();
  }

  // `order` counts links and headings together for the stagger; `linkIndex` counts
  // links only, for focus.
  let order = 0;
  let linkIndex = 0;
  const delayFor = (position: number) =>
    open
      ? settled
        ? 0
        : position * OPEN_STAGGER_MS
      : (animatedCount - 1 - position) * CLOSE_STAGGER_MS;

  function renderLink(entry: Entry, point: MenuPoint) {
    const focusIndex = linkIndex++;
    const style = fanStyle(point, delayFor(order++));
    const slot = getIconSlot(entry.slotId ?? sectionSlotId(iconNamespace, entry.id));
    return (
      <Link
        key={entry.id}
        ref={(element) => {
          itemRefs.current[focusIndex] = element;
        }}
        href={entry.href}
        role="menuitem"
        title={entry.hint ? `${entry.label}: ${entry.hint}` : entry.label}
        onClick={() => setOpen(false)}
        className="module-menu-item"
        style={style}
      >
        <span className="module-menu-dot card-raised">
          {slot ? <SlotIcon slot={slot} className={iconClass} /> : <TreeIcon name={entry.icon} className={iconClass} />}
        </span>
        <span className="module-menu-label card-raised">{entry.label}</span>
      </Link>
    );
  }

  return (
    <div
      className={`module-menu relative h-10 w-10 shrink-0 ${className}`}
      data-open={open ? "" : undefined}
      data-layout={
        layout.shape === "columns" || layout.shape === "accordion"
          ? layout.shape
          : isCompact
            ? "compact"
            : "full"
      }
      style={layout.labelMax === undefined ? undefined : ({ "--fan-label-max": `${layout.labelMax}px` } as CSSProperties)}
    >
      {/* The scrim: dims the page and closes the menu on a click. Always rendered so
          it can fade; `pointer-events` follow `data-open` in globals.css. */}
      <div className="module-menu-scrim" aria-hidden onClick={() => setOpen(false)} />

      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={`${open ? "Close" : "Open"} ${moduleName} menu`}
        title={open ? "Close the menu" : `${moduleName}: everything else`}
        className="module-menu-button relative z-[2] grid h-10 w-10 place-items-center rounded-xl border border-line bg-paper-raised text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
      >
        <span className="module-menu-burger" aria-hidden>
          <i />
          <i />
          <i />
        </span>
      </button>

      <div
        id={menuId}
        role="menu"
        aria-label={`${moduleName} menu`}
        className="module-menu-fan"
        onKeyDown={onMenuKeyDown}
        inert={!open}
      >
        {lead.map((entry, index) => renderLink(entry, layout.lead[index]))}

        {/* A group is an unpositioned wrapper, so its items still place themselves
            from the fan's anchor. The heading is a label, not a destination. */}
        {groups.map((group, groupIndex) => {
          const points = layout.groups[groupIndex];
          const headingId = `${menuId}-${group.id}`;
          const headingSlot = getIconSlot(sectionSlotId(iconNamespace, group.id));
          const headingStyle = fanStyle(points.heading, delayFor(order++));
          const pill = (
            <span className="module-menu-heading-pill card-raised">
              {headingSlot ? (
                <SlotIcon slot={headingSlot} className="h-3.5 w-3.5" />
              ) : (
                <TreeIcon name={group.icon} className="h-3.5 w-3.5" />
              )}
              <span id={headingId}>{group.label}</span>
              {isAccordion ? (
                <span aria-hidden className="module-menu-heading-count">
                  {group.items.length} {openGroup === groupIndex ? "▾" : "▸"}
                </span>
              ) : null}
            </span>
          );
          // The accordion's heading is a button that opens its group; elsewhere the
          // heading is a label, not a destination.
          const visible = isAccordion ? group.items.slice(0, points.items.length) : group.items;
          return (
            <div key={group.id} role="group" aria-labelledby={headingId}>
              {isAccordion ? (
                <button
                  type="button"
                  className="module-menu-heading"
                  style={headingStyle}
                  title={group.hint}
                  aria-expanded={openGroup === groupIndex}
                  onClick={() => toggleGroup(groupIndex)}
                >
                  {pill}
                </button>
              ) : (
                <div className="module-menu-heading" style={headingStyle} title={group.hint}>
                  {pill}
                </div>
              )}
              {visible.map((item, index) => renderLink(item, points.items[index]))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
