/**
 * Every hook into X's DOM lives here and in static/content.css, so selector drift after an X
 * deploy is fixed in one place. Each selector was verified against the live x.com/home DOM;
 * `bun run smoke:live` re-verifies them against your signed-in account.
 */
export const Selectors = {
  homeTab: '[data-testid="primaryColumn"] [data-testid="ScrollSnap-List"] > div > [role="tab"]',
  sidebarSearchInput: '[data-testid="sidebarColumn"] form[role="search"] input',
  sidebarSearchForm: '[data-testid="sidebarColumn"] form[role="search"]',
} as const;

/** Attributes on <html> that static/content.css keys off. */
export const RootAttribute = {
  zen: "data-xzen",
  home: "data-xzen-home",
  searchPeek: "data-xzen-search-peek",
} as const;

export function setRootFlag(attribute: string, on: boolean): void {
  document.documentElement.toggleAttribute(attribute, on);
}

export function hasRootFlag(attribute: string): boolean {
  return document.documentElement.hasAttribute(attribute);
}
