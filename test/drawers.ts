/** Expressions, evaluated in the page, that measure the Grok and Chat drawers in either browser. */

const bottomOf = (id: string) =>
  `document.querySelector('[data-testid="${id}"]').getBoundingClientRect().bottom`;

const BOTTOMS = `[${bottomOf("GrokDrawer")}, ${bottomOf("chat-drawer-root")}]
  .map((bottom) => Math.round(innerHeight - bottom))`;

/** Resolves once a frame has been painted: a message sent from a frame arrives after it is final. */
const PAINTED = `() => new Promise((resolve) => requestAnimationFrame(() => {
  const channel = new MessageChannel();
  channel.port1.onmessage = resolve;
  channel.port2.postMessage(null);
}))`;

/**
 * The bottom edges of the Grok and Chat drawers once both rest, in whole pixels from the window's
 * bottom edge. A change made just before shows in the next frame, and may start a movement there.
 */
export const RESTING_BOTTOMS = `(async () => {
  const painted = ${PAINTED};
  const slots = document.querySelector('[data-testid="GrokDrawer"]').parentElement.parentElement;
  do {
    await painted();
    await painted();
  } while (slots.getAnimations({ subtree: true }).length > 0);
  return ${BOTTOMS};
})()`;

/**
 * Runs a statement that opens the Grok window, then lists each distinct place its bottom edge is
 * painted at while the drawers move.
 */
export function placesPaintedAfter(statement: string, milliseconds = 700): string {
  return `(async () => {
    const painted = ${PAINTED};
    await painted();
    const places = new Set();
    const end = performance.now() + ${milliseconds};
    ${statement};
    while (performance.now() < end) {
      await painted();
      const drawer = document.querySelector('[data-testid="GrokDrawer"]');
      const isWindow = drawer?.firstElementChild?.getBoundingClientRect().width > 100;
      if (isWindow) places.add(${BOTTOMS}[0]);
    }
    return [...places];
  })()`;
}
