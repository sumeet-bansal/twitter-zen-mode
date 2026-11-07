import type { ZenControl } from "./zen-control";

const BUTTON_ID = "xzen-toggle";

/** The tree: leaves grow in when zen mode turns on and retract when it turns off. */
const TREE_SVG = `
<svg viewBox="0 0 32 32" aria-hidden="true">
  <path class="xzen-trunk" d="M16 27.5V19.2" />
  <path class="xzen-branch" d="M16 19.5C13.8 17.2 11.8 14.8 9.8 11.8" />
  <path class="xzen-branch" d="M16 19.1C17.8 16.1 20.3 13.5 23.2 11.3" />
  <path class="xzen-branch" d="M16 16.5C15.7 13.6 15.9 10.9 16.7 8.2" />
  <path class="xzen-leaf" d="M8.7 11.6C9.8 9.9 12 9.5 13.5 10.8C12.9 12.9 11.2 14.1 8.9 14C7.9 13.2 7.8 12.3 8.7 11.6Z" />
  <path class="xzen-leaf" d="M18.2 8.4C19.7 7.5 21.7 7.9 22.6 9.6C21.5 11.4 19.7 12 17.7 11.3C17.1 10 17.3 9 18.2 8.4Z" />
  <path class="xzen-leaf" d="M21.6 12C23.3 11.3 25.2 12 25.8 13.9C24.5 15.5 22.5 15.8 20.7 14.7C20.4 13.3 20.7 12.4 21.6 12Z" />
</svg>`;

export interface ToggleButton {
  render(zen: boolean): void;
}

export function mountToggleButton(control: ZenControl): ToggleButton {
  const button = document.createElement("button");
  button.id = BUTTON_ID;
  button.type = "button";
  button.setAttribute("aria-label", "Zen mode (z)");
  button.innerHTML = TREE_SVG;
  button.addEventListener("click", () => control.toggle());
  document.body.append(button);

  return {
    render(zen) {
      button.setAttribute("aria-pressed", String(zen));
      button.title = zen ? "Zen mode on (z)" : "Zen mode off (z)";
    },
  };
}
