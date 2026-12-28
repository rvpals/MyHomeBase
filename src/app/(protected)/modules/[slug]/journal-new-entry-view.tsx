"use client";

// The New Journal Entry section — the entry form on a route of its own.
//
// It used to be a card on the home screen, revealed by a quill button in the
// title row and hidden again afterwards. That needed `JournalNewEntryContext`
// to carry the open/closed state across the server boundary between the header
// and `JournalView`; as a section it needs none of that, and the context is
// gone with it.
//
// A thin wrapper rather than a `JournalEntryEditor` rendered straight into the
// section body: the card is what gives the form the paper texture and the
// heading every other journal section's body has.

import { useRouter } from "next/navigation";
import { CollapsibleCard } from "@/components/collapsible-card";
import { useModuleTabs } from "@/components/module-tab-bar";
import type { DashboardTextureItem } from "@/lib/dashboard-texture";
import {
  journalDraftStorageKey,
  type JournalDraft,
  type JournalEntryCloneSeed,
  type JournalPerson,
  type JournalPreferences,
  type JournalPrefillTemplate,
  type JournalTaxonomyCombo,
} from "@/lib/journal";
import { JournalEntryEditor } from "./journal-entry-editor";

/**
 * Where Close and Save go when there is no tab to close: the Journal home. On the
 * one-screen shell they close this tab instead, which lands on the tab that opened it.
 */
const JOURNAL_HOME_PATH = "/modules/journal";

/** What `<input type="date">` accepts, and what the calendar's day cells emit. */
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function JournalNewEntryView({
  userId,
  categoryOptions,
  tagOptions,
  preferences,
  contentTextures = [],
  prefillTemplates = [],
  taxonomyCombos = [],
  locationCategoryOptions = [],
  locationTagOptions = [],
  cloneSeed,
  clonePersons = [],
  selectedDate,
  serverDraft,
}: {
  /** The signed-in user, so the kept draft is theirs alone on a shared browser. */
  userId: number;
  categoryOptions: string[];
  tagOptions: string[];
  preferences: JournalPreferences;
  /** The app texture library, so the Content field's chosen picture resolves. */
  contentTextures?: DashboardTextureItem[];
  /** Enabled prefill templates, for the form's picker. */
  prefillTemplates?: JournalPrefillTemplate[];
  /** Saved taxonomy combos, for the Categories & Tags group's combo button. */
  taxonomyCombos?: JournalTaxonomyCombo[];
  /** The location library's taxonomy, for the picker's library tab. */
  locationCategoryOptions?: string[];
  locationTagOptions?: string[];
  /**
   * Set when the reader arrived from an entry's Clone button (?clone=). The
   * section resolves the id to a seed server-side; this only spreads it onto
   * the form and says so in the heading.
   */
  cloneSeed?: JournalEntryCloneSeed;
  /** The cloned entry's people (migration 0189), read beside the seed. */
  clonePersons?: JournalPerson[];
  /**
   * Set when the reader arrived from the Calendar day panel's "New entry"
   * button (?date=), so the form opens on the day they were looking at instead
   * of on today's date. Ignored unless it is an ISO `YYYY-MM-DD` string: the
   * form's date input would reject anything else and show blank, which is worse
   * than falling back to the clock.
   */
  selectedDate?: string;
  /** The reader's draft as the server keeps it (migration 0219), if any. */
  serverDraft?: JournalDraft;
}) {
  const router = useRouter();
  const moduleTabs = useModuleTabs();
  // Only a plain ISO date reaches the form. `?date=` is a raw query string, so
  // it has to be checked here rather than trusted — the section deliberately
  // leaves it unvalidated, as the other Journal params are.
  const seededDate = selectedDate && ISO_DATE.test(selectedDate) ? selectedDate : undefined;

  return (
    // `defaultOpen` because the form is the only thing on the page — arriving
    // here is already the decision to write one, so a collapsed card would need
    // a click to reach what the reader navigated for.
    //
    // The heading names the source when cloning, because a form that arrives
    // already filled in needs to say where the values came from — otherwise a
    // pre-filled category list looks like a bug, or like an entry being edited
    // rather than a new one being written.
    <CollapsibleCard
      title={
        cloneSeed ? `New Journal — cloned from entry #${cloneSeed.sourceEntryId}` : "New Journal"
      }
      defaultOpen
      className="paper-texture"
    >
      <JournalEntryEditor
        mode="new"
        onClose={() =>
          moduleTabs ? moduleTabs.closeCurrentTab() : router.push(JOURNAL_HOME_PATH)
        }
        // Remounts the form when the reader clones a different entry from the
        // same screen. The form seeds its state in a lazy initialiser, which
        // runs once per mount -- without this key, navigating from ?clone=12 to
        // ?clone=34 would keep the first entry's values on screen.
        // The date is in the key too, for the same reason the clone id is:
        // arriving from one day's panel and then another's is a navigation
        // within this route, and the lazy initialiser would otherwise keep the
        // first day on screen.
        key={`${cloneSeed ? `clone-${cloneSeed.sourceEntryId}` : "blank"}-${seededDate ?? "today"}`}
        initialValues={
          cloneSeed || seededDate
            ? {
                ...(cloneSeed
                  ? {
                      title: cloneSeed.title,
                      placeName: cloneSeed.placeName,
                      categories: cloneSeed.categories,
                      tags: cloneSeed.tags,
                    }
                  : {}),
                // Only the date. The time still comes from the clock on mount,
                // because the day panel says nothing about it — and a clone
                // carries no date of its own (`cloneSeedFromEntry` leaves the
                // date and time to be filled in fresh), so the two never
                // disagree about which day the form opens on.
                ...(seededDate ? { date: seededDate } : {}),
              }
            : undefined
        }
        // The unsaved draft is kept only on the plain form: a clone arrives with
        // its own values, and a leftover draft must not overwrite them. A
        // `?date=` seed does keep one — the draft wins over the day (Min,
        // 2026-12-18).
        // Preferences → "Keep draft for new entry" off keeps none at all (Min, 2026-12-28).
        draftKey={cloneSeed || !preferences.keepNewEntryDraft ? undefined : journalDraftStorageKey(userId)}
        serverDraft={serverDraft}
        initialLocations={cloneSeed?.locations}
        initialPersons={clonePersons}
        // Saving closes the screen, the same as Close (Min, 2026-12-22). This used
        // to apply only to clones; a plain save cleared the form for another
        // entry. On the one-screen shell "closes" means this tab closes and the
        // tab that opened it comes back (the Calendar, an entry, Home); with no
        // tab bar it is the Journal home.
        //
        // `replace`, not `push`: the form has already been saved, so Back should
        // not land on it again. On a clone it would come back pre-filled and one
        // click away from writing the same entry a second time.
        onSaved={() =>
          moduleTabs
            ? moduleTabs.closeCurrentTab({ replace: true })
            : router.replace(JOURNAL_HOME_PATH)
        }
        categoryOptions={categoryOptions}
        tagOptions={tagOptions}
        preferences={preferences}
        contentTextures={contentTextures}
        prefillTemplates={prefillTemplates}
        taxonomyCombos={taxonomyCombos}
        locationCategoryOptions={locationCategoryOptions}
        locationTagOptions={locationTagOptions}
      />
    </CollapsibleCard>
  );
}
