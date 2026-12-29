"use client";

// Client presentation for the About screen. The server page (page.tsx) fetches
// system info and reads CHANGE_HISTORY.md, and hands down fully serializable,
// display-ready data — this view only renders it. Columns carry a `value`
// accessor (raw sort key) alongside `render` (formatted display) so the grids
// sort and export correctly.

import type { ReactNode } from "react";
import { useMemo, useState } from "react";
import { clearCachesAndReload } from "@/components/app-version-watch";
import { Button } from "@/components/button";
import { CollapsibleCard } from "@/components/collapsible-card";
import { CustomizableCard } from "@/components/customizable-card";
import { DataGrid, type DataGridColumn } from "@/components/data-grid";
import { Modal } from "@/components/modal";
import { Tabs, type TabItem } from "@/components/tabs";
import { UsageMeter } from "@/components/usage-meter";
import {
  buildChangeChecklist,
  checklistProgress,
  parseInlineMarkdown,
  readChangeTag,
  type ChangeCounts,
  type ChangeHistorySummary,
  type ChangeKind,
  type CheckableItem,
  type ReleaseCheckProgress,
} from "@/lib/change-history";
import type { ComponentEntry } from "@/lib/component-list";
import { DEPLOYMENTS_KEEP_COUNT } from "@/lib/deployments";
// From the leaf file, not the `@/lib/system-info` barrel: that barrel also
// re-exports `./system-info`, which imports `node:path`, and a client component
// pulling it in fails the webpack build with an unhandled-scheme error.
import { formatBytes } from "@/lib/system-info/format-bytes";
import { PAGE_CONTAINER } from "../../page-container";
import {
  deleteDeploymentAction,
  deleteDeploymentsAction,
  pruneDeploymentsAction,
  setChangeChecksAction,
} from "./actions";

interface StatItem {
  label: string;
  value: string;
}

// A memory figure that has a known total, so it renders as a meter rather than a
// plain tile. Byte values stay raw here — the view formats them.
interface MeterItem {
  label: string;
  usedBytes: number;
  totalBytes: number;
  caption?: string;
}

interface DatabaseRow {
  label: string;
  path: string;
  sizeBytes: number;
  sizeText: string;
  modifiedAt: string;
  modifiedText: string;
}

interface EnvRow {
  key: string;
  value: string;
}

/**
 * One deployment, formatted by the server page. Everything but `id`, `deployedAt` and
 * `migrated` can be null — the build log that supplies those fields may not have shipped
 * with the package (see migrations/0078_create_deployments.md), and the grid shows an em
 * dash rather than dropping the row.
 */
interface DeploymentRow {
  id: number;
  deployedAt: string;
  deployedText: string;
  builtAt: string | null;
  builtText: string | null;
  buildId: string | null;
  appVersion: string | null;
  builtOnHost: string | null;
  nodeAbi: number | null;
  packageSizeBytes: number | null;
  packageSizeText: string | null;
  migrated: boolean;
  buildOutput: string | null;
  isCurrent: boolean;
}

function StatTile({ label, value }: StatItem) {
  return (
    <div className="rounded-xl border border-line p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-1 font-display text-lg text-ink">{value}</p>
    </div>
  );
}

// Added / Changed / Fixed use emphasis rather than three hues, per design.md:
// "added" takes the documented tinted accent chip, "changed" is a quiet outline.
// "fixed" is the one literal color — a resolved defect is the success semantic
// the design system reserves emerald for.
const KIND_CHIP: Record<ChangeKind, string> = {
  added: "bg-brass-soft text-brass-dark",
  changed: "border border-line text-muted",
  fixed: "border border-emerald-400/40 text-emerald-400",
  removed: "border border-rose-400/40 text-rose-400",
};

function KindBadge({ kind, count }: { kind: ChangeKind; count?: number }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[0.65rem] font-medium uppercase tracking-wide ${KIND_CHIP[kind]}`}
    >
      {count === undefined ? null : <span className="font-mono">{count}</span>}
      {kind}
    </span>
  );
}

function CountsCard({ label, caption, counts }: { label: string; caption: string; counts: ChangeCounts }) {
  return (
    <div className="rounded-xl border border-line p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-1 font-display text-2xl text-ink">
        {counts.total}{" "}
        <span className="text-base text-muted">{counts.total === 1 ? "change" : "changes"}</span>
      </p>
      {/* `removed` and `untagged` are conditional: `[Removed]` is rare, and
          `untagged` only appears for releases written before the kind-tag
          convention — showing either as a permanent "0" would add noise to
          every other release. */}
      <div className="mt-3 flex flex-wrap gap-2">
        <KindBadge kind="added" count={counts.added} />
        <KindBadge kind="changed" count={counts.changed} />
        <KindBadge kind="fixed" count={counts.fixed} />
        {counts.removed > 0 ? <KindBadge kind="removed" count={counts.removed} /> : null}
        {counts.untagged > 0 ? (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-line px-2 py-0.5 text-[0.65rem] font-medium uppercase tracking-wide text-muted">
            <span className="font-mono">{counts.untagged}</span>
            untagged
          </span>
        ) : null}
      </div>
      <p className="mt-3 text-xs text-muted">{caption}</p>
    </div>
  );
}

function ChangeHistoryTotals({ summary }: { summary: ChangeHistorySummary }) {
  const releaseCount = summary.releases.length;

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {summary.latest ? (
        <CountsCard label="This release" caption={summary.latest.title} counts={summary.latest.counts} />
      ) : null}
      <CountsCard
        label="All time"
        caption={`Across ${releaseCount} ${releaseCount === 1 ? "release" : "releases"}.`}
        counts={summary.allTime}
      />
    </div>
  );
}

// Renders one line's inline markup — bold, italic, code, links — from the spans
// the lib parser produced. Emphasis takes the ink token so it reads as weight
// rather than colour; a code span gets the same treatment as an inline `<code>`
// elsewhere in the app.
function InlineText({ text }: { text: string }) {
  return (
    <>
      {parseInlineMarkdown(text).map((span, index) => {
        const body =
          span.style === "bold" ? (
            <strong className="font-semibold text-ink">{span.text}</strong>
          ) : span.style === "italic" ? (
            <em className="italic">{span.text}</em>
          ) : span.style === "code" ? (
            <code className="rounded bg-brass-soft px-1 py-0.5 font-mono text-[0.85em] text-brass-dark">
              {span.text}
            </code>
          ) : (
            span.text
          );

        if (span.href) {
          return (
            <a
              key={index}
              href={span.href}
              className="text-brass-dark underline underline-offset-2"
            >
              {body}
            </a>
          );
        }
        return <span key={index}>{body}</span>;
      })}
    </>
  );
}

// Block renderer for CHANGE_HISTORY.md: `#`–`####` headings, "-"/"*" bullet
// lists (with one level of indent), fenced code blocks, and paragraphs — plus
// this project's `[Added]` / `[Changed]` / `[Fixed]` item tags, which are lifted
// out of the text and shown as a badge. Inline markup inside each block is
// handled by `InlineText`.
//
// Still not a general markdown parser (no tables, no block quotes, no ordered
// lists), but it covers what the `build_project` skill writes and degrades to
// literal text rather than dropping anything it doesn't know.
/**
 * The Change history checklist, as the renderer needs it: which lines carry a checkbox,
 * each release's progress, and the ticks. Built by `ChangeHistoryTab` from the lib's
 * `buildChangeChecklist`; every map is keyed by 0-based line index.
 */
interface ChecklistRender {
  itemsByLine: ReadonlyMap<number, CheckableItem>;
  progressByLine: ReadonlyMap<number, ReleaseCheckProgress>;
  releaseKeysByLine: ReadonlyMap<number, string[]>;
  checked: ReadonlySet<string>;
  /** `## ` lines of releases left out entirely ("Unchecked only"). */
  hiddenReleaseLines: ReadonlySet<number>;
  onToggle: (keys: string[], checked: boolean) => void;
}

// A larger box below 1024px: it is the whole tap target on a phone.
function ItemCheckbox({ item, checklist }: { item: CheckableItem; checklist: ChecklistRender }) {
  return (
    <input
      type="checkbox"
      checked={checklist.checked.has(item.key)}
      onChange={(event) => checklist.onToggle([item.key], event.target.checked)}
      aria-label="Checked after deploy"
      title="Tick once you've seen this working"
      className="mt-1 h-4 w-4 shrink-0 cursor-pointer accent-brass max-lg:h-5 max-lg:w-5"
    />
  );
}

/** "3 / 5 checked" plus the release's Mark all / Clear button, beside its `## ` heading. */
function ReleaseCheckControls({
  progress,
  keys,
  onToggle,
}: {
  progress: ReleaseCheckProgress;
  keys: string[];
  onToggle: (keys: string[], checked: boolean) => void;
}) {
  const done = progress.checked === progress.total;
  return (
    <span className="flex items-center gap-2 font-sans">
      <span
        className={`rounded-full px-2 py-0.5 text-xs font-medium ${
          done ? "border border-emerald-400/40 text-emerald-400" : "border border-line text-muted"
        }`}
      >
        <span className="font-mono">
          {progress.checked} / {progress.total}
        </span>{" "}
        checked
      </span>
      <Button variant="secondary" size="sm" onClick={() => onToggle(keys, !done)}>
        {done ? "Clear checks" : "Mark all checked"}
      </Button>
    </span>
  );
}

function renderChangeHistory(markdown: string, checklist?: ChecklistRender): ReactNode[] {
  const blocks: ReactNode[] = [];
  let listItems: {
    kind: ChangeKind | null;
    text: string;
    nested: boolean;
    item?: CheckableItem;
  }[] = [];
  let fence: string[] | null = null;

  function flushList() {
    if (listItems.length === 0) return;
    blocks.push(
      <ul key={`list-${blocks.length}`} className="list-disc space-y-1 pl-5 text-sm text-ink">
        {listItems.map((entry, index) =>
          entry.item && checklist ? (
            // The checkbox stands in for the bullet, so the marker is dropped and
            // the row pulled back into the bullet's place.
            <li key={index} className="-ml-5 flex list-none items-start gap-2 max-lg:py-0.5">
              <ItemCheckbox item={entry.item} checklist={checklist} />
              <span className={checklist.checked.has(entry.item.key) ? "text-muted" : undefined}>
                {entry.kind ? (
                  <>
                    <KindBadge kind={entry.kind} />{" "}
                  </>
                ) : null}
                <InlineText text={entry.text} />
              </span>
            </li>
          ) : (
            <li key={index} className={entry.nested ? "ml-5 list-[circle]" : undefined}>
              {entry.kind ? (
                <>
                  <KindBadge kind={entry.kind} />{" "}
                </>
              ) : null}
              <InlineText text={entry.text} />
            </li>
          ),
        )}
      </ul>,
    );
    listItems = [];
  }

  function flushFence() {
    if (fence === null) return;
    blocks.push(
      <pre
        key={blocks.length}
        className="overflow-x-auto rounded-xl border border-line p-3 font-mono text-xs text-ink"
      >
        {fence.join("\n")}
      </pre>,
    );
    fence = null;
  }

  const allLines = markdown.split("\n");
  // True while inside a release the checklist has hidden ("Unchecked only").
  let skipping = false;

  for (let lineIndex = 0; lineIndex < allLines.length; lineIndex += 1) {
    const rawLine = allLines[lineIndex];
    const line = rawLine.trimEnd();
    const checkItem = checklist?.itemsByLine.get(lineIndex);

    if (checklist && line.startsWith("## ")) {
      skipping = checklist.hiddenReleaseLines.has(lineIndex);
      if (skipping) {
        flushList();
        flushFence();
      }
    }
    if (skipping) continue;

    // Inside a fence every line is literal until the closing marker, so this
    // has to come before any other block test.
    if (fence !== null) {
      if (line.trimStart().startsWith("```")) flushFence();
      else fence.push(rawLine);
      continue;
    }
    if (line.trimStart().startsWith("```")) {
      flushList();
      fence = [];
      continue;
    }

    const indented = /^\s+[-*] /.test(rawLine);

    if (line.startsWith("#### ")) {
      flushList();
      const { kind, text } = readChangeTag(line.slice(5));
      blocks.push(
        <h4
          key={blocks.length}
          className="mt-3 flex flex-wrap items-center gap-2 font-display text-sm font-semibold text-ink"
        >
          {kind ? <KindBadge kind={kind} /> : null}
          <InlineText text={text} />
        </h4>,
      );
    } else if (line.startsWith("### ")) {
      flushList();
      const { kind, text } = readChangeTag(line.slice(4));
      blocks.push(
        <h3
          key={blocks.length}
          className="mt-4 flex flex-wrap items-center gap-2 font-display text-base font-semibold text-ink"
        >
          {checkItem && checklist ? <ItemCheckbox item={checkItem} checklist={checklist} /> : null}
          {kind ? <KindBadge kind={kind} /> : null}
          <span
            className={checkItem && checklist?.checked.has(checkItem.key) ? "text-muted" : undefined}
          >
            <InlineText text={text} />
          </span>
        </h3>,
      );
    } else if (line.startsWith("## ")) {
      flushList();
      const progress = checklist?.progressByLine.get(lineIndex);
      blocks.push(
        <h2
          key={blocks.length}
          className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line pt-4 font-display text-lg font-semibold text-ink first:mt-0 first:border-t-0 first:pt-0"
        >
          <span>
            <InlineText text={line.slice(3)} />
          </span>
          {checklist && progress && progress.total > 0 ? (
            <ReleaseCheckControls
              progress={progress}
              keys={checklist.releaseKeysByLine.get(lineIndex) ?? []}
              onToggle={checklist.onToggle}
            />
          ) : null}
        </h2>,
      );
    } else if (line.startsWith("# ")) {
      flushList();
      blocks.push(
        <h1 key={blocks.length} className="font-display text-2xl font-semibold text-ink">
          <InlineText text={line.slice(2)} />
        </h1>,
      );
    } else if (line.startsWith("- ") || line.startsWith("* ")) {
      listItems.push({ ...readChangeTag(line.slice(2)), nested: false, item: checkItem });
    } else if (indented) {
      const trimmed = line.trimStart();
      listItems.push({ ...readChangeTag(trimmed.slice(2)), nested: true });
    } else if (line.trim() === "") {
      flushList();
    } else {
      flushList();
      blocks.push(
        <p key={blocks.length} className="text-sm text-ink">
          <InlineText text={line} />
        </p>,
      );
    }
  }
  flushList();
  flushFence();

  return blocks;
}

function ChangeHistoryTab({
  markdown,
  summary,
  checkedKeys,
}: {
  markdown: string | null;
  summary: ChangeHistorySummary | null;
  /** Ticked items (sys_change_checks), read by the page on load. */
  checkedKeys: string[];
}) {
  const [groupByModule, setGroupByModule] = useState(false);
  const [checked, setChecked] = useState<ReadonlySet<string>>(() => new Set(checkedKeys));
  // On by default: once the old releases are marked, opening the tab after a deploy
  // shows just what's new. Before anything is ticked it hides nothing.
  const [uncheckedOnly, setUncheckedOnly] = useState(true);
  const [saveError, setSaveError] = useState<string | null>(null);
  const checklist = useMemo(() => (markdown ? buildChangeChecklist(markdown) : null), [markdown]);

  /**
   * Tick or untick at once, then save. On failure each key goes back to what it was
   * before this click, so a failed "Mark all" doesn't also untick items that were
   * already ticked.
   */
  function toggle(keys: string[], value: boolean) {
    const before = new Set(keys.filter((key) => checked.has(key)));
    const apply = (decide: (key: string) => boolean) =>
      setChecked((current) => {
        const next = new Set(current);
        for (const key of keys) {
          if (decide(key)) next.add(key);
          else next.delete(key);
        }
        return next;
      });

    apply(() => value);
    setSaveError(null);
    setChangeChecksAction({ keys, checked: value })
      .then((result) => {
        if (result.ok) return;
        apply((key) => before.has(key));
        setSaveError(result.error ?? "Failed to save the checklist.");
      })
      .catch(() => {
        apply((key) => before.has(key));
        setSaveError("Failed to save the checklist.");
      });
  }

  if (!markdown) {
    return (
      <div className="rounded-xl border border-dashed border-line p-8 text-center">
        <p className="font-display text-lg text-ink">No change history yet</p>
        <p className="mt-1 text-sm text-muted">
          Run the <code className="font-mono">build_project</code> skill to create{" "}
          <code className="font-mono">CHANGE_HISTORY.md</code>.
        </p>
      </div>
    );
  }

  const progress = checklist ? checklistProgress(checklist, checked) : [];
  // A release is hidden only once it has items and all are ticked; a release with
  // nothing to tick (doc housekeeping only) stays, so nothing vanishes unexplained.
  const completeReleaseLines = new Set(
    progress.filter((release) => release.total > 0 && release.checked === release.total).map((release) => release.line),
  );
  const totalItems = checklist?.items.length ?? 0;
  const checkedItems = checklist?.items.filter((item) => checked.has(item.key)).length ?? 0;

  const render: ChecklistRender | undefined = checklist
    ? {
        itemsByLine: new Map(checklist.items.map((item) => [item.line, item])),
        progressByLine: new Map(progress.map((release) => [release.line, release])),
        releaseKeysByLine: new Map(checklist.releases.map((release) => [release.line, release.itemKeys])),
        checked,
        hiddenReleaseLines: uncheckedOnly ? completeReleaseLines : new Set<number>(),
        onToggle: toggle,
      }
    : undefined;

  // The checklist is drawn on the By Date view only: By Module regroups `###` sections
  // and drops the release headings an item is keyed by.
  const groupedContent = groupByModule
    ? renderChangeHistoryByModule(markdown)
    : renderChangeHistory(markdown, render);

  return (
    <div className="space-y-2">
      {summary ? (
        <div className="mb-8">
          <ChangeHistoryTotals summary={summary} />
        </div>
      ) : null}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setGroupByModule(!groupByModule)}
          title="Click to see change history by module"
        >
          {groupByModule ? "By Date" : "By Module"}
        </Button>
        {groupByModule ? null : (
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setUncheckedOnly(!uncheckedOnly)}
              title="Hide releases whose items are all checked"
            >
              {uncheckedOnly ? "Show all releases" : "Unchecked only"}
            </Button>
            <span className="text-sm text-muted">
              <span className="font-mono">
                {checkedItems} / {totalItems}
              </span>{" "}
              items checked
              {uncheckedOnly && completeReleaseLines.size > 0
                ? ` · ${completeReleaseLines.size} fully checked ${completeReleaseLines.size === 1 ? "release" : "releases"} hidden`
                : ""}
            </span>
          </>
        )}
      </div>
      {saveError ? (
        <p role="alert" className="text-sm text-rose-400">
          {saveError}
        </p>
      ) : null}
      {groupedContent}
    </div>
  );
}

// The Features tab. `MyHomeBase_feature.md` is a catalogue of what the app does,
// organised by module, as against the change log's dated record of what moved.
// It reuses `renderChangeHistory` rather than growing a second markdown renderer:
// that function is a general block renderer, and the kind badges it can draw simply
// never fire here because this document carries no `[Added]`-style tags.
function FeaturesTab({ markdown }: { markdown: string | null }) {
  if (!markdown) {
    return (
      <div className="rounded-xl border border-dashed border-line p-8 text-center">
        <p className="font-display text-lg text-ink">No feature list yet</p>
        <p className="mt-1 text-sm text-muted">
          Add <code className="font-mono">MyHomeBase_feature.md</code> to the project root.
        </p>
      </div>
    );
  }

  return <div className="space-y-2">{renderChangeHistory(markdown)}</div>;
}

// The Code tab. One card today — the component registry — but the tab is named
// for the subject rather than the card, so the next thing worth knowing about the
// codebase has somewhere to go without renaming a tab an admin has learned.
function CodeTab({
  components,
  isAvailable,
}: {
  components: ComponentEntry[];
  isAvailable: boolean;
}) {
  return (
    <div className="mt-4">
      <CollapsibleCard title="Components" defaultOpen>
        <ComponentsCardBody components={components} isAvailable={isAvailable} />
      </CollapsibleCard>
    </div>
  );
}

/**
 * The registered reusable components, name and purpose.
 *
 * A plain list rather than a `DataGrid`: the purposes are full sentences, several
 * of them long, and a grid cell at the width these tabs get would truncate the
 * answer to the only question the card exists to answer. There is nothing here to
 * sort by and nothing to export that `components.md` doesn't already hold.
 *
 * Narrow: a single-column stack already, so it needs no compact treatment — the
 * name wraps above the purpose and the source path sits under both.
 */
function ComponentsCardBody({
  components,
  isAvailable,
}: {
  components: ComponentEntry[];
  isAvailable: boolean;
}) {
  if (!isAvailable) {
    return (
      <div className="rounded-xl border border-dashed border-line p-8 text-center">
        <p className="font-display text-lg text-ink">No component registry</p>
        <p className="mt-1 text-sm text-muted">
          Add <code className="font-mono">components.md</code> to the project root.
        </p>
      </div>
    );
  }

  if (components.length === 0) {
    // Read the file, found no table. Said as its own state rather than folded
    // into the one above: the fix is different, and "the file is missing" would
    // send someone looking for a file that is sitting right there.
    return (
      <div className="rounded-xl border border-dashed border-line p-8 text-center">
        <p className="font-display text-lg text-ink">No components listed</p>
        <p className="mt-1 text-sm text-muted">
          <code className="font-mono">components.md</code> has no{" "}
          <code className="font-mono">## Index</code> table to read.
        </p>
      </div>
    );
  }

  const clientCount = components.filter((entry) => entry.isClient).length;

  return (
    <div className="flex flex-col gap-4">
      {/*
        The scope, stated plainly. This is the registered *reusable* set, not
        every React component in the app — page-local one-offs are deliberately
        unregistered (`components.md` → "One-offs stay local"), so they are absent
        by design. Saying so costs two lines and stops the card implying a
        completeness it does not have.
      */}
      <p className="text-sm text-muted">
        The {components.length} reusable components registered in{" "}
        <code className="font-mono">components.md</code>, which is the source of this
        list. {clientCount} are client components. Page-local one-off UI is not
        registered and so is not listed here.
      </p>

      <ul className="flex flex-col gap-px">
        {components.map((entry) => (
          <li
            key={entry.sourcePath + entry.name}
            className="border-b border-line py-2 last:border-b-0"
          >
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <span className="font-mono text-sm text-ink">{entry.name}</span>
              {/* The one fact about a component that changes how you may use it,
                  so it earns a mark rather than a column of "no". Only drawn for
                  a client component — a badge on all 96 rows would be wallpaper. */}
              {entry.isClient && (
                <span
                  title="A client component — it runs in the browser and may use state, effects and event handlers."
                  className="rounded bg-brass-soft px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-brass-dark"
                >
                  Client
                </span>
              )}
            </div>
            <p className="mt-0.5 text-sm text-muted">{entry.purpose}</p>
            <p className="mt-0.5 font-mono text-xs text-muted opacity-70">{entry.sourcePath}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

function inferModuleFromContent(h3Title: string, followingContent: string): string {
  // Pattern 1: "Module Name: Feature" format
  const colonIndex = h3Title.indexOf(":");
  if (colonIndex > 0) {
    const potentialModule = h3Title.slice(0, colonIndex).trim();
    if (potentialModule && potentialModule.length < 50 && !/^(also|known issues)/i.test(potentialModule)) {
      return potentialModule;
    }
  }

  // Pattern 2: Look for explicit module references in content
  const moduleKeywords: Record<string, string[]> = {
    "Journal": ["journal", "journal →"],
    "Home": ["home screen", "home card"],
    "Admin": ["administration", "admin →", "administration →"],
    "Music": ["music player", "album cover"],
    "Photos": ["photos", "photo"],
    "Household": ["household"],
    "Notes": ["notes"],
    "Todo": ["todo"],
  };

  const contentLower = followingContent.toLowerCase();
  for (const [module, keywords] of Object.entries(moduleKeywords)) {
    for (const keyword of keywords) {
      if (contentLower.includes(keyword)) {
        return module;
      }
    }
  }

  return "General";
}

function renderChangeHistoryByModule(markdown: string): ReactNode[] {
  const lines = markdown.split("\n");
  const releases: Array<{
    date: string;
    sections: Map<string, { items: string[] }>;
  }> = [];

  let currentReleaseDate: string = "";
  let currentReleaseIndex: number = -1;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trimEnd();

    // New release (h2)
    if (line.startsWith("## ")) {
      const dateMatch = line.match(/^## ([^ ]+ [^ ]+)/);
      if (dateMatch) {
        currentReleaseDate = dateMatch[1];
        currentReleaseIndex = releases.findIndex((r) => r.date === currentReleaseDate);
        if (currentReleaseIndex === -1) {
          releases.push({
            date: currentReleaseDate,
            sections: new Map(),
          });
          currentReleaseIndex = releases.length - 1;
        }
      }
    }

    // Feature section (h3)
    if (line.startsWith("### ") && currentReleaseIndex >= 0) {
      const body = line.slice(4).trim();

      // Gather following content until next h3 or h2
      const contentLines: string[] = [];
      for (let j = i + 1; j < lines.length; j++) {
        if (lines[j].startsWith("## ") || lines[j].startsWith("### ")) break;
        contentLines.push(lines[j]);
      }
      const followingContent = contentLines.join(" ");

      // `moduleName`, not `module`: a local binding called `module` shadows the
      // CommonJS global of that name, which Next flags because a file that is
      // transpiled to CJS then assigns to the real module object.
      const moduleName = inferModuleFromContent(body, followingContent);

      if (!releases[currentReleaseIndex].sections.has(moduleName)) {
        releases[currentReleaseIndex].sections.set(moduleName, { items: [] });
      }

      // Store the h3 and its content
      releases[currentReleaseIndex].sections.get(moduleName)!.items.push(line, ...contentLines);
    }
  }

  // Render: for each module (sorted), show releases in reverse chronological order
  const allModules = new Set<string>();
  releases.forEach((r) => r.sections.forEach((_, module) => allModules.add(module)));

  const sortedModules = Array.from(allModules).sort();
  const blocks: ReactNode[] = [];

  for (const moduleName of sortedModules) {
    // Collect this module's entries across all releases, newest first
    const moduleReleases = releases
      .map((release, index) => ({
        release,
        index,
        items: release.sections.get(moduleName)?.items,
      }))
      .filter((r) => r.items)
      .reverse(); // Newest releases first

    if (moduleReleases.length === 0) continue;

    blocks.push(
      <div key={moduleName} className="mt-8 border-t border-line pt-6 first:mt-0 first:border-t-0 first:pt-0">
        <h2 className="font-display text-xl font-semibold text-ink">{moduleName}</h2>
        <div className="mt-4 space-y-4">
          {moduleReleases.map((item) => (
            <div key={`${item.release.date}-${moduleName}`} className="rounded-lg border border-line bg-paper-raised p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-muted">{item.release.date}</p>
              <div className="mt-2">
                {renderChangeHistory((item.items as string[]).join("\n"))}
              </div>
            </div>
          ))}
        </div>
      </div>,
    );
  }

  return blocks.length > 0
    ? blocks
    : [
        <p key="empty" className="text-sm text-muted">
          No modules found in change history.
        </p>,
      ];
}

export function AboutView({
  appName,
  appVersion,
  buildId,
  stats,
  ramMeter,
  processMeters,
  backupText,
  databaseRows,
  envFilePath,
  envRows,
  deployments,
  changeHistoryMarkdown,
  changeHistorySummary,
  changeCheckedKeys,
  featureListMarkdown,
  components,
  componentsAvailable,
}: {
  appName: string;
  appVersion: string;
  /** The deployed build's id, or null under `next dev` where there is none. */
  buildId: string | null;
  stats: StatItem[];
  ramMeter: MeterItem;
  processMeters: MeterItem[];
  backupText: string;
  databaseRows: DatabaseRow[];
  envFilePath: string;
  envRows: EnvRow[];
  deployments: DeploymentRow[];
  changeHistoryMarkdown: string | null;
  changeHistorySummary: ChangeHistorySummary | null;
  /** Ticked Change history items, from sys_change_checks. */
  changeCheckedKeys: string[];
  /** `MyHomeBase_feature.md`, or null when the checkout has no such file. */
  featureListMarkdown: string | null;
  /** The registered reusable components, from `components.md`'s Index table. */
  components: ComponentEntry[];
  /** False when `components.md` could not be read — a different empty state. */
  componentsAvailable: boolean;
}) {
  // The deployment pending deletion, or null when the confirm isn't up. Held here rather
  // than as a boolean plus an id so the dialog can name what it is about to remove — and so
  // there is no state in which it is open with nothing to delete.
  const [pendingDelete, setPendingDelete] = useState<DeploymentRow | null>(null);
  /** The deployment whose build log is on screen, or null when none is. */
  const [viewingLog, setViewingLog] = useState<DeploymentRow | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  /**
   * The ticked rows pending a batch delete, with the grid's own `clearSelection` so the
   * checkboxes empty once the rows are gone. Null when the confirm isn't up — the same
   * shape as `pendingDelete`, for the same reason: no state where the dialog is open with
   * nothing to delete.
   */
  const [pendingBatch, setPendingBatch] = useState<{
    rows: DeploymentRow[];
    clearSelection: () => void;
  } | null>(null);
  /** True while the "keep the newest five" confirm is up. */
  const [isPruning, setIsPruning] = useState(false);

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setIsDeleting(true);
    setDeleteError(null);
    const result = await deleteDeploymentAction(pendingDelete.id);
    setIsDeleting(false);
    if (!result.ok) {
      // Kept open on failure: closing would leave the row on screen with no explanation.
      setDeleteError(result.error ?? "Failed to delete the deployment record.");
      return;
    }
    // The action revalidates this route, so the grid re-renders without the row on its own.
    setPendingDelete(null);
  };

  const confirmBatchDelete = async () => {
    if (!pendingBatch) return;
    setIsDeleting(true);
    setDeleteError(null);
    const result = await deleteDeploymentsAction(pendingBatch.rows.map((row) => row.id));
    setIsDeleting(false);
    if (!result.ok) {
      setDeleteError(result.error ?? "Failed to delete the deployment records.");
      return;
    }
    // Clearing the selection matters here in a way it doesn't for a single delete: the
    // ticked ids are held by the grid, and leaving them set would carry a selection of
    // rows that no longer exist into the re-render.
    pendingBatch.clearSelection();
    setPendingBatch(null);
  };

  const confirmPrune = async () => {
    setIsDeleting(true);
    setDeleteError(null);
    const result = await pruneDeploymentsAction();
    setIsDeleting(false);
    if (!result.ok) {
      setDeleteError(result.error ?? "Failed to clear the deployment history.");
      return;
    }
    setIsPruning(false);
  };

  /** How many rows the prune would remove — what the confirm dialog promises. */
  const prunableCount = Math.max(deployments.length - DEPLOYMENTS_KEEP_COUNT, 0);

  const deploymentColumns: DataGridColumn<DeploymentRow>[] = [
    {
      key: "deployed",
      header: "Deployed",
      value: (row) => row.deployedAt,
      render: (row) => (
        <span className="flex flex-wrap items-center gap-2">
          {row.deployedText}
          {/* The one row worth marking: the build this server is actually running. */}
          {row.isCurrent ? (
            <span className="shrink-0 rounded-full bg-brass-soft px-2 py-0.5 text-[0.65rem] font-medium uppercase tracking-wide text-brass-dark">
              live
            </span>
          ) : null}
        </span>
      ),
    },
    {
      key: "buildId",
      header: "Build",
      value: (row) => row.buildId ?? "",
      render: (row) =>
        row.buildId === null ? (
          <span className="text-muted">—</span>
        ) : (
          <span className="break-all font-mono text-xs">{row.buildId}</span>
        ),
    },
    {
      key: "appVersion",
      header: "Version",
      value: (row) => row.appVersion ?? "",
      render: (row) => row.appVersion ?? <span className="text-muted">—</span>,
    },
    {
      key: "built",
      header: "Built",
      value: (row) => row.builtAt ?? "",
      render: (row) => row.builtText ?? <span className="text-muted">—</span>,
    },
    {
      key: "builtOnHost",
      header: "Built on",
      value: (row) => row.builtOnHost ?? "",
      render: (row) => row.builtOnHost ?? <span className="text-muted">—</span>,
    },
    {
      key: "packageSize",
      header: "Package",
      // Sorts on bytes, not on the formatted text — "9.9 MB" must not sort above "41.0 MB".
      value: (row) => row.packageSizeBytes ?? 0,
      render: (row) => row.packageSizeText ?? <span className="text-muted">—</span>,
    },
    {
      key: "nodeAbi",
      header: "Node ABI",
      value: (row) => row.nodeAbi ?? 0,
      render: (row) => row.nodeAbi ?? <span className="text-muted">—</span>,
    },
    {
      key: "migrated",
      header: "Migrated",
      value: (row) => (row.migrated ? "yes" : "no"),
      render: (row) =>
        row.migrated ? (
          <span className="rounded-full border border-emerald-400/40 px-2 py-0.5 text-[0.65rem] font-medium uppercase tracking-wide text-emerald-400">
            yes
          </span>
        ) : (
          <span className="text-muted">no</span>
        ),
    },
    {
      key: "buildOutput",
      header: "Build log",
      // No `value`: a few KB of console output is not a sortable, searchable or CSV-able
      // cell, and it would wreck the row height inline — hence a button that opens it in a
      // dialog. Its own dialog rather than DataGrid's record view: `setRecordIndex` is
      // private to that component, so a cell cannot reach it, and "open the record" as a
      // hint pointed at an unlabelled icon three columns to the left.
      render: (row) =>
        row.buildOutput === null ? (
          <span className="text-muted">—</span>
        ) : (
          <Button size="sm" variant="secondary" onClick={() => setViewingLog(row)}>
            View ({row.buildOutput.split("\n").length} lines)
          </Button>
        ),
    },
    {
      key: "actions",
      header: "Actions",
      // Row actions don't belong in a read-out of the record.
      excludeFromRecordView: true,
      render: (row) => (
        <Button size="sm" variant="danger" onClick={() => setPendingDelete(row)}>
          Delete
        </Button>
      ),
    },
  ];

  const databaseColumns: DataGridColumn<DatabaseRow>[] = [
    { key: "label", header: "File", value: (file) => file.label, render: (file) => file.label },
    {
      key: "path",
      header: "Path",
      value: (file) => file.path,
      render: (file) => <span className="font-mono text-xs">{file.path}</span>,
    },
    { key: "size", header: "Size", value: (file) => file.sizeBytes, render: (file) => file.sizeText },
    { key: "modified", header: "Modified", value: (file) => file.modifiedAt, render: (file) => file.modifiedText },
  ];

  const envColumns: DataGridColumn<EnvRow>[] = [
    {
      key: "key",
      header: "Key",
      value: (variable) => variable.key,
      render: (variable) => <span className="font-mono text-xs">{variable.key}</span>,
    },
    {
      key: "value",
      header: "Value",
      value: (variable) => variable.value,
      render: (variable) => <span className="break-all font-mono text-xs">{variable.value || "—"}</span>,
    },
  ];

  const tabs: TabItem[] = [
    {
      key: "application",
      label: "Application",
      content: (
        <>
          <CustomizableCard title="Application & System Info" defaultOpen>
            <p className="font-display text-lg text-ink">{appName}</p>
            <p className="mt-1 text-sm text-muted">Version {appVersion}</p>

            {/* The build id, and the button that makes this device match it.
                Together they answer the question that prompted the feature:
                "is my phone actually on the version I just deployed?" — compare
                this string against the one your desktop shows. */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line p-4">
              <div className="min-w-0">
                <p className="text-xs font-medium uppercase tracking-wide text-muted">Build</p>
                <p className="mt-1 break-all font-mono text-sm text-ink">
                  {buildId ?? "dev (no build id)"}
                </p>
                <p className="mt-1 text-xs text-muted">
                  Installed to a home screen, the app is suspended rather than closed, so it can
                  keep running an older build after a deploy. This reloads it from the server.
                </p>
              </div>
              <Button variant="secondary" size="sm" onClick={() => void clearCachesAndReload()}>
                Clear cache &amp; relaunch
              </Button>
            </div>

            <p className="mt-4 text-sm text-muted">
              Live details about the server process this instance is running on.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
              {stats.map((stat) => (
                <StatTile key={stat.label} label={stat.label} value={stat.value} />
              ))}
            </div>

            {/* The three memory meters share one row: system RAM, then the two
                process figures. An explicit 3-column grid rather than `card-grid`
                — auto-fit would wrap the third meter onto its own line at this
                card's width. `max-lg:grid-cols-1` stacks them on a phone. */}
            <div className="mt-4 grid grid-cols-3 gap-4 max-lg:grid-cols-1">
              {[ramMeter, ...processMeters].map((meter) => (
                <UsageMeter
                  key={meter.label}
                  label={meter.label}
                  used={meter.usedBytes}
                  total={meter.totalBytes}
                  caption={meter.caption}
                  formatValue={formatBytes}
                />
              ))}
            </div>
          </CustomizableCard>

          <div className="mt-10">
            <h2 className="font-display text-xl text-ink">Database Files</h2>
            <p className="mt-1 text-sm text-muted">{backupText}</p>
            <div className="mt-4">
              <DataGrid
                columns={databaseColumns}
                rows={databaseRows}
                getRowKey={(file) => file.path}
                emptyMessage="No database files found."
                exportFileName="database-files"
              />
            </div>
          </div>

          <div className="mt-10">
            <h2 className="font-display text-xl text-ink">Environment Variables</h2>
            <p className="mt-1 text-sm text-muted">
              <span className="font-mono text-xs">{envFilePath}</span> — shown in full, including
              secrets. This page is admin-only; treat it accordingly.
            </p>
            <div className="mt-4">
              <DataGrid
                columns={envColumns}
                rows={envRows}
                getRowKey={(variable) => variable.key}
                emptyMessage="No .env file found at this path."
                exportFileName="env-variables"
              />
            </div>
          </div>
        </>
      ),
    },
    {
      key: "change-history",
      label: "Change History",
      content: (
        <ChangeHistoryTab
          markdown={changeHistoryMarkdown}
          summary={changeHistorySummary}
          checkedKeys={changeCheckedKeys}
        />
      ),
    },
    {
      key: "features",
      label: "Features",
      content: <FeaturesTab markdown={featureListMarkdown} />,
    },
    {
      key: "code",
      label: "Code",
      content: <CodeTab components={components} isAvailable={componentsAvailable} />,
    },
    {
      key: "deployments",
      label: "Deployments",
      content: (
        <div className="mt-4">
          <p className="text-sm text-muted">
            One row per deployment that went live, newest first, with the build log the
            package carried. Open a row&apos;s record to read its full build output.
          </p>
          <p className="mt-1 text-sm text-muted">
            Recorded on the server as a new build starts, so a restart after a crash
            doesn&apos;t appear here — only an actual publish does.
          </p>

          {/* Housekeeping sits above the grid rather than in the selection bar: it acts on
              the whole history, not on what is ticked. `flex-wrap` is the whole phone
              story — the button drops below the caption instead of squeezing it. */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted">
              {prunableCount === 0
                ? `Fewer than ${DEPLOYMENTS_KEEP_COUNT + 1} records — nothing to clear.`
                : `${prunableCount} record${prunableCount === 1 ? "" : "s"} older than the newest ${DEPLOYMENTS_KEEP_COUNT}.`}
            </p>
            <Button
              size="sm"
              variant="danger"
              disabled={prunableCount === 0}
              onClick={() => {
                setDeleteError(null);
                setIsPruning(true);
              }}
            >
              Keep newest {DEPLOYMENTS_KEEP_COUNT}
            </Button>
          </div>

          <div className="mt-4">
            <DataGrid
              columns={deploymentColumns}
              rows={deployments}
              getRowKey={(row) => row.id}
              emptyMessage="No deployments recorded yet. The first one appears after the next publish."
              exportFileName="deployments"
              recordViewTitle={(row) => `Deployment ${row.deployedText}`}
              storageKey="about-deployments"
              enableSelection
              renderSelectionActions={(selectedRows, clearSelection) => (
                <Button
                  size="sm"
                  variant="danger"
                  disabled={isDeleting}
                  onClick={() => {
                    setDeleteError(null);
                    setPendingBatch({ rows: selectedRows, clearSelection });
                  }}
                >
                  Delete checked
                </Button>
              )}
            />
          </div>
        </div>
      ),
    },
  ];

  return (
    <div className={PAGE_CONTAINER}>
      <p className="font-mono text-xs font-medium uppercase tracking-widest text-brass-dark">
        Administration
      </p>
      <h1 className="mt-2 font-display text-3xl font-semibold text-ink">About</h1>

      <Tabs items={tabs} className="mt-8" />

      {/* The build log, in a bordered mono block on `bg-paper` — long lines stay legible and the surface stays quiet. `size="lg"` because a build log is
          wide; it still wraps rather than scrolling sideways on a phone. */}
      {viewingLog ? (
        <Modal
          title="Build log"
          description={`Deployed ${viewingLog.deployedText}${
            viewingLog.buildId ? ` — build ${viewingLog.buildId}` : ""
          }.`}
          size="lg"
          onClose={() => setViewingLog(null)}
          footer={
            <Button variant="secondary" onClick={() => setViewingLog(null)}>
              Close
            </Button>
          }
        >
          <pre className="max-h-[60vh] overflow-auto rounded-md border border-line bg-paper p-3 font-mono text-[11px] leading-5 whitespace-pre-wrap text-ink">
            {viewingLog.buildOutput}
          </pre>
        </Modal>
      ) : null}

      {/* Guarded because the history is append-only: nothing recreates a deleted row short
          of another deployment, so an accidental tap on a phone is unrecoverable. */}
      {pendingDelete ? (
        <Modal
          title="Delete this deployment record?"
          description={`Deployed ${pendingDelete.deployedText}${
            pendingDelete.buildId ? ` — build ${pendingDelete.buildId}` : ""
          }. This removes the record and its build log. It cannot be undone.`}
          onClose={() => {
            setPendingDelete(null);
            setDeleteError(null);
          }}
          isBusy={isDeleting}
          footer={
            <>
              <Button
                variant="secondary"
                onClick={() => {
                  setPendingDelete(null);
                  setDeleteError(null);
                }}
                disabled={isDeleting}
              >
                Cancel
              </Button>
              <Button variant="danger" onClick={() => void confirmDelete()} disabled={isDeleting}>
                {isDeleting ? "Deleting…" : "Delete"}
              </Button>
            </>
          }
        >
          {deleteError ? (
            <p className="text-sm text-red-400">{deleteError}</p>
          ) : (
            <p className="text-sm text-muted">
              The deployment itself is unaffected — this only forgets that it happened.
            </p>
          )}
        </Modal>
      ) : null}

      {/* Guarded for the same reason the single delete is, and more so: a mis-ticked box
          in a batch is not obvious until the rows are gone. The dialog names the count so
          the number is checkable before it is acted on. */}
      {pendingBatch ? (
        <Modal
          title={`Delete ${pendingBatch.rows.length} deployment record${
            pendingBatch.rows.length === 1 ? "" : "s"
          }?`}
          description="This removes the records and their build logs. It cannot be undone."
          onClose={() => {
            setPendingBatch(null);
            setDeleteError(null);
          }}
          isBusy={isDeleting}
          footer={
            <>
              <Button
                variant="secondary"
                onClick={() => {
                  setPendingBatch(null);
                  setDeleteError(null);
                }}
                disabled={isDeleting}
              >
                Cancel
              </Button>
              <Button variant="danger" onClick={() => void confirmBatchDelete()} disabled={isDeleting}>
                {isDeleting ? "Deleting…" : "Delete"}
              </Button>
            </>
          }
        >
          {deleteError ? (
            <p className="text-sm text-red-400">{deleteError}</p>
          ) : (
            <ul className="max-h-60 space-y-1 overflow-auto text-sm text-muted">
              {/* The rows themselves, not just a count: "6 records" is not enough to
                  catch the case where the live build got ticked by accident. */}
              {pendingBatch.rows.map((row) => (
                <li key={row.id}>
                  {row.deployedText}
                  {row.buildId ? <span className="font-mono text-xs"> — {row.buildId}</span> : null}
                  {row.isCurrent ? <span className="text-brass-dark"> (live)</span> : null}
                </li>
              ))}
            </ul>
          )}
        </Modal>
      ) : null}

      {isPruning ? (
        <Modal
          title={`Delete ${prunableCount} older deployment record${prunableCount === 1 ? "" : "s"}?`}
          description={`The newest ${DEPLOYMENTS_KEEP_COUNT} are kept, including the build this server is running. It cannot be undone.`}
          onClose={() => {
            setIsPruning(false);
            setDeleteError(null);
          }}
          isBusy={isDeleting}
          footer={
            <>
              <Button
                variant="secondary"
                onClick={() => {
                  setIsPruning(false);
                  setDeleteError(null);
                }}
                disabled={isDeleting}
              >
                Cancel
              </Button>
              <Button variant="danger" onClick={() => void confirmPrune()} disabled={isDeleting}>
                {isDeleting ? "Deleting…" : `Keep newest ${DEPLOYMENTS_KEEP_COUNT}`}
              </Button>
            </>
          }
        >
          {deleteError ? (
            <p className="text-sm text-red-400">{deleteError}</p>
          ) : (
            <p className="text-sm text-muted">
              The deployments themselves are unaffected — this only forgets that they
              happened.
            </p>
          )}
        </Modal>
      ) : null}
    </div>
  );
}
