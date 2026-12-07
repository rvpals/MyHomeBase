"use client";

// TaxonomyComboPicker — the "Prefill Category/Tags Combo" dialog: group tiles first, then
// the open group's combos; typing searches every combo in every group. With no groups in
// play (every combo Ungrouped) it skips the tiles and lists the combos flat.
//
// Pure presentation: props in, `onPick` out. What applying a combo does is the caller's
// (`applyTaxonomyCombo` replaces both lists). The search, sectioning and group-step rules
// are the pure helpers in `@/lib/shared/taxonomy-combos`.
//
// Narrow: a `Modal`, so it already fits a phone; the tile grid drops to two columns below
// 1024px and both lists scroll inside the dialog.
//
// Used by My Journal, the Video Library and the Document Library. Registered in
// components.md.

import { useState } from "react";
import { Button } from "@/components/button";
import { ComboGroupTile } from "@/components/combo-group-tile";
import { Modal } from "@/components/modal";
import {
  UNGROUPED_COMBO_LABEL,
  comboPickerNeedsGroupStep,
  describeTaxonomyCombo,
  groupTaxonomyCombos,
  searchTaxonomyCombos,
  type TaxonomyCombo,
  type TaxonomyComboGroupRef,
} from "@/lib/shared/taxonomy-combos";

const INPUT_CLASS =
  "w-full rounded-md border border-line bg-paper px-3 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass";

export interface TaxonomyComboPickerProps<T extends TaxonomyCombo = TaxonomyCombo> {
  combos: T[];
  /** The picked combo. The dialog does not close itself — the caller decides. */
  onPick: (combo: T) => void;
  onClose: () => void;
  /** Where a group's icon is served from, or undefined when it has none. */
  groupIconUrl: (group: TaxonomyComboGroupRef) => string | undefined;
  /** What a record is called in the dialog's description: "entry", "video", "document". */
  recordNoun: string;
  /** Extra classes on the dialog's body. */
  className?: string;
}

export function TaxonomyComboPicker<T extends TaxonomyCombo>({
  combos,
  onPick,
  onClose,
  groupIconUrl,
  recordNoun,
  className = "",
}: TaxonomyComboPickerProps<T>) {
  const [query, setQuery] = useState("");
  // `undefined` = the group step; `null` = Ungrouped; a number = that group.
  const [openGroupId, setOpenGroupId] = useState<number | null | undefined>(undefined);

  const sections = groupTaxonomyCombos(combos);
  const usesGroups = comboPickerNeedsGroupStep(sections);
  const isSearching = query.trim() !== "";
  const openSection =
    openGroupId === undefined ? undefined : sections.find((section) => (section.group?.id ?? null) === openGroupId);

  // The section helpers hand back the same objects they were given, so these are T.
  const listed = (isSearching ? searchTaxonomyCombos(combos, query) : !usesGroups ? combos : openSection?.combos) as
    | T[]
    | undefined;

  const tile = (group: TaxonomyComboGroupRef | null, tileClass?: string) => (
    <ComboGroupTile group={group} iconUrl={group ? groupIconUrl(group) : undefined} className={tileClass} />
  );

  return (
    <Modal
      title="Prefill Category/Tags Combo"
      description={`Picking one replaces this ${recordNoun}'s categories and tags with the combo's selection.`}
      onClose={onClose}
      size="sm"
      footer={
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
      }
    >
      <div className={`flex flex-col gap-3 ${className}`}>
        <label className="block text-sm">
          <span className="sr-only">Search the combos</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by name, group, category or tag…"
            className={INPUT_CLASS}
            autoFocus
          />
        </label>

        {usesGroups && !isSearching && openSection && (
          <div className="flex items-center gap-2">
            <Button size="sm" variant="secondary" onClick={() => setOpenGroupId(undefined)}>
              ← Groups
            </Button>
            {tile(openSection.group, "h-6 w-6 text-xs")}
            <span className="truncate font-medium text-ink">{openSection.group?.name ?? UNGROUPED_COMBO_LABEL}</span>
          </div>
        )}

        {listed === undefined ? (
          <ul className="grid max-h-[50vh] grid-cols-3 gap-2 overflow-y-auto max-lg:grid-cols-2">
            {sections.map((section) => (
              <li key={section.group?.id ?? "ungrouped"}>
                <button
                  type="button"
                  onClick={() => setOpenGroupId(section.group?.id ?? null)}
                  className="flex h-full w-full flex-col items-center gap-2 rounded-lg border border-line p-3 text-center transition-colors hover:bg-brass-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
                >
                  {tile(section.group)}
                  <span className="block w-full truncate text-sm font-medium text-ink">
                    {section.group?.name ?? UNGROUPED_COMBO_LABEL}
                  </span>
                  <span className="block text-xs text-muted">
                    {section.combos.length} {section.combos.length === 1 ? "combo" : "combos"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : listed.length === 0 ? (
          <p className="text-sm text-muted">{combos.length === 0 ? "No combos saved yet." : "No combo matches that."}</p>
        ) : (
          <ul className="flex max-h-[50vh] flex-col gap-2 overflow-y-auto">
            {listed.map((combo) => (
              <li key={combo.id}>
                <button
                  type="button"
                  onClick={() => onPick(combo)}
                  className="w-full rounded-lg border border-line p-3 text-left transition-colors hover:bg-brass-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
                >
                  <span className="block font-medium text-ink">{combo.name}</span>
                  {/* Search results span groups, so each says which it is in. */}
                  {isSearching && usesGroups && (
                    <span className="mt-0.5 block text-xs text-brass-dark">{combo.group?.name ?? UNGROUPED_COMBO_LABEL}</span>
                  )}
                  {combo.description !== "" && <span className="mt-0.5 block text-sm text-muted">{combo.description}</span>}
                  <span className="mt-1 block text-xs text-muted">{describeTaxonomyCombo(combo)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}
