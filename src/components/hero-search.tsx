"use client";

// HeroSearch: the search button in a one-screen module's hero row, right after the
// menu button (new_module_ui.md §1c, the `heroActions` slot). Generalised from the
// Journal's own on 2026-12-26.
//
// The magnifier opens a field inline, growing into the free space between the menu
// and the hero's right-hand block. Submitting navigates to `targetHref` with the term
// in `param` (`/modules/documents?search=lease`), so results land on the section that
// already shows search results: this never searches anything itself. Escape or the
// magnifier again closes it.
//
// Returns a fragment on purpose: the button and the form are separate flex items of
// the hero row, so on a phone the form alone drops to its own line
// (`max-lg:order-last max-lg:basis-full`) while the button stays beside the name.

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "./button";

export interface HeroSearchProps {
  /** The page that shows results, without a query string: `/modules/documents`. */
  targetHref: string;
  /** The query param the target reads the term from. Default `"search"`. */
  param?: string;
  /** Other params the target needs alongside the term (`{ view: "all-songs" }`). */
  extraParams?: Record<string, string>;
  /** Placeholder in the field: say what gets searched. */
  placeholder: string;
  /** The button's and the field's accessible name: "Search documents". */
  label: string;
}

const INPUT_CLASS =
  "min-w-0 flex-1 rounded-md border border-line bg-paper px-3 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass";

// Matches the menu button beside it (`ModuleMenuFan`): same square, same border.
const BUTTON_CLASS =
  "relative z-[1] grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-line bg-paper-raised text-ink transition-colors hover:border-brass hover:text-brass focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass data-[open]:border-brass data-[open]:text-brass";

function SearchIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="7" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  );
}

export function HeroSearch({ targetHref, param = "search", extraParams, placeholder, label }: HeroSearchProps) {
  const router = useRouter();
  const formId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [term, setTerm] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) inputRef.current?.focus();
  }, [isOpen]);

  function handleSearch(event: FormEvent) {
    event.preventDefault();
    const query = term.trim();
    if (query === "") return;
    const params = new URLSearchParams(extraParams);
    params.set(param, query);
    setIsOpen(false);
    router.push(`${targetHref}?${params.toString()}`);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        aria-label={isOpen ? `Hide ${label.toLowerCase()}` : label}
        title={label}
        aria-expanded={isOpen}
        aria-controls={formId}
        data-open={isOpen ? "" : undefined}
        className={BUTTON_CLASS}
      >
        <SearchIcon className="h-[1.125rem] w-[1.125rem]" />
      </button>

      {isOpen && (
        <form
          id={formId}
          role="search"
          onSubmit={handleSearch}
          onKeyDown={(event) => {
            if (event.key === "Escape") setIsOpen(false);
          }}
          className="relative z-[1] flex min-w-[14rem] max-w-xl flex-1 items-center gap-2 max-lg:order-last max-lg:max-w-none max-lg:basis-full"
        >
          <input
            ref={inputRef}
            type="search"
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            placeholder={placeholder}
            aria-label={label}
            className={INPUT_CLASS}
          />
          <Button type="submit" size="sm" disabled={term.trim() === ""}>
            Search
          </Button>
        </form>
      )}
    </>
  );
}
