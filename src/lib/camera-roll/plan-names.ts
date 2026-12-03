// Choosing names that cannot collide, BEFORE any file is touched.
//
// The renames run five at a time. If each worker checked "is 20261006_135030.jpg free?"
// on its own, two photos taken in the same second could both see it free and one would
// overwrite the other. So every final name is decided here first, in one pass, and the
// workers only carry the plan out. Same plan for the same folder every time.
//
// Case-insensitive throughout: an SMB share treats `A.JPG` and `a.jpg` as one file.

const key = (name: string) => name.toLowerCase();

/**
 * The first free name for a stem: `stem.ext`, then `stem_2.ext`, `stem_3.ext`, …
 * Adds the name it returns to `taken`.
 */
export function claimUniqueName(stem: string, extension: string, taken: Set<string>): string {
  const dotExt = extension === "" ? "" : `.${extension}`;
  let candidate = `${stem}${dotExt}`;
  for (let counter = 2; taken.has(key(candidate)); counter += 1) {
    candidate = `${stem}_${counter}${dotExt}`;
  }
  taken.add(key(candidate));
  return candidate;
}

export interface RenameRequest {
  /** The file's current name in the folder. */
  currentName: string;
  /** The dated stem it should have, e.g. `20261006_135030`. */
  stem: string;
  /** Its extension as written, kept exactly (`JPG` stays `JPG`). */
  extension: string;
}

export interface PlannedRename {
  currentName: string;
  newName: string;
}

/**
 * Final names for a batch of renames inside one folder.
 *
 * `existingNames` is everything already in the folder, INCLUDING the files being
 * renamed. Each file's own current name is not counted against it — so a file that is
 * already correctly named (a re-run) keeps its name — but every other current name is,
 * which means no planned name is ever a name some other file still has. That is what
 * makes the order the workers finish in irrelevant: no rename can land on a file that
 * hasn't moved out of the way yet.
 *
 * Requests are planned in (stem, current name) order, so which of two same-second photos
 * gets the plain name and which gets `_2` doesn't depend on directory listing order.
 *
 * A request whose new name equals its current name is left out of the result.
 */
export function planRenames(
  requests: readonly RenameRequest[],
  existingNames: readonly string[],
): PlannedRename[] {
  const taken = new Set(existingNames.map(key));
  const ordered = [...requests].sort(
    (a, b) => a.stem.localeCompare(b.stem) || a.currentName.localeCompare(b.currentName),
  );

  const plan: PlannedRename[] = [];
  for (const request of ordered) {
    taken.delete(key(request.currentName));
    const newName = claimUniqueName(request.stem, request.extension, taken);
    if (newName !== request.currentName) {
      // Its old name stays reserved: the file still holds it until its own rename
      // runs, and a worker for a later file could otherwise land on it first.
      taken.add(key(request.currentName));
      plan.push({ currentName: request.currentName, newName });
    }
  }
  return plan;
}
