/**
 * Every hook into X's DOM lives here and in static/content.css, so selector drift after an X
 * deploy is fixed in one place. `bun run smoke:live` verifies them against your signed-in account.
 */
export const Selectors = {
  homeTab: '[data-testid="primaryColumn"] [data-testid="ScrollSnap-List"] > div > [role="tab"]',
  sidebarSearchInput: '[data-testid="sidebarColumn"] form[role="search"] input',
  videoPlayer: '[data-testid="videoPlayer"]',
  grokDrawer: '[data-testid="GrokDrawer"]',
  grokDrawerBody: '[data-testid="GrokDrawer"] [data-testid="GrokDrawerHeader"]',
  chatDrawer: '[data-testid="chat-drawer-root"]',
  chatDrawerBody: '[data-testid="chat-drawer-root"] [data-testid="chat-drawer-main"]',
} as const;

/** Attributes on <html> that static/content.css keys off. */
export const RootAttribute = {
  zen: "data-xzen",
  home: "data-xzen-home",
  searchPeek: "data-xzen-search-peek",
  grokOpen: "data-xzen-grok-open",
  chatOpen: "data-xzen-chat-open",
} as const;

/** Lengths on <html> that static/content.css moves an open drawer down by. */
export const RootProperty = {
  grokDrop: "--xzen-grok-drop",
  chatDrop: "--xzen-chat-drop",
} as const;

export function setRootFlag(attribute: string, on: boolean): void {
  document.documentElement.toggleAttribute(attribute, on);
}

export function hasRootFlag(attribute: string): boolean {
  return document.documentElement.hasAttribute(attribute);
}
