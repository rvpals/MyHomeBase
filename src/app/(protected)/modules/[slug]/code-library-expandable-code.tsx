"use client";

// Double-click a card's code box to swap the preview for the whole snippet, and
// again to fold it back.
//
// Both blocks arrive as server-rendered nodes, so the highlighter stays on the
// server (see `code-library-code-block.tsx`) and this island only picks which
// one to show. The home view wraps a card in this only when its preview is
// actually truncated — a short snippet has nothing more to reveal.
//
// Also reachable by keyboard (Enter / Space while focused), since a gesture
// that only a mouse can make would lock out everyone else. On a phone a
// double-tap fires `dblclick` in the mobile browsers this app targets.

import { useState, type ReactNode } from "react";

export function CodeLibraryExpandableCode({
  preview,
  full,
  lineCount,
}: {
  preview: ReactNode;
  full: ReactNode;
  lineCount: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const toggle = () => setExpanded((value) => !value);

  return (
    <div
      role="button"
      tabIndex={0}
      aria-expanded={expanded}
      title={expanded ? "Double-click to collapse" : `Double-click to show all ${lineCount} lines`}
      onDoubleClick={(event) => {
        // A double-click also selects the word under the pointer; clear it so
        // the toggle doesn't leave a stray highlight behind.
        window.getSelection()?.removeAllRanges();
        event.preventDefault();
        toggle();
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          toggle();
        }
      }}
      className="cursor-zoom-in rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-brass-dark aria-expanded:cursor-zoom-out"
    >
      {expanded ? full : preview}
    </div>
  );
}
