// Small pieces shared across the My Journal sections. Kept here rather than in
// one of the section views so importing a helper never drags a whole screen
// with it. Mirrors expense-shared.tsx.

import { TaxonomyIcon } from "@/components/taxonomy-icon";
import type {
  JournalCategory,
  JournalPrefillTemplate,
  JournalTag,
  JournalTaxonomyComboGroupRef,
} from "@/lib/journal";

type TaxonomyKind = "category" | "tag";

/**
 * Reads a File as bare base64 (no data-URL prefix), which the icon actions want.
 *
 * Lives here rather than in each view because two My Journal screens now upload
 * an icon — Meta Data's category/tag editor and Configuration's template editor —
 * and a second private copy inside this module would be a copy that can drift.
 * (Seven other modules still carry their own; this is not an attempt to unify
 * those, which would be a change nobody asked for.)
 */
export function readImageFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      resolve(result.slice(result.indexOf(",") + 1));
    };
    reader.onerror = () => reject(reader.error ?? new Error("Failed to read the image."));
    reader.readAsDataURL(file);
  });
}

/**
 * Shrinks a picked photo to fit `maxEdge` pixels on its longer side and re-encodes
 * it as JPEG, returning bare base64 — the person headshot upload (migration 0189).
 *
 * Done in the browser because a phone photo is several megabytes and a headshot
 * shown at 80px needs a few dozen kilobytes; uploading the original would bust
 * the server's cap for no visible gain. A picture already smaller than `maxEdge`
 * is re-encoded at its own size, never enlarged.
 */
export function downscaleImageFileToJpegBase64(file: File, maxEdge = 512): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const scale = Math.min(1, maxEdge / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext("2d");
      if (!context) {
        reject(new Error("This browser could not resize the picture."));
        return;
      }
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
      resolve(dataUrl.slice(dataUrl.indexOf(",") + 1));
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("That file could not be read as a picture."));
    };
    image.src = objectUrl;
  });
}

/**
 * Where a prefill template's icon is served from, or undefined when it has none
 * (migration 0176).
 *
 * Keyed by `id`, unlike the taxonomy helpers below, because a template's name is
 * editable — see the route for why. `updatedAt` busts the cache when the icon is
 * replaced, and the `updated_at` trigger fires on an icon write, so it does.
 */
export function journalPrefillTemplateIconUrl(
  template: Pick<JournalPrefillTemplate, "id" | "iconMimeType" | "updatedAt">,
): string | undefined {
  if (!template.iconMimeType) return undefined;
  return `/api/journal/prefill-templates/${template.id}/icon?v=${encodeURIComponent(template.updatedAt)}`;
}

/** Where a combo group's icon is served from (migration 0197), or undefined when it has none. */
export function journalComboGroupIconUrl(
  group: Pick<JournalTaxonomyComboGroupRef, "id" | "iconMimeType" | "updatedAt">,
): string | undefined {
  if (!group.iconMimeType) return undefined;
  return `/api/journal/combo-groups/${group.id}/icon?v=${encodeURIComponent(group.updatedAt)}`;
}

/**
 * A combo group's icon tile (migration 0197): the uploaded image, or the group's
 * initial when it has none — so a tile is never blank. `name` is null for the
 * Ungrouped bucket, which shows a dash. Decorative; the caller labels it.
 */
export function ComboGroupIconTile({
  group,
  pendingUrl,
  className = "h-10 w-10",
}: {
  group: JournalTaxonomyComboGroupRef | null;
  /** An object URL for a chosen-but-not-uploaded file, shown in its place. */
  pendingUrl?: string;
  className?: string;
}) {
  const url = pendingUrl ?? (group ? journalComboGroupIconUrl(group) : undefined);
  if (url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- icon bytes are served from our own DB-backed route, not a static asset next/image can optimize.
      <img src={url} alt="" aria-hidden className={`${className} shrink-0 rounded-lg border border-line object-cover`} />
    );
  }
  return (
    <span
      aria-hidden
      className={`${className} flex shrink-0 items-center justify-center rounded-lg border border-line bg-brass-soft font-semibold text-brass-dark`}
    >
      {group ? group.name.trim().charAt(0).toUpperCase() : "–"}
    </span>
  );
}

/**
 * Where a category's or tag's icon is served from, or undefined when it has
 * none. Bytes come from a route, not the page payload; `updatedAt` busts the
 * cache when the icon is replaced. The name is the key, so it's URL-encoded.
 */
export function journalTaxonomyIconUrl(
  kind: TaxonomyKind,
  item: Pick<JournalCategory | JournalTag, "name" | "iconMimeType" | "updatedAt">,
): string | undefined {
  if (!item.iconMimeType) return undefined;
  const path = kind === "category" ? "categories" : "tags";
  return `/api/journal/${path}/${encodeURIComponent(item.name)}/icon?v=${encodeURIComponent(item.updatedAt)}`;
}

/**
 * Where a *location* category's or tag's icon is served from, or undefined when
 * it has none.
 *
 * Deliberately separate from `journalTaxonomyIconUrl` rather than a `kind`
 * added to it: these are different tables behind different routes, and the two
 * name-spaces are independent — a location category "Cafe" and an entry
 * category "Cafe" are unrelated rows with unrelated icons. Merging them would
 * invite passing the wrong one.
 */
export function locationTaxonomyIconUrl(
  kind: TaxonomyKind,
  item: { name: string; iconMimeType?: string; updatedAt: string },
): string | undefined {
  if (!item.iconMimeType) return undefined;
  const path = kind === "category" ? "categories" : "tags";
  return `/api/journal/locations/${path}/${encodeURIComponent(item.name)}/icon?v=${encodeURIComponent(item.updatedAt)}`;
}

/**
 * Name -> icon URL, for screens that only have category/tag *names* to render
 * (a journal entry lists its categories/tags as strings) and still want icons.
 * Only names with an uploaded icon get an entry.
 */
export function journalTaxonomyIconUrlsByName(
  kind: TaxonomyKind,
  items: (JournalCategory | JournalTag)[],
): Map<string, string> {
  const urls = new Map<string, string>();
  for (const item of items) {
    const url = journalTaxonomyIconUrl(kind, item);
    if (url) urls.set(item.name, url);
  }
  return urls;
}

/**
 * Link to the Entries section pre-filtered to one category or tag.
 *
 * The name is URL-encoded, but note the sharper problem: a comma is the query
 * grammar's "any of" separator, so a category literally named "A, B" would arrive
 * as two values. Such a name can't be expressed in the query syntax at all, so
 * those fall back to an unfiltered link rather than a quietly wrong one — the
 * Entries dropdown can still get the reader there via a saved filter.
 */
export function journalEntriesFilterHref(kind: TaxonomyKind, name: string): string {
  const base = "/modules/journal/entries";
  if (name.includes(",")) return base;
  const field = kind === "category" ? "category" : "tags";
  return `${base}?filter=${encodeURIComponent(`${field} = ${name}`)}`;
}

/**
 * The Entries list narrowed to the entries linked to one person. By id, not
 * name, so the link survives a rename and a comma in the name can't split it.
 */
export function journalEntriesPersonHref(personId: number): string {
  return `/modules/journal/entries?filter=${encodeURIComponent(`person = ${personId}`)}`;
}

/**
 * A category's or tag's icon at label size, with its name as a hover hint.
 *
 * Now a thin wrapper over the shared `TaxonomyIcon` — the markup it used to own
 * was one of six near-identical copies across the app. Kept as a named export
 * because the journal call sites read `name`/`url` in that order.
 */
export function TaxonomyIconThumbnail({
  name,
  url,
  className = "",
}: {
  name: string;
  url?: string;
  className?: string;
}) {
  return <TaxonomyIcon url={url} name={name} className={className} />;
}
