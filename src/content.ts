import { onZenChange, readZen, writeZen } from "./state";
import { RootAttribute, setRootFlag } from "./content/dom";
import { trackDrawers } from "./content/drawers";
import { bindShortcuts } from "./content/keys";
import { trackHomeRoute } from "./content/route";
import { mountToggleButton, type ToggleButton } from "./content/toggle-button";
import type { ZenControl } from "./content/zen-control";

/**
 * Runs at document_start so the zen attribute lands before X renders, which avoids a flash of
 * the sidebars. All hiding is CSS keyed off attributes on <html> (static/content.css); this
 * script only keeps those attributes current and handles input.
 *
 * A toggle in this tab flips the in-memory state and renders at once, then persists. Deriving
 * the next value from memory rather than a storage read keeps quick repeated toggles from
 * reading the same stale value; storage.onChanged brings other tabs and the toolbar in line.
 */
async function main(): Promise<void> {
  // Before anything is awaited, so that no drawer movement goes unseen.
  trackDrawers();
  let zen = await readZen();
  let button: ToggleButton | null = null;

  const render = () => {
    setRootFlag(RootAttribute.zen, zen);
    button?.render(zen);
  };

  const control: ZenControl = {
    isOn: () => zen,
    toggle: () => {
      zen = !zen;
      render();
      void writeZen(zen);
    },
  };

  render();
  trackHomeRoute();
  bindShortcuts(control);
  onZenChange((next) => {
    zen = next;
    render();
  });

  const mount = () => {
    button = mountToggleButton(control);
    render();
  };
  if (document.body) mount();
  else document.addEventListener("DOMContentLoaded", mount, { once: true });
}

void main();
