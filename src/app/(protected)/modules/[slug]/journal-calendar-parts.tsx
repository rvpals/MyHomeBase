// Pieces both Journal Calendar layouts draw: the props type, the tint and heat
// lookups, the open day's selection state (tick, Merge, Lock, Unlock, Delete),
// and the dialogs that float over either layout.
//
// Lifted out of journal-calendar-view.tsx so the phone layout
// (journal-calendar-view-compact.tsx) never imports a private piece of the
// desktop file, and so each dialog and each bulk handler exists once
// (compact-screen-coding-guide.md §4).

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BulkConfirm } from "@/components/bulk-confirm";
import { Button } from "@/components/button";
import { Modal } from "@/components/modal";
import { getIconSlot } from "@/lib/icons";
import type { TintColor } from "@/lib/shared/tint";
import {
  ENCRYPTED_TITLE_PLACEHOLDER,
  emptyFilter,
  formatCalendarDayHeading,
  type CalendarCategoryColors,
  type JournalCalendarScope,
  type JournalEntry,
  type JournalTaxonomyCombo,
} from "@/lib/journal";
import { recycleJournalEntryAction } from "./journal-actions";
import {
  deleteJournalEntriesAction,
  bulkLockJournalEntriesAction,
  type BulkRefreshScope,
} from "./journal-bulk-actions";
import {
  JournalMergeDialogs,
  useJournalMerge,
  type MergeFormOptions,
} from "./journal-merge-flow";
import { JournalDayExpenses } from "./journal-day-expenses";
import { JournalPhotosHost } from "./journal-photos-host";
import { JournalOnThisDayDialog } from "./journal-on-this-day-dialog";
import type { JournalCalendarState } from "./use-journal-calendar";

/**
 * What the photo dialog is currently showing — one day, or a whole period.
 *
 * One piece of state for both buttons rather than two, so the two can never be open at
 * once. Cleared to `undefined` when the dialog closes, which is what returns the reader
 * to the calendar.
 */
export type PhotoRequest = { kind: "day"; date: string } | { kind: "range"; from: string; to: string };

/** Remembers the reader's Jump format between visits — a habit, not domain data. */
export const JUMP_FORMAT_STORAGE_KEY = "myhomebase:journal-calendar-jump-format";

// The $ on the open day's panel. Resolved once at module scope — `getIconSlot`
// is a lookup over a frozen table, not a hook.
export const DAY_EXPENSES_SLOT = getIconSlot("journal_calendar_day_expenses")!;

export interface JournalCalendarViewProps {
  scope: JournalCalendarScope;
  /** Any day inside the period being shown, "YYYY-MM-DD". */
  anchor: string;
  /** Today, resolved on the server so the highlight matches the server's day. */
  today: string;
  /** The clicked day, if the URL carries one. */
  selectedDate?: string;
  /** Every entry in the visible range, from listEntriesInDateRange. */
  entries: JournalEntry[];
  /** Category/tag name → icon URL, for the viewer dialog. */
  categoryIcons: Record<string, string>;
  tagIcons: Record<string, string>;
  /**
   * Whether this reader has been granted the Expense module. False hides the
   * open day's $ button. Decided on the server by `JournalCalendarPanel`; the
   * guard that matters is `requireModuleAccess` inside the action behind it.
   */
  canSeeExpense?: boolean;
  /** Category → tint key, for the entry dots (migration 0172). */
  categoryColors?: CalendarCategoryColors;
  /** What the Merge bulk action's entry form needs, read on the server. */
  mergeFormOptions: MergeFormOptions;
  /**
   * Saved taxonomy combos, for the edit form inside the Today in history
   * dialog. Not used by the calendar itself — threaded through because that
   * dialog opens a full, editable entry.
   */
  taxonomyCombos?: JournalTaxonomyCombo[];
}

/**
 * The dot class for each tint key. Spelled out, not interpolated: Tailwind and the
 * CSS bundle are scanned as source text, so `clip-tint-${key}` would never be
 * emitted. `""` is the default dot, which `.tint-dot` draws in the theme accent.
 */
export const DOT_CLASS = {
  "": "tint-dot",
  rose: "tint-dot clip-tint-rose",
  amber: "tint-dot clip-tint-amber",
  sage: "tint-dot clip-tint-sage",
  ocean: "tint-dot clip-tint-ocean",
  indigo: "tint-dot clip-tint-indigo",
  slate: "tint-dot clip-tint-slate",
} satisfies Record<TintColor | "", string>;

/**
 * The colour for each heat level, indexed 0–CALENDAR_HEAT_LEVELS (so one more
 * entry than there are levels). Shared by the day squares and the legend, so the
 * two can't show different scales.
 */
export const HEAT_SHADES: readonly string[] = [
  "bg-paper",
  "bg-brass-soft",
  "bg-brass/40",
  "bg-brass/70",
  "bg-brass",
];

// --- The dialogs over either layout ------------------------------------------

/** The photo, expenses and Today in history dialogs, keyed to what they show. */
export function JournalCalendarOverlays({
  calendar,
  categoryIcons,
  tagIcons,
  mergeFormOptions,
  taxonomyCombos,
  canSeeExpense,
}: {
  calendar: JournalCalendarState;
  categoryIcons: Record<string, string>;
  tagIcons: Record<string, string>;
  mergeFormOptions: MergeFormOptions;
  taxonomyCombos: JournalTaxonomyCombo[];
  canSeeExpense: boolean;
}) {
  const { expensesDate, setExpensesDate, historyDate, setHistoryDate, photoRequest, setPhotoRequest } =
    calendar;
  return (
    <>
      {expensesDate ? (
        // Keyed by the day, for the reason the photo dialog above is: pressing a
        // different day's button while one is open must remount rather than
        // leave the first day's figures under a new heading.
        <JournalDayExpenses
          key={expensesDate}
          date={expensesDate}
          onClose={() => setExpensesDate(undefined)}
        />
      ) : null}

      {historyDate ? (
        // Keyed by the date, like the two dialogs around it: pressing another
        // cell's button while one is open must remount rather than leave the
        // first date's list sitting under a new heading.
        //
        // Not drawn from the Display stage — that grid renders no controls at
        // all, because a dialog raised there would open *behind* the fullscreened
        // element and be invisible.
        <JournalOnThisDayDialog
          key={historyDate}
          date={historyDate}
          categoryIcons={categoryIcons}
          tagIcons={tagIcons}
          // Combos ride along so the dialog grid's Bulk overwrite gets its
          // "Prefill Category/Tags Combo" button too.
          formOptions={{ ...mergeFormOptions, taxonomyCombos }}
          taxonomyCombos={taxonomyCombos}
          canSeeExpense={canSeeExpense}
          onClose={() => setHistoryDate(undefined)}
        />
      ) : null}

      {photoRequest ? (
        // Keyed by what it is showing, so pressing a different day's button while one
        // is open remounts the dialog rather than leaving the first scan's results in
        // place under a new title.
        <JournalPhotosHost
          key={photoRequest.kind === "day" ? photoRequest.date : `${photoRequest.from}..${photoRequest.to}`}
          date={photoRequest.kind === "day" ? photoRequest.date : undefined}
          range={
            photoRequest.kind === "range"
              ? { from: photoRequest.from, to: photoRequest.to }
              : undefined
          }
          // The button press WAS the "go and look" instruction here, unlike the entry
          // card where the card renders whether or not anyone wants photos.
          autoLookup
          onClose={() => setPhotoRequest(undefined)}
        />
      ) : null}
    </>
  );
}

// --- The open day's selection -------------------------------------------------

/**
 * The open day's list state: the ticks, the bulk actions (Merge, Lock, Unlock,
 * Delete) and the single-entry delete. Both layouts draw the list their own way
 * and call these same handlers.
 */
export function useJournalDaySelection({
  entries,
  mergeFormOptions,
}: {
  entries: JournalEntry[];
  mergeFormOptions: MergeFormOptions;
}) {
  const router = useRouter();
  /** The row whose Delete was pressed, if the confirmation is open. */
  const [deleting, setDeleting] = useState<JournalEntry | undefined>(undefined);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const [notice, setNotice] = useState("");

  // Bulk selection. Ids, not rows: the rows are props that change on every
  // refresh, and `selectedRows` below re-derives from them so an entry that was
  // just deleted drops out of the selection by itself.
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [confirmDelete, setConfirmDelete] = useState(false);
  // The target state, not a toggle — Lock and Unlock are two buttons.
  const [confirmLock, setConfirmLock] = useState<{ isLocked: boolean } | undefined>(undefined);
  const [isBulkBusy, setIsBulkBusy] = useState(false);
  const selectedRows = entries.filter((entry) => selectedIds.has(entry.id));
  const allSelected = entries.length > 0 && selectedRows.length === entries.length;
  const clearSelection = () => setSelectedIds(new Set());
  // The `keepSelectionAfterBulkAction` preference: with it on, a finished bulk
  // action leaves the ticks. Deleted rows still drop out — `selectedRows` is
  // derived from the current `entries`. The Clear button always clears.
  const keepSelection = mergeFormOptions.preferences.keepSelectionAfterBulkAction;
  const clearAfterBulk = () => {
    if (!keepSelection) clearSelection();
  };

  // The bulk actions hand back a re-read of a grid's rows for a scope. The
  // calendar has no such grid — its rows are props — so the scope is only the
  // cheapest valid one and the result is ignored in favour of router.refresh().
  const refreshScope = (): BulkRefreshScope => ({ tab: "main", filter: emptyFilter() });

  const merging = useJournalMerge({
    scope: refreshScope,
    applyRows: (_rows, message) => {
      setNotice(message);
      router.refresh();
    },
    setError,
    setNotice,
    setBusy: setIsBulkBusy,
    keepSelection,
    // The Calendar alone merges locked entries: the reader ticks one day's
    // entries deliberately. The merged entry saves locked if any source was.
    includeLocked: true,
  });

  function toggleEntry(id: number) {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function runBulkDelete() {
    setIsBulkBusy(true);
    setError(undefined);
    try {
      const result = await deleteJournalEntriesAction(
        selectedRows.map((entry) => entry.id),
        refreshScope(),
      );
      setConfirmDelete(false);
      if (!result.ok) {
        setError(result.error ?? "Failed to delete the selected entries.");
        return;
      }
      clearAfterBulk();
      setNotice(result.message ?? "Entries deleted.");
      router.refresh();
    } finally {
      setIsBulkBusy(false);
    }
  }

  async function runBulkLock(isLocked: boolean) {
    setIsBulkBusy(true);
    setError(undefined);
    try {
      const result = await bulkLockJournalEntriesAction(
        selectedRows.map((entry) => entry.id),
        isLocked,
        refreshScope(),
      );
      setConfirmLock(undefined);
      if (!result.ok) {
        setError(result.error ?? "Failed to update the selected entries.");
        return;
      }
      clearAfterBulk();
      setNotice(result.message ?? "Entries updated.");
      router.refresh();
    } finally {
      setIsBulkBusy(false);
    }
  }

  /**
   * Recycles the entry, then re-reads the period from the server.
   *
   * `router.refresh()` rather than dropping the row from a local copy: this
   * view holds no entry state of its own — the grid cells, the counts in the
   * toolbar and this list are all derived from the `entries` prop — so patching
   * one list would leave the deleted entry's title sitting in its calendar cell.
   */
  async function handleDelete(entry: JournalEntry) {
    setIsDeleting(true);
    setError(undefined);
    try {
      const result = await recycleJournalEntryAction(entry.id);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setDeleting(undefined);
      router.refresh();
    } finally {
      setIsDeleting(false);
    }
  }

  return {
    deleting,
    setDeleting,
    isDeleting,
    error,
    setError,
    notice,
    selectedIds,
    setSelectedIds,
    confirmDelete,
    setConfirmDelete,
    confirmLock,
    setConfirmLock,
    isBulkBusy,
    setIsBulkBusy,
    selectedRows,
    allSelected,
    clearSelection,
    merging,
    toggleEntry,
    runBulkDelete,
    runBulkLock,
    handleDelete,
  };
}

export type JournalDaySelection = ReturnType<typeof useJournalDaySelection>;

/** The merge flow and the three confirmations the open day's list raises. */
export function JournalDaySelectionDialogs({
  selection,
  mergeFormOptions,
}: {
  selection: JournalDaySelection;
  mergeFormOptions: MergeFormOptions;
}) {
  const {
    merging,
    isBulkBusy,
    setIsBulkBusy,
    confirmDelete,
    setConfirmDelete,
    selectedRows,
    runBulkDelete,
    confirmLock,
    setConfirmLock,
    runBulkLock,
    deleting,
    setDeleting,
    isDeleting,
    handleDelete,
  } = selection;
  return (
    <>
      <JournalMergeDialogs
        merge={merging.merge}
        cleanup={merging.cleanup}
        formOptions={mergeFormOptions}
        isBusy={isBulkBusy}
        onMergeClose={merging.close}
        onSavingChange={setIsBulkBusy}
        onMergeSaved={(saved) => void merging.handleSaved(saved)}
        onCleanupKeep={merging.keep}
        onCleanupDelete={(sourceIds) => void merging.runCleanup(sourceIds)}
      />

      {confirmDelete && (
        <BulkConfirm
          title="Delete these entries?"
          description="They move to the recycle bin under Data Management, and can be restored from there."
          count={selectedRows.length}
          noun={{ one: "entry", many: "entries" }}
          caveat={
            selectedRows.some((entry) => entry.isLocked) ? (
              <>
                Some of these are <span className="text-ink">locked</span>. They move to the bin
                too, still locked — restoring one brings it back locked.
              </>
            ) : undefined
          }
          confirmLabel="Delete"
          isBusy={isBulkBusy}
          onCancel={() => setConfirmDelete(false)}
          onConfirm={() => void runBulkDelete()}
        />
      )}

      {confirmLock && (
        <BulkConfirm
          title={confirmLock.isLocked ? "Lock these entries?" : "Unlock these entries?"}
          description={
            confirmLock.isLocked
              ? "A locked entry can't be edited or deleted on its own screen until it is unlocked."
              : "Unlocking makes these entries editable again."
          }
          count={selectedRows.length}
          noun={{ one: "entry", many: "entries" }}
          caveat={(() => {
            const unchanged = selectedRows.filter(
              (entry) => entry.isLocked === confirmLock.isLocked,
            ).length;
            if (unchanged === 0) return undefined;
            return (
              <>
                {unchanged === 1 ? "1 is" : `${unchanged} are`} already{" "}
                {confirmLock.isLocked ? "locked" : "unlocked"} and will be left alone.
              </>
            );
          })()}
          confirmLabel={confirmLock.isLocked ? "Lock" : "Unlock"}
          tone="primary"
          isBusy={isBulkBusy}
          onCancel={() => setConfirmLock(undefined)}
          onConfirm={() => void runBulkLock(confirmLock.isLocked)}
        />
      )}

      {deleting && (
        <Modal
          title="Delete this entry?"
          // The title an encrypted entry can't show is replaced by the
          // placeholder: naming the row is the point of this dialog, and a
          // blank description would leave the reader guessing which one.
          description={
            deleting.isEncrypted
              ? ENCRYPTED_TITLE_PLACEHOLDER
              : deleting.title.trim() === ""
                ? "(untitled)"
                : deleting.title
          }
          isBusy={isDeleting}
          onClose={() => setDeleting(undefined)}
          footer={
            <>
              <Button
                variant="secondary"
                disabled={isDeleting}
                onClick={() => setDeleting(undefined)}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                disabled={isDeleting}
                onClick={() => void handleDelete(deleting)}
              >
                {isDeleting ? "Deleting…" : "Delete"}
              </Button>
            </>
          }
        >
          <p className="text-sm text-ink">
            {formatCalendarDayHeading(deleting.date)}
            {deleting.time === "" ? "" : ` at ${deleting.time.slice(0, 5)}`}
          </p>
          <p className="mt-2 text-sm text-muted">
            It moves to the recycle bin and can be restored from Data Management → Recycle
            Bin.
          </p>
          {deleting.isLocked && (
            <p className="mt-2 text-sm text-muted">
              This entry is <span className="text-ink">locked</span>. It moves to the bin with the
              lock intact, so restoring it brings it back locked.
            </p>
          )}
        </Modal>
      )}
    </>
  );
}
