"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { BulkConfirm } from "@/components/bulk-confirm";
import { Button } from "@/components/button";
import { CollapsibleCard } from "@/components/collapsible-card";
import { DataGrid, type DataGridColumn } from "@/components/data-grid";
import { DayExpensesDialog } from "@/components/day-expenses-dialog";
import { IconSelect } from "@/components/icon-select";
import { Modal } from "@/components/modal";
import { ViewModeSwitch, type ViewModeOption } from "@/components/view-mode-switch";
import {
  TRANSACTION_GROUP_BYS,
  TRANSACTION_GROUP_BY_LABELS,
  TRANSACTION_STATUSES,
  buildExpensesOnDateView,
  groupTransactions,
  isTransactionGroupBy,
  parseMoneyToCents,
  resolveExpenseDateWindow,
  type AmountSignMode,
  type BulkTransactionEditInput,
  type CreditCardAccount,
  type ExpenseCategory,
  type ExpenseTransaction,
  type ExpenseVendor,
  type TransactionGroup,
  type TransactionGroupBy,
  type TransactionStatus,
} from "@/lib/expense";
import {
  bulkEditTransactionsAction,
  deleteTransactionAction,
  deleteTransactionsAction,
  saveTransactionAction,
  setTransactionAmountSignsAction,
} from "./expense-actions";
import { expenseSectionHref } from "./expense-sections";
import {
  CardThumbnail,
  CategoryIconThumbnail,
  VendorIconThumbnail,
  categoryIconSelectOptions,
  categoryIconUrlsByName,
  formatCents,
  todayIso,
  vendorIconFor,
  vendorIconSelectOptions,
  vendorIconUrlsByName,
} from "./expense-shared";

/** What the picker calls an empty category — blank means "not categorised yet". */
const UNCATEGORISED_LABEL = "uncategorised";

/**
 * How much of a description seeds a new rule's name. Short on purpose: it's a
 * starting point the user edits, and a card description's leading characters are
 * the brand ("SQ *TGI FRID") while the tail is store and order noise.
 */
const RULE_NAME_SEED_LENGTH = 10;

const INPUT_CLASS =
  "w-full rounded-md border border-line bg-paper px-3 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass";

/** Row-action glyphs. Local one-offs: only this grid uses them. */
function PencilIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4"
      aria-hidden="true"
    >
      <path d="M4 20h4l10-10a2.5 2.5 0 0 0-3.5-3.5L4.5 16.5z" />
      <path d="M13.5 6.5l4 4" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4"
      aria-hidden="true"
    >
      <path d="M4 7h16" />
      <path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7" />
      <path d="M6.5 7l.8 12a1.5 1.5 0 0 0 1.5 1.4h6.4a1.5 1.5 0 0 0 1.5-1.4l.8-12" />
      <path d="M10 11v6M14 11v6" />
    </svg>
  );
}

const emptyForm = (accountId: number) => ({
  transactionDate: todayIso(),
  postingDate: "",
  transactionAccountId: accountId,
  transactionDescription: "",
  categoryName: "",
  vendor: "",
  amountText: "",
  note: "",
  status: "new" as TransactionStatus,
});

function TransactionForm({
  accounts,
  categories,
  vendors,
  editing,
  onDone,
}: {
  accounts: CreditCardAccount[];
  categories: ExpenseCategory[];
  vendors: ExpenseVendor[];
  editing?: ExpenseTransaction;
  onDone: () => void;
}) {
  const router = useRouter();
  const [form, setForm] = useState(() =>
    editing
      ? {
          transactionDate: editing.transactionDate,
          postingDate: editing.postingDate,
          transactionAccountId: editing.transactionAccountId,
          transactionDescription: editing.transactionDescription,
          categoryName: editing.categoryName,
          vendor: editing.vendor,
          amountText: (editing.amountCents / 100).toFixed(2),
          note: editing.note,
          status: editing.status,
        }
      : emptyForm(accounts[0]?.id ?? 0),
  );
  const [error, setError] = useState<string | undefined>(undefined);
  const [isSaving, setIsSaving] = useState(false);

  function update<K extends keyof ReturnType<typeof emptyForm>>(
    field: K,
    value: ReturnType<typeof emptyForm>[K],
  ) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function handleSave() {
    const amountCents = parseMoneyToCents(form.amountText);
    if (amountCents === undefined) {
      setError("Enter an amount, e.g. 20.33 (negative for a refund).");
      return;
    }
    setIsSaving(true);
    setError(undefined);
    try {
      const result = await saveTransactionAction(editing?.id, {
        transactionDate: form.transactionDate,
        postingDate: form.postingDate,
        transactionAccountId: form.transactionAccountId,
        transactionDescription: form.transactionDescription,
        categoryName: form.categoryName,
        vendor: form.vendor,
        amountCents,
        note: form.note,
        status: form.status,
        // Typed in by hand, so it hasn't been through the rules yet.
        processed: editing?.processed ?? false,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      if (!editing) setForm(emptyForm(form.transactionAccountId));
      onDone();
      router.refresh();
    } finally {
      setIsSaving(false);
    }
  }

  if (accounts.length === 0) {
    return (
      <p className="text-sm text-muted">
        Add a credit-card account under Meta Data first — every transaction belongs to one.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {error && <p className="text-sm text-red-400">{error}</p>}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-ink">Transaction date</span>
          <input
            type="date"
            value={form.transactionDate}
            onChange={(event) => update("transactionDate", event.target.value)}
            className={INPUT_CLASS}
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-ink">Posting date</span>
          <input
            type="date"
            value={form.postingDate}
            onChange={(event) => update("postingDate", event.target.value)}
            className={INPUT_CLASS}
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-ink">Account</span>
          <select
            value={form.transactionAccountId}
            onChange={(event) => update("transactionAccountId", Number(event.target.value))}
            className={INPUT_CLASS}
          >
            {accounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.name}
              </option>
            ))}
          </select>
        </label>

        <label className="block text-sm sm:col-span-2">
          <span className="mb-1 block font-medium text-ink">Description</span>
          <input
            value={form.transactionDescription}
            onChange={(event) => update("transactionDescription", event.target.value)}
            placeholder="Vendor as it appears on the statement"
            className={INPUT_CLASS}
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-ink">Amount</span>
          <input
            value={form.amountText}
            onChange={(event) => update("amountText", event.target.value)}
            placeholder="20.33"
            className={INPUT_CLASS}
          />
          <span className="mt-1 block text-xs text-muted">Negative for a refund or payment</span>
        </label>

        <label className="block text-sm">
          <span className="mb-1 block font-medium text-ink">Vendor</span>
          {/*
            Typing filters the saved vendors so an existing one takes two
            keystrokes, but free text still commits: the saved list is only what
            has been curated under Meta Data, and most vendors on a statement
            were never saved. The list is the shortcut, not the constraint.
          */}
          <IconSelect
            options={vendorIconSelectOptions(vendors)}
            value={form.vendor}
            onChange={(vendor) => update("vendor", vendor)}
            createLabel="vendor"
            clearLabel="— no vendor —"
            placeholder="Pick one, or type a new name"
            ariaLabel="Vendor"
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-ink">Category</span>
          <IconSelect
            options={categoryIconSelectOptions(categories)}
            value={form.categoryName}
            onChange={(categoryName) => update("categoryName", categoryName)}
            // Saving registers a name that isn't on the list yet, so typing one
            // here is how a category gets created. The row just makes that visible.
            createLabel="category"
            clearLabel={`— ${UNCATEGORISED_LABEL} —`}
            placeholder="Pick one, or type a new name"
            ariaLabel="Category"
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-ink">Status</span>
          <select
            value={form.status}
            onChange={(event) => update("status", event.target.value as TransactionStatus)}
            className={INPUT_CLASS}
          >
            {TRANSACTION_STATUSES.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        </label>

        <label className="block text-sm sm:col-span-3">
          <span className="mb-1 block font-medium text-ink">Note</span>
          <input
            value={form.note}
            onChange={(event) => update("note", event.target.value)}
            className={INPUT_CLASS}
          />
        </label>
      </div>

      <div className="flex gap-2">
        <Button onClick={handleSave} disabled={isSaving}>
          {isSaving ? "Saving…" : editing ? "Save changes" : "Add transaction"}
        </Button>
        {editing && (
          <Button variant="secondary" onClick={onDone} disabled={isSaving}>
            Cancel
          </Button>
        )}
      </div>
    </div>
  );
}

/**
 * The bulk-editable fields, in the order the dialog lists them. Transaction date
 * and amount are absent here *and* in `bulkTransactionEditSchema` — the schema is
 * what actually enforces it, this list only decides what's on screen.
 */
const BULK_FIELDS = [
  { field: "categoryName", label: "Category" },
  { field: "vendor", label: "Vendor" },
  { field: "status", label: "Status" },
  { field: "processed", label: "Processed" },
  { field: "transactionAccountId", label: "Account" },
  { field: "note", label: "Note" },
  { field: "transactionDescription", label: "Description" },
] as const;

type BulkField = (typeof BULK_FIELDS)[number]["field"];

/**
 * Bulk edit for the selected rows: tick a field to include it, type the value
 * that every selected transaction should get. A ticked field with an empty value
 * clears it — that's what "apply this value to all" has to mean.
 *
 * Local to this view rather than a shared component: the field list is
 * expense-specific. Promote it if a second grid needs the same thing.
 */
function BulkEditDialog({
  selected,
  accounts,
  categories,
  vendors,
  onCancel,
  onApplied,
}: {
  selected: ExpenseTransaction[];
  accounts: CreditCardAccount[];
  categories: ExpenseCategory[];
  vendors: ExpenseVendor[];
  onCancel: () => void;
  onApplied: (count: number) => void;
}) {
  const [enabled, setEnabled] = useState<Set<BulkField>>(new Set());
  const [values, setValues] = useState<Record<BulkField, string>>({
    categoryName: "",
    vendor: "",
    status: "new",
    processed: "yes",
    transactionAccountId: String(accounts[0]?.id ?? ""),
    note: "",
    transactionDescription: "",
  });
  const [error, setError] = useState<string | undefined>(undefined);
  const [isSaving, setIsSaving] = useState(false);

  function toggleField(field: BulkField) {
    setEnabled((current) => {
      const next = new Set(current);
      if (next.has(field)) next.delete(field);
      else next.add(field);
      return next;
    });
  }

  function updateValue(field: BulkField, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  async function handleApply() {
    // Only the ticked fields go into the change set; the rest stay untouched.
    const changes: BulkTransactionEditInput = {};
    if (enabled.has("categoryName")) changes.categoryName = values.categoryName;
    if (enabled.has("vendor")) changes.vendor = values.vendor;
    if (enabled.has("status")) changes.status = values.status as TransactionStatus;
    if (enabled.has("processed")) changes.processed = values.processed === "yes";
    if (enabled.has("transactionAccountId")) {
      changes.transactionAccountId = Number(values.transactionAccountId);
    }
    if (enabled.has("note")) changes.note = values.note;
    if (enabled.has("transactionDescription")) {
      changes.transactionDescription = values.transactionDescription;
    }

    setIsSaving(true);
    setError(undefined);
    try {
      const result = await bulkEditTransactionsAction(
        selected.map((row) => row.id),
        changes,
      );
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onApplied(result.count ?? 0);
    } finally {
      setIsSaving(false);
    }
  }

  function renderControl(field: BulkField) {
    const isEnabled = enabled.has(field);
    const shared = {
      disabled: !isEnabled,
      className: `${INPUT_CLASS} disabled:opacity-40`,
      value: values[field],
      onChange: (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
        updateValue(field, event.target.value),
      "aria-label": BULK_FIELDS.find((entry) => entry.field === field)?.label,
    };

    if (field === "status") {
      return (
        <select {...shared}>
          {TRANSACTION_STATUSES.map((status) => (
            <option key={status} value={status}>
              {status}
            </option>
          ))}
        </select>
      );
    }
    if (field === "processed") {
      return (
        <select {...shared}>
          <option value="yes">yes</option>
          <option value="no">no — re-queue for clean-up</option>
        </select>
      );
    }
    if (field === "transactionAccountId") {
      return (
        <select {...shared}>
          {accounts.map((account) => (
            <option key={account.id} value={account.id}>
              {account.name}
            </option>
          ))}
        </select>
      );
    }
    if (field === "categoryName") {
      // Not the `shared` spread: IconSelect raises the value itself rather than a
      // change event, so it can't take a plain input's handler.
      return (
        <IconSelect
          options={categoryIconSelectOptions(categories)}
          value={values.categoryName}
          onChange={(categoryName) => updateValue("categoryName", categoryName)}
          createLabel="category"
          clearLabel="— clear the category —"
          disabled={!isEnabled}
          placeholder={isEnabled ? "Leave blank to clear this field" : ""}
          ariaLabel="Category"
          className="disabled:opacity-40"
        />
      );
    }
    if (field === "vendor") {
      // Same as the category above: IconSelect raises the value itself, so it
      // can't take `shared`'s change event.
      return (
        <IconSelect
          options={vendorIconSelectOptions(vendors)}
          value={values.vendor}
          onChange={(vendor) => updateValue("vendor", vendor)}
          createLabel="vendor"
          clearLabel="— clear the vendor —"
          disabled={!isEnabled}
          placeholder={isEnabled ? "Leave blank to clear this field" : ""}
          ariaLabel="Vendor"
          className="disabled:opacity-40"
        />
      );
    }
    return <input {...shared} placeholder={isEnabled ? "Leave blank to clear this field" : ""} />;
  }

  return (
    <Modal
      title={`Bulk edit ${selected.length} transaction(s)`}
      description="Tick a field to apply its value to every selected transaction. Unticked fields are left as they are, and a ticked field left blank clears it. Transaction date and amount can't be bulk edited."
      onClose={onCancel}
      isBusy={isSaving}
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} disabled={isSaving}>
            Cancel
          </Button>
          <Button onClick={handleApply} disabled={isSaving || enabled.size === 0}>
            {isSaving ? "Applying…" : `Apply to ${selected.length}`}
          </Button>
        </>
      }
    >
      {error && <p className="mb-3 text-sm text-red-400">{error}</p>}

      <div className="flex flex-col gap-3">
        {BULK_FIELDS.map(({ field, label }) => (
          <div key={field} className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[11rem_1fr]">
            <label className="flex items-center gap-2 text-sm font-medium text-ink">
              <input
                type="checkbox"
                checked={enabled.has(field)}
                onChange={() => toggleField(field)}
              />
              {label}
            </label>
            {renderControl(field)}
          </div>
        ))}
      </div>

    </Modal>
  );
}

/** The view switcher's options, labelled by the library rather than here. */
const VIEW_MODE_OPTIONS: readonly ViewModeOption<TransactionGroupBy>[] = TRANSACTION_GROUP_BYS.map(
  (groupBy) => ({
    key: groupBy,
    label: TRANSACTION_GROUP_BY_LABELS[groupBy],
    hint:
      groupBy === "all"
        ? "Every transaction in one list"
        : `Group transactions by ${TRANSACTION_GROUP_BY_LABELS[groupBy].toLowerCase()}`,
  }),
);

/** A chevron that points down when its group is open. A state glyph, so bare. */
function DisclosureIcon({ isOpen }: { isOpen: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`h-4 w-4 shrink-0 transition-transform motion-reduce:transition-none ${
        isOpen ? "rotate-90" : ""
      }`}
      aria-hidden="true"
    >
      <path d="M9 6l6 6-6 6" />
    </svg>
  );
}

/**
 * One group's header row: what it is, how many rows, what they come to.
 *
 * A button rather than a div with a click handler, so it's focusable and
 * space/enter work — the whole row is the target, which is what a 44px touch
 * hit-area needs.
 */
function GroupHeaderRow({
  group,
  account,
  isOpen,
  onToggle,
}: {
  group: TransactionGroup;
  account?: CreditCardAccount;
  isOpen: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={isOpen}
      className={`flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-brass-soft/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brass motion-reduce:transition-none ${
        isOpen ? "bg-brass-soft/40" : ""
      }`}
    >
      <DisclosureIcon isOpen={isOpen} />
      {account && <CardThumbnail account={account} />}
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium text-ink">{group.label}</span>
        {group.sublabel !== "" && (
          <span className="block truncate text-xs text-muted">{group.sublabel}</span>
        )}
      </span>
      <span className="shrink-0 text-xs text-muted">
        {group.transactionCount} txn{group.transactionCount === 1 ? "" : "s"}
      </span>
      <span
        className={`shrink-0 font-mono text-sm font-semibold ${
          group.totalCents < 0 ? "text-emerald-400" : "text-ink"
        }`}
      >
        {formatCents(group.totalCents)}
      </span>
    </button>
  );
}

/** A bulk sign change or delete on ticked transactions, waiting on its confirmation. */
interface PendingBulkAction {
  action: { kind: "sign"; mode: AmountSignMode } | { kind: "delete" };
  rows: ExpenseTransaction[];
  clearSelection: () => void;
}

export function ExpenseTransactionsView({
  transactions,
  accounts,
  categories,
  vendors,
  requestedGroupBy,
  requestedGroupKey,
  requestedDate,
  requestedDateWindowDays,
}: {
  transactions: ExpenseTransaction[];
  accounts: CreditCardAccount[];
  categories: ExpenseCategory[];
  vendors: ExpenseVendor[];
  /**
   * From ?groupBy= / ?group=, set by the Meta Data cards. Seeds the initial view
   * only — once the screen is open the switcher owns the grouping, so arriving
   * on "Gas" doesn't stop you looking at anything else.
   */
  requestedGroupBy?: string;
  requestedGroupKey?: string;
  /**
   * From ?date= / ?days= — the cross-module entry point. Arriving with a date
   * opens the day dialog over this screen; closing it strips the params and
   * leaves the reader on the full list, which is the whole reason this lands
   * here rather than on a screen of its own.
   */
  requestedDate?: string;
  requestedDateWindowDays?: number;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [editing, setEditing] = useState<ExpenseTransaction | undefined>(undefined);
  // The form card is *controlled* rather than left to its own `defaultOpen`.
  // `defaultOpen` seeds `useState` once at mount, so a later `setEditing(row)`
  // populated the form but left the card collapsed — the row's Edit button did
  // nothing visible. Driving `open` from here means picking a row opens the card.
  //
  // Starts open only when there's nothing to list, which is the state where the
  // form is the whole point of the screen.
  const [isFormOpen, setIsFormOpen] = useState(transactions.length === 0);
  // The form card sits at the top of the screen while the Edit button that fills
  // it can be far down a long grid, so opening the card is not the same as the
  // user seeing it. Scrolled to on edit, which is also what makes the change of
  // focus legible rather than the page appearing not to react.
  const formCardRef = useRef<HTMLDivElement>(null);

  // `?new=1` is the hero's "+ Add transaction" (2026-12-26): open the card as a fresh
  // Add. Adjusted during render (not in an effect) so the card is open on the first
  // paint, and again when the link is followed while this tab is already showing.
  const wantsNew = searchParams.get("new") === "1";
  const [handledNew, setHandledNew] = useState(false);
  if (wantsNew && !handledNew) {
    setHandledNew(true);
    setEditing(undefined);
    setIsFormOpen(true);
  } else if (!wantsNew && handledNew) {
    setHandledNew(false);
  }
  // Then drop the param. The tab remembers its full URL, so leaving it would reopen
  // the form every time the reader came back to this tab. Other params survive.
  useEffect(() => {
    if (!wantsNew) return;
    const params = new URLSearchParams(searchParams.toString());
    params.delete("new");
    const query = params.toString();
    router.replace(`${expenseSectionHref("transactions")}${query ? `?${query}` : ""}`, { scroll: false });
  }, [wantsNew, searchParams, router]);

  /** Loads one row into the form, opens the card, and brings it into view. */
  function startEditing(row: ExpenseTransaction) {
    setEditing(row);
    setIsFormOpen(true);
    // Deferred a frame: the body only mounts once `isFormOpen` is true, so
    // scrolling now would measure the collapsed card.
    requestAnimationFrame(() => {
      formCardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }
  // Seeded from the URL when it names a grouping we know, else the flat list. An
  // unrecognised value falls back rather than throwing: these arrive from an
  // address bar, and a stale bookmark should still show the transactions.
  const [groupBy, setGroupBy] = useState<TransactionGroupBy>(() =>
    isTransactionGroupBy(requestedGroupBy) ? requestedGroupBy : "all",
  );
  // Which group is expanded. One at a time: several open grids on one page each
  // carry their own toolbar, paging and footer, which stops reading as a summary.
  //
  // Also seeded from the URL. Not validated here — a key naming a group that no
  // longer exists simply matches nothing and every group renders closed, which
  // is the right outcome for a link to a deleted category.
  const [openGroupKey, setOpenGroupKey] = useState<string | undefined>(requestedGroupKey);
  // Holds the rows the dialog is editing plus the grid's own clear-selection
  // callback, so the selection is dropped once the change lands.
  const [bulkEdit, setBulkEdit] = useState<
    { rows: ExpenseTransaction[]; clearSelection: () => void } | undefined
  >(undefined);
  const [isBulkBusy, setIsBulkBusy] = useState(false);
  // A bulk sign change or delete waiting on its confirmation dialog.
  const [confirmBulk, setConfirmBulk] = useState<PendingBulkAction>();
  // Whether the day dialog is showing. Seeded from ?date= and then owned here,
  // so closing it is instant rather than a round trip — the URL is tidied in the
  // same handler, but the dialog does not wait for the navigation to finish.
  const [isDayDialogOpen, setIsDayDialogOpen] = useState(requestedDate !== undefined);
  // What the last bulk operation did — a selection can be cleared and the rows
  // re-sorted by the refresh, so "12 updated" is the only visible confirmation.
  const [bulkResult, setBulkResult] = useState<string | undefined>(undefined);

  // The day dialog's view model, built from the rows this screen already holds
  // rather than through `expensesOnDateAction`. The action exists for the Journal,
  // which has no transactions in hand; here a second read would fetch a subset of
  // a list that is already in memory.
  //
  // `undefined` covers both "no ?date=" and "a date the library refuses". A
  // hand-mangled link shows the dialog's empty state over a perfectly usable
  // Transactions screen, which beats a 500 on a URL anyone can edit.
  const dayExpenses = useMemo(() => {
    if (requestedDate === undefined) return undefined;
    try {
      // `dateWindow`, not `window`: this is a client component.
      const dateWindow = resolveExpenseDateWindow(requestedDate, requestedDateWindowDays);
      return buildExpensesOnDateView(transactions, accounts, dateWindow);
    } catch {
      return undefined;
    }
  }, [requestedDate, requestedDateWindowDays, transactions, accounts]);

  /**
   * Closes the day dialog and takes ?date=/?days= out of the address bar.
   *
   * `replace`, not `push`: the dialog was part of arriving here, so Back should
   * return the reader to the Journal they came from, not reopen what they just
   * dismissed. Other params (?groupBy=, ?group=) are preserved — a link can
   * carry both, and dropping the grouping would silently reset the screen behind.
   */
  function closeDayDialog() {
    setIsDayDialogOpen(false);
    // Through the hook rather than `location.search`: this component renders on
    // the server first, where there is no `location` to read.
    const params = new URLSearchParams(searchParams.toString());
    params.delete("date");
    params.delete("days");
    const query = params.toString();
    router.replace(`${expenseSectionHref("transactions")}${query ? `?${query}` : ""}`, {
      scroll: false,
    });
  }

  const accountName = (id: number) => accounts.find((account) => account.id === id)?.name ?? "—";
  // A row carries only the category *name*, so the grid looks its icon up here
  // rather than scanning the category list per cell.
  const categoryIconUrls = categoryIconUrlsByName(categories);
  // Same for the vendor, which is a bare string on the row. Keyed case-insensitively
  // (see vendorIconUrlsByName) since a row's spelling need not match the saved one.
  const vendorIconUrls = vendorIconUrlsByName(vendors);

  /**
   * Flips or forces the sign of the selected amounts.
   *
   * Worth confirming even though `flip` is self-reversing: amounts drive every
   * total as a *net* sum, so a mis-click moves a category by twice the amount.
   * The confirm names the row count and, for a forced direction, warns that the
   * count reported back can be smaller — rows already on the wanted side don't
   * move.
   */
  function handleAmountSign(
    mode: AmountSignMode,
    rows: ExpenseTransaction[],
    clearSelection: () => void,
  ) {
    setConfirmBulk({ action: { kind: "sign", mode }, rows, clearSelection });
  }

  async function runAmountSign(
    mode: AmountSignMode,
    rows: ExpenseTransaction[],
    clearSelection: () => void,
  ) {
    setIsBulkBusy(true);
    try {
      const result = await setTransactionAmountSignsAction(
        rows.map((row) => row.id),
        mode,
      );
      if (!result.ok) {
        window.alert(result.error);
        return;
      }
      setBulkResult(
        mode === "flip"
          ? `Flipped the sign on ${result.count} transaction(s).`
          : `Made ${result.count} transaction(s) ${mode}.`,
      );
      clearSelection();
      router.refresh();
    } finally {
      setIsBulkBusy(false);
    }
  }

  function handleBulkDelete(rows: ExpenseTransaction[], clearSelection: () => void) {
    setConfirmBulk({ action: { kind: "delete" }, rows, clearSelection });
  }

  /** Runs the confirmed bulk action, then closes its dialog either way. */
  async function runConfirmedBulk({ action, rows, clearSelection }: PendingBulkAction) {
    if (action.kind === "sign") await runAmountSign(action.mode, rows, clearSelection);
    else await runBulkDelete(rows, clearSelection);
    setConfirmBulk(undefined);
  }

  async function runBulkDelete(rows: ExpenseTransaction[], clearSelection: () => void) {
    setIsBulkBusy(true);
    try {
      const result = await deleteTransactionsAction(rows.map((row) => row.id));
      if (!result.ok) {
        window.alert(result.error);
        return;
      }
      setBulkResult(`Deleted ${result.count} transaction(s).`);
      clearSelection();
      router.refresh();
    } finally {
      setIsBulkBusy(false);
    }
  }

  const columns: DataGridColumn<ExpenseTransaction>[] = [
    {
      key: "actions",
      compact: "detail",
      header: "Actions",
      className: "w-44",
      excludeFromRecordView: true,
      // The two icon buttons carry an accessible name and a tooltip — without
      // them the control is unlabelled for a screen reader.
      render: (row) => (
        <div className="flex items-center justify-center gap-1">
          <button
            type="button"
            // Not a bare `setEditing`: the form card is controlled, so naming the
            // row is not enough to reveal it.
            onClick={() => startEditing(row)}
            aria-label={`Edit transaction ${row.id}`}
            title="Edit"
            className="rounded-md p-1 text-brass-dark transition-colors hover:bg-brass-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
          >
            <PencilIcon />
          </button>
          <button
            type="button"
            onClick={async () => {
              if (!window.confirm("Delete this transaction?")) return;
              const result = await deleteTransactionAction(row.id);
              if (result.ok) router.refresh();
              else window.alert(result.error);
            }}
            aria-label={`Delete transaction ${row.id}`}
            title="Delete"
            className="rounded-md p-1 text-red-400 transition-colors hover:bg-red-400/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
          >
            <TrashIcon />
          </button>
          {/*
            A Link, not a button: this navigates, so middle-click and
            open-in-new-tab should work. The rules screen reads ?name=,
            ?description= and ?vendorDescription= and seeds an editable form —
            every field stays editable, and nothing is written until the user
            saves there. The full description goes over twice on purpose: once as
            the rule's own description, and once as the line to match on.
          */}
          <Link
            href={`${expenseSectionHref("transaction-rules")}?name=${encodeURIComponent(
              row.transactionDescription.slice(0, RULE_NAME_SEED_LENGTH),
            )}&description=${encodeURIComponent(
              row.transactionDescription,
            )}&vendorDescription=${encodeURIComponent(row.transactionDescription)}`}
            aria-label={`Create a rule for ${row.transactionDescription}`}
            title="Create a rule from this description"
            className="whitespace-nowrap rounded-md border border-line px-2 py-1 text-xs font-medium text-brass-dark transition-colors hover:bg-brass-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
          >
            Create Rule
          </Link>
        </div>
      ),
    },
    {
      key: "transactionDate",
      compact: "group",
      header: "Date",
      hint:
        "The date the purchase happened, as the statement reports it. Sorting, filters and the monthly charts all key off this one, not Posted.",
      value: (row) => row.transactionDate,
      render: (row) => row.transactionDate,
    },
    {
      key: "postingDate",
      compact: "detail",
      header: "Posted",
      hint:
        "When the charge settled on the card. Often a day or two after Date, and blank when the import did not supply it. Deliberately ignored when skipping already-imported rows.",
      value: (row) => row.postingDate,
      // Blank is normal — plenty of statements omit it — so say so rather than
      // leaving a cell that looks like a rendering fault.
      render: (row) => row.postingDate || "—",
    },
    {
      key: "description",
      compact: "title",
      header: "Description",
      hint:
        "The raw text from the statement. Post-import rules match against this to set the vendor and category, so editing it can change what future rules do.",
      value: (row) => row.transactionDescription,
      render: (row) => row.transactionDescription,
    },
    {
      key: "vendor",
      compact: "meta",
      header: "Vendor",
      hint:
        "Who was paid. Usually filled in by a post-import rule from the Description rather than typed.",
      value: (row) => row.vendor,
      render: (row) =>
        row.vendor === "" ? (
          ""
        ) : (
          <span className="flex items-center gap-2">
            <VendorIconThumbnail iconUrl={vendorIconFor(vendorIconUrls, row.vendor)} />
            <span>{row.vendor}</span>
          </span>
        ),
    },
    {
      key: "category",
      compact: "meta",
      header: "Category",
      hint:
        "What the spend counts as. Drives the category totals and the charts; blank means uncategorised and it still counts toward the overall total.",
      value: (row) => row.categoryName,
      render: (row) =>
        row.categoryName === "" ? (
          <span className="text-muted">{UNCATEGORISED_LABEL}</span>
        ) : (
          <span className="flex items-center gap-2">
            <CategoryIconThumbnail iconUrl={categoryIconUrls.get(row.categoryName)} />
            <span className="rounded-full bg-brass-soft px-2 py-0.5 text-xs font-semibold text-brass-dark">
              {row.categoryName}
            </span>
          </span>
        ),
    },
    {
      key: "amount",
      compact: "trailing",
      header: "Amount",
      hint:
        "A charge is POSITIVE, a refund or credit NEGATIVE. Totals are net sums, so a refund subtracts — and a wrong sign moves a total by twice the amount. Use Flip sign / Make + / Make − on a selection to correct it.",
      value: (row) => row.amountCents,
      render: (row) => (
        <span className={row.amountCents < 0 ? "text-emerald-400" : "text-ink"}>
          {formatCents(row.amountCents)}
        </span>
      ),
      className: "text-right",
      // Net spend for whatever the filters currently show — refunds are negative,
      // so this is a true net, not a gross of charges.
      aggregate: "sum",
      formatAggregate: (cents) => formatCents(cents),
    },
    {
      key: "status",
      compact: "detail",
      header: "Status",
      hint:
        "Where the row sits in the reconciliation workflow: new, reconciled or irreconcilable. Separate from Processed, which is about the rules engine.",
      value: (row) => row.status,
      render: (row) => row.status,
    },
    {
      key: "processed",
      compact: "detail",
      header: "Processed",
      hint:
        "Whether the post-import rules have been run over this row yet. Not a payment or reconciliation state — that is Status.",
      value: (row) => (row.processed ? "yes" : "no"),
      render: (row) =>
        row.processed ? (
          <span className="text-muted">yes</span>
        ) : (
          <span className="text-brass-dark">no</span>
        ),
    },
    {
      key: "account",
      compact: "detail",
      header: "Account",
      hint:
        "Which credit card the transaction belongs to. Part of what makes a row count as already imported.",
      value: (row) => accountName(row.transactionAccountId),
      render: (row) => {
        const account = accounts.find((candidate) => candidate.id === row.transactionAccountId);
        return (
          <span className="flex items-center gap-2">
            {account && <CardThumbnail account={account} />}
            {accountName(row.transactionAccountId)}
          </span>
        );
      },
    },
    {
      key: "note",
      compact: "detail",
      header: "Note",
      hint: "Your own free text. Never set by an import or a rule, so it is safe from a re-import.",
      value: (row) => row.note,
      render: (row) => row.note,
    },
  ];

  // The rollup is pure and the row list is stable between renders, so this only
  // recomputes when the data or the grouping actually changes — it walks every
  // transaction, which is worth not doing on each keystroke elsewhere.
  const groups = useMemo(
    () => groupTransactions(transactions, groupBy, accounts),
    [transactions, groupBy, accounts],
  );

  /**
   * The transaction grid over some subset of rows. One definition used by every
   * view: the flat list and each expanded group get identical columns, actions,
   * selection and export, because they are the same table looked at differently.
   */
  function renderGrid(rows: ExpenseTransaction[], storageKey: string) {
    return (
      <DataGrid
        columns={columns}
        rows={rows}
        getRowKey={(row) => row.id}
        emptyMessage="No transactions yet. Add one above, or import a statement."
        enableExport
        exportFileName="expense-transactions"
        storageKey={storageKey}
        // The row actions sit in the leading Actions column, so the grid's own
        // record-view eye is redundant here.
        enableRecordView={false}
        // The phone list layout (CompactDataGrid): Description and Amount on line
        // one, Vendor · Category on line two, a header per day with its net total,
        // and the Actions column (Edit / Delete / Create Rule) inside each row's
        // expansion. The `compact` roles on the columns above decide that.
        compactLayout="list"
        enableSelection
        renderSelectionActions={(selectedRows, clearSelection) => (
          <>
            <Button
              size="sm"
              variant="secondary"
              disabled={isBulkBusy}
              onClick={() => setBulkEdit({ rows: selectedRows, clearSelection })}
            >
              Bulk edit
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={isBulkBusy}
              onClick={() => handleAmountSign("flip", selectedRows, clearSelection)}
            >
              Flip sign
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={isBulkBusy}
              onClick={() => handleAmountSign("positive", selectedRows, clearSelection)}
            >
              Make +
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={isBulkBusy}
              onClick={() => handleAmountSign("negative", selectedRows, clearSelection)}
            >
              Make −
            </Button>
            <Button
              size="sm"
              variant="danger"
              disabled={isBulkBusy}
              onClick={() => handleBulkDelete(selectedRows, clearSelection)}
            >
              {isBulkBusy ? "Deleting…" : "Delete"}
            </Button>
          </>
        )}
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {/* The ref lives on a wrapper rather than on the card: `CollapsibleCard` is
          shared and doesn't forward one, and a scroll target here is a local need
          — not a reason to widen its API for every other caller. */}
      <div ref={formCardRef} className="scroll-mt-4">
        <CollapsibleCard
          title={editing ? `Edit transaction #${editing.id}` : "Add a transaction"}
          open={isFormOpen}
          onOpenChange={(next) => {
            setIsFormOpen(next);
            // Collapsing the card abandons the edit, so the next open is a fresh
            // "Add" rather than a half-finished row the title no longer names.
            if (!next) setEditing(undefined);
          }}
        >
          <TransactionForm
            key={editing?.id ?? "new"}
            accounts={accounts}
            categories={categories}
            vendors={vendors}
            editing={editing}
            onDone={() => {
              setEditing(undefined);
              setIsFormOpen(false);
            }}
          />
        </CollapsibleCard>
      </div>

      <div className="flex flex-col gap-3">
        <ViewModeSwitch
          options={VIEW_MODE_OPTIONS}
          value={groupBy}
          onChange={(next) => {
            setGroupBy(next);
            // Group keys are namespaced per grouping, so a key held across a
            // switch would never match — closing is the honest reset.
            setOpenGroupKey(undefined);
          }}
          label="View"
        />

        <p className="text-sm text-muted">
          {transactions.length} transaction(s).{" "}
          {groupBy === "all"
            ? "Use the search and filters to narrow the list, then tick rows to bulk edit or delete them."
            : "Open a group to search, filter and bulk edit inside it."}
          {bulkResult && <span className="ml-2 font-medium text-brass-dark">{bulkResult}</span>}
        </p>

        {groupBy === "all" ? (
          renderGrid(transactions, "expense-transactions")
        ) : groups.length === 0 ? (
          <p className="rounded-md border border-line bg-paper px-3 py-6 text-center text-sm text-muted">
            Nothing to group yet. Add a transaction above, or import a statement.
          </p>
        ) : (
          <ul className="flex flex-col divide-y divide-line overflow-hidden rounded-md border border-line bg-paper">
            {groups.map((group) => {
              const isOpen = group.key === openGroupKey;
              return (
                <li key={group.key}>
                  <GroupHeaderRow
                    group={group}
                    account={accounts.find((candidate) => candidate.id === group.accountId)}
                    isOpen={isOpen}
                    onToggle={() => setOpenGroupKey(isOpen ? undefined : group.key)}
                  />
                  {isOpen && (
                    <div className="border-t border-line bg-paper-raised p-3">
                      {group.rows.length === 0 ? (
                        <p className="py-2 text-center text-sm text-muted">
                          No transactions on this card yet.
                        </p>
                      ) : (
                        // One storageKey for every group, so the columns you
                        // arranged stay arranged as you move between them —
                        // a per-group key would make each card forget.
                        renderGrid(group.rows, "expense-transactions-group")
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {bulkEdit && (
        <BulkEditDialog
          selected={bulkEdit.rows}
          accounts={accounts}
          categories={categories}
          vendors={vendors}
          onCancel={() => setBulkEdit(undefined)}
          onApplied={(count) => {
            setBulkResult(`Updated ${count} transaction(s).`);
            bulkEdit.clearSelection();
            setBulkEdit(undefined);
            router.refresh();
          }}
        />
      )}

      {/* The cross-module landing: arriving at ?date= opens this over the list.
          No "Open in Expense" link — the reader is already in Expense, and the
          screen behind the dialog is the one that link would go to. */}
      {isDayDialogOpen && requestedDate !== undefined && (
        <DayExpensesDialog
          date={requestedDate}
          view={dayExpenses}
          // Nothing is fetched here, so a missing view is never "still loading" —
          // it is a date the library refused. Saying so beats a spinner that
          // never resolves.
          error={dayExpenses === undefined ? `"${requestedDate}" is not a date.` : undefined}
          onClose={closeDayDialog}
        />
      )}

      {/* Worth confirming even for `flip`, which undoes itself: amounts drive every
          total as a net sum, so a mis-click moves a category by twice the amount. A
          sign change is reversible, so `primary`; a delete is not. */}
      {confirmBulk && (
        <BulkConfirm
          title={
            confirmBulk.action.kind === "delete"
              ? "Delete these transactions?"
              : confirmBulk.action.mode === "flip"
                ? "Flip the sign on these transactions?"
                : `Make these transactions ${confirmBulk.action.mode}?`
          }
          description={
            confirmBulk.action.kind === "delete"
              ? "This can't be undone."
              : confirmBulk.action.mode === "flip"
                ? undefined
                : `Rows already ${confirmBulk.action.mode} are left as they are.`
          }
          count={confirmBulk.rows.length}
          noun={{ one: "transaction", many: "transactions" }}
          confirmLabel={
            confirmBulk.action.kind === "delete"
              ? "Delete"
              : confirmBulk.action.mode === "flip"
                ? "Flip sign"
                : `Make ${confirmBulk.action.mode}`
          }
          tone={confirmBulk.action.kind === "delete" ? "danger" : "primary"}
          isBusy={isBulkBusy}
          onCancel={() => setConfirmBulk(undefined)}
          onConfirm={() => void runConfirmedBulk(confirmBulk)}
        />
      )}
    </div>
  );
}
