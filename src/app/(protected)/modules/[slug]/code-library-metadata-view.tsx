"use client";

// Categories & Tags: the two managed vocabularies behind the home screen's chips.
//
// Each list is the shared `TaxonomyManager`, with Rename turned on (a snippet label is
// renamed in place, carrying its pairings with it) and each name's snippet count. No
// icons — snippet taxonomy has none.
//
// Narrow: the two sections stack, and each list's add row wraps.

import { TaxonomyManager } from "@/components/taxonomy-manager";
import type { SnippetTaxonomyItem } from "@/lib/code-library";
import {
  deleteCategoryAction,
  deleteTagAction,
  saveCategoryAction,
  saveTagAction,
} from "./code-library-actions";

const RECORD_NOUN = { one: "snippet", many: "snippets" };

export function CodeLibraryMetadataView({
  categories,
  tags,
}: {
  categories: SnippetTaxonomyItem[];
  tags: SnippetTaxonomyItem[];
}) {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="rounded-xl border border-line bg-paper-raised p-4">
        <h2 className="mb-3 font-display text-lg text-ink">Categories</h2>
        <TaxonomyManager
          items={categories}
          noun="category"
          recordNoun={RECORD_NOUN}
          // `previousName: ""` means "create"; a name means "rename that one". The
          // action's own contract — the component only supplies the two names.
          onSave={(name, description) => saveCategoryAction({ name, description, previousName: "" })}
          onRename={(previousName, name) => saveCategoryAction({ name, description: "", previousName })}
          onDelete={deleteCategoryAction}
          emptyText="No categories yet. One is also created whenever you type it on a snippet."
        />
      </section>
      <section className="rounded-xl border border-line bg-paper-raised p-4">
        <h2 className="mb-3 font-display text-lg text-ink">Tags</h2>
        <TaxonomyManager
          items={tags}
          noun="tag"
          recordNoun={RECORD_NOUN}
          onSave={(name, description) => saveTagAction({ name, description, previousName: "" })}
          onRename={(previousName, name) => saveTagAction({ name, description: "", previousName })}
          onDelete={deleteTagAction}
          emptyText="No tags yet. One is also created whenever you type it on a snippet."
        />
      </section>
    </div>
  );
}
