"use client";

// The spin-out menu beside a one-screen module's name (new_module_ui.md, §3).
//
// The button sits next to the module name. Clicking it dims the page and spins the
// menu items out of it one after another: Home first (back to the application home
// screen), then every section of the module except its home. Picking an item is an
// ordinary link (sections are routes), and `ModuleTabBar` opens or switches to the
// tab when the location changes.
//
// The geometry is computed per item from its index and handed to CSS as custom
// properties (`--fan-angle`, `--fan-radius`, `--fan-delay`); the transition itself is
// the named `.module-menu-item` class in globals.css, with its reduced-motion branch.
// It reads `useIsCompact()` rather than `max-lg:` because the two layouts use
// different numbers, not different classes: a spiral on desktop, a straight drop with
// the labels to the left on a phone so nothing leaves a 390px screen.

import Link from "next/link";
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { getIconSlot, sectionSlotId } from "@/lib/icons";
import { SlotIcon } from "./slot-icon";
import { TreeIcon } from "./tree-icons";
import { useIsCompact } from "./viewport-context";

const HOME_SLOT = getIconSlot("chrome_module_menu_home")!;

export interface ModuleMenuItem {
  /** The section slug, used for the icon slot and as the React key. */
  id: string;
  label: string;
  /** One line shown as the item's tooltip. */
  hint?: string;
  href: string;
  /** The tree-icon concept drawn when the section has no registered slot. */
  icon?: string;
}

export interface ModuleMenuFanProps {
  /** Names the menu for screen readers ("Document Library menu"). */
  moduleName: string;
  /** The application home screen. */
  homeHref: string;
  /** The module's sections, home excluded, in nav order. */
  items: ModuleMenuItem[];
  /** The module's icon-slot namespace, so each item draws its section's slot. */
  iconNamespace: string;
  className?: string;
}

/** Where item `index` lands, in degrees and pixels from the button's centre. */
function fanGeometry(index: number, compact: boolean): { angle: number; radius: number } {
  return compact
    ? { angle: 90, radius: 58 + index * 46 }
    : { angle: index * 13, radius: 104 + index * 32 };
}

const OPEN_STAGGER_MS = 45;
const CLOSE_STAGGER_MS = 25;

export function ModuleMenuFan({
  moduleName,
  homeHref,
  items,
  iconNamespace,
  className = "",
}: ModuleMenuFanProps) {
  const [open, setOpen] = useState(false);
  const isCompact = useIsCompact();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const menuId = useId();

  const entries = [
    { id: "__home", label: "Home", hint: "Back to the home screen", href: homeHref, home: true },
    ...items.map((item) => ({ ...item, home: false })),
  ];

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

  function onMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const index = itemRefs.current.findIndex((element) => element === document.activeElement);
    const step =
      event.key === "ArrowDown" || event.key === "ArrowRight"
        ? 1
        : event.key === "ArrowUp" || event.key === "ArrowLeft"
          ? -1
          : 0;
    if (step === 0) return;
    event.preventDefault();
    const next = (index + step + entries.length) % entries.length;
    itemRefs.current[next]?.focus();
  }

  return (
    <div
      className={`module-menu relative h-10 w-10 shrink-0 ${className}`}
      data-open={open ? "" : undefined}
      data-layout={isCompact ? "compact" : "full"}
    >
      {/* The scrim: dims the page and closes the menu on a click. Always rendered so
          it can fade; `pointer-events` follow `data-open` in globals.css. */}
      <div className="module-menu-scrim" aria-hidden onClick={() => setOpen(false)} />

      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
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
        {entries.map((entry, index) => {
          const { angle, radius } = fanGeometry(index, isCompact);
          const delay = open
            ? index * OPEN_STAGGER_MS
            : (entries.length - 1 - index) * CLOSE_STAGGER_MS;
          const slot = entry.home
            ? HOME_SLOT
            : getIconSlot(sectionSlotId(iconNamespace, entry.id));
          return (
            <Link
              key={entry.id}
              ref={(element) => {
                itemRefs.current[index] = element;
              }}
              href={entry.href}
              role="menuitem"
              title={entry.hint}
              onClick={() => setOpen(false)}
              data-home={entry.home ? "" : undefined}
              className="module-menu-item"
              style={
                {
                  "--fan-angle": `${angle}deg`,
                  "--fan-radius": `${radius}px`,
                  "--fan-delay": `${delay}ms`,
                } as CSSProperties
              }
            >
              <span className="module-menu-dot card-raised">
                {slot ? (
                  <SlotIcon slot={slot} className="h-[1.125rem] w-[1.125rem]" />
                ) : (
                  <TreeIcon name={"icon" in entry ? entry.icon : undefined} className="h-[1.125rem] w-[1.125rem]" />
                )}
              </span>
              <span className="module-menu-label card-raised">{entry.label}</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
