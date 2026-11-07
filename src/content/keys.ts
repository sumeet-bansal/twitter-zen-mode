import { assertNever } from "../assert-never";
import { toggleZen } from "../state";
import { peekSearch } from "./search-peek";
import { flipTimeline } from "./timeline";

export enum Shortcut {
  ToggleZen = "toggle-zen",
  FlipTimeline = "flip-timeline",
  Search = "search",
}

/**
 * Single-key bindings, matched on KeyboardEvent.key with no Ctrl, Meta, or Alt held. Chosen to
 * avoid X's own single-key shortcuts (the `?` overlay on x.com lists them).
 */
export const Keymap: Readonly<Record<string, Shortcut>> = {
  z: Shortcut.ToggleZen,
  f: Shortcut.FlipTimeline,
  "/": Shortcut.Search,
};

/** Runs a shortcut; returns whether it handled the key (and so X must not also see it). */
function run(shortcut: Shortcut, zen: boolean): boolean {
  switch (shortcut) {
    case Shortcut.ToggleZen:
      void toggleZen();
      return true;
    case Shortcut.FlipTimeline:
      return flipTimeline();
    case Shortcut.Search:
      // Outside zen the sidebar is visible and X's own `/` works.
      return zen && peekSearch();
    default:
      return assertNever(shortcut);
  }
}

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    target.closest('[role="textbox"]') !== null
  );
}

export function bindShortcuts(isZen: () => boolean): void {
  window.addEventListener(
    "keydown",
    (event) => {
      if (event.defaultPrevented || event.repeat || event.isComposing) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (isTyping(event.target)) return;
      const shortcut = Keymap[event.key];
      if (shortcut === undefined || !run(shortcut, isZen())) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    // Capture on window runs before X's own document-level handlers.
    { capture: true },
  );
}
