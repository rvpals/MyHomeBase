// Pure — no I/O. HTML text escaping for the places the server builds HTML as a
// string (the journal report renderer, the startup-failure page).

/**
 * Escapes text for an HTML text node or a quoted attribute value.
 *
 * `&` first, so an already-written entity is escaped once rather than decoded.
 */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
