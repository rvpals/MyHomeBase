// Full-detail view of one journal entry: every stored field, plus optional
// Print / Lock / Delete actions. Pure presentation — props in, events out. The
// caller owns what Lock and Delete actually do (server actions); this component
// only raises the intent and guards Delete behind a confirm step.
//
// This is the shared viewer for a journal entry — the single registered
// component to reach for anywhere an entry is shown, the way `TickerViewer` is
// for a ticker. The entry screen and any future print/export view share it.
//
// Carries the `print-sheet` class, which the print stylesheet in globals.css
// uses to print this card alone as a clean ink-on-white page.

"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/button";
import { Comments } from "@/components/comments";
import {
  ENTRY_ENCRYPTION_EXPLAINER_TITLE,
  EntryEncryptionExplainer,
} from "@/components/entry-encryption-explainer";
import { CollapsibleCard } from "@/components/collapsible-card";
import { SlotIcon } from "@/components/slot-icon";
import { TaxonomyIcon } from "@/components/taxonomy-icon";
import { getIconSlot } from "@/lib/icons";
import { ENCRYPTED_TITLE_PLACEHOLDER } from "@/lib/journal";
import type { EntryLocation, JournalEntry, JournalPerson } from "@/lib/journal";
import { PersonHeadshot } from "@/components/person-headshot";
import type { SavedLocation } from "@/lib/sys-locations";

// Migration 0131. Resolved once at module scope, as the entries view does with
// its own slots — `getIconSlot` is a lookup over a frozen table, not a hook.
const ENCRYPTED_SLOT = getIconSlot("journal_entry_encrypted")!;
const ENCRYPT_ACTION_SLOT = getIconSlot("journal_encrypt_action")!;
const CLONE_ACTION_SLOT = getIconSlot("journal_clone_action")!;
// Migration 0155. The paperclip on the "N clips" button — the same slot the
// entries grid marks an entry with, so one glyph means "clips" everywhere.
const CLIP_SLOT = getIconSlot("clips_linked_badge")!;
// The $ beside the date — what was spent around this entry's day. A slot, unlike
// the running shoe next to it, because it points at another module's reading of
// the same date; the shoe predates the slot registry.
const EXPENSES_SLOT = getIconSlot("journal_entry_expenses")!;
// The face after the $ — "Show interesting person info" (ages on this date).
const PERSON_AGES_SLOT = getIconSlot("journal_entry_person_ages")!;

export interface JournalViewerProps {
  entry: JournalEntry;
  /** Omit to hide the Print button. */
  onPrint?: () => void;
  /** Omit to hide the Edit button. Disabled while the entry is locked. */
  onEdit?: () => void;
  /**
   * Start a new entry from this one, copying its category, tags and locations
   * over. Omit to hide the Clone button.
   *
   * **Enabled on a locked entry**, unlike Edit and Delete. A lock guards changes
   * to *this* entry, and a clone changes nothing here — it only reads fields the
   * reader can already see on screen and writes a separate, new entry. Disabling
   * it would be a guard that protects nothing.
   */
  onClone?: () => void;
  /**
   * Called with a saved location when its "Map" button is pressed. Omit to hide
   * those buttons. The caller decides how to show it (this component stays free
   * of any mapping dependency).
   */
  onShowLocation?: (location: EntryLocation) => void;
  /**
   * Called when "Map All Locations" is pressed. The button only appears when
   * the entry has more than one location — with a single one, the per-location
   * "Map" button already does the same job. Omit to hide it.
   */
  onShowAllLocations?: () => void;
  /**
   * Library places keyed by id, for pins that carry a `savedLocationId`. A pin
   * whose place is found here gets a second line in the Locations card with
   * the place's categories and tags. Pins without a link, or whose place has
   * been deleted, render as before. Plain data — the caller fetches it, since
   * this component may not.
   */
  savedLocations?: Record<number, SavedLocation>;
  /** Location category name -> icon URL, for those chips. Separate from `categoryIcons`, which are the entry's own. */
  locationCategoryIcons?: Record<string, string>;
  /** Location tag name -> icon URL, same deal. */
  locationTagIcons?: Record<string, string>;
  /** Called with the lock state to move to. Omit to hide the Lock button. */
  onToggleLock?: (nextLocked: boolean) => void;
  /**
   * Whether an encrypted entry is currently open (migration 0131).
   *
   * When true, `entry.title` and `entry.content` hold the **decrypted** text —
   * the caller splices them in — so the body renders normally and the toolbar
   * offers Lock and Remove encryption instead of Encrypt.
   */
  isUnlocked?: boolean;
  /** Opens the encrypt prompt. Omit to hide the Encrypt button. */
  onEncrypt?: () => void;
  /** Opens the remove-encryption prompt. Omit to hide that button. */
  onRemoveEncryption?: () => void;
  /** Drops the decrypted text and re-seals the view. Omit to hide Lock again. */
  onLock?: () => void;
  /** Called after the user confirms. Omit to hide the Delete button. */
  onDelete?: () => void;
  /**
   * Link to the previous (older) entry, and its date for the caption below the
   * button. Omit both to hide the Previous button — the caller computes the
   * href so this component stays free of routing knowledge.
   */
  previousHref?: string;
  previousDate?: string;
  /** Link to the next (newer) entry, and its date. Omit both to hide the Next button. */
  nextHref?: string;
  nextDate?: string;
  /**
   * Category name -> icon URL, for the icons shown in the date/time row. Only
   * categories with an uploaded icon need an entry; a category with none is
   * simply skipped there (its name still appears in Misc Info below). Plain
   * data so this component stays free of any journal-lib import — the caller
   * builds the URLs.
   */
  /**
   * How many clips are attached to this entry (migration 0155).
   *
   * A count, not the clips themselves: this viewer only has to say *that* there
   * are some. What they are is the modal's job, and reading it here would make a
   * shared presentational component fetch — the rule that also keeps
   * `categoryIcons` a prop. 0 or omitted draws nothing, so the callers that know
   * nothing about clips render exactly as they did before.
   */
  clipCount?: number;
  /** Opens the clips modal. Without it the button is not drawn — there is nowhere to go. */
  onOpenClips?: () => void;
  categoryIcons?: Record<string, string>;
  /** Same deal as categoryIcons, for the entry's tags. */
  tagIcons?: Record<string, string>;
  /**
   * Where clicking one of the entry's categories should go — given the category
   * name, return an href (typically a pre-filtered entries list). Omit to leave
   * the categories as plain, unclickable labels. The caller builds the URL, so
   * this component stays free of routing knowledge, the same way `previousHref`
   * does. Return `undefined` for a name that can't be linked.
   */
  categoryHref?: (name: string) => string | undefined;
  /** Same deal as categoryHref, for the entry's tags. */
  tagHref?: (name: string) => string | undefined;
  /**
   * The people this entry is about (migration 0189), listed under Misc Info with
   * their headshots. Passed in, not fetched, for the same reason `clipCount` is:
   * this component never fetches. Omitted or empty draws no People row.
   */
  persons?: JournalPerson[];
  /**
   * Where clicking a person under Misc Info should go — typically the entries
   * list filtered to that person. Same deal as `tagHref`; omit to leave the
   * people as plain chips.
   */
  personHref?: (person: JournalPerson) => string | undefined;
  /**
   * Rendered between the entry's content and Misc Info. The journal entry screen
   * passes its "Pictures of this date" card here.
   *
   * A slot rather than props describing photos, so this component keeps knowing
   * nothing about the photo archive — no fetching, no filesystem types, nothing to
   * mock when it's rendered anywhere else. Omit it and the viewer is unchanged.
   */
  photosSlot?: React.ReactNode;
  /**
   * Where the running-shoe icon next to the date should go — a link to the
   * journal Calendar opened on this entry's date. Omit to hide the icon. The
   * caller computes the href so this component stays free of routing
   * knowledge, the same way `previousHref` does.
   */
  calendarHref?: string;
  /**
   * Opens the caller's "expenses around this date" dialog —
   * [`DayExpensesDialog`](src/components/day-expenses-dialog.tsx) is the one to
   * use. Draws a $ button immediately right of the calendar icon.
   *
   * A callback, not an href, unlike `calendarHref` beside it: the dialog opens
   * **over** the entry rather than navigating to the Expense module, so the
   * reader does not lose the entry they were reading to glance at a total. The
   * caller runs the server action and owns the dialog.
   *
   * Omit it and the button is not drawn at all — which is what a caller passes
   * for a reader who has not been granted the Expense module. Same rule as
   * `onOpenClips`: without a handler there is nowhere to go.
   */
  onOpenExpenses?: () => void;
  /**
   * Opens the caller's "Show interesting person info" dialog — every person's
   * age on this entry's date. Draws a face button right after the $ button.
   * A callback for the same reason as `onOpenExpenses`: the dialog opens over
   * the entry and the caller does the fetching. Omit it to hide the button.
   */
  onOpenPersonAges?: () => void;
  /** Disables the actions while the caller is working. */
  isBusy?: boolean;
  /** Caller-supplied classes, merged last so they win. */
  className?: string;
}

// `Button` has no target prop (its `href` is a same-app next/link), so external
// links open from its onClick instead.
function openInNewTab(url: string) {
  window.open(url, "_blank", "noopener,noreferrer");
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 sm:flex-row sm:gap-4">
      <dt className="shrink-0 text-xs font-medium uppercase tracking-wide text-muted sm:w-32 sm:pt-0.5">
        {label}
      </dt>
      <dd className="min-w-0 flex-1 text-sm text-ink">{children}</dd>
    </div>
  );
}

/**
 * Wraps a category/tag in a link when the caller supplied one, and leaves it
 * bare otherwise. Both the header icons and the Misc Info chips go through this,
 * so a name is clickable in exactly the same cases in both places. The link is
 * dropped from print output — a printed page has nothing to click.
 */
function TaxonomyLink({
  name,
  href,
  className,
  children,
}: {
  name: string;
  href?: string;
  className: string;
  children: React.ReactNode;
}) {
  if (!href) return <span className={className}>{children}</span>;
  return (
    <Link
      href={href}
      title={`Show all entries with "${name}"`}
      className={`${className} transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass`}
    >
      {children}
    </Link>
  );
}

/**
 * The icons for one entry's categories or tags, name-hinted, skipping any
 * without one.
 *
 * Stays **bare icons, not `TaxonomyChip`**, even though chips were added for the
 * calendar's entry rows. Two reasons: this strip sits beside the date, time and
 * encryption badge, where full chips would push the date around; and the same
 * names already appear as labelled chips in "Misc Info" lower down the page, so
 * a label here would be the third rendering of one list. `alt="name"` carries
 * the name for a screen reader, since the glyph is the only content of its link.
 */
function TaxonomyIconRow({
  names,
  icons,
  hrefFor,
}: {
  names: string[];
  icons?: Record<string, string>;
  hrefFor?: (name: string) => string | undefined;
}) {
  if (!icons) return null;
  const withIcons = names.filter((name) => icons[name]);
  if (withIcons.length === 0) return null;
  return (
    <span className="flex items-center gap-1.5">
      {withIcons.map((name) => (
        <TaxonomyLink key={name} name={name} href={hrefFor?.(name)} className="shrink-0">
          <TaxonomyIcon url={icons[name]} name={name} alt="name" />
        </TaxonomyLink>
      ))}
    </span>
  );
}

function Chips({
  values,
  hrefFor,
  icons,
}: {
  values: string[];
  hrefFor?: (name: string) => string | undefined;
  /** Optional name -> icon URL, to show each tag's/category's icon beside its name. */
  icons?: Record<string, string>;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {values.map((value) => (
        <TaxonomyLink
          key={value}
          name={value}
          href={hrefFor?.(value)}
          className="flex items-center gap-1.5 rounded-full bg-brass-soft px-2 py-0.5 font-mono text-xs font-semibold text-brass-dark"
        >
          {icons?.[value] && (
            /* eslint-disable-next-line @next/next/no-img-element -- icon bytes are served from our own DB-backed route, not a static asset next/image can optimize. */
            <img
              src={icons[value]}
              alt=""
              loading="lazy"
              className="h-3.5 w-3.5 shrink-0 rounded object-cover"
            />
          )}
          {value}
        </TaxonomyLink>
      ))}
    </div>
  );
}

function CalendarIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M8 3v4M16 3v4M3 10h18" />
    </svg>
  );
}

function ClockIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3.5 2" />
    </svg>
  );
}

// A running shoe in motion — its sole and the two short strokes behind the heel
// read as speed. Sits next to the date field and jumps the reader to the
// journal's Calendar open on that day.
function RunningShoeIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <path d="M15 10.42l4.8-5.07M19 18h3M9.5 22L21.414 9.415A2 2 0 0 0 21.2 6.4l-5.61-4.208A1 1 0 0 0 14 3v2a2 2 0 0 1-1.394 1.906 8.677 8.053A1 1 0 0 0 8 9c-.155 6.393-2.082 9-4 9a2 2 0 0 0 0 4h14" />
    </svg>
  );
}

export function JournalViewer({
  entry,
  onPrint,
  onEdit,
  onClone,
  onShowLocation,
  onShowAllLocations,
  savedLocations,
  locationCategoryIcons,
  locationTagIcons,
  onToggleLock,
  isUnlocked = false,
  onEncrypt,
  onRemoveEncryption,
  onLock,
  onDelete,
  previousHref,
  previousDate,
  nextHref,
  nextDate,
  clipCount = 0,
  onOpenClips,
  categoryIcons,
  tagIcons,
  categoryHref,
  tagHref,
  persons = [],
  personHref,
  photosSlot,
  calendarHref,
  onOpenExpenses,
  onOpenPersonAges,
  isBusy = false,
  className = "",
}: JournalViewerProps) {
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);

  const hasActions = Boolean(onPrint || onEdit || onClone || onToggleLock || onDelete);
  const hasNeighborNav = Boolean(previousHref || nextHref);

  // Blank fields are omitted rather than shown as an empty placeholder, so an
  // entry only displays what it actually recorded. The detail list itself is
  // dropped when none of its fields have a value.
  const hasPlaceName = entry.placeName !== "";
  const hasLocations = entry.locations.length > 0;
  // One location needs no "all" button — its own "Map" button is the same thing.
  const hasManyLocations = entry.locations.length > 1;
  const hasDetails = hasPlaceName || Boolean(entry.weather);

  return (
    <article className={`print-sheet rounded-xl border border-line bg-paper-raised p-6 ${className}`}>
      <header className="border-b border-line pb-4">
        {hasNeighborNav && (
          <div className="no-print mb-4 flex flex-wrap items-center gap-4 border-b border-line pb-4">
            <div className="flex shrink-0 items-center gap-2">
              {/* With no neighbour, href is undefined so Button renders a real
                  disabled <button> (its base classes dim it and block clicks). */}
              <Button size="sm" variant="secondary" href={previousHref} disabled={!previousHref}>
                &larr; Previous
              </Button>
              <Button size="sm" variant="secondary" href={nextHref} disabled={!nextHref}>
                Next &rarr;
              </Button>
            </div>
            <p className="min-w-0 flex-1 text-xs text-muted">
              {previousHref ? `Previous (older): ${previousDate}` : "This is the oldest entry."}
              {" · "}
              {nextHref ? `Next (newer): ${nextDate}` : "This is the newest entry."}
            </p>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex items-center gap-2 font-mono text-xl text-brass-dark">
            <CalendarIcon className="h-5 w-5 shrink-0" />
            {entry.date}
            {entry.time !== "" && (
              <>
                <ClockIcon className="ml-1 h-5 w-5 shrink-0" />
                {entry.time}
              </>
            )}
          </span>
          {calendarHref && (
            <Button
              href={calendarHref}
              size="sm"
              title="Jump to calendar"
              ariaLabel="Jump to calendar"
              className="no-print shrink-0"
            >
              <RunningShoeIcon className="h-5 w-5" />
            </Button>
          )}
          {onOpenExpenses && (
            <Button
              onClick={onOpenExpenses}
              size="sm"
              title="Expenses around this date"
              ariaLabel="Expenses around this date"
              // `no-print` for the reason the calendar button carries it: a
              // printed entry is a page, and a control that opens a dialog is
              // nothing on paper.
              className="no-print shrink-0"
            >
              <SlotIcon slot={EXPENSES_SLOT} className="h-5 w-5" />
            </Button>
          )}
          {onOpenPersonAges && (
            <Button
              onClick={onOpenPersonAges}
              size="sm"
              title="Show interesting person info"
              ariaLabel="Show interesting person info"
              className="no-print shrink-0"
            >
              <SlotIcon slot={PERSON_AGES_SLOT} className="h-5 w-5" />
            </Button>
          )}
          {entry.isPinned && (
            <span className="rounded-full bg-brass-soft px-2 py-0.5 text-xs font-semibold text-brass-dark">
              Pinned
            </span>
          )}
          {entry.isLocked && (
            <span className="rounded-full bg-brass-soft px-2 py-0.5 text-xs font-semibold text-brass-dark">
              Locked
            </span>
          )}
          {entry.isEncrypted && (
            // Says which of the two states the reader is in. "Encrypted" alone
            // would be ambiguous once the text is on screen.
            <span className="inline-flex items-center gap-1 rounded-full bg-brass-soft px-2 py-0.5 text-xs font-semibold text-brass-dark">
              <SlotIcon slot={ENCRYPTED_SLOT} className="h-3.5 w-3.5" />
              {isUnlocked ? "Encrypted — open" : "Encrypted"}
            </span>
          )}
          {/* Flexible spacer: pushes the category/tag icons to the row's far
              right when there's room, and lets them wrap below on a narrow
              screen instead of squeezing the date/time. */}
          <span className="min-w-0 flex-1" />
          <TaxonomyIconRow names={entry.categories} icons={categoryIcons} hrefFor={categoryHref} />
          <TaxonomyIconRow names={entry.tags} icons={tagIcons} hrefFor={tagHref} />
        </div>
        {entry.isEncrypted && !isUnlocked ? (
          <h2 className="mt-2 font-display text-2xl font-semibold text-muted">
            {ENCRYPTED_TITLE_PLACEHOLDER}
          </h2>
        ) : (
          entry.title !== "" && (
            <h2 className="mt-2 font-display text-2xl font-semibold text-ink">{entry.title}</h2>
          )
        )}
      </header>

      {hasDetails && (
        <dl className="flex flex-col gap-3 py-4">
          {hasPlaceName && <Field label="Place">{entry.placeName}</Field>}
          {entry.weather && (
            <Field label="Weather">
              <span>
                {entry.weather.temp}
                {entry.weather.unit} · {entry.weather.description}
                {/* Only a fetched reading carries a WMO code. A weather line
                    typed by hand in the editor has code 0, which would read as
                    a real forecast code it never came from. */}
                {entry.weather.code !== 0 && (
                  <> <span className="font-mono text-xs text-muted">(code {entry.weather.code})</span></>
                )}
              </span>
            </Field>
          )}
        </dl>
      )}

      {hasLocations && (
        <CollapsibleCard title="Locations" defaultOpen className="my-4">
          <ul className="flex flex-col gap-1 text-sm text-ink">
            {entry.locations.map((location, index) => {
              // The library place this pin was picked from, when it still
              // exists. Read live, unlike the name and coordinates, which are
              // the entry's own copy from the day.
              const place =
                location.savedLocationId !== undefined
                  ? savedLocations?.[location.savedLocationId]
                  : undefined;
              const hasPlaceTaxonomy =
                place !== undefined && (place.categories.length > 0 || place.tags.length > 0);
              return (
              <li key={location.id} className="flex flex-wrap items-center gap-2">
                {/* The same 1-based number the map pins carry, so the list
                    and the pins can be read against each other. */}
                <span className="font-mono text-xs font-semibold text-brass-dark">
                  #{index + 1}
                </span>
                <span className="font-mono text-xs text-muted">
                  {location.latitude.toFixed(5)}, {location.longitude.toFixed(5)}
                </span>
                {location.locationName !== "" && <span>{location.locationName}</span>}
                {onShowLocation && (
                  <button
                    type="button"
                    onClick={() => onShowLocation(location)}
                    className="no-print text-xs text-brass-dark hover:underline"
                  >
                    Map
                  </button>
                )}
                <Button
                  size="sm"
                  variant="secondary"
                  className="no-print"
                  onClick={() =>
                    openInNewTab(
                      `https://www.google.com/maps?q=${location.latitude},${location.longitude}`,
                    )
                  }
                >
                  Google Map
                </Button>
                {/* The saved place's categories then tags, each with its
                    uploaded icon. `basis-full` puts them on their own line under
                    the row, so on a phone the row grows taller instead of
                    squeezing the name. Not linked: these are the *location*
                    taxonomy, and the entry filter links only know the entry's. */}
                {hasPlaceTaxonomy && (
                  <div className="flex basis-full flex-wrap items-center gap-1.5 pl-6">
                    {place.categories.length > 0 && (
                      <Chips values={place.categories} icons={locationCategoryIcons} />
                    )}
                    {place.tags.length > 0 && (
                      <Chips values={place.tags} icons={locationTagIcons} />
                    )}
                  </div>
                )}
              </li>
              );
            })}
          </ul>
          {hasManyLocations && onShowAllLocations && (
            <Button
              size="sm"
              variant="secondary"
              className="no-print mt-2"
              onClick={onShowAllLocations}
            >
              Map All Locations
            </Button>
          )}
          {hasManyLocations && (
            // Google's URL scheme has no "drop N pins" form without an API key;
            // the /dir/ form lists every point as a stop, in entry order.
            <Button
              size="sm"
              variant="secondary"
              className="no-print mt-2 ml-2"
              onClick={() =>
                openInNewTab(
                  `https://www.google.com/maps/dir/${entry.locations
                    .map((location) => `${location.latitude},${location.longitude}`)
                    .join("/")}`,
                )
              }
            >
              Google Map All Locations
            </Button>
          )}
        </CollapsibleCard>
      )}

      {/* Clips (migration 0155) — supporting material someone attached to this
          entry: a pasted email, a reference.

          Deliberately just a button with a count, not a list. This viewer's job is
          to say *that* there are clips; what they are belongs in the modal the
          caller opens, which can also show a sealed clip's password prompt — a
          thing an inline list has nowhere to put. `no-print` because a button is
          not something a printed page can offer. */}
      {clipCount > 0 && onOpenClips && (
        <button
          type="button"
          onClick={onOpenClips}
          className="no-print my-4 inline-flex items-center gap-1.5 rounded-md border border-line px-2.5 py-1.5 text-sm text-ink hover:border-brass"
          title={`${clipCount} clip${clipCount === 1 ? "" : "s"} attached — open`}
        >
          <SlotIcon slot={CLIP_SLOT} className="h-4 w-4" />
          {clipCount} clip{clipCount === 1 ? "" : "s"}
        </button>
      )}

      {/* A sealed entry says so where its text would be. Without this the body
          simply wouldn't render (the column is blank), and the entry would read
          as one that was written empty — which is a different thing. The viewer
          itself offers no unlock: that belongs to the entry screen, which owns
          the password. In a modal (Calendar, Log, Review, Correct) this is the
          whole of what an encrypted entry shows, and the footer links out to the
          entry's own page. */}
      {entry.isEncrypted && !isUnlocked ? (
        <div className="border-t border-line py-4">
          <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">Content</h3>
          <p className="text-sm leading-relaxed text-muted">
            This entry&rsquo;s title and body are encrypted. Open it from the Journal entry
            page and enter its password to read it.
          </p>
        </div>
      ) : (
        entry.content !== "" && (
          <div className="border-t border-line py-4">
            <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">Content</h3>
            {/* Imported entries keep their original line breaks. */}
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink">{entry.content}</p>
          </div>
        )
      )}

      {/* `no-print`: the photo card is a screen affordance — it holds buttons and
          lazily-loaded images, neither of which belongs on a printed entry. */}
      {photosSlot && <div className="no-print border-t border-line py-4">{photosSlot}</div>}

      <div className="border-t border-line py-4">
        <CollapsibleCard title="Misc Info">
          <dl className="flex flex-col gap-3">
            {entry.categories.length > 0 && (
              <Field label="Categories">
                <Chips values={entry.categories} hrefFor={categoryHref} icons={categoryIcons} />
              </Field>
            )}
            {entry.tags.length > 0 && (
              <Field label="Tags">
                <Chips values={entry.tags} hrefFor={tagHref} icons={tagIcons} />
              </Field>
            )}
            {persons.length > 0 && (
              <Field label="People">
                <ul className="flex flex-wrap gap-2">
                  {persons.map((person) => {
                    const chipClass =
                      "flex items-center gap-1.5 rounded-full border border-line bg-paper py-0.5 pl-0.5 pr-2.5 text-sm text-ink";
                    const chipContent = (
                      <>
                        <PersonHeadshot
                          personId={person.id}
                          displayName={person.displayName}
                          headshotMimeType={person.headshotMimeType}
                          version={person.updatedAt}
                          size="sm"
                        />
                        {person.displayName}
                      </>
                    );
                    const href = personHref?.(person);
                    return (
                      <li key={person.id}>
                        {href ? (
                          // The description stays the hover hint when there is one;
                          // otherwise the hint says what a click does.
                          <Link
                            href={href}
                            title={person.description || `Show all entries with ${person.displayName}`}
                            className={`${chipClass} transition-colors hover:border-brass hover:bg-brass-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass`}
                          >
                            {chipContent}
                          </Link>
                        ) : (
                          <span title={person.description || undefined} className={chipClass}>
                            {chipContent}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </Field>
            )}
            <Field label="Entry #">
              <span className="font-mono text-xs text-muted">
                {entry.id} · created {entry.createdAt} · updated {entry.updatedAt}
              </span>
            </Field>
          </dl>
        </CollapsibleCard>
      </div>

      {hasActions && (
        <footer className="border-t border-line pt-4">
          {/* Order: Edit, Lock/Unlock, Encrypt/Decrypt, Clone, Delete, Print. */}
          <div className="no-print flex flex-wrap items-center gap-2">
            {onEdit && (
              // Editing a locked entry is rejected by the updateEntry use-case,
              // so the button is disabled rather than failing after the click.
              <Button size="sm" onClick={onEdit} disabled={isBusy || entry.isLocked}>
                Edit
              </Button>
            )}
            {onToggleLock && (
              <Button size="sm" variant="secondary" onClick={() => onToggleLock(!entry.isLocked)} disabled={isBusy}>
                {entry.isLocked ? "Unlock" : "Lock"}
              </Button>
            )}
            {/* Encryption (migration 0131). Offered only on an entry that isn't
                already encrypted, and never on a locked one — the use-case
                refuses that, so the button is disabled rather than failing
                after the click, matching Edit and Delete above. */}
            {onEncrypt && !entry.isEncrypted && (
              <Button
                size="sm"
                variant="secondary"
                onClick={onEncrypt}
                disabled={isBusy || entry.isLocked}
              >
                <SlotIcon slot={ENCRYPT_ACTION_SLOT} className="h-4 w-4" />
                Encrypt
              </Button>
            )}
            {/* The explanation, beside the button that starts the irreversible
                thing. Shown whenever Encrypt is offered -- once an entry is
                already sealed, the account of what that did is less useful than
                the Unlock field in front of them. */}
            {onEncrypt && !entry.isEncrypted && (
              <span className="flex items-center">
                <Comments
                  title={ENTRY_ENCRYPTION_EXPLAINER_TITLE}
                  content={<EntryEncryptionExplainer />}
                  size="md"
                />
              </span>
            )}
            {onLock && entry.isEncrypted && isUnlocked && (
              <Button size="sm" variant="secondary" onClick={onLock} disabled={isBusy}>
                Close
              </Button>
            )}
            {onRemoveEncryption && entry.isEncrypted && (
              <Button
                size="sm"
                variant="secondary"
                onClick={onRemoveEncryption}
                disabled={isBusy || entry.isLocked}
              >
                Remove encryption
              </Button>
            )}
            {/* Deliberately NOT disabled on a locked entry, unlike Edit, Encrypt
                and Delete. A lock guards edits to *this* entry; cloning reads
                fields already on screen and writes a separate new one, so there
                is nothing here for the lock to protect. The hint says what comes
                across, because "Clone" alone doesn't say that the date and the
                writing are left for you to fill in. */}
            {onClone && (
              <Button
                size="sm"
                variant="secondary"
                onClick={onClone}
                disabled={isBusy}
                title="Cloning existing entry to a new entry by copying some data over — its title, place, categories, tags and locations. The date and time are set to now and the content starts blank."
              >
                <SlotIcon slot={CLONE_ACTION_SLOT} className="h-4 w-4" />
                Clone
              </Button>
            )}
            {onDelete && !isConfirmingDelete && (
              <Button
                size="sm"
                variant="danger"
                onClick={() => setIsConfirmingDelete(true)}
                // A locked entry can't be deleted (the use-case rejects it), so the
                // button is disabled rather than failing after the click.
                disabled={isBusy || entry.isLocked}
              >
                Delete
              </Button>
            )}
            {onDelete && isConfirmingDelete && (
              <span className="flex flex-wrap items-center gap-2">
                <span className="text-sm text-ink">Delete this entry permanently?</span>
                <Button size="sm" variant="danger" onClick={onDelete} disabled={isBusy}>
                  {isBusy ? "Deleting…" : "Yes, delete"}
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setIsConfirmingDelete(false)} disabled={isBusy}>
                  Cancel
                </Button>
              </span>
            )}
            {onPrint && (
              <Button size="sm" variant="secondary" onClick={onPrint} disabled={isBusy}>
                Print / Save PDF
              </Button>
            )}
            {entry.isLocked && (onDelete || onEdit) && !isConfirmingDelete && (
              <span className="text-xs text-muted">Unlock the entry to edit or delete it.</span>
            )}
          </div>
        </footer>
      )}
    </article>
  );
}
