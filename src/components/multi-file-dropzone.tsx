// Drag-and-drop picker for SEVERAL files at once, with the chosen list shown and each
// row removable.
//
// A sibling of `FileDropzone` rather than a flag on it: that one is `onFile(file)` and
// holds no state, and every existing caller wants exactly that. Widening it to N files
// would have changed its callback shape for all of them. This one owns the *list* —
// which is the whole reason it exists, since choosing several files is an editing
// exercise (drop some, spot a wrong one, remove it, drop more) rather than a single
// event.
//
// Still "props in, events out": it never reads a file's contents. The caller decides
// how to read them, exactly as with `FileDropzone`.

"use client";

import { useRef, useState, type DragEvent } from "react";
import { Button } from "./button";

export interface MultiFileDropzoneProps {
  /** The current list. Controlled by the caller — this component stores no files. */
  files: File[];
  /** Called with the next list, after a drop/browse adds or an × removes. */
  onFilesChange: (files: File[]) => void;
  /** Forwarded to the file input, e.g. ".csv". */
  accept?: string;
  label?: string;
  disabled?: boolean;
  /** Refuse a file whose name is already in the list. Default `true`. */
  dedupeByName?: boolean;
  /**
   * The most files `files` may hold. At the limit the zone stops accepting more, but
   * each listed file's × still works — so a reader who picked the wrong one can make
   * room. A drop that would go over is trimmed to the room left, with a note saying
   * so. Absent means no limit.
   */
  maxFiles?: number;
  /**
   * How tall the drop target is. Default `"normal"` (`min-h-24`), which is what the
   * import screens want: there, the zone is one step of a form and the rows below it
   * are the point.
   *
   * `"tall"` (`min-h-48`) is for a screen where dropping files *is* the task and the
   * zone is a main target rather than a control — the Document Library's editor, where
   * it occupies its own column. Opt-in rather than a new default, so the three existing
   * callers keep the height they were designed around.
   */
  size?: "normal" | "tall";
  className?: string;
}

const MIN_HEIGHTS: Record<"normal" | "tall", string> = {
  normal: "min-h-24",
  tall: "min-h-48",
};

export function MultiFileDropzone({
  files,
  onFilesChange,
  accept,
  label = "Drag CSV files here, or click to browse",
  disabled = false,
  dedupeByName = true,
  maxFiles,
  size = "normal",
  className = "",
}: MultiFileDropzoneProps) {
  const [isDragOver, setIsDragOver] = useState(false);
  // Set when a drop was trimmed to fit `maxFiles`; cleared by the next add or remove.
  const [trimNote, setTrimNote] = useState<string>();
  const inputRef = useRef<HTMLInputElement>(null);

  // `disabled` switches off the whole control. A full list only stops *adding* — the
  // × buttons below stay live, so the reader can remove one to make room.
  const isFull = maxFiles !== undefined && files.length >= maxFiles;
  const canAdd = !disabled && !isFull;

  function addFiles(incoming: FileList | null) {
    if (!canAdd || !incoming || incoming.length === 0) return;
    let added = Array.from(incoming);
    if (dedupeByName) {
      // Dropping the same file twice would import its rows twice under one source
      // name, which reads as a device with double the readings — refused by default.
      const seen = new Set(files.map((file) => file.name));
      added = added.filter((file) => {
        if (seen.has(file.name)) return false;
        seen.add(file.name);
        return true;
      });
    }
    if (added.length === 0) return;

    const room = maxFiles === undefined ? added.length : maxFiles - files.length;
    if (added.length > room) {
      setTrimNote(
        `Only the first ${room} ${room === 1 ? "file was" : "files were"} added — the limit is ${maxFiles}.`,
      );
      added = added.slice(0, room);
    } else {
      setTrimNote(undefined);
    }
    onFilesChange([...files, ...added]);
  }

  function removeAt(index: number) {
    setTrimNote(undefined);
    onFilesChange(files.filter((_, i) => i !== index));
  }

  return (
    <div className={`flex flex-col gap-3 ${className}`}>
      <div
        role="button"
        tabIndex={canAdd ? 0 : -1}
        aria-disabled={!canAdd}
        onDragOver={(event: DragEvent<HTMLDivElement>) => {
          event.preventDefault();
          if (canAdd) setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={(event: DragEvent<HTMLDivElement>) => {
          event.preventDefault();
          setIsDragOver(false);
          addFiles(event.dataTransfer.files);
        }}
        onClick={() => canAdd && inputRef.current?.click()}
        onKeyDown={(event) => {
          if (!canAdd) return;
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            inputRef.current?.click();
          }
        }}
        className={[
          `flex ${MIN_HEIGHTS[size]} cursor-pointer items-center justify-center rounded-md border-2 border-dashed p-6 text-center text-sm transition-colors`,
          isDragOver ? "border-brass bg-paper-raised text-ink" : "border-line text-muted",
          canAdd ? "hover:border-brass hover:text-ink" : "cursor-not-allowed opacity-60",
        ].join(" ")}
      >
        {label}
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={accept}
          disabled={!canAdd}
          onChange={(event) => {
            addFiles(event.target.files);
            // Reset so re-picking the same file still fires a change event.
            event.target.value = "";
          }}
          className="hidden"
        />
      </div>

      {trimNote && (
        <p role="status" className="text-xs text-muted">
          {trimNote}
        </p>
      )}

      {files.length > 0 && (
        <ul className="flex flex-col gap-1">
          {files.map((file, index) => (
            <li
              key={`${file.name}-${index}`}
              className="flex items-center justify-between gap-3 rounded-md border border-line bg-paper px-3 py-1.5 text-sm"
            >
              <span className="truncate text-ink" title={file.name}>
                {file.name}
              </span>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => removeAt(index)}
                disabled={disabled}
                ariaLabel={`Remove ${file.name}`}
                title={`Remove ${file.name}`}
              >
                ×
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
