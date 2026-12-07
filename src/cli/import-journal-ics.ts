import { readFileSync } from "node:fs";
import {
  applyIcsReviewDecision,
  buildIcsImportReview,
  emptyIcsFilter,
  fetchCalendarFeed,
  getIcsImportMark,
  importIcsEvents,
  planIcsImport,
  readIcsFile,
  recordIcsImportMark,
  suggestIcsFromDate,
} from "@/lib/journal";
import { deps } from "@/lib/wiring";
import { parseFlags } from "./parse-flags";

// Thin adapter: read an .ics file, apply the same filter and presets the web
// wizard offers, then either print the plan (--dry-run) or import.
//
// Every decision lives in @/lib/journal (ics-parse.ts, ics-import.ts), so this
// command and the Calendar Import screen cannot disagree about what a file means.
export async function importJournalIcsCommand(args: string[]): Promise<void> {
  const flags = parseFlags(args);
  const filePath = flags.file;
  // Google's secret iCal address, in place of --file. Used for one fetch and not
  // stored -- but it lands in shell history, so prefer --file on a shared machine.
  const feedUrl = flags.url;

  if (!filePath === !feedUrl) {
    console.error(
      "Usage: import-journal-ics (--file <path.ics> | --url <secret iCal address>) "
        + "[--from YYYY-MM-DD] [--to YYYY-MM-DD] "
        + "[--contains <text>] [--excludes <text>] [--no-all-day] [--require-title] "
        + "[--categories <a,b>] [--tags <a,b>] [--place <name>] [--note <text>] "
        + "[--replace] [--review] [--skip-dates <YYYY-MM-DD,...>] [--since-last] [--dry-run]",
    );
    process.exitCode = 1;
    return;
  }

  function splitNames(value: string | undefined): string[] {
    // parseFlags gives every present flag a string ("" for a bare flag), so a
    // missing one is undefined and a valueless one is empty — both mean "none".
    return (value ?? "")
      .split(",")
      .map((part) => part.trim())
      .filter((part) => part !== "");
  }

  try {
    // Either way the same .ics text reaches readIcsFile, as on the web screen.
    const fileText = feedUrl
      ? await fetchCalendarFeed(deps.calendarFeedClient, feedUrl)
      : readFileSync(filePath as string, "utf8");

    // --since-last starts where the web screen does: a week before the latest
    // event any import recorded (sys_app_state, 0200). An explicit --from wins.
    const lastImportedEventDate = getIcsImportMark(deps.appStateRepo);
    const sinceLastFrom = "since-last" in flags ? suggestIcsFromDate(lastImportedEventDate) : "";
    if ("since-last" in flags && flags.from === undefined) {
      console.log(
        lastImportedEventDate
          ? `Last imported event: ${lastImportedEventDate}; reading from ${sinceLastFrom}.`
          : "No import recorded yet; reading the whole file.",
      );
    }

    const filter = {
      ...emptyIcsFilter(),
      fromDate: flags.from ?? sinceLastFrom,
      toDate: flags.to ?? "",
      summaryContains: flags.contains ?? "",
      summaryExcludes: flags.excludes ?? "",
      requireSummary: "require-title" in flags,
      includeAllDay: !("no-all-day" in flags),
    };

    // Defaults to the Log category, matching the web wizard — an imported event
    // is a logged activity unless the caller says otherwise. `--categories ""`
    // is how you opt out.
    const presets = {
      categories: flags.categories === undefined ? ["Log"] : splitNames(flags.categories),
      tags: splitNames(flags.tags),
      placeName: flags.place ?? "",
      notePrefix: flags.note ?? "",
      // Matches the web screen's ticked-by-default checkbox: a matched event
      // keeps the reader's own fields unless --replace says otherwise. See 0089.
      preserveLocalEdits: !("replace" in flags),
    };

    const { events, totalCount, skippedCount, calendarName } = readIcsFile(fileText, filter);

    console.log(
      `${totalCount} event${totalCount === 1 ? "" : "s"} in the file` +
        (calendarName !== "" ? ` (calendar "${calendarName}")` : "") +
        `, ${events.length} matching the filter` +
        (skippedCount > 0 ? `, ${skippedCount} unreadable and skipped` : "") +
        ".",
    );

    const recurring = events.filter((event) => event.isRecurring).length;
    if (recurring > 0) {
      console.log(
        `  Note: ${recurring} repeating event${recurring === 1 ? "" : "s"} — ` +
          "the first occurrence only is imported.",
      );
    }

    if (events.length === 0) return;

    // --review answers the same question the web screen's
    // `reviewBeforeCalendarImport` preference asks: what does the journal already
    // hold on the dates this import would write into? Prints and writes nothing,
    // so it composes with --dry-run.
    if ("review" in flags) {
      const review = buildIcsImportReview(deps.journalRepo, events);
      console.log(
        `${review.groups.length} of ${review.totalDateCount} date` +
          `${review.totalDateCount === 1 ? "" : "s"} already ` +
          `${review.groups.length === 1 ? "has an entry" : "have entries"}` +
          (review.unaffectedEventCount > 0
            ? `, ${review.unaffectedEventCount} event` +
              `${review.unaffectedEventCount === 1 ? "" : "s"} on untouched dates`
            : "") +
          ".",
      );
      // Both halves of the comparison, each under its own label -- the terminal
      // has no columns to put them in, so the label is the only thing saying
      // which side a line belongs to.
      for (const group of review.groups) {
        console.log(
          `  ${group.date} — ${group.existingEntries.length} existing, ` +
            `${group.selectedEventCount} to import`,
        );

        console.log("    From ICS:");
        for (const incoming of group.incomingEvents) {
          const when = incoming.isAllDay ? "all-day" : incoming.time || "     ";
          console.log(
            `      ${when}  ${incoming.title || "(untitled)"}` +
              `  [${incoming.willRefresh ? "refreshes existing" : "new entry"}]`,
          );
          if (incoming.location !== "") console.log(`              @ ${incoming.location}`);
          if (incoming.content !== "") {
            console.log(
              `              ${incoming.content}${incoming.isContentTruncated ? "…" : ""}`,
            );
          }
        }

        console.log("    Existing entry:");
        for (const existing of group.existingEntries) {
          const when = existing.time !== "" ? existing.time : "     ";
          console.log(
            `      ${when}  ${existing.title || "(untitled)"}` +
              (existing.isFromCalendar ? "  [from calendar]" : ""),
          );
          if (existing.content !== "") {
            console.log(
              `              ${existing.content}${existing.isContentTruncated ? "…" : ""}`,
            );
          }
        }
      }
      if (!("dry-run" in flags)) return;
    }

    // The CLI peer of the review dialog's "don't import <date>": every event on a
    // listed date is dropped. Enforced by narrowing the selection, exactly as the
    // web action does, so the two cannot diverge.
    const skipDates = splitNames(flags["skip-dates"]);
    const allIndexes = events.map((_event, index) => index);
    const selection =
      skipDates.length > 0 ? applyIcsReviewDecision(events, allIndexes, skipDates) : undefined;

    if (selection && selection.length < allIndexes.length) {
      const dropped = allIndexes.length - selection.length;
      console.log(
        `Leaving out ${dropped} event${dropped === 1 ? "" : "s"} on ${skipDates.join(", ")}.`,
      );
    }

    if ("dry-run" in flags) {
      const plan = planIcsImport(deps.journalRepo, events, presets, selection);
      console.log(
        `Would create ${plan.createCount}, refresh ${plan.updateCount}, skip ${plan.skipCount}.`,
      );
      for (const row of plan.rows) {
        const when = `${row.event.date}${row.event.time !== "" ? ` ${row.event.time}` : ""}`;
        console.log(
          `  ${row.action.padEnd(6)} ${when}  ${row.event.summary || "(untitled)"}` +
            (row.blockedReason ? ` — ${row.blockedReason}` : ""),
        );
      }
      return;
    }

    const summary = importIcsEvents(deps.journalRepo, events, presets, selection);
    console.log(
      `Imported ${summary.importedCount}, refreshed ${summary.updatedCount}, ` +
        `skipped ${summary.skippedCount}.`,
    );
    for (const result of summary.results) {
      if (result.status === "skipped") console.log(`  Event ${result.rowNumber}: ${result.reason}`);
    }

    const mark = recordIcsImportMark(deps.appStateRepo, events, summary);
    if (mark) console.log(`Last imported event is now ${mark}.`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Failed to import journal .ics.");
    process.exitCode = 1;
  }
}
