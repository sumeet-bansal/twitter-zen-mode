import { RootAttribute, setRootFlag } from "./dom";

/**
 * X is a single-page app, so the home-only rules (hiding pinned timeline tabs, the timeline
 * flip) track the route through the Navigation API, which reports the page's pushState
 * navigations to content scripts too.
 */
function renderRoute(url: string): void {
  setRootFlag(RootAttribute.home, new URL(url).pathname === "/home");
}

export function trackHomeRoute(): void {
  renderRoute(location.href);
  navigation.addEventListener("currententrychange", () => {
    renderRoute(navigation.currentEntry?.url ?? location.href);
  });
}
