"use client";

// Close a popover when the reader presses outside it, or presses Escape.
//
// Ten components each wired this by hand (2026-12-08, reuse proposal H7): a
// `document` listener, registered only while open, that closed on a press outside
// the container — and usually on Escape. They differed in exactly two ways, which are
// the two options:
//
//   touch   also listen for `touchstart`, so a tap outside closes at once rather than
//           when the browser's synthetic `mousedown` arrives after the finger lifts.
//           Default true. The navigation menus pass false: touching the page to
//           scroll would otherwise close them.
//   escape  close on Escape. Default true. A popover whose own input already handles
//           Escape (IconSelect, TokenPicker) passes false so the two don't compete.
//
// Escape is heard on bubble, as every copy did. A `Modal` listens on capture and
// keeps its own stack, so Escape in a popover inside a dialog still closes the dialog
// too — unchanged from before this hook existed.

import { useEffect, useRef, type RefObject } from "react";

export interface DismissableOptions {
  /** Also close on a `touchstart` outside. Default true. */
  touch?: boolean;
  /** Close on Escape. Default true. */
  escape?: boolean;
  /**
   * A second element that also counts as inside — for a popover portalled out of
   * `ref`'s subtree (PopUpHint's bubble), where a press on it would otherwise read
   * as "outside" and close it before its own click lands.
   */
  also?: RefObject<HTMLElement | null>;
}

/**
 * While `open`, calls `onDismiss` on a press outside `ref`'s element (and on Escape,
 * unless `escape: false`). Listeners exist only while open, so a page full of closed
 * popovers carries none.
 *
 * `onDismiss` is read through a ref: a caller may pass a fresh closure every render
 * without re-registering the listeners.
 */
export function useDismissable(
  ref: RefObject<HTMLElement | null>,
  open: boolean,
  onDismiss: () => void,
  options: DismissableOptions = {},
): void {
  const { touch = true, escape = true, also } = options;
  const dismiss = useRef(onDismiss);
  useEffect(() => {
    dismiss.current = onDismiss;
  });

  useEffect(() => {
    if (!open) return;
    function handlePointerDown(event: MouseEvent | TouchEvent) {
      const target = event.target as Node;
      if (ref.current?.contains(target) || also?.current?.contains(target)) return;
      dismiss.current();
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") dismiss.current();
    }
    document.addEventListener("mousedown", handlePointerDown);
    if (touch) document.addEventListener("touchstart", handlePointerDown);
    if (escape) document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [ref, also, open, touch, escape]);
}
