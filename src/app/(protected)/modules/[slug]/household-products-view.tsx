"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/button";
import { DataGrid, type DataGridColumn } from "@/components/data-grid";
import { Modal } from "@/components/modal";
// Leaf modules, not the `@/lib/household` barrel: the barrel re-exports the SQLite
// repositories, which would drag better-sqlite3 into this client bundle.
import {
  PRODUCT_RATING_MAX,
  type Product,
  type ProductPickLists,
  type ProductSummary,
} from "@/lib/household/product-types";
import { centsToDollars, formatCents } from "@/lib/shared/money";
import { PAGE_CONTAINER } from "../../page-container";
import {
  clearProductImageAction,
  createProductAction,
  deleteProductsAction,
  getProductAction,
  setProductImageAction,
  updateProductAction,
} from "./household-products-actions";
import { ProductEditor, type ProductForm, type ProductImageChoice } from "./household-product-editor";

// Home Products → Products: one grid of everything bought, and the four-tab editor.
//
// Narrow: the grid switches to the compact list at 1024px, carrying selection and bulk
// delete with it; the Add button goes full-width; the editor's own grids stack.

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
  return `/api/household/products/${row.id}/image?v=${encodeURIComponent(row.updatedAt)}`;
}

type Dialog =
  | { kind: "closed" }
  | {
      kind: "edit";
      id?: number;
      form: ProductForm;
      image: ProductImageChoice;
      hasStoredImage: boolean;
      imageVersion: string;
      error?: string;
    }
  | { kind: "delete"; rows: ProductSummary[]; clear?: () => void };

export function HouseholdProductsView({
  products,
  brands,
  lists,
}: {
  products: ProductSummary[];
  brands: string[];
  lists: ProductPickLists;
}) {
  const router = useRouter();
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [dialog, setDialog] = useState<Dialog>({ kind: "closed" });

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
      hasStoredImage: result.product.hasImage,
      imageVersion: result.product.updatedAt,
    });
  }

  /**
   * Saves the form, then applies the picture choice.
   *
   * Two round trips, in this order: a new product has no id until it exists. They fail
   * independently, and the message says which got through, so a saved product whose
   * picture failed doesn't read as "nothing was saved" and get typed in again.
   */
  async function save(current: Extract<Dialog, { kind: "edit" }>) {
    setIsBusy(true);
    const input = toInput(current.form);
    const saved =
      current.id === undefined
        ? await createProductAction(input)
        : await updateProductAction(current.id, input);
    if (!saved.ok || saved.id === undefined) {
      setIsBusy(false);
      // Shown inside the dialog: a banner in the page body sits behind the overlay.
      setDialog({ ...current, error: saved.error ?? "Could not save that product." });
      return;
    }

    if (current.image.kind !== "keep") {
      let result;
      if (current.image.kind === "new") {
        const formData = new FormData();
        formData.set("id", String(saved.id));
        formData.set("image", current.image.file);
        result = await setProductImageAction(formData);
      } else {
        result = await clearProductImageAction(saved.id);
      }
      if (!result.ok) {
        setIsBusy(false);
        setDialog({ kind: "closed" });
        setError(
          `The product was saved, but its picture could not be ${
            current.image.kind === "new" ? "attached" : "removed"
          }: ${result.error ?? "something went wrong."} Open it and try again.`,
        );
        router.refresh();
        return;
      }
    }

    setIsBusy(false);
    setDialog({ kind: "closed" });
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
      render: (row) => <span className="text-ink">{row.productName}</span>,
      value: (row) => row.productName,
    },
    {
      key: "brand",
      compact: "meta",
      header: "Brand",
      render: (row) => row.brand || dash,
      value: (row) => row.brand,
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
      key: "actions",
      header: "",
      excludeFromRecordView: true,
      render: (row) => (
        <div className="flex gap-1" onClick={(event) => event.stopPropagation()}>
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
      ),
    },
  ];

  return (
    <div className={PAGE_CONTAINER}>
      {error && (
        <p role="alert" className="mb-3 rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink">
          {error}
        </p>
      )}

      <div className="mb-4 flex gap-2 max-lg:flex-col">
        <Button
          variant="primary"
          disabled={isBusy}
          onClick={() =>
            setDialog({
              kind: "edit",
              form: emptyForm(),
              image: { kind: "keep" },
              hasStoredImage: false,
              imageVersion: "",
            })
          }
        >
          Add product
        </Button>
      </div>

      <DataGrid
        compactLayout="list"
        columns={columns}
        rows={products}
        getRowKey={(row) => row.id}
        enableSelection
        renderSelectionActions={(selectedRows, clearSelection) => (
          <Button
            size="sm"
            variant="danger"
            disabled={isBusy}
            onClick={() => setDialog({ kind: "delete", rows: selectedRows, clear: clearSelection })}
          >
            Delete {selectedRows.length}
          </Button>
        )}
        onRowClick={(row) => void openEditor(row.id)}
        // The editor is the record view here; a second, generic one would be confusing.
        enableRecordView={false}
        emptyMessage="No products yet. Add the first one, or import a CSV."
        exportFileName="home-products"
        storageKey="household-products"
      />

      {dialog.kind === "edit" && (
        <ProductEditor
          form={dialog.form}
          productId={dialog.id}
          hasStoredImage={dialog.hasStoredImage}
          imageVersion={dialog.imageVersion}
          image={dialog.image}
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
              ? "Delete this product?"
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
                Delete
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
