import { createReadStream, createWriteStream } from "node:fs";
import path from "node:path";
import { finished } from "node:stream/promises";
import {
  FileCenterError,
  addFavoritesSchema,
  checkFileCenterJob,
  createFolder,
  createFolderSchema,
  describeFileError,
  describeJob,
  fileCenterJobSchema,
  getFileCenterRoot,
  isEmptyQuery,
  listFavorites,
  listFolder,
  matchesQuery,
  parseFileQuery,
  planDownload,
  removeFavorite,
  removeFavoriteSchema,
  runFileCenterJob,
  saveFavorites,
  saveUpload,
  searchFolder,
  searchSchema,
  sortEntries,
  writeDownloadZip,
  type FileCenterEntry,
  type JobReporter,
} from "@/lib/file-center";
import { getMaxUploadBytes } from "@/lib/sqlite-browser";
import { formatBytes } from "@/lib/system-info/format-bytes";
import { deps } from "@/lib/wiring";

const USAGE = `Usage: file-center <command> [options] [paths…]
Paths are relative to the File Center folder set at Administration → Configuration → Application.

  ls       [--path <folder>] [--filter "<query>"] [--hidden]
  find     --query "<query>" [--path <folder>] [--hidden]
  mkdir    --path <parent> --name <folder>
  cp       --to <folder> [--conflict rename|skip|overwrite] <paths…>
  mv       --to <folder> [--conflict rename|skip|overwrite] <paths…>
  rm       [--permanent] <paths…>                 (default: to #recycle)
  zip      --to <folder> --name <archive> [--store] <paths…>
  upload   --to <folder> <local files…>
  download --out <local file> <paths…>            (several items, or a folder, make a zip)
  fav-ls                                           (the household's favorite folders)
  fav-add  [--description "<text>"] <folders…>     (re-adding with a description replaces it)
  fav-rm   --id <n>

Queries use the screen's filter: words, *.mkv, size:>1gb, mod:<30d, type:video.`;

/** `--flag value` pairs and the bare words around them. A flag with no value is "". */
function parseArguments(args: string[]): { flags: Record<string, string>; positional: string[] } {
  const flags: Record<string, string> = {};
  const positional: string[] = [];
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (!arg.startsWith("--")) {
      positional.push(arg);
      continue;
    }
    const key = arg.slice(2);
    const next = args[index + 1];
    // Bare switches never take a value, so `rm --permanent a.txt` keeps `a.txt` a path.
    if (key === "hidden" || key === "permanent" || key === "store" || next === undefined || next.startsWith("--")) {
      flags[key] = "";
      continue;
    }
    flags[key] = next;
    index += 1;
  }
  return { flags, positional };
}

function printEntries(entries: FileCenterEntry[]): void {
  for (const entry of entries) {
    const when = entry.modifiedAt ? entry.modifiedAt.slice(0, 10) : "          ";
    const size = entry.size === null ? "" : formatBytes(entry.size);
    console.log(`${entry.isFolder ? "DIR " : "    "} ${size.padStart(10)}  ${when}  ${entry.path}`);
  }
}

/** Prints a progress line every 10% and each failure as it happens. */
function consoleReporter(): JobReporter & { failures: () => number } {
  let total = 0;
  let done = 0;
  let lastTenth = -1;
  let failures = 0;
  return {
    signal: new AbortController().signal,
    started: (items) => {
      total = items;
    },
    working: () => {},
    bytes: () => {},
    itemsDone: (count) => {
      done += count;
      const tenth = total === 0 ? 10 : Math.floor((done / total) * 10);
      if (tenth !== lastTenth) {
        lastTenth = tenth;
        console.log(`  … ${done} / ${total} files`);
      }
    },
    failure: (failurePath, message) => {
      failures += 1;
      console.error(`  ${failurePath}: ${message}`);
    },
    failures: () => failures,
  };
}

/**
 * Tools → File Center from the terminal — the same use-cases the screen runs, confined
 * to the same admin-configured folder. Jobs run in the foreground here; there is no
 * screen to poll them.
 */
export async function fileCenterCommand(args: string[]): Promise<void> {
  const [command, ...rest] = args;
  const { flags, positional } = parseArguments(rest);
  const root = getFileCenterRoot(deps.moduleRepo, deps.moduleSettingsRepo);
  const store = deps.fileCenterFiles;

  try {
    switch (command) {
      case "ls": {
        const listing = await listFolder(root, flags.path ?? "", store);
        const query = parseFileQuery(flags.filter ?? "");
        for (const problem of query.problems) console.error(`Ignored: ${problem}`);
        const shown = listing.entries.filter(
          (entry) => (flags.hidden !== undefined || !entry.hidden) && (isEmptyQuery(query) || matchesQuery(query, entry)),
        );
        printEntries(sortEntries(shown, { key: "name", ascending: true }));
        console.log(`${shown.length} of ${listing.entries.length} items in /${listing.path}`);
        return;
      }
      case "find": {
        const parsed = searchSchema.safeParse({ path: flags.path ?? "", query: flags.query ?? "", includeHidden: flags.hidden !== undefined });
        if (!parsed.success) throw new FileCenterError(parsed.error.issues[0]?.message ?? USAGE);
        const input = parsed.data;
        const result = await searchFolder(root, input.path, input.query, { includeHidden: input.includeHidden }, store);
        printEntries(result.entries);
        console.log(`${result.entries.length} found${result.truncated ? " (stopped early — narrow the search)" : ""}`);
        return;
      }
      case "mkdir": {
        const parsed = createFolderSchema.safeParse({ parent: flags.path ?? "", name: flags.name ?? "" });
        if (!parsed.success) throw new FileCenterError(parsed.error.issues[0]?.message ?? USAGE);
        console.log(`Created /${await createFolder(root, parsed.data.parent, parsed.data.name, store)}`);
        return;
      }
      case "cp":
      case "mv":
      case "rm":
      case "zip": {
        const parsed = fileCenterJobSchema.safeParse(
          command === "rm"
            ? { kind: "delete", sources: positional, permanent: flags.permanent !== undefined }
            : command === "zip"
              ? {
                  kind: "zip",
                  sources: positional,
                  destination: flags.to ?? "",
                  archiveName: flags.name ?? "",
                  compression: flags.store !== undefined ? "store" : "auto",
                }
              : { kind: command === "cp" ? "copy" : "move", sources: positional, destination: flags.to ?? "", conflict: flags.conflict ?? "rename" },
        );
        if (!parsed.success) throw new FileCenterError(parsed.error.issues[0]?.message ?? "Check the arguments.");
        if (command !== "rm" && flags.to === undefined) throw new FileCenterError("Say where with --to <folder> (use --to / for the top).");
        console.log(describeJob(parsed.data));
        const reporter = consoleReporter();
        const outcome = await runFileCenterJob(await checkFileCenterJob(parsed.data, root, store), root, store, reporter);
        console.log(`Done${outcome.resultPath ? `: /${outcome.resultPath}` : ""}${reporter.failures() ? ` with ${reporter.failures()} problem(s)` : ""}.`);
        if (reporter.failures() > 0) process.exitCode = 1;
        return;
      }
      case "upload": {
        if (flags.to === undefined || positional.length === 0) throw new FileCenterError("Usage: file-center upload --to <folder> <local files…>");
        const maxBytes = getMaxUploadBytes(deps.moduleRepo, deps.moduleSettingsRepo);
        for (const local of positional) {
          const saved = await saveUpload(
            { root, folder: flags.to, fileName: path.basename(local), source: createReadStream(local), maxBytes },
            store,
          );
          console.log(`Uploaded /${saved.path}${saved.renamed ? " (renamed — that name was taken)" : ""}`);
        }
        return;
      }
      case "download": {
        if (!flags.out || positional.length === 0) throw new FileCenterError("Usage: file-center download --out <local file> <paths…>");
        const plan = await planDownload(root, positional, store);
        const output = createWriteStream(flags.out);
        if (plan.kind === "file") {
          store.openRead(plan.absolutePath).pipe(output);
          await finished(output);
        } else {
          await writeDownloadZip(plan, output, store);
          await finished(output);
        }
        console.log(`Saved ${flags.out}${plan.kind === "zip" ? ` (${plan.archiveName})` : ""}`);
        return;
      }
      case "fav-ls": {
        const favorites = listFavorites(deps.fileCenterFavoriteRepo);
        for (const favorite of favorites) {
          console.log(`${String(favorite.id).padStart(5)}  /${favorite.path}${favorite.description ? `  — ${favorite.description}` : ""}`);
        }
        console.log(`${favorites.length} favorite folder(s)`);
        return;
      }
      case "fav-add": {
        // One --description for every folder named; the screen gives each its own.
        const parsed = addFavoritesSchema.safeParse({ folders: positional.map((folder) => ({ path: folder, description: flags.description ?? "" })) });
        if (!parsed.success) throw new FileCenterError(parsed.error.issues[0]?.message ?? USAGE);
        const outcome = await saveFavorites(deps.fileCenterFavoriteRepo, root, parsed.data.folders, store);
        for (const failure of outcome.failures) console.error(`  ${failure.path}: ${failure.message}`);
        console.log(`Saved ${outcome.saved.length} of ${parsed.data.folders.length} folder(s)`);
        if (outcome.failures.length > 0) process.exitCode = 1;
        return;
      }
      case "fav-rm": {
        const parsed = removeFavoriteSchema.safeParse({ id: Number(flags.id) });
        if (!parsed.success) throw new FileCenterError("Usage: file-center fav-rm --id <n>   (ids from fav-ls)");
        if (!removeFavorite(deps.fileCenterFavoriteRepo, parsed.data.id)) throw new FileCenterError(`No favorite has id ${parsed.data.id}.`);
        console.log(`Removed favorite ${parsed.data.id}`);
        return;
      }
      default:
        console.error(USAGE);
        process.exitCode = 1;
    }
  } catch (error) {
    if (error instanceof FileCenterError) console.error(error.message);
    else console.error(`file-center ${command ?? ""} failed: ${describeFileError(error)}`);
    process.exitCode = 1;
  }
}
