import { RootAttribute, Selectors, setRootFlag } from "./dom";

/**
 * The Grok and Chat drawers in the bottom right are each a small round launcher until opened, and a
 * window after that, so a drawer wider than any launcher is open. Size is the one signal both share,
 * and a hidden drawer keeps its layout, so one opened in zen mode can be measured too.
 */
const WIDEST_LAUNCHER = 100;

const drawers = [
  { selector: Selectors.grokDrawerBody, attribute: RootAttribute.grokOpen },
  { selector: Selectors.chatDrawerBody, attribute: RootAttribute.chatOpen },
];

/**
 * Flags each open drawer on <html>, which static/content.css then leaves visible. Runs with zen
 * off too, so a drawer already open when zen turns on never disappears.
 *
 * Twitter mounts the drawers after the page and may replace them. The page-wide observer looks a
 * drawer up only while the one it follows is missing.
 */
export function trackDrawers(): void {
  const trackers = drawers.map(({ selector, attribute }) => {
    let body: Element | null = null;
    const size = new ResizeObserver(() => {
      setRootFlag(attribute, (body?.getBoundingClientRect().width ?? 0) > WIDEST_LAUNCHER);
    });
    return () => {
      if (body?.isConnected) return;
      const next = document.querySelector(selector);
      if (next === body) return;
      size.disconnect();
      body = next;
      if (body) size.observe(body);
      else setRootFlag(attribute, false);
    };
  });
  const follow = () => trackers.forEach((track) => track());

  new MutationObserver(follow).observe(document.documentElement, {
    childList: true,
    subtree: true,
  });
  follow();
}
