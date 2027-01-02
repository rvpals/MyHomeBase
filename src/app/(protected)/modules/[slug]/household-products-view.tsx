"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BrandBadge } from "@/components/brand-badge";
import { Button } from "@/components/button";
import { CoverFlow } from "@/components/cover-flow";
import { DataGrid, type DataGridColumn } from "@/components/data-grid";
import { PenGlyph, XGlyph } from "@/components/document-action-icons";
import { ProductDocumentsButton } from "./household-product-documents";
import { Modal } from "@/components/modal";
import { RowActionBar } from "@/components/row-action-bar";
import { StarRating } from "@/components/star-rating";
import { useStoredValue, writeStoredValue } from "@/components/use-stored-value";
import { ViewModeSwitch, type ViewModeOption } from "@/components/view-mode-switch";
import { useIsCompact } from "@/components/viewport-context";
// Leaf modules, not the `@/lib/household` barrel: the barrel re-exports the SQLite
// repositories, which would drag better-sqlite3 into this client bundle.
import {
  PRODUCT_RATING_MAX,
  PRODUCT_STATUS_LABELS,
  type Product,
  type ProductPickLists,
  type ProductStatus,
  type ProductSummary,
} from "@/lib/household/product-types";
import { indexProductBrands } from "@/lib/household/product-brand-lookup";
import {
  filterProductsByStatus,
  readProductStatusFilter,
  type ProductStatusFilter,
} from "@/lib/household/product-status";
import { centsToDollars, formatCents } from "@/lib/shared/money";
import { PAGE_CONTAINER } from "../../page-container";
import {
  createProductAction,
  deleteProductsAction,
  getProductAction,
  saveProductImagesAction,
  setProductsStatusAction,
  updateProductAction,
} from "./household-products-actions";
import { productBrandLogoUrl } from "./household-product-brand";
import {
  ProductEditor,
  productImageUrl,
  type ProductForm,
  type ProductImageChoice,
} from "./household-product-editor";

// Home Products → Products: one grid of everything bought, and the four-tab editor.
//
// Narrow: the grid switches to the compact list at 1024px, carrying selection and bulk
// delete with it; the Add button goes full-width; the editor's own grids stack.
//
// A View switch (per device, as Video Library → Home's) redraws the same products:
//   - List: the grid above.
//   - Cards: a picture card per product, with Edit / Delete. Desktop only — a stored
//     "cards" choice shows List on a phone, where a full-width card is a worse list.
//   - CoverFlow: the shared `CoverFlow` on the product pictures; the caption under the
//     centred cover is product name and rating. Clicking it opens the editor.
//
// The brand is a `BrandBadge` (logo + name, migration 0212) in all three: the List's
// Brand column (the meta line on a phone), and the top-left corner of each card's and
// each cover's picture.

type ProductsViewMode = "list" | "cards" | "coverflow";

const VIEW_MODE_KEY = "household-products:view-mode";

const LIST_OPTION: ViewModeOption<ProductsViewMode> = {
  key: "list",
  label: "List",
  hint: "One product per row, with sortable columns",
};
const COVERFLOW_OPTION: ViewModeOption<ProductsViewMode> = {
  key: "coverflow",
  label: "CoverFlow",
  hint: "Flip through the product pictures in 3D",
};
const VIEW_MODE_OPTIONS: readonly ViewModeOption<ProductsViewMode>[] = [
  LIST_OPTION,
  { key: "cards", label: "Cards", hint: "A picture card per product" },
  COVERFLOW_OPTION,
];
const COMPACT_VIEW_MODE_OPTIONS: readonly ViewModeOption<ProductsViewMode>[] = [LIST_OPTION, COVERFLOW_OPTION];

function readViewMode(stored: string | null): ProductsViewMode {
  return stored === "cards" || stored === "coverflow" ? stored : "list";
}

function chooseViewMode(next: ProductsViewMode) {
  writeStoredValue(VIEW_MODE_KEY, next);
}

// The Show filter (migration 0213): In use by default, remembered per device like the
// View switch (Min, 2026-12-20). It filters all three views.
const STATUS_FILTER_KEY = "household-products:status-filter";
const STATUS_FILTER_OPTIONS: readonly ViewModeOption<ProductStatusFilter>[] = [
  { key: "in-use", label: "In use", hint: "Products still in use" },
  { key: "not-in-use", label: "Not in use", hint: "Products no longer in use" },
  { key: "all", label: "All", hint: "Every product" },
];

function chooseStatusFilter(next: ProductStatusFilter) {
  writeStoredValue(STATUS_FILTER_KEY, next);
}

/** What the empty views say, so a filter hiding everything isn't read as "no products". */
function emptyMessage(total: number, filter: ProductStatusFilter): string {
  if (total === 0) return "No products yet. Add the first one, or import a CSV.";
  return filter === "in-use"
    ? "No products in use. Change Show to see the others."
    : "No products that are not in use.";
}

/** The muted tag a not-in-use product carries on a card or caption. */
function NotInUseTag() {
  return (
    <span className="rounded-full border border-line px-2 py-0.5 text-xs text-muted">
      {PRODUCT_STATUS_LABELS["not-in-use"]}
    </span>
  );
}

function emptyForm(): ProductForm {
  return {
    brand: "",
    productName: "",
    modelNumber: "",
    serialNumber: "",
    productType: "",
    linkUrl: "",
    tags: [],
    description: "",
    features: "",
    specification: "",
    purchasedFrom: "",
    purchaseDate: "",
    purchasePrice: "",
    personalNote: "",
    myRating: 0,
    status: "in-use",
  };
}

function toForm(product: Product): ProductForm {
  return {
    brand: product.brand,
    productName: product.productName,
    modelNumber: product.modelNumber,
    serialNumber: product.serialNumber,
    productType: product.productType,
    linkUrl: product.linkUrl,
    tags: product.tags,
    description: product.description,
    features: product.features,
    specification: product.specification,
    purchasedFrom: product.purchasedFrom,
    purchaseDate: product.purchaseDate ?? "",
    purchasePrice:
      product.purchasePriceCents === null ? "" : (product.purchasePriceCents / 100).toFixed(2),
    personalNote: product.personalNote,
    myRating: product.myRating ?? 0,
    status: product.status,
  };
}

/** The form as the action takes it: blanks become "not recorded", 0 stars becomes unrated. */
function toInput(form: ProductForm) {
  return {
    ...form,
    purchaseDate: form.purchaseDate || null,
    purchasePrice: form.purchasePrice.trim() === "" ? null : form.purchasePrice,
    myRating: form.myRating > 0 ? form.myRating : null,
  };
}

function imageUrl(row: ProductSummary): string {
  // `?v=` from updatedAt, so a replaced picture shows without waiting out the cache.
  return productImageUrl(row.id, row.updatedAt);
}

/**
 * A product's picture filling its box, or its name on a quiet panel when it has none.
 *
 * With `swapOnHover`, Product Image 2 (migration 0213) is laid over the first and fades
 * in while the pointer is over the nearest `group` ancestor (the card, or the cover).
 * A touch screen has no hover, so there it simply shows the first picture. When only
 * Image 2 exists it is shown as the picture.
 */
function ProductPicture({ row, swapOnHover = false }: { row: ProductSummary; swapOnHover?: boolean }) {
  const img = "h-full w-full bg-paper object-contain";
  if (!row.hasImage && !row.hasImage2) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-paper p-4 text-center font-display text-lg text-muted">
        {row.productName}
      </div>
    );
  }
  if (!row.hasImage) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- picture bytes are served from our own DB-backed route, not a static asset next/image can optimize.
      <img src={productImageUrl(row.id, row.updatedAt, 2)} alt="" loading="lazy" draggable={false} className={img} />
    );
  }
  return (
    <div className="relative h-full w-full">
      {/* eslint-disable-next-line @next/next/no-img-element -- picture bytes are served from our own DB-backed route, not a static asset next/image can optimize. */}
      <img src={imageUrl(row)} alt="" loading="lazy" draggable={false} className={img} />
      {swapOnHover && row.hasImage2 && (
        // eslint-disable-next-line @next/next/no-img-element -- picture bytes are served from our own DB-backed route, not a static asset next/image can optimize.
        <img
          src={productImageUrl(row.id, row.updatedAt, 2)}
          alt=""
          loading="lazy"
          draggable={false}
          className={`${img} absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100`}
        />
      )}
    </div>
  );
}

type Dialog =
  | { kind: "closed" }
  | {
      kind: "edit";
      id?: number;
      form: ProductForm;
      image: ProductImageChoice;
      image2: ProductImageChoice;
      hasStoredImage: boolean;
      hasStoredImage2: boolean;
      imageVersion: string;
      error?: string;
    }
  | { kind: "delete"; rows: ProductSummary[]; clear?: () => void };

export function HouseholdProductsView({
  products,
  brands,
  lists,
  openAddForm = false,
}: {
  products: ProductSummary[];
  brands: string[];
  lists: ProductPickLists;
  /** `?add=1` — arrive with the Add product dialog open (the home screen's Household card). */
  openAddForm?: boolean;
}) {
  const router = useRouter();
  const isCompact = useIsCompact();
  const storedViewMode = readViewMode(useStoredValue(VIEW_MODE_KEY));
  const viewMode: ProductsViewMode = isCompact && storedViewMode === "cards" ? "list" : storedViewMode;
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string>();
  // Same state the Add product button sets, so the link and the button open one dialog.
  const [dialog, setDialog] = useState<Dialog>(() =>
    openAddForm
      ? {
          kind: "edit",
          form: emptyForm(),
          image: { kind: "keep" },
          image2: { kind: "keep" },
          hasStoredImage: false,
          hasStoredImage2: false,
          imageVersion: "",
        }
      : { kind: "closed" },
  );
  const statusFilter = readProductStatusFilter(useStoredValue(STATUS_FILTER_KEY));
  const shown = filterProductsByStatus(products, statusFilter);
  const emptyText = emptyMessage(products.length, statusFilter);

  // The brand badge (migration 0212): a product stores its brand as text, so its logo
  // is found on the Brands list by name. No logo, or a brand not on the list, is a
  // name-only pill (Min, 2026-12-20).
  const findBrand = indexProductBrands(lists.brands);
  function brandBadge(row: ProductSummary, variant: "inline" | "overlay", size: "sm" | "md" = "sm") {
    if (row.brand === "") return null;
    const listed = findBrand(row.brand);
    return (
      <BrandBadge
        name={row.brand}
        logoUrl={listed ? productBrandLogoUrl(listed) : undefined}
        variant={variant}
        size={size}
        className={variant === "overlay" ? "pointer-events-none absolute left-2 top-2 max-w-[calc(100%-1rem)]" : ""}
      />
    );
  }

  /**
   * Opens the editor on the WHOLE product. A grid row is a summary with none of the long
   * text, so filling the form from it would show empty Description, Features,
   * Specification and Note boxes, and saving would blank them.
   */
  async function openEditor(id: number) {
    setIsBusy(true);
    setError(undefined);
    const result = await getProductAction(id);
    setIsBusy(false);
    if (!result.ok || !result.product) {
      setError(result.error ?? "Could not load that product.");
      return;
    }
    setDialog({
      kind: "edit",
      id,
      form: toForm(result.product),
      image: { kind: "keep" },
      image2: { kind: "keep" },
      hasStoredImage: result.product.hasImage,
      hasStoredImage2: result.product.hasImage2,
      imageVersion: result.product.updatedAt,
    });
  }

  /**
   * Saves the form, then applies the picture choice.
   *
   * Two round trips, in this order: a new product has no id until it exists; both
   * pictures ride in the second. They fail
   * independently, and the message says which got through, so a saved product whose
   * picture failed doesn't read as "nothing was saved" and get typed in again.
   */
  async function save(current: Extract<Dialog, { kind: "edit" }>) {
    setIsBusy(true);
    const input = toInput(current.form);
    const formSaveStart = performance.now();
    const saved =
      current.id === undefined
        ? await createProductAction(input)
        : await updateProductAction(current.id, input);
    const formSaveMs = performance.now() - formSaveStart;
    if (!saved.ok || saved.id === undefined) {
      setIsBusy(false);
      // Shown inside the dialog: a banner in the page body sits behind the overlay.
      setDialog({ ...current, error: saved.error ?? "Could not save that product." });
      return;
    }

    // Both pictures in ONE request: one upload, one page refresh. One request per
    // picture made a save with both slow enough to look hung. Nothing is written if
    // either picture is refused.
    const pictures = [
      { slot: 1, choice: current.image },
      { slot: 2, choice: current.image2 },
    ] as const;
    if (pictures.some(({ choice }) => choice.kind !== "keep")) {
      const formData = new FormData();
      formData.set("id", String(saved.id));
      formData.set("formSaveMs", String(Math.round(formSaveMs)));
      for (const { slot, choice } of pictures) {
        if (choice.kind === "new") formData.set(`image${slot}`, choice.file);
        else if (choice.kind === "remove") formData.set(`clear${slot}`, "1");
      }
      const result = await saveProductImagesAction(formData);
      if (!result.ok) {
        setIsBusy(false);
        setDialog({ kind: "closed" });
        setError(
          `The product was saved, but its pictures were not changed: ${
            result.error ?? "something went wrong."
          } Open it and try again.`,
        );
        router.refresh();
        return;
      }
    }

    setIsBusy(false);
    setDialog({ kind: "closed" });
    router.refresh();
  }

  /** The selection bar's Mark in use / Mark not in use. */
  async function markStatus(rows: ProductSummary[], status: ProductStatus, clear: () => void) {
    setIsBusy(true);
    setError(undefined);
    const result = await setProductsStatusAction(
      rows.map((row) => row.id),
      status,
    );
    setIsBusy(false);
    if (!result.ok) {
      setError(result.error ?? "Could not change the status.");
      return;
    }
    clear();
    router.refresh();
  }

  async function confirmDelete(current: Extract<Dialog, { kind: "delete" }>) {
    setIsBusy(true);
    setError(undefined);
    const result = await deleteProductsAction(current.rows.map((row) => row.id));
    setIsBusy(false);
    setDialog({ kind: "closed" });
    if (!result.ok) {
      setError(result.error ?? "Could not delete.");
      return;
    }
    current.clear?.();
    router.refresh();
  }

  const dash = <span className="text-muted">—</span>;

  const columns: DataGridColumn<ProductSummary>[] = [
    {
      key: "image",
      header: "",
      render: (row) =>
        row.hasImage ? (
          // Same-origin bytes with no known dimensions; next/image would need a loader.
          // eslint-disable-next-line @next/next/no-img-element -- picture bytes are served from our own DB-backed route, not a static asset next/image can optimize.
          <img
            src={imageUrl(row)}
            alt=""
            loading="lazy"
            className="h-9 w-9 rounded border border-line object-cover"
          />
        ) : (
          <span className="inline-block h-9 w-9 rounded border border-dashed border-line" />
        ),
      value: (row) => (row.hasImage ? "Yes" : "No"),
    },
    {
      key: "productName",
      compact: "title",
      header: "Product Name",
      // Edit and Delete float over this cell on hover (`RowActionBar`), in place of
      // an actions column. `group relative` is the whole cell, so the bar docks at
      // the column's right edge; `pr-16` keeps a long name out from under it. The
      // unpositioned span only stops a click on the bar from also reaching the row's
      // own click (which opens the editor); the bar still positions against the div.
      render: (row) => (
        <div className="group relative pr-16">
          <span className="text-ink">{row.productName}</span>
          <span onClick={(event) => event.stopPropagation()}>
          <RowActionBar
            label={`Actions for “${row.productName}”`}
            actions={[
              {
                key: "edit",
                icon: <PenGlyph className="h-4 w-4" />,
                hint: `Edit “${row.productName}”`,
                isDisabled: isBusy,
                onClick: () => void openEditor(row.id),
              },
              {
                key: "delete",
                icon: <XGlyph className="h-4 w-4" />,
                hint: `Remove “${row.productName}”`,
                isDanger: true,
                isDisabled: isBusy,
                onClick: () => setDialog({ kind: "delete", rows: [row] }),
              },
            ]}
          />
          </span>
        </div>
      ),
      // The phone list keeps a plain title: a tap opens the editor, and delete is
      // the tick-box bulk action there, as before.
      renderCompact: (row) => <span className="text-ink">{row.productName}</span>,
      value: (row) => row.productName,
    },
    {
      key: "brand",
      compact: "meta",
      header: "Brand",
      render: (row) => brandBadge(row, "inline") ?? dash,
      value: (row) => row.brand,
    },
    {
      key: "status",
      compact: "meta",
      header: "Status",
      render: (row) =>
        row.status === "in-use" ? (
          <span className="whitespace-nowrap text-ink">{PRODUCT_STATUS_LABELS["in-use"]}</span>
        ) : (
          <NotInUseTag />
        ),
      value: (row) => PRODUCT_STATUS_LABELS[row.status],
    },
    {
      key: "modelNumber",
      header: "Model Number",
      render: (row) => row.modelNumber || dash,
      value: (row) => row.modelNumber,
    },
    {
      key: "serialNumber",
      header: "Serial Number",
      render: (row) => row.serialNumber || dash,
      value: (row) => row.serialNumber,
    },
    {
      key: "productType",
      compact: "meta",
      header: "Type",
      render: (row) => row.productType || dash,
      value: (row) => row.productType,
    },
    {
      key: "purchasedFrom",
      header: "Purchased From",
      render: (row) => row.purchasedFrom || dash,
      value: (row) => row.purchasedFrom,
    },
    {
      key: "purchaseDate",
      header: "Purchase Date",
      render: (row) => <span className="whitespace-nowrap">{row.purchaseDate ?? dash}</span>,
      value: (row) => row.purchaseDate ?? "",
    },
    {
      key: "purchasePrice",
      compact: "trailing",
      header: "Purchase Price",
      render: (row) =>
        row.purchasePriceCents === null ? (
          dash
        ) : (
          <span className="whitespace-nowrap">{formatCents(row.purchasePriceCents)}</span>
        ),
      value: (row) => (row.purchasePriceCents === null ? "" : centsToDollars(row.purchasePriceCents)),
      aggregate: "sum",
      formatAggregate: (total) => formatCents(Math.round(total * 100)),
    },
    {
      key: "myRating",
      header: "My Rating",
      // Text, not ten stars: a 10-star row costs ~140px of width on every line.
      render: (row) =>
        row.myRating === null ? (
          dash
        ) : (
          <span className="whitespace-nowrap">
            <span className="text-brass">★</span> {row.myRating}/{PRODUCT_RATING_MAX}
          </span>
        ),
      value: (row) => row.myRating ?? "",
    },
    {
      key: "tags",
      header: "Tags",
      render: (row) => (row.tags.length > 0 ? row.tags.join(", ") : dash),
      value: (row) => row.tags.join(", "),
    },
    {
      key: "link",
      header: "Link",
      render: (row) =>
        row.linkUrl ? (
          <a
            href={row.linkUrl}
            target="_blank"
            rel="noreferrer noopener"
            className="whitespace-nowrap text-brass underline"
            title={row.linkUrl}
            // The row opens the editor; this link opens the page instead.
            onClick={(event) => event.stopPropagation()}
          >
            Open ↗
          </a>
        ) : (
          dash
        ),
      value: (row) => row.linkUrl,
    },
    {
      key: "documents",
      header: "Documents",
      // The book opens the documents; the button stops its click reaching the row.
      render: (row) =>
        row.documentCount > 0 ? (
          <ProductDocumentsButton
            key={`${row.id}-${row.documentCount}`}
            productId={row.id}
            productName={row.productName}
            count={row.documentCount}
          />
        ) : (
          dash
        ),
      value: (row) => row.documentCount,
    },
  ];

  return (
    <div className={PAGE_CONTAINER}>
      {error && (
        <p role="alert" className="mb-3 rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink">
          {error}
        </p>
      )}

      <div className="mb-4 flex flex-wrap items-end justify-between gap-2 max-lg:flex-col max-lg:items-stretch">
        <div className="flex flex-wrap items-end gap-4 max-lg:flex-col max-lg:items-stretch">
          <ViewModeSwitch
            options={isCompact ? COMPACT_VIEW_MODE_OPTIONS : VIEW_MODE_OPTIONS}
            value={viewMode}
            onChange={chooseViewMode}
            label="View"
          />
          <ViewModeSwitch
            options={STATUS_FILTER_OPTIONS}
            value={statusFilter}
            onChange={chooseStatusFilter}
            label="Show"
          />
        </div>
        <Button
          variant="primary"
          disabled={isBusy}
          onClick={() =>
            setDialog({
              kind: "edit",
              form: emptyForm(),
              image: { kind: "keep" },
              image2: { kind: "keep" },
              hasStoredImage: false,
              hasStoredImage2: false,
              imageVersion: "",
            })
          }
        >
          Add product
        </Button>
      </div>

      {viewMode !== "list" && shown.length === 0 ? (
        <p className="rounded-md border border-line bg-paper px-3 py-6 text-center text-sm text-muted">
          {emptyText}
        </p>
      ) : viewMode === "coverflow" ? (
        <CoverFlow
          label="Home products"
          items={shown}
          getKey={(row) => row.id}
          getLabel={(row) => row.productName}
          aspect="square"
          activateVerb="Edit"
          onActivate={(row) => void openEditor(row.id)}
          renderCover={(row) => (
            // The brand badge sits in the cover's top-left corner, as on the cards;
            // `group` lets Product Image 2 fade in while the pointer is over the cover.
            <div className="group relative h-full w-full">
              <ProductPicture row={row} swapOnHover />
              {brandBadge(row, "overlay", "md")}
            </div>
          )}
          renderCaption={(row) => (
            // Fixed min-height so ratings and "Unrated" don't bounce the page. The brand
            // is on the cover's badge now, so the caption no longer repeats it.
            <div className="flex min-h-[3.5rem] flex-col items-center gap-1 text-center">
              <h3 className="font-display text-lg font-semibold text-ink">{row.productName}</h3>
              {row.status === "not-in-use" && <NotInUseTag />}
              {row.myRating !== null ? (
                <StarRating value={row.myRating} max={PRODUCT_RATING_MAX} size="sm" label="My rating" />
              ) : (
                <p className="text-xs text-muted">Unrated</p>
              )}
            </div>
          )}
        />
      ) : viewMode === "cards" ? (
        // No tick-boxes here, as Video Library's cards: bulk delete stays on the List.
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-4">
          {shown.map((row) => (
            <li key={row.id} className="flex">
              {/* `group`: Product Image 2 fades in while the pointer is over the card. */}
              <div className="card-raised group flex w-full flex-col overflow-hidden rounded-xl border border-line transition-colors hover:border-brass">
                <button
                  type="button"
                  className="flex flex-1 flex-col text-left"
                  disabled={isBusy}
                  aria-label={`Edit ${row.productName}`}
                  onClick={() => void openEditor(row.id)}
                >
                  <div className="relative aspect-square w-full border-b border-line">
                    <ProductPicture row={row} swapOnHover />
                    {brandBadge(row, "overlay")}
                  </div>
                  <div className="flex flex-col gap-1 p-3">
                    <span className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-display text-ink">{row.productName}</span>
                      {row.status === "not-in-use" && <NotInUseTag />}
                    </span>
                    <span className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                      {row.myRating !== null ? (
                        <StarRating value={row.myRating} max={PRODUCT_RATING_MAX} size="sm" label="My rating" />
                      ) : (
                        <span>Unrated</span>
                      )}
                      {row.purchasePriceCents !== null && (
                        <span className="tabular-nums">{formatCents(row.purchasePriceCents)}</span>
                      )}
                    </span>
                  </div>
                </button>
                <div className="flex items-center justify-end gap-1 px-3 pb-3">
                  {/* Keyed on the count so a link added or removed reloads its list. */}
                  <span className="mr-auto">
                    <ProductDocumentsButton
                      key={`${row.id}-${row.documentCount}`}
                      productId={row.id}
                      productName={row.productName}
                      count={row.documentCount}
                      placement="above"
                    />
                  </span>
                  <Button size="sm" variant="secondary" disabled={isBusy} onClick={() => void openEditor(row.id)}>
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    disabled={isBusy}
                    onClick={() => setDialog({ kind: "delete", rows: [row] })}
                  >
                    Delete
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : (
      <DataGrid
        compactLayout="list"
        columns={columns}
        rows={shown}
        getRowKey={(row) => row.id}
        enableSelection
        renderSelectionActions={(selectedRows, clearSelection) => (
          <>
            <Button
              size="sm"
              variant="secondary"
              disabled={isBusy}
              onClick={() => void markStatus(selectedRows, "in-use", clearSelection)}
            >
              Mark in use
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={isBusy}
              onClick={() => void markStatus(selectedRows, "not-in-use", clearSelection)}
            >
              Mark not in use
            </Button>
            <Button
              size="sm"
              variant="danger"
              disabled={isBusy}
              onClick={() => setDialog({ kind: "delete", rows: selectedRows, clear: clearSelection })}
            >
              Delete {selectedRows.length}
            </Button>
          </>
        )}
        onRowClick={(row) => void openEditor(row.id)}
        // The editor is the record view here; a second, generic one would be confusing.
        enableRecordView={false}
        emptyMessage={emptyText}
        exportFileName="home-products"
        storageKey="household-products"
      />
      )}

      {dialog.kind === "edit" && (
        <ProductEditor
          form={dialog.form}
          productId={dialog.id}
          hasStoredImage={dialog.hasStoredImage}
          hasStoredImage2={dialog.hasStoredImage2}
          imageVersion={dialog.imageVersion}
          image={dialog.image}
          image2={dialog.image2}
          onImage2={(image2) => setDialog({ ...dialog, image2 })}
          brands={brands}
          types={lists.types.map((item) => item.name)}
          vendors={lists.vendors.map((item) => item.name)}
          tags={lists.tags.map((item) => item.name)}
          isNew={dialog.id === undefined}
          isBusy={isBusy}
          error={dialog.error}
          onChange={(form) => setDialog({ ...dialog, form })}
          onImage={(image) => setDialog({ ...dialog, image })}
          onCancel={() => setDialog({ kind: "closed" })}
          onSave={() => void save(dialog)}
        />
      )}

      {dialog.kind === "delete" && (
        <Modal
          title={
            dialog.rows.length === 1
              ? "Do you want to remove this entry?"
              : `Delete ${dialog.rows.length} products?`
          }
          description={dialog.rows.length === 1 ? dialog.rows[0].productName : undefined}
          isBusy={isBusy}
          onClose={() => setDialog({ kind: "closed" })}
          footer={
            <>
              <Button variant="secondary" disabled={isBusy} onClick={() => setDialog({ kind: "closed" })}>
                Cancel
              </Button>
              <Button variant="danger" disabled={isBusy} onClick={() => void confirmDelete(dialog)}>
                {dialog.rows.length === 1 ? "Remove" : "Delete"}
              </Button>
            </>
          }
        >
          <p className="text-sm text-muted">
            This deletes {dialog.rows.length === 1 ? "the product" : "these products"}, with
            {dialog.rows.length === 1 ? " its" : " their"} picture and tags. It cannot be undone.
          </p>
        </Modal>
      )}
    </div>
  );
}
