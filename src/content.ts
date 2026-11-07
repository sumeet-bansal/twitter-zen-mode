import { onZenChange, readZen } from "./state";
import { RootAttribute, setRootFlag } from "./content/dom";
import { bindShortcuts } from "./content/keys";
import { trackHomeRoute } from "./content/route";
import { mountToggleButton, type ToggleButton } from "./content/toggle-button";

/**
 * Runs at document_start so the zen attribute lands before X renders, which avoids a flash of
 * the sidebars. All hiding is CSS keyed off attributes on <html> (static/content.css); this
 * script only keeps those attributes current and handles input.
 */
async function main(): Promise<void> {
  let zen = await readZen();
  let button: ToggleButton | null = null;

  const render = () => {
    setRootFlag(RootAttribute.zen, zen);
    button?.render(zen);
  };

  render();
  trackHomeRoute();
  bindShortcuts(() => zen);
  onZenChange((next) => {
    zen = next;
    render();
  });

  const mount = () => {
    button = mountToggleButton();
    render();
  };
  if (document.body) mount();
  else document.addEventListener("DOMContentLoaded", mount, { once: true });
}

void main();
