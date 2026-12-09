"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BulkConfirm } from "@/components/bulk-confirm";
import { Button } from "@/components/button";
import { CollapsibleCard } from "@/components/collapsible-card";
import { DataGrid, type DataGridColumn } from "@/components/data-grid";
import { SlotIcon } from "@/components/slot-icon";
import { UtcTime } from "@/components/utc-time";
import { getIconSlot } from "@/lib/icons";
// Imported from the leaf modules, not the `@/lib/site-visits` barrel: that barrel
// re-exports the `deps`-backed prune runner, which would drag better-sqlite3 and
// `node:fs` into this client bundle and fail the build. Same rule, and the same
// reason, as the note at the top of `view.tsx`.
import { describeSignal, describeSuspicion } from "@/lib/site-visits/suspicion";
import type {
  IpAllowlistEntry,
  IpBlacklistEntry,
  SiteVisit,
  SiteVisitSummary,
  SuspicionLevel,
  SuspicionSignal,
  VisitWeekGroup,
} from "@/lib/site-visits/types";
import {
  allowIpAddressesAction,
  blockIpAddressesAction,
  deleteSiteVisitsAction,
  disallowIpAddressAction,
  markVisitsReviewedAction,
  unblockIpAddressAction,
} from "./security-actions";

/** Ticked visits waiting on the delete confirmation. */
interface PendingVisitDelete {
  rows: SiteVisit[];
  clearSelection: () => void;
}

export interface VisitsTabProps {
  weeks: VisitWeekGroup[];
  summary: SiteVisitSummary;
  allowlist: IpAllowlistEntry[];
  /** Addresses the reader has distrusted (migrations/0144). Always scored suspicious. */
  blacklist: IpBlacklistEntry[];
  /** `YYYY-MM-DD` today, so the current day opens expanded. Resolved on the server. */
  todayIso: string;
  /** `YYYY-MM-DD` Monday of the current week, so this week opens expanded. */
  thisWeekStart: string;
}

// Resolved once at module scope; the guard is for the registry, not the user.
// Matches the per-screen `INPUT_CLASS` the other admin views declare locally, rather
// than inventing a shared field component for one input (ARCHITECTURE.md: one-offs).
const INPUT_CLASS =
  "w-full rounded-md border border-line bg-paper px-3 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass";

const ALLOWLIST_SLOT = getIconSlot("admin_security_allowlist");
const BLOCKLIST_SLOT = getIconSlot("admin_security_blocklist");

/**
 * Red for suspicious, amber for watch, muted for normal — the fixed-colour exception
 * design.md allows for error/warning states, matching `EventBadge` on the Login tab.
 */
function SuspicionBadge({ level }: { level: SuspicionLevel }) {
  if (level === "normal") return <span className="text-muted">—</span>;

  const tone =
    level === "suspicious" ? "bg-red-950/50 text-red-300" : "bg-amber-950/50 text-amber-300";

  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${tone}`}>
      {describeSuspicion(level)}
    </span>
  );
}

/**
 * The reasons behind a verdict, one sentence per line (migrations/0106).
 *
 * Full sentences rather than short chips: the reader is deciding whether to act, and
 * "Also has failed sign-in attempts" answers that where a chip reading "Auth" makes
 * them hover to find out. The list is at most six items and usually one.
 *
 * A blank is the honest answer for a row written before 0106 — its reasons were never
 * recorded and cannot be re-derived, so it says nothing rather than guessing.
 */
function SuspicionReasons({ signals }: { signals: SuspicionSignal[] }) {
  if (signals.length === 0) return <span className="text-muted">—</span>;

  return (
    <ul className="space-y-0.5 text-xs text-muted">
      {signals.map((signal) => (
        <li key={signal}>{describeSignal(signal)}</li>
      ))}
    </ul>
  );
}

/** A headline count. Matches the Login tab's tiles rather than inventing a second style. */
function StatTile({ label, value, tone }: { label: string; value: number; tone?: "alert" }) {
  return (
    <div className="rounded-xl border border-line bg-paper-raised px-4 py-3">
      <p className="text-xs font-medium uppercase tracking-wide text-muted">{label}</p>
      <p
        className={`mt-1 font-display text-2xl font-semibold ${
          tone === "alert" && value > 0 ? "text-red-300" : "text-ink"
        }`}
      >
        {value.toLocaleString()}
      </p>
    </div>
  );
}

/** The rollup chips on a week or day header. */
function GroupCounts({
  totalVisits,
  uniqueIps,
  suspiciousVisits,
}: {
  totalVisits: number;
  uniqueIps: number;
  suspiciousVisits: number;
}) {
  return (
    <span className="flex flex-wrap items-center gap-3 text-xs text-muted">
      <span>
        {totalVisits.toLocaleString()} visit{totalVisits === 1 ? "" : "s"}
      </span>
      <span>
        {uniqueIps.toLocaleString()} IP{uniqueIps === 1 ? "" : "s"}
      </span>
      {suspiciousVisits > 0 && (
        <span className="font-semibold text-red-300">{suspiciousVisits} suspicious</span>
      )}
    </span>
  );
}

export function VisitsTab({
  weeks,
  summary,
  allowlist,
  blacklist,
  todayIso,
  thisWeekStart,
}: VisitsTabProps) {
  const router = useRouter();
  const [isBusy, setIsBusy] = useState(false);
  // The "add an address by hand" field on the Blocked addresses card. View state
  // only — the address itself is validated by the lib schema on the way through.
  const [newBlockAddress, setNewBlockAddress] = useState("");
  const [newBlockLabel, setNewBlockLabel] = useState("");
  // A bulk delete waiting on its confirmation dialog.
  const [confirmDelete, setConfirmDelete] = useState<PendingVisitDelete>();

  /** Every mutation here refreshes rather than patching local state — one source of truth. */
  async function run(work: () => Promise<{ ok: boolean; error?: string }>) {
    setIsBusy(true);
    try {
      const result = await work();
      if (!result.ok) window.alert(result.error);
      else router.refresh();
    } finally {
      setIsBusy(false);
    }
  }

  function handleDelete(rows: SiteVisit[], clearSelection: () => void) {
    setConfirmDelete({ rows, clearSelection });
  }

  async function runDelete({ rows, clearSelection }: PendingVisitDelete) {
    await run(async () => {
      const result = await deleteSiteVisitsAction(rows.map((row) => row.id));
      if (result.ok) clearSelection();
      return result;
    });
    setConfirmDelete(undefined);
  }

  async function handleAllow(rows: SiteVisit[], clearSelection: () => void) {
    // Ticked rows routinely share an address; the reader is choosing ADDRESSES here,
    // so the confirm names the distinct ones rather than the row count.
    const addresses = [...new Set(rows.map((row) => row.ipAddress).filter(Boolean))] as string[];

    if (addresses.length === 0) {
      window.alert("None of the selected visits recorded an IP address.");
      return;
    }

    const label =
      window.prompt(
        `Always trust ${addresses.length} address${addresses.length === 1 ? "" : "es"}?\n\n${addresses.join("\n")}\n\nOptionally say why (e.g. "my phone on 5G"):`,
        "",
      ) ?? undefined;

    // `prompt` returns null on Cancel, which `?? undefined` has already flattened —
    // so an empty string here means "OK with no label", which is allowed.
    if (label === undefined) return;

    await run(async () => {
      const result = await allowIpAddressesAction(
        addresses.map((ipAddress) => ({ ipAddress, label })),
      );
      if (result.ok) clearSelection();
      return result;
    });
  }

  async function handleDisallow(entry: IpAllowlistEntry) {
    if (!window.confirm(`Stop trusting ${entry.ipAddress}? Its past visits will be re-flagged.`)) {
      return;
    }
    await run(() => disallowIpAddressAction(entry.id, entry.ipAddress));
  }

  /**
   * The bulk action's mirror of `handleAllow`. The reader is choosing ADDRESSES, so
   * the confirm names the distinct ones rather than the row count.
   */
  async function handleBlock(rows: SiteVisit[], clearSelection: () => void) {
    const addresses = [...new Set(rows.map((row) => row.ipAddress).filter(Boolean))] as string[];

    if (addresses.length === 0) {
      window.alert("None of the selected visits recorded an IP address.");
      return;
    }

    const label =
      window.prompt(
        `Always treat ${addresses.length} address${addresses.length === 1 ? "" : "es"} as suspicious?\n\n${addresses.join("\n")}\n\nThis marks their visits, it does not block them — the address comes from a header that can be forged, so blocking on it would stop nothing and could lock you out.\n\nOptionally say why (e.g. "scanning /wp-admin all week"):`,
        "",
      ) ?? undefined;

    // `prompt` returns null on Cancel, already flattened to undefined — so an empty
    // string here means "OK with no label", which is allowed.
    if (label === undefined) return;

    await run(async () => {
      const result = await blockIpAddressesAction(
        addresses.map((ipAddress) => ({ ipAddress, label })),
      );
      if (result.ok) clearSelection();
      return result;
    });
  }

  /** The typed-in address on the Blocked addresses card, for one that hasn't visited yet. */
  async function handleBlockTyped() {
    const trimmed = newBlockAddress.trim();
    if (trimmed === "") {
      window.alert("Enter an address to block.");
      return;
    }

    await run(async () => {
      const result = await blockIpAddressesAction([
        { ipAddress: trimmed, label: newBlockLabel.trim() || undefined },
      ]);
      if (result.ok) {
        setNewBlockAddress("");
        setNewBlockLabel("");
      }
      return result;
    });
  }

  async function handleUnblock(entry: IpBlacklistEntry) {
    if (
      !window.confirm(
        `Stop blocking ${entry.ipAddress}? Its past visits will be re-scored as "Worth a look".`,
      )
    ) {
      return;
    }
    await run(() => unblockIpAddressAction(entry.id, entry.ipAddress));
  }

  const columns: DataGridColumn<SiteVisit>[] = [
    {
      key: "createdAt",
      header: "When",
      // Raw UTC drives sort and CSV export; the cell shows the reader's clock too.
      value: (row) => row.createdAt,
      render: (row) => <UtcTime stamp={row.createdAt} className="text-muted" />,
    },
    {
      key: "suspicion",
      header: "Verdict",
      value: (row) => describeSuspicion(row.suspicion),
      render: (row) => <SuspicionBadge level={row.suspicion} />,
    },
    {
      key: "signals",
      header: "Why",
      // Joined with "; " for sort and for the CSV export, which is one cell per row
      // and cannot carry a list. The rendered cell stacks them instead.
      value: (row) => row.signals.map(describeSignal).join("; "),
      render: (row) => <SuspicionReasons signals={row.signals} />,
    },
    {
      key: "ipAddress",
      header: "IP address",
      value: (row) => row.ipAddress ?? "",
      render: (row) => (
        <span className="whitespace-nowrap font-mono text-xs text-muted">
          {row.ipAddress ?? "—"}
        </span>
      ),
    },
    {
      key: "userAgent",
      header: "Browser",
      value: (row) => row.userAgent ?? "",
      render: (row) => (
        <span className="break-all text-xs text-muted">{row.userAgent ?? "—"}</span>
      ),
    },
    {
      key: "referer",
      header: "Came from",
      value: (row) => row.referer ?? "",
      render: (row) => (
        <span className="break-all text-xs text-muted">{row.referer ?? "—"}</span>
      ),
    },
    {
      key: "reviewed",
      header: "Reviewed",
      value: (row) => (row.reviewedAt ? "Yes" : row.suspicion === "suspicious" ? "No" : ""),
      render: (row) => {
        if (row.suspicion !== "suspicious") return <span className="text-muted">—</span>;
        return row.reviewedAt ? (
          <span className="text-muted">Yes</span>
        ) : (
          <span className="font-semibold text-red-300">No</span>
        );
      },
    },
  ];

  return (
    <div>
      <p className="text-sm text-muted">
        Every time somebody opened the site without being signed in, grouped by week and then by
        day. Your own visits while signed in are not recorded. The IP address comes from the
        reverse proxy and can be forged — treat it as a hint about where to look, never as proof
        of who someone is. Visits are kept for 90 days.
      </p>

      {/* Two columns on a phone, four on a desktop — the same grid as the Login tab. */}
      <div className="mt-6 grid grid-cols-4 gap-3 max-lg:grid-cols-2">
        <StatTile label="Unreviewed suspicious" value={summary.unreviewedSuspicious} tone="alert" />
        <StatTile label="Suspicious (90 days)" value={summary.suspiciousVisits} />
        <StatTile label="Visits recorded" value={summary.totalVisits} />
        <StatTile label="Distinct addresses" value={summary.uniqueIps} />
      </div>

      {summary.unreviewedSuspicious > 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-900/60 bg-red-950/30 px-4 py-3">
          <p className="text-sm text-red-200">
            {summary.unreviewedSuspicious.toLocaleString()} suspicious visit
            {summary.unreviewedSuspicious === 1 ? "" : "s"} you haven&apos;t reviewed
            {summary.latestSuspiciousAt && (
              <>
                , most recently <UtcTime stamp={summary.latestSuspiciousAt} />
              </>
            )}
            {"."}
          </p>
          <Button size="sm" onClick={() => run(markVisitsReviewedAction)} disabled={isBusy}>
            {isBusy ? "Marking…" : "Mark all reviewed"}
          </Button>
        </div>
      )}

      <div className="mt-6">
        <CollapsibleCard
          title={`Allowed addresses (${allowlist.length})`}
          titleIcon={
            ALLOWLIST_SLOT ? <SlotIcon slot={ALLOWLIST_SLOT} className="h-4 w-4" /> : undefined
          }
          defaultOpen={false}
        >
          <p className="text-sm text-muted">
            Visits from these addresses are always marked normal. They are still recorded — trusting
            an address hides the alarm, never the evidence.
          </p>
          {allowlist.length === 0 ? (
            <p className="mt-3 text-sm text-muted">
              Nothing here yet. Tick a visit below and choose &ldquo;Always trust these IPs&rdquo;.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-line">
              {allowlist.map((entry) => (
                <li key={entry.id} className="flex flex-wrap items-center gap-3 py-2">
                  <span className="font-mono text-xs text-ink">{entry.ipAddress}</span>
                  {entry.label && <span className="text-xs text-muted">{entry.label}</span>}
                  <span className="ml-auto">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => handleDisallow(entry)}
                      disabled={isBusy}
                    >
                      Remove
                    </Button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CollapsibleCard>
      </div>

      <div className="mt-3">
        <CollapsibleCard
          title={`Blocked addresses (${blacklist.length})`}
          titleIcon={
            BLOCKLIST_SLOT ? <SlotIcon slot={BLOCKLIST_SLOT} className="h-4 w-4" /> : undefined
          }
          defaultOpen={false}
        >
          <p className="text-sm text-muted">
            Visits from these addresses are always marked suspicious, whatever the heuristics
            would otherwise say. They stay unreviewed on purpose, so the home-screen alert keeps
            pointing at them.
          </p>
          <p className="mt-2 text-sm text-muted">
            <strong className="text-ink">This marks, it does not block.</strong> The address comes
            from the reverse proxy and can be forged, so refusing a request on it would stop
            nothing determined and could shut you out of your own site. Real blocking belongs in
            the proxy on the NAS. An address here is also removed from Allowed addresses — it
            cannot be on both lists.
          </p>

          {/* Typing an address by hand covers the case the bulk action can't: one you
              read somewhere else, or one that hasn't visited yet. */}
          <div className="mt-4 flex flex-wrap items-end gap-2">
            <label className="block text-sm max-lg:w-full">
              <span className="mb-1 block font-medium text-ink">Address</span>
              <input
                type="text"
                value={newBlockAddress}
                onChange={(event) => setNewBlockAddress(event.target.value)}
                placeholder="203.0.113.7"
                maxLength={100}
                className={`${INPUT_CLASS} font-mono lg:w-56`}
                disabled={isBusy}
              />
            </label>
            <label className="block text-sm max-lg:w-full">
              <span className="mb-1 block font-medium text-ink">Why (optional)</span>
              <input
                type="text"
                value={newBlockLabel}
                onChange={(event) => setNewBlockLabel(event.target.value)}
                placeholder="scanning /wp-admin all week"
                maxLength={120}
                className={`${INPUT_CLASS} lg:w-72`}
                disabled={isBusy}
              />
            </label>
            <Button
              size="sm"
              variant="danger"
              onClick={handleBlockTyped}
              disabled={isBusy || newBlockAddress.trim() === ""}
              className="max-lg:w-full"
            >
              Block address
            </Button>
          </div>

          {blacklist.length === 0 ? (
            <p className="mt-4 text-sm text-muted">
              Nothing here yet. Add an address above, or tick a visit below and choose
              &ldquo;Block these IPs&rdquo;.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-line">
              {blacklist.map((entry) => (
                <li key={entry.id} className="flex flex-wrap items-center gap-3 py-2">
                  <span className="font-mono text-xs text-ink">{entry.ipAddress}</span>
                  {entry.label && <span className="text-xs text-muted">{entry.label}</span>}
                  <span className="ml-auto">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => handleUnblock(entry)}
                      disabled={isBusy}
                    >
                      Unblock
                    </Button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CollapsibleCard>
      </div>

      {weeks.length === 0 ? (
        <p className="mt-6 text-sm text-muted">No visits recorded yet.</p>
      ) : (
        <div className="mt-6 space-y-3">
          {weeks.map((week) => (
            <CollapsibleCard
              key={week.weekStart}
              title={week.label}
              // Only the current week starts open. Older weeks are history the reader
              // opens deliberately, and expanding ninety days at once would bury it.
              defaultOpen={week.weekStart === thisWeekStart}
              headerAction={
                <GroupCounts
                  totalVisits={week.totalVisits}
                  uniqueIps={week.uniqueIps}
                  suspiciousVisits={week.suspiciousVisits}
                />
              }
            >
              <div className="space-y-3">
                {week.days.map((day) => (
                  <CollapsibleCard
                    key={day.date}
                    title={day.label}
                    defaultOpen={day.date === todayIso}
                    headerAction={
                      <GroupCounts
                        totalVisits={day.totalVisits}
                        uniqueIps={day.uniqueIps}
                        suspiciousVisits={day.suspiciousVisits}
                      />
                    }
                  >
                    <DataGrid
                      columns={columns}
                      rows={day.visits}
                      // The row's real database id, never its position: a bulk action
                      // keyed on array index writes to the wrong row after a re-sort.
                      getRowKey={(row) => row.id}
                      enableSelection
                      renderSelectionActions={(selectedRows, clearSelection) => (
                        <div className="flex flex-wrap gap-2">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => handleAllow(selectedRows, clearSelection)}
                            disabled={isBusy}
                          >
                            Always trust these IPs
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => handleBlock(selectedRows, clearSelection)}
                            disabled={isBusy}
                          >
                            Block these IPs
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={() => handleDelete(selectedRows, clearSelection)}
                            disabled={isBusy}
                          >
                            Delete
                          </Button>
                        </div>
                      )}
                      emptyMessage="No visits on this day."
                      exportFileName={`site-visits-${day.date}`}
                      storageKey="admin-security-visits"
                      showToolbar={false}
                      defaultPageSize="ALL"
                    />
                  </CollapsibleCard>
                ))}
              </div>
            </CollapsibleCard>
          ))}
        </div>
      )}

      {confirmDelete && (
        <BulkConfirm
          title={`Delete ${confirmDelete.rows.length === 1 ? "this visit" : "these visits"}?`}
          description="This cannot be undone."
          count={confirmDelete.rows.length}
          noun={{ one: "visit", many: "visits" }}
          confirmLabel="Delete"
          isBusy={isBusy}
          onCancel={() => setConfirmDelete(undefined)}
          onConfirm={() => void runDelete(confirmDelete)}
        />
      )}
    </div>
  );
}
