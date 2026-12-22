"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/button";
import { FileDropzone } from "@/components/file-dropzone";
import { IconSelect, type IconSelectOption } from "@/components/icon-select";
import { Modal } from "@/components/modal";
import { StarRating } from "@/components/star-rating";
import { Tabs, type TabItem } from "@/components/tabs";
import { TokenPicker } from "@/components/token-picker";
// Leaf modules, not the `@/lib/household` barrel: the barrel re-exports the SQLite
// repositories, which would drag better-sqlite3 into this client bundle.
import { MAX_PRODUCT_IMAGE_BYTES } from "@/lib/household/product-schema";
import {
  PRODUCT_RATING_MAX,
  PRODUCT_STATUSES,
  PRODUCT_STATUS_LABELS,
  type ProductImageSlot,
  type ProductStatus,
} from "@/lib/household/product-types";
import { IMAGE_UPLOAD_MIME_TYPES } from "@/lib/shared/image-upload";
import { todayIsoLocal } from "@/lib/shared/date";
import { ProductDocumentsField } from "./household-product-documents";

// The add/edit dialog for one home product: four tabs, Main, Product information,
// Purchase Info and Personal. Pure presentation: the form, the held picture and the
// save live in `HouseholdProductsView`, which owns the dialog (the same split as the
// HSA editor).
//
// Narrow: the Modal goes full-width, the tab strip wraps, and every two-column grid
// collapses to one with `max-lg:grid-cols-1`.

/** The editor's form, as strings, the way inputs hold them. */
export interface ProductForm {
  brand: string;
  productName: string;
  modelNumber: string;
  serialNumber: string;
  productType: string;
  linkUrl: string;
  tags: string[];
  description: string;
  features: string;
  specification: string;
  purchasedFrom: string;
  purchaseDate: string;
  purchasePrice: string;
  personalNote: string;
  /** 0 means unrated: `StarRating` clears to 0 when the lit star is clicked again. */
  myRating: number;
  status: ProductStatus;
}

/**
 * What the dialog will do with the picture on save.
 *
 * `keep` is the default, so saving the form never touches a stored picture. A held
 * `new` picture is posted only after the product row exists: a new product has no id
 * to attach it to until then.
 */
export type ProductImageChoice =
  | { kind: "keep" }
  | { kind: "remove" }
  | { kind: "new"; file: File; previewUrl: string };

const INPUT_CLASS =
  "rounded-md border border-line bg-paper px-3 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass";

/** What the picker offers: the allowlist plus extensions, which a file dialog matches more reliably. */
const IMAGE_ACCEPT = [...IMAGE_UPLOAD_MIME_TYPES, ".png", ".jpg", ".jpeg", ".webp", ".gif"].join(",");

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs font-medium uppercase tracking-wide text-muted">{label}</span>
      {children}
    </label>
  );
}

function toOptions(values: string[]): IconSelectOption[] {
  return values.map((value) => ({ value, label: value }));
}

/** Whether the Link can be opened: the same http(s) rule the schema enforces. */
function isOpenableLink(value: string): boolean {
  return /^https?:\/\/\S+$/i.test(value.trim());
}

/**
 * One picture's field: the current or held picture, a drop zone, and Discard / Remove /
 * Keep it. Drawn twice, for Product Image and Product Image 2 (migration 0213), each with
 * its own choice, so replacing one never touches the other.
 */
function ProductImageField({
  label,
  slot,
  productId,
  hasStored,
  version,
  choice,
  isBusy,
  onChoice,
}: {
  label: string;
  slot: ProductImageSlot;
  productId?: number;
  hasStored: boolean;
  version: string;
  choice: ProductImageChoice;
  isBusy: boolean;
  onChoice: (choice: ProductImageChoice) => void;
}) {
  const [fileError, setFileError] = useState<string>();

  // Releases the last preview URL when the dialog goes away. A ref, so the cleanup does
  // not re-run (and revoke a URL still on screen) every time the held picture changes.
  const previewUrlRef = useRef<string | undefined>(undefined);
  // eslint-disable-next-line react-hooks/refs -- a deliberate render-phase ref write; it schedules no render, which is why a ref was chosen over state.
  previewUrlRef.current = choice.kind === "new" ? choice.previewUrl : undefined;
  useEffect(() => {
    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, []);

  /** Checks the file here so an oversized or wrong-typed one is refused instantly. */
  function handleFile(file: File) {
    setFileError(undefined);
    if (!(IMAGE_UPLOAD_MIME_TYPES as readonly string[]).includes(file.type)) {
      setFileError("Use a PNG, JPEG, WebP or GIF image.");
      return;
    }
    if (file.size > MAX_PRODUCT_IMAGE_BYTES) {
      setFileError(
        `That picture is too large: keep it under ${Math.round(MAX_PRODUCT_IMAGE_BYTES / (1024 * 1024))} MB.`,
      );
      return;
    }
    if (choice.kind === "new") URL.revokeObjectURL(choice.previewUrl);
    onChoice({ kind: "new", file, previewUrl: URL.createObjectURL(file) });
  }

  const shownUrl =
    choice.kind === "new"
      ? choice.previewUrl
      : choice.kind === "keep" && hasStored && productId !== undefined
        ? productImageUrl(productId, version, slot)
        : undefined;

  return (
    <Field label={label}>
      <div className="flex flex-col gap-2">
        {shownUrl && (
          // A blob or same-origin URL with no known dimensions; next/image would need
          // a loader for bytes that never touch the network.
          // eslint-disable-next-line @next/next/no-img-element -- a blob URL or our own DB-backed route, not a static asset next/image can optimize.
          <img src={shownUrl} alt="" className="h-40 w-40 rounded-md border border-line object-contain" />
        )}
        <FileDropzone
          accept={IMAGE_ACCEPT}
          label={
            shownUrl
              ? "Drag a replacement picture here, or click to browse"
              : "Drag a picture here, or click to browse"
          }
          disabled={isBusy}
          onFile={handleFile}
        />
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
          {choice.kind === "new" && (
            <>
              <span>{choice.file.name}: saved when you press Save Product.</span>
              <Button
                size="sm"
                variant="secondary"
                disabled={isBusy}
                onClick={() => {
                  URL.revokeObjectURL(choice.previewUrl);
                  onChoice({ kind: "keep" });
                }}
              >
                Discard
              </Button>
            </>
          )}
          {choice.kind === "keep" && hasStored && (
            <Button size="sm" variant="danger" disabled={isBusy} onClick={() => onChoice({ kind: "remove" })}>
              Remove picture
            </Button>
          )}
          {choice.kind === "remove" && (
            <>
              <span>The picture is removed when you save.</span>
              <Button size="sm" variant="secondary" disabled={isBusy} onClick={() => onChoice({ kind: "keep" })}>
                Keep it
              </Button>
            </>
          )}
        </div>
        {fileError && (
          <span role="alert" className="text-xs text-ink">
            {fileError}
          </span>
        )}
      </div>
    </Field>
  );
}

/** Where a stored picture is served from. `?v=` busts the cache when it is replaced. */
export function productImageUrl(productId: number, version: string, slot: ProductImageSlot = 1): string {
  const slotParam = slot === 2 ? "&slot=2" : "";
  return `/api/household/products/${productId}/image?v=${encodeURIComponent(version)}${slotParam}`;
}

export function ProductEditor({
  form,
  productId,
  hasStoredImage,
  hasStoredImage2,
  imageVersion,
  image,
  image2,
  brands,
  types,
  vendors,
  tags,
  isNew,
  isBusy,
  error,
  onChange,
  onImage,
  onImage2,
  onCancel,
  onSave,
}: {
  form: ProductForm;
  /** Set when editing, so the stored pictures can be shown. */
  productId?: number;
  hasStoredImage: boolean;
  hasStoredImage2: boolean;
  /** A cache-buster for the stored pictures' URLs. */
  imageVersion: string;
  image: ProductImageChoice;
  /** Product Image 2's choice, independent of the first. */
  image2: ProductImageChoice;
  onImage2: (choice: ProductImageChoice) => void;
  /** Every brand already entered, for the Brand suggestions. */
  brands: string[];
  /** The three pick lists' names. */
  types: string[];
  vendors: string[];
  tags: string[];
  isNew: boolean;
  isBusy: boolean;
  error?: string;
  onChange: (form: ProductForm) => void;
  onImage: (choice: ProductImageChoice) => void;
  onCancel: () => void;
  onSave: () => void;
}) {
  const set = (patch: Partial<ProductForm>) => onChange({ ...form, ...patch });

  // A Type or vendor picked before it was deleted from its list still shows as the
  // selected value: the product stores the name, so it is still the product's.
  const typeOptions = toOptions(types);
  const vendorOptions = toOptions(vendors);

  const mainTab = (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3 max-lg:grid-cols-1">
        <Field label="Brand">
          {/* Suggests brands already entered and accepts anything new typed in. */}
          <IconSelect
            options={toOptions(brands)}
            value={form.brand}
            onChange={(brand) => set({ brand })}
            placeholder="Bosch, Dyson…"
            ariaLabel="Brand"
          />
        </Field>
        <Field label="Product Name">
          <input
            className={INPUT_CLASS}
            value={form.productName}
            onChange={(event) => set({ productName: event.target.value })}
            placeholder="Dishwasher, Cordless vacuum…"
          />
        </Field>
        <Field label="Model Number">
          <input
            className={INPUT_CLASS}
            value={form.modelNumber}
            onChange={(event) => set({ modelNumber: event.target.value })}
          />
        </Field>
        <Field label="Serial Number">
          <input
            className={INPUT_CLASS}
            value={form.serialNumber}
            onChange={(event) => set({ serialNumber: event.target.value })}
          />
        </Field>
        <Field label="Type">
          <IconSelect
            options={typeOptions}
            value={form.productType}
            onChange={(productType) => set({ productType })}
            createLabel="type"
            clearLabel="— none —"
            placeholder="Pick or type a type…"
            ariaLabel="Type"
          />
        </Field>
        <Field label="Status">
          {/* Not in use hides the product from the Products screen's default view. */}
          <select
            className={INPUT_CLASS}
            value={form.status}
            onChange={(event) => set({ status: event.target.value as ProductStatus })}
          >
            {PRODUCT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {PRODUCT_STATUS_LABELS[status]}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <Field label="Link">
        <div className="flex gap-2 max-lg:flex-col">
          <input
            className={`${INPUT_CLASS} min-w-0 flex-1`}
            type="url"
            value={form.linkUrl}
            onChange={(event) => set({ linkUrl: event.target.value })}
            placeholder="https://…"
          />
          {/* An anchor, not a button: it opens the page the way any link does. */}
          {isOpenableLink(form.linkUrl) ? (
            <a
              href={form.linkUrl.trim()}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex items-center justify-center rounded-md border border-line px-3 py-1.5 text-sm text-brass hover:border-brass"
            >
              Open ↗
            </a>
          ) : (
            <span className="inline-flex items-center justify-center rounded-md border border-line px-3 py-1.5 text-sm text-muted opacity-60">
              Open ↗
            </span>
          )}
        </div>
      </Field>

      <TokenPicker
        label="Tags"
        kind="tag"
        value={form.tags}
        onChange={(next) => set({ tags: next })}
        options={tags}
        allowCreate
        createPlaceholder="Filter or add a tag…"
        hint="A new tag is added to your Tags list when you save."
      />

      <ProductDocumentsField
        productId={productId}
        brand={form.brand}
        productName={form.productName}
        modelNumber={form.modelNumber}
        productType={form.productType}
      />
    </div>
  );

  const informationTab = (
    <div className="flex flex-col gap-3">
      {/* Side by side on a desktop, stacked on a phone. */}
      <div className="grid grid-cols-2 gap-3 max-lg:grid-cols-1">
        <ProductImageField
          label="Product Image"
          slot={1}
          productId={productId}
          hasStored={hasStoredImage}
          version={imageVersion}
          choice={image}
          isBusy={isBusy}
          onChoice={onImage}
        />
        <ProductImageField
          label="Product Image 2"
          slot={2}
          productId={productId}
          hasStored={hasStoredImage2}
          version={imageVersion}
          choice={image2}
          isBusy={isBusy}
          onChoice={onImage2}
        />
      </div>
      <span className="text-xs text-muted">
        PNG, JPEG, WebP or GIF, up to {Math.round(MAX_PRODUCT_IMAGE_BYTES / (1024 * 1024))} MB each.
        Each is shrunk to 800px when saved. Image 2 shows when you hover a card or cover.
      </span>
      <Field label="Description">
        <textarea
          className={`${INPUT_CLASS} min-h-20`}
          value={form.description}
          onChange={(event) => set({ description: event.target.value })}
        />
      </Field>
      <Field label="Features">
        <textarea
          className={`${INPUT_CLASS} min-h-24`}
          value={form.features}
          onChange={(event) => set({ features: event.target.value })}
        />
      </Field>
      <Field label="Specification">
        <textarea
          className={`${INPUT_CLASS} min-h-24`}
          value={form.specification}
          onChange={(event) => set({ specification: event.target.value })}
        />
      </Field>
    </div>
  );

  const purchaseTab = (
    <div className="grid grid-cols-2 gap-3 max-lg:grid-cols-1">
      <Field label="Purchased From">
        <IconSelect
          options={vendorOptions}
          value={form.purchasedFrom}
          onChange={(purchasedFrom) => set({ purchasedFrom })}
          createLabel="vendor"
          clearLabel="— none —"
          placeholder="Pick or type a vendor…"
          ariaLabel="Purchased From"
        />
      </Field>
      <Field label="Purchase Price (USD)">
        <input
          className={INPUT_CLASS}
          inputMode="decimal"
          value={form.purchasePrice}
          placeholder="0.00"
          onChange={(event) => set({ purchasePrice: event.target.value })}
        />
      </Field>
      <Field label="Purchase Date">
        <div className="flex gap-2 max-lg:flex-col">
          <input
            className={`${INPUT_CLASS} min-w-0 flex-1`}
            type="date"
            value={form.purchaseDate}
            onChange={(event) => set({ purchaseDate: event.target.value })}
          />
          {/* Starts empty, like an HSA expense's date: a purchase is usually entered after
              the fact. Read at the click, from the writer's own clock. */}
          <Button size="sm" variant="secondary" disabled={isBusy} onClick={() => set({ purchaseDate: todayIsoLocal() })}>
            Today
          </Button>
        </div>
      </Field>
    </div>
  );

  const personalTab = (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <span className="text-xs font-medium uppercase tracking-wide text-muted">My Rating</span>
        <div className="flex flex-wrap items-center gap-2">
          <StarRating
            value={form.myRating}
            max={PRODUCT_RATING_MAX}
            onChange={(myRating) => set({ myRating })}
            label="My Rating"
            disabled={isBusy}
          />
          <span className="text-sm text-muted">
            {form.myRating > 0 ? `${form.myRating} / ${PRODUCT_RATING_MAX}` : "Unrated"}
          </span>
        </div>
        <span className="text-xs text-muted">Click the lit star again to clear the rating.</span>
      </div>
      <Field label="Note">
        <textarea
          className={`${INPUT_CLASS} min-h-32`}
          value={form.personalNote}
          onChange={(event) => set({ personalNote: event.target.value })}
        />
      </Field>
    </div>
  );

  const tabs: TabItem[] = [
    { key: "main", label: "Main", content: mainTab },
    { key: "information", label: "Product information", content: informationTab },
    { key: "purchase", label: "Purchase Info", content: purchaseTab },
    { key: "personal", label: "Personal", content: personalTab },
  ];

  return (
    <Modal
      title={isNew ? "Add a home product" : "Edit home product"}
      size="lg"
      isBusy={isBusy}
      onClose={onCancel}
      footer={
        <Button variant="primary" disabled={isBusy} onClick={onSave}>
          {isBusy ? "Saving…" : "Save Product"}
        </Button>
      }
    >
      <div className="flex flex-col gap-3">
        {error && (
          <p role="alert" className="rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink">
            {error}
          </p>
        )}
        <Tabs items={tabs} defaultActiveKey="main" />
      </div>
    </Modal>
  );
}
