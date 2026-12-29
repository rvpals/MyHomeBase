"use client";

// The one-screen home's primary action: "+ Capture", a small menu of the places
// something new gets written down (a journal entry, a to-do, a clip, …). Each entry is
// a plain link to the module's own existing form; nothing is created here.
//
// Closes on a pick, on Escape and on a click outside. The caller decides which entries
// exist (only modules the reader can open), so an empty list draws nothing.
//
// Phone and desktop: the label hides below the 1024px boundary, leaving the + square,
// so the hero row keeps room for the greeting. The menu opens under the button,
// right-aligned, on both.

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";

export interface CaptureMenuItem {
  id: string;
  label: string;
  /** Which module it lands in, printed muted on the right. */
  moduleName: string;
  href: string;
}

export interface CaptureMenuProps {
  items: CaptureMenuItem[];
  /** The button's text on desktop. */
  label?: string;
  className?: string;
}

export function CaptureMenu({ items, label = "Capture", className = "" }: CaptureMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (items.length === 0) return null;

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={label}
        onClick={() => setOpen((value) => !value)}
        className="flex h-10 items-center gap-2 rounded-xl bg-brass px-4 text-sm font-bold text-paper transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass focus-visible:ring-offset-2 focus-visible:ring-offset-paper max-lg:px-3"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
          <path d="M12 5v14M5 12h14" />
        </svg>
        <span className="max-lg:hidden">{label}</span>
      </button>
      {open && (
        <div
          id={menuId}
          role="menu"
          className="absolute right-0 top-12 z-[45] w-60 rounded-xl border border-line bg-paper-raised p-1.5 shadow-xl"
        >
          {items.map((item) => (
            <Link
              key={item.id}
              href={item.href}
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-semibold text-ink hover:bg-brass-soft focus-visible:bg-brass-soft focus-visible:outline-none"
            >
              {item.label}
              <span className="ml-auto text-xs font-medium text-muted">{item.moduleName}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
