import { notFound } from "next/navigation";
import { CollapsibleCard } from "@/components/collapsible-card";
import { listNamedMappings } from "@/lib/csv-import";
import {
  listHsaCards,
  listHsaExpenses,
  listHsaPayees,
  listHsaProductServices,
  listProductBrands,
  listProductPickLists,
  listProducts,
  listRecipeCategories,
  listRecipeTags,
  listRecipes,
} from "@/lib/household";
import { filterProductsByStatus } from "@/lib/household/product-status";
import { deps } from "@/lib/wiring";
import { HouseholdConfigurationView } from "./household-configuration-view";
import { HouseholdHsaView } from "./household-hsa-view";
import { HouseholdImportView } from "./household-import-view";
import { HouseholdInstructions } from "./household-instructions";
import { HouseholdMainView } from "./household-main-view";
import { HouseholdProductsImportView } from "./household-products-import-view";
import { HouseholdProductsMetadataView } from "./household-products-metadata-view";
import { HouseholdProductsView } from "./household-products-view";
import { HouseholdRecipesView } from "./household-recipes-view";
import { configuredHsaReceiptRoot } from "./household-receipt-root";
import { HouseholdShell } from "./household-shell";
import {
  HOUSEHOLD_SECTION_INFO,
  type HouseholdSection as HouseholdSectionName,
} from "./household-sections";

// Composes one Household section: the shell, a heading, and the section's own view.
// A server component, so it can read `deps` directly and hand plain data to the
// client views. Mirrors tools-section.tsx.

export async function HouseholdSection({
  section,
  isAdmin,
  search,
  category,
  tag,
  openRecipeId,
  openAddForm = false,
}: {
  section: HouseholdSectionName;
  /**
   * `?add=1` — the Recipes, Receipts or Products screen opens its Add dialog on load.
   * The home screen's Household card links its three Add buttons here.
   */
  openAddForm?: boolean;
  /** `?recipe=` — the Recipes screen opens its viewer on this one. */
  openRecipeId?: number;
  /** Configuration is admin-only — it sets the receipt folder and lists the server's own folders. */
  isAdmin: boolean;
  /** The recipe list's filters, parsed from search params by the route. */
  search?: string;
  category?: string;
  tag?: string;
}) {
  // The real guard, not the hidden nav row: a non-admin typing the URL gets a 404
  // rather than the folder browser. The actions behind it authorise again on their
  // own, because an action is its own endpoint.
  if (section === "configuration" && !isAdmin) notFound();

  const info = HOUSEHOLD_SECTION_INFO[section];

  // Loaded only for the section that renders them. The home screen shows counts,
  // which the same list supplies — cheap, because `listRecipes` projects away the
  // picture bytes and the long text.
  const recipes =
    section === "recipes" || section === "main"
      ? listRecipes(deps.householdRepo, { search, category, tag })
      : [];
  const tags = section === "recipes" ? listRecipeTags(deps.householdRepo) : [];
  // Every category in use. Feeds the filter AND the editor's pick-or-type box,
  // from one read — so the two can never offer different vocabularies.
  const categories = section === "recipes" ? listRecipeCategories(deps.householdRepo) : [];
  // The saved column mappings for this module, out of the shared
  // `csv_named_mappings` table — "Recipe" is what separates them from every
  // other importer's rows in it.
  const importMappings =
    section === "recipes-import" ? listNamedMappings(deps.csvImportMappingRepo, "Recipe") : [];

  return (
    // The one-screen shell (new_module_ui.md): the module hero, the spin-out menu and
    // the section tabs, all placed by `HouseholdShell`.
    <HouseholdShell>
      <div>
        {/* The home screen draws no heading: the hero above already names the module. */}
        {section !== "main" && (
          <header className="mb-4">
            <h1 className="font-display text-2xl text-ink">{info.label}</h1>
            <p className="text-sm text-muted">{info.description}</p>
          </header>
        )}

        <CollapsibleCard title="Instruction">
          <HouseholdInstructions section={section} />
        </CollapsibleCard>

        <div className="mt-4">
          {section === "main" && <HouseholdMainView
              recipeCount={recipes.length}
              hsaCount={listHsaExpenses(deps.hsaRepo).length}
              // In-use products only (Min, 2026-12-20), matching the Products screen's default.
              productCount={filterProductsByStatus(listProducts(deps.productRepo), "in-use").length}
            />}
          {section === "recipes" && (
            <HouseholdRecipesView
              recipes={recipes}
              tags={tags}
              categories={categories}
              search={search ?? ""}
              category={category ?? ""}
              tag={tag ?? ""}
              openRecipeId={openRecipeId}
              openAddForm={openAddForm}
            />
          )}
          {section === "recipes-import" && <HouseholdImportView namedMappings={importMappings} />}
          {section === "hsa" && (
            <HouseholdHsaView
              expenses={listHsaExpenses(deps.hsaRepo)}
              cards={listHsaCards(deps.hsaRepo)}
              productServices={listHsaProductServices(deps.hsaRepo)}
              payees={listHsaPayees(deps.hsaRepo)}
              receiptRootSet={configuredHsaReceiptRoot() !== ""}
              openAddForm={openAddForm}
            />
          )}
          {section === "products" && (
            <HouseholdProductsView
              products={listProducts(deps.productRepo)}
              brands={listProductBrands(deps.productRepo)}
              lists={listProductPickLists(deps.productRepo)}
              openAddForm={openAddForm}
            />
          )}
          {section === "products-import" && (
            // "HomeProduct" separates this importer's saved mappings in the shared table.
            <HouseholdProductsImportView
              namedMappings={listNamedMappings(deps.csvImportMappingRepo, "HomeProduct")}
            />
          )}
          {section === "products-metadata" && (
            <HouseholdProductsMetadataView lists={listProductPickLists(deps.productRepo)} />
          )}
          {section === "configuration" && (
            <HouseholdConfigurationView
              receiptRoot={configuredHsaReceiptRoot()}
              cards={listHsaCards(deps.hsaRepo)}
            />
          )}
        </div>
      </div>
    </HouseholdShell>
  );
}
