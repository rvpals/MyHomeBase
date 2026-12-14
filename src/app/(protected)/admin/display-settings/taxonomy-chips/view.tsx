"use client";

// One card per module: a Category style and a Tag style picker, a live preview
// drawn with the real chip component, and that module's own Save.
//
// The preview is the real thing, not a picture: it wraps sample chips in the same
// `data-chip-category` / `data-chip-tag` markers `modules/[slug]/layout.tsx` puts
// on the module's pages, so the globals.css rules draw exactly what the module
// will. The sample names have no uploaded icons, so Icon-first shows monograms.
//
// Narrow (below 1024px) each card stacks: name, the two pickers, preview, Save.

import { useState, useTransition } from "react";
import { Button } from "@/components/button";
import { TaxonomyChip } from "@/components/taxonomy-icon";
import {
  TAXONOMY_CHIP_STYLES,
  TAXONOMY_CHIP_STYLE_INFO,
  type TaxonomyChipStyle,
  type TaxonomyChipStyles,
} from "@/lib/taxonomy-chip-style";
import { saveTaxonomyChipStylesAction } from "./actions";

export interface TaxonomyChipModuleRow {
  slug: string;
  name: string;
  covers: string;
  saved: TaxonomyChipStyles;
}

const SELECT_CLASS =
  "w-full rounded-md border border-line bg-paper px-3 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass";

export function TaxonomyChipsView({ rows }: { rows: TaxonomyChipModuleRow[] }) {
  if (rows.length === 0) {
    return <p className="mt-6 text-sm text-muted">No module with categories or tags is installed.</p>;
  }
  return (
    <div className="mt-6 flex flex-col gap-4">
      {rows.map((row) => (
        <ModuleCard key={row.slug} row={row} />
      ))}
    </div>
  );
}

function StylePicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: TaxonomyChipStyle;
  onChange: (next: TaxonomyChipStyle) => void;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-sm">
      <span className="font-medium text-ink">{label}</span>
      <select
        className={SELECT_CLASS}
        value={value}
        onChange={(event) => onChange(event.target.value as TaxonomyChipStyle)}
      >
        {TAXONOMY_CHIP_STYLES.map((style) => (
          <option key={style} value={style}>
            {TAXONOMY_CHIP_STYLE_INFO[style].label}
          </option>
        ))}
      </select>
      <span className="text-xs text-muted">{TAXONOMY_CHIP_STYLE_INFO[value].description}</span>
    </label>
  );
}

function ModuleCard({ row }: { row: TaxonomyChipModuleRow }) {
  const [saved, setSaved] = useState(row.saved);
  const [draft, setDraft] = useState(row.saved);
  const [error, setError] = useState<string>();
  const [isSaving, startSaving] = useTransition();
  const isDirty = draft.category !== saved.category || draft.tag !== saved.tag;

  function save() {
    setError(undefined);
    startSaving(async () => {
      const result = await saveTaxonomyChipStylesAction(row.slug, draft);
      if (result.ok && result.styles) {
        setSaved(result.styles);
        setDraft(result.styles);
      } else {
        setError(result.error ?? "Failed to save.");
      }
    });
  }

  return (
    <section className="rounded-xl border border-line bg-paper-raised p-4">
      <div className="grid grid-cols-[11rem_minmax(0,13rem)_minmax(0,13rem)_minmax(0,1fr)_auto] items-start gap-4 max-lg:grid-cols-1 max-lg:gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-lg font-semibold text-ink">{row.name}</h2>
          <p className="mt-1 text-xs text-muted">{row.covers}</p>
        </div>

        <StylePicker
          label="Category style"
          value={draft.category}
          onChange={(category) => setDraft({ ...draft, category })}
        />
        <StylePicker
          label="Tag style"
          value={draft.tag}
          onChange={(tag) => setDraft({ ...draft, tag })}
        />

        <div className="min-w-0">
          <span className="mb-1 block text-sm font-medium text-ink">Preview</span>
          <div
            data-chip-category={draft.category}
            data-chip-tag={draft.tag}
            className="flex flex-wrap items-center gap-1.5 rounded-md bg-paper p-2"
          >
            <TaxonomyChip kind="category" name="Travel" tint="ocean" />
            <TaxonomyChip kind="category" name="Family" tint="rose" />
            <TaxonomyChip kind="category" name="Uncategorised" />
            <TaxonomyChip kind="tag" name="beach" />
            <TaxonomyChip kind="tag" name="winter" />
          </div>
        </div>

        <div className="flex flex-col items-end gap-1 pt-6 max-lg:items-start max-lg:pt-0">
          <Button size="sm" disabled={!isDirty || isSaving} onClick={save}>
            {isSaving ? "Saving…" : "Save"}
          </Button>
          {isDirty && !isSaving ? <span className="text-xs text-muted">Not saved yet</span> : null}
          {error ? <span className="text-xs text-red-400">{error}</span> : null}
        </div>
      </div>
    </section>
  );
}
