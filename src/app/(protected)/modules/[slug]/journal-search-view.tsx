"use client";

// The Journal's search, in the one-screen hero beside the menu button (2026-12-26),
// on every Journal tab. It used to be a row of its own above the home screen only.
//
// The magnifier opens a field inline, growing into the empty space between the menu
// and the hero's right-hand block. Submitting navigates to the Entries section with
// ?search=<term>, so results land in the standard DataGrid with checkboxes, bulk
// actions, and everything else the Entries tabs carry. Escape or the magnifier again
// closes it.
//
// Returns a fragment on purpose: the button and the form are separate flex items of
// the hero row, so on a phone the form alone drops to its own line
// (`max-lg:order-last max-lg:basis-full`) while the button stays beside the name.

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/button";

const SEARCH_INPUT_CLASS =
  "min-w-0 flex-1 rounded-md border border-line bg-paper px-3 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass";

// Matches the menu button beside it (`ModuleMenuFan`): same square, same border.
const SEARCH_BUTTON_CLASS =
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

export function JournalHeroSearch() {
  const router = useRouter();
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
    setIsOpen(false);
    router.push(`/modules/journal/entries?search=${encodeURIComponent(query)}`);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        aria-label={isOpen ? "Hide journal search" : "Search journal entries"}
        title="Search journal entries"
        aria-expanded={isOpen}
        aria-controls="journal-hero-search"
        data-open={isOpen ? "" : undefined}
        className={SEARCH_BUTTON_CLASS}
      >
        <SearchIcon className="h-[1.125rem] w-[1.125rem]" />
      </button>

      {isOpen && (
        <form
          id="journal-hero-search"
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
            placeholder="Search titles, content, categories, tags, or places…"
            aria-label="Search journal entries"
            className={SEARCH_INPUT_CLASS}
          />
          <Button type="submit" size="sm" disabled={term.trim() === ""}>
            Search
          </Button>
        </form>
      )}
    </>
  );
}
