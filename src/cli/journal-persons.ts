import {
  createPerson,
  deletePerson,
  linkPersonToEntries,
  listPersons,
  previewPersonTagMapping,
  searchPersons,
  type JournalPerson,
} from "@/lib/journal";
import { deps } from "@/lib/wiring";
import { parseFlags } from "./parse-flags";
import { messageOf } from "./error-message";

/**
 * Journal persons from the terminal (migration 0189) — the same use-cases the
 * Meta Data screen's Person card drives.
 *
 *   journal-persons list
 *   journal-persons list   --search huang
 *   journal-persons add    --first MinLiang --last Huang [--display "Liang"] [--born 1980-05-01]
 *   journal-persons delete --name "MinLiang Huang"
 *   journal-persons map    --tag Liang --name "MinLiang Huang"
 *   journal-persons map    --tag Liang --name "MinLiang Huang" --apply yes
 *
 * `map` without `--apply` is the "Map now" preview: it lists the entries carrying
 * the tag and writes nothing. With `--apply yes` it links every one not already
 * linked — the web screen's "Create Links" with everything ticked.
 */
export async function journalPersonsCommand(args: string[]): Promise<void> {
  const [subcommand, ...rest] = args;
  const flags = parseFlags(rest);

  try {
    switch (subcommand) {
      case "list":
        return printList(flags.search);
      case "add":
        return add(flags);
      case "delete":
        return remove(flags.name);
      case "map":
        return map(flags);
      default:
        console.error(`Unknown subcommand "${subcommand ?? "(none)"}".`);
        console.error("Use: list | add | delete | map");
        process.exitCode = 1;
    }
  } catch (error) {
    console.error(messageOf(error));
    process.exitCode = 1;
  }
}

function describe(person: JournalPerson): string {
  const details = [
    person.dateOfBirth && `born ${person.dateOfBirth}`,
    `${person.linkedEntryCount} entries`,
    person.headshotMimeType && "has headshot",
  ].filter(Boolean);
  return `#${person.id}  ${person.displayName}  (${details.join(", ")})`;
}

function printList(search: string | undefined): void {
  const all = listPersons(deps.journalPersonRepo);
  const persons = search ? searchPersons(all, search) : all;
  if (persons.length === 0) {
    console.log(search ? `Nobody matches "${search}".` : "No people.");
    return;
  }
  for (const person of persons) console.log(describe(person));
}

/** Looks a person up by display name, reporting and exiting non-zero when absent. */
function mustFind(name: string | undefined): JournalPerson | undefined {
  if (!name) {
    console.error("Pass --name (the display name).");
    process.exitCode = 1;
    return undefined;
  }
  const person = deps.journalPersonRepo.getPersonByDisplayName(name);
  if (!person) {
    console.error(`No person shown as "${name}".`);
    process.exitCode = 1;
    return undefined;
  }
  return person;
}

function add(flags: Record<string, string>): void {
  const person = createPerson(deps.journalPersonRepo, {
    firstName: flags.first,
    lastName: flags.last,
    displayName: flags.display,
    dateOfBirth: flags.born,
    description: flags.description,
  });
  console.log(`Added ${describe(person)}`);
}

function remove(name: string | undefined): void {
  const person = mustFind(name);
  if (!person) return;
  const unlinked = deletePerson(deps.journalPersonRepo, person.id);
  console.log(`Deleted "${person.displayName}"; ${unlinked} entries lost the link.`);
}

function map(flags: Record<string, string>): void {
  const person = mustFind(flags.name);
  if (!person) return;
  const preview = previewPersonTagMapping(deps.journalPersonRepo, flags.tag ?? "", person.id);
  for (const match of preview.matches) {
    const mark = match.isAlreadyLinked ? "linked" : "      ";
    console.log(`${mark}  #${match.entryId}  ${match.entryDate}  ${match.title}`);
  }
  console.log(
    `${preview.matches.length} entries carry "${preview.tagName}"; ${preview.linkableCount} not yet linked to ${person.displayName}.`,
  );
  if (flags.apply !== "yes") {
    if (preview.linkableCount > 0) console.log("Nothing written. Add --apply yes to link them.");
    return;
  }
  if (preview.linkableCount === 0) return;
  const created = linkPersonToEntries(
    deps.journalPersonRepo,
    person.id,
    preview.matches.filter((match) => !match.isAlreadyLinked).map((match) => match.entryId),
  );
  console.log(`Created ${created} links.`);
}
