import { CollapsibleCard } from "@/components/collapsible-card";
import { cameraRollRuns, getCameraRollRoot, listFavorites } from "@/lib/camera-roll";
import { ToolsCameraRollView } from "./tools-camera-roll-view";
import { fileCenterJobs, getFileCenterRoot, listFavorites as listFileCenterFavorites } from "@/lib/file-center";
import { ToolsFileCenterView } from "./tools-file-center-view";
import { getVideoPrepRoot, videoPrepRuns } from "@/lib/video-prep";
import { ToolsVideoPrepView } from "./tools-video-prep-view";
import { listUploadedCsvFiles } from "@/lib/csv-file-browser";
import { getMaxUploadBytes, listUploadedDatabases } from "@/lib/sqlite-browser";
import { buildTodoBoard } from "@/lib/todo";
import { deps } from "@/lib/wiring";
import { ToolsDashboardView } from "./tools-dashboard-view";
import { ToolsTodoView } from "./tools-todo-view";
import { ToolsInstructions } from "./tools-instructions";
import { ToolsShell } from "./tools-shell";
import { ToolsCsvBrowserView } from "./tools-csv-browser-view";
import { ToolsSqliteBrowserView } from "./tools-sqlite-browser-view";
import { TOOLS_SECTION_INFO, type ToolsSection as ToolsSectionName } from "./tools-sections";

// Composes one Tools section: a heading (none on the Dashboard), and the section's own
// view. A server component, so it can read `deps` directly and hand plain data to
// the client views. Mirrors csv-section.tsx.

export async function ToolsSection({ section }: { section: ToolsSectionName }) {
  const info = TOOLS_SECTION_INFO[section];
  const maxUploadBytes = getMaxUploadBytes(deps.moduleRepo, deps.moduleSettingsRepo);

  return (
    // The one-screen shell: the hero, the spin-out menu and the tab bar, placed by
    // `ToolsShell`. See new_module_ui.md.
    <ToolsShell>
      <div>
        {/* The Dashboard draws no title (the hero names the module) and has no
            controls row, so it starts straight at the Instruction card. `h2`
            elsewhere: the hero's module name is the page's `h1`. */}
        {section !== "main" && (
          <header className="mb-4">
            <h2 className="font-display text-2xl text-ink">{info.label}</h2>
            <p className="text-sm text-muted">{info.description}</p>
          </header>
        )}

        <CollapsibleCard title="Instruction">
          <ToolsInstructions section={section} maxUploadBytes={maxUploadBytes} />
        </CollapsibleCard>

        <div className="mt-4">
          {section === "main" && <ToolsDashboardView />}
          {section === "todo" && (
            // One read of each table for the whole board, rather than one per list —
            // the screen draws every card at once, so a per-category query would be
            // N+1 round trips. The view is a client island and gets plain data.
            <ToolsTodoView
              board={buildTodoBoard({
                categoryRepo: deps.todoCategoryRepo,
                itemRepo: deps.todoItemRepo,
              })}
            />
          )}
          {section === "sqlite-browser" && (
            // The cap is read here rather than imported by the view, so the
            // screen shows the limit an admin actually configured.
            // Only the upload list is loaded here. The tables inside a file are
            // read on demand, once the reader picks one: opening every uploaded
            // database on every page load would make the screen pay for files
            // nobody is looking at.
            <ToolsSqliteBrowserView
              databases={listUploadedDatabases(deps.uploadedDatabaseRepo)}
              maxUploadBytes={maxUploadBytes}
            />
          )}
          {section === "csv-browser" && (
            // Same shape as above, and the same cap: both browsers read the
            // one `tools_max_upload_bytes` setting. Only the file list is
            // loaded here — a file's rows are read on demand once the reader
            // picks it, so the screen doesn't pay for files nobody opens.
            <ToolsCsvBrowserView
              files={listUploadedCsvFiles(deps.uploadedCsvFileRepo)}
              maxUploadBytes={maxUploadBytes}
            />
          )}
          {section === "camera-roll-sorter" && (
            // The root is read per render so an admin's change shows on the next load,
            // and a run already going is handed over so a reload resumes watching it.
            <ToolsCameraRollView
              root={getCameraRollRoot(deps.moduleRepo, deps.moduleSettingsRepo)}
              favorites={listFavorites(deps.cameraRollFavoriteRepo)}
              activeRunId={cameraRollRuns().activeRunId()}
            />
          )}
          {section === "file-center" && (
            // The root is read per render, like the sorter's. The folder itself loads in
            // the browser (see the view); jobs are handed over so a reload resumes them.
            <ToolsFileCenterView
              root={getFileCenterRoot(deps.moduleRepo, deps.moduleSettingsRepo)}
              maxUploadBytes={maxUploadBytes}
              initialJobs={fileCenterJobs().snapshots()}
              initialFavorites={listFileCenterFavorites(deps.fileCenterFavoriteRepo)}
            />
          )}
          {section === "video-library-prep" && (
            // Same as the sorter: the root read per render, a running run handed over so a
            // reload resumes watching it.
            <ToolsVideoPrepView
              root={getVideoPrepRoot(deps.moduleRepo, deps.moduleSettingsRepo)}
              activeRunId={videoPrepRuns().activeRunId()}
            />
          )}
        </div>
      </div>
    </ToolsShell>
  );
}
