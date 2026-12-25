import { notFound } from "next/navigation";
import {
  getEntry,
  getEntryNeighbors,
  listCategories,
  listTags,
  listTaxonomyCombos,
  resolveJournalPreferences,
} from "@/lib/journal";
import { listDashboardTextures } from "@/lib/dashboard-texture";
import { listModuleSettingsFor } from "@/lib/module-settings";
import { listLocationCategories, listLocationTags } from "@/lib/sys-locations";
import { getModuleBySlug } from "@/lib/modules";
import { userHasModuleAccess } from "@/lib/user";
import { deps } from "@/lib/wiring";
import { JournalEntryFullViewer } from "../../journal-entry-full-viewer";
import { JournalShell } from "../../journal-shell";
import { journalTaxonomyIconUrlsByName } from "../../journal-shared";
import { PAGE_CONTAINER } from "../../../../page-container";
import { requireModulePage } from "../../../../require-access";

const JOURNAL_MODULE_SLUG = "journal";
/**
 * The Expense module, looked up only to decide whether to draw the viewer's $
 * button. Matched by full slug, never by prefix — the same rule the server
 * actions follow.
 */
const EXPENSE_MODULE_SLUG = "expense";

export default async function JournalEntryPage({
  params,
}: {
  params: Promise<{ slug: string; id: string }>;
}) {
  const { slug, id } = await params;
  // Entries only exist for the journal module; this route sits under the generic
  // [slug] segment so /modules/journal itself keeps resolving to the module page.
  if (slug !== JOURNAL_MODULE_SLUG) notFound();

  // Same guard as the module page — an entry must not be readable by someone who
  // hasn't been granted the journal module.
  const { appModule, currentUser } = await requireModulePage(slug);

  const entryId = Number(id);
  if (!Number.isInteger(entryId) || entryId <= 0) notFound();

  const entry = getEntry(deps.journalRepo, entryId);
  if (!entry) notFound();

  // Fetched once and used twice: the icon maps the viewer reads, and the plain
  // name lists the edit form's category/tag pickers offer.
  const categories = listCategories(deps.journalRepo);
  const tags = listTags(deps.journalRepo);

  // Whether to offer the "expenses around this date" button. A second module's
  // grant, so it is checked separately from the journal one above — plenty of
  // readers have one and not the other. The real guard is inside
  // `expensesOnDateAction`; this only decides whether the control is drawn.
  const expenseModule = getModuleBySlug(deps.moduleRepo, EXPENSE_MODULE_SLUG);
  const canSeeExpense =
    expenseModule !== undefined &&
    userHasModuleAccess(currentUser, expenseModule.id, deps.userRepo);

  // Plain objects across the client boundary — JournalViewer is a client
  // component and can't be handed a Map.
  const categoryIcons = Object.fromEntries(journalTaxonomyIconUrlsByName("category", categories));
  const tagIcons = Object.fromEntries(journalTaxonomyIconUrlsByName("tag", tags));

  return (
    // The same one-screen shell every other journal screen renders
    // (new_module_ui.md), where this page is the "Entry" tab. Wrapped here rather
    // than in a layout because navigation in this app is placed by each module's
    // own shell, not by `(protected)/layout.tsx`. Without this the entry screen
    // would render straight into `.app-main` with no hero, no menu and no tabs.
    <JournalShell>
      <div className={PAGE_CONTAINER}>
        <JournalEntryFullViewer
          mode="page"
          entry={entry}
          neighbors={getEntryNeighbors(deps.journalRepo, entryId)}
          categoryIcons={categoryIcons}
          tagIcons={tagIcons}
          categoryOptions={categories.map((category) => category.name)}
          tagOptions={tags.map((tag) => tag.name)}
          taxonomyCombos={listTaxonomyCombos(deps.journalRepo)}
          locationCategoryOptions={listLocationCategories(deps.sysLocationRepo).map(
            (row) => row.name,
          )}
          locationTagOptions={listLocationTags(deps.sysLocationRepo).map((row) => row.name)}
          canSeeExpense={canSeeExpense}
          // For the editor: the same preferences and texture library the New
          // Entry screen reads, so an entry is edited in the font, handwriting
          // size and Content background it was written in.
          preferences={resolveJournalPreferences(
            listModuleSettingsFor(deps.moduleSettingsRepo, appModule.id),
          )}
          contentTextures={listDashboardTextures(deps.dashboardTextureRepo)}
        />
      </div>
    </JournalShell>
  );
}
