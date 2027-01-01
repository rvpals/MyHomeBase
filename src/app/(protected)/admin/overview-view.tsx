"use client";

// The Administration overview's cards (see `page.tsx`). Presentation only: the
// groups, links and status lines arrive worded.
//
// Each screen is a link (which opens its tab) with a `PopUpHint` dot beside it: the
// hint carries the status first, then the screen's description. A status that needs
// looking at (a failed job, unread messages, no backup) is also written under the
// link in the danger colour, so it can't hide behind a dot nobody hovers.

import Link from "next/link";
import { CollapsibleCard } from "@/components/collapsible-card";
import { PopUpHint } from "@/components/popup-hint";
import { SlotIcon } from "@/components/slot-icon";
import { TreeIcon } from "@/components/tree-icons";
import type { AdminStatus } from "@/lib/admin";
import { getIconSlot, sectionSlotId } from "@/lib/icons";

export interface OverviewEntry {
  id: string;
  label: string;
  href: string;
  hint?: string;
  icon?: string;
  status?: AdminStatus;
}

export interface OverviewGroup {
  id: string;
  label: string;
  hint?: string;
  entries: OverviewEntry[];
}

function hintContent(entry: OverviewEntry): string {
  const parts = [entry.status?.text, entry.hint].filter(Boolean);
  return parts.length > 0 ? parts.join("\n\n") : entry.label;
}

function EntryRow({ entry }: { entry: OverviewEntry }) {
  // A link to a screen marks that place, so it draws the screen's own section slot
  // (the same one its menu entry and tab draw), never a bare glyph.
  const slot = getIconSlot(sectionSlotId("admin", entry.id));
  const attention = entry.status?.attention === true;
  return (
    <li className="py-2">
      <div className="flex items-center gap-2.5">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-brass-soft text-brass">
          {slot ? (
            <SlotIcon slot={slot} className="h-4 w-4" />
          ) : (
            <TreeIcon name={entry.icon} className="h-4 w-4" />
          )}
        </span>
        <Link
          href={entry.href}
          className="min-w-0 truncate text-sm font-semibold text-ink hover:text-brass focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
        >
          {entry.label}
        </Link>
        <PopUpHint title={entry.label} content={hintContent(entry)} />
        {attention && (
          <span className="h-2 w-2 shrink-0 rounded-full bg-red-400" aria-label="Needs attention" role="img" />
        )}
      </div>
      {attention && <p className="mt-1 pl-[2.375rem] text-xs text-red-400">{entry.status?.text}</p>}
    </li>
  );
}

export function AdminOverviewView({ groups }: { groups: OverviewGroup[] }) {
  return (
    <div className="space-y-4">
      {/* The home tab draws no heading (the hero names Administration); it opens on
          an explanation instead, closed by default (new_module_ui.md §8). */}
      <CollapsibleCard title="Instruction">
        <div className="space-y-2 text-sm text-ink">
          <p>
            Everything an administrator sets up for the whole household: who can sign in, which modules
            exist, how the application looks, the shared lists, and the server&apos;s own logs and jobs.
          </p>
          <p className="text-muted">
            Open a screen from a card below or from the menu beside the name; each opens as a tab. Rest on
            (or tap) a green dot to see that screen&apos;s current status. A red mark means something needs
            looking at. Save in the top row commits changes made on the settings screens.
          </p>
        </div>
      </CollapsibleCard>

      <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
        {groups.map((group) => {
          const flagged = group.entries.filter((entry) => entry.status?.attention).length;
          return (
            <CollapsibleCard
              key={group.id}
              title={group.label}
              defaultOpen
              titleAction={
                flagged > 0 ? (
                  <span className="text-xs font-semibold text-red-400">{flagged} to check</span>
                ) : undefined
              }
            >
              <ul className="divide-y divide-line">
                {group.entries.map((entry) => (
                  <EntryRow key={entry.id} entry={entry} />
                ))}
              </ul>
            </CollapsibleCard>
          );
        })}
      </div>
    </div>
  );
}
