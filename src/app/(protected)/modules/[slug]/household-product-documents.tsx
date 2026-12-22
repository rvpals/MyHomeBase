"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/button";
import { BookGlyph } from "@/components/document-action-icons";
import { FileDropzone } from "@/components/file-dropzone";
import { useDismissable } from "@/components/use-dismissable";
// Leaf modules, not the `@/lib/household` barrel: the barrel re-exports the SQLite
// repositories and the Document Library, which must stay out of this client bundle.
import {
  defaultProductDocumentTags,
  defaultProductDocumentTitle,
} from "@/lib/household/product-document-defaults";
import {
  DEFAULT_PRODUCT_DOCUMENT_CATEGORY,
  type ProductDocumentLink,
} from "@/lib/household/product-types";
import {
  linkProductDocumentAction,
  listProductDocumentsAction,
  searchLinkableDocumentsAction,
  unlinkProductDocumentAction,
} from "./household-products-actions";

// Home Products' linked documents (migration 0216), in two places:
//
// - `ProductDocumentsButton`, the small book on a product card and in the list's
//   Documents column. It loads the links when the pointer reaches it, so a click on a
//   product with exactly one document opens that document straight away (a window
//   opened after an `await` is blocked by Safari). With several, or before the list
//   has arrived, the click shows them in a small popup instead.
// - `ProductDocumentsField`, the Documents row on the editor's Main tab: the links,
//   each with the same book, plus Upload… (files a new document, Manuals by default)
//   and Link existing….
//
// Both hide themselves for a reader without the Document Library.
//
// Narrow: the popup is anchored to the button and capped at the viewport's width; the
// field's panels stack with `max-lg:flex-col`. There is no hover on a phone, so a tap
// loads the list and shows the popup.

const INPUT_CLASS =
  "rounded-md border border-line bg-paper px-3 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass";

/** Where a link opens: its first file inline, or the document itself when it has none. */
export function productDocumentHref(link: ProductDocumentLink): string | undefined {
  if (link.missing) return undefined;
  if (link.firstFile) return `/api/documents/${link.documentId}/attachments/${link.firstFile.attachmentId}`;
  return `/modules/documents/edit?edit=${link.documentId}`;
}

function linkLabel(link: ProductDocumentLink): string {
  return link.missing ? `Document #${link.documentId} (no longer in the library)` : link.title;
}

/** Splits a comma-separated field into names. */
function splitNames(value: string): string[] {
  return value
    .split(",")
    .map((name) => name.trim())
    .filter((name) => name.length > 0);
}

/** The small book. `count` is the product's `documentCount`; at 0 nothing renders. */
export function ProductDocumentsButton({
  productId,
  productName,
  count,
  placement = "below",
}: {
  productId: number;
  productName: string;
  count: number;
  /**
   * Where the popup opens. A card clips its overflow, so its book sits bottom-left and
   * opens `above`, over the picture, narrow enough for the card's 220px.
   */
  placement?: "below" | "above";
}) {
  const [links, setLinks] = useState<ProductDocumentLink[]>();
  const [isOpen, setIsOpen] = useState(false);
  const [error, setError] = useState<string>();
  const loading = useRef(false);
  const wrapperRef = useRef<HTMLSpanElement>(null);
  useDismissable(wrapperRef, isOpen, () => setIsOpen(false));

  async function load(): Promise<ProductDocumentLink[] | undefined> {
    if (links || loading.current) return links;
    loading.current = true;
    const result = await listProductDocumentsAction(productId);
    loading.current = false;
    if (!result.ok) {
      setError(result.error);
      return undefined;
    }
    const loaded = result.documents ?? [];
    setLinks(loaded);
    return loaded;
  }

  function handleClick(event: React.MouseEvent) {
    // A card and a list row open the editor on a click; this opens the documents instead.
    event.stopPropagation();
    if (links && links.length === 1) {
      const href = productDocumentHref(links[0]!);
      if (href) {
        window.open(href, "_blank", "noopener");
        return;
      }
    }
    setIsOpen((open) => !open);
    void load();
  }

  if (count <= 0) return null;

  return (
    <span ref={wrapperRef} className="relative inline-flex" onClick={(event) => event.stopPropagation()}>
      <button
        type="button"
        className="inline-flex items-center gap-1 rounded-md border border-line bg-paper px-1.5 py-1 text-xs text-brass hover:border-brass focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
        aria-label={`Documents for “${productName}”`}
        title={count === 1 ? "Open the document" : `${count} documents`}
        aria-expanded={isOpen}
        onPointerEnter={() => void load()}
        onFocus={() => void load()}
        onClick={handleClick}
      >
        <BookGlyph className="h-4 w-4" />
        {count > 1 && <span className="tabular-nums">{count}</span>}
      </button>
      {isOpen && (
        <div
          role="menu"
          className={`card-raised absolute z-30 flex max-w-[calc(100vw-2rem)] flex-col gap-1 rounded-md border border-line p-2 text-left text-sm ${
            placement === "above" ? "bottom-full left-0 mb-1 w-48" : "right-0 top-full mt-1 w-72"
          }`}
        >
          {error ? (
            <span role="alert" className="text-ink">{error}</span>
          ) : !links ? (
            <span className="text-muted">Loading…</span>
          ) : links.length === 0 ? (
            <span className="text-muted">No documents linked.</span>
          ) : (
            links.map((link) => {
              const href = productDocumentHref(link);
              return href ? (
                <a
                  key={link.documentId}
                  role="menuitem"
                  href={href}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="flex items-center gap-2 rounded px-2 py-1 text-ink hover:bg-paper hover:text-brass"
                  onClick={() => setIsOpen(false)}
                >
                  <BookGlyph className="h-4 w-4 shrink-0 text-brass" />
                  <span className="min-w-0 truncate">{linkLabel(link)}</span>
                </a>
              ) : (
                <span key={link.documentId} className="px-2 py-1 text-muted">
                  {linkLabel(link)}
                </span>
              );
            })
          )}
        </div>
      )}
    </span>
  );
}

type Panel = "none" | "upload" | "link";

/**
 * The editor's Documents row. Loads its own links; a change refreshes the page so the
 * cards' and list's counts follow. A new product has no id yet, so the buttons wait for
 * the first save.
 */
export function ProductDocumentsField({
  productId,
  brand,
  productName,
  modelNumber,
  productType,
}: {
  productId?: number;
  brand: string;
  productName: string;
  modelNumber: string;
  productType: string;
}) {
  const router = useRouter();
  const [links, setLinks] = useState<ProductDocumentLink[]>();
  const [canUse, setCanUse] = useState(true);
  const [panel, setPanel] = useState<Panel>("none");
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();

  // Upload panel.
  const [file, setFile] = useState<File>();
  const [title, setTitle] = useState("");
  const [categories, setCategories] = useState(DEFAULT_PRODUCT_DOCUMENT_CATEGORY);
  const [tags, setTags] = useState("");

  // Link panel.
  const [search, setSearch] = useState("");
  const [found, setFound] = useState<{ id: number; title: string; categories: string[] }[]>();

  async function reload(id: number) {
    const result = await listProductDocumentsAction(id);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setCanUse(result.canUseDocuments ?? false);
    setLinks(result.documents ?? []);
  }

  // Load once per product. The editor opens on one product and stays on it.
  useEffect(() => {
    if (productId === undefined) return;
    let cancelled = false;
    void listProductDocumentsAction(productId).then((result) => {
      if (cancelled) return;
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setCanUse(result.canUseDocuments ?? false);
      setLinks(result.documents ?? []);
    });
    return () => {
      cancelled = true;
    };
  }, [productId]);

  if (!canUse) return null;

  function openUpload() {
    setError(undefined);
    setNotice(undefined);
    setFile(undefined);
    setTitle(defaultProductDocumentTitle({ brand, productName, modelNumber }));
    setCategories(DEFAULT_PRODUCT_DOCUMENT_CATEGORY);
    setTags(defaultProductDocumentTags({ productType }).join(", "));
    setPanel("upload");
  }

  function openLink() {
    setError(undefined);
    setNotice(undefined);
    setSearch("");
    setFound(undefined);
    setPanel("link");
  }

  async function upload() {
    if (productId === undefined || !file) return;
    setIsBusy(true);
    setError(undefined);
    try {
      const body = new FormData();
      body.append("files", file);
      body.append("title", title);
      for (const name of splitNames(categories)) body.append("categories", name);
      for (const name of splitNames(tags)) body.append("tags", name);
      const response = await fetch(`/api/household/products/${productId}/documents`, { method: "POST", body });
      const result = (await response.json()) as {
        ok: boolean;
        error?: string;
        failed?: { name: string; error: string }[];
        duplicates?: { name: string; alsoIn: string[] }[];
      };
      if (result.error) {
        setError(result.error);
        return;
      }
      const notes = [
        ...(result.failed ?? []).map((f) => `${f.name}: ${f.error}`),
        ...(result.duplicates ?? []).map((d) => `${d.name} is also filed in ${d.alsoIn.join(", ")}.`),
      ];
      setNotice(notes.length > 0 ? notes.join(" ") : undefined);
      setPanel("none");
      await reload(productId);
      router.refresh();
    } catch {
      setError("Could not upload that file.");
    } finally {
      setIsBusy(false);
    }
  }

  async function runSearch() {
    setIsBusy(true);
    setError(undefined);
    const result = await searchLinkableDocumentsAction(search);
    setIsBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setFound(result.documents ?? []);
  }

  async function link(documentId: number) {
    if (productId === undefined) return;
    setIsBusy(true);
    setError(undefined);
    const result = await linkProductDocumentAction({ productId, documentId });
    setIsBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setPanel("none");
    await reload(productId);
    router.refresh();
  }

  async function unlink(documentId: number) {
    if (productId === undefined) return;
    setIsBusy(true);
    setError(undefined);
    const result = await unlinkProductDocumentAction({ productId, documentId });
    setIsBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    await reload(productId);
    router.refresh();
  }

  const linkedIds = new Set((links ?? []).map((l) => l.documentId));
  const disabled = productId === undefined || isBusy;

  return (
    <div className="flex flex-col gap-2">
      <span className="text-xs font-medium uppercase tracking-wide text-muted">Documents</span>

      {productId === undefined ? (
        <span className="text-sm text-muted">Save the product first, then upload or link its manual.</span>
      ) : !links ? (
        <span className="text-sm text-muted">Loading…</span>
      ) : links.length === 0 ? (
        <span className="text-sm text-muted">No documents linked yet.</span>
      ) : (
        <ul className="flex flex-col gap-1">
          {links.map((item) => {
            const href = productDocumentHref(item);
            return (
              <li key={item.documentId} className="flex items-center gap-2 text-sm">
                {href ? (
                  <a
                    href={href}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="inline-flex min-w-0 flex-1 items-center gap-2 text-ink hover:text-brass"
                    title={item.firstFile ? `Open ${item.firstFile.name}` : "Open the document"}
                  >
                    <BookGlyph className="h-4 w-4 shrink-0 text-brass" />
                    <span className="truncate">{linkLabel(item)}</span>
                    {item.categories.length > 0 && (
                      <span className="shrink-0 text-xs text-muted">{item.categories.join(", ")}</span>
                    )}
                  </a>
                ) : (
                  <span className="min-w-0 flex-1 truncate text-muted">{linkLabel(item)}</span>
                )}
                <Button size="sm" variant="secondary" disabled={disabled} onClick={() => void unlink(item.documentId)}>
                  Unlink
                </Button>
              </li>
            );
          })}
        </ul>
      )}

      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" disabled={disabled} onClick={openUpload}>
          Upload…
        </Button>
        <Button size="sm" variant="secondary" disabled={disabled} onClick={openLink}>
          Link existing…
        </Button>
      </div>

      {error && (
        <p role="alert" className="rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink">
          {error}
        </p>
      )}
      {notice && <p className="text-xs text-muted">{notice}</p>}

      {panel === "upload" && (
        <div className="flex flex-col gap-2 rounded-md border border-line p-3">
          <FileDropzone
            onFile={setFile}
            disabled={isBusy}
            label={file ? file.name : "Drag the manual here, or click to browse"}
          />
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted">Title</span>
            <input className={INPUT_CLASS} value={title} onChange={(event) => setTitle(event.target.value)} />
          </label>
          <div className="grid grid-cols-2 gap-2 max-lg:grid-cols-1">
            <label className="flex flex-col gap-1">
              <span className="text-xs text-muted">Categories (comma-separated)</span>
              <input className={INPUT_CLASS} value={categories} onChange={(event) => setCategories(event.target.value)} />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs text-muted">Tags (comma-separated)</span>
              <input className={INPUT_CLASS} value={tags} onChange={(event) => setTags(event.target.value)} />
            </label>
          </div>
          <span className="text-xs text-muted">
            Filed in the Document Library as a new document, then linked here.
          </span>
          <div className="flex justify-end gap-2 max-lg:flex-col">
            <Button size="sm" variant="secondary" disabled={isBusy} onClick={() => setPanel("none")}>
              Cancel
            </Button>
            <Button size="sm" variant="primary" disabled={isBusy || !file} onClick={() => void upload()}>
              {isBusy ? "Uploading…" : "Upload and link"}
            </Button>
          </div>
        </div>
      )}

      {panel === "link" && (
        <div className="flex flex-col gap-2 rounded-md border border-line p-3">
          <div className="flex gap-2 max-lg:flex-col">
            <input
              className={`${INPUT_CLASS} min-w-0 flex-1`}
              value={search}
              placeholder="Search document titles…"
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  void runSearch();
                }
              }}
            />
            <Button size="sm" variant="secondary" disabled={isBusy} onClick={() => void runSearch()}>
              Search
            </Button>
            <Button size="sm" variant="secondary" disabled={isBusy} onClick={() => setPanel("none")}>
              Cancel
            </Button>
          </div>
          {found && found.length === 0 && <span className="text-sm text-muted">No documents match.</span>}
          {found && found.length > 0 && (
            <ul className="flex max-h-60 flex-col gap-1 overflow-y-auto">
              {found.map((doc) => (
                <li key={doc.id} className="flex items-center gap-2 text-sm">
                  <span className="min-w-0 flex-1 truncate text-ink">
                    {doc.title}
                    {doc.categories.length > 0 && (
                      <span className="ml-2 text-xs text-muted">{doc.categories.join(", ")}</span>
                    )}
                  </span>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={isBusy || linkedIds.has(doc.id)}
                    onClick={() => void link(doc.id)}
                  >
                    {linkedIds.has(doc.id) ? "Linked" : "Link"}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
