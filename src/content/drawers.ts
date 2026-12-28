import { RootAttribute, RootProperty, Selectors, setRootFlag } from "./dom";

/**
 * The Grok and Chat drawers in the bottom right are each a small round launcher until opened, and a
 * window after that, so a drawer whose body is wider than any launcher is open. Its root spans the
 * window's width either way, and ends at the launcher's or the window's bottom edge. A hidden drawer
 * keeps its layout, so both can be measured in zen mode.
 */
const WIDEST_LAUNCHER = 100;

const drawers = [
  {
    root: Selectors.grokDrawer,
    body: Selectors.grokDrawerBody,
    openFlag: RootAttribute.grokOpen,
    drop: RootProperty.grokDrop,
  },
  {
    root: Selectors.chatDrawer,
    body: Selectors.chatDrawerBody,
    openFlag: RootAttribute.chatOpen,
    drop: RootProperty.chatDrop,
  },
] as const;

interface MountedDrawer {
  root: Element;
  body: Element;
}

/**
 * Flags each open drawer on <html>, and measures how far an open window can move down into the space
 * of a launcher beneath it. static/content.css uses both in zen mode, to leave the window visible and
 * to move it into the space of the hidden launcher. Both stay current with zen off too, so a window
 * that is already open is in place as zen turns on.
 *
 * Twitter mounts the drawers after the page and may replace them. The page-wide observer looks a
 * drawer up only while the one it follows is missing.
 */
export function trackDrawers(): void {
  const tracked = drawers.map((drawer) => ({
    ...drawer,
    mounted: undefined as MountedDrawer | undefined,
  }));

  const update = () => {
    for (const { mounted, openFlag } of tracked) {
      setRootFlag(openFlag, mounted !== undefined && isOpen(mounted));
    }
    const mounted = tracked.flatMap((drawer) => drawer.mounted ?? []);
    const drops = tracked.map((drawer) => (drawer.mounted ? dropOf(drawer.mounted, mounted) : 0));
    tracked.forEach(({ drop }, index) => setLength(drop, drops[index] ?? 0));
  };

  const sizes = new ResizeObserver(update);
  const follow = () => {
    for (const drawer of tracked) {
      if (drawer.mounted?.body.isConnected) continue;
      const body = document.querySelector(drawer.body);
      const root = body?.closest(drawer.root);
      if (!drawer.mounted && !root) continue;
      if (drawer.mounted) {
        sizes.unobserve(drawer.mounted.root);
        sizes.unobserve(drawer.mounted.body);
      }
      drawer.mounted = body && root ? { root, body } : undefined;
      if (drawer.mounted) {
        sizes.observe(drawer.mounted.root);
        sizes.observe(drawer.mounted.body);
      } else update();
    }
  };
  new MutationObserver(follow).observe(document.documentElement, {
    childList: true,
    subtree: true,
  });
  // The Grok drawer slides, without changing size, when the Chat drawer below it changes height.
  const sliding = new Set<Element>();
  const followSlide = (element: Element) => {
    update();
    if (isSliding(element)) requestAnimationFrame(() => followSlide(element));
    else sliding.delete(element);
  };
  document.addEventListener("transitionrun", ({ target, propertyName }) => {
    if (propertyName !== "transform") return;
    if (!(target instanceof Element) || sliding.has(target)) return;
    if (!tracked.some(({ mounted }) => mounted && target.contains(mounted.root))) return;
    sliding.add(target);
    followSlide(target);
  });
  window.addEventListener("resize", update);
  follow();
}

function isOpen({ body }: MountedDrawer): boolean {
  return body.getBoundingClientRect().width > WIDEST_LAUNCHER;
}

/** How far an open window can move down until it ends where the lowest launcher does. */
function dropOf(drawer: MountedDrawer, all: readonly MountedDrawer[]): number {
  if (!isOpen(drawer)) return 0;
  const launchers = all.filter((other) => !isOpen(other));
  return Math.max(0, ...launchers.map((launcher) => ownBottom(launcher) - ownBottom(drawer)));
}

/** Where Twitter puts the drawer's bottom edge. `translate`, the drop, computes to "0px 75px". */
function ownBottom({ root }: MountedDrawer): number {
  const drop = Number.parseFloat(getComputedStyle(root).translate.split(" ")[1] ?? "0");
  return root.getBoundingClientRect().bottom - drop;
}

function setLength(property: string, pixels: number): void {
  const { style } = document.documentElement;
  if (pixels > 0) style.setProperty(property, `${pixels}px`);
  else style.removeProperty(property);
}

function isSliding(element: Element): boolean {
  return element
    .getAnimations()
    .some(
      (animation) =>
        animation instanceof CSSTransition && animation.transitionProperty === "transform",
    );
}
