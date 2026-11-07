import { RootAttribute, Selectors, setRootFlag } from "./dom";

/**
 * In zen mode the right sidebar is `visibility: hidden`, which also makes its search input
 * unfocusable, so X's own `/` shortcut silently does nothing. Peeking reveals only the search
 * form (a descendant of a hidden element can opt back into visibility) for as long as focus
 * stays inside it; the rest of the sidebar stays hidden.
 *
 * Returns false when this page has no sidebar search (narrow layouts, /explore), leaving `/`
 * to X.
 */
let activePeek: AbortController | null = null;

export function peekSearch(): boolean {
  const input = document.querySelector<HTMLInputElement>(Selectors.sidebarSearchInput);
  const form = input?.closest("form");
  if (!input || !form) return false;

  activePeek?.abort();
  const peek = new AbortController();
  activePeek = peek;

  setRootFlag(RootAttribute.searchPeek, true);
  form.addEventListener(
    "focusout",
    (event) => {
      if (event.relatedTarget instanceof Node && form.contains(event.relatedTarget)) return;
      setRootFlag(RootAttribute.searchPeek, false);
      peek.abort();
    },
    { signal: peek.signal },
  );
  form.addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Escape" && document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    },
    { signal: peek.signal },
  );
  input.focus();
  // A mounted input can still refuse focus (disabled, or under a hidden ancestor of X's own).
  // Then undo the peek and hand `/` back to X rather than leave a peek nothing can close.
  if (document.activeElement !== input) {
    setRootFlag(RootAttribute.searchPeek, false);
    peek.abort();
    return false;
  }
  return true;
}
