"use client";

// Expense → Credit Card Usage. Presentation only: the report (monthly totals, the
// per-card table, the trend rows) is built in @/lib/expense and arrives as props; this
// file lays it out and wires the buttons to the actions.
//
// Narrow screens: the tiles go two-up, the monthly table scrolls sideways inside its
// own box, the chart is full width, and the entries grid uses the compact list layout.

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/button";
import { CHART_CATEGORICAL_COLORS } from "@/components/chart-colors";
import { ChartLine } from "@/components/chart-line";
import { CollapsibleCard } from "@/components/collapsible-card";
import { CsvImportPanel } from "@/components/csv-import-panel";
import { DataGrid, type DataGridColumn } from "@/components/data-grid";
import { Modal } from "@/components/modal";
import { ViewModeSwitch } from "@/components/view-mode-switch";
import type { NamedMapping } from "@/lib/csv-import";
import {
  CARD_BALANCE_DATE_FIELDS,
  CARD_BALANCE_IMPORT_FIELDS,
  cardUsageSeriesKey,
  defaultCardBalanceFieldOptions,
  parseMoneyToCents,
  type CardBalanceEntry,
  type CardUsageReport,
  type CreditCardAccount,
} from "@/lib/expense";
import {
  deleteCardBalanceMappingAction,
  deleteCardBalancesAction,
  previewCardBalanceCsvAction,
  runCardBalanceImportAction,
  saveCardBalanceAction,
  saveCardBalanceMappingAction,
  testCardBalanceImportAction,
  updateCardBalanceMappingAction,
} from "./expense-card-usage-actions";
import { CardThumbnail, formatCents, todayIso } from "./expense-shared";

const INPUT_CLASS =
  "w-full rounded-md border border-line bg-paper px-3 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass";

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-12" → "Dec 2026". */
function monthLabel(month: string): string {
  const [year, monthNumber] = month.split("-");
  return `${MONTH_NAMES[Number(monthNumber) - 1] ?? monthNumber} ${year}`;
}

type TrendMode = "total" | "cards";

const TREND_MODES = [
  { key: "total", label: "Monthly total" },
  { key: "cards", label: "By card" },
] as const;

interface FormState {
  id?: number;
  recordDate: string;
  accountId: string;
  balance: string;
  note: string;
}

function Tile({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="rounded-xl border border-line p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-muted">{label}</p>
      <p className="font-display text-xl text-ink">{value}</p>
      {detail && <p className="mt-0.5 text-xs text-muted">{detail}</p>}
    </div>
  );
}

export function ExpenseCardUsageView({
  entries,
  accounts,
  report,
  trendRows,
  namedMappings,
}: {
  entries: CardBalanceEntry[];
  accounts: CreditCardAccount[];
  report: CardUsageReport;
  trendRows: Record<string, number | string>[];
  namedMappings: NamedMapping[];
}) {
  const router = useRouter();
  const [form, setForm] = useState<FormState | undefined>(undefined);
  const [formError, setFormError] = useState<string | undefined>(undefined);
  const [notice, setNotice] = useState<string | undefined>(undefined);
  const [isBusy, setIsBusy] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [trendMode, setTrendMode] = useState<TrendMode>("total");

  const accountsById = useMemo(() => new Map(accounts.map((account) => [account.id, account])), [accounts]);
  const cardName = (accountId: number) =>
    report.cards.find((c) => c.accountId === accountId)?.name ??
    accountsById.get(accountId)?.name ??
    `Deleted card #${accountId}`;

  function openNew() {
    setFormError(undefined);
    setForm({
      recordDate: todayIso(),
      accountId: accounts[0] ? String(accounts[0].id) : "",
      balance: "",
      note: "",
    });
  }

  function openEdit(entry: CardBalanceEntry) {
    setFormError(undefined);
    setForm({
      id: entry.id,
      recordDate: entry.recordDate,
      accountId: String(entry.accountId),
      balance: (entry.balanceCents / 100).toFixed(2),
      note: entry.note,
    });
  }

  async function handleSave() {
    if (!form) return;
    const balanceCents = parseMoneyToCents(form.balance);
    if (balanceCents === undefined) {
      setFormError("Enter the balance, e.g. 1234.56.");
      return;
    }
    setIsBusy(true);
    setFormError(undefined);
    try {
      const result = await saveCardBalanceAction(form.id, {
        recordDate: form.recordDate,
        accountId: Number(form.accountId),
        balanceCents,
        note: form.note,
      });
      if (!result.ok) {
        setFormError(result.error ?? "Failed to save the balance.");
        return;
      }
      setNotice(
        result.replacedCount
          ? `Saved. It replaced the entry this card already had for ${monthLabel(form.recordDate.slice(0, 7))}.`
          : "Saved.",
      );
      setForm(undefined);
      router.refresh();
    } finally {
      setIsBusy(false);
    }
  }

  async function handleDelete(rows: CardBalanceEntry[], clear: () => void) {
    if (rows.length === 0) return;
    const what = rows.length === 1 ? "this entry" : `these ${rows.length} entries`;
    if (!window.confirm(`Delete ${what}? This can't be undone.`)) return;
    setIsBusy(true);
    try {
      const result = await deleteCardBalancesAction(rows.map((row) => row.id));
      if (!result.ok) {
        setNotice(result.error ?? "Failed to delete.");
        return;
      }
      clear();
      setNotice(rows.length === 1 ? "Deleted." : `Deleted ${rows.length} entries.`);
      router.refresh();
    } finally {
      setIsBusy(false);
    }
  }

  const columns: DataGridColumn<CardBalanceEntry>[] = [
    {
      key: "recordDate",
      header: "Date",
      compact: "group",
      render: (row) => row.recordDate,
      value: (row) => row.recordDate,
    },
    {
      key: "card",
      header: "Card",
      compact: "title",
      render: (row) => {
        const account = accountsById.get(row.accountId);
        return (
          <span className="flex items-center gap-2">
            {account && <CardThumbnail account={account} />}
            <span className={account ? undefined : "text-muted"}>{cardName(row.accountId)}</span>
          </span>
        );
      },
      value: (row) => cardName(row.accountId),
    },
    {
      key: "balance",
      header: "Balance Amount",
      compact: "trailing",
      className: "text-right tabular-nums",
      render: (row) => formatCents(row.balanceCents),
      value: (row) => row.balanceCents / 100,
      aggregate: "sum",
      formatAggregate: (dollars) => formatCents(Math.round(dollars * 100)),
    },
    {
      key: "note",
      header: "Note",
      compact: "meta",
      render: (row) => row.note,
      value: (row) => row.note,
    },
    {
      key: "actions",
      header: "Actions",
      compact: "hidden",
      sortable: false,
      excludeFromRecordView: true,
      render: (row) => (
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" disabled={isBusy} onClick={() => openEdit(row)}>
            Edit
          </Button>
          <Button size="sm" variant="danger" disabled={isBusy} onClick={() => handleDelete([row], () => {})}>
            Delete
          </Button>
        </div>
      ),
    },
  ];

  const series =
    trendMode === "total"
      ? [{ key: "total", label: "All cards", color: CHART_CATEGORICAL_COLORS[0] }]
      : report.cards.map((c, index) => ({
          key: cardUsageSeriesKey(c.accountId),
          label: c.name,
          color: CHART_CATEGORICAL_COLORS[index % CHART_CATEGORICAL_COLORS.length],
        }));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={openNew} disabled={isBusy || accounts.length === 0}>
          Record a balance
        </Button>
        <Button variant="secondary" onClick={() => setIsImportOpen(true)} disabled={isBusy}>
          Import CSV
        </Button>
        {accounts.length === 0 && (
          <p className="text-sm text-muted">Add a card under Meta Data first.</p>
        )}
      </div>

      {notice && (
        <p className="rounded-md border border-line bg-paper-raised px-3 py-2 text-sm text-ink">{notice}</p>
      )}

      {report.latest ? (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Tile
            label={`Due ${monthLabel(report.latest.month)}`}
            value={formatCents(report.latest.totalCents)}
            detail={`${report.latest.entryCount} card${report.latest.entryCount === 1 ? "" : "s"} recorded`}
          />
          <Tile
            label={report.previous ? `vs ${monthLabel(report.previous.month)}` : "Previous month"}
            value={
              report.changeCents === undefined
                ? "—"
                : `${report.changeCents > 0 ? "+" : ""}${formatCents(report.changeCents)}`
            }
            detail={report.previous ? `was ${formatCents(report.previous.totalCents)}` : "nothing recorded"}
          />
          <Tile label="Monthly average" value={formatCents(report.averageCents)} />
          <Tile
            label="Highest month"
            value={report.highest ? formatCents(report.highest.totalCents) : "—"}
            detail={report.highest ? monthLabel(report.highest.month) : undefined}
          />
        </div>
      ) : (
        <p className="text-sm text-muted">
          Nothing recorded yet. Record what each card&apos;s statement says is due, once a month, or import a CSV.
        </p>
      )}

      {report.months.length > 0 && (
        <CollapsibleCard title="Trend" defaultOpen>
          <div className="mb-3 flex justify-end">
            <ViewModeSwitch
              label="Show"
              options={TREND_MODES}
              value={trendMode}
              onChange={setTrendMode}
            />
          </div>
          <ChartLine
            data={trendRows}
            series={series}
            xKey="month"
            formatX={(value) => monthLabel(String(value))}
            formatValue={(cents) => formatCents(Math.round(cents))}
            pointLabels={trendMode === "total" ? "all" : "none"}
            displayStorageKey={`myhomebase:chart:expense-card-usage-${trendMode}`}
          />
        </CollapsibleCard>
      )}

      {report.months.length > 0 && (
        <CollapsibleCard title="By month" defaultOpen>
          <div className="overflow-x-auto">
            <table className="w-full min-w-max text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs font-medium uppercase tracking-wide text-muted">
                  <th className="py-2 pr-4">Month</th>
                  {report.cards.map((c) => (
                    <th key={c.accountId} className="py-2 pr-4 text-right">
                      {c.name}
                    </th>
                  ))}
                  <th className="py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {report.months.map((month) => (
                  <tr key={month.month} className="border-b border-line/60">
                    <td className="py-2 pr-4 text-ink">{monthLabel(month.month)}</td>
                    {report.cards.map((c) => {
                      const cents = month.byAccount[c.accountId];
                      return (
                        <td key={c.accountId} className="py-2 pr-4 text-right tabular-nums text-ink">
                          {cents === undefined ? <span className="text-muted">—</span> : formatCents(cents)}
                        </td>
                      );
                    })}
                    <td className="py-2 text-right font-semibold tabular-nums text-ink">
                      {month.entryCount === 0 ? <span className="text-muted">—</span> : formatCents(month.totalCents)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CollapsibleCard>
      )}

      <CollapsibleCard title="Entries" defaultOpen>
        <DataGrid
          compactLayout="list"
          columns={columns}
          rows={entries}
          getRowKey={(row) => row.id}
          emptyMessage="No balances recorded yet."
          exportFileName="credit-card-usage"
          storageKey="expense-card-usage-entries"
          enableSelection
          renderSelectionActions={(selected, clear) => (
            <Button size="sm" variant="danger" disabled={isBusy} onClick={() => handleDelete(selected, clear)}>
              Delete {selected.length}
            </Button>
          )}
        />
      </CollapsibleCard>

      {form && (
        <Modal
          title={form.id === undefined ? "Record a balance" : "Edit balance"}
          description="One entry per card per month. Saving another for the same card and month replaces it."
          onClose={() => setForm(undefined)}
          isBusy={isBusy}
          footer={
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setForm(undefined)} disabled={isBusy}>
                Cancel
              </Button>
              <Button onClick={handleSave} disabled={isBusy || form.accountId === ""}>
                {isBusy ? "Saving…" : "Save"}
              </Button>
            </div>
          }
        >
          <div className="flex flex-col gap-4">
            {formError && <p className="text-sm text-red-400">{formError}</p>}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block text-sm">
                <span className="mb-1 block font-medium text-ink">Date</span>
                <input
                  type="date"
                  value={form.recordDate}
                  onChange={(event) => setForm({ ...form, recordDate: event.target.value })}
                  className={INPUT_CLASS}
                />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block font-medium text-ink">Card</span>
                <select
                  value={form.accountId}
                  onChange={(event) => setForm({ ...form, accountId: event.target.value })}
                  className={INPUT_CLASS}
                >
                  {accounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-ink">Balance Amount</span>
              <input
                inputMode="decimal"
                value={form.balance}
                placeholder="0.00"
                onChange={(event) => setForm({ ...form, balance: event.target.value })}
                className={INPUT_CLASS}
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-ink">Note</span>
              <input
                value={form.note}
                onChange={(event) => setForm({ ...form, note: event.target.value })}
                className={INPUT_CLASS}
              />
            </label>
          </div>
        </Modal>
      )}

      {isImportOpen && (
        <Modal title="Import card balances" size="lg" onClose={() => setIsImportOpen(false)}>
          <CsvImportPanel
            fields={CARD_BALANCE_IMPORT_FIELDS}
            dateFields={CARD_BALANCE_DATE_FIELDS}
            defaultFieldOptions={defaultCardBalanceFieldOptions}
            namedMappings={namedMappings}
            onPreview={previewCardBalanceCsvAction}
            onSaveMapping={saveCardBalanceMappingAction}
            onUpdateMapping={updateCardBalanceMappingAction}
            onDeleteMapping={deleteCardBalanceMappingAction}
            onImport={runCardBalanceImportAction}
            onTest={testCardBalanceImportAction}
            onImported={() => router.refresh()}
            recordNoun="balance"
            recordNounPlural="balances"
            hideDuplicateToggles
            duplicateHint="A row for a card and month that already has an entry replaces it, so re-importing a file is safe."
            valueMatch={{
              field: "card",
              heading: "Match cards",
              description:
                "Which card each value in the Card column means. A value that is exactly a card's name is matched for you.",
              options: accounts,
              optionNoun: "card",
            }}
          >
            <p className="text-sm text-muted">
              One row per card per month: a date, the card&apos;s name, and the balance due. A file can hold
              several cards and several months.
            </p>
          </CsvImportPanel>
        </Modal>
      )}
    </div>
  );
}
