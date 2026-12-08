"use client";

// Reading a picked `File` in the browser, for a server action that can't take one.
//
// Seventeen screens carried their own copy of one of these two functions (2026-12-08,
// reuse proposal H6). Registered in components.md as `readFileAsBase64` /
// `readFileAsText`. Browser-only — `FileReader` does not exist in Node, which is why
// this is in `src/components/` and not `src/lib/`, and why it has no unit test.
//
// The copies agreed on everything but the sentence for a failed read, so that is the
// one thing a caller can set:
//   - `message`            the fallback sentence
//   - `preferReaderError`  true (the default, as 15 of the 17 copies did): reject
//                          with the browser's own `reader.error` when it has one, and
//                          only otherwise with `message`. false: always `message`.

export interface ReadFileOptions {
  /** The sentence a failed read rejects with. */
  message?: string;
  /** Reject with the browser's `reader.error` when there is one. Default true. */
  preferReaderError?: boolean;
}

function failure(reader: FileReader, message: string, preferReaderError: boolean): Error {
  if (preferReaderError && reader.error) return reader.error;
  return new Error(message);
}

/**
 * A file's bytes as bare base64 — no `data:<type>;base64,` prefix — which is what the
 * image and upload actions take. Through a data URL rather than a byte loop, so a
 * multi-megabyte image doesn't build a giant binary string.
 */
export function readFileAsBase64(file: File, options: ReadFileOptions = {}): Promise<string> {
  const { message = "Failed to read the image.", preferReaderError = true } = options;
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      resolve(result.slice(result.indexOf(",") + 1));
    };
    reader.onerror = () => reject(failure(reader, message, preferReaderError));
    reader.readAsDataURL(file);
  });
}

/** A file's contents as text (UTF-8), for the CSV importers. */
export function readFileAsText(file: File, options: ReadFileOptions = {}): Promise<string> {
  const { message = "Failed to read file.", preferReaderError = true } = options;
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(failure(reader, message, preferReaderError));
    reader.readAsText(file);
  });
}
